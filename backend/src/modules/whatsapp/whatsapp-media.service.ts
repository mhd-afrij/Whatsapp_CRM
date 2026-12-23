import { randomUUID } from "node:crypto";

import {
  getSupabaseAdminClient,
  isSupabaseAdminConfigured,
} from "../../config/supabase";
import { AppError } from "../auth/errors";
import { webmToOggOpus } from "./webm-to-ogg";
import { whatsappRepository } from "./whatsapp.repository";
import type { WhatsAppMediaRecord } from "./whatsapp.types";

export const WHATSAPP_MEDIA_BUCKET = "whatsapp-media";
export const MAX_WHATSAPP_MEDIA_BYTES = 25 * 1024 * 1024; // 25 MiB
export const DEFAULT_SIGNED_URL_TTL_SECONDS = 120;

const MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/pjpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "video/mp4": "mp4",
  "video/webm": "webm",
  "audio/ogg": "ogg",
  "audio/opus": "ogg",
  "audio/mpeg": "mp3",
  "audio/mp4": "m4a",
  "audio/webm": "weba",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
  "application/pdf": "pdf",
  "application/msword": "doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
    "docx",
  "text/plain": "txt",
};

export function normalizeWhatsAppMime(mimeType: string): string {
  return mimeType.split(";")[0]?.trim().toLowerCase() ?? "";
}

const SAFE_SEGMENT = /^[a-zA-Z0-9_-]{1,128}$/;

function assertSafeSegment(value: string, label: string): string {
  if (!SAFE_SEGMENT.test(value)) {
    throw new AppError(400, "invalid_path_segment", `Invalid ${label}`);
  }
  return value;
}

export function isAllowedWhatsAppMime(mimeType: string): boolean {
  return Object.prototype.hasOwnProperty.call(
    MIME_TO_EXT,
    normalizeWhatsAppMime(mimeType),
  );
}

export function buildWhatsAppMediaPath(params: {
  organizationId: string;
  accountId: string;
  chatId: string;
  mediaId: string;
  mimeType: string;
}): string {
  const org = assertSafeSegment(params.organizationId, "organizationId");
  const acc = assertSafeSegment(params.accountId, "accountId");
  const chat = assertSafeSegment(params.chatId, "chatId");
  const media = assertSafeSegment(params.mediaId, "mediaId");
  const ext = MIME_TO_EXT[normalizeWhatsAppMime(params.mimeType)];
  if (!ext) {
    throw new AppError(400, "invalid_media", "Unsupported media MIME type");
  }
  return `${org}/${acc}/${chat}/${media}.${ext}`;
}

export class WhatsAppMediaService {
  private memBuffers = new Map<string, Buffer>();

  validateBinary(mimeType: string, sizeBytes: number): void {
    if (!isAllowedWhatsAppMime(mimeType)) {
      throw new AppError(400, "invalid_media", "Unsupported media MIME type");
    }
    if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) {
      throw new AppError(400, "invalid_media", "Media file cannot be empty");
    }
    if (sizeBytes > MAX_WHATSAPP_MEDIA_BYTES) {
      throw new AppError(
        400,
        "file_too_large",
        `Media exceeds maximum size of ${MAX_WHATSAPP_MEDIA_BYTES} bytes`,
      );
    }
  }

  async uploadMedia(input: {
    organizationId: string;
    accountId: string;
    chatId: string;
    userId: string;
    fileName: string;
    mimeType: string;
    buffer?: Buffer;
    size?: number;
  }): Promise<WhatsAppMediaRecord> {
    let normalizedMime = normalizeWhatsAppMime(input.mimeType);
    let effectiveBuffer = input.buffer;
    let effectiveFileName = input.fileName;
    if (
      effectiveBuffer &&
      (normalizedMime === "audio/webm" || normalizedMime === "video/webm")
    ) {
      const ogg = webmToOggOpus(effectiveBuffer);
      if (ogg) {
        effectiveBuffer = ogg;
        normalizedMime = "audio/ogg";
        effectiveFileName = input.fileName.replace(/\.(webm|weba)$/i, ".ogg");
      }
    }

    const size = effectiveBuffer ? effectiveBuffer.length : (input.size ?? 0);
    this.validateBinary(normalizedMime, size);

    const mediaId = randomUUID();
    const storagePath = buildWhatsAppMediaPath({
      organizationId: input.organizationId,
      accountId: input.accountId,
      chatId: input.chatId,
      mediaId,
      mimeType: normalizedMime,
    });

    let uploadedToBucket = false;
    if (isSupabaseAdminConfigured() && effectiveBuffer) {
      const sb = getSupabaseAdminClient();
      const { error } = await sb.storage
        .from(WHATSAPP_MEDIA_BUCKET)
        .upload(storagePath, effectiveBuffer, {
          contentType: normalizedMime,
          upsert: false,
        });
      if (error) {
        throw new AppError(502, "storage_upload_failed", "Failed to store media");
      }
      uploadedToBucket = true;
    }

    try {
      const saved = await whatsappRepository.saveMediaRecord({
        id: mediaId,
        organizationId: input.organizationId,
        accountId: input.accountId,
        userId: input.userId,
        fileName: effectiveFileName,
        mimeType: normalizedMime,
        size,
        storagePath,
        status: "ready",
      });
      if (effectiveBuffer) {
        this.memBuffers.set(saved.id, effectiveBuffer);
      }
      return saved;
    } catch (error) {
      // Clean up orphaned object if metadata persistence fails
      if (uploadedToBucket && isSupabaseAdminConfigured()) {
        const sb = getSupabaseAdminClient();
        await sb.storage
          .from(WHATSAPP_MEDIA_BUCKET)
          .remove([storagePath])
          .catch(() => undefined);
      }
      throw error;
    }
  }

  async getSignedAccess(params: {
    mediaId: string;
    organizationId: string;
    expiresInSeconds?: number;
  }): Promise<{
    record: WhatsAppMediaRecord;
    signedUrl: string;
    expiresIn: number;
  }> {
    const record = await whatsappRepository.getMediaRecord(params.mediaId);
    if (!record) {
      throw new AppError(404, "not_found", "Media not found");
    }
    if (
      record.organizationId &&
      record.organizationId !== params.organizationId
    ) {
      throw new AppError(404, "not_found", "Media not found");
    }

    const ttl = Math.min(
      300,
      Math.max(60, params.expiresInSeconds ?? DEFAULT_SIGNED_URL_TTL_SECONDS),
    );

    if (isSupabaseAdminConfigured()) {
      const sb = getSupabaseAdminClient();
      const { data, error } = await sb.storage
        .from(WHATSAPP_MEDIA_BUCKET)
        .createSignedUrl(record.storagePath, ttl);
      if (error || !data?.signedUrl) {
        throw new AppError(
          500,
          "signed_url_failed",
          "Failed to generate signed media URL",
        );
      }
      return { record, signedUrl: data.signedUrl, expiresIn: ttl };
    }

    return {
      record,
      signedUrl: `/api/whatsapp/media/${record.id}/stream`,
      expiresIn: ttl,
    };
  }

  async getMediaBuffer(params: {
    mediaId: string;
    organizationId: string;
  }): Promise<{ record: WhatsAppMediaRecord; buffer: Buffer }> {
    const record = await whatsappRepository.getMediaRecord(params.mediaId);
    if (
      !record ||
      (record.organizationId && record.organizationId !== params.organizationId)
    ) {
      throw new AppError(404, "not_found", "Media not found");
    }
    const cached = this.memBuffers.get(record.id);
    if (cached) {
      if (
        record.mimeType === "audio/webm" &&
        cached.length >= 4 &&
        cached.subarray(0, 4).toString("ascii") === "OggS"
      ) {
        return {
          record: {
            ...record,
            mimeType: "audio/ogg",
            fileName: record.fileName.replace(/\.(webm|weba)$/i, ".ogg"),
            size: cached.length,
          },
          buffer: cached,
        };
      }
      return { record, buffer: cached };
    }
    if (isSupabaseAdminConfigured()) {
      const sb = getSupabaseAdminClient();
      const { data, error } = await sb.storage
        .from(WHATSAPP_MEDIA_BUCKET)
        .download(record.storagePath);
      if (error || !data) {
        throw new AppError(500, "download_failed", "Failed to download media");
      }
      let buffer: Buffer = Buffer.from(await data.arrayBuffer());
      let resolvedRecord = record;
      if (record.mimeType === "audio/webm") {
        const ogg = webmToOggOpus(buffer);
        if (ogg) {
          buffer = ogg;
          resolvedRecord = {
            ...record,
            mimeType: "audio/ogg",
            fileName: record.fileName.replace(/\.(webm|weba)$/i, ".ogg"),
            size: ogg.length,
          };
          await whatsappRepository.saveMediaRecord(resolvedRecord);
        }
      }
      this.memBuffers.set(record.id, buffer);
      return { record: resolvedRecord, buffer };
    }
    throw new AppError(404, "not_found", "Media binary not available");
  }
}

export const whatsappMediaService = new WhatsAppMediaService();
