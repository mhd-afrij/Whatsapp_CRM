# Framework Standardization

- **UI System:** Standardized on Tailwind CSS v4 (`@tailwindcss/postcss`), `shadcn/ui` (`@base-ui/react` + `class-variance-authority` + `cn`), and `lucide-react` icons.
- **Charts:** Standardized on `recharts`.
- **Realtime:** Standardized on `socket.io` (backend) and `socket.io-client` (frontend).
- **Validation & Security:** Standardized on `zod` schemas in `@whatsapp-crm/shared`, `@node-rs/argon2` for password hashing, `csrf-csrf` + Origin checks for CSRF, and `express-rate-limit` for rate limiting.
- **WhatsApp:** Standardized on multi-account `whatsapp.manager.ts` + `whatsapp-multi.routes.ts` (removed legacy single-account `whatsapp.{provider,routes,service}.ts`).
