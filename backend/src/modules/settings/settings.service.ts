import { z } from "zod";

import { env } from "../../config/env";
import {
  getSupabaseAdminClient,
  isSupabaseAdminConfigured,
} from "../../config/supabase";
import { AppError } from "../auth/errors";

export const DEFAULT_ORGANIZATION_ID =
  "00000000-0000-4000-8000-000000000100";

export const workspaceSettingsSchema = z
  .object({
    workspaceName: z.string().trim().min(1).max(120).optional(),
    workspaceSlug: z.string().trim().min(1).max(120).optional(),
    timezone: z.string().trim().min(1).max(80).optional(),
    language: z.string().trim().min(1).max(40).optional(),
    autoAssign: z.boolean().optional(),
    defaultRoundRobin: z.boolean().optional(),
    slaMinutes: z.coerce.number().int().min(1).max(1440).optional(),
    showTypingIndicator: z.boolean().optional(),
    autoCreateContact: z.boolean().optional(),
    dedupeByPhone: z.boolean().optional(),
    emailAlerts: z.boolean().optional(),
    desktopAlerts: z.boolean().optional(),
    soundAlerts: z.boolean().optional(),
    twoFactorRequired: z.boolean().optional(),
    sessionTimeoutMinutes: z.coerce.number().int().min(5).max(1440).optional(),
    webhookUrl: z.string().trim().url().max(300).optional(),
    maintenanceMode: z.boolean().optional(),
    retentionDays: z.coerce.number().int().min(7).max(3650).optional(),
  })
  .strict();

export type WorkspaceSettingsPatch = z.infer<typeof workspaceSettingsSchema>;

export interface WorkspaceSettingsState {
  workspaceName: string;
  workspaceSlug: string;
  timezone: string;
  language: string;
  autoAssign: boolean;
  defaultRoundRobin: boolean;
  slaMinutes: number;
  showTypingIndicator: boolean;
  autoCreateContact: boolean;
  dedupeByPhone: boolean;
  emailAlerts: boolean;
  desktopAlerts: boolean;
  soundAlerts: boolean;
  twoFactorRequired: boolean;
  sessionTimeoutMinutes: number;
  webhookUrl: string;
  apiKeyMasked: string;
  maintenanceMode: boolean;
  retentionDays: number;
}

const DEFAULT_SETTINGS: WorkspaceSettingsState = {
  workspaceName: "Synthetix Live",
  workspaceSlug: "synthetix-live",
  timezone: "Asia/Colombo",
  language: "English",
  autoAssign: true,
  defaultRoundRobin: true,
  slaMinutes: 15,
  showTypingIndicator: true,
  autoCreateContact: true,
  dedupeByPhone: true,
  emailAlerts: true,
  desktopAlerts: true,
  soundAlerts: false,
  twoFactorRequired: false,
  sessionTimeoutMinutes: 60,
  webhookUrl: "https://api.synthetix.live/webhooks/whatsapp",
  apiKeyMasked: "whsec_live_••••••••••••••••8f92",
  maintenanceMode: false,
  retentionDays: 90,
};

function mapRowToState(row: Record<string, unknown>): WorkspaceSettingsState {
  return {
    workspaceName: String(row.workspace_name ?? DEFAULT_SETTINGS.workspaceName),
    workspaceSlug: String(row.workspace_slug ?? DEFAULT_SETTINGS.workspaceSlug),
    timezone: String(row.timezone ?? DEFAULT_SETTINGS.timezone),
    language: String(row.language ?? DEFAULT_SETTINGS.language),
    autoAssign: Boolean(row.auto_assign ?? DEFAULT_SETTINGS.autoAssign),
    defaultRoundRobin: Boolean(
      row.default_round_robin ?? DEFAULT_SETTINGS.defaultRoundRobin,
    ),
    slaMinutes: Number(row.sla_minutes ?? DEFAULT_SETTINGS.slaMinutes),
    showTypingIndicator: Boolean(
      row.show_typing_indicator ?? DEFAULT_SETTINGS.showTypingIndicator,
    ),
    autoCreateContact: Boolean(
      row.auto_create_contact ?? DEFAULT_SETTINGS.autoCreateContact,
    ),
    dedupeByPhone: Boolean(
      row.dedupe_by_phone ?? DEFAULT_SETTINGS.dedupeByPhone,
    ),
    emailAlerts: Boolean(row.email_alerts ?? DEFAULT_SETTINGS.emailAlerts),
    desktopAlerts: Boolean(
      row.desktop_alerts ?? DEFAULT_SETTINGS.desktopAlerts,
    ),
    soundAlerts: Boolean(row.sound_alerts ?? DEFAULT_SETTINGS.soundAlerts),
    twoFactorRequired: Boolean(
      row.two_factor_required ?? DEFAULT_SETTINGS.twoFactorRequired,
    ),
    sessionTimeoutMinutes: Number(
      row.session_timeout_minutes ?? DEFAULT_SETTINGS.sessionTimeoutMinutes,
    ),
    webhookUrl: String(row.webhook_url ?? DEFAULT_SETTINGS.webhookUrl),
    apiKeyMasked: DEFAULT_SETTINGS.apiKeyMasked,
    maintenanceMode: Boolean(
      row.maintenance_mode ?? DEFAULT_SETTINGS.maintenanceMode,
    ),
    retentionDays: Number(row.retention_days ?? DEFAULT_SETTINGS.retentionDays),
  };
}

function mapStateToRow(
  organizationId: string,
  state: WorkspaceSettingsState,
  updatedBy?: string,
): Record<string, unknown> {
  return {
    organization_id: organizationId,
    workspace_name: state.workspaceName,
    workspace_slug: state.workspaceSlug,
    timezone: state.timezone,
    language: state.language,
    auto_assign: state.autoAssign,
    default_round_robin: state.defaultRoundRobin,
    sla_minutes: state.slaMinutes,
    show_typing_indicator: state.showTypingIndicator,
    auto_create_contact: state.autoCreateContact,
    dedupe_by_phone: state.dedupeByPhone,
    email_alerts: state.emailAlerts,
    desktop_alerts: state.desktopAlerts,
    sound_alerts: state.soundAlerts,
    two_factor_required: state.twoFactorRequired,
    session_timeout_minutes: state.sessionTimeoutMinutes,
    webhook_url: state.webhookUrl,
    maintenance_mode: state.maintenanceMode,
    retention_days: state.retentionDays,
    ...(updatedBy ? { updated_by: updatedBy } : {}),
    updated_at: new Date().toISOString(),
  };
}

export class SettingsService {
  private readonly orgSettings = new Map<string, WorkspaceSettingsState>();

  private requireDbIfProduction() {
    const configured = isSupabaseAdminConfigured();
    if (!configured && env.NODE_ENV === "production") {
      throw new AppError(
        503,
        "db_not_configured",
        "Database persistence is not configured",
      );
    }
    return configured ? getSupabaseAdminClient() : null;
  }

  async getSettings(
    organizationId = DEFAULT_ORGANIZATION_ID,
  ): Promise<WorkspaceSettingsState> {
    const sb = this.requireDbIfProduction();
    if (!sb) {
      const current = this.orgSettings.get(organizationId) ?? {
        ...DEFAULT_SETTINGS,
      };
      this.orgSettings.set(organizationId, current);
      return { ...current };
    }

    const { data, error } = await sb
      .from("workspace_settings")
      .select("*")
      .eq("organization_id", organizationId)
      .maybeSingle();

    if (error) {
      throw new AppError(500, "db_error", "Failed to load workspace settings");
    }

    if (!data) {
      return { ...DEFAULT_SETTINGS };
    }
    return mapRowToState(data as Record<string, unknown>);
  }

  async updateSettings(
    organizationId = DEFAULT_ORGANIZATION_ID,
    patch: WorkspaceSettingsPatch,
    updatedBy?: string,
  ): Promise<WorkspaceSettingsState> {
    const current = await this.getSettings(organizationId);
    const definedPatch = Object.fromEntries(
      Object.entries(patch).filter(([, value]) => value !== undefined),
    ) as Partial<WorkspaceSettingsState>;
    const next: WorkspaceSettingsState = {
      ...current,
      ...definedPatch,
      apiKeyMasked: DEFAULT_SETTINGS.apiKeyMasked,
    };

    const sb = this.requireDbIfProduction();
    if (!sb) {
      this.orgSettings.set(organizationId, next);
      return { ...next };
    }

    const { data, error } = await sb
      .from("workspace_settings")
      .upsert(mapStateToRow(organizationId, next, updatedBy), {
        onConflict: "organization_id",
      })
      .select("*")
      .single();

    if (error || !data) {
      throw new AppError(500, "db_error", "Failed to save workspace settings");
    }

    return mapRowToState(data as Record<string, unknown>);
  }
}

export const settingsService = new SettingsService();
