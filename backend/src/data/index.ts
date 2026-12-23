import { env } from "../config/env";
import { isSupabaseAdminConfigured } from "../config/supabase";
import { MemoryStore } from "./memory";
import { SupabaseRefreshTokenRepository } from "./supabase-refresh-tokens";
import { SupabaseUserRepository } from "./supabase-users";
import type { DatabaseRepository } from "./database";
import type {
  RefreshTokenRepository,
  Repositories,
  UserRepository,
} from "./types";

const memory = new MemoryStore();
const supabaseConfigured =
  env.NODE_ENV !== "test" && isSupabaseAdminConfigured();
const supabaseUsers = supabaseConfigured
  ? new SupabaseUserRepository(memory.roles)
  : null;
const supabaseRefreshTokens = supabaseConfigured
  ? new SupabaseRefreshTokenRepository()
  : null;

export const repositories: Repositories & { reset(): void } = {
  get users(): UserRepository {
    return supabaseUsers ?? memory.users;
  },
  roles: memory.roles,
  get refreshTokens(): RefreshTokenRepository {
    return supabaseRefreshTokens ?? memory.refreshTokens;
  },
  invitations: memory.invitations,
  passwordResets: memory.passwordResets,
  reset: () => memory.reset(),
};

export const database = memory as unknown as DatabaseRepository;
