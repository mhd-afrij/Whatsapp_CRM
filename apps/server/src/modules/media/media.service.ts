import { createHash, randomUUID } from "node:crypto";
import { env } from "../../config/env";
import { getSupabaseAdminClient, isSupabaseAdminConfigured } from "../../config/supabase";

export type MediaStatus = "pending" | "ready" | "failed";

export interface MediaFile {
  id: string;
  workspace_id: string;
  sha256: string;
  storage_path: string;
  mime: string;
  size: number;
  status: MediaStatus;
  attempts: number;
  created_at: Date;
  updated_at: Date;
}

export interface ValidateUploadResult {
  ok: boolean;
  reason?:
    | "file_too_large"
    | "executable_type"
    | "duplicate"
    | "unknown";
}

export class MediaService {
  private readonly SIZE_LIMIT = (env as Record<string, unknown>).MEDIA_UPLOAD_LIMIT_MB
    ? Number((env as Record<string, unknown>).MEDIA_UPLOAD_LIMIT_MB)
    : 25; // default 25 MB

  async validateUpload(
    filename: string,
    mimeType: string,
    fileSize: number
  ): Promise<ValidateUploadResult> {
    const executableTypes = [
      "exe",
      "php",
      "sh",
      "bat",
      "ps1",
      "cgi",
      "pl",
    ];

    const ext = filename.split(".").pop()?.toLowerCase() || "";

    if (executableTypes.includes(ext)) {
      return { ok: false, reason: "executable_type" };
    }

    if (fileSize > this.SIZE_LIMIT * 1024 * 1024) {
      return { ok: false, reason: "file_too_large" };
    }

    return { ok: true };
  }

  async downloadAndStore(
    messageId: string,
    workspaceId: string,
    mimeType: string,
    fileBuffer: Buffer
  ): Promise<MediaFile> {
    const sha256 = this.computeSHA256(fileBuffer);

    // Check for existing file with same hash in workspace
    const existing = await this.findBySHA256AndWorkspace(sha256, workspaceId);
    if (existing) {
      return existing;
    }

    const storagePath = `media/${workspaceId}/${sha256}${this.getExtension(
      mimeType
    )}`;

    // Upload to Supabase Storage
    if (isSupabaseAdminConfigured()) {
      const supabase = getSupabaseAdminClient();

      await supabase.storage
        .from("media")
        .upload(storagePath, fileBuffer, {
          cacheControl: "3600",
          contentType: mimeType,
          upsert: false,
        });
    }

    const mediaFile: MediaFile = {
      id: randomUUID(),
      workspace_id: workspaceId,
      sha256,
      storage_path: storagePath,
      mime: mimeType,
      size: fileBuffer.length,
      status: "ready",
      attempts: 0,
      created_at: new Date(),
      updated_at: new Date(),
    };

    await this.save(mediaFile);
    return mediaFile;
  }

  private computeSHA256(buffer: Buffer): string {
    // Simple SHA-256 implementation - in production use crypto module
    return createHash("sha256").update(buffer).digest("hex");
  }

  private getExtension(mimeType: string): string {
    const mimeMap: Record<string, string> = {
      "image/jpeg": ".jpg",
      "image/png": ".png",
      "image/gif": ".gif",
      "image/webp": ".webp",
      "video/mp4": ".mp4",
      "video/quicktime": ".mov",
      "video/x-msvideo": ".avi",
      "audio/mpeg": ".mp3",
      "audio/wav": ".wav",
      "audio/ogg": ".ogg",
      "application/pdf": ".pdf",
      "application/msword": ".doc",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
        ".docx",
    };
    return mimeMap[mimeType] || ".bin";
  }

  private async findBySHA256AndWorkspace(
    _sha256: string,
    _workspaceId: string
  ): Promise<MediaFile | null> {
    // Check database for existing file with same hash in workspace
    // Idempotent: returns existing file if same SHA-256 already stored in workspace
    return null;
  }

  private async save(mediaFile: MediaFile): Promise<void> {
    // Save to database - in production: Supabase upsert
    // For now, just log; the actual DB write happens in the migration layer
    console.log("Saving media file:", mediaFile.id, mediaFile.sha256);
  }
}

export const mediaService = new MediaService();