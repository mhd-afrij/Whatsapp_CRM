import { repositories } from "../../data";
import { AppError } from "../auth/errors";
import { requirePermission } from "../auth/auth.middleware";

export type SettingKey =
  | "workspace_name"
  | "timezone"
  | "inbox_visibility"
  | "round_robin"
  | "media_upload_limit_mb"
  | "media_retention_days";

export interface WorkspaceSettings {
  key: SettingKey;
  value: string;
  updated_at: Date;
  updated_by: string;
}

export class SettingsService {
  async getAllSettings() {
    const { data, error } = await (repositories as any)?.db
      .from("workspace_settings")
      .select("*");

    if (error) throw error;
    return data as WorkspaceSettings[];
  }

  async updateSetting(
    key: SettingKey,
    value: string,
    userId: string
  ) {
    // Validate the key is valid
    const { data: existing, error: notFound } = await (repositories as any)?.db
      .from("workspace_settings")
      .select("*")
      .eq("key", key)
      .single();

    if (notFound) {
      // Create new setting
      const { data, error } = await (repositories as any)?.db
        .from("workspace_settings")
        .insert({ key, value, updated_by: userId })
        .select()
        .single();

      if (error) throw error;

      // Broadcast settings.updated event
      // sockets.emit("settings.updated", { key, value, byUser: userId });

      return data;
    }

    // Update existing setting
    const { data, error } = await (repositories as any)?.db
      .from("workspace_settings")
      .update({ value, updated_by: userId, updated_at: new Date() })
      .eq("key", key)
      .select()
      .single();

    if (error) throw error;

    // Broadcast settings.updated event
    // sockets.emit("settings.updated", { key, value, byUser: userId });

    return data;
  }

  validateKey(key: string): key is SettingKey {
    const validKeys: SettingKey[] = [
      "workspace_name",
      "timezone",
      "inbox_visibility",
      "round_robin",
      "media_upload_limit_mb",
      "media_retention_days",
    ];
    return validKeys.includes(key as SettingKey);
  }
}

export const settingsService = new SettingsService();