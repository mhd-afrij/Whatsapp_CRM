"use client";

import { useEffect, useState } from "react";
import { PhoneNumberInput } from "@/components/ui/PhoneNumberInput";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  FileText,
  MoreVertical,
  Plus,
  QrCode,
  RefreshCw,
  Send,
  ShieldCheck,
} from "lucide-react";
import {
  DataTable,
  EmptyState,
  FormDrawer,
  PageHeader,
  SearchInput,
  StatusBadge,
} from "@/components/shared/CrmPrimitives";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { apiRequest } from "@/lib/api";
import {
  settingsApi,
  SettingsApiError,
  type TemplateItem,
  type WhatsAppCloudConfig,
} from "@/lib/settings-api";
import {
  inputCls,
  primaryBtnCls,
  secondaryBtnCls,
  SectionErrorBanner,
  SectionSkeleton,
} from "./SettingsShared";

interface BaileysAccount {
  id: string;
  name: string;
  phoneNumber: string | null;
  status: string;
  qr: string | null;
  lastConnectedAt: string | null;
}

export function WhatsAppConnectionSection() {
  const [subTab, setSubTab] = useState<"session" | "cloud">("session");
  const [accounts, setAccounts] = useState<BaileysAccount[]>([]);
  const [cfg, setCfg] = useState<WhatsAppCloudConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [actionErr, setActionErr] = useState<string | null>(null);

  const [phoneNumberId, setPhoneNumberId] = useState("");
  const [businessAccountId, setBusinessAccountId] = useState("");
  const [webhookUrl, setWebhookUrl] = useState("");
  const [newAccessToken, setNewAccessToken] = useState("");
  const [testPhone, setTestPhone] = useState("");
  const [testMessage, setTestMessage] = useState("Hello from CRM Workspace!");
  const [testFieldErr, setTestFieldErr] = useState<string | undefined>();
  const [copied, setCopied] = useState(false);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [cloudData, accRes] = await Promise.all([
        settingsApi.getWhatsAppConfig(),
        apiRequest<{ data: BaileysAccount[] }>("/api/whatsapp/accounts").catch(() => ({
          data: [] as BaileysAccount[],
        })),
      ]);
      setCfg(cloudData);
      setPhoneNumberId(cloudData.phoneNumberId);
      setBusinessAccountId(cloudData.businessAccountId);
      setWebhookUrl(cloudData.webhookUrl);
      setAccounts(accRes.data ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load WhatsApp connection");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    Promise.all([
      settingsApi.getWhatsAppConfig(),
      apiRequest<{ data: BaileysAccount[] }>("/api/whatsapp/accounts").catch(() => ({
        data: [] as BaileysAccount[],
      })),
    ])
      .then(([cloudData, accRes]) => {
        if (!active) return;
        setCfg(cloudData);
        setPhoneNumberId(cloudData.phoneNumberId);
        setBusinessAccountId(cloudData.businessAccountId);
        setWebhookUrl(cloudData.webhookUrl);
        setAccounts(accRes.data ?? []);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load WhatsApp connection");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) return <SectionSkeleton />;
  if (error && !cfg) return <SectionErrorBanner message={error} onRetry={load} />;
  if (!cfg) return null;

  const primaryAccount = accounts[0] ?? null;
  const isConnected =
    primaryAccount?.status === "CONNECTED" || cfg.connectionStatus === "connected";

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumb={["Settings", "WhatsApp Connection"]}
        title="WhatsApp Connection"
        description="Connect and manage your WhatsApp Business session and Cloud API credentials."
      />

      <div className="flex items-center gap-6 border-b border-white/[0.07]">
        {[
          { id: "session" as const, label: "Device & QR Session" },
          { id: "cloud" as const, label: "Cloud API & Webhooks" },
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

      {actionErr ? <SectionErrorBanner message={actionErr} /> : null}
      {actionMsg ? (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-200">
          {actionMsg}
        </div>
      ) : null}

      {subTab === "session" ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 rounded-xl border border-white/[0.08] bg-[#0E151F] p-6 flex flex-col items-center justify-center text-center gap-3">
            {primaryAccount?.qr ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={primaryAccount.qr}
                alt="WhatsApp pairing QR code"
                width={176}
                height={176}
                decoding="async"
                className="h-44 w-44 rounded-lg bg-white p-2"
              />
            ) : (
              <div className="h-40 w-40 rounded-xl border border-white/[0.1] bg-[#0B111A] flex items-center justify-center text-[#00D6A0]">
                {isConnected ? (
                  <CheckCircle2 className="h-14 w-14" />
                ) : (
                  <QrCode className="h-14 w-14 text-[#8996A8]" />
                )}
              </div>
            )}
            <p className="text-xs text-[#8996A8]">
              {isConnected
                ? "Device paired and actively syncing messages"
                : "Scan QR Code in WhatsApp > Linked Devices to connect"}
            </p>
          </div>

          <div className="lg:col-span-7 rounded-xl border border-white/[0.08] bg-[#0E151F] p-5 space-y-4">
            <div className="flex items-center gap-3 pb-3 border-b border-white/[0.07]">
              <span
                className={
                  isConnected
                    ? "h-10 w-10 rounded-full bg-emerald-500/15 text-emerald-400 flex items-center justify-center"
                    : "h-10 w-10 rounded-full bg-amber-500/15 text-amber-400 flex items-center justify-center"
                }
              >
                <CheckCircle2 className="h-5 w-5" />
              </span>
              <div>
                <p className="text-base font-semibold text-[#F1F5F9]">
                  {isConnected ? "Connected" : primaryAccount?.status ?? "Disconnected"}
                </p>
                <p className="text-xs text-[#8996A8]">
                  Last connected:{" "}
                  {primaryAccount?.lastConnectedAt
                    ? new Date(primaryAccount.lastConnectedAt).toLocaleString()
                    : cfg.lastWebhookAt
                      ? new Date(cfg.lastWebhookAt).toLocaleString()
                      : "Not connected yet"}
                </p>
              </div>
            </div>

            <dl className="space-y-2.5 text-sm">
              <div className="flex justify-between">
                <dt className="text-[#8996A8]">Phone Number</dt>
                <dd className="text-[#F1F5F9] tabular-nums">
                  {primaryAccount?.phoneNumber || cfg.phoneNumberId || "Not paired"}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#8996A8]">Instance ID</dt>
                <dd className="font-mono text-xs text-[#F1F5F9]">
                  {primaryAccount?.id.slice(0, 12) || cfg.businessAccountId || "—"}
                </dd>
              </div>
              <div className="flex justify-between items-center">
                <dt className="text-[#8996A8]">Status</dt>
                <dd>
                  <StatusBadge
                    dot
                    label={isConnected ? "Active" : "Inactive"}
                    tone={isConnected ? "success" : "neutral"}
                  />
                </dd>
              </div>
            </dl>

            <div className="flex flex-wrap gap-2 pt-2">
              {primaryAccount ? (
                <>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiRequest(`/api/whatsapp/accounts/${primaryAccount.id}/disconnect`, {
                        method: "POST",
                      });
                      await load();
                    }}
                    className={secondaryBtnCls}
                  >
                    Disconnect
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiRequest(`/api/whatsapp/accounts/${primaryAccount.id}/connect`, {
                        method: "POST",
                      });
                      await load();
                    }}
                    className={primaryBtnCls}
                  >
                    Reconnect
                  </button>
                </>
              ) : (
                <a href="/whatsapp" className={primaryBtnCls}>
                  Open WhatsApp Pairing
                </a>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {cfg.accessTokenExpiringSoon ? (
            <div className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
              <AlertTriangle className="h-4 w-4 text-amber-400" />
              Access token expires soon ({cfg.accessTokenExpiresAt}). Rotate it before expiry.
            </div>
          ) : null}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl border border-white/[0.08] bg-[#0E151F] p-5">
            <div>
              <label htmlFor="wa-phone-id" className="block text-xs font-medium text-[#8996A8] mb-1.5">
                Phone number ID
              </label>
              <input
                id="wa-phone-id"
                className={inputCls}
                value={phoneNumberId}
                onChange={(e) => setPhoneNumberId(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="wa-waba-id" className="block text-xs font-medium text-[#8996A8] mb-1.5">
                Business account ID
              </label>
              <input
                id="wa-waba-id"
                className={inputCls}
                value={businessAccountId}
                onChange={(e) => setBusinessAccountId(e.target.value)}
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="wa-webhook-url" className="block text-xs font-medium text-[#8996A8] mb-1.5">
                Webhook URL
              </label>
              <div className="flex gap-2">
                <input
                  id="wa-webhook-url"
                  className={inputCls}
                  value={webhookUrl}
                  onChange={(e) => setWebhookUrl(e.target.value)}
                />
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(webhookUrl);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1800);
                  }}
                  className={secondaryBtnCls}
                >
                  {copied ? <Check className="h-4 w-4 text-[#00D6A0]" /> : <Copy className="h-4 w-4" />}
                  {copied ? "Copied" : "Copy"}
                </button>
              </div>
            </div>
            <div className="sm:col-span-2 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={async () => {
                  setActionErr(null);
                  const updated = await settingsApi.updateWhatsAppConfig({
                    phoneNumberId,
                    businessAccountId,
                    webhookUrl,
                  });
                  setCfg(updated);
                  setActionMsg("Cloud configuration saved.");
                }}
                className={primaryBtnCls}
              >
                Save Configuration
              </button>
              <button
                type="button"
                onClick={async () => {
                  setActionErr(null);
                  const res = await settingsApi.testWhatsAppConnection();
                  if (res.ok) setActionMsg(res.detail);
                  else setActionErr(res.detail);
                }}
                className={secondaryBtnCls}
              >
                <ShieldCheck className="h-4 w-4 text-[#00D6A0]" />
                Test Connection
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-white/[0.08] bg-[#0E151F] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-[#F1F5F9]">Verify Token</p>
                <p className="text-xs font-mono text-[#8996A8]">{cfg.verifyTokenMasked}</p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  setCfg(await settingsApi.rotateVerifyToken());
                  setActionMsg("Verify token rotated.");
                }}
                className={secondaryBtnCls}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Rotate
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-3 border-t border-white/[0.07]">
              <input
                type="password"
                placeholder={`Access token (${cfg.accessTokenMasked})`}
                value={newAccessToken}
                onChange={(e) => setNewAccessToken(e.target.value)}
                className={inputCls}
              />
              <button
                type="button"
                onClick={async () => {
                  setCfg(await settingsApi.rotateAccessToken(newAccessToken, null));
                  setNewAccessToken("");
                  setActionMsg("Access token rotated.");
                }}
                className={secondaryBtnCls}
              >
                Rotate Access Token
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-white/[0.08] bg-[#0E151F] p-5 space-y-3">
            <h3 className="text-sm font-semibold text-[#F1F5F9]">Send Test Message</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-start">
              <div>
                <PhoneNumberInput
                  value={testPhone}
                  onChange={(val) => {
                    setTestPhone(val);
                    setTestFieldErr(undefined);
                  }}
                  error={testFieldErr}
                  aria-label="Test message recipient phone"
                />
              </div>
              <input
                placeholder="Message text"
                value={testMessage}
                onChange={(e) => setTestMessage(e.target.value)}
                className={inputCls}
              />
              <button
                type="button"
                onClick={async () => {
                  setActionErr(null);
                  setTestFieldErr(undefined);
                  try {
                    const res = await settingsApi.sendTestMessage(testPhone, testMessage);
                    setActionMsg(`Sent to ${res.normalizedPhone}: ${res.detail}`);
                  } catch (err) {
                    if (err instanceof SettingsApiError && err.field === "phone") {
                      setTestFieldErr(err.message);
                    } else {
                      setActionErr(err instanceof Error ? err.message : "Failed to send");
                    }
                  }
                }}
                className={primaryBtnCls}
              >
                <Send className="h-4 w-4" />
                Send Test Message
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function TemplatesSection() {
  const [items, setItems] = useState<TemplateItem[]>([]);
  const [total, setTotal] = useState(0);
  const [statusFilter, setStatusFilter] = useState("All");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [tplName, setTplName] = useState("");
  const [tplCat, setTplCat] = useState("UTILITY");
  const [tplBody, setTplBody] = useState("");
  const [editTpl, setEditTpl] = useState<TemplateItem | null>(null);
  const [editBody, setEditBody] = useState("");
  const [tplMsg, setTplMsg] = useState<string | null>(null);

  const load = async (status = statusFilter, q = search) => {
    setLoading(true);
    setError(null);
    try {
      const res = await settingsApi.listTemplates({ status, q, limit: 25, offset: 0 });
      setItems(res.items);
      setTotal(res.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load message templates");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    settingsApi
      .listTemplates({ status: statusFilter, q: search, limit: 25, offset: 0 })
      .then((res) => {
        if (!active) return;
        setItems(res.items);
        setTotal(res.total);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load message templates");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [statusFilter, search]);

  if (loading) return <SectionSkeleton />;
  if (error) return <SectionErrorBanner message={error} onRetry={() => load()} />;

  const visible =
    categoryFilter === "All"
      ? items
      : items.filter((t) => t.category === categoryFilter);

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumb={["Settings", "Message Templates"]}
        title="Message Templates"
        description={`Create, sync, and manage WhatsApp message templates (${total} total).`}
        actions={
          <>
            <button
              type="button"
              onClick={async () => {
                await settingsApi.syncTemplates();
                await load();
              }}
              className={secondaryBtnCls}
            >
              <RefreshCw className="h-4 w-4" />
              Sync
            </button>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className={primaryBtnCls}
            >
              <Plus className="h-4 w-4" />
              New Template
            </button>
          </>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-white/[0.08] bg-[#0E151F] p-4">
          <p className="text-xs text-[#8996A8]">Total Templates</p>
          <p className="text-2xl font-semibold text-[#F1F5F9] tabular-nums mt-1">{total}</p>
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-[#0E151F] p-4">
          <p className="text-xs text-[#8996A8]">Approved</p>
          <p className="text-2xl font-semibold text-[#00D6A0] tabular-nums mt-1">
            {items.filter((t) => t.status === "Approved").length}
          </p>
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-[#0E151F] p-4">
          <p className="text-xs text-[#8996A8]">Pending / Rejected</p>
          <p className="text-2xl font-semibold text-amber-300 tabular-nums mt-1">
            {items.filter((t) => t.status !== "Approved").length}
          </p>
        </div>
      </div>

      {tplMsg ? (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-200">
          {tplMsg}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-6 border-b border-white/[0.07]">
        {[
          { value: "All", label: "All Templates" },
          { value: "Approved", label: "Approved" },
          { value: "Pending", label: "Pending" },
          { value: "Rejected", label: "Rejected" },
        ].map((t) => (
          <button
            key={t.value}
            type="button"
            onClick={() => setStatusFilter(t.value)}
            className={
              statusFilter === t.value
                ? "pb-2.5 text-sm font-medium text-[#00D6A0] border-b-2 border-[#00D6A0]"
                : "pb-2.5 text-sm font-medium text-[#8996A8] hover:text-[#F1F5F9]"
            }
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Search templates..."
          className="flex-1"
        />
        <select
          aria-label="Filter by category"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded-lg border border-[#263545] bg-[#0B111A] px-3 py-2 text-sm text-[#F1F5F9]"
        >
          <option value="All">All Categories</option>
          <option value="UTILITY">UTILITY</option>
          <option value="MARKETING">MARKETING</option>
          <option value="AUTHENTICATION">AUTHENTICATION</option>
        </select>
      </div>

      <DataTable
        rowKey={(t) => t.id}
        rows={visible}
        empty={
          <EmptyState
            title="No templates found"
            description="Adjust your filters or create a new WhatsApp message template."
          />
        }
        columns={[
          {
            key: "name",
            header: "Template",
            render: (t) => (
              <div>
                <div className="flex items-center gap-2 text-[#F1F5F9] font-medium">
                  <FileText className="h-4 w-4 text-[#00D6A0]" />
                  <span>{t.name}</span>
                </div>
                {t.rejectionReason ? (
                  <p className="text-xs text-red-300 mt-0.5">{t.rejectionReason}</p>
                ) : null}
              </div>
            ),
          },
          {
            key: "category",
            header: "Category",
            render: (t) => <StatusBadge label={t.category} tone="info" />,
          },
          {
            key: "status",
            header: "Status",
            render: (t) => (
              <StatusBadge
                label={t.status}
                tone={
                  t.status === "Approved"
                    ? "success"
                    : t.status === "Pending"
                      ? "warning"
                      : "danger"
                }
              />
            ),
          },
          {
            key: "actions",
            header: "Actions",
            className: "text-right",
            render: (t) => (
              <DropdownMenu>
                <DropdownMenuTrigger className="p-1.5 rounded-md text-[#8996A8] hover:text-[#F1F5F9]">
                  <MoreVertical className="h-4 w-4" />
                </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="bg-[#111923] border-[#263545] text-[#F1F5F9]">
                  {t.status !== "Approved" ? (
                    <DropdownMenuItem
                      onClick={() => {
                        setEditTpl(t);
                        setEditBody(t.body);
                      }}
                    >
                      Edit Template
                    </DropdownMenuItem>
                  ) : null}
                  <DropdownMenuItem
                    className="text-red-300"
                    onClick={async () => {
                      await settingsApi.deleteTemplate(t.id);
                      setTplMsg(`Deleted template "${t.name}".`);
                      await load();
                    }}
                  >
                    Delete Template
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ),
          },
        ]}
      />

      <FormDrawer open={createOpen} onOpenChange={setCreateOpen} title="New Message Template">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!tplName.trim() || !tplBody.trim()) return;
            await settingsApi.createTemplate({
              name: tplName.trim(),
              category: tplCat,
              language: "en_US",
              body: tplBody.trim(),
            });
            setTplName("");
            setTplBody("");
            setCreateOpen(false);
            await load();
          }}
          className="space-y-4"
        >
          <div>
            <label htmlFor="tpl-name" className="block text-xs font-medium text-[#8996A8] mb-1.5">
              Template Name
            </label>
            <input
              id="tpl-name"
              required
              placeholder="e.g. booking_confirmation"
              value={tplName}
              onChange={(e) => setTplName(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="tpl-cat" className="block text-xs font-medium text-[#8996A8] mb-1.5">
              Category
            </label>
            <select
              id="tpl-cat"
              value={tplCat}
              onChange={(e) => setTplCat(e.target.value)}
              className={inputCls}
            >
              <option value="UTILITY">UTILITY</option>
              <option value="MARKETING">MARKETING</option>
              <option value="AUTHENTICATION">AUTHENTICATION</option>
            </select>
          </div>
          <div>
            <label htmlFor="tpl-body" className="block text-xs font-medium text-[#8996A8] mb-1.5">
              Message Body
            </label>
            <textarea
              id="tpl-body"
              rows={4}
              required
              placeholder="Hello {{1}}, your order is confirmed."
              value={tplBody}
              onChange={(e) => setTplBody(e.target.value)}
              className={inputCls}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCreateOpen(false)} className={secondaryBtnCls}>
              Cancel
            </button>
            <button type="submit" className={primaryBtnCls}>
              Submit Template
            </button>
          </div>
        </form>
      </FormDrawer>

      <FormDrawer
        open={Boolean(editTpl)}
        onOpenChange={(open) => {
          if (!open) setEditTpl(null);
        }}
        title={editTpl ? `Edit ${editTpl.name}` : "Edit Template"}
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!editTpl || !editBody.trim()) return;
            await settingsApi.updateTemplate(editTpl.id, { body: editBody.trim() });
            setEditTpl(null);
            setTplMsg(`Updated template "${editTpl.name}".`);
            await load();
          }}
          className="space-y-4"
        >
          <div>
            <label htmlFor="edit-tpl-body" className="block text-xs font-medium text-[#8996A8] mb-1.5">
              Message Body
            </label>
            <textarea
              id="edit-tpl-body"
              rows={4}
              required
              value={editBody}
              onChange={(e) => setEditBody(e.target.value)}
              className={inputCls}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditTpl(null)} className={secondaryBtnCls}>
              Cancel
            </button>
            <button type="submit" className={primaryBtnCls}>
              Save Template
            </button>
          </div>
        </form>
      </FormDrawer>
    </div>
  );
}
