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
}

export class AuditService {
  async listLogs(filters: AuditLogFilter = {}) {
    const limit = Math.min(Math.max(filters.limit ?? 50, 1), 200);
    if (isSupabaseAdminConfigured()) {
      const sb = getSupabaseAdminClient();
      let query = sb
        .from("crm_audit_logs")
        .select("id, initials, accent_class, title, meta, badge, created_at")
        .order("created_at", { ascending: false })
        .limit(limit);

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

      const { data, error } = await query;
      if (error) {
        throw new AppError(500, "db_error", "Failed to fetch audit logs");
      }
      return (data ?? []).map((row) => ({
        id: String(row.id),
        initials: String(row.initials),
        accentClass: String(row.accent_class ?? "text-primary"),
        title: String(row.title),
        meta: String(row.meta),
        badge: String(row.badge),
      }));
    }

    let logs = await crmRepository.listAuditLogs();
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
    return logs.slice(0, limit);
  }

  async exportCsv(filters: AuditLogFilter = {}) {
    const logs = await this.listLogs(filters);
    const rows = logs.map((log) => [
      log.id,
      this.escapeFormula(log.badge),
      this.escapeFormula(log.title),
      this.escapeFormula(log.meta),
    ]);
    const header = ["ID", "Badge", "Title", "Meta"];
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
