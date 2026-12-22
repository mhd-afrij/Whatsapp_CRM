import { z } from "zod";

export const workspaceSettingsSchema = z.object({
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
});

export type WorkspaceSettingsState = z.infer<typeof workspaceSettingsSchema> & {
  apiKeyMasked: string;
};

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

export class SettingsService {
  private readonly orgSettings = new Map<string, WorkspaceSettingsState>();

  getSettings(orgKey = "default"): WorkspaceSettingsState {
    const current = this.orgSettings.get(orgKey) ?? { ...DEFAULT_SETTINGS };
    this.orgSettings.set(orgKey, current);
    return { ...current };
  }

  updateSettings(
    orgKey = "default",
    patch: z.infer<typeof workspaceSettingsSchema>,
  ): WorkspaceSettingsState {
    const current = this.getSettings(orgKey);
    const next: WorkspaceSettingsState = {
      ...current,
      ...patch,
      apiKeyMasked: current.apiKeyMasked,
    };
    this.orgSettings.set(orgKey, next);
    return { ...next };
  }
}

export const settingsService = new SettingsService();
