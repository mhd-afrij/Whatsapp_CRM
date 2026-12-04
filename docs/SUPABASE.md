# Supabase Setup

## Status

Project `ahnqszkmsdknldfhvtcm` is reachable and its publishable key, JWKS endpoint and secret admin key were verified against the live project on 2026-12-03. The CRM schema from `supabase/migrations/001_crm_schema.sql` was applied on 2026-12-04 through the project's IPv4 pooler (`aws-1-ap-northeast-1.pooler.supabase.com`): all nine `crm_*` tables exist, RLS is enabled on each, and the service role has explicit read/write grants. Seeded demo rows are present.

## Create the Project

1. Create a Supabase project.
2. Copy the project URL.
3. From API Keys, copy the publishable key for client-facing use.
4. Copy the secret key for server-only use. It bypasses Row-Level Security.
5. Copy the JWKS URL: `https://<project-ref>.supabase.co/auth/v1/.well-known/jwks.json`.
6. Copy the direct Postgres connection string for migrations.

## Local Environment

Copy the repository environment template:

```bash
cp .env.example .env
```

Fill in:

```text
SUPABASE_URL=
SUPABASE_PUBLISHABLE_KEY=
SUPABASE_SECRET_KEY=
SUPABASE_JWKS_URL=
SUPABASE_DB_URL=
```

Never commit `.env`. Never expose `SUPABASE_SECRET_KEY` in frontend code, browser bundles, logs or error responses.

If a network has no IPv6 route, use the dashboard's pooler string (Project Settings → Database → Connection string → Session pooler) instead of the direct `db.<project-ref>.supabase.co` host, which resolves to IPv6 only. The username becomes `postgres.<project-ref>`.

## Server Client

The backend depends on `@supabase/server` and `@supabase/supabase-js`.

`apps/server/src/config/supabase.ts` lazily creates an admin client from `SUPABASE_URL` and `SUPABASE_SECRET_KEY`. It throws a safe configuration error when they are missing and is never created at import time.

`GET /api/v1/health` reports only whether Supabase is configured. It does not perform a network check.

For authenticated user requests, `@supabase/server` uses `SUPABASE_JWKS_URL` to verify access tokens and can scope a client to the caller's permissions. That flow belongs to the authentication milestone and is not implemented yet.

## Verified Against the Live Project

- `GET /auth/v1/health` returns `200` with the publishable key.
- `GET /auth/v1/.well-known/jwks.json` returns `200` with one signing key.
- `GET /rest/v1/<table>` returns PostgREST errors, proving the REST API is reachable; the publishable key is accepted.
- `supabase.auth.admin.listUsers()` returns `200` through `getSupabaseAdminClient()`, proving the secret key and admin client work.
- The PostgREST OpenAPI root requires a secret key, so it cannot be used as a connectivity check.

Still unverified: storage, RLS policies for user-scoped clients, and generated TypeScript types.

## Storage Plan

- Create a private bucket for WhatsApp media.
- Store object metadata in Postgres.
- Issue short-lived signed URLs from the backend after authorization.
- Do not make the media bucket public.

Not implemented: bucket creation, storage policies, upload flow and signed URL endpoint.

## Database Plan

The schema lives in `supabase/migrations/001_crm_schema.sql`. It creates `crm_users`, `crm_contacts`, `crm_conversations`, `crm_messages`, `crm_leads`, `crm_tasks`, `crm_tags`, `crm_segments` and `crm_audit_logs`, and enables RLS on each table.

Apply it with one of:

- Supabase dashboard → SQL Editor → paste the migration file contents.
- With `SUPABASE_DB_URL` set: run the file through `psql` or any Postgres client.

Until the tables exist, the API detects the missing tables once and serves the seeded in-memory store, so the UI keeps working without persistence.

Seeding Supabase rows and generated TypeScript types are still not implemented.

RLS must be enabled on every workspace-scoped table before production data is stored.

## Verification Checklist

- [x] Supabase project created
- [x] Project URL, publishable key and JWKS URL verified
- [x] Secret key added locally
- [x] `GET /api/v1/health` reports Supabase as configured with the secret key present
- [x] Admin client verified with a real API call
- [x] Migrations applied (nine `crm_*` tables, RLS enabled, service-role grants)
- [ ] Storage bucket created
- [ ] RLS policies tested with two distinct users
