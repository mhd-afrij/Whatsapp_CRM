# Architecture

## Current Stage

Foundation only. The repository contains a working Next.js starter, a Node.js API with health checks, shared runtime validation, Supabase and Socket.IO configuration, and automated checks. No CRM workflow or WhatsApp connection exists yet.

## Workspace Layout

```text
apps/web                    Next.js App Router frontend
apps/server                 Node.js HTTP API
  src/config                Environment and Supabase configuration
  src/modules/health        Health-check module
  src/realtime              Socket.IO attachment
packages/shared             Shared Zod schemas and TypeScript types
docs                        Engineering and architecture documents
```

## Runtime Boundaries

### Browser

The browser only receives values prefixed with `NEXT_PUBLIC_`. The Supabase secret key, JWT secrets and WhatsApp session encryption key must never enter browser bundles.

### HTTP API

Express creates the HTTP application. Express and Socket.IO share one Node HTTP server so Render can run a single always-on service. The API exposes:

- `GET /health` for liveness.
- `GET /api/v1/health` for readiness and configuration flags.

The readiness response reports configuration state only. It does not prove Supabase connectivity.

### Shared Package

`packages/shared` owns runtime contracts used by more than one application. The first contract is the health response schema. Request validation schemas for CRM and WhatsApp endpoints will be added here when those endpoints exist.

### Supabase

The server uses `@supabase/server`'s lazy admin client, backed by the publishable and secret API keys. It throws a safe configuration error when credentials are missing. The client is never created at import time, so tests and local health checks run without external credentials.

### Socket.IO

Socket.IO is attached to the server with the configured frontend origin. No application events, authentication middleware or rooms exist yet. Those belong to a later real-time milestone.

## Planned Module Boundaries

```text
apps/server/src/modules/auth
apps/server/src/modules/users
apps/server/src/modules/whatsapp
apps/server/src/modules/conversations
apps/server/src/modules/contacts
apps/server/src/modules/leads
apps/server/src/modules/tasks
apps/server/src/modules/notifications
apps/server/src/modules/audit
apps/server/src/jobs
```

WhatsApp protocol code must stay inside `modules/whatsapp`; CRM use cases consume events through application services rather than importing Baileys directly.

## Security Baseline

Implemented:

- Server-side environment validation.
- Safe CORS configuration.
- Helmet security headers.
- JSON body size limit.
- No Supabase secret key in browser code.
- Shared response validation.

Planned:

- Authentication and refresh-token rotation.
- Server-side role checks.
- Rate limiting.
- CSRF strategy for cookie-backed sessions.
- Audit logging.
- Row-level security policies.
- WhatsApp session encryption.

HTTPS is expected to terminate at Render. Local HTTP is for development only.
