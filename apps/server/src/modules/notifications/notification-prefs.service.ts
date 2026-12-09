import { repositories } from "../../data";
import { AppError } from "../auth/errors";
import { requirePermission } from "../auth/auth.middleware";

export type NotificationType =
  | "message.created"
  | "message.status"
  | "conversation.assigned"
  | "conversation.updated"
  | "lead.moved"
  | "task.due"
  | "task.completed"
  | "note.created"
  | "system.alert";

export interface NotificationPrefs {
  user_id: string;
  type: NotificationType;
  in_app: boolean;
  email: boolean;
}

export class NotificationPrefsService {
  async getUserPrefs(userId: string) {
    const { data, error } = await (repositories as any)?.db
      .from("notification_prefs")
      .select("*")
      .eq("user_id", userId);

    if (error) throw error;

    if (!data || data.length === 0) {
      // Return default preferences - in_app for all, email for critical
      const defaults: NotificationPrefs[] = [];
      const criticalTypes: NotificationType[] = [
        "system.alert",
      ];
      // We'll return empty and let the UI show defaults
      return { data: [] as NotificationPrefs[], meta: { total: 0 } };
    }

    return { data: data as NotificationPrefs[], meta: { total: data.length } };
  }

  async updateUserPrefs(
    userId: string,
    prefs: { type: NotificationType; in_app?: boolean; email?: boolean }[]
  ) {
    const results: NotificationPrefs[] = [];

    for (const pref of prefs) {
      // Upsert: if exists, update; if not, create
      const { data, error } = await (repositories as any)?.db
        .from("notification_prefs")
        .upsert(
          {
            user_id: userId,
            type: pref.type,
            in_app: pref.in_app ?? true,
            email: pref.email ?? true,
          },
          {
            onConflict: ["user_id", "type"],
          }
        )
        .select()
        .single();

      if (error) throw error;
      results.push(data as NotificationPrefs);
    }

    return results;
  }
}

export const notificationPrefsService = new NotificationPrefsService();