import type {
  DashboardActivityItem,
  DashboardFollowUpItem,
  DashboardOverviewResponse,
  DashboardRangePreset,
  DashboardRecentConversation,
  DashboardScope,
  DashboardWhatsAppAccount,
} from "@whatsapp-crm/shared";

import { crmRepository } from "../../db/crm.repository";
import { crmService } from "../crm/crm.service";
import {
  DEFAULT_ORGANIZATION_ID,
  settingsService,
} from "../settings/settings.service";
import { teamService } from "../team/team.service";
import { whatsappManager } from "../whatsapp/whatsapp.manager";
import { whatsappRepository } from "../whatsapp/whatsapp.repository";
import type {
  WhatsAppChatRecord,
  WhatsAppMessageRecord,
} from "../whatsapp/whatsapp.types";

export interface DashboardQueryInput {
  userId: string;
  userName: string;
  roleName: string;
  roleSlug: string;
  permissions: string[];
  organizationId?: string;
  range: DashboardRangePreset;
  from?: string;
  to?: string;
  accountId?: string;
  scope?: DashboardScope;
}

const CACHE_TTL_MS = 15_000;
const overviewCache = new Map<
  string,
  { expiresAt: number; payload: DashboardOverviewResponse }
>();

const STAGE_PROBABILITIES: Record<string, number> = {
  New: 10,
  Contacted: 20,
  Qualified: 40,
  "Proposal Sent": 60,
  Negotiation: 80,
  Won: 100,
  Lost: 0,
};

export function invalidateDashboardCache(): void {
  overviewCache.clear();
}

export function resolveDateWindow(
  range: DashboardRangePreset,
  customFrom?: string,
  customTo?: string,
  now = new Date(),
): { fromDate: Date; toDate: Date } {
  const endOfToday = new Date(now);
  endOfToday.setUTCHours(23, 59, 59, 999);

  const startOfToday = new Date(now);
  startOfToday.setUTCHours(0, 0, 0, 0);

  if (range === "custom" && customFrom && customTo) {
    const f = new Date(customFrom);
    const t = new Date(customTo);
    if (!Number.isNaN(f.getTime()) && !Number.isNaN(t.getTime())) {
      f.setUTCHours(0, 0, 0, 0);
      t.setUTCHours(23, 59, 59, 999);
      return f <= t ? { fromDate: f, toDate: t } : { fromDate: t, toDate: f };
    }
  }

  if (range === "today") {
    return { fromDate: startOfToday, toDate: endOfToday };
  }

  if (range === "yesterday") {
    const yStart = new Date(startOfToday);
    yStart.setUTCDate(yStart.getUTCDate() - 1);
    const yEnd = new Date(yStart);
    yEnd.setUTCHours(23, 59, 59, 999);
    return { fromDate: yStart, toDate: yEnd };
  }

  if (range === "this_month") {
    const mStart = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0),
    );
    return { fromDate: mStart, toDate: endOfToday };
  }

  if (range === "prev_month") {
    const pmStart = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1, 0, 0, 0, 0),
    );
    const pmEnd = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0, 23, 59, 59, 999),
    );
    return { fromDate: pmStart, toDate: pmEnd };
  }

  const days = range === "7d" ? 7 : range === "90d" ? 90 : 30;
  const fromDate = new Date(startOfToday);
  fromDate.setUTCDate(fromDate.getUTCDate() - (days - 1));
  return { fromDate, toDate: endOfToday };
}

function parseNumericMoney(raw: string | undefined): number {
  if (!raw) return 0;
  const n = Number(raw.replace(/[^0-9.-]/g, ""));
  return Number.isFinite(n) ? n : 0;
}

function inWindow(
  iso: string | null | undefined,
  fromMs: number,
  toMs: number,
): boolean {
  if (!iso) return false;
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return true;
  return ms >= fromMs && ms <= toMs;
}

function toDayKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function formatDayLabel(d: Date): string {
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function classifyFollowUpStatus(
  dueDate: string,
  completed: boolean,
  todayKey: string,
): DashboardFollowUpItem["status"] {
  if (completed) return "completed";
  if (!dueDate) return "upcoming";
  const normalized = dueDate.slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(normalized)) {
    if (normalized < todayKey) return "overdue";
    if (normalized === todayKey) return "today";
    return "upcoming";
  }
  const lower = dueDate.toLowerCase();
  if (lower.includes("today")) return "today";
  if (lower.includes("overdue") || lower.includes("yesterday")) return "overdue";
  return "upcoming";
}

function mapAuditHref(title: string): string {
  const lower = title.toLowerCase();
  if (lower.includes("whatsapp") || lower.includes("account")) return "/whatsapp";
  if (lower.includes("lead") || lower.includes("stage")) return "/pipeline";
  if (lower.includes("task")) return "/tasks";
  if (lower.includes("contact")) return "/contacts";
  if (lower.includes("role") || lower.includes("user") || lower.includes("team")) {
    return "/team";
  }
  if (lower.includes("setting")) return "/settings";
  return "/audit-logs";
}

export class DashboardService {
  async getOverview(
    input: DashboardQueryInput,
  ): Promise<DashboardOverviewResponse> {
    const orgId = input.organizationId ?? DEFAULT_ORGANIZATION_ID;
    const canViewOrgWide =
      input.permissions.includes("team.view") ||
      input.permissions.includes("users.read") ||
      input.roleSlug === "owner" ||
      input.roleSlug === "admin" ||
      input.roleSlug === "supervisor" ||
      input.roleSlug === "team_lead";

    const effectiveScope: DashboardScope =
      input.scope === "mine" || !canViewOrgWide ? "mine" : "org";

    const { fromDate, toDate } = resolveDateWindow(
      input.range,
      input.from,
      input.to,
    );
    const cacheKey = [
      orgId,
      input.userId,
      input.range,
      fromDate.toISOString().slice(0, 10),
      toDate.toISOString().slice(0, 10),
      input.accountId ?? "all",
      effectiveScope,
    ].join(":");

    const cached = overviewCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.payload;
    }

    const [
      settings,
      accounts,
      crmConversations,
      leads,
      contacts,
      tasks,
      auditLogs,
      pipelineStages,
      teamSummary,
      employees,
    ] = await Promise.all([
      settingsService.getSettings(orgId),
      whatsappManager.listAccountsForUser(input.userId),
      crmRepository.listConversations(),
      crmRepository.listLeads(),
      crmRepository.listContacts(),
      crmRepository.listTasks(),
      crmRepository.listAuditLogs(),
      crmService.listPipelineStages().catch(() => []),
      teamService.getDashboardSummary(orgId).catch(() => ({
        totalEmployees: 0,
        activeMembers: 0,
        onlineAgents: 0,
        offlineAgents: 0,
        activeConversations: 0,
        pendingInvitations: 0,
      })),
      teamService.listEmployees(orgId).catch(() => []),
    ]);

    const employeeNameById = new Map(employees.map((e) => [e.id, e.name]));

    const selectedAccounts = input.accountId
      ? accounts.filter((a) => a.id === input.accountId)
      : accounts;

    // Fetch per-account WhatsApp chats and messages in parallel (no N+1)
    const perAccountData = await Promise.all(
      accounts.map(async (acc) => {
        const [chats, messages] = await Promise.all([
          whatsappRepository
            .listChats(acc.id, undefined, { limit: 250 })
            .catch(() => [] as WhatsAppChatRecord[]),
          whatsappRepository
            .listMessages(acc.id, undefined, { limit: 500 })
            .catch(() => [] as WhatsAppMessageRecord[]),
        ]);
        return { account: acc, chats, messages };
      }),
    );

    const fromMs = fromDate.getTime();
    const toMs = toDate.getTime();
    const accountNameMap = new Map(accounts.map((a) => [a.id, a.name]));

    const dashboardAccounts: DashboardWhatsAppAccount[] = perAccountData.map(
      ({ account, chats, messages }) => {
        const rangedMsgs = messages.filter((m) =>
          inWindow(m.timestamp, fromMs, toMs),
        );
        return {
          id: account.id,
          name: account.name,
          phoneNumber: account.phoneNumber,
          status: account.status,
          isDefault: account.isDefault,
          lastConnectedAt: account.lastConnectedAt,
          lastError:
            account.status === "ERROR" ? "Connection error" : null,
          chatCount: chats.length,
          inboundCount: rangedMsgs.filter((m) => m.direction === "inbound")
            .length,
          outboundCount: rangedMsgs.filter((m) => m.direction === "outbound")
            .length,
          failedCount: rangedMsgs.filter((m) => m.status === "failed").length,
        };
      },
    );

    const activeAccountIds = new Set(selectedAccounts.map((a) => a.id));
    const scopedAccountData = perAccountData.filter((d) =>
      activeAccountIds.has(d.account.id),
    );

    const allWaChats = scopedAccountData.flatMap((d) => d.chats);
    const allWaMessages = scopedAccountData.flatMap((d) => d.messages);
    const rangedWaMessages = allWaMessages.filter((m) =>
      inWindow(m.timestamp, fromMs, toMs),
    );

    const latestMsgByChatKey = new Map<string, WhatsAppMessageRecord>();
    for (const msg of allWaMessages) {
      const key = `${msg.accountId}:${msg.remoteJid}`;
      const prev = latestMsgByChatKey.get(key);
      if (!prev || msg.timestamp > prev.timestamp) {
        latestMsgByChatKey.set(key, msg);
      }
    }

    const matchesOwner = (assignee: string | null | undefined) => {
      if (effectiveScope === "org") return true;
      const a = (assignee ?? "").trim().toLowerCase();
      return (
        a === input.userName.trim().toLowerCase() || a === input.userId
      );
    };

    // Build unified conversations list
    const waRecent: DashboardRecentConversation[] = allWaChats
      .filter((c) => {
        if (effectiveScope === "org") return true;
        return c.assignedUserId === input.userId;
      })
      .map((c) => {
        const status: DashboardRecentConversation["status"] =
          c.status === "Resolved" ||
          c.status === "Closed" ||
          c.status === "Archived"
            ? "Closed"
            : c.status === "Pending"
              ? "Waiting"
              : "Open";
        const latestMsg = latestMsgByChatKey.get(`${c.accountId}:${c.remoteJid}`);
        const phone =
          c.resolvedPhone || c.remoteJid.replace(/@.+$/, "");
        const assignee = c.assignedUserId
          ? employeeNameById.get(c.assignedUserId) ?? "Assigned"
          : "Unassigned";
        const priority: DashboardRecentConversation["priority"] =
          c.priority === "Urgent" || c.priority === "High" || c.unreadCount > 2
            ? "High"
            : "Normal";
        return {
          id: c.id,
          contactName: c.chatName || phone,
          phone,
          lastMessage: latestMsg?.content || "No messages yet",
          lastMessageAt: c.lastMessageAt || latestMsg?.timestamp || "",
          status,
          stage: "WhatsApp",
          assignee,
          unread: c.unreadCount,
          accountId: c.accountId,
          accountName: accountNameMap.get(c.accountId) ?? "WhatsApp Line",
          priority,
        };
      });

    const crmRecent: DashboardRecentConversation[] = input.accountId
      ? []
      : crmConversations
          .filter((c) => matchesOwner(c.assignedTo))
          .map((c) => {
            const status: DashboardRecentConversation["status"] =
              c.inboxStatus === "Pending" ? "Waiting" : c.inboxStatus;
            return {
              id: c.id,
              contactName: c.name,
              phone: c.phone,
              lastMessage: c.lastMessage || "Conversation active",
              lastMessageAt: c.time,
              status,
              stage: c.stage,
              assignee: c.assignedTo || "Unassigned",
              unread: c.unread,
              accountId: null,
              accountName: "CRM Inbox",
              priority: c.unread > 0 ? "High" : "Normal",
            };
          });

    const seenPhones = new Set<string>();
    const recentConversations: DashboardRecentConversation[] = [];
    for (const item of [...waRecent, ...crmRecent]) {
      const key = item.phone.replace(/\D/g, "") || item.id;
      if (seenPhones.has(key)) continue;
      seenPhones.add(key);
      recentConversations.push(item);
    }

    const openConvs = recentConversations.filter((c) => c.status === "Open").length;
    const waitingConvs = recentConversations.filter(
      (c) => c.status === "Waiting",
    ).length;
    const resolvedConvs = recentConversations.filter(
      (c) => c.status === "Closed",
    ).length;
    const unassignedConvs = recentConversations.filter(
      (c) => !c.assignee || c.assignee === "Unassigned",
    ).length;

    // Messaging metrics & funnel
    const outboundMsgs = rangedWaMessages.filter(
      (m) => m.direction === "outbound",
    );
    const inboundMsgs = rangedWaMessages.filter(
      (m) => m.direction === "inbound",
    );
    const sentCount = outboundMsgs.length;
    const deliveredCount = outboundMsgs.filter(
      (m) =>
        m.status === "delivered" ||
        m.status === "read" ||
        Boolean(m.deliveredAt),
    ).length;
    const readCount = outboundMsgs.filter(
      (m) => m.status === "read" || Boolean(m.readAt),
    ).length;
    const failedCount = outboundMsgs.filter((m) => m.status === "failed").length;
    const pendingCount = outboundMsgs.filter(
      (m) => m.status === "pending",
    ).length;

    const deliveryRate =
      sentCount > 0 ? Number(((deliveredCount / sentCount) * 100).toFixed(1)) : 0;
    const readRate =
      sentCount > 0 ? Number(((readCount / sentCount) * 100).toFixed(1)) : 0;

    const typeCounts = new Map<string, number>();
    for (const m of rangedWaMessages) {
      const t = m.messageType || "text";
      typeCounts.set(t, (typeCounts.get(t) ?? 0) + 1);
    }
    const byType = [...typeCounts.entries()]
      .map(([type, count]) => ({ type, count }))
      .sort((a, b) => b.count - a.count);

    // Daily volume series across the selected window
    const dayMap = new Map<
      string,
      {
        date: string;
        label: string;
        inbound: number;
        outbound: number;
        chats: Set<string>;
      }
    >();
    const cursor = new Date(fromDate);
    cursor.setUTCHours(0, 0, 0, 0);
    const maxDays = 90;
    let guard = 0;
    while (cursor.getTime() <= toMs && guard < maxDays) {
      const key = toDayKey(cursor);
      dayMap.set(key, {
        date: key,
        label: formatDayLabel(cursor),
        inbound: 0,
        outbound: 0,
        chats: new Set<string>(),
      });
      cursor.setUTCDate(cursor.getUTCDate() + 1);
      guard++;
    }

    for (const m of rangedWaMessages) {
      const d = new Date(m.timestamp);
      if (Number.isNaN(d.getTime())) continue;
      const bucket = dayMap.get(toDayKey(d));
      if (!bucket) continue;
      if (m.direction === "inbound") bucket.inbound++;
      else bucket.outbound++;
      bucket.chats.add(m.remoteJid);
    }

    const volumeSeries = [...dayMap.values()].map((b) => ({
      date: b.date,
      label: b.label,
      inbound: b.inbound,
      outbound: b.outbound,
      activeChats: b.chats.size,
    }));

    // 7x24 heatmap (Mon=0..Sun=6)
    const heatmap: number[][] = Array.from({ length: 7 }, () =>
      Array.from({ length: 24 }, () => 0),
    );
    for (const m of rangedWaMessages) {
      const d = new Date(m.timestamp);
      if (Number.isNaN(d.getTime())) continue;
      const monIdx = (d.getDay() + 6) % 7;
      const hour = d.getHours();
      const row = heatmap[monIdx];
      if (row && hour >= 0 && hour < 24) {
        row[hour] = (row[hour] ?? 0) + 1;
      }
    }

    // Contacts
    const rangedContacts = contacts.filter((c) =>
      inWindow(c.lastInteraction, fromMs, toMs),
    );

    // Leads & pipeline
    const scopedLeads = leads.filter((l) => matchesOwner(l.owner));
    const wonLeads = scopedLeads.filter((l) => l.stage === "Won");
    const lostLeads = scopedLeads.filter((l) => l.stage === "Lost");
    const qualifiedLeads = scopedLeads.filter((l) =>
      ["Qualified", "Proposal Sent", "Negotiation", "Won"].includes(l.stage),
    );
    const newLeads = scopedLeads.filter((l) => l.stage === "New");
    const pipelineValue = scopedLeads
      .filter((l) => l.stage !== "Lost")
      .reduce((sum, l) => sum + parseNumericMoney(l.value), 0);
    const wonRevenue = wonLeads.reduce(
      (sum, l) => sum + parseNumericMoney(l.value),
      0,
    );
    const conversionRate =
      scopedLeads.length > 0
        ? Number(((wonLeads.length / scopedLeads.length) * 100).toFixed(1))
        : 0;

    const stageOrder =
      pipelineStages.length > 0
        ? pipelineStages.map((s) => s.name)
        : ["New", "Contacted", "Qualified", "Proposal Sent", "Negotiation", "Won"];
    const pipelineByStage = stageOrder.map((stageName) => {
      const matching = scopedLeads.filter((l) => l.stage === stageName);
      return {
        stage: stageName,
        count: matching.length,
        value: matching.reduce((s, l) => s + parseNumericMoney(l.value), 0),
        probability: STAGE_PROBABILITIES[stageName] ?? 0,
      };
    });

    const sourceMap = new Map<string, { count: number; value: number }>();
    for (const l of scopedLeads) {
      const src = l.tag || "WhatsApp Inbound";
      const cur = sourceMap.get(src) ?? { count: 0, value: 0 };
      cur.count += 1;
      cur.value += parseNumericMoney(l.value);
      sourceMap.set(src, cur);
    }
    const leadSources = [...sourceMap.entries()]
      .map(([source, v]) => ({ source, count: v.count, value: v.value }))
      .sort((a, b) => b.count - a.count);

    // Follow-ups & Tasks
    const todayKey = toDayKey(new Date());
    const scopedTasks = tasks.filter((t) => matchesOwner(t.agent));
    const followUps: DashboardFollowUpItem[] = scopedTasks.map((t) => ({
      id: t.id,
      title: t.title,
      contactName: t.customer || "Unlinked",
      assignee: t.agent || "Unassigned",
      dueDate: t.dueDate,
      priority: t.priority,
      status: classifyFollowUpStatus(t.dueDate, t.completed, todayKey),
      completed: t.completed,
    }));

    const overdueCount = followUps.filter((f) => f.status === "overdue").length;
    const dueTodayCount = followUps.filter((f) => f.status === "today").length;
    const upcomingCount = followUps.filter((f) => f.status === "upcoming").length;
    const completedFollowUps = followUps.filter(
      (f) => f.status === "completed",
    ).length;

    // Team performance
    const teamPerformance = employees.map((emp) => {
      const assigned = recentConversations.filter(
        (c) => c.assignee.toLowerCase() === emp.name.toLowerCase(),
      );
      const resolved = assigned.filter((c) => c.status === "Closed").length;
      const empCompleted = followUps.filter(
        (f) =>
          f.completed &&
          f.assignee.toLowerCase() === emp.name.toLowerCase(),
      ).length;
      return {
        userId: emp.id,
        name: emp.name,
        role: emp.role.name,
        availability: emp.availability,
        assignedConversations: assigned.length || emp.activeConversations,
        resolvedConversations: resolved,
        avgFirstResponseSec: null,
        followUpsCompleted: empCompleted || emp.completedTasks,
      };
    });

    const onlineAgents =
      employees.filter((e) => e.availability === "online").length ||
      teamSummary.onlineAgents;
    const busyAgents = employees.filter((e) => e.availability === "busy").length;
    const offlineAgents = Math.max(
      0,
      (employees.length || teamSummary.totalEmployees) -
        onlineAgents -
        busyAgents,
    );

    const recentActivity: DashboardActivityItem[] = auditLogs
      .slice(0, 12)
      .map((log) => ({
        id: log.id,
        action: log.title,
        actor: log.meta || "System",
        target: log.badge || "CRM",
        timestamp: log.meta,
        href: mapAuditHref(log.title),
      }));

    const payload: DashboardOverviewResponse = {
      meta: {
        workspaceName: settings.workspaceName || "CRM Workspace",
        timezone: settings.timezone || "Asia/Colombo",
        generatedAt: new Date().toISOString(),
        range: input.range,
        from: toDayKey(fromDate),
        to: toDayKey(toDate),
        accountId: input.accountId ?? null,
        scope: effectiveScope,
        roleName: input.roleName,
      },
      kpis: {
        conversations: {
          total: recentConversations.length,
          active: openConvs + waitingConvs,
          open: openConvs,
          unassigned: unassignedConvs,
          waiting: waitingConvs,
          resolved: resolvedConvs,
        },
        messaging: {
          sent: sentCount,
          received: inboundMsgs.length,
          delivered: deliveredCount,
          read: readCount,
          failed: failedCount,
          pending: pendingCount,
          deliveryRate,
          readRate,
        },
        contacts: {
          total: contacts.length,
          newContacts: rangedContacts.length,
          returningContacts: Math.max(0, contacts.length - rangedContacts.length),
        },
        leads: {
          total: scopedLeads.length,
          newLeads: newLeads.length,
          qualifiedLeads: qualifiedLeads.length,
          wonDeals: wonLeads.length,
          lostDeals: lostLeads.length,
          conversionRate,
          pipelineValue,
          wonRevenue,
        },
        team: {
          totalMembers: employees.length || teamSummary.totalEmployees,
          onlineAgents,
          offlineAgents,
          busyAgents,
          medianFirstResponseSec: null,
          avgResolutionSec: null,
        },
        followUps: {
          pending: overdueCount + dueTodayCount + upcomingCount,
          overdue: overdueCount,
          dueToday: dueTodayCount,
          upcoming: upcomingCount,
          completed: completedFollowUps,
        },
      },
      accounts: dashboardAccounts,
      volumeSeries,
      pipelineByStage,
      leadSources,
      messagingFunnel: {
        sent: sentCount,
        delivered: deliveredCount,
        read: readCount,
        failed: failedCount,
        pending: pendingCount,
        deliveryRate,
        readRate,
        byType,
      },
      heatmap,
      teamPerformance,
      recentConversations: recentConversations.slice(0, 50),
      followUps: followUps.slice(0, 25),
      recentActivity,
    };

    overviewCache.set(cacheKey, {
      expiresAt: Date.now() + CACHE_TTL_MS,
      payload,
    });

    return payload;
  }
}

export const dashboardService = new DashboardService();
