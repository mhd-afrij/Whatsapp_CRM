import { Router, type Request, type Response } from "express";

import { crmRepository } from "../../db/crm.repository";
import { apiRateLimiter } from "../../middleware/rate-limit";
import { requireAuth, requirePermission } from "../auth/auth.middleware";
import { mediaService } from "../media/media.service";
import { DEFAULT_ORGANIZATION_ID } from "../settings/settings.service";
import { whatsappManager } from "./whatsapp.manager";
import { whatsappMediaService } from "./whatsapp-media.service";
import { whatsappRepository } from "./whatsapp.repository";

export const whatsappMultiRouter = Router();

function getUserId(request: Request): string {
  return request.auth?.user.id ?? "";
}

function notFound(response: Response): void {
  response
    .status(404)
    .json({ error: "Account not found", code: "not_found" });
}

whatsappMultiRouter.use(requireAuth, apiRateLimiter);

whatsappMultiRouter.get("/health", (_request: Request, response: Response) => {
  response.json({ data: whatsappManager.getHealth() });
});

whatsappMultiRouter.get("/accounts", async (request: Request, response: Response) => {
  const accounts = await whatsappManager.listAccountsForUser(getUserId(request));
  response.json({ data: accounts });
});

whatsappMultiRouter.post("/accounts", async (request: Request, response: Response) => {
  const { name, isDefault } = request.body || {};
  if (typeof name !== "string" || !name.trim()) {
    response
      .status(400)
      .json({ error: "Account name is required", code: "bad_request" });
    return;
  }
  const account = await whatsappManager.createAccount(
    getUserId(request),
    name.trim().slice(0, 120),
    Boolean(isDefault),
  );
  response.status(201).json({ data: account });
});

whatsappMultiRouter.get(
  "/accounts/:accountId",
  async (request: Request, response: Response) => {
    const account = await whatsappManager.getAccountForUser(
      String(request.params.accountId),
      getUserId(request),
    );
    if (!account) {
      notFound(response);
      return;
    }
    response.json({ data: account });
  },
);

whatsappMultiRouter.patch(
  "/accounts/:accountId",
  async (request: Request, response: Response) => {
    const body = request.body || {};
    const updates: { name?: string; isDefault?: boolean } = {};
    if (typeof body.name === "string" && body.name.trim()) {
      updates.name = body.name.trim().slice(0, 120);
    }
    if (typeof body.isDefault === "boolean") {
      updates.isDefault = body.isDefault;
    }

    const updated = await whatsappManager.updateAccount(
      String(request.params.accountId),
      getUserId(request),
      updates,
    );
    if (!updated) {
      notFound(response);
      return;
    }
    response.json({ data: updated });
  },
);

whatsappMultiRouter.delete(
  "/accounts/:accountId",
  async (request: Request, response: Response) => {
    const ok = await whatsappManager.deleteAccount(
      String(request.params.accountId),
      getUserId(request),
    );
    if (!ok) {
      notFound(response);
      return;
    }
    response.json({ data: { deleted: true } });
  },
);

whatsappMultiRouter.post(
  "/accounts/:accountId/connect",
  async (request: Request, response: Response) => {
    const account = await whatsappManager.connectAccount(
      String(request.params.accountId),
      getUserId(request),
    );
    if (!account) {
      notFound(response);
      return;
    }
    response.json({ data: account });
  },
);

whatsappMultiRouter.post(
  "/accounts/:accountId/pairing-code",
  async (request: Request, response: Response) => {
    const { phoneNumber } = (request.body || {}) as { phoneNumber?: string };
    if (!phoneNumber || typeof phoneNumber !== "string") {
      response.status(400).json({
        error: { code: "bad_request", message: "phoneNumber is required" },
      });
      return;
    }
    try {
      const pairingCode = await whatsappManager.requestPairingCode(
        String(request.params.accountId),
        getUserId(request),
        phoneNumber,
      );
      response.json({ data: { pairingCode } });
    } catch (err: unknown) {
      const e = err as { status?: number; code?: string; message?: string };
      response.status(e?.status || 400).json({
        error: e?.message || "Failed to generate pairing code",
        code: e?.code || "pairing_failed",
      });
    }
  },
);

whatsappMultiRouter.post(
  "/accounts/:accountId/reconnect",
  async (request: Request, response: Response) => {
    const userId = getUserId(request);
    const accountId = String(request.params.accountId);
    const disconnected = await whatsappManager.disconnectAccount(
      accountId,
      userId,
    );
    if (!disconnected) {
      notFound(response);
      return;
    }
    const account = await whatsappManager.connectAccount(accountId, userId);
    if (!account) {
      notFound(response);
      return;
    }
    response.json({ data: account });
  },
);

whatsappMultiRouter.post(
  "/accounts/:accountId/disconnect",
  async (request: Request, response: Response) => {
    const ok = await whatsappManager.disconnectAccount(
      String(request.params.accountId),
      getUserId(request),
    );
    if (!ok) {
      notFound(response);
      return;
    }
    response.json({ data: { disconnected: true } });
  },
);

whatsappMultiRouter.post(
  "/accounts/:accountId/unlink",
  async (request: Request, response: Response) => {
    const ok = await whatsappManager.unlinkAccount(
      String(request.params.accountId),
      getUserId(request),
    );
    if (!ok) {
      notFound(response);
      return;
    }
    response.json({ data: { unlinked: true } });
  },
);

whatsappMultiRouter.get(
  "/accounts/:accountId/status",
  async (request: Request, response: Response) => {
    const account = await whatsappManager.getAccountForUser(
      String(request.params.accountId),
      getUserId(request),
    );
    if (!account) {
      notFound(response);
      return;
    }
    response.json({
      data: { status: account.status, phoneNumber: account.phoneNumber },
    });
  },
);

whatsappMultiRouter.get(
  "/accounts/:accountId/details",
  requirePermission("whatsapp.accounts.view"),
  async (request: Request, response: Response) => {
    const details = await whatsappManager.getAccountDetails(
      String(request.params.accountId),
      getUserId(request),
    );
    if (!details) {
      notFound(response);
      return;
    }
    response.json({ data: details });
  },
);

whatsappMultiRouter.post(
  "/accounts/:accountId/qr/refresh",
  requirePermission("whatsapp.accounts.manage"),
  async (request: Request, response: Response) => {
    const accountId = String(request.params.accountId);
    const userId = getUserId(request);
    const existing = await whatsappManager.getAccountForUser(accountId, userId);
    if (!existing) {
      notFound(response);
      return;
    }
    await whatsappManager.disconnectAccount(accountId, userId);
    await whatsappManager.connectAccount(accountId, userId);
    const state = whatsappManager.getQrState(accountId, userId);
    response.json({ data: state });
  },
);

whatsappMultiRouter.get(
  "/accounts/:accountId/qr",
  async (request: Request, response: Response) => {
    const state = whatsappManager.getQrState(
      String(request.params.accountId),
      getUserId(request),
    );
    if (!state) {
      notFound(response);
      return;
    }
    response.json({ data: state });
  },
);

whatsappMultiRouter.get(
  "/accounts/:accountId/chats",
  async (request: Request, response: Response) => {
    const accountId = String(request.params.accountId);
    const userId = getUserId(request);
    if (!(await whatsappManager.getAccountForUser(accountId, userId))) {
      notFound(response);
      return;
    }
    const limit =
      typeof request.query.limit === "string"
        ? Number(request.query.limit)
        : undefined;
    const offset =
      typeof request.query.offset === "string"
        ? Number(request.query.offset)
        : undefined;
    response.json({
      data: await whatsappManager.listChats(accountId, userId, {
        ...(limit !== undefined && Number.isFinite(limit) ? { limit } : {}),
        ...(offset !== undefined && Number.isFinite(offset) ? { offset } : {}),
      }),
    });
  },
);

async function handleMarkChatRead(request: Request, response: Response) {
  const accountId = String(request.params.accountId);
  const remoteJid = decodeURIComponent(String(request.params.remoteJid));
  const chat = await whatsappManager.markChatRead(
    accountId,
    getUserId(request),
    remoteJid,
  );
  if (!chat) {
    notFound(response);
    return;
  }
  response.json({ data: chat });
}

whatsappMultiRouter.post(
  "/accounts/:accountId/chats/:remoteJid/read",
  handleMarkChatRead,
);

whatsappMultiRouter.patch(
  "/accounts/:accountId/chats/:remoteJid/read",
  handleMarkChatRead,
);

whatsappMultiRouter.get(
  "/accounts/:accountId/messages",
  async (request: Request, response: Response) => {
    const accountId = String(request.params.accountId);
    const userId = getUserId(request);
    if (!(await whatsappManager.getAccountForUser(accountId, userId))) {
      notFound(response);
      return;
    }
    const remoteJid =
      typeof request.query.remoteJid === "string"
        ? request.query.remoteJid
        : undefined;
    const cursor =
      typeof request.query.cursor === "string"
        ? request.query.cursor
        : undefined;
    const limit =
      typeof request.query.limit === "string"
        ? Number(request.query.limit)
        : undefined;
    response.json({
      data: await whatsappManager.listMessages(accountId, userId, {
        ...(remoteJid ? { remoteJid } : {}),
        ...(cursor ? { cursor } : {}),
        ...(limit !== undefined && Number.isFinite(limit) ? { limit } : {}),
      }),
    });
  },
);

whatsappMultiRouter.post(
  "/accounts/:accountId/messages",
  async (request: Request, response: Response) => {
    const {
      to,
      text,
      idempotencyKey,
      queueIfOffline,
      media,
      quotedMessageId,
      quotedContent,
      quotedFromMe,
    } = request.body || {};
    if (
      typeof to !== "string" ||
      typeof text !== "string" ||
      !to.trim() ||
      !text.trim()
    ) {
      response.status(400).json({
        error: "'to' and 'text' are required",
        code: "bad_request",
      });
      return;
    }

    if (media && typeof media === "object") {
      const m = media as { name?: string; mimeType?: string; size?: number };
      const check = await mediaService.validateUpload(
        String(m.name ?? "attachment"),
        String(m.mimeType ?? "application/octet-stream"),
        Number(m.size ?? 0),
      );
      if (!check.ok) {
        response.status(400).json({
          error: check.reason ?? "Invalid media attachment",
          code: "invalid_media",
        });
        return;
      }
    }

    // Errors (404/409/502) are AppErrors and reach the shared error handler.
    const message = await whatsappManager.sendTextMessage(
      String(request.params.accountId),
      getUserId(request),
      to.trim(),
      text,
      {
        ...(typeof idempotencyKey === "string" && idempotencyKey.trim()
          ? { idempotencyKey: idempotencyKey.trim() }
          : {}),
        ...(typeof queueIfOffline === "boolean" ? { queueIfOffline } : {}),
        ...(typeof quotedMessageId === "string" && quotedMessageId.trim()
          ? { quotedMessageId: quotedMessageId.trim() }
          : {}),
        ...(typeof quotedContent === "string" ? { quotedContent } : {}),
        ...(typeof quotedFromMe === "boolean" ? { quotedFromMe } : {}),
      },
    );
    response.status(message.status === "queued" ? 202 : 201).json({
      data: message,
    });
  },
);

// Chat-by-ID endpoints (verifying owning WhatsApp account belongs to caller)
async function authorizeChat(request: Request, response: Response) {
  const chatId = String(request.params.chatId);
  const userId = getUserId(request);
  const chat = await whatsappRepository.findChatById(chatId);
  if (!chat) {
    response.status(404).json({ error: "Chat not found", code: "not_found" });
    return null;
  }
  const account = await whatsappManager.getAccountForUser(chat.accountId, userId);
  if (!account) {
    response.status(404).json({ error: "Chat not found", code: "not_found" });
    return null;
  }
  return { chat, account, userId };
}

whatsappMultiRouter.get(
  "/chats/:chatId/messages",
  requirePermission("inbox.view_assigned"),
  async (request: Request, response: Response) => {
    const authz = await authorizeChat(request, response);
    if (!authz) return;
    const cursor =
      typeof request.query.cursor === "string" ? request.query.cursor : undefined;
    const limit =
      typeof request.query.limit === "string"
        ? Number(request.query.limit)
        : undefined;
    const data = await whatsappManager.listMessages(
      authz.chat.accountId,
      authz.userId,
      {
        remoteJid: authz.chat.remoteJid,
        ...(cursor ? { cursor } : {}),
        ...(limit !== undefined && Number.isFinite(limit) ? { limit } : {}),
      },
    );
    response.json({ data });
  },
);

whatsappMultiRouter.post(
  "/chats/:chatId/messages",
  requirePermission("whatsapp.messages.send"),
  async (request: Request, response: Response) => {
    const authz = await authorizeChat(request, response);
    if (!authz) return;
    const {
      text,
      mediaId,
      messageType,
      mediaUrl,
      idempotencyKey,
      queueIfOffline,
      quotedMessageId,
      quotedContent,
      quotedFromMe,
    } = request.body || {};
    if (typeof mediaId === "string" && mediaId.trim()) {
      const { record, buffer } = await whatsappMediaService.getMediaBuffer({
        mediaId: mediaId.trim(),
        organizationId: DEFAULT_ORGANIZATION_ID,
      });
      const resolvedType =
        messageType === "image" ||
        messageType === "video" ||
        messageType === "audio" ||
        messageType === "voice" ||
        messageType === "document"
          ? messageType
          : record.mimeType.startsWith("image/")
            ? "image"
            : record.mimeType.startsWith("video/")
              ? "video"
              : record.mimeType.startsWith("audio/")
                ? "audio"
                : "document";
      const message = await whatsappManager.sendMediaMessage(
        authz.chat.accountId,
        authz.userId,
        authz.chat.remoteJid,
        {
          messageType: resolvedType,
          buffer,
          mimeType: record.mimeType,
          fileName: record.fileName,
          caption: typeof text === "string" ? text : undefined,
          mediaUrl:
            typeof mediaUrl === "string"
              ? mediaUrl
              : `/api/whatsapp/media/${record.id}/content`,
        },
      );
      response.status(201).json({ data: message });
      return;
    }
    if (typeof text !== "string" || !text.trim()) {
      response
        .status(400)
        .json({ error: "'text' is required", code: "bad_request" });
      return;
    }
    const message = await whatsappManager.sendTextMessage(
      authz.chat.accountId,
      authz.userId,
      authz.chat.remoteJid,
      text,
      {
        ...(typeof idempotencyKey === "string" && idempotencyKey.trim()
          ? { idempotencyKey: idempotencyKey.trim() }
          : {}),
        ...(typeof queueIfOffline === "boolean" ? { queueIfOffline } : {}),
        ...(typeof quotedMessageId === "string" && quotedMessageId.trim()
          ? { quotedMessageId: quotedMessageId.trim() }
          : {}),
        ...(typeof quotedContent === "string" ? { quotedContent } : {}),
        ...(typeof quotedFromMe === "boolean" ? { quotedFromMe } : {}),
      },
    );
    response.status(message.status === "queued" ? 202 : 201).json({
      data: message,
    });
  },
);

whatsappMultiRouter.post(
  "/chats/:chatId/messages/:messageId/react",
  requirePermission("whatsapp.messages.send"),
  async (request: Request, response: Response) => {
    const authz = await authorizeChat(request, response);
    if (!authz) return;
    const emoji = typeof request.body?.emoji === "string" ? request.body.emoji : "";
    const fromMe = Boolean(request.body?.fromMe);
    await whatsappManager.reactToMessage(
      authz.chat.accountId,
      authz.userId,
      authz.chat.remoteJid,
      String(request.params.messageId),
      emoji,
      fromMe,
    );
    response.json({ data: { ok: true, emoji } });
  },
);

whatsappMultiRouter.delete(
  "/chats/:chatId/messages/:messageId",
  requirePermission("whatsapp.messages.send"),
  async (request: Request, response: Response) => {
    const authz = await authorizeChat(request, response);
    if (!authz) return;
    const scope = request.body?.scope === "everyone" ? "everyone" : "me";
    const fromMe = Boolean(request.body?.fromMe);
    const updated = await whatsappManager.deleteMessage(
      authz.chat.accountId,
      authz.userId,
      authz.chat.remoteJid,
      String(request.params.messageId),
      scope,
      fromMe,
    );
    response.json({ data: updated });
  },
);

whatsappMultiRouter.patch(
  "/chats/:chatId/read",
  requirePermission("inbox.view_assigned"),
  async (request: Request, response: Response) => {
    const authz = await authorizeChat(request, response);
    if (!authz) return;
    const unreadCount =
      typeof request.body?.unread === "boolean" && request.body.unread ? 1 : 0;
    const updated = await whatsappRepository.updateChatMeta(authz.chat.id, {
      unreadCount,
    });
    whatsappManager.emit("whatsapp:chat:updated", {
      accountId: authz.chat.accountId,
      userId: authz.userId,
      chat: updated,
    });
    response.json({ data: updated });
  },
);

whatsappMultiRouter.patch(
  "/chats/:chatId/assign",
  requirePermission("inbox.assign"),
  async (request: Request, response: Response) => {
    const authz = await authorizeChat(request, response);
    if (!authz) return;
    const assignedUserId =
      request.body?.userId === null
        ? null
        : typeof request.body?.userId === "string"
          ? request.body.userId
          : authz.userId;
    const updated = await whatsappRepository.updateChatMeta(authz.chat.id, {
      assignedUserId,
    });
    await crmRepository.addAuditLog(
      "WA",
      "Updated conversation assignment",
      `Chat ${authz.chat.id} -> ${assignedUserId ?? "Unassigned"} by ${authz.userId}`,
      "Inbox",
    );
    whatsappManager.emit("whatsapp:conversation:assigned", {
      accountId: authz.chat.accountId,
      userId: authz.userId,
      chat: updated,
      assignedUserId,
    });
    response.json({ data: updated });
  },
);

whatsappMultiRouter.patch(
  "/chats/:chatId/status",
  requirePermission("inbox.view_assigned"),
  async (request: Request, response: Response) => {
    const authz = await authorizeChat(request, response);
    if (!authz) return;
    const status = request.body?.status;
    if (!["Open", "Pending", "Resolved", "Closed", "Archived"].includes(status)) {
      response.status(400).json({
        error: "Status must be Open, Pending, Resolved, Closed, or Archived",
        code: "bad_request",
      });
      return;
    }
    const updated = await whatsappRepository.updateChatMeta(authz.chat.id, {
      status,
    });
    response.json({ data: updated });
  },
);

whatsappMultiRouter.patch(
  "/chats/:chatId/priority",
  requirePermission("inbox.view_assigned"),
  async (request: Request, response: Response) => {
    const authz = await authorizeChat(request, response);
    if (!authz) return;
    const priority = request.body?.priority;
    if (!["Normal", "High", "Urgent"].includes(priority)) {
      response.status(400).json({
        error: "Priority must be Normal, High, or Urgent",
        code: "bad_request",
      });
      return;
    }
    const updated = await whatsappRepository.updateChatMeta(authz.chat.id, {
      priority,
    });
    response.json({ data: updated });
  },
);

whatsappMultiRouter.patch(
  "/chats/:chatId/labels",
  requirePermission("collab.tags.manage"),
  async (request: Request, response: Response) => {
    const authz = await authorizeChat(request, response);
    if (!authz) return;
    const labels = Array.isArray(request.body?.labels)
      ? request.body.labels.filter((l: unknown): l is string => typeof l === "string")
      : null;
    if (!labels) {
      response
        .status(400)
        .json({ error: "labels array is required", code: "bad_request" });
      return;
    }
    const updated = await whatsappRepository.updateChatMeta(authz.chat.id, {
      labels,
    });
    response.json({ data: updated });
  },
);

whatsappMultiRouter.get(
  "/chats/:chatId/notes",
  requirePermission("collab.notes.view"),
  async (request: Request, response: Response) => {
    const authz = await authorizeChat(request, response);
    if (!authz) return;
    const notes = await whatsappRepository.listChatNotes(authz.chat.id);
    response.json({ data: notes });
  },
);

whatsappMultiRouter.post(
  "/chats/:chatId/notes",
  requirePermission("collab.notes.manage"),
  async (request: Request, response: Response) => {
    const authz = await authorizeChat(request, response);
    if (!authz) return;
    const content = request.body?.content;
    if (typeof content !== "string" || !content.trim()) {
      response
        .status(400)
        .json({ error: "Note content is required", code: "bad_request" });
      return;
    }
    // Private notes are stored separately and NEVER sent to Baileys/WhatsApp.
    const note = await whatsappRepository.addChatNote(
      authz.chat.id,
      authz.userId,
      request.auth?.user.name ?? "Agent",
      content.trim(),
    );
    response.status(201).json({ data: note });
  },
);

// WhatsApp Contact APIs
whatsappMultiRouter.get(
  "/contacts",
  requirePermission("crm.contact.view"),
  async (_request: Request, response: Response) => {
    const contacts = await crmRepository.listContacts();
    response.json({ data: contacts });
  },
);

whatsappMultiRouter.get(
  "/contacts/:contactId",
  requirePermission("crm.contact.view"),
  async (request: Request, response: Response) => {
    const contacts = await crmRepository.listContacts();
    const contact = contacts.find((c) => c.id === String(request.params.contactId));
    if (!contact) {
      response.status(404).json({ error: "Contact not found", code: "not_found" });
      return;
    }
    response.json({ data: contact });
  },
);

whatsappMultiRouter.patch(
  "/contacts/:contactId",
  requirePermission("crm.contact.manage"),
  async (request: Request, response: Response) => {
    const contacts = await crmRepository.listContacts();
    const contact = contacts.find((c) => c.id === String(request.params.contactId));
    if (!contact) {
      response.status(404).json({ error: "Contact not found", code: "not_found" });
      return;
    }
    const { name, email, company, role, tags } = request.body || {};
    if (typeof name === "string" && name.trim()) contact.name = name.trim();
    if (typeof email === "string") contact.email = email.trim();
    if (typeof company === "string") contact.company = company.trim();
    if (typeof role === "string") contact.role = role.trim();
    if (Array.isArray(tags)) {
      contact.tags = tags.filter((t: unknown): t is string => typeof t === "string");
    }
    response.json({ data: contact });
  },
);

whatsappMultiRouter.get(
  "/contacts/:contactId/history",
  requirePermission("crm.contact.view"),
  async (request: Request, response: Response) => {
    const contactId = String(request.params.contactId);
    const userId = getUserId(request);
    const accounts = await whatsappManager.listAccountsForUser(userId);
    const perAccountMessages = await Promise.all(
      accounts.map((acc) => whatsappManager.listMessages(acc.id, userId)),
    );
    const history = perAccountMessages
      .flat()
      .filter((m) => m.contactId === contactId);
    response.json({ data: history });
  },
);

// WhatsApp Private Media APIs
whatsappMultiRouter.post(
  "/media",
  requirePermission("media.upload"),
  async (request: Request, response: Response) => {
    const { accountId, chatId, fileName, mimeType, size, contentBase64 } =
      request.body || {};
    const userId = getUserId(request);
    if (typeof accountId !== "string" || !accountId.trim()) {
      response
        .status(400)
        .json({ error: "accountId is required", code: "bad_request" });
      return;
    }
    const account = await whatsappManager.getAccountForUser(accountId, userId);
    if (!account) {
      notFound(response);
      return;
    }

    const buffer =
      typeof contentBase64 === "string" && contentBase64.length > 0
        ? Buffer.from(contentBase64, "base64")
        : undefined;

    const record = await whatsappMediaService.uploadMedia({
      organizationId: DEFAULT_ORGANIZATION_ID,
      accountId,
      chatId: typeof chatId === "string" && chatId.trim() ? chatId.trim() : "general",
      userId,
      fileName: String(fileName ?? "upload.bin"),
      mimeType: String(mimeType ?? "application/octet-stream"),
      ...(buffer ? { buffer } : { size: Number(size ?? 0) }),
    });
    response.status(201).json({ data: record });
  },
);

whatsappMultiRouter.get(
  "/media/:mediaId/content",
  requirePermission("media.view"),
  async (request: Request, response: Response) => {
    const { record, buffer } = await whatsappMediaService.getMediaBuffer({
      mediaId: String(request.params.mediaId),
      organizationId: DEFAULT_ORGANIZATION_ID,
    });
    const account = await whatsappManager.getAccountForUser(
      record.accountId,
      getUserId(request),
    );
    if (!account) {
      notFound(response);
      return;
    }
    response.setHeader("Content-Type", record.mimeType);
    response.setHeader("Accept-Ranges", "bytes");
    response.setHeader("Cache-Control", "private, max-age=300");
    response.setHeader(
      "Content-Disposition",
      `inline; filename="${record.fileName.replace(/"/g, "")}"`,
    );

    const rangeHeader = request.headers.range;
    if (typeof rangeHeader === "string" && rangeHeader.startsWith("bytes=")) {
      const [rawStart, rawEnd] = rangeHeader.slice(6).split("-");
      const total = buffer.length;
      const start = rawStart ? Number.parseInt(rawStart, 10) : 0;
      const end = rawEnd ? Number.parseInt(rawEnd, 10) : total - 1;
      if (
        !Number.isFinite(start) ||
        !Number.isFinite(end) ||
        start < 0 ||
        start >= total ||
        start > end
      ) {
        response.status(416);
        response.setHeader("Content-Range", `bytes */${total}`);
        response.end();
        return;
      }
      const clampedEnd = Math.min(end, total - 1);
      const chunk = buffer.subarray(start, clampedEnd + 1);
      response.status(206);
      response.setHeader(
        "Content-Range",
        `bytes ${start}-${clampedEnd}/${total}`,
      );
      response.setHeader("Content-Length", String(chunk.length));
      response.send(chunk);
      return;
    }

    response.setHeader("Content-Length", String(buffer.length));
    response.send(buffer);
  },
);

whatsappMultiRouter.get(
  "/media/:mediaId",
  requirePermission("media.view"),
  async (request: Request, response: Response) => {
    const access = await whatsappMediaService.getSignedAccess({
      mediaId: String(request.params.mediaId),
      organizationId: DEFAULT_ORGANIZATION_ID,
    });
    const account = await whatsappManager.getAccountForUser(
      access.record.accountId,
      getUserId(request),
    );
    if (!account) {
      response.status(404).json({ error: "Media not found", code: "not_found" });
      return;
    }
    response.json({
      data: {
        ...access.record,
        signedUrl: access.signedUrl,
        expiresIn: access.expiresIn,
      },
    });
  },
);

// Saved Replies APIs
whatsappMultiRouter.get(
  "/saved-replies",
  requirePermission("inbox.view_assigned"),
  async (_request: Request, response: Response) => {
    response.json({ data: await whatsappRepository.listSavedReplies() });
  },
);

whatsappMultiRouter.post(
  "/saved-replies",
  requirePermission("collab.tags.manage"),
  async (request: Request, response: Response) => {
    const { title, shortcut, content } = request.body || {};
    if (
      typeof title !== "string" ||
      typeof content !== "string" ||
      !title.trim() ||
      !content.trim()
    ) {
      response.status(400).json({
        error: "title and content are required",
        code: "bad_request",
      });
      return;
    }
    const reply = await whatsappRepository.createSavedReply({
      title: title.trim(),
      shortcut: typeof shortcut === "string" ? shortcut.trim() : "",
      content: content.trim(),
    });
    response.status(201).json({ data: reply });
  },
);

whatsappMultiRouter.delete(
  "/saved-replies/:id",
  requirePermission("collab.tags.manage"),
  async (request: Request, response: Response) => {
    const ok = await whatsappRepository.deleteSavedReply(
      String(request.params.id),
    );
    if (!ok) {
      response
        .status(404)
        .json({ error: "Saved reply not found", code: "not_found" });
      return;
    }
    response.json({ data: { deleted: true } });
  },
);
