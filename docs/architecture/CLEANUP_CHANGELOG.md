# Cleanup Changelog

1. Created cleanup branch `refactor/repository-cleanup`.
2. Removed 13 unreferenced frontend components (including `components/layout/sidebar.tsx` with 3 unused-import warnings and legacy `OverviewSidebar`/`OverviewTopbar`/`StatCards` mock components).
3. Removed 13 unreferenced backend files (legacy unmounted routes/services and old single-account WhatsApp files; retained `media.service.ts` used by `whatsapp-multi.routes.ts`).
4. Removed `supabase/migrations/001_crm_schema.sql.bak` and empty `.gitkeep` scaffold directories.
5. Uninstalled unused `@tailwindcss/turbopack` from `@whatsapp-crm/web`.
6. Removed unused `FieldError` import in `frontend/components/settings/WhatsAppAndTemplatesSections.tsx`.
