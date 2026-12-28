/* eslint-disable @typescript-eslint/no-explicit-any */
type BaileysHelpers = {
  normalizeMessageContent?: (msg: any) => any;
  getContentType?: (msg: any) => string | undefined;
};

const baileysHelpers: BaileysHelpers = {};
void import("@whiskeysockets/baileys")
  .then((mod) => {
    baileysHelpers.normalizeMessageContent = mod.normalizeMessageContent;
    baileysHelpers.getContentType = mod.getContentType;
  })
  .catch(() => {
    // Fallback unwrapper handles all wrappers when dynamic import is unavailable.
  });

export interface ParsedWhatsAppMessage {
  skip: boolean;
  type:
    | "text"
    | "image"
    | "video"
    | "audio"
    | "voice"
    | "document"
    | "sticker"
    | "location"
    | "contact"
    | "reaction"
    | "poll"
    | "unsupported";
  content: string | null;
  fileName?: string | null;
  mimeType?: string | null;
  durationSeconds?: number | null;
  quotedMessageId?: string | null;
  quotedContent?: string | null;
  reactionEmoji?: string | null;
  reactionTargetId?: string | null;
  isEdited?: boolean;
  editedTargetId?: string | null;
  isDeleted?: boolean;
  deletedTargetId?: string | null;
}

const SKIPPED_KEYS = new Set([
  "senderKeyDistributionMessage",
  "keepInChatMessage",
  "encReactionMessage",
  "fastRatchetKeySenderKeyDistributionMessage",
  "secretEncryptedMessage",
  "messageHistoryBundle",
  "requestPhoneNumberMessage",
]);

function unwrapFallback(msg: any, depth = 0): any {
  if (!msg || typeof msg !== "object" || depth > 8) return msg;
  const wrappers = [
    "ephemeralMessage",
    "viewOnceMessage",
    "viewOnceMessageV2",
    "viewOnceMessageV2Extension",
    "documentWithCaptionMessage",
    "groupStatusMentionMessage",
    "lottieStickerMessage",
    "associatedChildMessage",
  ];
  for (const key of wrappers) {
    if (msg[key]?.message) {
      return unwrapFallback(msg[key].message, depth + 1);
    }
  }
  if (msg.editedMessage?.message) {
    return unwrapFallback(msg.editedMessage.message, depth + 1);
  }
  return msg;
}

export function unwrapBaileysMessage(rawMessage: any): any {
  if (!rawMessage || typeof rawMessage !== "object") return null;
  let normalized = rawMessage;
  if (baileysHelpers.normalizeMessageContent) {
    try {
      normalized = baileysHelpers.normalizeMessageContent(rawMessage) ?? rawMessage;
    } catch {
      normalized = rawMessage;
    }
  }
  return unwrapFallback(normalized);
}

function extractQuotedPreview(unwrapped: any, contentKey: string | undefined): {
  quotedMessageId: string | null;
  quotedContent: string | null;
} {
  const node = contentKey ? unwrapped?.[contentKey] : null;
  const ctx = node?.contextInfo ?? unwrapped?.contextInfo;
  if (!ctx?.stanzaId && !ctx?.quotedMessage) {
    return { quotedMessageId: null, quotedContent: null };
  }
  const quotedMessageId = typeof ctx.stanzaId === "string" ? ctx.stanzaId : null;
  let quotedContent: string | null = null;
  if (ctx.quotedMessage) {
    const parsedQuote = parseBaileysMessage(ctx.quotedMessage);
    quotedContent = parsedQuote.content;
  }
  return { quotedMessageId, quotedContent };
}

export function parseBaileysMessage(rawMessage: any): ParsedWhatsAppMessage {
  if (!rawMessage || typeof rawMessage !== "object") {
    return { skip: true, type: "unsupported", content: null };
  }

  // Handle protocolMessage explicitly before unwrapping edits/revokes
  if (rawMessage.protocolMessage) {
    const proto = rawMessage.protocolMessage;
    // Type 0 = REVOKE (delete for everyone)
    if (proto.type === 0 && proto.key?.id) {
      return {
        skip: false,
        type: "text",
        content: "This message was deleted",
        isDeleted: true,
        deletedTargetId: String(proto.key.id),
      };
    }
    // Type 14 = MESSAGE_EDIT
    if (proto.type === 14 && proto.editedMessage) {
      const inner = parseBaileysMessage(proto.editedMessage);
      return {
        ...inner,
        isEdited: true,
        editedTargetId: proto.key?.id ? String(proto.key.id) : null,
      };
    }
    return { skip: true, type: "unsupported", content: null };
  }

  const wasEdited = Boolean(rawMessage.editedMessage);
  const unwrapped = unwrapBaileysMessage(rawMessage);
  if (!unwrapped || typeof unwrapped !== "object") {
    return { skip: true, type: "unsupported", content: null };
  }

  // Re-check protocolMessage after unwrapping ephemeral/viewOnce wrappers
  if (unwrapped.protocolMessage) {
    return parseBaileysMessage({ protocolMessage: unwrapped.protocolMessage });
  }

  let contentKey: string | undefined;
  if (baileysHelpers.getContentType) {
    try {
      contentKey = baileysHelpers.getContentType(unwrapped);
    } catch {
      contentKey = undefined;
    }
  }
  if (!contentKey) {
    contentKey = Object.keys(unwrapped).find(
      (k) => k !== "messageContextInfo" && unwrapped[k] !== undefined,
    );
  }

  if (!contentKey || SKIPPED_KEYS.has(contentKey)) {
    return { skip: true, type: "unsupported", content: null };
  }

  const quoted = extractQuotedPreview(unwrapped, contentKey);

  if (contentKey === "conversation" && typeof unwrapped.conversation === "string") {
    return {
      skip: false,
      type: "text",
      content: unwrapped.conversation,
      isEdited: wasEdited,
      ...quoted,
    };
  }

  if (contentKey === "extendedTextMessage") {
    const text = unwrapped.extendedTextMessage?.text;
    return {
      skip: false,
      type: "text",
      content: typeof text === "string" ? text : "",
      isEdited: wasEdited,
      ...quoted,
    };
  }

  if (contentKey === "imageMessage") {
    const img = unwrapped.imageMessage;
    return {
      skip: false,
      type: "image",
      content: typeof img?.caption === "string" && img.caption ? img.caption : "Photo",
      mimeType: typeof img?.mimetype === "string" ? img.mimetype : "image/jpeg",
      ...quoted,
    };
  }

  if (contentKey === "videoMessage") {
    const vid = unwrapped.videoMessage;
    return {
      skip: false,
      type: "video",
      content: typeof vid?.caption === "string" && vid.caption ? vid.caption : "Video",
      mimeType: typeof vid?.mimetype === "string" ? vid.mimetype : "video/mp4",
      durationSeconds: typeof vid?.seconds === "number" ? vid.seconds : null,
      ...quoted,
    };
  }

  if (contentKey === "audioMessage") {
    const aud = unwrapped.audioMessage;
    const isPtt = Boolean(aud?.ptt);
    const seconds = typeof aud?.seconds === "number" ? aud.seconds : null;
    const durationLabel =
      seconds !== null
        ? ` · ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`
        : "";
    return {
      skip: false,
      type: isPtt ? "voice" : "audio",
      content: `${isPtt ? "Voice note" : "Audio"}${durationLabel}`,
      mimeType: typeof aud?.mimetype === "string" ? aud.mimetype : "audio/ogg",
      durationSeconds: seconds,
      ...quoted,
    };
  }

  if (contentKey === "documentMessage") {
    const doc = unwrapped.documentMessage;
    const fileName =
      typeof doc?.fileName === "string" && doc.fileName
        ? doc.fileName
        : "Document";
    const caption =
      typeof doc?.caption === "string" && doc.caption ? doc.caption : null;
    return {
      skip: false,
      type: "document",
      content: caption ? `${fileName} — ${caption}` : fileName,
      fileName,
      mimeType:
        typeof doc?.mimetype === "string"
          ? doc.mimetype
          : "application/octet-stream",
      ...quoted,
    };
  }

  if (contentKey === "stickerMessage") {
    return {
      skip: false,
      type: "sticker",
      content: "Sticker",
      mimeType:
        typeof unwrapped.stickerMessage?.mimetype === "string"
          ? unwrapped.stickerMessage.mimetype
          : "image/webp",
      ...quoted,
    };
  }

  if (contentKey === "locationMessage" || contentKey === "liveLocationMessage") {
    const loc = unwrapped[contentKey];
    const label = [loc?.name, loc?.address].filter(Boolean).join(" — ");
    const coords =
      typeof loc?.degreesLatitude === "number" &&
      typeof loc?.degreesLongitude === "number"
        ? `${loc.degreesLatitude.toFixed(5)}, ${loc.degreesLongitude.toFixed(5)}`
        : null;
    return {
      skip: false,
      type: "location",
      content: label || (coords ? `Location (${coords})` : "Shared location"),
      ...quoted,
    };
  }

  if (contentKey === "contactMessage") {
    const name = unwrapped.contactMessage?.displayName || "Contact";
    return {
      skip: false,
      type: "contact",
      content: `Contact card: ${name}`,
      ...quoted,
    };
  }

  if (contentKey === "contactsArrayMessage") {
    const count = Array.isArray(unwrapped.contactsArrayMessage?.contacts)
      ? unwrapped.contactsArrayMessage.contacts.length
      : 0;
    return {
      skip: false,
      type: "contact",
      content: count > 0 ? `${count} contact cards` : "Contact cards",
      ...quoted,
    };
  }

  if (contentKey === "reactionMessage") {
    const react = unwrapped.reactionMessage;
    return {
      skip: false,
      type: "reaction",
      content: react?.text ? `Reacted ${react.text}` : "Removed reaction",
      reactionEmoji: typeof react?.text === "string" ? react.text : null,
      reactionTargetId: react?.key?.id ? String(react.key.id) : null,
    };
  }

  if (
    contentKey === "pollCreationMessage" ||
    contentKey === "pollCreationMessageV2" ||
    contentKey === "pollCreationMessageV3"
  ) {
    const pollName = unwrapped[contentKey]?.name;
    return {
      skip: false,
      type: "poll",
      content: typeof pollName === "string" && pollName ? `Poll: ${pollName}` : "Poll",
      ...quoted,
    };
  }

  if (contentKey === "buttonsResponseMessage") {
    return {
      skip: false,
      type: "text",
      content:
        unwrapped.buttonsResponseMessage?.selectedDisplayText ||
        unwrapped.buttonsResponseMessage?.selectedButtonId ||
        "Button reply",
      ...quoted,
    };
  }

  if (contentKey === "listResponseMessage") {
    return {
      skip: false,
      type: "text",
      content:
        unwrapped.listResponseMessage?.title ||
        unwrapped.listResponseMessage?.singleSelectReply?.selectedRowId ||
        "List selection",
      ...quoted,
    };
  }

  return {
    skip: false,
    type: "unsupported",
    content: "This message type is not supported yet",
    ...quoted,
  };
}

export function formatPhoneDisplay(phoneOrJid: string | null | undefined): string | null {
  if (!phoneOrJid) return null;
  if (phoneOrJid.endsWith("@lid") || phoneOrJid.endsWith("@g.us")) return null;
  const digits = phoneOrJid.split("@")[0]?.split(":")[0]?.replace(/\D/g, "") ?? "";
  if (!digits || digits.length < 7 || digits.length > 15) return null;
  return `+${digits}`;
}

export function resolveDisplayName(params: {
  jid: string;
  crmName?: string | null;
  pushName?: string | null;
  groupSubject?: string | null;
  resolvedPhone?: string | null;
}): string {
  if (params.jid.endsWith("@g.us")) {
    return (
      params.groupSubject?.trim() ||
      params.crmName?.trim() ||
      "WhatsApp Group"
    );
  }
  const formatted =
    formatPhoneDisplay(params.resolvedPhone) ?? formatPhoneDisplay(params.jid);
  return (
    params.crmName?.trim() ||
    params.pushName?.trim() ||
    formatted ||
    "Unknown contact"
  );
}
