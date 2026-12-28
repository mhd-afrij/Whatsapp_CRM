import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

import { PERMISSIONS, SYSTEM_ROLES, isPermission } from "../modules/auth/permissions";

const ROOT_DIR = resolve(process.cwd(), "..");
const MIGRATIONS_DIR = join(ROOT_DIR, "supabase", "migrations");
const MODULES_DIR = join(process.cwd(), "src", "modules");

function collectTsFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectTsFiles(full));
    } else if (entry.name.endsWith(".ts") && !entry.name.endsWith(".test.ts")) {
      results.push(full);
    }
  }
  return results;
}

describe("Supabase multi-tenant migrations", () => {
  const migration003 = readFileSync(
    join(MIGRATIONS_DIR, "003_multi_tenant_organizations.sql"),
    "utf8",
  );

  it("uses additive-only DDL with no destructive table/column drops", () => {
    expect(migration003).not.toMatch(/\bdrop\s+table\b/i);
    expect(migration003).not.toMatch(/\btruncate\b/i);
    expect(migration003).not.toMatch(/\bdelete\s+from\b/i);
  });

  it("defines organizations and organization_memberships with unique org-user constraint", () => {
    expect(migration003).toMatch(/create table if not exists public\.organizations/i);
    expect(migration003).toMatch(
      /create table if not exists public\.organization_memberships/i,
    );
    expect(migration003).toMatch(/unique\s*\(\s*organization_id\s*,\s*user_id\s*\)/i);
  });

  it("backfills organization_id before setting NOT NULL on all tenant tables", () => {
    const tenantTables = [
      "crm_contacts",
      "crm_conversations",
      "crm_messages",
      "crm_leads",
      "crm_tasks",
      "crm_tags",
      "crm_segments",
      "crm_audit_logs",
      "media_files",
      "whatsapp_accounts",
      "whatsapp_chats",
      "whatsapp_messages",
      "whatsapp_events",
      "whatsapp_outbox",
    ];

    for (const table of tenantTables) {
      const addIdx = migration003.indexOf(`alter table public.${table}\n  add column if not exists organization_id`);
      const backfillIdx = migration003.indexOf(`update public.${table}`);
      const notNullIdx = migration003.indexOf(
        `alter table public.${table} alter column organization_id set not null`,
      );

      expect(addIdx).toBeGreaterThan(-1);
      expect(backfillIdx).toBeGreaterThan(addIdx);
      expect(notNullIdx).toBeGreaterThan(backfillIdx);
    }
  });

  it("enables RLS policies for tenant tables while keeping whatsapp_sessions service-only", () => {
    expect(migration003).toMatch(/create or replace function public\.user_has_org_access/i);
    expect(migration003).toMatch(/alter table public\.organizations enable row level security/i);
    expect(migration003).toMatch(
      /alter table public\.organization_memberships enable row level security/i,
    );
    expect(migration003).not.toMatch(/on public\.whatsapp_sessions\s+for/i);
    expect(migration003).toMatch(/to service_role;/i);
  });

  it("defines additive workspace_settings migration with org FK, RLS, and service_role grants", () => {
    const migration004 = readFileSync(
      join(MIGRATIONS_DIR, "004_workspace_settings.sql"),
      "utf8",
    );
    expect(migration004).not.toMatch(/\bdrop\s+table\b/i);
    expect(migration004).toMatch(/create table if not exists public\.workspace_settings/i);
    expect(migration004).toMatch(
      /organization_id uuid primary key references public\.organizations\(id\) on delete cascade/i,
    );
    expect(migration004).toMatch(/alter table public\.workspace_settings enable row level security/i);
    expect(migration004).toMatch(/workspace_settings_org_isolation/i);
    expect(migration004).toMatch(/to service_role;/i);
  });

  it("defines additive 005_whatsapp_crm_features migration with notes, saved replies, and RLS", () => {
    const migration005 = readFileSync(
      join(MIGRATIONS_DIR, "005_whatsapp_crm_features.sql"),
      "utf8",
    );
    expect(migration005).not.toMatch(/\bdrop\s+table\b/i);
    expect(migration005).toMatch(/create table if not exists public\.whatsapp_chat_notes/i);
    expect(migration005).toMatch(/create table if not exists public\.whatsapp_saved_replies/i);
    expect(migration005).toMatch(/alter table public\.whatsapp_chat_notes enable row level security/i);
    expect(migration005).toMatch(/alter table public\.whatsapp_saved_replies enable row level security/i);
    expect(migration005).toMatch(/to service_role;/i);
  });

  it("defines additive 006_whatsapp_media_bucket migration for private whatsapp-media storage", () => {
    const migration006 = readFileSync(
      join(MIGRATIONS_DIR, "006_whatsapp_media_bucket.sql"),
      "utf8",
    );
    expect(migration006).not.toMatch(/\bdrop\s+table\b/i);
    expect(migration006).toMatch(/'whatsapp-media'/);
    expect(migration006).toMatch(/\bfalse\b/);
    expect(migration006).toMatch(/whatsapp_media_no_public_access/i);
    expect(migration006).toMatch(/to service_role/i);
  });
});

describe("RBAC centralized permission matrix", () => {
  it("contains every permission referenced by route handlers", () => {
    const routeFiles = collectTsFiles(MODULES_DIR).filter((f) =>
      f.endsWith(".routes.ts"),
    );
    const referenced = new Set<string>();
    const pattern = /requirePermission\(\s*["']([^"']+)["']\s*\)/g;

    for (const file of routeFiles) {
      const content = readFileSync(file, "utf8");
      for (const match of content.matchAll(pattern)) {
        if (match[1]) referenced.add(match[1]);
      }
    }

    expect(referenced.size).toBeGreaterThan(0);
    for (const perm of referenced) {
      expect(isPermission(perm)).toBe(true);
    }
  });

  it("grants all permissions to owner and administrator and scopes team_lead/agent", () => {
    const bySlug = new Map(SYSTEM_ROLES.map((r) => [r.slug, r]));
    expect(bySlug.get("owner")?.permissions).toEqual([...PERMISSIONS]);
    expect(bySlug.get("administrator")?.permissions).toEqual([...PERMISSIONS]);

    const teamLead = bySlug.get("team_lead")!;
    expect(teamLead.permissions).toContain("inbox.view_all");
    expect(teamLead.permissions).toContain("inbox.assign");
    expect(teamLead.permissions).not.toContain("roles.manage");

    const agent = bySlug.get("agent")!;
    expect(agent.permissions).toContain("inbox.view_assigned");
    expect(agent.permissions).toContain("inbox.claim");
    expect(agent.permissions).toContain("media.upload");
    expect(agent.permissions).not.toContain("inbox.view_all");
    expect(agent.permissions).not.toContain("inbox.assign");
    expect(agent.permissions).not.toContain("users.delete");
  });
});
