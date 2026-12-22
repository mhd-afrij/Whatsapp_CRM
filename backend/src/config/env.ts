import fs from "node:fs";
import path from "node:path";

import { config as loadEnv } from "dotenv";
import { z } from "zod";

// Local development uses the repository-level .env. Hosts inject env vars directly.
// Skip loading .env in test mode so Jest stays isolated from live credentials.
if (process.env.NODE_ENV !== "test") {
  const envCandidates = [
    path.resolve(process.cwd(), ".env"),
    path.resolve(process.cwd(), "../.env"),
    path.resolve(process.cwd(), "../../.env"),
  ];
  const envPath = envCandidates.find((candidate) => fs.existsSync(candidate));
  if (envPath) {
    loadEnv({ path: envPath, quiet: true });
  }
}

const emptyToUndefined = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

const optionalString = z.preprocess(
  emptyToUndefined,
  z.string().trim().min(1).optional(),
);

const optionalUrl = z.preprocess(
  emptyToUndefined,
  z.string().url().optional(),
);

const optionalSecret = z.preprocess(
  emptyToUndefined,
  z.string().min(32, "must be at least 32 characters").optional(),
);

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  APP_NAME: z.string().trim().min(1).default("WhatsApp CRM"),
  WEB_URL: z.string().url().default("http://localhost:3000"),
  API_URL: z.string().url().default("http://localhost:4000"),
  PORT: z.coerce.number().int().positive().default(4000),
  SUPABASE_URL: optionalUrl,
  SUPABASE_PUBLISHABLE_KEY: optionalString,
  SUPABASE_SECRET_KEY: optionalString,
  SUPABASE_JWKS_URL: optionalUrl,
  SUPABASE_DB_URL: optionalUrl,
  JWT_ACCESS_SECRET: optionalSecret,
  JWT_REFRESH_SECRET: optionalSecret,
  JWT_ACCESS_EXPIRES_IN: z.string().trim().min(1).default("15m"),
  JWT_REFRESH_EXPIRES_IN: z.string().trim().min(1).default("7d"),
  SESSION_IDLE_TIMEOUT_MINUTES: z.coerce.number().int().positive().default(45),
  LOGIN_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(10),
  MAIL_DRIVER: z.enum(["console", "disabled"]).default("disabled"),
  MAIL_FROM: z.string().trim().min(3).default("no-reply@whatsapp-crm.local"),
  BOOTSTRAP_OWNER_EMAIL: optionalString,
  BOOTSTRAP_OWNER_PASSWORD: optionalString,
  WHATSAPP_SESSION_ENCRYPTION_KEY: optionalSecret,
  SOCKET_IO_CORS_ORIGIN: z
    .string()
    .url()
    .default("http://localhost:3000"),
  COOKIE_DOMAIN: optionalString,
  SENTRY_DSN: optionalUrl,
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const keys = parsed.error.issues
    .map((issue) => issue.path.join(".") || "environment")
    .join(", ");
  throw new Error(`Invalid environment configuration: ${keys}`);
}

export const env = parsed.data;
