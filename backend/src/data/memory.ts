import { randomUUID } from "node:crypto";

import { SYSTEM_ROLES } from "../modules/auth/permissions";
import type {
  InvitationRecord,
  InvitationRepository,
  PasswordResetRecord,
  PasswordResetRepository,
  RefreshTokenRecord,
  RefreshTokenRepository,
  Repositories,
  RoleRecord,
  RoleRepository,
  UserRecord,
  UserRepository,
} from "./types";

class MemoryUserRepository implements UserRepository {
  constructor(
    private readonly users: Map<string, UserRecord>,
    private readonly roles: Map<string, RoleRecord>,
  ) {}

  async findById(id: string): Promise<UserRecord | null> {
    return this.users.get(id) ?? null;
  }

  async findByEmail(email: string): Promise<UserRecord | null> {
    for (const user of this.users.values()) {
      if (user.email === email) {
        return user;
      }
    }
    return null;
  }

  async list(): Promise<UserRecord[]> {
    return [...this.users.values()];
  }

  async create(input: {
    id?: string;
    email: string;
    name: string;
    passwordHash: string | null;
    roleId: string;
    status: UserRecord["status"];
    now: Date;
  }): Promise<UserRecord> {
    const user: UserRecord = {
      id: input.id ?? randomUUID(),
      email: input.email,
      name: input.name,
      passwordHash: input.passwordHash,
      roleId: input.roleId,
      status: input.status,
      createdAt: input.now,
      updatedAt: input.now,
    };
    this.users.set(user.id, user);
    return user;
  }

  async update(
    id: string,
    patch: {
      name?: string;
      passwordHash?: string;
      roleId?: string;
      status?: UserRecord["status"];
      now: Date;
    },
  ): Promise<UserRecord | null> {
    const user = this.users.get(id);
    if (!user) {
      return null;
    }
    if (patch.name !== undefined) user.name = patch.name;
    if (patch.passwordHash !== undefined) user.passwordHash = patch.passwordHash;
    if (patch.roleId !== undefined) user.roleId = patch.roleId;
    if (patch.status !== undefined) user.status = patch.status;
    user.updatedAt = patch.now;
    return user;
  }

  async delete(id: string): Promise<void> {
    this.users.delete(id);
  }

  async countActiveByRole(roleSlug: string): Promise<number> {
    let roleId: string | undefined;
    for (const role of this.roles.values()) {
      if (role.slug === roleSlug) {
        roleId = role.id;
      }
    }
    if (!roleId) {
      return 0;
    }
    let count = 0;
    for (const user of this.users.values()) {
      if (user.roleId === roleId && user.status === "active") {
        count += 1;
      }
    }
    return count;
  }
}

class MemoryRoleRepository implements RoleRepository {
  constructor(private readonly roles: Map<string, RoleRecord>) {}

  async list(): Promise<RoleRecord[]> {
    return [...this.roles.values()];
  }

  async findById(id: string): Promise<RoleRecord | null> {
    return this.roles.get(id) ?? null;
  }

  async findBySlug(slug: string): Promise<RoleRecord | null> {
    for (const role of this.roles.values()) {
      if (role.slug === slug) {
        return role;
      }
    }
    return null;
  }

  async create(input: {
    name: string;
    slug: string;
    isSystem: boolean;
    permissions: string[];
    now: Date;
  }): Promise<RoleRecord> {
    const role: RoleRecord = {
      id: randomUUID(),
      name: input.name,
      slug: input.slug,
      isSystem: input.isSystem,
      permissions: [...input.permissions],
      createdAt: input.now,
    };
    this.roles.set(role.id, role);
    return role;
  }

  async update(
    id: string,
    patch: { name?: string; permissions?: string[] },
  ): Promise<RoleRecord | null> {
    const role = this.roles.get(id);
    if (!role) {
      return null;
    }
    if (patch.name !== undefined) role.name = patch.name;
    if (patch.permissions !== undefined) role.permissions = [...patch.permissions];
    return role;
  }

  async delete(id: string): Promise<void> {
    this.roles.delete(id);
  }
}

class MemoryRefreshTokenRepository implements RefreshTokenRepository {
  constructor(private readonly tokens: Map<string, RefreshTokenRecord>) {}

  async create(record: RefreshTokenRecord): Promise<void> {
    this.tokens.set(record.id, record);
  }

  async findByHash(tokenHash: string): Promise<RefreshTokenRecord | null> {
    for (const token of this.tokens.values()) {
      if (token.tokenHash === tokenHash) {
        return token;
      }
    }
    return null;
  }

  async listActiveForUser(
    userId: string,
    now: Date,
  ): Promise<RefreshTokenRecord[]> {
    const results: RefreshTokenRecord[] = [];
    for (const token of this.tokens.values()) {
      if (
        token.userId === userId &&
        token.revokedAt === null &&
        token.expiresAt > now
      ) {
        results.push(token);
      }
    }
    return results.sort(
      (a, b) => b.lastUsedAt.getTime() - a.lastUsedAt.getTime(),
    );
  }

  async claimRotation(id: string, newId: string, now: Date): Promise<boolean> {
    const token = this.tokens.get(id);
    if (!token || token.revokedAt) {
      return false;
    }
    token.revokedAt = now;
    token.replacedById = newId;
    return true;
  }

  async isFamilyActive(familyId: string, now: Date): Promise<boolean> {
    for (const token of this.tokens.values()) {
      if (
        token.familyId === familyId &&
        token.revokedAt === null &&
        token.expiresAt > now
      ) {
        return true;
      }
    }
    return false;
  }

  async revokeFamily(familyId: string, now: Date): Promise<void> {
    for (const token of this.tokens.values()) {
      if (token.familyId === familyId && token.revokedAt === null) {
        token.revokedAt = now;
      }
    }
  }

  async revokeAllForUser(userId: string, now: Date): Promise<void> {
    for (const token of this.tokens.values()) {
      if (token.userId === userId && token.revokedAt === null) {
        token.revokedAt = now;
      }
    }
  }

  async revokeById(id: string, now: Date): Promise<void> {
    const token = this.tokens.get(id);
    if (token && token.revokedAt === null) {
      token.revokedAt = now;
    }
  }
}

class MemoryInvitationRepository implements InvitationRepository {
  constructor(private readonly invitations: Map<string, InvitationRecord>) {}

  async create(record: InvitationRecord): Promise<void> {
    this.invitations.set(record.id, record);
  }

  async findById(id: string): Promise<InvitationRecord | null> {
    return this.invitations.get(id) ?? null;
  }

  async findByHash(tokenHash: string): Promise<InvitationRecord | null> {
    for (const invitation of this.invitations.values()) {
      if (invitation.tokenHash === tokenHash) {
        return invitation;
      }
    }
    return null;
  }

  async findPendingByEmail(email: string): Promise<InvitationRecord | null> {
    let pending: InvitationRecord | null = null;
    for (const invitation of this.invitations.values()) {
      if (invitation.email === email && invitation.acceptedAt === null) {
        pending = invitation;
      }
    }
    return pending;
  }

  async listPending(now: Date): Promise<InvitationRecord[]> {
    const results: InvitationRecord[] = [];
    for (const invitation of this.invitations.values()) {
      if (invitation.acceptedAt === null && invitation.expiresAt > now) {
        results.push(invitation);
      }
    }
    return results.sort(
      (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
    );
  }

  async revoke(id: string): Promise<boolean> {
    return this.invitations.delete(id);
  }

  async markAccepted(id: string, now: Date): Promise<boolean> {
    const invitation = this.invitations.get(id);
    if (!invitation || invitation.acceptedAt !== null) {
      return false;
    }
    invitation.acceptedAt = now;
    return true;
  }
}

class MemoryPasswordResetRepository implements PasswordResetRepository {
  constructor(private readonly resets: Map<string, PasswordResetRecord>) {}

  async create(record: PasswordResetRecord): Promise<void> {
    this.resets.set(record.id, record);
  }

  async findByHash(tokenHash: string): Promise<PasswordResetRecord | null> {
    for (const reset of this.resets.values()) {
      if (reset.tokenHash === tokenHash) {
        return reset;
      }
    }
    return null;
  }

  async markUsed(id: string, now: Date): Promise<boolean> {
    const reset = this.resets.get(id);
    if (!reset || reset.usedAt !== null) {
      return false;
    }
    reset.usedAt = now;
    return true;
  }
}

export class MemoryStore implements Repositories {
  readonly users: MemoryUserRepository;
  readonly roles: MemoryRoleRepository;
  readonly refreshTokens: MemoryRefreshTokenRepository;
  readonly invitations: MemoryInvitationRepository;
  readonly passwordResets: MemoryPasswordResetRepository;

  private readonly userMap = new Map<string, UserRecord>();
  private readonly roleMap = new Map<string, RoleRecord>();
  private readonly refreshTokenMap = new Map<string, RefreshTokenRecord>();
  private readonly invitationMap = new Map<string, InvitationRecord>();
  private readonly passwordResetMap = new Map<string, PasswordResetRecord>();

  constructor() {
    this.users = new MemoryUserRepository(this.userMap, this.roleMap);
    this.roles = new MemoryRoleRepository(this.roleMap);
    this.refreshTokens = new MemoryRefreshTokenRepository(this.refreshTokenMap);
    this.invitations = new MemoryInvitationRepository(this.invitationMap);
    this.passwordResets = new MemoryPasswordResetRepository(this.passwordResetMap);
    this.reset();
  }

  reset(): void {
    this.userMap.clear();
    this.roleMap.clear();
    this.refreshTokenMap.clear();
    this.invitationMap.clear();
    this.passwordResetMap.clear();
    const now = new Date();
    for (const role of SYSTEM_ROLES) {
      const record: RoleRecord = {
        id: randomUUID(),
        name: role.name,
        slug: role.slug,
        isSystem: true,
        permissions: [...role.permissions],
        createdAt: now,
      };
      this.roleMap.set(record.id, record);
    }
  }
}
