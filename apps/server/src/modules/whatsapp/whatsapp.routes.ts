import { Router, Request, Response } from "express";
import { whatsAppService } from "./whatsapp.service";
import { apiRateLimiter } from "../../middleware/rate-limit";

const router = Router();
router.use(apiRateLimiter);

// Get connection status
router.get("/status", (_request: Request, response: Response) => {
  const status = whatsAppService.getStatus();
  const ready = whatsAppService.isReady();
  const phoneNumber = ready ? whatsAppService.getConnectedPhoneNumber() : null;

  response.json({
    status,
    ready,
    qrCode: whatsAppService.getQRCode(),
    phoneNumber,
  });
});

// Generate/refresh QR code
router.post("/qr/refresh", (_request: Request, response: Response) => {
  const status = whatsAppService.getStatus();
  if (status === "connected") {
    response.json({ message: "WhatsApp already connected, no QR needed" });
    return;
  }
  whatsAppService.startFreshAuth();
  response.json({ message: "QR code generation started, poll /status" });
});

// Initiate WhatsApp connection (fresh auth, generate QR)
router.post("/connect", (_request: Request, response: Response) => {
  whatsAppService.startFreshAuth();
  response.json({ message: "WhatsApp connection initiated, QR code will be generated" });
});

// Disconnect WhatsApp account
router.post("/disconnect", async (_request: Request, response: Response) => {
  await whatsAppService.reset();
  response.json({ message: "WhatsApp disconnected successfully" });
});

// Send a message
router.post("/message", async (request: Request, response: Response) => {
  const { phone, text } = request.body;

  if (!phone || !text) {
    return response.status(400).json({ error: "phone and text are required" });
  }

  const success = await whatsAppService.sendMessage(phone, text);

  if (success.success) {
    response.json({ success: true, messageId: success.messageId, message: "Message sent successfully" });
  } else {
    response.status(500).json({ error: "Failed to send message - WhatsApp not connected" });
  }
});

// Send media
router.post("/media", async (request: Request, response: Response) => {
  const { phone, mediaBase64, mimeType, caption } = request.body;

  if (!phone || !mediaBase64 || !mimeType) {
    return response.status(400).json({ error: "phone, mediaBase64 and mimeType are required" });
  }

  const mediaBuffer = Buffer.from(mediaBase64, "base64");
  const success = await whatsAppService.sendMedia(phone, mediaBuffer, mimeType, caption);

  if (success.success) {
    response.json({ success: true, messageId: success.messageId, message: "Media sent successfully" });
  } else {
    response.status(500).json({ error: "Failed to send media - WhatsApp not connected" });
  }
});

// Send template message
router.post("/template", async (request: Request, response: Response) => {
  const { phone, template } = request.body;

  if (!phone || !template) {
    return response.status(400).json({ error: "phone and template are required" });
  }

  const success = await whatsAppService.sendTemplateMessage(phone, template);

  if (success.success) {
    response.json({ success: true, messageId: success.messageId, message: "Template message sent successfully" });
  } else {
    response.status(500).json({ error: "Failed to send template message - WhatsApp not connected" });
  }
});

// Register message listeners (for testing/event forwarding)
router.post("/events/register", (request: Request, response: Response) => {
  const { type, callback } = request.body;

  if (type === "message") {
    whatsAppService.onMessage(callback);
    response.json({ registered: true });
  } else if (type === "media") {
    whatsAppService.onMedia(callback);
    response.json({ registered: true });
  } else {
    response.status(400).json({ error: "Unknown event type" });
  }
});

// Start disconnect watchdog
router.post("/watchdog/start", (request: Request, response: Response) => {
  whatsAppService.startDisconnectWatchdog();
  response.json({ message: "Disconnect watchdog started" });
});

// Stop disconnect watchdog
router.post("/watchdog/stop", (request: Request, response: Response) => {
  whatsAppService.resetDisconnectWatchdog();
  response.json({ message: "Disconnect watchdog stopped" });
});

// Force reconnect
router.post("/reconnect", (request: Request, response: Response) => {
  whatsAppService.forceReconnect();
  response.json({ message: "Reconnection triggered" });
});

// Get session info (admin only)
router.get("/session", (request: Request, response: Response) => {
  response.json({
    status: whatsAppService.getStatus(),
    ready: whatsAppService.isReady(),
  });
});

// Get message history (for a specific phone)
router.get("/messages", (request: Request, response: Response) => {
  // In a full implementation, this would filter by query phone number
  // and retrieve from Supabase or the WhatsApp client's message store
  response.json({
    messages: [],
    note: "Message history retrieval requires Supabase integration",
  });
});

// Webhook verification endpoint
router.post("/webhook", (request: Request, response: Response) => {
  const { entry, changes } = request.body;

  if (entry && changes) {
    // Verify webhook signature in production
    // Process webhook data for incoming messages/status updates
    const change = changes[0];
    const value = change.value;

    if (value.messages) {
      // Incoming message
      const message = value.messages[0];
      console.log("Incoming WhatsApp message:", message);
    }

    if (value.status) {
      // Delivery status update
      console.log("Delivery status update:", value.status);
    }

    response.json({ acknowledged: true });
  } else {
    response.status(400).json({ error: "Invalid webhook payload" });
  }
});

// Link WhatsApp account (starts QR code flow)
router.post("/link", (_request: Request, response: Response) => {
  whatsAppService.startFreshAuth();
  response.json({ message: "WhatsApp connection initiated, QR code generated" });
});

// Regenerate QR code
router.post("/link/regenerate", (_request: Request, response: Response) => {
  whatsAppService.startFreshAuth();
  response.json({ message: "QR code regenerated" });
});

// Retry failed message delivery
router.post("/retry", (request: Request, response: Response) => {
  const { messageId } = request.body;
  if (!messageId) {
    return response.status(400).json({ error: "Message ID required" });
  }
  const success = whatsAppService.retryMessage(messageId);
  if (success) {
    response.json({ message: "Message retry queued" });
  } else {
    response.status(500).json({ error: "Failed to queue message retry" });
  }
});

// Unlink WhatsApp account
router.post("/unlink", async (_request: Request, response: Response) => {
  await whatsAppService.reset();
  response.json({ message: "WhatsApp account unlinked successfully" });
});

// Get WhatsApp events (Server-SSE or polling endpoint)
router.get("/events", (request: Request, response: Response) => {
  response.json({ message: "Use WebSocket rooms for real-time events, or poll /status for status updates" });
});

export const whatsappRouter = router;