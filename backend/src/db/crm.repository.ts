import { randomUUID } from "node:crypto";
import type {
  CrmAuditLog,
  CrmContact,
  CrmConversation,
  CrmLead,
  CrmSegment,
  CrmTag,
  CrmTask,
  LeadStage,
  OverviewData,
  ThreadMessage,
} from "@whatsapp-crm/shared";

import { formatE164Phone, phonesMatch } from "../modules/whatsapp/phone";
import {
  getSupabaseAdminClient,
  isSupabaseAdminConfigured,
} from "../config/supabase";
import {
  SEED_AUDIT_LOGS,
  SEED_CONTACTS,
  SEED_CONVERSATIONS,
  SEED_LEADS,
  SEED_SEGMENTS,
  SEED_TAGS,
  SEED_TASKS,
} from "./seed";

function makeInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0] ?? "";
  const last = parts[parts.length - 1] ?? first;
  return (first.charAt(0) + last.charAt(0)).toUpperCase() || "CR";
}

function colorToPillClass(color: string): string {
  if (color.toLowerCase().includes("3b82f6")) {
    return "bg-blue-50 text-blue-700 border-blue-200";
  }
  if (color.toLowerCase().includes("f59e0b")) {
    return "bg-amber-50 text-amber-700 border-amber-200";
  }
  if (color.toLowerCase().includes("a855f7")) {
    return "bg-purple-50 text-purple-700 border-purple-200";
  }
  if (color.toLowerCase().includes("64748b")) {
    return "bg-slate-100 text-slate-700 border-slate-300";
  }
  return "bg-emerald-50 text-emerald-700 border-emerald-200";
}

class CrmRepository {
  private contacts: CrmContact[] = structuredClone(SEED_CONTACTS);
  private conversations: CrmConversation[] =
    structuredClone(SEED_CONVERSATIONS);
  private leads: CrmLead[] = structuredClone(SEED_LEADS);
  private tasks: CrmTask[] = structuredClone(SEED_TASKS);
  private tags: CrmTag[] = structuredClone(SEED_TAGS);
  private segments: CrmSegment[] = structuredClone(SEED_SEGMENTS);
  private auditLogs: CrmAuditLog[] = structuredClone(SEED_AUDIT_LOGS);
  private supabaseFallback = false;
  private readonly defaultOrgId = "00000000-0000-4000-8000-000000000100";

  private canUseSupabase(): boolean {
    return isSupabaseAdminConfigured() && !this.supabaseFallback;
  }

  private handleSupabaseError(error: unknown): void {
    const detail =
      error instanceof Error
        ? error.message
        : typeof error === "object" && error !== null && "message" in error
          ? `${String((error as { message: unknown }).message)} (${String((error as { code?: unknown }).code ?? "")})`
          : String(error);
    if (!this.supabaseFallback) {
      console.warn(
        "Supabase query failed, using in-memory CRM store:",
        detail,
      );
      this.supabaseFallback = true;
    }
  }

  getStorageMode(): "supabase" | "memory" {
    return this.canUseSupabase() ? "supabase" : "memory";
  }

  async addAuditLog(
    initials: string,
    title: string,
    meta: string,
    badge: string,
    extra?: {
      actorId?: string;
      beforeState?: unknown;
      afterState?: unknown;
      ipAddress?: string;
    },
  ): Promise<
    CrmAuditLog & {
      actorId?: string;
      beforeState?: unknown;
      afterState?: unknown;
      ipAddress?: string;
      createdAt?: string;
    }
  > {
    const createdAt = new Date().toISOString();
    const entry = {
      id: randomUUID(),
      initials,
      accentClass: "text-primary",
      title,
      meta,
      badge,
      ...(extra?.actorId ? { actorId: extra.actorId } : {}),
      ...(extra?.beforeState !== undefined ? { beforeState: extra.beforeState } : {}),
      ...(extra?.afterState !== undefined ? { afterState: extra.afterState } : {}),
      ...(extra?.ipAddress ? { ipAddress: extra.ipAddress } : {}),
      createdAt,
    };

    if (this.canUseSupabase()) {
      try {
        const supabase = getSupabaseAdminClient();
        const { error } = await supabase.from("crm_audit_logs").insert({
          id: entry.id,
          organization_id: this.defaultOrgId,
          initials: entry.initials,
          accent_class: entry.accentClass,
          title: entry.title,
          meta: entry.meta,
          badge: entry.badge,
          ...(extra?.actorId ? { actor_id: extra.actorId } : {}),
          ...(extra?.beforeState !== undefined
            ? { before_state: extra.beforeState }
            : {}),
          ...(extra?.afterState !== undefined
            ? { after_state: extra.afterState }
            : {}),
          ...(extra?.ipAddress ? { ip_address: extra.ipAddress } : {}),
        });
        if (error) throw error;
      } catch (err) {
        this.handleSupabaseError(err);
      }
    }

    this.auditLogs = [entry, ...this.auditLogs].slice(0, 200);
    return entry;
  }

  async getOverview(): Promise<OverviewData> {
    const [conversations, leads, auditLogs] = await Promise.all([
      this.listConversations(),
      this.listLeads(),
      this.listAuditLogs(),
    ]);

    const unreadCount = conversations.reduce((sum, c) => sum + c.unread, 0);
    const wonCount = leads.filter((l) => l.stage === "Won").length;
    const totalCount = leads.length || 1;
    const conversion = `${((wonCount / totalCount) * 100).toFixed(1)}%`;

    return {
      storageMode: this.getStorageMode(),
      activeConversations: conversations.length,
      unreadCount,
      pipelineConversion: leads.length > 0 ? conversion : "64.8%",
      newLeads: leads.filter((l) => l.stage === "New").length,
      activeLeads: leads.filter((l) => ["Contacted", "Qualified", "Proposal Sent", "Negotiation"].includes(l.stage)).length,
      pendingFollowUps: (await this.listTasks()).filter((t) => !t.completed).length,
      unreadConversations: conversations.filter((c) => c.unread > 0).length,
      webhookLatency: "42ms",
      recentActivities: auditLogs.slice(0, 5),
    };
  }

  async listAuditLogs(): Promise<CrmAuditLog[]> {
    if (this.canUseSupabase()) {
      try {
        const supabase = getSupabaseAdminClient();
        const { data, error } = await supabase
          .from("crm_audit_logs")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(30);
        if (error) throw error;
        if (data && data.length > 0) {
          return data.map((row) => ({
            id: row.id,
            initials: row.initials,
            accentClass: row.accent_class,
            title: row.title,
            meta: row.meta,
            badge: row.badge,
          }));
        }
      } catch (err) {
        this.handleSupabaseError(err);
      }
    }
    return this.auditLogs;
  }

  async listContacts(): Promise<CrmContact[]> {
    if (this.canUseSupabase()) {
      try {
        const supabase = getSupabaseAdminClient();
        const { data, error } = await supabase
          .from("crm_contacts")
          .select("*")
          .order("created_at", { ascending: false });
        if (error) throw error;
        return (data ?? []).map((row) => ({
          id: row.id,
          name: row.name,
          initials: row.initials,
          role: row.role,
          company: row.company,
          phone: row.phone,
          whatsappId: row.whatsapp_id,
          email: row.email,
          location: row.location,
          tags: row.tags ?? [],
          agent: row.agent_name,
          agentInitials: row.agent_initials,
          lastInteraction: row.last_interaction,
          leadStatus: row.lead_status,
          companySize: row.company_size,
          contractValue: row.contract_value,
          lastMessagePreview: '"Synced with Supabase CRM"',
        }));
      } catch (err) {
        this.handleSupabaseError(err);
      }
    }
    return this.contacts;
  }

  async createContact(input: {
    name: string;
    role: string;
    company: string;
    phone: string;
    email: string;
    location: string;
    tags: string[];
    agent: string;
    leadStatus: "Qualified" | "Contacted" | "Negotiation" | "New Lead";
    companySize: string;
    contractValue: string;
  }): Promise<CrmContact> {
    const normalizedPhone = formatE164Phone(input.phone) || input.phone.trim();
    const existing = (await this.listContacts()).find((c) =>
      phonesMatch(c.phone, normalizedPhone),
    );
    if (existing) {
      return existing;
    }

    const contact: CrmContact = {
      id: randomUUID(),
      name: input.name,
      initials: makeInitials(input.name),
      role: input.role,
      company: input.company,
      phone: normalizedPhone,
      whatsappId: `wa.me/${normalizedPhone.replace(/\D/g, "")}`,
      email: input.email,
      location: input.location,
      tags: input.tags,
      agent: input.agent,
      agentInitials:
        input.agent === "Unassigned" ? "--" : makeInitials(input.agent),
      lastInteraction: "Just now",
      leadStatus: input.leadStatus,
      companySize: input.companySize,
      contractValue: input.contractValue,
      lastMessagePreview: '"New contact added to CRM"',
    };

    if (this.canUseSupabase()) {
      try {
        const supabase = getSupabaseAdminClient();
        const { error } = await supabase.from("crm_contacts").insert({
          id: contact.id,
          organization_id: this.defaultOrgId,
          name: contact.name,
          initials: contact.initials,
          role: contact.role,
          company: contact.company,
          phone: contact.phone,
          whatsapp_id: contact.whatsappId,
          email: contact.email,
          location: contact.location,
          tags: contact.tags,
          agent_name: contact.agent,
          agent_initials: contact.agentInitials,
          lead_status: contact.leadStatus,
          company_size: contact.companySize,
          contract_value: contact.contractValue,
          last_interaction: contact.lastInteraction,
        });
        if (error) throw error;
      } catch (err) {
        this.handleSupabaseError(err);
      }
    }

    this.contacts = [contact, ...this.contacts];
    await this.addAuditLog(
      contact.initials,
      `Added new contact ${contact.name}`,
      "Contacts • Just now",
      "Contact Created",
    );
    return contact;
  }

  async updateContact(
    id: string,
    patch: Partial<{
      name: string;
      role: string;
      company: string;
      phone: string;
      email: string;
      location: string;
      tags: string[];
      agent: string;
      leadStatus: "Qualified" | "Contacted" | "Negotiation" | "New Lead";
      companySize: string;
      contractValue: string;
    }>,
  ): Promise<CrmContact | null> {
    const contacts = await this.listContacts();
    const existing = contacts.find((c) => c.id === id);
    if (!existing) return null;

    const normalizedPhone =
      patch.phone !== undefined
        ? formatE164Phone(patch.phone) || patch.phone.trim()
        : existing.phone;
    const nextName = patch.name !== undefined ? patch.name.trim() || existing.name : existing.name;
    const nextAgent = patch.agent !== undefined ? patch.agent : existing.agent;

    const updated: CrmContact = {
      ...existing,
      ...patch,
      name: nextName,
      initials: makeInitials(nextName),
      phone: normalizedPhone,
      whatsappId: `wa.me/${normalizedPhone.replace(/\D/g, "")}`,
      agent: nextAgent,
      agentInitials:
        nextAgent === "Unassigned" ? "--" : makeInitials(nextAgent),
    };

    if (this.canUseSupabase()) {
      try {
        const supabase = getSupabaseAdminClient();
        const { error } = await supabase
          .from("crm_contacts")
          .update({
            name: updated.name,
            initials: updated.initials,
            role: updated.role,
            company: updated.company,
            phone: updated.phone,
            whatsapp_id: updated.whatsappId,
            email: updated.email,
            location: updated.location,
            tags: updated.tags,
            agent_name: updated.agent,
            agent_initials: updated.agentInitials,
            lead_status: updated.leadStatus,
            company_size: updated.companySize,
            contract_value: updated.contractValue,
          })
          .eq("id", id);
        if (error) throw error;
      } catch (err) {
        this.handleSupabaseError(err);
      }
    }

    this.contacts = this.contacts.map((c) => (c.id === id ? updated : c));
    return updated;
  }

  async deleteContact(id: string): Promise<boolean> {
    if (this.canUseSupabase()) {
      try {
        const supabase = getSupabaseAdminClient();
        const { error } = await supabase
          .from("crm_contacts")
          .delete()
          .eq("id", id);
        if (error) throw error;
      } catch (err) {
        this.handleSupabaseError(err);
      }
    }

    const before = this.contacts.length;
    this.contacts = this.contacts.filter((c) => c.id !== id);
    return this.contacts.length < before || this.canUseSupabase();
  }

  async listConversations(): Promise<CrmConversation[]> {
    if (this.canUseSupabase()) {
      try {
        const supabase = getSupabaseAdminClient();
        const { data: convRows, error: convError } = await supabase
          .from("crm_conversations")
          .select("*, crm_contacts(*), crm_messages(*)")
          .order("created_at", { ascending: true });
        if (convError) throw convError;
        if (convRows && convRows.length > 0) {
          return convRows.map((row) => {
            const contact = row.crm_contacts ?? {};
            const msgs = Array.isArray(row.crm_messages) ? row.crm_messages : [];
            return {
              id: row.id,
              contactId: row.contact_id ?? "",
              name: contact.name ?? "Unknown Contact",
              initials: contact.initials ?? "UC",
              role: contact.role ?? "",
              company: contact.company ?? "",
              phone: contact.phone ?? "",
              email: contact.email ?? "",
              location: contact.location ?? "",
              status: "online",
              inboxStatus: row.status ?? "Open",
              lastMessage: row.last_message ?? "",
              time: row.last_message_time ?? "Just now",
              tags: contact.tags ?? [],
              unread: row.unread_count ?? 0,
              assignedTo: row.assigned_to ?? "Unassigned",
              dealSize: row.deal_size ?? "$0 / yr",
              probability: row.probability ?? "0%",
              stage: row.stage ?? "New",
              messages: msgs.map((m: Record<string, unknown>) => ({
                id: String(m.id),
                kind: m.kind as ThreadMessage["kind"],
                text: (m.text as string | undefined) ?? undefined,
                duration: (m.duration as string | undefined) ?? undefined,
                author: (m.author as string | undefined) ?? undefined,
                time: String(m.time_label ?? "Just now"),
              })),
            };
          });
        }
      } catch (err) {
        this.handleSupabaseError(err);
      }
    }
    return this.conversations;
  }

  async addMessage(
    conversationId: string,
    input: { kind: "outgoing" | "note"; text: string; author: string },
  ): Promise<ThreadMessage | null> {
    const newMsg: ThreadMessage = {
      id: randomUUID(),
      kind: input.kind,
      text: input.text,
      ...(input.kind === "note" ? { author: input.author } : {}),
      time: "Just now",
    };

    if (this.canUseSupabase()) {
      try {
        const supabase = getSupabaseAdminClient();
        const { error: msgError } = await supabase.from("crm_messages").insert({
          id: newMsg.id,
          organization_id: this.defaultOrgId,
          conversation_id: conversationId,
          kind: newMsg.kind,
          text: newMsg.text,
          author: newMsg.author ?? null,
          time_label: newMsg.time,
        });
        if (msgError) throw msgError;

        if (input.kind === "outgoing") {
          await supabase
            .from("crm_conversations")
            .update({
              last_message: input.text,
              last_message_time: "Just now",
              unread_count: 0,
            })
            .eq("id", conversationId);
        }
      } catch (err) {
        this.handleSupabaseError(err);
      }
    }

    let found = false;
    this.conversations = this.conversations.map((conv) => {
      if (conv.id !== conversationId) return conv;
      found = true;
      return {
        ...conv,
        unread: 0,
        lastMessage: input.kind === "outgoing" ? input.text : conv.lastMessage,
        time: input.kind === "outgoing" ? "Just now" : conv.time,
        messages: [...conv.messages, newMsg],
      };
    });

    if (!found && !this.canUseSupabase()) return null;
    return newMsg;
  }

  async claimConversation(
    conversationId: string,
    agentName: string,
  ): Promise<CrmConversation | null> {
    if (this.canUseSupabase()) {
      try {
        const supabase = getSupabaseAdminClient();
        await supabase
          .from("crm_conversations")
          .update({ assigned_to: agentName, unread_count: 0 })
          .eq("id", conversationId);
      } catch (err) {
        this.handleSupabaseError(err);
      }
    }

    let updated: CrmConversation | null = null;
    this.conversations = this.conversations.map((conv) => {
      if (conv.id !== conversationId) return conv;
      updated = { ...conv, assignedTo: agentName, unread: 0 };
      return updated;
    });

    if (updated) {
      await this.addAuditLog(
        makeInitials(agentName),
        `${agentName} claimed conversation with ${(updated as CrmConversation).name}`,
        "Shared Inbox • Just now",
        "Assignment",
      );
    }
    return updated;
  }

  async listLeads(): Promise<CrmLead[]> {
    if (this.canUseSupabase()) {
      try {
        const supabase = getSupabaseAdminClient();
        const { data, error } = await supabase
          .from("crm_leads")
          .select("*")
          .order("created_at", { ascending: false });
        if (error) throw error;
        if (data && data.length > 0) {
          return data.map((row) => ({
            id: row.id,
            title: row.title,
            company: row.company,
            stage: row.stage,
            value: row.value,
            priority: row.priority,
            tag: row.tag,
            owner: row.owner,
            ownerInitials: row.owner_initials,
            expectedClose: row.expected_close,
            age: row.age_label,
          }));
        }
      } catch (err) {
        this.handleSupabaseError(err);
      }
    }
    return this.leads;
  }

  async createLead(input: {
    title: string;
    company: string;
    stage: LeadStage;
    value: string;
    priority: CrmLead["priority"];
    tag: string;
    owner: string;
    expectedClose: string;
  }): Promise<CrmLead> {
    const lead: CrmLead = {
      id: randomUUID(),
      title: input.title,
      company: input.company,
      stage: input.stage,
      value: input.value,
      priority: input.priority,
      tag: input.tag,
      owner: input.owner,
      ownerInitials: makeInitials(input.owner),
      expectedClose: input.expectedClose,
      age: "Just now",
    };

    if (this.canUseSupabase()) {
      try {
        const supabase = getSupabaseAdminClient();
        const { error } = await supabase.from("crm_leads").insert({
          id: lead.id,
          organization_id: this.defaultOrgId,
          title: lead.title,
          company: lead.company,
          stage: lead.stage,
          value: lead.value,
          priority: lead.priority,
          tag: lead.tag,
          owner: lead.owner,
          owner_initials: lead.ownerInitials,
          expected_close: lead.expectedClose,
          age_label: lead.age,
        });
        if (error) throw error;
      } catch (err) {
        this.handleSupabaseError(err);
      }
    }

    this.leads = [lead, ...this.leads];
    await this.addAuditLog(
      lead.ownerInitials,
      `Created lead "${lead.title}" in ${lead.stage}`,
      "Leads & Pipeline • Just now",
      "Pipeline Update",
    );
    return lead;
  }

  async updateLeadStage(
    id: string,
    patch: { stage?: LeadStage; priority?: CrmLead["priority"] },
  ): Promise<CrmLead | null> {
    if (this.canUseSupabase()) {
      try {
        const supabase = getSupabaseAdminClient();
        await supabase
          .from("crm_leads")
          .update({
            ...(patch.stage ? { stage: patch.stage } : {}),
            ...(patch.priority ? { priority: patch.priority } : {}),
          })
          .eq("id", id);
      } catch (err) {
        this.handleSupabaseError(err);
      }
    }

    let updated: CrmLead | null = null;
    this.leads = this.leads.map((l) => {
      if (l.id !== id) return l;
      updated = {
        ...l,
        stage: patch.stage ?? l.stage,
        priority: patch.priority ?? l.priority,
      };
      return updated;
    });

    if (updated && patch.stage) {
      await this.addAuditLog(
        (updated as CrmLead).ownerInitials,
        `Moved "${(updated as CrmLead).title}" to ${patch.stage}`,
        "Leads & Pipeline • Just now",
        "Pipeline Update",
      );
    }
    return updated;
  }

  async listTasks(): Promise<CrmTask[]> {
    if (this.canUseSupabase()) {
      try {
        const supabase = getSupabaseAdminClient();
        const { data, error } = await supabase
          .from("crm_tasks")
          .select("*")
          .order("created_at", { ascending: false });
        if (error) throw error;
        if (data && data.length > 0) {
          return data.map((row) => ({
            id: row.id,
            title: row.title,
            description: row.description,
            customer: row.customer,
            customerInitials: row.customer_initials,
            relatedLead: row.related_lead,
            agent: row.agent,
            agentInitials: row.agent_initials,
            dueDate: row.due_date,
            dueTone: row.due_tone,
            priority: row.priority,
            completed: row.completed,
          }));
        }
      } catch (err) {
        this.handleSupabaseError(err);
      }
    }
    return this.tasks;
  }

  async createTask(input: {
    title: string;
    description: string;
    customer: string;
    relatedLead: string;
    agent: string;
    dueDate: string;
    priority: CrmTask["priority"];
  }): Promise<CrmTask> {
    const task: CrmTask = {
      id: randomUUID(),
      title: input.title,
      description: input.description,
      customer: input.customer,
      customerInitials: makeInitials(input.customer),
      relatedLead: input.relatedLead,
      agent: input.agent,
      agentInitials: makeInitials(input.agent),
      dueDate: input.dueDate,
      dueTone:
        input.priority === "Urgent"
          ? "danger"
          : input.priority === "High"
            ? "warning"
            : "normal",
      priority: input.priority,
      completed: false,
    };

    if (this.canUseSupabase()) {
      try {
        const supabase = getSupabaseAdminClient();
        const { error } = await supabase.from("crm_tasks").insert({
          id: task.id,
          organization_id: this.defaultOrgId,
          title: task.title,
          description: task.description,
          customer: task.customer,
          customer_initials: task.customerInitials,
          related_lead: task.relatedLead,
          agent: task.agent,
          agent_initials: task.agentInitials,
          due_date: task.dueDate,
          due_tone: task.dueTone,
          priority: task.priority,
          completed: task.completed,
        });
        if (error) throw error;
      } catch (err) {
        this.handleSupabaseError(err);
      }
    }

    this.tasks = [task, ...this.tasks];
    return task;
  }

  async updateTask(
    id: string,
    patch: { completed?: boolean; priority?: CrmTask["priority"] },
  ): Promise<CrmTask | null> {
    if (this.canUseSupabase()) {
      try {
        const supabase = getSupabaseAdminClient();
        await supabase
          .from("crm_tasks")
          .update({
            ...(typeof patch.completed === "boolean"
              ? { completed: patch.completed }
              : {}),
            ...(patch.priority ? { priority: patch.priority } : {}),
          })
          .eq("id", id);
      } catch (err) {
        this.handleSupabaseError(err);
      }
    }

    let updated: CrmTask | null = null;
    this.tasks = this.tasks.map((t) => {
      if (t.id !== id) return t;
      updated = {
        ...t,
        completed:
          typeof patch.completed === "boolean" ? patch.completed : t.completed,
        priority: patch.priority ?? t.priority,
      };
      return updated;
    });
    return updated;
  }

  async listTags(): Promise<CrmTag[]> {
    if (this.canUseSupabase()) {
      try {
        const supabase = getSupabaseAdminClient();
        const { data, error } = await supabase
          .from("crm_tags")
          .select("*")
          .order("created_at", { ascending: false });
        if (error) throw error;
        if (data && data.length > 0) {
          return data.map((row) => ({
            id: row.id,
            name: row.name,
            color: row.color,
            pillClass: row.pill_class,
            contacts: row.contacts_count,
            conversations: row.conversations_count,
            createdAt: row.created_label,
          }));
        }
      } catch (err) {
        this.handleSupabaseError(err);
      }
    }
    return this.tags;
  }

  async createTag(input: { name: string; color: string }): Promise<CrmTag> {
    const tag: CrmTag = {
      id: randomUUID(),
      name: input.name,
      color: input.color,
      pillClass: colorToPillClass(input.color),
      contacts: 0,
      conversations: 0,
      createdAt: "Today",
    };

    if (this.canUseSupabase()) {
      try {
        const supabase = getSupabaseAdminClient();
        const { error } = await supabase.from("crm_tags").insert({
          id: tag.id,
          organization_id: this.defaultOrgId,
          name: tag.name,
          color: tag.color,
          pill_class: tag.pillClass,
          contacts_count: tag.contacts,
          conversations_count: tag.conversations,
          created_label: tag.createdAt,
        });
        if (error) throw error;
      } catch (err) {
        this.handleSupabaseError(err);
      }
    }

    this.tags = [tag, ...this.tags];
    return tag;
  }

  async deleteTag(id: string): Promise<boolean> {
    if (this.canUseSupabase()) {
      try {
        const supabase = getSupabaseAdminClient();
        await supabase.from("crm_tags").delete().eq("id", id);
      } catch (err) {
        this.handleSupabaseError(err);
      }
    }
    const before = this.tags.length;
    this.tags = this.tags.filter((t) => t.id !== id);
    return this.tags.length < before;
  }

  async updateTag(
    id: string,
    patch: { name?: string; color?: string },
  ): Promise<CrmTag | null> {
    if (this.canUseSupabase()) {
      try {
        const supabase = getSupabaseAdminClient();
        await supabase
          .from("crm_tags")
          .update({
            ...(patch.name !== undefined ? { name: patch.name } : {}),
            ...(patch.color !== undefined
              ? {
                  color: patch.color,
                  pill_class: colorToPillClass(patch.color),
                }
              : {}),
          })
          .eq("id", id);
      } catch (err) {
        this.handleSupabaseError(err);
      }
    }
    let updated: CrmTag | null = null;
    this.tags = this.tags.map((t) => {
      if (t.id !== id) return t;
      updated = {
        ...t,
        ...(patch.name !== undefined ? { name: patch.name } : {}),
        ...(patch.color !== undefined
          ? { color: patch.color, pillClass: colorToPillClass(patch.color) }
          : {}),
      };
      return updated;
    });
    return updated;
  }

  async mergeTags(sourceId: string, targetId: string): Promise<CrmTag | null> {
    const tags = await this.listTags();
    const source = tags.find((t) => t.id === sourceId);
    const target = tags.find((t) => t.id === targetId);
    if (!source || !target || source.id === target.id) {
      return null;
    }

    const mergedContacts = target.contacts + source.contacts;
    const mergedConversations = target.conversations + source.conversations;

    if (this.canUseSupabase()) {
      try {
        const supabase = getSupabaseAdminClient();
        await supabase
          .from("crm_tags")
          .update({
            contacts_count: mergedContacts,
            conversations_count: mergedConversations,
          })
          .eq("id", targetId);
        await supabase.from("crm_tags").delete().eq("id", sourceId);
      } catch (err) {
        this.handleSupabaseError(err);
      }
    }

    this.tags = this.tags
      .filter((t) => t.id !== sourceId)
      .map((t) =>
        t.id === targetId
          ? {
              ...t,
              contacts: mergedContacts,
              conversations: mergedConversations,
            }
          : t,
      );
    return this.tags.find((t) => t.id === targetId) ?? target;
  }

  async updateSegment(
    id: string,
    patch: { name?: string; rule?: string },
  ): Promise<CrmSegment | null> {
    if (this.canUseSupabase()) {
      try {
        const supabase = getSupabaseAdminClient();
        await supabase
          .from("crm_segments")
          .update({
            ...(patch.name !== undefined ? { name: patch.name } : {}),
            ...(patch.rule !== undefined ? { rule: patch.rule } : {}),
            updated_label: "Updated just now",
          })
          .eq("id", id);
      } catch (err) {
        this.handleSupabaseError(err);
      }
    }
    let updated: CrmSegment | null = null;
    this.segments = this.segments.map((s) => {
      if (s.id !== id) return s;
      updated = {
        ...s,
        ...(patch.name !== undefined ? { name: patch.name } : {}),
        ...(patch.rule !== undefined ? { rule: patch.rule } : {}),
        updatedAt: "Updated just now",
      };
      return updated;
    });
    return updated;
  }

  async listSegments(): Promise<CrmSegment[]> {
    if (this.canUseSupabase()) {
      try {
        const supabase = getSupabaseAdminClient();
        const { data, error } = await supabase
          .from("crm_segments")
          .select("*")
          .order("created_at", { ascending: false });
        if (error) throw error;
        if (data && data.length > 0) {
          return data.map((row) => ({
            id: row.id,
            name: row.name,
            matches: row.matches_label,
            rule: row.rule,
            updatedAt: row.updated_label,
          }));
        }
      } catch (err) {
        this.handleSupabaseError(err);
      }
    }
    return this.segments;
  }

  async createSegment(input: {
    name: string;
    rule: string;
  }): Promise<CrmSegment> {
    const segment: CrmSegment = {
      id: randomUUID(),
      name: input.name,
      rule: input.rule,
      matches: "0 Matches",
      updatedAt: "Updated just now",
    };

    if (this.canUseSupabase()) {
      try {
        const supabase = getSupabaseAdminClient();
        const { error } = await supabase.from("crm_segments").insert({
          id: segment.id,
          organization_id: this.defaultOrgId,
          name: segment.name,
          rule: segment.rule,
          matches_label: segment.matches,
          updated_label: segment.updatedAt,
        });
        if (error) throw error;
      } catch (err) {
        this.handleSupabaseError(err);
      }
    }

    this.segments = [segment, ...this.segments];
    return segment;
  }

  async deleteSegment(id: string): Promise<boolean> {
    if (this.canUseSupabase()) {
      try {
        const supabase = getSupabaseAdminClient();
        await supabase.from("crm_segments").delete().eq("id", id);
      } catch (err) {
        this.handleSupabaseError(err);
      }
    }
    const before = this.segments.length;
    this.segments = this.segments.filter((s) => s.id !== id);
    return this.segments.length < before;
  }
}

export const crmRepository = new CrmRepository();
