import { randomUUID } from "node:crypto";

/**
 * Single-instance vs Multi-instance Deployment Note:
 *
 * Current deployment is SINGLE-INSTANCE: one Node.js process owns and manages
 * all Baileys WebSocket connections in memory.
 *
 * Future multi-instance scaling requires a Redis-backed AccountLockProvider
 * implementing atomic acquire (`SET wa:lock:<accountId> <token> NX PX <ttlMs>`)
 * and Lua compare-and-delete release so only the lock owner can release or
 * renew its lease.
 */
export interface AccountLockHandle {
  accountId: string;
  token: string;
  expiresAt: number;
  release(): Promise<boolean>;
}

export interface AccountLockProvider {
  acquire(accountId: string, ttlMs?: number): Promise<AccountLockHandle | null>;
  release(accountId: string, token: string): Promise<boolean>;
  isLocked(accountId: string): boolean;
  ownerToken(accountId: string): string | null;
}

interface LockEntry {
  token: string;
  expiresAt: number;
}

const DEFAULT_LOCK_TTL_MS = 30_000;

export class InMemoryAccountLockProvider implements AccountLockProvider {
  private readonly locks = new Map<string, LockEntry>();

  private pruneIfExpired(accountId: string, now = Date.now()): LockEntry | null {
    const entry = this.locks.get(accountId);
    if (!entry) return null;
    if (entry.expiresAt <= now) {
      this.locks.delete(accountId);
      return null;
    }
    return entry;
  }

  async acquire(
    accountId: string,
    ttlMs = DEFAULT_LOCK_TTL_MS,
  ): Promise<AccountLockHandle | null> {
    const now = Date.now();
    const existing = this.pruneIfExpired(accountId, now);
    if (existing) {
      return null;
    }

    const token = randomUUID();
    const expiresAt = now + Math.max(100, ttlMs);
    this.locks.set(accountId, { token, expiresAt });

    return {
      accountId,
      token,
      expiresAt,
      release: () => this.release(accountId, token),
    };
  }

  async release(accountId: string, token: string): Promise<boolean> {
    const existing = this.pruneIfExpired(accountId);
    if (!existing || existing.token !== token) {
      return false;
    }
    this.locks.delete(accountId);
    return true;
  }

  isLocked(accountId: string): boolean {
    return this.pruneIfExpired(accountId) !== null;
  }

  ownerToken(accountId: string): string | null {
    return this.pruneIfExpired(accountId)?.token ?? null;
  }
}
