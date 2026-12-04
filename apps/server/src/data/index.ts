import { MemoryStore } from "./memory";

// shortcut: in-memory storage only; swap for the Postgres repositories and the
// migration in supabase/migrations before running this in production.
export const repositories = new MemoryStore();
