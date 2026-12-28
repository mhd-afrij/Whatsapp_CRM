# Folder Structure Report

## Original Structure Issues
- Empty `.gitkeep` scaffold directories in `backend/src/{database,integrations,jobs,modules/*}`, `frontend/{features,services,stores,types,utils,public/*,app/(auth)/*,app/(dashboard)/*}`, `packages/{config,database,ui}`, `docs/*`, and `scripts/`.
- Legacy unmounted backend modules (`collaboration`, `conversations`, `media`, `roles.routes.ts`, `search`, `users.routes.ts`, `whatsapp.{provider,routes,service}.ts`).
- Legacy unreferenced frontend components (`components/layout/sidebar.tsx`, `components/crm/SectionPlaceholder.tsx`, `components/crm/WhatsApp*.tsx`, `components/overview/{LeadScoreRadarChart,OverviewSidebar,OverviewTopbar,PipelineByQuarterChart,StatCards,WeeklyActivityBarChart}.tsx`).
- Backup file `supabase/migrations/001_crm_schema.sql.bak`.

## Standardized Active Structure
- `frontend/app/`: Next.js App Router pages (`(dashboard)/dashboard` redirect, `analytics`, `audit-logs`, `calendar`, `contacts`, `inbox`, `leads`, `login`, `pipeline`, `settings`, `tags`, `tasks`, `team`, `whatsapp`).
- `frontend/components/`: `crm/`, `inbox/`, `overview/`, `pipeline/`, `settings/`, `tasks/`, `ui/`.
- `frontend/hooks/` & `frontend/lib/`: API clients, Socket.IO, phone utilities, stores.
- `backend/src/`: `config/`, `data/`, `db/`, `middleware/`, `modules/{audit,auth,crm,dashboard,health,mail,notifications,roles,settings,team,users,whatsapp}/`, `realtime/`.
- `packages/shared/`: Shared Zod schemas, constants, and TypeScript contracts.
- `supabase/migrations/`: Active numbered SQL migrations only.
