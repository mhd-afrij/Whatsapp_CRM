export type UserStatus = "active" | "suspended";

export interface UserRecord {
  id: string;
  email: string;
  name: string;
  passwordHash: string | null;
  roleId: string;
  status: UserStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface RoleRecord {
  id: string;
  name: string;
  slug: string;
  isSystem: boolean;
  permissions: string[];
  createdAt: Date;
}

export interface RefreshTokenRecord {
  id: string;
  userId: string;
  familyId: string;
  tokenHash: string;
  createdAt: Date;
  lastUsedAt: Date;
  expiresAt: Date;
  revokedAt: Date | null;
  replacedById: string | null;
}

export interface InvitationRecord {
  id: string;
  email: string;
  roleId: string;
  tokenHash: string;
  invitedBy: string;
  expiresAt: Date;
  acceptedAt: Date | null;
  createdAt: Date;
}

export interface PasswordResetRecord {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  usedAt: Date | null;
  createdAt: Date;
}

export interface UserRepository {
  findById(id: string): Promise<UserRecord | null>;
  findByEmail(email: string): Promise<UserRecord | null>;
  list(): Promise<UserRecord[]>;
  create(input: {
    id?: string;
    email: string;
    name: string;
    passwordHash: string | null;
    roleId: string;
    status: UserStatus;
    now: Date;
  }): Promise<UserRecord>;
  update(
    id: string,
    patch: {
      name?: string;
      passwordHash?: string;
      roleId?: string;
      status?: UserStatus;
      now: Date;
    },
  ): Promise<UserRecord | null>;
  delete(id: string): Promise<void>;
  countActiveByRole(roleSlug: string): Promise<number>;
}

export interface RoleRepository {
  list(): Promise<RoleRecord[]>;
  findById(id: string): Promise<RoleRecord | null>;
  findBySlug(slug: string): Promise<RoleRecord | null>;
  create(input: {
    name: string;
    slug: string;
    isSystem: boolean;
    permissions: string[];
    now: Date;
  }): Promise<RoleRecord>;
  update(
    id: string,
    patch: { name?: string; permissions?: string[] },
  ): Promise<RoleRecord | null>;
  delete(id: string): Promise<void>;
}

export interface RefreshTokenRepository {
  create(record: RefreshTokenRecord): Promise<void>;
  findByHash(tokenHash: string): Promise<RefreshTokenRecord | null>;
  listActiveForUser(userId: string, now: Date): Promise<RefreshTokenRecord[]>;
  // Atomic: succeeds only for the first caller rotating this token.
  claimRotation(id: string, newId: string, now: Date): Promise<boolean>;
  isFamilyActive(familyId: string, now: Date): Promise<boolean>;
  revokeFamily(familyId: string, now: Date): Promise<void>;
  revokeAllForUser(userId: string, now: Date): Promise<void>;
  revokeById(id: string, now: Date): Promise<void>;
}

export interface InvitationRepository {
  create(record: InvitationRecord): Promise<void>;
  findById(id: string): Promise<InvitationRecord | null>;
  findByHash(tokenHash: string): Promise<InvitationRecord | null>;
  findPendingByEmail(email: string): Promise<InvitationRecord | null>;
  listPending(now: Date): Promise<InvitationRecord[]>;
  markAccepted(id: string, now: Date): Promise<boolean>;
  revoke(id: string): Promise<boolean>;
}

export interface PasswordResetRepository {
  create(record: PasswordResetRecord): Promise<void>;
  findByHash(tokenHash: string): Promise<PasswordResetRecord | null>;
  markUsed(id: string, now: Date): Promise<boolean>;
}

export interface Repositories {
  users: UserRepository;
  roles: RoleRepository;
  refreshTokens: RefreshTokenRepository;
  invitations: InvitationRepository;
  passwordResets: PasswordResetRepository;
}
