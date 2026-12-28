import { getSupabaseAdminClient } from "../config/supabase";
import type { RefreshTokenRecord, RefreshTokenRepository } from "./types";

interface RefreshTokenRow {
  id: string;
  user_id: string;
  family_id: string;
  token_hash: string;
  created_at: string;
  last_used_at: string;
  expires_at: string;
  revoked_at: string | null;
  replaced_by_id: string | null;
}

function mapRow(row: RefreshTokenRow): RefreshTokenRecord {
  return {
    id: row.id,
    userId: row.user_id,
    familyId: row.family_id,
    tokenHash: row.token_hash,
    createdAt: new Date(row.created_at),
    lastUsedAt: new Date(row.last_used_at),
    expiresAt: new Date(row.expires_at),
    revokedAt: row.revoked_at ? new Date(row.revoked_at) : null,
    replacedById: row.replaced_by_id,
  };
}

export class SupabaseRefreshTokenRepository implements RefreshTokenRepository {
  async create(record: RefreshTokenRecord): Promise<void> {
    const sb = getSupabaseAdminClient();
    const { error } = await sb.from("crm_refresh_tokens").insert({
      id: record.id,
      user_id: record.userId,
      family_id: record.familyId,
      token_hash: record.tokenHash,
      created_at: record.createdAt.toISOString(),
      last_used_at: record.lastUsedAt.toISOString(),
      expires_at: record.expiresAt.toISOString(),
      revoked_at: record.revokedAt ? record.revokedAt.toISOString() : null,
      replaced_by_id: record.replacedById,
    });
    if (error) {
      throw new Error(`Failed to persist refresh token: ${error.message}`);
    }
  }

  async findByHash(tokenHash: string): Promise<RefreshTokenRecord | null> {
    const sb = getSupabaseAdminClient();
    const { data, error } = await sb
      .from("crm_refresh_tokens")
      .select("*")
      .eq("token_hash", tokenHash)
      .maybeSingle();
    if (error || !data) return null;
    return mapRow(data as RefreshTokenRow);
  }

  async listActiveForUser(
    userId: string,
    now: Date,
  ): Promise<RefreshTokenRecord[]> {
    const sb = getSupabaseAdminClient();
    const { data, error } = await sb
      .from("crm_refresh_tokens")
      .select("*")
      .eq("user_id", userId)
      .is("revoked_at", null)
      .gt("expires_at", now.toISOString())
      .order("last_used_at", { ascending: false });
    if (error || !data) return [];
    return (data as RefreshTokenRow[]).map(mapRow);
  }

  async claimRotation(id: string, newId: string, now: Date): Promise<boolean> {
    const sb = getSupabaseAdminClient();
    const nowIso = now.toISOString();
    const { data, error } = await sb
      .from("crm_refresh_tokens")
      .update({
        revoked_at: nowIso,
        replaced_by_id: newId,
        last_used_at: nowIso,
      })
      .eq("id", id)
      .is("revoked_at", null)
      .is("replaced_by_id", null)
      .gt("expires_at", nowIso)
      .select("id")
      .maybeSingle();
    if (error || !data) return false;
    return true;
  }

  async isFamilyActive(familyId: string, now: Date): Promise<boolean> {
    const sb = getSupabaseAdminClient();
    const { count, error } = await sb
      .from("crm_refresh_tokens")
      .select("id", { count: "exact", head: true })
      .eq("family_id", familyId)
      .is("revoked_at", null)
      .gt("expires_at", now.toISOString());
    if (error) return false;
    return (count ?? 0) > 0;
  }

  async revokeFamily(familyId: string, now: Date): Promise<void> {
    const sb = getSupabaseAdminClient();
    await sb
      .from("crm_refresh_tokens")
      .update({ revoked_at: now.toISOString() })
      .eq("family_id", familyId)
      .is("revoked_at", null);
  }

  async revokeAllForUser(userId: string, now: Date): Promise<void> {
    const sb = getSupabaseAdminClient();
    await sb
      .from("crm_refresh_tokens")
      .update({ revoked_at: now.toISOString() })
      .eq("user_id", userId)
      .is("revoked_at", null);
  }

  async revokeById(id: string, now: Date): Promise<void> {
    const sb = getSupabaseAdminClient();
    await sb
      .from("crm_refresh_tokens")
      .update({ revoked_at: now.toISOString() })
      .eq("id", id)
      .is("revoked_at", null);
  }
}
