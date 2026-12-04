import { hash, verify } from "@node-rs/argon2";

export const PASSWORD_MIN_LENGTH = 12;

// @node-rs/argon2 defaults to Argon2id, the normative recommendation.
export async function hashPassword(password: string): Promise<string> {
  return hash(password);
}

export async function verifyPassword(
  passwordHash: string,
  password: string,
): Promise<boolean> {
  try {
    return await verify(passwordHash, password);
  } catch {
    return false;
  }
}
