# Local Development

## Prerequisites

- Node.js 20.9 or newer (LTS recommended)
- npm
- Git
- Supabase project only when testing database or storage work

## Setup

```bash
git clone https://github.com/mhd-afrij/Whatsapp_CRM.git
cd Whatsapp_CRM
npm install
cp .env.example .env
npm run dev
```

`npm run dev` builds the shared package and starts both applications:

- Web: `http://localhost:3000`
- API: `http://localhost:4000`

## Health Checks

```bash
curl http://localhost:4000/health
curl http://localhost:4000/api/v1/health
```

The readiness endpoint reports configuration flags only. It is not proof that Supabase is reachable.

## Commands

| Command | Purpose |
|---|---|
| `npm run dev` | Run web and API together |
| `npm run dev:web` | Run Next.js only |
| `npm run dev:server` | Run the API only |
| `npm run build` | Build shared, server and web packages |
| `npm run lint` | Run workspace linters |
| `npm run typecheck` | Run TypeScript checks |
| `npm test` | Run Jest and React Testing Library tests |
| `npm run test:e2e` | Run Playwright tests after installing browsers |

## Playwright

Install the Chromium browser once:

```bash
npx playwright install chromium
```

The Playwright configuration starts the Next.js dev server automatically.

## Troubleshooting

- If the API reports invalid environment configuration, check the named keys in the startup error. Secret values are not printed.
- If Supabase endpoints are used before credentials are set, the server throws a configuration error instead of silently using a placeholder client.
- If Next.js ignores repository-level variables, create `apps/web/.env.local` for browser-safe overrides.
