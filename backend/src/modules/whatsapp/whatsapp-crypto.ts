import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const VERSION_PREFIX = "v1";
const KEY_PATTERN = /^[0-9a-fA-F]{64}$/;
const IV_BYTES = 12;
const TAG_BYTES = 16;

/**
 * The version is stored both in the ciphertext prefix and in
 * whatsapp_sessions.encryption_version so future key/cipher changes stay
 * readable.
 */
export const WHATSAPP_ENCRYPTION_VERSION = 1;

// Development only. Production must provide a real key; this fallback is
// never used when NODE_ENV=production.
const DEV_FALLBACK_SEED = "whatsapp-crm-development-only-session-key";
let warnedAboutDevKey = false;

export class WhatsAppSessionCryptoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WhatsAppSessionCryptoError";
  }
}

function normalizeKey(raw: string): Buffer {
  if (!KEY_PATTERN.test(raw)) {
    throw new WhatsAppSessionCryptoError(
      "WHATSAPP_SESSION_ENCRYPTION_KEY must be 64 hexadecimal characters (32 bytes)",
    );
  }
  return Buffer.from(raw, "hex");
}

function resolveKey(): Buffer {
  const raw = process.env.WHATSAPP_SESSION_ENCRYPTION_KEY?.trim();
  if (raw) {
    return normalizeKey(raw);
  }
  if (process.env.NODE_ENV === "production") {
    throw new WhatsAppSessionCryptoError(
      "WHATSAPP_SESSION_ENCRYPTION_KEY is required in production",
    );
  }
  if (!warnedAboutDevKey) {
    warnedAboutDevKey = true;
    console.warn(
      "[whatsapp] WHATSAPP_SESSION_ENCRYPTION_KEY is not set; using an insecure development key.",
    );
  }
  return createHash("sha256").update(DEV_FALLBACK_SEED).digest();
}

export function encryptSessionData(plaintext: string): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, resolveKey(), iv);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  return [
    VERSION_PREFIX,
    iv.toString("hex"),
    cipher.getAuthTag().toString("hex"),
    encrypted.toString("hex"),
  ].join(":");
}

export function decryptSessionData(payload: string): string {
  const parts = payload.split(":");
  if (parts.length !== 4 || parts[0] !== VERSION_PREFIX) {
    throw new WhatsAppSessionCryptoError(
      "Unsupported WhatsApp session ciphertext version",
    );
  }
  const iv = Buffer.from(parts[1]!, "hex");
  const tag = Buffer.from(parts[2]!, "hex");
  const data = Buffer.from(parts[3]!, "hex");
  if (iv.length !== IV_BYTES || tag.length !== TAG_BYTES) {
    throw new WhatsAppSessionCryptoError("Malformed WhatsApp session payload");
  }

  try {
    const decipher = createDecipheriv(ALGORITHM, resolveKey(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString(
      "utf8",
    );
  } catch (error) {
    if (error instanceof WhatsAppSessionCryptoError) throw error;
    throw new WhatsAppSessionCryptoError(
      "Failed to decrypt WhatsApp session payload",
    );
  }
}

export interface WhatsAppRuntimeConfig {
  nodeEnv: string;
  supabaseAdminConfigured: boolean;
  encryptionKey?: string | undefined;
}

/**
 * Fails fast in production. Development and test may use the in-memory
 * repository and the development encryption key, but never silently in
 * production.
 */
export function validateWhatsAppRuntimeConfig(
  config: WhatsAppRuntimeConfig,
): void {
  const key = config.encryptionKey?.trim();

  if (config.nodeEnv !== "production") {
    // Still reject an obviously invalid key when one is provided.
    if (key) normalizeKey(key);
    return;
  }

  const problems: string[] = [];
  if (!config.supabaseAdminConfigured) {
    problems.push(
      "SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY and SUPABASE_SECRET_KEY are required so WhatsApp sessions survive restarts",
    );
  }
  if (!key) {
    problems.push("WHATSAPP_SESSION_ENCRYPTION_KEY is required");
  } else if (!KEY_PATTERN.test(key)) {
    problems.push(
      "WHATSAPP_SESSION_ENCRYPTION_KEY must be 64 hexadecimal characters (32 bytes)",
    );
  }

  if (problems.length > 0) {
    throw new Error(
      `WhatsApp is not configured for production: ${problems.join("; ")}`,
    );
  }
}

export function assertProductionPersistence(
  nodeEnv: string,
  supabaseAdminConfigured: boolean,
): void {
  if (nodeEnv === "production" && !supabaseAdminConfigured) {
    throw new Error(
      "WhatsApp persistence requires Supabase in production; refusing to use in-memory storage",
    );
  }
}
