import { Router, type Request, type Response } from "express";

import { apiRateLimiter } from "../../middleware/rate-limit";
import { requireAuth } from "../auth/auth.middleware";
import { whatsappManager } from "./whatsapp.manager";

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
    response.json({ data: await whatsappManager.listChats(accountId, userId) });
  },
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
    response.json({
      data: await whatsappManager.listMessages(accountId, userId),
    });
  },
);

whatsappMultiRouter.post(
  "/accounts/:accountId/messages",
  async (request: Request, response: Response) => {
    const { to, text } = request.body || {};
    if (typeof to !== "string" || typeof text !== "string" || !to.trim() || !text.trim()) {
      response.status(400).json({
        error: "'to' and 'text' are required",
        code: "bad_request",
      });
      return;
    }

    // Errors (404/409/502) are AppErrors and reach the shared error handler.
    const message = await whatsappManager.sendTextMessage(
      String(request.params.accountId),
      getUserId(request),
      to.trim(),
      text,
    );
    response.status(201).json({ data: message });
  },
);
