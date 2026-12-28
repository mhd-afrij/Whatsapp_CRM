import {
  getSupabaseAdminClient,
  isSupabaseAdminConfigured,
} from "../../config/supabase";
import { crmRepository } from "../../db/crm.repository";
import { AppError } from "../auth/errors";

export interface AuditLogFilter {
  user?: string;
  action?: string;
  entity?: string;
  dateFrom?: string;
  dateTo?: string;
  cursor?: string;
  limit?: number;
  offset?: number;
}

export class AuditService {
  async listLogs(filters: AuditLogFilter = {}) {
    const limit = Math.min(Math.max(filters.limit ?? 50, 1), 200);
    const offset = Math.max(filters.offset ?? 0, 0);
    if (isSupabaseAdminConfigured()) {
      const sb = getSupabaseAdminClient();
      let query = sb
        .from("crm_audit_logs")
        .select(
          "id, initials, accent_class, title, meta, badge, actor_id, before_state, after_state, ip_address, created_at",
          { count: "exact" },
        )
        .order("created_at", { ascending: false })
        .range(offset, offset + limit - 1);

      if (filters.action) {
        query = query.ilike("badge", `%${filters.action}%`);
      }
      if (filters.user) {
        query = query.ilike("meta", `%${filters.user}%`);
      }
      if (filters.entity) {
        query = query.ilike("title", `%${filters.entity}%`);
      }
      if (filters.dateFrom) {
        query = query.gte("created_at", filters.dateFrom);
      }
      if (filters.dateTo) {
        query = query.lte("created_at", filters.dateTo);
      }

      const { data, count, error } = await query;
      if (error) {
        throw new AppError(500, "db_error", "Failed to fetch audit logs");
      }
      const items = (data ?? []).map((row) => ({
        id: String(row.id),
        initials: String(row.initials),
        accentClass: String(row.accent_class ?? "text-primary"),
        title: String(row.title),
        meta: String(row.meta),
        badge: String(row.badge),
        actorId: row.actor_id ? String(row.actor_id) : undefined,
        beforeState: row.before_state ?? undefined,
        afterState: row.after_state ?? undefined,
        ipAddress: row.ip_address ? String(row.ip_address) : undefined,
        createdAt: row.created_at ? String(row.created_at) : undefined,
      }));
      return { items, total: count ?? items.length };
    }

    let logs = (await crmRepository.listAuditLogs()) as Array<{
      id: string;
      initials: string;
      accentClass: string;
      title: string;
      meta: string;
      badge: string;
      actorId?: string;
      beforeState?: unknown;
      afterState?: unknown;
      ipAddress?: string;
      createdAt?: string;
    }>;
    if (filters.action) {
      const q = filters.action.toLowerCase();
      logs = logs.filter((l) => l.badge.toLowerCase().includes(q));
    }
    if (filters.user) {
      const q = filters.user.toLowerCase();
      logs = logs.filter((l) => l.meta.toLowerCase().includes(q));
    }
    if (filters.entity) {
      const q = filters.entity.toLowerCase();
      logs = logs.filter((l) => l.title.toLowerCase().includes(q));
    }
    if (filters.dateFrom) {
      logs = logs.filter((l) => !l.createdAt || l.createdAt >= filters.dateFrom!);
    }
    if (filters.dateTo) {
      logs = logs.filter((l) => !l.createdAt || l.createdAt <= filters.dateTo!);
    }
    const total = logs.length;
    return { items: logs.slice(offset, offset + limit), total };
  }

  async exportCsv(filters: AuditLogFilter = {}) {
    const { items: logs } = await this.listLogs({ ...filters, limit: 200 });
    const rows = logs.map((log) => [
      log.id,
      this.escapeFormula(log.badge),
      this.escapeFormula(log.title),
      this.escapeFormula(log.meta),
      this.escapeFormula(log.ipAddress ?? ""),
      this.escapeFormula(log.createdAt ?? ""),
    ]);
    const header = ["ID", "Action", "Title", "Meta", "IP", "Timestamp"];
    return [header, ...rows]
      .map((row) => row.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(","))
      .join("\n");
  }

  private escapeFormula(value: string): string {
    if (/^[=+\-@\t\r]/.test(value)) {
      return `'${value}`;
    }
    return value;
  }
}

export const auditService = new AuditService();
