import { Router, Request, Response } from "express";
import { whatsAppService } from "./whatsapp.service";

const router = Router();

// Get connection status
router.get("/status", (request: Request, response: Response) => {
  response.json({
    status: whatsAppService.getStatus(),
    ready: whatsAppService.isReady(),
    qrCode: whatsAppService.getQRCode(),
  });
});

// Generate/refresh QR code
router.post("/qr/refresh", (request: Request, response: Response) => {
  // If client is not initialized, starting fresh auth will trigger QR generation
  if (whatsAppService.getStatus() === "connecting" || whatsAppService.getStatus() === "disconnected") {
    response.json({ message: "QR code generation in progress, please poll /status" });
  } else {
    response.json({ message: "WhatsApp already connected, no QR needed" });
  }
});

// Send a message
router.post("/message", async (request: Request, response: Response) => {
  const { phone, text } = request.body;

  if (!phone || !text) {
    return response.status(400).json({ error: "phone and text are required" });
  }

  const success = await whatsAppService.sendMessage(phone, text);

  if (success) {
    response.json({ success, message: "Message sent successfully" });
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

  if (success) {
    response.json({ success, message: "Media sent successfully" });
  } else {
    response.status(500).json({ error: "Failed to send media - WhatsApp not connected" });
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

export const whatsappRouter = router;