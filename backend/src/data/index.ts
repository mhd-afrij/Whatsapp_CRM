import { env } from "../config/env";
import { isSupabaseAdminConfigured } from "../config/supabase";
import { MemoryStore } from "./memory";
import { SupabaseUserRepository } from "./supabase-users";
import type { DatabaseRepository } from "./database";
import type { Repositories, UserRepository } from "./types";

const memory = new MemoryStore();
const supabaseUsers =
  env.NODE_ENV !== "test" && isSupabaseAdminConfigured()
    ? new SupabaseUserRepository(memory.roles)
    : null;

export const repositories: Repositories & { reset(): void } = {
  get users(): UserRepository {
    return supabaseUsers ?? memory.users;
  },
  roles: memory.roles,
  refreshTokens: memory.refreshTokens,
  invitations: memory.invitations,
  passwordResets: memory.passwordResets,
  reset: () => memory.reset(),
};

export const database = memory as unknown as DatabaseRepository;
