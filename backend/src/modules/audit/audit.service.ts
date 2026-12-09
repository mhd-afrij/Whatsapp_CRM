import { repositories } from "../../data";
import { AppError } from "../auth/errors";
import { requirePermission } from "../auth/auth.middleware";

export class AuditService {
  async listLogs(filters: {
    user?: string;
    action?: string;
    entity?: string;
    dateFrom?: string;
    dateTo?: string;
    cursor?: string;
  } = {}) {
    const { user, action, entity, dateFrom, dateTo, cursor } = filters;
    let query = (repositories as any)?.db.from("audit_logs").select("*", { count: "Exact" });

    if (user) {
      query = query.eq("actor_id", user);
    }

    if (action) {
      query = query.eq("action", action);
    }

    if (entity) {
      query = query.eq("entity_type", entity);
    }

    if (dateFrom) {
      query = query.gte("at", dateFrom);
    }

    if (dateTo) {
      query = query.lte("at", dateTo);
    }

    if (cursor) {
      query = query.lt("at", cursor);
    }

    const { data, error, count } = await query.order("at", { ascending: false });

    if (error) throw error;

    return {
      data: data as Array<{
        id: string;
        actor_id: string;
        action: string;
        entity_type: string;
        entity_id: string;
        before: string;
        after: string;
        ip: string;
        at: Date;
      }>,
      meta: { total: count || 0 },
    };
  }

  async exportCsv(filters: {
    user?: string;
    action?: string;
    entity?: string;
    dateFrom?: string;
    dateTo?: string;
  } = {}) {
    const logs = await this.listLogs(filters);

    // CSV export with formula escaping to prevent CSV injection
    const rows = logs.data.map((log) => [
      log.at.toISOString(),
      log.actor_id,
      log.action,
      log.entity_type,
      log.entity_id,
      this.escapeFormula(log.before || ""),
      this.escapeFormula(log.after || ""),
      log.ip,
    ]);

    // CSV header
    const header = ["At", "Actor", "Action", "Entity Type", "Entity ID", "Before", "After", "IP"];
    const csv = [header, ...rows]
      .map((row) => row.map((cell) => `"${cell}"`).join(","))
      .join("\n");

    return csv;
  }

  private escapeFormula(value: string): string {
    // Escape formulas to prevent CSV injection
    // If value starts with =, +, -, or @, prefix with a space
    if (/^[=+@-]/.test(value)) {
      return " " + value;
    }
    return value;
  }
}

export const auditService = new AuditService();