"use client";

import { useEffect, useState } from "react";
import type { NotificationEventType } from "@whatsapp-crm/shared";
import {
  ArrowRight,
  Bell,
  Download,
  Lock,
  LogOut,
  Mail,
  MessageSquare,
  Plus,
  Shield,
  ShieldAlert,
  Trash2,
  Volume2,
  Zap,
} from "lucide-react";
import {
  FormDrawer,
  PageHeader,
  SearchInput,
  StatusBadge,
} from "@/components/shared/CrmPrimitives";
import { API_BASE } from "@/lib/api";
import {
  settingsApi,
  type ActiveSession,
  type AuditLogItem,
  type AutomationRule,
  type BillingSummary,
  type NotificationPref,
  type TeamMember,
  type WorkspaceSettings,
} from "@/lib/settings-api";
import {
  dangerBtnCls,
  inputCls,
  primaryBtnCls,
  secondaryBtnCls,
  SectionErrorBanner,
  SectionSkeleton,
  ToggleSwitch,
} from "./SettingsShared";

export function AutomationsSection() {
  const [rules, setRules] = useState<AutomationRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [trigger, setTrigger] = useState("Message Received");
  const [action, setAction] = useState("Send Welcome Message");
  const [search, setSearch] = useState("");

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      setRules(await settingsApi.listAutomations());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load automations");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    settingsApi
      .listAutomations()
      .then((res) => {
        if (active) setRules(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load automations");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) return <SectionSkeleton />;
  if (error) return <SectionErrorBanner message={error} onRetry={load} />;

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumb={["Settings", "Automations"]}
        title="Automations"
        description="Create automated workflows to save time. Disabled rules never execute."
        actions={
          <button type="button" onClick={() => setCreateOpen(true)} className={primaryBtnCls}>
            <Plus className="h-4 w-4" />
            New Automation
          </button>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-white/[0.08] bg-[#0E151F] p-4">
          <p className="text-xs text-[#8996A8]">Total Rules</p>
          <p className="text-2xl font-semibold text-[#F1F5F9] tabular-nums mt-1">{rules.length}</p>
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-[#0E151F] p-4">
          <p className="text-xs text-[#8996A8]">Active Rules</p>
          <p className="text-2xl font-semibold text-[#00D6A0] tabular-nums mt-1">
            {rules.filter((r) => r.enabled).length}
          </p>
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-[#0E151F] p-4">
          <p className="text-xs text-[#8996A8]">Paused Rules</p>
          <p className="text-2xl font-semibold text-[#8996A8] tabular-nums mt-1">
            {rules.filter((r) => !r.enabled).length}
          </p>
        </div>
      </div>

      <SearchInput
        value={search}
        onChange={setSearch}
        placeholder="Search automation rules..."
        className="max-w-xs"
      />

      <div className="space-y-3">
        {rules
          .filter((r) => {
            if (!search.trim()) return true;
            const q = search.trim().toLowerCase();
            return (
              r.name.toLowerCase().includes(q) ||
              r.trigger.toLowerCase().includes(q)
            );
          })
          .map((rule) => (
          <div
            key={rule.id}
            className="rounded-xl border border-white/[0.08] bg-[#0E151F] p-4 space-y-3"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <div className="rounded-lg border border-sky-500/25 bg-sky-500/10 px-3 py-2 text-xs">
                  <span className="text-[#8996A8] flex items-center gap-1">
                    <MessageSquare className="h-3 w-3 text-sky-400" />
                    When
                  </span>
                  <p className="font-medium text-[#F1F5F9] mt-0.5">{rule.trigger}</p>
                </div>
                <ArrowRight className="h-4 w-4 text-[#64748B]" />
                <div className="rounded-lg border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-xs">
                  <span className="text-[#8996A8] flex items-center gap-1">
                    <Zap className="h-3 w-3 text-amber-400" />
                    Then
                  </span>
                  <p className="font-medium text-[#F1F5F9] mt-0.5">
                    {rule.actions[0] ?? rule.name}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <ToggleSwitch
                  label={rule.name}
                  checked={rule.enabled}
                  onChange={async (enabled) => {
                    setRules((prev) =>
                      prev.map((r) => (r.id === rule.id ? { ...r, enabled } : r)),
                    );
                    try {
                      await settingsApi.toggleAutomation(rule.id, enabled);
                    } catch {
                      setRules((prev) =>
                        prev.map((r) => (r.id === rule.id ? { ...r, enabled: !enabled } : r)),
                      );
                    }
                  }}
                />
                <button
                  type="button"
                  aria-label={`Delete ${rule.name}`}
                  onClick={async () => {
                    await settingsApi.deleteAutomation(rule.id);
                    await load();
                  }}
                  className="p-1.5 rounded text-red-400 hover:bg-red-500/15"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="text-xs text-[#8996A8] flex flex-wrap gap-4 pt-2 border-t border-white/[0.06]">
              <span>Rule: {rule.name}</span>
              <span>Last run: {rule.lastRunResult ?? "Never"}</span>
            </div>
          </div>
        ))}
      </div>

      <FormDrawer open={createOpen} onOpenChange={setCreateOpen} title="New Automation">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!name.trim()) return;
            await settingsApi.createAutomation({
              name: name.trim(),
              trigger,
              conditions: ["Channel is WhatsApp"],
              actions: [action],
              enabled: true,
            });
            setName("");
            setCreateOpen(false);
            await load();
          }}
          className="space-y-4"
        >
          <div>
            <label htmlFor="auto-name" className="block text-xs font-medium text-[#8996A8] mb-1.5">
              Rule Name
            </label>
            <input id="auto-name" required value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
          </div>
          <div>
            <label htmlFor="auto-trig" className="block text-xs font-medium text-[#8996A8] mb-1.5">
              When (Trigger)
            </label>
            <input id="auto-trig" required value={trigger} onChange={(e) => setTrigger(e.target.value)} className={inputCls} />
          </div>
          <div>
            <label htmlFor="auto-act" className="block text-xs font-medium text-[#8996A8] mb-1.5">
              Then (Action)
            </label>
            <input id="auto-act" required value={action} onChange={(e) => setAction(e.target.value)} className={inputCls} />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCreateOpen(false)} className={secondaryBtnCls}>Cancel</button>
            <button type="submit" className={primaryBtnCls}>Create Rule</button>
          </div>
        </form>
      </FormDrawer>
    </div>
  );
}

const NOTIF_LABELS: Record<NotificationEventType, string> = {
  inbound_message: "New Message Notifications",
  assignment: "Conversation Assignments",
  mention: "Mentions & Replies",
  overdue_followup: "Task & Follow-up Reminders",
  whatsapp_connection: "WhatsApp Connection Alerts",
};

export function NotificationsSection() {
  const [channel, setChannel] = useState<"in_app" | "email" | "push">("in_app");
  const [prefs, setPrefs] = useState<NotificationPref[]>([]);
  const [ws, setWs] = useState<WorkspaceSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [p, w] = await Promise.all([
        settingsApi.listNotificationPrefs(),
        settingsApi.getWorkspace(),
      ]);
      setPrefs(p);
      setWs(w);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load notifications");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    Promise.all([settingsApi.listNotificationPrefs(), settingsApi.getWorkspace()])
      .then(([p, w]) => {
        if (!active) return;
        setPrefs(p);
        setWs(w);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load notifications");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) return <SectionSkeleton />;
  if (error) return <SectionErrorBanner message={error} onRetry={load} />;

  const toggle = async (type: NotificationEventType, val: boolean) => {
    setPrefs((prev) =>
      prev.map((p) => (p.type === type ? { ...p, [channel]: val } : p)),
    );
    try {
      await settingsApi.updateNotificationPrefs([{ type, [channel]: val }]);
    } catch {
      setPrefs((prev) =>
        prev.map((p) => (p.type === type ? { ...p, [channel]: !val } : p)),
      );
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumb={["Settings", "Notifications"]}
        title="Notifications"
        description="Configure your personal notification channels and workspace alert defaults."
      />

      <div className="grid grid-cols-1 md:grid-cols-12 rounded-xl border border-white/[0.08] bg-[#0E151F] overflow-hidden">
        <div className="md:col-span-4 border-b md:border-b-0 md:border-e border-white/[0.07] p-3 space-y-1 bg-[#0B111A]/60">
          {[
            { id: "in_app" as const, label: "In-App", icon: Bell },
            { id: "email" as const, label: "Email", icon: Mail },
            { id: "push" as const, label: "Push & Sound", icon: Volume2 },
          ].map((c) => {
            const Icon = c.icon;
            const active = channel === c.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setChannel(c.id)}
                className={
                  active
                    ? "w-full flex items-center gap-2.5 rounded-lg bg-[#00D6A0]/15 px-3 py-2.5 text-sm font-medium text-[#00D6A0]"
                    : "w-full flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-[#94A3B8] hover:bg-white/[0.04]"
                }
              >
                <Icon className="h-4 w-4" />
                {c.label}
              </button>
            );
          })}
        </div>

        <div className="md:col-span-8 p-4 divide-y divide-white/[0.06]">
          {prefs.map((pref) => (
            <ToggleSwitch
              key={pref.type}
              label={NOTIF_LABELS[pref.type]}
              checked={pref[channel]}
              onChange={(next) => toggle(pref.type, next)}
            />
          ))}
        </div>
      </div>

      {ws ? (
        <div className="rounded-xl border border-white/[0.08] bg-[#0E151F] p-4">
          <h3 className="text-sm font-semibold text-[#F1F5F9] mb-2">
            Workspace Defaults (Admin)
          </h3>
          <ToggleSwitch
            label="Email alerts enabled by default"
            checked={ws.emailAlerts}
            onChange={async (emailAlerts) => {
              const updated = await settingsApi.updateWorkspace({ emailAlerts });
              setWs(updated);
            }}
          />
          <ToggleSwitch
            label="Desktop push alerts enabled by default"
            checked={ws.desktopAlerts}
            onChange={async (desktopAlerts) => {
              const updated = await settingsApi.updateWorkspace({ desktopAlerts });
              setWs(updated);
            }}
          />
        </div>
      ) : null}
    </div>
  );
}

export function SecuritySection() {
  const [subTab, setSubTab] = useState<"auth" | "sessions" | "access">("auth");
  const [ws, setWs] = useState<WorkspaceSettings | null>(null);
  const [sessions, setSessions] = useState<ActiveSession[]>([]);
  const [ipText, setIpText] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [w, s] = await Promise.all([
        settingsApi.getWorkspace(),
        settingsApi.listSessions(),
      ]);
      setWs(w);
      setSessions(s);
      setIpText(w.ipAllowlist.join("\n"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load security settings");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    Promise.all([settingsApi.getWorkspace(), settingsApi.listSessions()])
      .then(([w, s]) => {
        if (!active) return;
        setWs(w);
        setSessions(s);
        setIpText(w.ipAllowlist.join("\n"));
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load security settings");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) return <SectionSkeleton />;
  if (error || !ws) return <SectionErrorBanner message={error ?? "Unavailable"} onRetry={load} />;

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumb={["Settings", "Security"]}
        title="Security Settings"
        description="Manage authentication policies, active sessions, IP access control, and data exports."
      />
      {msg ? (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-200">
          {msg}
        </div>
      ) : null}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-white/[0.08] bg-[#0E151F] p-4">
          <p className="text-xs text-[#8996A8]">Two-Factor Auth</p>
          <p className="text-lg font-semibold text-[#F1F5F9] mt-1">
            {ws.twoFactorRequired ? "Required" : "Optional"}
          </p>
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-[#0E151F] p-4">
          <p className="text-xs text-[#8996A8]">Active Sessions</p>
          <p className="text-lg font-semibold text-[#00D6A0] tabular-nums mt-1">{sessions.length}</p>
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-[#0E151F] p-4">
          <p className="text-xs text-[#8996A8]">IP Allow-list Rules</p>
          <p className="text-lg font-semibold text-[#F1F5F9] tabular-nums mt-1">{ws.ipAllowlist.length}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 rounded-xl border border-white/[0.08] bg-[#0E151F] overflow-hidden">
        <div className="md:col-span-4 border-b md:border-b-0 md:border-e border-white/[0.07] p-4 flex flex-col items-center gap-4 bg-[#0B111A]/60">
          <div className="h-14 w-14 rounded-2xl bg-[#00D6A0]/15 border border-[#00D6A0]/25 flex items-center justify-center text-[#00D6A0]">
            <Shield className="h-7 w-7" />
          </div>
          <div className="w-full space-y-1">
            {[
              { id: "auth" as const, label: "Authentication" },
              { id: "sessions" as const, label: `Sessions (${sessions.length})` },
              { id: "access" as const, label: "Access Control & Export" },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSubTab(item.id)}
                className={
                  subTab === item.id
                    ? "w-full text-left rounded-lg bg-[#00D6A0]/15 px-3 py-2 text-sm font-medium text-[#00D6A0]"
                    : "w-full text-left rounded-lg px-3 py-2 text-sm font-medium text-[#94A3B8] hover:bg-white/[0.04]"
                }
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="md:col-span-8 p-5 space-y-4">
          {subTab === "auth" ? (
            <>
              <ToggleSwitch
                label="Two-Factor Authentication"
                description="Enable 2FA requirement for enhanced workspace security."
                checked={ws.twoFactorRequired}
                onChange={async (twoFactorRequired) => {
                  const updated = await settingsApi.updateWorkspace({ twoFactorRequired });
                  setWs(updated);
                }}
              />
              <div className="flex items-center justify-between gap-4 pt-3 border-t border-white/[0.07]">
                <div>
                  <p className="text-sm font-medium text-[#F1F5F9]">Session Timeout</p>
                  <p className="text-xs text-[#8996A8]">Idle session expiration window</p>
                </div>
                <select
                  aria-label="Session timeout"
                  value={ws.sessionTimeoutMinutes}
                  onChange={async (e) => {
                    const updated = await settingsApi.updateWorkspace({
                      sessionTimeoutMinutes: Number(e.target.value),
                    });
                    setWs(updated);
                  }}
                  className="rounded-lg border border-[#263545] bg-[#0B111A] px-3 py-1.5 text-sm text-[#F1F5F9]"
                >
                  <option value={30}>30 minutes</option>
                  <option value={60}>1 hour</option>
                  <option value={480}>8 hours</option>
                  <option value={1440}>24 hours</option>
                </select>
              </div>
              <div className="pt-3 border-t border-white/[0.07]">
                <label htmlFor="min-pw" className="block text-xs text-[#8996A8] mb-1">
                  Minimum password length
                </label>
                <div className="flex gap-2">
                  <input
                    id="min-pw"
                    type="number"
                    min={8}
                    max={64}
                    value={ws.passwordPolicy.minLength}
                    onChange={(e) =>
                      setWs({
                        ...ws,
                        passwordPolicy: {
                          ...ws.passwordPolicy,
                          minLength: Number(e.target.value),
                        },
                      })
                    }
                    className={inputCls}
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      const updated = await settingsApi.updateWorkspace({
                        passwordPolicy: ws.passwordPolicy,
                      });
                      setWs(updated);
                      setMsg("Authentication policy saved.");
                    }}
                    className={primaryBtnCls}
                  >
                    Save
                  </button>
                </div>
              </div>
            </>
          ) : subTab === "sessions" ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-[#F1F5F9]">Active Sessions</p>
                <button
                  type="button"
                  onClick={async () => {
                    await settingsApi.revokeOtherSessions();
                    await load();
                    setMsg("Signed out all other sessions.");
                  }}
                  className={secondaryBtnCls}
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign out others
                </button>
              </div>
              <div className="divide-y divide-white/[0.06]">
                {sessions.map((s) => (
                  <div key={s.id} className="flex items-center justify-between py-2.5">
                    <div>
                      <p className="text-sm text-[#F1F5F9]">
                        Session {s.id.slice(0, 8)} {s.isCurrent ? "(Current)" : ""}
                      </p>
                      <p className="text-xs text-[#8996A8]">
                        Last used: {new Date(s.lastUsedAt).toLocaleString()}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await settingsApi.revokeSession(s.id);
                        await load();
                      }}
                      className={dangerBtnCls}
                    >
                      Sign out
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <label htmlFor="ip-allow" className="block text-xs font-medium text-[#8996A8] mb-1.5">
                  IP Restrictions (one IP/CIDR per line — verify your IP before saving)
                </label>
                <textarea
                  id="ip-allow"
                  rows={3}
                  value={ipText}
                  onChange={(e) => setIpText(e.target.value)}
                  placeholder="Leave empty to allow all IPs"
                  className={inputCls}
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const ipAllowlist = ipText
                      .split(/\r?\n/)
                      .map((s) => s.trim())
                      .filter(Boolean);
                    if (
                      ipAllowlist.length > 0 &&
                      !window.confirm(
                        "Enabling IP restrictions can lock you out if your current IP address is not included. Continue?",
                      )
                    ) {
                      return;
                    }
                    const updated = await settingsApi.updateWorkspace({ ipAllowlist });
                    setWs(updated);
                    setMsg("IP allow-list updated.");
                  }}
                  className={primaryBtnCls}
                >
                  Save IP Allow-list
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const data = await settingsApi.exportWorkspaceData();
                    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement("a");
                    a.href = url;
                    a.download = "workspace-export.json";
                    a.click();
                    URL.revokeObjectURL(url);
                  }}
                  className={secondaryBtnCls}
                >
                  <Download className="h-4 w-4" />
                  Export Workspace Data
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function AuditLogSection() {
  const [items, setItems] = useState<AuditLogItem[]>([]);
  const [total, setTotal] = useState(0);
  const [userFilter, setUserFilter] = useState("");
  const [actionFilter, setActionFilter] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const limit = 20;

  const load = async (nextOffset = offset) => {
    setLoading(true);
    setError(null);
    try {
      const res = await settingsApi.listAuditLogs({
        user: userFilter || undefined,
        action: actionFilter || undefined,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        limit,
        offset: nextOffset,
      });
      setItems(res.items);
      setTotal(res.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load audit log");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    settingsApi
      .listAuditLogs({ limit, offset: 0 })
      .then((res) => {
        if (!active) return;
        setItems(res.items);
        setTotal(res.total);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load audit log");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) return <SectionSkeleton />;
  if (error) return <SectionErrorBanner message={error} onRetry={() => load(offset)} />;

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumb={["Settings", "Audit Log"]}
        title="Audit Log"
        description={`Read-only security and settings change history (${total} entries).`}
        actions={
          <a
            href={`${API_BASE}/api/v1/audit-logs/export.csv`}
            target="_blank"
            rel="noreferrer"
            className={secondaryBtnCls}
          >
            <Download className="h-4 w-4" />
            Export CSV
          </a>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <input
          placeholder="Filter by user email"
          value={userFilter}
          onChange={(e) => setUserFilter(e.target.value)}
          className={inputCls}
        />
        <input
          placeholder="Filter by action"
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value)}
          className={inputCls}
        />
        <input
          type="date"
          aria-label="Date from"
          value={dateFrom}
          onChange={(e) => setDateFrom(e.target.value)}
          className={inputCls}
        />
        <input
          type="date"
          aria-label="Date to"
          value={dateTo}
          onChange={(e) => setDateTo(e.target.value)}
          className={inputCls}
        />
        <button
          type="button"
          onClick={() => {
            setOffset(0);
            void load(0);
          }}
          className={primaryBtnCls}
        >
          Apply Filters
        </button>
      </div>

      <div className="rounded-xl border border-white/[0.08] bg-[#0E151F] divide-y divide-white/[0.06]">
        {items.map((log) => (
          <div key={log.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-3">
            <div>
              <p className="text-sm font-medium text-[#F1F5F9]">{log.title}</p>
              <p className="text-xs text-[#8996A8]">
                {log.meta} {log.ipAddress ? `· IP ${log.ipAddress}` : ""}
              </p>
            </div>
            <StatusBadge label={log.badge} tone="success" />
          </div>
        ))}
      </div>

      <div className="flex items-center justify-between text-xs text-[#8996A8]">
        <span>Showing {items.length} of {total}</span>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={offset === 0}
            onClick={() => {
              const next = Math.max(0, offset - limit);
              setOffset(next);
              void load(next);
            }}
            className={secondaryBtnCls}
          >
            Previous
          </button>
          <button
            type="button"
            disabled={offset + limit >= total}
            onClick={() => {
              const next = offset + limit;
              setOffset(next);
              void load(next);
            }}
            className={secondaryBtnCls}
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
}

export function BillingSection() {
  const [subTab, setSubTab] = useState<"history" | "payment" | "invoices">("history");
  const [billing, setBilling] = useState<BillingSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      setBilling(await settingsApi.getBilling());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load billing summary");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    settingsApi
      .getBilling()
      .then((res) => {
        if (active) setBilling(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load billing summary");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) return <SectionSkeleton />;
  if (error || !billing) return <SectionErrorBanner message={error ?? "Unavailable"} onRetry={load} />;

  const msgPct = Math.min(
    100,
    Math.round(
      (billing.usage.messagesThisMonth.used /
        Math.max(1, billing.usage.messagesThisMonth.limit)) *
        100,
    ),
  );

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumb={["Settings", "Billing & Plan"]}
        title="Billing & Plan"
        description={`Manage your subscription and workspace usage · Renews ${billing.renewalDate}`}
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="rounded-xl border border-white/[0.08] bg-[#0E151F] p-5 space-y-3">
          <p className="text-xs text-[#8996A8]">Current Plan</p>
          <p className="text-xl font-bold text-[#F1F5F9]">{billing.plan}</p>
          <p className="text-sm text-[#94A3B8] tabular-nums">$99 / month</p>
          <StatusBadge label={billing.status} tone="success" />
        </div>

        <div className="rounded-xl border border-white/[0.08] bg-[#0E151F] p-5 space-y-3">
          <p className="text-xs text-[#8996A8]">Usage This Month</p>
          <div className="flex items-baseline justify-between">
            <p className="text-xl font-bold text-[#F1F5F9] tabular-nums">
              {billing.usage.messagesThisMonth.used.toLocaleString()} /{" "}
              {billing.usage.messagesThisMonth.limit.toLocaleString()}
            </p>
            <span className="text-xs font-semibold text-[#00D6A0] tabular-nums">
              {msgPct}%
            </span>
          </div>
          <p className="text-xs text-[#8996A8]">Messages</p>
          <div className="h-2 rounded-full bg-[#182330] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#00D6A0]"
              style={{ width: `${msgPct}%` }}
            />
          </div>
          <div className="space-y-2 pt-1">
            {[
              { label: "Contacts", ...billing.usage.contacts },
              { label: "Active Agents", ...billing.usage.agents },
            ].map((item) => {
              const pct = Math.min(
                100,
                Math.round((item.used / Math.max(1, item.limit)) * 100),
              );
              return (
                <div key={item.label} className="space-y-1">
                  <div className="flex justify-between text-xs text-[#8996A8] tabular-nums">
                    <span>{item.label}</span>
                    <span>{item.used.toLocaleString()} / {item.limit.toLocaleString()} ({pct}%)</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[#182330] overflow-hidden">
                    <div className="h-full rounded-full bg-[#00D6A0]" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-6 border-b border-white/[0.07]">
        {[
          { id: "history" as const, label: "Billing History" },
          { id: "payment" as const, label: "Payment Method" },
          { id: "invoices" as const, label: "Invoices" },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={
              subTab === t.id
                ? "pb-2.5 text-sm font-medium text-[#00D6A0] border-b-2 border-[#00D6A0]"
                : "pb-2.5 text-sm font-medium text-[#8996A8] hover:text-[#F1F5F9]"
            }
          >
            {t.label}
          </button>
        ))}
      </div>

      {subTab === "payment" ? (
        <div className="rounded-xl border border-white/[0.08] bg-[#0E151F] p-5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Lock className="h-4 w-4 text-[#00D6A0]" />
            <div>
              <p className="text-sm font-medium text-[#F1F5F9]">Workspace Invoice Billing</p>
              <p className="text-xs text-[#8996A8]">Managed by organization owner</p>
            </div>
          </div>
          <StatusBadge label="Active" tone="success" />
        </div>
      ) : (
        <div className="rounded-xl border border-white/[0.08] bg-[#0E151F] divide-y divide-white/[0.06]">
          {billing.invoices.map((inv) => (
            <div key={inv.id} className="flex items-center justify-between px-4 py-3 text-sm">
              <span className="font-mono text-[#F1F5F9]">{inv.id}</span>
              <span className="text-[#8996A8]">{inv.date}</span>
              <span className="text-[#F1F5F9] tabular-nums">{inv.amount}</span>
              <StatusBadge label={inv.status} tone="success" />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function DangerZoneSection() {
  const [wsName, setWsName] = useState("");
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [targetUserId, setTargetUserId] = useState("");
  const [transferPassword, setTransferPassword] = useState("");
  const [transferConfirm, setTransferConfirm] = useState("");
  const [deleteNameConfirm, setDeleteNameConfirm] = useState("");
  const [deletePassword, setDeletePassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    void Promise.all([settingsApi.getWorkspace(), settingsApi.listUsers()])
      .then(([w, u]) => {
        setWsName(w.workspaceName);
        setMembers(u.filter((m) => m.role.slug !== "owner" && m.status === "active"));
      })
      .catch(() => {});
  }, []);

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumb={["Settings", "Danger Zone"]}
        title="Danger Zone"
        description="Irreversible workspace actions. Both actions require password verification and are logged in the audit trail."
      />
      {error ? <SectionErrorBanner message={error} /> : null}
      {msg ? (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-200">
          {msg}
        </div>
      ) : null}

      <div className="rounded-xl border border-amber-500/30 bg-[#0E151F] p-5 space-y-3">
        <h3 className="text-sm font-semibold text-amber-200">Transfer ownership</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <select
            aria-label="New owner"
            value={targetUserId}
            onChange={(e) => setTargetUserId(e.target.value)}
            className={inputCls}
          >
            <option value="">Select active member</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>{m.name} ({m.email})</option>
            ))}
          </select>
          <input
            type="password"
            placeholder="Your password"
            value={transferPassword}
            onChange={(e) => setTransferPassword(e.target.value)}
            className={inputCls}
          />
          <input
            placeholder='Type "TRANSFER"'
            value={transferConfirm}
            onChange={(e) => setTransferConfirm(e.target.value)}
            className={inputCls}
          />
        </div>
        <button
          type="button"
          disabled={transferConfirm !== "TRANSFER" || !targetUserId || !transferPassword}
          onClick={async () => {
            setError(null);
            try {
              await settingsApi.transferOwnership({
                targetUserId,
                password: transferPassword,
                confirmation: transferConfirm,
              });
              setMsg("Ownership transferred.");
            } catch (err) {
              setError(err instanceof Error ? err.message : "Transfer failed");
            }
          }}
          className={dangerBtnCls}
        >
          Transfer ownership
        </button>
      </div>

      <div className="rounded-xl border border-red-500/40 bg-red-500/5 p-5 space-y-3">
        <div className="flex items-center gap-2 text-red-300">
          <ShieldAlert className="h-4 w-4" />
          <h3 className="text-sm font-semibold">Delete workspace</h3>
        </div>
        <p className="text-xs text-[#8996A8]">
          Type <span className="font-mono text-[#F1F5F9]">{wsName || "workspace name"}</span> and your password to permanently archive this workspace.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            aria-label="Confirm workspace name"
            placeholder={`Type ${wsName || "workspace name"}`}
            value={deleteNameConfirm}
            onChange={(e) => setDeleteNameConfirm(e.target.value)}
            className={inputCls}
          />
          <input
            aria-label="Confirm password"
            type="password"
            placeholder="Your password"
            value={deletePassword}
            onChange={(e) => setDeletePassword(e.target.value)}
            className={inputCls}
          />
        </div>
        <button
          type="button"
          disabled={!wsName || deleteNameConfirm !== wsName || !deletePassword}
          onClick={async () => {
            setError(null);
            try {
              await settingsApi.deleteWorkspace({
                workspaceName: deleteNameConfirm,
                password: deletePassword,
              });
              setMsg("Workspace archived.");
            } catch (err) {
              setError(err instanceof Error ? err.message : "Delete workspace failed");
            }
          }}
          className={dangerBtnCls}
        >
          Delete workspace
        </button>
      </div>
    </div>
  );
}
