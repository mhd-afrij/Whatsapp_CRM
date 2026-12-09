import {
  WHATSAPP_ENCRYPTION_VERSION,
  decryptSessionData,
  encryptSessionData,
  validateWhatsAppRuntimeConfig,
} from "./whatsapp-crypto";

const TEST_KEY =
  "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

describe("whatsapp session crypto", () => {
  const originalKey = process.env.WHATSAPP_SESSION_ENCRYPTION_KEY;

  afterEach(() => {
    if (originalKey === undefined) {
      delete process.env.WHATSAPP_SESSION_ENCRYPTION_KEY;
    } else {
      process.env.WHATSAPP_SESSION_ENCRYPTION_KEY = originalKey;
    }
  });

  it("round-trips session data with a versioned payload", () => {
    process.env.WHATSAPP_SESSION_ENCRYPTION_KEY = TEST_KEY;
    const encrypted = encryptSessionData('{"creds":{"me":null}}');

    expect(encrypted.startsWith("v1:")).toBe(true);
    expect(decryptSessionData(encrypted)).toBe('{"creds":{"me":null}}');
    expect(WHATSAPP_ENCRYPTION_VERSION).toBe(1);
  });

  it("produces different ciphertext for the same plaintext", () => {
    process.env.WHATSAPP_SESSION_ENCRYPTION_KEY = TEST_KEY;
    expect(encryptSessionData("same")).not.toBe(encryptSessionData("same"));
  });

  it("rejects tampered or malformed payloads", () => {
    process.env.WHATSAPP_SESSION_ENCRYPTION_KEY = TEST_KEY;
    const [version, iv, tag, data] = encryptSessionData("secret").split(":");
    const first = data!.startsWith("0") ? "1" : "0";
    const flipped = first + data!.slice(1);

    expect(() =>
      decryptSessionData(`${version}:${iv}:${tag}:${flipped}`),
    ).toThrow();
    expect(() => decryptSessionData("v2:a:b:c")).toThrow();
    expect(() => decryptSessionData("not-a-payload")).toThrow();
  });

  it("rejects a key that is not 64 hex characters", () => {
    process.env.WHATSAPP_SESSION_ENCRYPTION_KEY = "too-short";
    expect(() => encryptSessionData("x")).toThrow(/64 hexadecimal/);
  });

  it("fails production validation without key or Supabase", () => {
    expect(() =>
      validateWhatsAppRuntimeConfig({
        nodeEnv: "production",
        supabaseAdminConfigured: false,
        encryptionKey: undefined,
      }),
    ).toThrow(/SUPABASE.*WHATSAPP_SESSION_ENCRYPTION_KEY/);

    expect(() =>
      validateWhatsAppRuntimeConfig({
        nodeEnv: "production",
        supabaseAdminConfigured: true,
        encryptionKey: TEST_KEY,
      }),
    ).not.toThrow();
  });
});
