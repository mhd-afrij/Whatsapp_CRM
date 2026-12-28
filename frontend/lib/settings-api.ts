import type {
  AfterHoursConfig,
  ApiErrorShape,
  BusinessHours,
  CustomFieldType,
  HolidayEntry,
  NotificationEventType,
  PasswordPolicy,
} from "@whatsapp-crm/shared";
import { API_BASE, getCsrfToken, getStoredToken } from "./api";

export class SettingsApiError extends Error {
  readonly code: string;
  readonly field?: string;
  readonly status: number;

  constructor(status: number, shape: ApiErrorShape) {
    super(shape.message);
    this.name = "SettingsApiError";
    this.status = status;
    this.code = shape.code;
    this.field = shape.field;
  }
}

export interface WorkspaceSettings {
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

export interface TeamMember {
  id: string;
  email: string;
  name: string;
  status: "active" | "suspended";
  role: { id: string; name: string; slug: string };
}

export interface PendingInvite {
  id: string;
  email: string;
  roleId: string;
  roleName: string;
  expiresAt: string;
  createdAt: string;
}

export interface RoleItem {
  id: string;
  name: string;
  slug: string;
  isSystem: boolean;
  permissions: string[];
}

export interface PermissionMeta {
  key: string;
  area: string;
  label: string;
}

export interface WhatsAppCloudConfig {
  connectionStatus: "connected" | "disconnected" | "error";
  phoneNumberId: string;
  businessAccountId: string;
  webhookUrl: string;
  verifyTokenMasked: string;
  accessTokenMasked: string;
  accessTokenExpiresAt: string | null;
  accessTokenExpiringSoon: boolean;
  lastWebhookAt: string | null;
  lastError: string | null;
}

export interface TemplateItem {
  id: string;
  name: string;
  category: string;
  language: string;
  status: "Approved" | "Pending" | "Rejected";
  body: string;
  rejectionReason: string | null;
  updatedAt: string;
}

export interface PipelineStage {
  id: string;
  pipelineId: string;
  name: string;
  position: number;
  probability: number;
  color: string;
  isTerminal: boolean;
  leadCount?: number;
}

export interface PipelineItem {
  id: string;
  name: string;
  isDefault: boolean;
  stages: PipelineStage[];
}

export interface CustomFieldItem {
  id: string;
  name: string;
  type: CustomFieldType;
  options: string[];
  required: boolean;
  showOnContact: boolean;
  showOnLead: boolean;
  position: number;
  archived: boolean;
}

export interface TagItem {
  id: string;
  name: string;
  color: string;
  contacts: number;
  conversations: number;
}

export interface SegmentItem {
  id: string;
  name: string;
  rule: string;
  matches: string;
  updatedAt: string;
}

export interface AutomationRule {
  id: string;
  name: string;
  trigger: string;
  conditions: string[];
  actions: string[];
  enabled: boolean;
  lastRunAt: string | null;
  lastRunResult: string | null;
}

export interface NotificationPref {
  user_id: string;
  type: NotificationEventType;
  in_app: boolean;
  email: boolean;
  push: boolean;
}

export interface ActiveSession {
  id: string;
  familyId: string;
  createdAt: string;
  lastUsedAt: string;
  expiresAt: string;
  isCurrent: boolean;
}

export interface AuditLogItem {
  id: string;
  initials: string;
  title: string;
  meta: string;
  badge: string;
  ipAddress?: string;
  createdAt?: string;
}

export interface BillingSummary {
  plan: string;
  status: string;
  renewalDate: string;
  usage: {
    contacts: { used: number; limit: number };
    agents: { used: number; limit: number };
    messagesThisMonth: { used: number; limit: number };
  };
  invoices: { id: string; date: string; amount: string; status: string }[];
}

function parseErrorShape(status: number, raw: unknown): ApiErrorShape {
  if (raw && typeof raw === "object") {
    const obj = raw as Record<string, unknown>;
    const nested =
      obj.error && typeof obj.error === "object"
        ? (obj.error as Record<string, unknown>)
        : null;
    const code =
      (typeof obj.code === "string" && obj.code) ||
      (nested && typeof nested.code === "string" && nested.code) ||
      `http_${status}`;
    const message =
      (typeof obj.message === "string" && obj.message) ||
      (nested && typeof nested.message === "string" && nested.message) ||
      (typeof obj.error === "string" && obj.error) ||
      `Request failed (${status})`;
    const field =
      (typeof obj.field === "string" && obj.field) ||
      (nested && typeof nested.field === "string" ? nested.field : undefined);
    return { code, message, ...(field ? { field } : {}) };
  }
  return { code: `http_${status}`, message: `Request failed (${status})` };
}

function makeIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

async function requestJson<T>(
  path: string,
  options: RequestInit = {},
  idempotent = false,
): Promise<T> {
  const method = (options.method ?? "GET").toUpperCase();
  const maxRetries = method === "GET" ? 2 : 0;
  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    try {
      const headers = new Headers(options.headers);
      if (options.body && !headers.has("Content-Type")) {
        headers.set("Content-Type", "application/json");
      }
      const token = getStoredToken();
      if (token && !headers.has("Authorization")) {
        headers.set("Authorization", `Bearer ${token}`);
      }
      if (["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
        const csrf = getCsrfToken();
        if (csrf && !headers.has("X-CSRF-Token")) {
          headers.set("X-CSRF-Token", csrf);
        }
      }
      if (idempotent && !headers.has("Idempotency-Key")) {
        headers.set("Idempotency-Key", makeIdempotencyKey());
      }

      const res = await fetch(`${API_BASE}${path}`, {
        ...options,
        headers,
        credentials: "include",
      });

      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        const err = new SettingsApiError(
          res.status,
          parseErrorShape(res.status, body),
        );
        if (method === "GET" && res.status >= 500 && attempt < maxRetries) {
          await new Promise((r) => setTimeout(r, 250 * (attempt + 1)));
          lastError = err;
          continue;
        }
        throw err;
      }
      return body as T;
    } catch (err) {
      if (err instanceof SettingsApiError) {
        throw err;
      }
      lastError = err;
      if (attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, 250 * (attempt + 1)));
        continue;
      }
      throw new SettingsApiError(0, {
        code: "network_error",
        message:
          err instanceof Error ? err.message : "Network request failed",
      });
    }
  }

  throw lastError;
}

export const settingsApi = {
  getWorkspace: () => requestJson<WorkspaceSettings>("/api/v1/settings"),
  updateWorkspace: (patch: Partial<WorkspaceSettings>) =>
    requestJson<WorkspaceSettings>("/api/v1/settings", {
      method: "PATCH",
      body: JSON.stringify(patch),
    }),
  uploadWorkspaceLogo: (dataUrl: string) =>
    requestJson<WorkspaceSettings>("/api/v1/settings/workspace/logo", {
      method: "POST",
      body: JSON.stringify({ dataUrl }),
    }),
  removeWorkspaceLogo: () =>
    requestJson<WorkspaceSettings>("/api/v1/settings/workspace/logo", {
      method: "DELETE",
    }),

  listUsers: () =>
    requestJson<{ data: TeamMember[] }>("/api/v1/auth/users").then((r) => r.data),
  inviteUser: (payload: { email: string; roleId: string; name?: string }) =>
    requestJson<{ data: unknown }>(
      "/api/v1/auth/users",
      { method: "POST", body: JSON.stringify(payload) },
      true,
    ),
  updateUserRole: (userId: string, roleId: string) =>
    requestJson<{ data: TeamMember }>(`/api/v1/auth/users/${userId}`, {
      method: "PATCH",
      body: JSON.stringify({ roleId }),
    }),
  suspendUser: (userId: string) =>
    requestJson(`/api/v1/auth/users/${userId}/suspend`, { method: "POST" }),
  reactivateUser: (userId: string) =>
    requestJson(`/api/v1/auth/users/${userId}/reactivate`, { method: "POST" }),
  removeUser: (userId: string) =>
    requestJson(`/api/v1/auth/users/${userId}`, { method: "DELETE" }),
  listInvitations: () =>
    requestJson<{ data: PendingInvite[] }>("/api/v1/auth/invitations").then(
      (r) => r.data,
    ),
  resendInvitation: (id: string) =>
    requestJson(`/api/v1/auth/invitations/${id}/resend`, { method: "POST" }),
  revokeInvitation: (id: string) =>
    requestJson(`/api/v1/auth/invitations/${id}`, { method: "DELETE" }),

  listRoles: () =>
    requestJson<{ data: RoleItem[] }>("/api/v1/auth/roles").then((r) => r.data),
  listPermissions: () =>
    requestJson<{ data: string[]; matrix: PermissionMeta[] }>(
      "/api/v1/auth/permissions",
    ),
  createRole: (payload: { name: string; permissions: string[] }) =>
    requestJson<{ data: RoleItem }>(
      "/api/v1/auth/roles",
      { method: "POST", body: JSON.stringify(payload) },
      true,
    ).then((r) => r.data),
  updateRole: (id: string, patch: { name?: string; permissions?: string[] }) =>
    requestJson<{ data: RoleItem }>(`/api/v1/auth/roles/${id}`, {
      method: "PATCH",
      body: JSON.stringify(patch),
    }).then((r) => r.data),
  duplicateRole: (id: string, name?: string) =>
    requestJson<{ data: RoleItem }>(
      `/api/v1/auth/roles/${id}/duplicate`,
      { method: "POST", body: JSON.stringify({ name }) },
      true,
    ).then((r) => r.data),
  deleteRole: (id: string) =>
    requestJson(`/api/v1/auth/roles/${id}`, { method: "DELETE" }),

  getWhatsAppConfig: () =>
    requestJson<{ data: WhatsAppCloudConfig }>("/api/v1/settings/whatsapp").then(
      (r) => r.data,
    ),
  updateWhatsAppConfig: (patch: {
    phoneNumberId?: string;
    businessAccountId?: string;
    webhookUrl?: string;
    accessToken?: string;
    appSecret?: string;
  }) =>
    requestJson<{ data: WhatsAppCloudConfig }>("/api/v1/settings/whatsapp", {
      method: "PATCH",
      body: JSON.stringify(patch),
    }).then((r) => r.data),
  rotateVerifyToken: () =>
    requestJson<{ data: WhatsAppCloudConfig }>(
      "/api/v1/settings/whatsapp/rotate-verify-token",
      { method: "POST" },
    ).then((r) => r.data),
  rotateAccessToken: (accessToken: string, expiresAt?: string | null) =>
    requestJson<{ data: WhatsAppCloudConfig }>(
      "/api/v1/settings/whatsapp/rotate-access-token",
      {
        method: "POST",
        body: JSON.stringify({ accessToken, expiresAt: expiresAt ?? null }),
      },
    ).then((r) => r.data),
  testWhatsAppConnection: () =>
    requestJson<{
      data: { ok: boolean; status: string; detail: string };
    }>("/api/v1/settings/whatsapp/test-connection", { method: "POST" }).then(
      (r) => r.data,
    ),
  sendTestMessage: (phone: string, message: string) =>
    requestJson<{
      data: { ok: boolean; normalizedPhone: string; detail: string };
    }>("/api/v1/settings/whatsapp/test-message", {
      method: "POST",
      body: JSON.stringify({ phone, message }),
    }).then((r) => r.data),

  listTemplates: (params: { status?: string; q?: string; limit?: number; offset?: number } = {}) => {
    const qs = new URLSearchParams();
    if (params.status) qs.set("status", params.status);
    if (params.q) qs.set("q", params.q);
    if (params.limit !== undefined) qs.set("limit", String(params.limit));
    if (params.offset !== undefined) qs.set("offset", String(params.offset));
    return requestJson<{ items: TemplateItem[]; total: number }>(
      `/api/v1/settings/templates?${qs.toString()}`,
    );
  },
  createTemplate: (payload: {
    name: string;
    category: string;
    language: string;
    body: string;
  }) =>
    requestJson<{ data: TemplateItem }>(
      "/api/v1/settings/templates",
      { method: "POST", body: JSON.stringify(payload) },
      true,
    ).then((r) => r.data),
  deleteTemplate: (id: string) =>
    requestJson(`/api/v1/settings/templates/${id}`, { method: "DELETE" }),
  syncTemplates: () =>
    requestJson<{ items: TemplateItem[] }>("/api/v1/settings/templates/sync", {
      method: "POST",
    }).then((r) => r.items),
  updateTemplate: (id: string, patch: { category?: string; body?: string }) =>
    requestJson<{ data: TemplateItem }>(`/api/v1/settings/templates/${id}`, {
      method: "PATCH",
      body: JSON.stringify(patch),
    }).then((r) => r.data),

  listPipelines: () =>
    requestJson<{ data: PipelineItem[] }>("/api/v1/settings/pipelines").then(
      (r) => r.data,
    ),
  createPipeline: (name: string) =>
    requestJson<{ data: PipelineItem }>(
      "/api/v1/settings/pipelines",
      { method: "POST", body: JSON.stringify({ name }) },
      true,
    ).then((r) => r.data),
  createStage: (
    pipelineId: string,
    payload: { name: string; probability: number; color: string },
  ) =>
    requestJson<{ data: PipelineStage }>(
      `/api/v1/settings/pipelines/${pipelineId}/stages`,
      { method: "POST", body: JSON.stringify(payload) },
      true,
    ).then((r) => r.data),
  updateStage: (
    pipelineId: string,
    stageId: string,
    patch: { name?: string; probability?: number; color?: string },
  ) =>
    requestJson<{ data: PipelineStage }>(
      `/api/v1/settings/pipelines/${pipelineId}/stages/${stageId}`,
      { method: "PATCH", body: JSON.stringify(patch) },
    ).then((r) => r.data),
  reorderStages: (pipelineId: string, stageIds: string[]) =>
    requestJson<{ data: PipelineStage[] }>(
      `/api/v1/settings/pipelines/${pipelineId}/stages/reorder`,
      { method: "PATCH", body: JSON.stringify({ stageIds }) },
    ).then((r) => r.data),
  deleteStage: (pipelineId: string, stageId: string, moveToStageId?: string) => {
    const qs = moveToStageId
      ? `?moveToStageId=${encodeURIComponent(moveToStageId)}`
      : "";
    return requestJson<{ deleted: boolean; movedLeads: number }>(
      `/api/v1/settings/pipelines/${pipelineId}/stages/${stageId}${qs}`,
      { method: "DELETE" },
    );
  },

  listCustomFields: () =>
    requestJson<{ data: CustomFieldItem[] }>("/api/v1/custom-fields").then(
      (r) => r.data,
    ),
  createCustomField: (payload: {
    name: string;
    type: CustomFieldType;
    options?: string[];
    required?: boolean;
    showOnContact?: boolean;
    showOnLead?: boolean;
  }) =>
    requestJson<{ data: CustomFieldItem }>(
      "/api/v1/custom-fields",
      { method: "POST", body: JSON.stringify(payload) },
      true,
    ).then((r) => r.data),
  updateCustomField: (id: string, patch: Partial<CustomFieldItem>) =>
    requestJson<{ data: CustomFieldItem }>(`/api/v1/custom-fields/${id}`, {
      method: "PATCH",
      body: JSON.stringify(patch),
    }).then((r) => r.data),
  reorderCustomFields: (fieldIds: string[]) =>
    requestJson<{ data: CustomFieldItem[] }>("/api/v1/custom-fields/reorder", {
      method: "PATCH",
      body: JSON.stringify({ fieldIds }),
    }).then((r) => r.data),
  archiveCustomField: (id: string) =>
    requestJson<{ archived: boolean }>(`/api/v1/custom-fields/${id}`, {
      method: "DELETE",
    }),

  listTags: () =>
    requestJson<{ items: TagItem[] }>("/api/v1/tags").then((r) => r.items),
  createTag: (payload: { name: string; color: string }) =>
    requestJson<{ item: TagItem }>(
      "/api/v1/tags",
      { method: "POST", body: JSON.stringify(payload) },
      true,
    ).then((r) => r.item),
  renameTag: (id: string, name: string) =>
    requestJson<{ item: TagItem }>(`/api/v1/tags/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ name }),
    }).then((r) => r.item),
  mergeTags: (sourceId: string, targetId: string) =>
    requestJson<{ item: TagItem }>("/api/v1/tags/merge", {
      method: "POST",
      body: JSON.stringify({ sourceId, targetId }),
    }).then((r) => r.item),
  deleteTag: (id: string) =>
    requestJson(`/api/v1/tags/${id}`, { method: "DELETE" }),

  listSegments: () =>
    requestJson<{ items: SegmentItem[] }>("/api/v1/segments").then(
      (r) => r.items,
    ),
  createSegment: (payload: { name: string; rule: string }) =>
    requestJson<{ item: SegmentItem }>(
      "/api/v1/segments",
      { method: "POST", body: JSON.stringify(payload) },
      true,
    ).then((r) => r.item),
  deleteSegment: (id: string) =>
    requestJson(`/api/v1/segments/${id}`, { method: "DELETE" }),

  listAutomations: () =>
    requestJson<{ data: AutomationRule[] }>("/api/v1/settings/automations").then(
      (r) => r.data,
    ),
  createAutomation: (payload: {
    name: string;
    trigger: string;
    conditions: string[];
    actions: string[];
    enabled?: boolean;
  }) =>
    requestJson<{ data: AutomationRule }>(
      "/api/v1/settings/automations",
      { method: "POST", body: JSON.stringify(payload) },
      true,
    ).then((r) => r.data),
  deleteAutomation: (id: string) =>
    requestJson(`/api/v1/settings/automations/${id}`, { method: "DELETE" }),
  toggleAutomation: (id: string, enabled: boolean) =>
    requestJson<{ data: AutomationRule }>(
      `/api/v1/settings/automations/${id}`,
      { method: "PATCH", body: JSON.stringify({ enabled }) },
    ).then((r) => r.data),

  listNotificationPrefs: () =>
    requestJson<{ data: NotificationPref[] }>("/api/v1/notification-prefs").then(
      (r) => r.data,
    ),
  updateNotificationPrefs: (
    prefs: {
      type: NotificationEventType;
      in_app?: boolean;
      email?: boolean;
      push?: boolean;
    }[],
  ) =>
    requestJson<{ data: NotificationPref[] }>("/api/v1/notification-prefs", {
      method: "PUT",
      body: JSON.stringify(prefs),
    }).then((r) => r.data),

  listSessions: () =>
    requestJson<{ data: ActiveSession[] }>("/api/v1/auth/sessions").then(
      (r) => r.data,
    ),
  revokeSession: (id: string) =>
    requestJson(`/api/v1/auth/sessions/${id}`, { method: "DELETE" }),
  revokeOtherSessions: () =>
    requestJson<{ revokedCount: number }>("/api/v1/auth/sessions/revoke-others", {
      method: "POST",
    }),
  exportWorkspaceData: () =>
    requestJson<{ data: unknown }>("/api/v1/settings/security/export-data", {
      method: "POST",
    }).then((r) => r.data),

  listAuditLogs: (params: {
    user?: string;
    action?: string;
    dateFrom?: string;
    dateTo?: string;
    limit?: number;
    offset?: number;
  }) => {
    const qs = new URLSearchParams();
    if (params.user) qs.set("user", params.user);
    if (params.action) qs.set("action", params.action);
    if (params.dateFrom) qs.set("dateFrom", params.dateFrom);
    if (params.dateTo) qs.set("dateTo", params.dateTo);
    if (params.limit !== undefined) qs.set("limit", String(params.limit));
    if (params.offset !== undefined) qs.set("offset", String(params.offset));
    return requestJson<{ items: AuditLogItem[]; total: number }>(
      `/api/v1/audit-logs?${qs.toString()}`,
    );
  },

  getBilling: () =>
    requestJson<{ data: BillingSummary }>("/api/v1/settings/billing").then(
      (r) => r.data,
    ),

  transferOwnership: (payload: {
    targetUserId: string;
    password: string;
    confirmation: string;
  }) =>
    requestJson("/api/v1/settings/danger/transfer-ownership", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  deleteWorkspace: (payload: { workspaceName: string; password: string }) =>
    requestJson("/api/v1/settings/danger/delete-workspace", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
};
