# Supabase Setup

## Status

Configured in code. Not connected or verified. External credentials are required.

## Create the Project

1. Create a Supabase project.
2. Copy the project URL.
3. Copy the anon/public key for browser-safe use.
4. Copy the service-role key for server-only use.
5. Copy the direct Postgres connection string for migrations.

## Local Environment

Copy the repository environment template:

```bash
cp .env.example .env
```

Fill in:

```text
SUPABASE_URL=
SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
SUPABASE_DB_URL=
```

Never commit `.env`. Never expose `SUPABASE_SERVICE_ROLE_KEY` in frontend code, browser bundles, logs or error responses.

## Server Client

`apps/server/src/config/supabase.ts` creates a lazy service-role client. `GET /api/v1/health` reports only whether Supabase is configured. It does not perform a network check.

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

- [ ] Supabase project created
- [ ] Credentials added locally
- [ ] `GET /api/v1/health` reports Supabase as configured
- [ ] Database connection verified with a real query
- [ ] Migrations applied
- [ ] Storage bucket created
- [ ] RLS policies tested with two distinct users
