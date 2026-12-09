"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Bell,
  Building2,
  Check,
  Contact,
  HelpCircle,
  Inbox,
  KeyRound,
  MessageSquare,
  Save,
  Server,
  Shield,
  Users,
  UserCog,
} from "lucide-react";
import { AppShell } from "@/components/crm/AppShell";
import { apiRequest } from "@/lib/api";
import { cn } from "@/lib/utils";

type SectionId =
  | "workspace"
  | "users"
  | "roles"
  | "whatsapp"
  | "inbox"
  | "contacts"
  | "notifications"
  | "security"
  | "integrations"
  | "system";

interface SettingsState {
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

const DEFAULT_SETTINGS: SettingsState = {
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

const SECTIONS: {
  id: SectionId;
  label: string;
  icon: typeof Building2;
  helpTitle: string;
  helpBody: string;
}[] = [
  {
    id: "workspace",
    label: "Workspace",
    icon: Building2,
    helpTitle: "Workspace Preferences",
    helpBody:
      "Configure your organization name, URL slug, default timezone, and interface language used across all CRM reports.",
  },
  {
    id: "users",
    label: "Users & Teams",
    icon: Users,
    helpTitle: "Users & Teams",
    helpBody:
      "Manage active agents, team departments, and capacity limits. Visit Team Management for full member invitations.",
  },
  {
    id: "roles",
    label: "Roles & Permissions",
    icon: UserCog,
    helpTitle: "Access Control",
    helpBody:
      "Define what Admins, Supervisors, and Agents can view, export, or modify inside the Shared Inbox and Pipeline.",
  },
  {
    id: "whatsapp",
    label: "WhatsApp",
    icon: MessageSquare,
    helpTitle: "WhatsApp Connection",
    helpBody:
      "Manage your linked WhatsApp Business number, QR session, and message delivery status from the dedicated WhatsApp Connection page.",
  },
  {
    id: "inbox",
    label: "Inbox & Chat",
    icon: Inbox,
    helpTitle: "Inbox Routing & SLA",
    helpBody:
      "Control how incoming WhatsApp chats are assigned to agents and set response-time SLA targets.",
  },
  {
    id: "contacts",
    label: "Contacts",
    icon: Contact,
    helpTitle: "Contact Sync Rules",
    helpBody:
      "Automatically create CRM contact records for new incoming numbers and prevent duplicate phone entries.",
  },
  {
    id: "notifications",
    label: "Notifications",
    icon: Bell,
    helpTitle: "Alert Channels",
    helpBody:
      "Choose how agents are notified of new unread messages, mentions, and SLA breaches.",
  },
  {
    id: "security",
    label: "Security & Privacy",
    icon: Shield,
    helpTitle: "Security Policies",
    helpBody:
      "Enforce two-factor authentication (2FA) and automatic idle session timeouts for workspace members.",
  },
  {
    id: "integrations",
    label: "Integrations & API",
    icon: KeyRound,
    helpTitle: "Webhooks & API Keys",
    helpBody:
      "Connect external CRMs or automation tools using outbound webhooks and workspace API tokens.",
  },
  {
    id: "system",
    label: "System & Maintenance",
    icon: Server,
    helpTitle: "System Health",
    helpBody:
      "Configure data retention policies, audit log archival, and maintenance mode windows.",
  },
];

const STORAGE_KEY = "crm_workspace_settings_v1";

function ToggleRow({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (val: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-3 border-b border-border last:border-b-0">
      <div>
        <p className="text-[14px] font-medium text-on-surface">{label}</p>
        <p className="text-[12px] text-secondary-text">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors",
          checked ? "bg-primary" : "bg-gray-300",
        )}
      >
        <span
          className={cn(
            "pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition",
            checked ? "translate-x-5" : "translate-x-0",
          )}
        />
      </button>
    </div>
  );
}

export default function SettingsPage() {
  const [activeSection, setActiveSection] = useState<SectionId>("workspace");
  const [settings, setSettings] = useState<SettingsState>(DEFAULT_SETTINGS);
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.resolve()
      .then(() => {
        try {
          const local = localStorage.getItem(STORAGE_KEY);
          if (active && local) {
            setSettings((prev) => ({ ...prev, ...JSON.parse(local) }));
          }
        } catch {
          // ignore storage errors
        }
      })
      .then(() => apiRequest<Partial<SettingsState>>("/api/v1/settings"))
      .then((data) => {
        if (active && data) {
          setSettings((prev) => ({ ...prev, ...data }));
        }
      })
      .catch(() => {
        // Backend endpoint optional; local state + localStorage active
      });

    return () => {
      active = false;
    };
  }, []);

  const updateField = <K extends keyof SettingsState>(
    key: K,
    value: SettingsState[K],
  ) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // ignore storage errors
    }
    try {
      await apiRequest("/api/v1/settings", {
        method: "PUT",
        body: JSON.stringify(settings),
      });
    } catch {
      // Fallback saved in localStorage
    } finally {
      setSaving(false);
      setSavedToast(true);
      setTimeout(() => setSavedToast(false), 2500);
    }
  };

  const currentMeta = SECTIONS.find((s) => s.id === activeSection)!;

  return (
    <AppShell>
      <div className="max-w-7xl mx-auto">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-[28px] leading-9 font-bold text-on-surface">
              Settings
            </h1>
            <p className="text-[14px] text-secondary-text mt-1">
              Manage workspace, team, inbox, security, and integration preferences
            </p>
          </div>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-primary text-white text-[14px] font-semibold hover:opacity-95 disabled:opacity-60 transition cursor-pointer"
          >
            {savedToast ? (
              <>
                <Check className="w-4 h-4" />
                Saved
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                {saving ? "Saving..." : "Save Changes"}
              </>
            )}
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Sidebar Navigation */}
          <aside className="lg:col-span-3 bg-surface border border-border rounded-xl p-2 shadow-sm">
            <nav className="space-y-1">
              {SECTIONS.map((item) => {
                const Icon = item.icon;
                const isActive = item.id === activeSection;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveSection(item.id)}
                    className={cn(
                      "w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-[14px] font-medium transition text-left cursor-pointer",
                      isActive
                        ? "bg-primary/10 text-primary font-semibold"
                        : "text-secondary-text hover:bg-background hover:text-on-surface",
                    )}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>

          {/* Main Content Panel */}
          <main className="lg:col-span-6 bg-surface border border-border rounded-xl p-6 shadow-sm space-y-5">
            <div className="border-b border-border pb-4">
              <h2 className="text-[20px] font-bold text-on-surface">
                {currentMeta.label}
              </h2>
            </div>

            {activeSection === "workspace" && (
              <div className="space-y-4">
                <div>
                  <label className="block text-[13px] font-medium text-on-surface mb-1">
                    Workspace Name
                  </label>
                  <input
                    type="text"
                    value={settings.workspaceName}
                    onChange={(e) => updateField("workspaceName", e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-border bg-background text-[14px]"
                  />
                </div>
                <div>
                  <label className="block text-[13px] font-medium text-on-surface mb-1">
                    Workspace Slug
                  </label>
                  <input
                    type="text"
                    value={settings.workspaceSlug}
                    onChange={(e) => updateField("workspaceSlug", e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-border bg-background text-[14px]"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[13px] font-medium text-on-surface mb-1">
                      Timezone
                    </label>
                    <select
                      value={settings.timezone}
                      onChange={(e) => updateField("timezone", e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-border bg-background text-[14px]"
                    >
                      <option value="Asia/Colombo">Asia/Colombo (GMT+5:30)</option>
                      <option value="Asia/Kolkata">Asia/Kolkata (GMT+5:30)</option>
                      <option value="UTC">UTC</option>
                      <option value="America/New_York">America/New_York</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[13px] font-medium text-on-surface mb-1">
                      Language
                    </label>
                    <select
                      value={settings.language}
                      onChange={(e) => updateField("language", e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-border bg-background text-[14px]"
                    >
                      <option value="English">English</option>
                      <option value="Tamil">Tamil</option>
                      <option value="Sinhala">Sinhala</option>
                    </select>
                  </div>
                </div>
              </div>
            )}

            {activeSection === "users" && (
              <div className="space-y-4">
                <p className="text-[14px] text-secondary-text">
                  Manage active CRM agents, invites, and team assignments.
                </p>
                <div className="p-4 rounded-lg bg-background border border-border flex items-center justify-between">
                  <div>
                    <p className="text-[14px] font-semibold text-on-surface">
                      Team Directory
                    </p>
                    <p className="text-[12px] text-secondary-text">
                      Add or remove agents and assign departments
                    </p>
                  </div>
                  <Link
                    href="/team"
                    className="px-3 py-2 rounded-lg bg-primary text-white text-[13px] font-semibold"
                  >
                    Open Team Management
                  </Link>
                </div>
              </div>
            )}

            {activeSection === "roles" && (
              <div className="space-y-3">
                {[
                  {
                    role: "Admin",
                    desc: "Full access to settings, billing, WhatsApp connection, and team roles.",
                  },
                  {
                    role: "Supervisor",
                    desc: "Can view all shared inboxes, reassign tickets, and export reports.",
                  },
                  {
                    role: "Agent",
                    desc: "Can reply to assigned WhatsApp chats and update contact/pipeline status.",
                  },
                ].map((r) => (
                  <div
                    key={r.role}
                    className="p-4 rounded-lg border border-border bg-background"
                  >
                    <p className="text-[14px] font-semibold text-on-surface">
                      {r.role}
                    </p>
                    <p className="text-[12px] text-secondary-text mt-0.5">
                      {r.desc}
                    </p>
                  </div>
                ))}
              </div>
            )}

            {activeSection === "whatsapp" && (
              <div className="space-y-4">
                <p className="text-[14px] text-secondary-text">
                  WhatsApp QR pairing, connection status, and test messaging are
                  managed on the dedicated WhatsApp Connection page.
                </p>
                <Link
                  href="/whatsapp"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-primary text-white text-[14px] font-semibold"
                >
                  <MessageSquare className="w-4 h-4" />
                  Go to WhatsApp Connection
                </Link>
              </div>
            )}

            {activeSection === "inbox" && (
              <div>
                <ToggleRow
                  label="Auto-Assign Incoming Chats"
                  description="Automatically route new WhatsApp conversations to online agents"
                  checked={settings.autoAssign}
                  onChange={(v) => updateField("autoAssign", v)}
                />
                <ToggleRow
                  label="Round-Robin Distribution"
                  description="Distribute new chats evenly across available agents"
                  checked={settings.defaultRoundRobin}
                  onChange={(v) => updateField("defaultRoundRobin", v)}
                />
                <ToggleRow
                  label="Show Typing Indicator"
                  description="Display typing status to customers when agents compose replies"
                  checked={settings.showTypingIndicator}
                  onChange={(v) => updateField("showTypingIndicator", v)}
                />
                <div className="pt-4">
                  <label className="block text-[13px] font-medium text-on-surface mb-1">
                    First Response SLA (minutes)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={settings.slaMinutes}
                    onChange={(e) =>
                      updateField("slaMinutes", Number(e.target.value) || 1)
                    }
                    className="w-32 px-3 py-2 rounded-lg border border-border bg-background text-[14px]"
                  />
                </div>
              </div>
            )}

            {activeSection === "contacts" && (
              <div>
                <ToggleRow
                  label="Auto-Create Contacts"
                  description="Create a CRM contact automatically when a new phone number messages"
                  checked={settings.autoCreateContact}
                  onChange={(v) => updateField("autoCreateContact", v)}
                />
                <ToggleRow
                  label="Deduplicate by Phone Number"
                  description="Merge incoming threads with existing contacts matching the same E.164 number"
                  checked={settings.dedupeByPhone}
                  onChange={(v) => updateField("dedupeByPhone", v)}
                />
              </div>
            )}

            {activeSection === "notifications" && (
              <div>
                <ToggleRow
                  label="Email Alerts"
                  description="Send email notifications for missed SLA targets and mentions"
                  checked={settings.emailAlerts}
                  onChange={(v) => updateField("emailAlerts", v)}
                />
                <ToggleRow
                  label="Desktop Push Notifications"
                  description="Show browser notifications when new WhatsApp messages arrive"
                  checked={settings.desktopAlerts}
                  onChange={(v) => updateField("desktopAlerts", v)}
                />
                <ToggleRow
                  label="Notification Sound"
                  description="Play a chime for incoming customer replies"
                  checked={settings.soundAlerts}
                  onChange={(v) => updateField("soundAlerts", v)}
                />
              </div>
            )}

            {activeSection === "security" && (
              <div className="space-y-4">
                <ToggleRow
                  label="Require Two-Factor Authentication (2FA)"
                  description="Enforce 2FA for all workspace members on sign-in"
                  checked={settings.twoFactorRequired}
                  onChange={(v) => updateField("twoFactorRequired", v)}
                />
                <div>
                  <label className="block text-[13px] font-medium text-on-surface mb-1">
                    Idle Session Timeout (minutes)
                  </label>
                  <input
                    type="number"
                    min={5}
                    value={settings.sessionTimeoutMinutes}
                    onChange={(e) =>
                      updateField(
                        "sessionTimeoutMinutes",
                        Number(e.target.value) || 15,
                      )
                    }
                    className="w-36 px-3 py-2 rounded-lg border border-border bg-background text-[14px]"
                  />
                </div>
              </div>
            )}

            {activeSection === "integrations" && (
              <div className="space-y-4">
                <div>
                  <label className="block text-[13px] font-medium text-on-surface mb-1">
                    Outbound Webhook URL
                  </label>
                  <input
                    type="url"
                    value={settings.webhookUrl}
                    onChange={(e) => updateField("webhookUrl", e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-border bg-background text-[14px]"
                  />
                </div>
                <div>
                  <label className="block text-[13px] font-medium text-on-surface mb-1">
                    Workspace API Key
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={settings.apiKeyMasked}
                    className="w-full px-3 py-2 rounded-lg border border-border bg-background text-[14px] text-secondary-text font-mono"
                  />
                </div>
              </div>
            )}

            {activeSection === "system" && (
              <div className="space-y-4">
                <ToggleRow
                  label="Maintenance Mode"
                  description="Temporarily pause incoming webhook processing during upgrades"
                  checked={settings.maintenanceMode}
                  onChange={(v) => updateField("maintenanceMode", v)}
                />
                <div>
                  <label className="block text-[13px] font-medium text-on-surface mb-1">
                    Audit Log Retention (days)
                  </label>
                  <input
                    type="number"
                    min={7}
                    value={settings.retentionDays}
                    onChange={(e) =>
                      updateField("retentionDays", Number(e.target.value) || 30)
                    }
                    className="w-36 px-3 py-2 rounded-lg border border-border bg-background text-[14px]"
                  />
                </div>
              </div>
            )}
          </main>

          {/* Contextual Help Panel */}
          <aside className="lg:col-span-3 bg-surface border border-border rounded-xl p-5 shadow-sm space-y-3">
            <div className="flex items-center gap-2 text-primary">
              <HelpCircle className="w-4 h-4" />
              <h3 className="text-[14px] font-bold">Contextual Help</h3>
            </div>
            <p className="text-[14px] font-semibold text-on-surface">
              {currentMeta.helpTitle}
            </p>
            <p className="text-[13px] leading-5 text-secondary-text">
              {currentMeta.helpBody}
            </p>
          </aside>
        </div>
      </div>
    </AppShell>
  );
}
