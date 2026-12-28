# Dependency Audit

## Removed Packages
- `@tailwindcss/turbopack` (`frontend/package.json`): Unused; Tailwind v4 runs via `@tailwindcss/postcss` in `frontend/postcss.config.mjs`.

## Retained Production & Dev Dependencies (Verified Active)
- **Root:** `concurrently`, `typescript` (`5.9.3` override).
- **Frontend (`@whatsapp-crm/web`):** `next`, `react`, `react-dom`, `@base-ui/react`, `class-variance-authority`, `cn` (used by `lib/utils.ts` & `components/ui/button.tsx`), `lucide-react`, `qrcode`, `recharts`, `shadcn`, `socket.io-client`, `tw-animate-css`, `@tailwindcss/postcss`, `tailwindcss`, `eslint`, `eslint-config-next`, `jest`, `jest-environment-jsdom`, `@testing-library/*`, `@playwright/test`.
- **Backend (`@whatsapp-crm/server`):** `express`, `cors`, `helmet`, `cookie-parser`, `csrf-csrf`, `express-rate-limit`, `dotenv`, `zod`, `@node-rs/argon2`, `jose`, `@supabase/supabase-js`, `@supabase/server`, `pg`, `socket.io`, `@whiskeysockets/baileys`, `jest`, `supertest`, `ts-jest`, `tsx`.

## Flagged for Optional Review
- `@astryxdesign/core`, `@astryxdesign/theme-neutral`, `@astryxdesign/cli`, `@stylexjs/stylex`, `frontend/astryx.config.mjs`, `frontend/theme.template.ts`: Referenced by `frontend/AGENTS.md` as design-system scaffolding; retained for team review.
