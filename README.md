# WhatsApp CRM & Team Collaboration Platform

A web-based CRM and shared team inbox built around WhatsApp connectivity.

The short proposal is the source of truth for the approved stack. See [`docs/PROJECT_PROPOSAL.md`](docs/PROJECT_PROPOSAL.md).

## Technology Stack

| Component | Technology |
|---|---|
| Frontend | Next.js, TypeScript |
| UI | Tailwind CSS, Shadcn UI |
| Backend | Node.js, TypeScript |
| WhatsApp | Baileys |
| Database | Supabase |
| File storage | Supabase Storage |
| Real-time | Socket.IO |
| Hosting | Render |
| Tests | Jest, Supertest, React Testing Library, Playwright |
| CI/CD | GitHub Actions |

## Project Structure

```text
apps/web              Next.js application
apps/server           Node.js API and future WhatsApp integration
packages/shared       Shared types and runtime validation
docs                  Engineering, architecture and setup documents
.github/workflows     GitHub Actions checks
```

## Prerequisites

- Node.js 24.9 or newer
- npm
- Git
- A Supabase project for hosted database and storage services

## Installation

```bash
git clone https://github.com/mhd-afrij/Whatsapp_CRM.git
cd Whatsapp_CRM
npm install
cp .env.example .env
```

Add the required values to `.env`. Do not commit this file.

## Environment Configuration

The canonical template is [`.env.example`](.env.example):

- Application: `NODE_ENV`, `APP_NAME`, `WEB_URL`, `API_URL`, `PORT`
- Supabase: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `SUPABASE_JWKS_URL`, `SUPABASE_DB_URL`
- Authentication: `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `JWT_ACCESS_EXPIRES_IN`, `JWT_REFRESH_EXPIRES_IN`
- WhatsApp: `WHATSAPP_SESSION_ENCRYPTION_KEY`
- Real-time: `SOCKET_IO_CORS_ORIGIN`
- Monitoring: `SENTRY_DSN`

Use private server-side values for privileged credentials. Never expose the Supabase secret key or signing secrets to frontend code.

## Development

```bash
npm run dev
```

Expected local services:

- Frontend: `http://localhost:3000`
- Backend: `http://localhost:4000`
- Liveness: `http://localhost:4000/health`
- Readiness: `http://localhost:4000/api/v1/health`

See [`docs/LOCAL_DEVELOPMENT.md`](docs/LOCAL_DEVELOPMENT.md) for commands and troubleshooting.

## Testing

```bash
npm run lint
npm run typecheck
npm test
```

Playwright is configured but browser installation is required:

```bash
npx playwright install chromium
npm run test:e2e
```

## Continuous Integration

GitHub Actions runs `npm ci`, linting, type checks, unit tests and the production build on pushes and pull requests. See [`.github/workflows/ci.yml`](.github/workflows/ci.yml).

## Deployment

The proposal specifies:

- Render for the always-on backend
- Render for the frontend
- Supabase for database and storage
- GitHub Actions for automated checks and deployment workflow

Deployment configuration and live verification are not implemented yet. Production credentials must be configured through the hosting provider's environment settings.

## Security and WhatsApp Integration

The WhatsApp connection will use Baileys, an unofficial linked-device integration. Disconnections and protocol changes are possible. Use a separate test number in staging, avoid bulk/broadcast messaging, and never store session credentials in source control.

Security baseline currently implemented:

- Server-side environment validation without printing secret values
- Helmet security headers
- Restricted CORS origin
- JSON body size limit
- Service-role client kept server-only
- Shared response schemas

Not implemented yet: authentication, RBAC, rate limiting, audit logging, database RLS policies and WhatsApp session encryption. See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## Supabase

Setup instructions and the verification checklist are in [`docs/SUPABASE.md`](docs/SUPABASE.md). The live project is reachable and its publishable key and JWKS endpoint are verified. The secret key is not configured yet, so database and storage access remain unverified.

## Open Decisions

Decisions not fixed by the proposal are tracked in [`docs/OPEN_DECISIONS.md`](docs/OPEN_DECISIONS.md). The backend framework (Express), REST API style, authentication strategy and WhatsApp session encryption proposal require approval before their feature milestones are declared complete.

## Project Status

| Area | Status |
|---|---|
| Monorepo structure | Implemented |
| Next.js frontend | Implemented |
| Tailwind CSS and Shadcn UI | Implemented |
| Node.js API starter | Implemented |
| Health checks | Implemented and tested |
| Shared validation package | Implemented |
| Supabase client configuration | Configured; live project verified with publishable key and JWKS; secret key not set |
| Socket.IO server attachment | Configured but not verified |
| Environment template | Implemented |
| Jest, Supertest and React Testing Library | Implemented; passing locally |
| Playwright | Implemented; passing locally in Chromium |
| GitHub Actions | Implemented; CI passing on `develop` |
| Supabase database and storage | Requires external credentials |
| Authentication and RBAC | Not implemented |
| WhatsApp/Baileys integration | Not implemented; requires a test account and approval of session encryption |
| CRM features | Not implemented |
| Render deployment | Not implemented |
| License | To be determined |

## Documentation

- [`docs/PROJECT_PROPOSAL.md`](docs/PROJECT_PROPOSAL.md)
- [`docs/ENGINEERING_PROMPT.md`](docs/ENGINEERING_PROMPT.md)
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)
- [`docs/OPEN_DECISIONS.md`](docs/OPEN_DECISIONS.md)
- [`docs/SUPABASE.md`](docs/SUPABASE.md)
- [`docs/LOCAL_DEVELOPMENT.md`](docs/LOCAL_DEVELOPMENT.md)

## License

To be determined.
