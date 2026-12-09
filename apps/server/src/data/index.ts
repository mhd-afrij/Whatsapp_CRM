import { MemoryStore } from "./memory";
import type { DatabaseRepository } from "./database";

// shortcut: in-memory storage only; swap for the Postgres repositories and the
// migration in supabase/migrations before running this in production.
export const repositories = new MemoryStore();
export const database = repositories as unknown as DatabaseRepository;
