import {
  afterHoursConfigSchema,
  businessHoursSchema,
  holidayEntrySchema,
  passwordPolicySchema,
  type AfterHoursConfig,
  type BusinessHours,
  type HolidayEntry,
  type PasswordPolicy,
} from "@whatsapp-crm/shared";
import { z } from "zod";

import { env } from "../../config/env";
import {
  getSupabaseAdminClient,
  isSupabaseAdminConfigured,
} from "../../config/supabase";
import { crmRepository } from "../../db/crm.repository";
import { AppError } from "../auth/errors";
import { formatE164Phone } from "../whatsapp/phone";

export const DEFAULT_ORGANIZATION_ID =
  "00000000-0000-4000-8000-000000000100";

export const DEFAULT_BUSINESS_HOURS: BusinessHours = {
  monday: { open: "09:00", close: "18:00", closed: false, is24Hours: false, intervals: [{ start: "09:00", end: "18:00" }] },
  tuesday: { open: "09:00", close: "18:00", closed: false, is24Hours: false, intervals: [{ start: "09:00", end: "18:00" }] },
  wednesday: { open: "09:00", close: "18:00", closed: false, is24Hours: false, intervals: [{ start: "09:00", end: "18:00" }] },
  thursday: { open: "09:00", close: "18:00", closed: false, is24Hours: false, intervals: [{ start: "09:00", end: "18:00" }] },
  friday: { open: "09:00", close: "18:00", closed: false, is24Hours: false, intervals: [{ start: "09:00", end: "18:00" }] },
  saturday: { open: "10:00", close: "14:00", closed: true, is24Hours: false, intervals: [{ start: "10:00", end: "14:00" }] },
  sunday: { open: "10:00", close: "14:00", closed: true, is24Hours: false, intervals: [{ start: "10:00", end: "14:00" }] },
};

export const DEFAULT_AFTER_HOURS_CONFIG: AfterHoursConfig = {
  autoOutOfOfficeEnabled: true,
  outOfOfficeMessage:
    "Thanks for messaging us! Our team is currently offline and will reply as soon as business hours resume.",
  welcomeMessageEnabled: true,
  welcomeMessage:
    "Hello! Welcome to CRM Workspace. How can we help you today?",
  pauseSlaOutsideHours: true,
  markAgentsUnavailableAfterHours: true,
};

export const DEFAULT_PASSWORD_POLICY: PasswordPolicy = {
  minLength: 8,
  requireUppercase: false,
  requireNumber: false,
  requireSpecial: false,
  expiryDays: 0,
};

export const workspaceSettingsSchema = z
  .object({
    workspaceName: z.string().trim().min(1).max(120).optional(),
    workspaceSlug: z.string().trim().min(1).max(120).optional(),
    logoUrl: z.string().trim().max(2_800_000).optional(),
    description: z.string().trim().max(500).optional(),
    website: z
      .union([z.literal(""), z.string().trim().url().max(300)])
      .optional(),
    contactEmail: z
      .union([z.literal(""), z.string().trim().email().max(160)])
      .optional(),
    contactPhone: z.string().trim().max(32).optional(),
    timezone: z.string().trim().min(1).max(80).optional(),
    language: z.string().trim().min(1).max(40).optional(),
    currency: z.string().trim().min(3).max(8).optional(),
    dateFormat: z.string().trim().min(1).max(32).optional(),
    timeFormat: z.enum(["12h", "24h"]).optional(),
    weekStartDay: z
      .enum(["monday", "sunday", "saturday"])
      .optional(),
    numberFormat: z.string().trim().min(1).max(24).optional(),
    businessHours: businessHoursSchema.optional(),
    holidays: z.array(holidayEntrySchema).max(100).optional(),
    afterHoursConfig: afterHoursConfigSchema.optional(),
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
    twoFactorRoles: z.array(z.string().trim().min(1)).max(20).optional(),
    sessionTimeoutMinutes: z.coerce.number().int().min(5).max(1440).optional(),
    ipAllowlist: z.array(z.string().trim().min(1).max(64)).max(50).optional(),
    passwordPolicy: passwordPolicySchema.optional(),
    notificationDefaults: z
      .record(
        z.string(),
        z.object({
          inApp: z.boolean(),
          email: z.boolean(),
          push: z.boolean(),
        }),
      )
      .optional(),
    webhookUrl: z.string().trim().url().max(300).optional(),
    maintenanceMode: z.boolean().optional(),
    retentionDays: z.coerce.number().int().min(7).max(3650).optional(),
  })
  .strict();

export type WorkspaceSettingsPatch = z.infer<typeof workspaceSettingsSchema>;

export interface WorkspaceSettingsState {
  workspaceName: string;
  workspaceSlug: string;
  logoUrl: string;
  description: string;
  website: string;
  contactEmail: string;
  contactPhone: string;
  timezone: string;
  language: string;
  currency: string;
  dateFormat: string;
  timeFormat: "12h" | "24h";
  weekStartDay: "monday" | "sunday" | "saturday";
  numberFormat: string;
  businessHours: BusinessHours;
  holidays: HolidayEntry[];
  afterHoursConfig: AfterHoursConfig;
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
  twoFactorRoles: string[];
  sessionTimeoutMinutes: number;
  ipAllowlist: string[];
  passwordPolicy: PasswordPolicy;
  notificationDefaults: Record<
    string,
    { inApp: boolean; email: boolean; push: boolean }
  >;
  webhookUrl: string;
  apiKeyMasked: string;
  maintenanceMode: boolean;
  retentionDays: number;
  deletedAt: string | null;
}

const DEFAULT_SETTINGS: WorkspaceSettingsState = {
  workspaceName: "Synthetix Live",
  workspaceSlug: "synthetix-live",
  logoUrl: "",
  description: "",
  website: "",
  contactEmail: "",
  contactPhone: "",
  timezone: "Asia/Colombo",
  language: "English",
  currency: "USD",
  dateFormat: "MMM d, yyyy",
  timeFormat: "12h",
  weekStartDay: "monday",
  numberFormat: "1,234.56",
  businessHours: structuredClone(DEFAULT_BUSINESS_HOURS),
  holidays: [],
  afterHoursConfig: { ...DEFAULT_AFTER_HOURS_CONFIG },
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
  twoFactorRoles: ["owner", "administrator"],
  sessionTimeoutMinutes: 60,
  ipAllowlist: [],
  passwordPolicy: { ...DEFAULT_PASSWORD_POLICY },
  notificationDefaults: {
    inbound_message: { inApp: true, email: false, push: true },
    assignment: { inApp: true, email: true, push: true },
    mention: { inApp: true, email: true, push: true },
    overdue_followup: { inApp: true, email: true, push: false },
    whatsapp_connection: { inApp: true, email: true, push: true },
  },
  webhookUrl: "https://api.synthetix.live/webhooks/whatsapp",
  apiKeyMasked: "whsec_live_••••••••••••••••8f92",
  maintenanceMode: false,
  retentionDays: 90,
  deletedAt: null,
};

function mapRowToState(row: Record<string, unknown>): WorkspaceSettingsState {
  const bh = row.business_hours as BusinessHours | undefined;
  const pp = row.password_policy as PasswordPolicy | undefined;
  const nd = row.notification_defaults as
    | WorkspaceSettingsState["notificationDefaults"]
    | undefined;
  const holidays = Array.isArray(row.holidays)
    ? (row.holidays as HolidayEntry[])
    : [];
  const ah = row.after_hours_config as AfterHoursConfig | undefined;
  return {
    workspaceName: String(row.workspace_name ?? DEFAULT_SETTINGS.workspaceName),
    workspaceSlug: String(row.workspace_slug ?? DEFAULT_SETTINGS.workspaceSlug),
    logoUrl: String(row.logo_url ?? DEFAULT_SETTINGS.logoUrl),
    description: String(row.description ?? ""),
    website: String(row.website ?? ""),
    contactEmail: String(row.contact_email ?? ""),
    contactPhone: String(row.contact_phone ?? ""),
    timezone: String(row.timezone ?? DEFAULT_SETTINGS.timezone),
    language: String(row.language ?? DEFAULT_SETTINGS.language),
    currency: String(row.currency ?? DEFAULT_SETTINGS.currency),
    dateFormat: String(row.date_format ?? DEFAULT_SETTINGS.dateFormat),
    timeFormat: row.time_format === "24h" ? "24h" : "12h",
    weekStartDay:
      row.week_start_day === "sunday" || row.week_start_day === "saturday"
        ? row.week_start_day
        : "monday",
    numberFormat: String(row.number_format ?? DEFAULT_SETTINGS.numberFormat),
    businessHours: bh && typeof bh === "object" ? bh : structuredClone(DEFAULT_BUSINESS_HOURS),
    holidays,
    afterHoursConfig:
      ah && typeof ah === "object" && Object.keys(ah).length > 0
        ? { ...DEFAULT_AFTER_HOURS_CONFIG, ...ah }
        : { ...DEFAULT_AFTER_HOURS_CONFIG },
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
    twoFactorRoles: Array.isArray(row.two_factor_roles)
      ? (row.two_factor_roles as string[])
      : [...DEFAULT_SETTINGS.twoFactorRoles],
    sessionTimeoutMinutes: Number(
      row.session_timeout_minutes ?? DEFAULT_SETTINGS.sessionTimeoutMinutes,
    ),
    ipAllowlist: Array.isArray(row.ip_allowlist)
      ? (row.ip_allowlist as string[])
      : [],
    passwordPolicy:
      pp && typeof pp === "object" ? pp : { ...DEFAULT_PASSWORD_POLICY },
    notificationDefaults:
      nd && typeof nd === "object" && Object.keys(nd).length > 0
        ? nd
        : structuredClone(DEFAULT_SETTINGS.notificationDefaults),
    webhookUrl: String(row.webhook_url ?? DEFAULT_SETTINGS.webhookUrl),
    apiKeyMasked: DEFAULT_SETTINGS.apiKeyMasked,
    maintenanceMode: Boolean(
      row.maintenance_mode ?? DEFAULT_SETTINGS.maintenanceMode,
    ),
    retentionDays: Number(row.retention_days ?? DEFAULT_SETTINGS.retentionDays),
    deletedAt: row.deleted_at ? String(row.deleted_at) : null,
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
    logo_url: state.logoUrl,
    description: state.description,
    website: state.website,
    contact_email: state.contactEmail,
    contact_phone: state.contactPhone,
    timezone: state.timezone,
    language: state.language,
    currency: state.currency,
    date_format: state.dateFormat,
    time_format: state.timeFormat,
    week_start_day: state.weekStartDay,
    number_format: state.numberFormat,
    business_hours: state.businessHours,
    holidays: state.holidays,
    after_hours_config: state.afterHoursConfig,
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
    ip_allowlist: state.ipAllowlist,
    password_policy: state.passwordPolicy,
    notification_defaults: state.notificationDefaults,
    webhook_url: state.webhookUrl,
    maintenance_mode: state.maintenanceMode,
    retention_days: state.retentionDays,
    ...(state.deletedAt ? { deleted_at: state.deletedAt } : {}),
    ...(updatedBy ? { updated_by: updatedBy } : {}),
    updated_at: new Date().toISOString(),
  };
}

export class SettingsService {
  private readonly orgSettings = new Map<string, WorkspaceSettingsState>();
  private readonly settingsCache = new Map<
    string,
    { value: WorkspaceSettingsState; expiresAt: number }
  >();
  private static readonly CACHE_TTL_MS = 30_000;

  invalidateCache(organizationId = DEFAULT_ORGANIZATION_ID): void {
    this.settingsCache.delete(organizationId);
  }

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
        businessHours: structuredClone(DEFAULT_BUSINESS_HOURS),
        passwordPolicy: { ...DEFAULT_PASSWORD_POLICY },
        notificationDefaults: structuredClone(
          DEFAULT_SETTINGS.notificationDefaults,
        ),
      };
      this.orgSettings.set(organizationId, current);
      return structuredClone(current);
    }

    if (env.NODE_ENV !== "test") {
      const cached = this.settingsCache.get(organizationId);
      if (cached && cached.expiresAt > Date.now()) {
        return structuredClone(cached.value);
      }
    }

    const { data, error } = await sb
      .from("workspace_settings")
      .select("*")
      .eq("organization_id", organizationId)
      .maybeSingle();

    if (error) {
      throw new AppError(500, "db_error", "Failed to load workspace settings");
    }

    const resolved = !data
      ? structuredClone(DEFAULT_SETTINGS)
      : mapRowToState(data as Record<string, unknown>);
    if (env.NODE_ENV !== "test") {
      this.settingsCache.set(organizationId, {
        value: structuredClone(resolved),
        expiresAt: Date.now() + SettingsService.CACHE_TTL_MS,
      });
    }
    return resolved;
  }

  async updateSettings(
    organizationId = DEFAULT_ORGANIZATION_ID,
    patch: WorkspaceSettingsPatch,
    updatedBy?: string,
    auditMeta?: { actorEmail?: string; ipAddress?: string },
  ): Promise<WorkspaceSettingsState> {
    const current = await this.getSettings(organizationId);
    const definedPatch = Object.fromEntries(
      Object.entries(patch).filter(([, value]) => value !== undefined),
    ) as Partial<WorkspaceSettingsState>;
    if (
      typeof definedPatch.contactPhone === "string" &&
      definedPatch.contactPhone.trim()
    ) {
      const normalized = formatE164Phone(definedPatch.contactPhone);
      if (!normalized) {
        throw new AppError(
          400,
          "validation_error",
          "Enter a valid contact phone number (e.g. +94771234567)",
        );
      }
      definedPatch.contactPhone = normalized;
    }
    const next: WorkspaceSettingsState = {
      ...current,
      ...definedPatch,
      apiKeyMasked: DEFAULT_SETTINGS.apiKeyMasked,
    };

    const sb = this.requireDbIfProduction();
    let saved: WorkspaceSettingsState;
    if (!sb) {
      this.orgSettings.set(organizationId, next);
      saved = structuredClone(next);
    } else {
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
      saved = mapRowToState(data as Record<string, unknown>);
    }

    this.invalidateCache(organizationId);

    const changedKeys = Object.keys(definedPatch);
    if (changedKeys.length > 0) {
      const beforeSlice: Record<string, unknown> = {};
      const afterSlice: Record<string, unknown> = {};
      for (const k of changedKeys) {
        beforeSlice[k] = (current as unknown as Record<string, unknown>)[k];
        afterSlice[k] = (saved as unknown as Record<string, unknown>)[k];
      }
      await crmRepository.addAuditLog(
        "WS",
        `Updated workspace settings (${changedKeys.join(", ")})`,
        `Updated by ${auditMeta?.actorEmail ?? updatedBy ?? "system"}${auditMeta?.ipAddress ? ` from ${auditMeta.ipAddress}` : ""}`,
        "Settings Updated",
        {
          ...(updatedBy ? { actorId: updatedBy } : {}),
          beforeState: beforeSlice,
          afterState: afterSlice,
          ...(auditMeta?.ipAddress ? { ipAddress: auditMeta.ipAddress } : {}),
        },
      );
    }

    return saved;
  }

  async markWorkspaceDeleted(
    organizationId: string,
    actorId: string,
    ipAddress?: string,
  ): Promise<void> {
    this.invalidateCache(organizationId);
    const current = await this.getSettings(organizationId);
    current.deletedAt = new Date().toISOString();
    const sb = this.requireDbIfProduction();
    if (!sb) {
      this.orgSettings.set(organizationId, current);
    } else {
      const { error } = await sb
        .from("workspace_settings")
        .upsert(mapStateToRow(organizationId, current, actorId), {
          onConflict: "organization_id",
        });
      if (error) {
        throw new AppError(500, "db_error", "Failed to archive workspace");
      }
    }
    await crmRepository.addAuditLog(
      "DZ",
      `Workspace "${current.workspaceName}" deleted`,
      `Deleted by ${actorId}${ipAddress ? ` from ${ipAddress}` : ""}`,
      "Workspace Deleted",
      {
        actorId,
        beforeState: { deletedAt: null },
        afterState: { deletedAt: current.deletedAt },
        ...(ipAddress ? { ipAddress } : {}),
      },
    );
  }
}

export const settingsService = new SettingsService();
