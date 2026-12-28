/**
 * Normalizes international and Sri Lankan phone numbers to E.164-style digits
 * (without leading '+') for reliable CRM contact matching.
 *
 * Examples:
 * - "077 123 4567" -> "94771234567"
 * - "+94 77 123 4567" -> "94771234567"
 * - "0094771234567" -> "94771234567"
 * - "94771234567@s.whatsapp.net" -> "94771234567"
 */
export function normalizePhoneDigits(raw: string): string {
  const withoutJid = raw.split("@")[0]?.split(":")[0] ?? raw;
  let digits = withoutJid.replace(/\D/g, "");
  if (!digits) return "";

  if (digits.startsWith("00")) {
    digits = digits.slice(2);
  }
  // Sri Lankan local format: 10 digits starting with 0 (e.g. 0771234567)
  if (digits.length === 10 && digits.startsWith("0")) {
    digits = `94${digits.slice(1)}`;
  } else if (digits.length === 9 && digits.startsWith("7")) {
    digits = `94${digits}`;
  }
  return digits;
}

export function formatE164Phone(raw: string): string {
  const digits = normalizePhoneDigits(raw);
  if (digits.length < 7 || digits.length > 15) return "";
  return `+${digits}`;
}

export function phonesMatch(a: string, b: string): boolean {
  const normA = normalizePhoneDigits(a);
  const normB = normalizePhoneDigits(b);
  if (!normA || !normB) return false;
  return normA === normB;
}
