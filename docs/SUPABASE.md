# Supabase Setup

## Status

Project `ahnqszkmsdknldfhvtcm` is reachable and its publishable key, JWKS endpoint and secret admin key were verified against the live project on 2026-12-03. The `public` schema has no tables yet.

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

Still unverified: schema, storage and RLS. The `public` schema is empty.

## Storage Plan

- Create a private bucket for WhatsApp media.
- Store object metadata in Postgres.
- Issue short-lived signed URLs from the backend after authorization.
- Do not make the media bucket public.

Not implemented: bucket creation, storage policies, upload flow and signed URL endpoint.

## Database Plan

Not implemented: schema, migrations, row-level security policies, seed data and generated TypeScript types.

RLS must be enabled on every workspace-scoped table before production data is stored.

## Verification Checklist

- [x] Supabase project created
- [x] Project URL, publishable key and JWKS URL verified
- [x] Secret key added locally
- [x] `GET /api/v1/health` reports Supabase as configured with the secret key present
- [x] Admin client verified with a real API call
- [ ] Migrations applied (public schema is empty)
- [ ] Storage bucket created
- [ ] RLS policies tested with two distinct users
