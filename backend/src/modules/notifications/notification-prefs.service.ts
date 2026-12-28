import {
  getSupabaseAdminClient,
  isSupabaseAdminConfigured,
} from "../../config/supabase";
import { crmRepository } from "../../db/crm.repository";
import { DEFAULT_ORGANIZATION_ID } from "../settings/settings.service";

export type NotificationType =
  | "inbound_message"
  | "assignment"
  | "mention"
  | "overdue_followup"
  | "whatsapp_connection";

export interface NotificationPrefItem {
  user_id: string;
  type: NotificationType;
  in_app: boolean;
  email: boolean;
  push: boolean;
}

const DEFAULT_NOTIFICATION_PREFS: Omit<NotificationPrefItem, "user_id">[] = [
  { type: "inbound_message", in_app: true, email: false, push: true },
  { type: "assignment", in_app: true, email: true, push: true },
  { type: "mention", in_app: true, email: true, push: true },
  { type: "overdue_followup", in_app: true, email: true, push: false },
  { type: "whatsapp_connection", in_app: true, email: true, push: true },
];

export class NotificationPrefsService {
  private readonly memPrefs = new Map<string, NotificationPrefItem[]>();

  async getUserPrefs(userId: string): Promise<NotificationPrefItem[]> {
    if (isSupabaseAdminConfigured()) {
      const sb = getSupabaseAdminClient();
      const { data, error } = await sb
        .from("notification_prefs")
        .select("user_id, type, in_app, email, push")
        .eq("user_id", userId);

      if (!error && data && data.length > 0) {
        return data as unknown as NotificationPrefItem[];
      }
    }

    const existing = this.memPrefs.get(userId);
    if (existing) {
      return existing;
    }

    const defaults = DEFAULT_NOTIFICATION_PREFS.map((p) => ({
      user_id: userId,
      ...p,
    }));
    this.memPrefs.set(userId, defaults);
    return defaults;
  }

  async updateUserPrefs(
    userId: string,
    prefs: {
      type: NotificationType;
      in_app?: boolean;
      email?: boolean;
      push?: boolean;
    }[],
    actorEmail?: string,
    ipAddress?: string,
  ): Promise<NotificationPrefItem[]> {
    const current = await this.getUserPrefs(userId);
    const byType = new Map(current.map((p) => [p.type, { ...p }]));

    for (const patch of prefs) {
      const prev = byType.get(patch.type) ?? {
        user_id: userId,
        type: patch.type,
        in_app: true,
        email: false,
        push: false,
      };
      byType.set(patch.type, {
        user_id: userId,
        type: patch.type,
        in_app: patch.in_app ?? prev.in_app,
        email: patch.email ?? prev.email,
        push: patch.push ?? prev.push,
      });
    }

    const next = [...byType.values()];
    this.memPrefs.set(userId, next);

    if (isSupabaseAdminConfigured()) {
      const sb = getSupabaseAdminClient();
      for (const item of next) {
        await sb
          .from("notification_prefs")
          .upsert(
            {
              organization_id: DEFAULT_ORGANIZATION_ID,
              user_id: userId,
              type: item.type,
              in_app: item.in_app,
              email: item.email,
              push: item.push,
              updated_at: new Date().toISOString(),
            },
            { onConflict: "user_id,type" },
          );
      }
    }

    await crmRepository.addAuditLog(
      "NF",
      "Updated notification preferences",
      `Updated by ${actorEmail ?? userId}${ipAddress ? ` from ${ipAddress}` : ""}`,
      "Notifications Updated",
      {
        actorId: userId,
        beforeState: current,
        afterState: next,
        ...(ipAddress ? { ipAddress } : {}),
      },
    );

    return next;
  }
}

export const notificationPrefsService = new NotificationPrefsService();
