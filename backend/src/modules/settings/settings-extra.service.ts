import { createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import type { CustomFieldType } from "@whatsapp-crm/shared";
import { z } from "zod";

import { env } from "../../config/env";
import {
  getSupabaseAdminClient,
  isSupabaseAdminConfigured,
} from "../../config/supabase";
import { repositories } from "../../data";
import { crmRepository } from "../../db/crm.repository";
import { AppError } from "../auth/errors";
import { verifyPassword } from "../auth/password";
import { formatE164Phone } from "../whatsapp/phone";
import {
  decryptSessionData,
  encryptSessionData,
} from "../whatsapp/whatsapp-crypto";
import { whatsappManager } from "../whatsapp/whatsapp.manager";
import { DEFAULT_ORGANIZATION_ID, settingsService } from "./settings.service";

export interface WhatsAppCloudPublicConfig {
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

interface WhatsAppCloudStoredConfig {
  connectionStatus: "connected" | "disconnected" | "error";
  phoneNumberId: string;
  businessAccountId: string;
  webhookUrl: string;
  verifyTokenEncrypted: string | null;
  verifyTokenLast4: string;
  accessTokenEncrypted: string | null;
  accessTokenLast4: string;
  accessTokenExpiresAt: string | null;
  lastWebhookAt: string | null;
  lastError: string | null;
  appSecretEncrypted: string | null;
  appSecretLast4: string;
  tokenVersion: number;
}

export interface WhatsAppTemplateItem {
  id: string;
  name: string;
  category: string;
  language: string;
  status: "Approved" | "Pending" | "Rejected";
  body: string;
  rejectionReason: string | null;
  updatedAt: string;
}

export interface PipelineStageItem {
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
  stages: PipelineStageItem[];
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

export interface AutomationRuleItem {
  id: string;
  name: string;
  trigger: string;
  conditions: string[];
  actions: string[];
  enabled: boolean;
  lastRunAt: string | null;
  lastRunResult: string | null;
}

export interface BillingSummary {
  plan: string;
  status: "active" | "past_due" | "trialing";
  renewalDate: string;
  usage: {
    contacts: { used: number; limit: number };
    agents: { used: number; limit: number };
    messagesThisMonth: { used: number; limit: number };
  };
  invoices: {
    id: string;
    date: string;
    amount: string;
    status: "Paid" | "Open";
  }[];
}

function maskLast4(last4: string): string {
  return last4 ? `••••••••••••${last4}` : "Not configured";
}

function makeDefaultPipeline(): PipelineItem {
  const pipelineId = "00000000-0000-4000-8000-000000000200";
  return {
    id: pipelineId,
    name: "WhatsApp Sales Pipeline",
    isDefault: true,
    stages: [
      { id: "New", pipelineId, name: "New", position: 0, probability: 10, color: "#3B82F6", isTerminal: false },
      { id: "Contacted", pipelineId, name: "Contacted", position: 1, probability: 20, color: "#00B8D9", isTerminal: false },
      { id: "Qualified", pipelineId, name: "Qualified", position: 2, probability: 40, color: "#A855F7", isTerminal: false },
      { id: "Proposal Sent", pipelineId, name: "Proposal Sent", position: 3, probability: 60, color: "#F59E0B", isTerminal: false },
      { id: "Negotiation", pipelineId, name: "Negotiation", position: 4, probability: 80, color: "#EC4899", isTerminal: false },
      { id: "Won", pipelineId, name: "Won", position: 5, probability: 100, color: "#00D6A0", isTerminal: true },
      { id: "Lost", pipelineId, name: "Lost", position: 6, probability: 0, color: "#64748B", isTerminal: true },
    ],
  };
}

export class SettingsExtraService {
  private readonly waConfigs = new Map<string, WhatsAppCloudStoredConfig>();
  private readonly templatesByOrg = new Map<string, WhatsAppTemplateItem[]>();
  private readonly pipelinesByOrg = new Map<string, PipelineItem[]>();
  private readonly customFieldsByOrg = new Map<string, CustomFieldItem[]>();
  private readonly automationsByOrg = new Map<string, AutomationRuleItem[]>();

  private getOrInitWaConfig(orgId: string): WhatsAppCloudStoredConfig {
    let cfg = this.waConfigs.get(orgId);
    if (!cfg) {
      const initialVerify = "wa_verify_" + randomBytes(8).toString("hex");
      cfg = {
        connectionStatus: "disconnected",
        phoneNumberId: "",
        businessAccountId: "",
        webhookUrl: `${env.API_URL.replace(/\/$/, "")}/api/v1/webhooks/whatsapp`,
        verifyTokenEncrypted: encryptSessionData(initialVerify),
        verifyTokenLast4: initialVerify.slice(-4),
        accessTokenEncrypted: null,
        accessTokenLast4: "",
        accessTokenExpiresAt: null,
        lastWebhookAt: null,
        lastError: null,
        appSecretEncrypted: null,
        appSecretLast4: "",
        tokenVersion: 1,
      };
      this.waConfigs.set(orgId, cfg);
    }
    return cfg;
  }

  private toPublicWaConfig(cfg: WhatsAppCloudStoredConfig): WhatsAppCloudPublicConfig {
    const expiresAtMs = cfg.accessTokenExpiresAt
      ? Date.parse(cfg.accessTokenExpiresAt)
      : NaN;
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
    const expiringSoon =
      Number.isFinite(expiresAtMs) && expiresAtMs - Date.now() < sevenDaysMs;

    return {
      connectionStatus: cfg.connectionStatus,
      phoneNumberId: cfg.phoneNumberId,
      businessAccountId: cfg.businessAccountId,
      webhookUrl: cfg.webhookUrl,
      verifyTokenMasked: maskLast4(cfg.verifyTokenLast4),
      accessTokenMasked: maskLast4(cfg.accessTokenLast4),
      accessTokenExpiresAt: cfg.accessTokenExpiresAt,
      accessTokenExpiringSoon: expiringSoon,
      lastWebhookAt: cfg.lastWebhookAt,
      lastError: cfg.lastError,
    };
  }

  async getWhatsAppConfig(
    orgId = DEFAULT_ORGANIZATION_ID,
  ): Promise<WhatsAppCloudPublicConfig> {
    if (isSupabaseAdminConfigured()) {
      const sb = getSupabaseAdminClient();
      const { data } = await sb
        .from("workspace_settings")
        .select("whatsapp_cloud_config")
        .eq("organization_id", orgId)
        .maybeSingle();
      const raw = data?.whatsapp_cloud_config as
        | Partial<WhatsAppCloudStoredConfig>
        | undefined;
      if (raw && typeof raw === "object" && Object.keys(raw).length > 0) {
        const merged = { ...this.getOrInitWaConfig(orgId), ...raw };
        this.waConfigs.set(orgId, merged);
        return this.toPublicWaConfig(merged);
      }
    }
    return this.toPublicWaConfig(this.getOrInitWaConfig(orgId));
  }

  private async persistWaConfig(
    orgId: string,
    cfg: WhatsAppCloudStoredConfig,
  ): Promise<void> {
    this.waConfigs.set(orgId, cfg);
    if (isSupabaseAdminConfigured()) {
      const sb = getSupabaseAdminClient();
      await sb
        .from("workspace_settings")
        .upsert(
          {
            organization_id: orgId,
            whatsapp_cloud_config: cfg,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "organization_id" },
        );
    }
  }

  async updateWhatsAppConfig(
    orgId: string,
    patch: {
      phoneNumberId?: string;
      businessAccountId?: string;
      webhookUrl?: string;
      accessToken?: string;
      accessTokenExpiresAt?: string | null;
      appSecret?: string;
    },
    actorId: string,
    actorEmail: string,
    ipAddress?: string,
  ): Promise<WhatsAppCloudPublicConfig> {
    const current = this.getOrInitWaConfig(orgId);
    const beforePublic = this.toPublicWaConfig(current);

    const next: WhatsAppCloudStoredConfig = {
      ...current,
      ...(patch.phoneNumberId !== undefined
        ? { phoneNumberId: patch.phoneNumberId.trim() }
        : {}),
      ...(patch.businessAccountId !== undefined
        ? { businessAccountId: patch.businessAccountId.trim() }
        : {}),
      ...(patch.webhookUrl !== undefined
        ? { webhookUrl: patch.webhookUrl.trim() }
        : {}),
      ...(patch.accessTokenExpiresAt !== undefined
        ? { accessTokenExpiresAt: patch.accessTokenExpiresAt }
        : {}),
    };

    if (patch.accessToken && patch.accessToken.trim()) {
      const clean = patch.accessToken.trim();
      next.accessTokenEncrypted = encryptSessionData(clean);
      next.accessTokenLast4 = clean.slice(-4);
      next.tokenVersion += 1;
      next.connectionStatus = next.phoneNumberId ? "connected" : "disconnected";
      next.lastError = null;
    }

    if (patch.appSecret && patch.appSecret.trim()) {
      const clean = patch.appSecret.trim();
      next.appSecretEncrypted = encryptSessionData(clean);
      next.appSecretLast4 = clean.slice(-4);
    }

    await this.persistWaConfig(orgId, next);
    const afterPublic = this.toPublicWaConfig(next);

    await crmRepository.addAuditLog(
      "WA",
      "Updated WhatsApp Cloud configuration",
      `Updated by ${actorEmail}${ipAddress ? ` from ${ipAddress}` : ""}`,
      "WhatsApp Config",
      {
        actorId,
        beforeState: beforePublic,
        afterState: afterPublic,
        ...(ipAddress ? { ipAddress } : {}),
      },
    );

    return afterPublic;
  }

  async rotateVerifyToken(
    orgId: string,
    actorId: string,
    actorEmail: string,
    ipAddress?: string,
  ): Promise<WhatsAppCloudPublicConfig> {
    const current = this.getOrInitWaConfig(orgId);
    const beforeLast4 = current.verifyTokenLast4;
    const rawToken = `wa_verify_${randomBytes(16).toString("hex")}`;
    const next: WhatsAppCloudStoredConfig = {
      ...current,
      verifyTokenEncrypted: encryptSessionData(rawToken),
      verifyTokenLast4: rawToken.slice(-4),
    };
    await this.persistWaConfig(orgId, next);

    await crmRepository.addAuditLog(
      "WA",
      "Rotated WhatsApp verify token",
      `Rotated by ${actorEmail}${ipAddress ? ` from ${ipAddress}` : ""}`,
      "Token Rotated",
      {
        actorId,
        beforeState: { verifyTokenMasked: maskLast4(beforeLast4) },
        afterState: { verifyTokenMasked: maskLast4(next.verifyTokenLast4) },
        ...(ipAddress ? { ipAddress } : {}),
      },
    );

    return this.toPublicWaConfig(next);
  }

  async rotateAccessToken(
    orgId: string,
    newAccessToken: string,
    expiresAt: string | null,
    actorId: string,
    actorEmail: string,
    ipAddress?: string,
  ): Promise<WhatsAppCloudPublicConfig> {
    const clean = newAccessToken.trim();
    if (clean.length < 12) {
      throw new AppError(
        400,
        "validation_error",
        "Access token must be at least 12 characters",
      );
    }

    const current = this.getOrInitWaConfig(orgId);
    const beforeMasked = maskLast4(current.accessTokenLast4);

    // Replacing encrypted token & incrementing tokenVersion invalidates old token for future calls
    const next: WhatsAppCloudStoredConfig = {
      ...current,
      accessTokenEncrypted: encryptSessionData(clean),
      accessTokenLast4: clean.slice(-4),
      accessTokenExpiresAt: expiresAt,
      tokenVersion: current.tokenVersion + 1,
      lastError: null,
    };

    await this.persistWaConfig(orgId, next);

    await crmRepository.addAuditLog(
      "WA",
      "Rotated WhatsApp access token",
      `Rotated by ${actorEmail}${ipAddress ? ` from ${ipAddress}` : ""}`,
      "Token Rotated",
      {
        actorId,
        beforeState: {
          accessTokenMasked: beforeMasked,
          tokenVersion: current.tokenVersion,
        },
        afterState: {
          accessTokenMasked: maskLast4(next.accessTokenLast4),
          tokenVersion: next.tokenVersion,
        },
        ...(ipAddress ? { ipAddress } : {}),
      },
    );

    return this.toPublicWaConfig(next);
  }

  getActiveDecryptedAccessToken(orgId = DEFAULT_ORGANIZATION_ID): string | null {
    const cfg = this.getOrInitWaConfig(orgId);
    if (!cfg.accessTokenEncrypted) return null;
    return decryptSessionData(cfg.accessTokenEncrypted);
  }

  async testWhatsAppConnection(
    orgId = DEFAULT_ORGANIZATION_ID,
    actorId = "",
  ): Promise<{
    ok: boolean;
    status: "connected" | "error";
    phoneNumberId?: string;
    detail: string;
  }> {
    const cfg = this.getOrInitWaConfig(orgId);
    if (!cfg.phoneNumberId || !cfg.accessTokenEncrypted) {
      const accounts = actorId
        ? await whatsappManager.listAccountsForUser(actorId)
        : [];
      const connectedBaileys = accounts.find((a) => a.status === "CONNECTED");
      if (connectedBaileys) {
        return {
          ok: true,
          status: "connected",
          phoneNumberId: connectedBaileys.phoneNumber ?? connectedBaileys.id,
          detail: `Connected via Baileys session (${connectedBaileys.name})`,
        };
      }
      const errMsg = "Phone Number ID and Access Token are required to test Graph API";
      await this.persistWaConfig(orgId, {
        ...cfg,
        connectionStatus: "error",
        lastError: errMsg,
      });
      return { ok: false, status: "error", detail: errMsg };
    }

    const token = decryptSessionData(cfg.accessTokenEncrypted);
    try {
      const res = await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(cfg.phoneNumberId)}?fields=id,display_phone_number,verified_name`,
        {
          headers: { Authorization: `Bearer ${token}` },
        },
      );
      const payload = (await res.json().catch(() => ({}))) as {
        display_phone_number?: string;
        verified_name?: string;
        error?: { message?: string };
      };
      if (!res.ok) {
        const errMsg =
          payload.error?.message || `Graph API returned HTTP ${res.status}`;
        await this.persistWaConfig(orgId, {
          ...cfg,
          connectionStatus: "error",
          lastError: errMsg,
        });
        return { ok: false, status: "error", detail: errMsg };
      }

      await this.persistWaConfig(orgId, {
        ...cfg,
        connectionStatus: "connected",
        lastError: null,
      });
      return {
        ok: true,
        status: "connected",
        phoneNumberId: cfg.phoneNumberId,
        detail: `Verified: ${payload.verified_name ?? payload.display_phone_number ?? cfg.phoneNumberId}`,
      };
    } catch (error) {
      const errMsg =
        error instanceof Error ? error.message : "Failed to reach Graph API";
      await this.persistWaConfig(orgId, {
        ...cfg,
        connectionStatus: "error",
        lastError: errMsg,
      });
      return { ok: false, status: "error", detail: errMsg };
    }
  }

  async sendTestMessage(
    orgId: string,
    rawPhone: string,
    message: string,
    actorId: string,
    actorEmail: string,
    ipAddress?: string,
  ): Promise<{ ok: boolean; normalizedPhone: string; detail: string }> {
    const normalizedPhone = formatE164Phone(rawPhone);
    if (!normalizedPhone) {
      throw new AppError(
        400,
        "invalid_phone",
        "Enter a valid phone number in international format (e.g. +94771234567)",
      );
    }

    const accounts = await whatsappManager.listAccountsForUser(actorId);
    const connected = accounts.find((a) => a.status === "CONNECTED");
    if (connected) {
      const jid = `${normalizedPhone.slice(1)}@s.whatsapp.net`;
      await whatsappManager.sendTextMessage(connected.id, actorId, jid, message);
      await crmRepository.addAuditLog(
        "WA",
        `Sent test WhatsApp message to ${normalizedPhone}`,
        `Sent by ${actorEmail}${ipAddress ? ` from ${ipAddress}` : ""}`,
        "WhatsApp Test",
        { actorId, ...(ipAddress ? { ipAddress } : {}) },
      );
      return {
        ok: true,
        normalizedPhone,
        detail: `Sent via connected session (${connected.name})`,
      };
    }

    const cfg = this.getOrInitWaConfig(orgId);
    if (cfg.phoneNumberId && cfg.accessTokenEncrypted) {
      const token = decryptSessionData(cfg.accessTokenEncrypted);
      const res = await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(cfg.phoneNumberId)}/messages`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            messaging_product: "whatsapp",
            to: normalizedPhone.slice(1),
            type: "text",
            text: { body: message },
          }),
        },
      );
      const data = (await res.json().catch(() => ({}))) as {
        error?: { message?: string };
      };
      if (!res.ok) {
        throw new AppError(
          502,
          "whatsapp_send_failed",
          data.error?.message ?? `Graph API returned ${res.status}`,
        );
      }
      await crmRepository.addAuditLog(
        "WA",
        `Sent test WhatsApp message to ${normalizedPhone}`,
        `Sent via Cloud API by ${actorEmail}`,
        "WhatsApp Test",
        { actorId, ...(ipAddress ? { ipAddress } : {}) },
      );
      return {
        ok: true,
        normalizedPhone,
        detail: "Sent via WhatsApp Cloud API",
      };
    }

    throw new AppError(
      409,
      "not_connected",
      "No active WhatsApp session or Cloud API credentials configured",
    );
  }

  async verifyWebhookSignature(
    orgId: string,
    rawBody: string | Buffer,
    signatureHeader: string | undefined,
    ipAddress?: string,
  ): Promise<boolean> {
    const cfg = this.getOrInitWaConfig(orgId);
    const appSecret = cfg.appSecretEncrypted
      ? decryptSessionData(cfg.appSecretEncrypted)
      : process.env.WHATSAPP_APP_SECRET?.trim() || "";

    if (!appSecret || !signatureHeader || !signatureHeader.startsWith("sha256=")) {
      await crmRepository.addAuditLog(
        "SE",
        "Rejected unverified WhatsApp webhook",
        `Invalid or missing X-Hub-Signature-256${ipAddress ? ` from ${ipAddress}` : ""}`,
        "Webhook Rejected",
        { ...(ipAddress ? { ipAddress } : {}) },
      );
      return false;
    }

    const expected = `sha256=${createHmac("sha256", appSecret).update(rawBody).digest("hex")}`;
    const expectedBuf = Buffer.from(expected, "utf8");
    const actualBuf = Buffer.from(signatureHeader, "utf8");
    const valid =
      expectedBuf.length === actualBuf.length &&
      timingSafeEqual(expectedBuf, actualBuf);

    if (!valid) {
      await crmRepository.addAuditLog(
        "SE",
        "Rejected WhatsApp webhook with bad signature",
        `Signature mismatch${ipAddress ? ` from ${ipAddress}` : ""}`,
        "Webhook Rejected",
        { ...(ipAddress ? { ipAddress } : {}) },
      );
      return false;
    }

    await this.persistWaConfig(orgId, {
      ...cfg,
      lastWebhookAt: new Date().toISOString(),
      connectionStatus: "connected",
      lastError: null,
    });
    return true;
  }

  // --- Templates ---
  private getOrInitTemplates(orgId: string): WhatsAppTemplateItem[] {
    let list = this.templatesByOrg.get(orgId);
    if (!list) {
      list = [
        {
          id: "tpl-welcome",
          name: "welcome_greeting",
          category: "UTILITY",
          language: "en_US",
          status: "Approved",
          body: "Hello {{1}}, welcome to CRM Workspace! How can we help you today?",
          rejectionReason: null,
          updatedAt: new Date().toISOString(),
        },
        {
          id: "tpl-followup",
          name: "order_followup_reminder",
          category: "UTILITY",
          language: "en_US",
          status: "Pending",
          body: "Hi {{1}}, checking in on your quote #{{2}}. Reply anytime to continue.",
          rejectionReason: null,
          updatedAt: new Date().toISOString(),
        },
        {
          id: "tpl-promo",
          name: "flash_promo_blast",
          category: "MARKETING",
          language: "en_US",
          status: "Rejected",
          body: "50% OFF today only! Click here now.",
          rejectionReason:
            "Promotional template missing clear opt-out instructions (INVALID_FORMAT).",
          updatedAt: new Date().toISOString(),
        },
      ];
      this.templatesByOrg.set(orgId, list);
    }
    return list;
  }

  async listTemplates(
    orgId: string,
    opts: { status?: string; q?: string; limit?: number; offset?: number } = {},
  ) {
    let items = [...this.getOrInitTemplates(orgId)];
    if (opts.status && opts.status !== "All") {
      items = items.filter((t) => t.status === opts.status);
    }
    if (opts.q) {
      const q = opts.q.toLowerCase();
      items = items.filter(
        (t) =>
          t.name.toLowerCase().includes(q) || t.body.toLowerCase().includes(q),
      );
    }
    const total = items.length;
    const limit = Math.min(Math.max(opts.limit ?? 50, 1), 200);
    const offset = Math.max(opts.offset ?? 0, 0);
    return { items: items.slice(offset, offset + limit), total };
  }

  async syncTemplates(
    orgId: string,
    actorId: string,
    actorEmail: string,
    ipAddress?: string,
  ): Promise<WhatsAppTemplateItem[]> {
    const items = this.getOrInitTemplates(orgId).map((t) => ({
      ...t,
      updatedAt: new Date().toISOString(),
    }));
    this.templatesByOrg.set(orgId, items);
    await crmRepository.addAuditLog(
      "WA",
      "Synced WhatsApp message templates",
      `Synced ${items.length} template(s) by ${actorEmail}`,
      "Templates Synced",
      { actorId, ...(ipAddress ? { ipAddress } : {}) },
    );
    return items;
  }

  async createTemplate(
    orgId: string,
    input: { name: string; category: string; language: string; body: string },
    actorId: string,
    actorEmail: string,
    ipAddress?: string,
  ): Promise<WhatsAppTemplateItem> {
    const items = this.getOrInitTemplates(orgId);
    const normalizedName = input.name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, "_");
    if (!normalizedName) {
      throw new AppError(400, "validation_error", "Template name is required");
    }
    if (items.some((t) => t.name === normalizedName)) {
      throw new AppError(409, "template_exists", "Template with this name already exists");
    }
    const created: WhatsAppTemplateItem = {
      id: randomUUID(),
      name: normalizedName,
      category: input.category,
      language: input.language,
      status: "Pending",
      body: input.body.trim(),
      rejectionReason: null,
      updatedAt: new Date().toISOString(),
    };
    items.unshift(created);
    await crmRepository.addAuditLog(
      "WA",
      `Created template "${created.name}"`,
      `Created by ${actorEmail}`,
      "Template Created",
      { actorId, afterState: created, ...(ipAddress ? { ipAddress } : {}) },
    );
    return created;
  }

  async deleteTemplate(
    orgId: string,
    templateId: string,
    actorId: string,
    actorEmail: string,
    ipAddress?: string,
  ): Promise<void> {
    const items = this.getOrInitTemplates(orgId);
    const idx = items.findIndex((t) => t.id === templateId);
    if (idx === -1) throw new AppError(404, "not_found", "Template not found");
    const [removed] = items.splice(idx, 1);
    await crmRepository.addAuditLog(
      "WA",
      `Deleted template "${removed!.name}"`,
      `Deleted by ${actorEmail}`,
      "Template Deleted",
      { actorId, beforeState: removed, ...(ipAddress ? { ipAddress } : {}) },
    );
  }

  async updateTemplate(
    orgId: string,
    templateId: string,
    patch: { category?: string; body?: string },
    actorId: string,
    actorEmail: string,
    ipAddress?: string,
  ): Promise<WhatsAppTemplateItem> {
    const items = this.getOrInitTemplates(orgId);
    const idx = items.findIndex((t) => t.id === templateId);
    if (idx === -1) {
      throw new AppError(404, "not_found", "Template not found");
    }
    const current = items[idx]!;
    if (current.status === "Approved" && patch.body && patch.body !== current.body) {
      throw new AppError(
        400,
        "template_locked",
        "Approved template body cannot be edited directly; submit a new version or edit category",
      );
    }
    const updated: WhatsAppTemplateItem = {
      ...current,
      ...(patch.category ? { category: patch.category } : {}),
      ...(patch.body !== undefined ? { body: patch.body } : {}),
      updatedAt: new Date().toISOString(),
    };
    items[idx] = updated;
    await crmRepository.addAuditLog(
      "WA",
      `Updated template "${updated.name}"`,
      `Updated by ${actorEmail}`,
      "Template Updated",
      {
        actorId,
        beforeState: current,
        afterState: updated,
        ...(ipAddress ? { ipAddress } : {}),
      },
    );
    return updated;
  }

  // --- Pipelines & Stages ---
  private getOrInitPipelines(orgId: string): PipelineItem[] {
    let list = this.pipelinesByOrg.get(orgId);
    if (!list) {
      list = [makeDefaultPipeline()];
      this.pipelinesByOrg.set(orgId, list);
    }
    return list;
  }

  async listPipelines(orgId: string): Promise<PipelineItem[]> {
    const pipelines = this.getOrInitPipelines(orgId);
    const leads = await crmRepository.listLeads();
    return pipelines.map((p) => ({
      ...p,
      stages: [...p.stages]
        .sort((a, b) => a.position - b.position)
        .map((s) => ({
          ...s,
          leadCount: leads.filter((l) => l.stage === s.name).length,
        })),
    }));
  }

  async createPipeline(
    orgId: string,
    name: string,
    actorId: string,
    actorEmail: string,
    ipAddress?: string,
  ): Promise<PipelineItem> {
    const pipelines = this.getOrInitPipelines(orgId);
    const id = randomUUID();
    const created: PipelineItem = {
      id,
      name: name.trim(),
      isDefault: pipelines.length === 0,
      stages: [
        { id: randomUUID(), pipelineId: id, name: "New", position: 0, probability: 10, color: "#3B82F6", isTerminal: false },
        { id: randomUUID(), pipelineId: id, name: "Won", position: 1, probability: 100, color: "#00D6A0", isTerminal: true },
      ],
    };
    pipelines.push(created);
    await crmRepository.addAuditLog(
      "PL",
      `Created pipeline "${created.name}"`,
      `Created by ${actorEmail}`,
      "Pipeline Created",
      { actorId, afterState: created, ...(ipAddress ? { ipAddress } : {}) },
    );
    return created;
  }

  async updatePipeline(
    orgId: string,
    pipelineId: string,
    name: string,
    actorId: string,
    actorEmail: string,
    ipAddress?: string,
  ): Promise<PipelineItem> {
    const pipelines = this.getOrInitPipelines(orgId);
    const target = pipelines.find((p) => p.id === pipelineId);
    if (!target) throw new AppError(404, "not_found", "Pipeline not found");
    const prevName = target.name;
    target.name = name.trim();
    await crmRepository.addAuditLog(
      "PL",
      `Renamed pipeline "${prevName}" to "${target.name}"`,
      `Updated by ${actorEmail}`,
      "Pipeline Updated",
      {
        actorId,
        beforeState: { name: prevName },
        afterState: { name: target.name },
        ...(ipAddress ? { ipAddress } : {}),
      },
    );
    return target;
  }

  async deletePipeline(
    orgId: string,
    pipelineId: string,
    actorId: string,
    actorEmail: string,
    ipAddress?: string,
  ): Promise<void> {
    const pipelines = this.getOrInitPipelines(orgId);
    const idx = pipelines.findIndex((p) => p.id === pipelineId);
    if (idx === -1) throw new AppError(404, "not_found", "Pipeline not found");
    if (pipelines[idx]!.isDefault) {
      throw new AppError(409, "default_pipeline", "Cannot delete the default pipeline");
    }
    const [removed] = pipelines.splice(idx, 1);
    await crmRepository.addAuditLog(
      "PL",
      `Deleted pipeline "${removed!.name}"`,
      `Deleted by ${actorEmail}`,
      "Pipeline Deleted",
      { actorId, beforeState: removed, ...(ipAddress ? { ipAddress } : {}) },
    );
  }

  async createStage(
    orgId: string,
    pipelineId: string,
    input: { name: string; probability: number; color: string; isTerminal?: boolean },
    actorId: string,
    actorEmail: string,
    ipAddress?: string,
  ): Promise<PipelineStageItem> {
    const pipelines = this.getOrInitPipelines(orgId);
    const pipeline = pipelines.find((p) => p.id === pipelineId);
    if (!pipeline) throw new AppError(404, "not_found", "Pipeline not found");
    const stage: PipelineStageItem = {
      id: randomUUID(),
      pipelineId,
      name: input.name.trim(),
      position: pipeline.stages.length,
      probability: input.probability,
      color: input.color,
      isTerminal: Boolean(input.isTerminal),
    };
    pipeline.stages.push(stage);
    await crmRepository.addAuditLog(
      "PL",
      `Added stage "${stage.name}"`,
      `Pipeline ${pipeline.name} by ${actorEmail}`,
      "Stage Created",
      { actorId, afterState: stage, ...(ipAddress ? { ipAddress } : {}) },
    );
    return stage;
  }

  async updateStage(
    orgId: string,
    pipelineId: string,
    stageId: string,
    patch: { name?: string; probability?: number; color?: string; isTerminal?: boolean },
    actorId: string,
    actorEmail: string,
    ipAddress?: string,
  ): Promise<PipelineStageItem> {
    const pipelines = this.getOrInitPipelines(orgId);
    const pipeline = pipelines.find((p) => p.id === pipelineId);
    if (!pipeline) throw new AppError(404, "not_found", "Pipeline not found");
    const stage = pipeline.stages.find((s) => s.id === stageId);
    if (!stage) throw new AppError(404, "not_found", "Stage not found");
    const before = { ...stage };
    if (patch.name !== undefined) stage.name = patch.name.trim();
    if (patch.probability !== undefined) stage.probability = patch.probability;
    if (patch.color !== undefined) stage.color = patch.color;
    if (patch.isTerminal !== undefined) stage.isTerminal = patch.isTerminal;
    await crmRepository.addAuditLog(
      "PL",
      `Updated stage "${stage.name}"`,
      `Updated by ${actorEmail}`,
      "Stage Updated",
      { actorId, beforeState: before, afterState: stage, ...(ipAddress ? { ipAddress } : {}) },
    );
    return stage;
  }

  async deleteStage(
    orgId: string,
    pipelineId: string,
    stageId: string,
    moveToStageId: string | undefined,
    actorId: string,
    actorEmail: string,
    ipAddress?: string,
  ): Promise<{ deleted: true; movedLeads: number }> {
    const pipelines = this.getOrInitPipelines(orgId);
    const pipeline = pipelines.find((p) => p.id === pipelineId);
    if (!pipeline) throw new AppError(404, "not_found", "Pipeline not found");
    const idx = pipeline.stages.findIndex((s) => s.id === stageId);
    if (idx === -1) throw new AppError(404, "not_found", "Stage not found");
    const stage = pipeline.stages[idx]!;
    if (pipeline.stages.length <= 1) {
      throw new AppError(409, "last_stage", "Pipeline must have at least one stage");
    }

    const leads = await crmRepository.listLeads();
    const affectedLeads = leads.filter((l) => l.stage === stage.name);
    let movedLeads = 0;

    if (affectedLeads.length > 0) {
      if (!moveToStageId) {
        throw new AppError(
          409,
          "stage_has_leads",
          `Stage "${stage.name}" has ${affectedLeads.length} lead(s). Choose a target stage to move them before deleting.`,
        );
      }
      const targetStage = pipeline.stages.find((s) => s.id === moveToStageId);
      if (!targetStage || targetStage.id === stage.id) {
        throw new AppError(400, "invalid_target_stage", "Valid target stage required");
      }
      for (const lead of affectedLeads) {
        await crmRepository.updateLeadStage(lead.id, {
          stage: targetStage.name as never,
        });
        movedLeads += 1;
      }
    }

    pipeline.stages.splice(idx, 1);
    pipeline.stages.forEach((s, i) => {
      s.position = i;
    });

    await crmRepository.addAuditLog(
      "PL",
      `Deleted stage "${stage.name}"`,
      `Moved ${movedLeads} lead(s); deleted by ${actorEmail}`,
      "Stage Deleted",
      { actorId, beforeState: stage, ...(ipAddress ? { ipAddress } : {}) },
    );
    return { deleted: true, movedLeads };
  }

  async reorderStages(
    orgId: string,
    pipelineId: string,
    stageIds: string[],
    actorId: string,
    actorEmail: string,
    ipAddress?: string,
  ): Promise<PipelineStageItem[]> {
    const pipelines = this.getOrInitPipelines(orgId);
    const pipeline = pipelines.find((p) => p.id === pipelineId);
    if (!pipeline) throw new AppError(404, "not_found", "Pipeline not found");
    const byId = new Map(pipeline.stages.map((s) => [s.id, s]));
    const reordered: PipelineStageItem[] = [];
    for (const id of stageIds) {
      const s = byId.get(id);
      if (s) {
        s.position = reordered.length;
        reordered.push(s);
        byId.delete(id);
      }
    }
    for (const remaining of byId.values()) {
      remaining.position = reordered.length;
      reordered.push(remaining);
    }
    pipeline.stages = reordered;
    await crmRepository.addAuditLog(
      "PL",
      `Reordered stages in "${pipeline.name}"`,
      `Updated by ${actorEmail}`,
      "Stage Reordered",
      { actorId, afterState: stageIds, ...(ipAddress ? { ipAddress } : {}) },
    );
    return reordered;
  }

  // --- Custom Fields (with archive-on-delete) ---
  private getOrInitCustomFields(orgId: string): CustomFieldItem[] {
    let list = this.customFieldsByOrg.get(orgId);
    if (!list) {
      list = [
        {
          id: "cf-company-size",
          name: "Company Size",
          type: "single_select",
          options: ["1-10", "11-50", "51-200", "200+"],
          required: false,
          showOnContact: true,
          showOnLead: true,
          position: 0,
          archived: false,
        },
        {
          id: "cf-renewal-date",
          name: "Contract Renewal",
          type: "date",
          options: [],
          required: false,
          showOnContact: false,
          showOnLead: true,
          position: 1,
          archived: false,
        },
      ];
      this.customFieldsByOrg.set(orgId, list);
    }
    return list;
  }

  async listCustomFields(orgId: string, includeArchived = false): Promise<CustomFieldItem[]> {
    const list = [...this.getOrInitCustomFields(orgId)].sort(
      (a, b) => a.position - b.position,
    );
    return includeArchived ? list : list.filter((f) => !f.archived);
  }

  async createCustomField(
    orgId: string,
    input: {
      name: string;
      type: CustomFieldType;
      options?: string[];
      required?: boolean;
      showOnContact?: boolean;
      showOnLead?: boolean;
    },
    actorId: string,
    actorEmail: string,
    ipAddress?: string,
  ): Promise<CustomFieldItem> {
    const list = this.getOrInitCustomFields(orgId);
    if (
      list.some(
        (f) =>
          !f.archived && f.name.toLowerCase() === input.name.trim().toLowerCase(),
      )
    ) {
      throw new AppError(409, "field_exists", "A custom field with this name already exists");
    }
    const created: CustomFieldItem = {
      id: randomUUID(),
      name: input.name.trim(),
      type: input.type,
      options: input.options ?? [],
      required: Boolean(input.required),
      showOnContact: input.showOnContact ?? true,
      showOnLead: input.showOnLead ?? false,
      position: list.length,
      archived: false,
    };
    list.push(created);
    await crmRepository.addAuditLog(
      "CF",
      `Created custom field "${created.name}"`,
      `Created by ${actorEmail}`,
      "Custom Field",
      { actorId, afterState: created, ...(ipAddress ? { ipAddress } : {}) },
    );
    return created;
  }

  async updateCustomField(
    orgId: string,
    fieldId: string,
    patch: Partial<Omit<CustomFieldItem, "id" | "position" | "archived">>,
    actorId: string,
    actorEmail: string,
    ipAddress?: string,
  ): Promise<CustomFieldItem> {
    const list = this.getOrInitCustomFields(orgId);
    const field = list.find((f) => f.id === fieldId);
    if (!field) throw new AppError(404, "not_found", "Custom field not found");
    const before = { ...field };
    if (patch.name !== undefined) field.name = patch.name.trim();
    if (patch.type !== undefined) field.type = patch.type;
    if (patch.options !== undefined) field.options = patch.options;
    if (patch.required !== undefined) field.required = patch.required;
    if (patch.showOnContact !== undefined) field.showOnContact = patch.showOnContact;
    if (patch.showOnLead !== undefined) field.showOnLead = patch.showOnLead;
    await crmRepository.addAuditLog(
      "CF",
      `Updated custom field "${field.name}"`,
      `Updated by ${actorEmail}`,
      "Custom Field",
      { actorId, beforeState: before, afterState: field, ...(ipAddress ? { ipAddress } : {}) },
    );
    return field;
  }

  async reorderCustomFields(
    orgId: string,
    fieldIds: string[],
    actorId: string,
    actorEmail: string,
    ipAddress?: string,
  ): Promise<CustomFieldItem[]> {
    const list = this.getOrInitCustomFields(orgId);
    const order = new Map(fieldIds.map((id, idx) => [id, idx]));
    list.sort((a, b) => (order.get(a.id) ?? 999) - (order.get(b.id) ?? 999));
    list.forEach((f, idx) => {
      f.position = idx;
    });
    await crmRepository.addAuditLog(
      "CF",
      "Reordered custom fields",
      `Updated by ${actorEmail}`,
      "Custom Field",
      { actorId, afterState: fieldIds, ...(ipAddress ? { ipAddress } : {}) },
    );
    return list.filter((f) => !f.archived);
  }

  async archiveCustomField(
    orgId: string,
    fieldId: string,
    actorId: string,
    actorEmail: string,
    ipAddress?: string,
  ): Promise<CustomFieldItem> {
    const list = this.getOrInitCustomFields(orgId);
    const field = list.find((f) => f.id === fieldId);
    if (!field) throw new AppError(404, "not_found", "Custom field not found");
    field.archived = true;
    await crmRepository.addAuditLog(
      "CF",
      `Archived custom field "${field.name}"`,
      `Stored values preserved; archived by ${actorEmail}`,
      "Custom Field",
      { actorId, afterState: { archived: true }, ...(ipAddress ? { ipAddress } : {}) },
    );
    return field;
  }

  // --- Automations ---
  private getOrInitAutomations(orgId: string): AutomationRuleItem[] {
    let list = this.automationsByOrg.get(orgId);
    if (!list) {
      list = [
        {
          id: "auto-round-robin",
          name: "Assign inbound WhatsApp chats via round-robin",
          trigger: "Inbound message on unassigned chat",
          conditions: ["Channel is WhatsApp", "Within business hours"],
          actions: ["Assign next available agent", "Set status to Open"],
          enabled: true,
          lastRunAt: new Date(Date.now() - 1800_000).toISOString(),
          lastRunResult: "Success (assigned 1 chat)",
        },
        {
          id: "auto-sla-alert",
          name: "Escalate breached SLA conversations",
          trigger: "No agent reply after 15 minutes",
          conditions: ["Status is Open", "Assigned agent online"],
          actions: ["Notify Team Lead", "Add SLA tag"],
          enabled: false,
          lastRunAt: null,
          lastRunResult: "Disabled",
        },
      ];
      this.automationsByOrg.set(orgId, list);
    }
    return list;
  }

  async listAutomations(orgId: string): Promise<AutomationRuleItem[]> {
    return [...this.getOrInitAutomations(orgId)];
  }

  async toggleAutomation(
    orgId: string,
    ruleId: string,
    enabled: boolean,
    actorId: string,
    actorEmail: string,
    ipAddress?: string,
  ): Promise<AutomationRuleItem> {
    const list = this.getOrInitAutomations(orgId);
    const rule = list.find((r) => r.id === ruleId);
    if (!rule) throw new AppError(404, "not_found", "Automation rule not found");
    const prev = rule.enabled;
    rule.enabled = enabled;
    await crmRepository.addAuditLog(
      "AU",
      `${enabled ? "Enabled" : "Disabled"} automation "${rule.name}"`,
      `Updated by ${actorEmail}`,
      "Automation Updated",
      {
        actorId,
        beforeState: { enabled: prev },
        afterState: { enabled },
        ...(ipAddress ? { ipAddress } : {}),
      },
    );
    return rule;
  }

  async createAutomation(
    orgId: string,
    input: {
      name: string;
      trigger: string;
      conditions: string[];
      actions: string[];
      enabled?: boolean;
    },
    actorId: string,
    actorEmail: string,
    ipAddress?: string,
  ): Promise<AutomationRuleItem> {
    const list = this.getOrInitAutomations(orgId);
    const created: AutomationRuleItem = {
      id: randomUUID(),
      name: input.name.trim(),
      trigger: input.trigger.trim(),
      conditions: input.conditions,
      actions: input.actions,
      enabled: input.enabled ?? true,
      lastRunAt: null,
      lastRunResult: input.enabled === false ? "Disabled" : "Never run",
    };
    list.unshift(created);
    await crmRepository.addAuditLog(
      "AU",
      `Created automation "${created.name}"`,
      `Created by ${actorEmail}`,
      "Automation Created",
      { actorId, afterState: created, ...(ipAddress ? { ipAddress } : {}) },
    );
    return created;
  }

  async deleteAutomation(
    orgId: string,
    ruleId: string,
    actorId: string,
    actorEmail: string,
    ipAddress?: string,
  ): Promise<void> {
    const list = this.getOrInitAutomations(orgId);
    const idx = list.findIndex((r) => r.id === ruleId);
    if (idx === -1) throw new AppError(404, "not_found", "Automation rule not found");
    const [removed] = list.splice(idx, 1);
    await crmRepository.addAuditLog(
      "AU",
      `Deleted automation "${removed!.name}"`,
      `Deleted by ${actorEmail}`,
      "Automation Deleted",
      { actorId, beforeState: removed, ...(ipAddress ? { ipAddress } : {}) },
    );
  }

  // --- Billing ---
  async getBillingSummary(): Promise<BillingSummary> {
    const [contacts, users, conversations] = await Promise.all([
      crmRepository.listContacts(),
      repositories.users.list(),
      crmRepository.listConversations(),
    ]);
    const activeAgents = users.filter((u) => u.status === "active").length;
    const messageCount = conversations.reduce(
      (sum, c) => sum + c.messages.length,
      0,
    );

    return {
      plan: "Growth Workspace",
      status: "active",
      renewalDate: "2027-01-01",
      usage: {
        contacts: { used: contacts.length, limit: 10000 },
        agents: { used: activeAgents, limit: 25 },
        messagesThisMonth: { used: messageCount, limit: 50000 },
      },
      invoices: [
        { id: "INV-2026-12", date: "2026-12-01", amount: "$99.00", status: "Paid" },
        { id: "INV-2026-11", date: "2026-11-01", amount: "$99.00", status: "Paid" },
      ],
    };
  }

  // --- Data Export & Danger Zone ---
  async exportWorkspaceData(
    orgId: string,
    actorId: string,
    actorEmail: string,
    ipAddress?: string,
  ) {
    const [settings, contacts, leads, tasks, tags, segments] = await Promise.all([
      settingsService.getSettings(orgId),
      crmRepository.listContacts(),
      crmRepository.listLeads(),
      crmRepository.listTasks(),
      crmRepository.listTags(),
      crmRepository.listSegments(),
    ]);

    await crmRepository.addAuditLog(
      "SE",
      "Requested workspace data export",
      `Exported by ${actorEmail}${ipAddress ? ` from ${ipAddress}` : ""}`,
      "Data Export",
      { actorId, ...(ipAddress ? { ipAddress } : {}) },
    );

    return {
      exportedAt: new Date().toISOString(),
      workspace: {
        name: settings.workspaceName,
        slug: settings.workspaceSlug,
        timezone: settings.timezone,
      },
      counts: {
        contacts: contacts.length,
        leads: leads.length,
        tasks: tasks.length,
        tags: tags.length,
        segments: segments.length,
      },
      contacts,
      leads,
      tasks,
      tags,
      segments,
    };
  }

  async transferOwnership(
    actorId: string,
    targetUserId: string,
    password: string,
    confirmation: string,
    ipAddress?: string,
  ): Promise<void> {
    if (confirmation !== "TRANSFER") {
      throw new AppError(
        400,
        "validation_error",
        'Type "TRANSFER" to confirm ownership transfer',
      );
    }
    if (actorId === targetUserId) {
      throw new AppError(400, "invalid_target", "You are already the Owner");
    }

    const actor = await repositories.users.findById(actorId);
    if (!actor || !actor.passwordHash) {
      throw new AppError(401, "invalid_credentials", "Password verification failed");
    }
    const valid = await verifyPassword(password, actor.passwordHash);
    if (!valid) {
      throw new AppError(401, "invalid_credentials", "Incorrect password");
    }

    const target = await repositories.users.findById(targetUserId);
    if (!target || target.status !== "active") {
      throw new AppError(404, "user_not_found", "Active target member not found");
    }

    const ownerRole = await repositories.roles.findBySlug("owner");
    const adminRole = await repositories.roles.findBySlug("administrator");
    if (!ownerRole || !adminRole) {
      throw new AppError(500, "role_missing", "System roles missing");
    }

    const now = new Date();
    await repositories.users.update(target.id, { roleId: ownerRole.id, now });
    await repositories.users.update(actor.id, { roleId: adminRole.id, now });

    await crmRepository.addAuditLog(
      "DZ",
      `Transferred workspace ownership to ${target.email}`,
      `Initiated by ${actor.email}${ipAddress ? ` from ${ipAddress}` : ""}`,
      "Ownership Transferred",
      {
        actorId,
        beforeState: { ownerId: actor.id },
        afterState: { ownerId: target.id },
        ...(ipAddress ? { ipAddress } : {}),
      },
    );
  }

  async deleteWorkspace(
    orgId: string,
    actorId: string,
    workspaceNameConfirmation: string,
    password: string,
    ipAddress?: string,
  ): Promise<void> {
    const settings = await settingsService.getSettings(orgId);
    if (workspaceNameConfirmation.trim() !== settings.workspaceName.trim()) {
      throw new AppError(
        400,
        "validation_error",
        "Workspace name does not match",
      );
    }

    const actor = await repositories.users.findById(actorId);
    if (!actor || !actor.passwordHash) {
      throw new AppError(401, "invalid_credentials", "Password verification failed");
    }
    const valid = await verifyPassword(password, actor.passwordHash);
    if (!valid) {
      throw new AppError(401, "invalid_credentials", "Incorrect password");
    }

    await settingsService.markWorkspaceDeleted(orgId, actorId, ipAddress);
  }
}

export const settingsExtraService = new SettingsExtraService();

export const whatsappConfigPatchSchema = z
  .object({
    phoneNumberId: z.string().trim().max(120).optional(),
    businessAccountId: z.string().trim().max(120).optional(),
    webhookUrl: z.string().trim().url().max(300).optional(),
    accessToken: z.string().trim().min(12).max(500).optional(),
    accessTokenExpiresAt: z.string().datetime().nullable().optional(),
    appSecret: z.string().trim().min(8).max(200).optional(),
  })
  .strict();
