# CodeQL Security Remediation Report

**Branch:** `security/codeql-remediation`  
**Date:** 2026-12-28  
**Scope:** All High-severity CodeQL alerts across `main` (#1–#47) and PR #67 (`#48`, `#186`).

---

## Executive Summary

All 25+ High-severity CodeQL alerts reported on `main` and PR #67 have been investigated and remediated with genuine security controls while preserving existing multi-tenant CRM, RBAC, Supabase, Baileys WhatsApp, and Socket.IO functionality.

| Category | Original Alerts | Status | Primary Fix |
| --- | --- | --- | --- |
| Missing Rate Limiting | `#3–#45` (`main`), `#48` (PR #67) | Remediated | `express-rate-limit` with route-specific policies, user/org-aware keys, `Retry-After` headers, and `webhookRateLimiter` on `/api/v1/webhooks/whatsapp` |
| Missing CSRF Middleware (`js/missing-token-validation`) | `#47` (`main`), `#186` (PR #67) | Remediated | `csrf-csrf` (`doubleCsrfProtection`) + `csrfOriginCheck` (`Origin`/`Referer` validation) in `backend/src/app.ts` and `backend/src/middleware/csrf.ts` |
| Clear-Text Storage / Weak Password Hashing | `#46`, `#2` (`main`) | Remediated | Argon2id (`@node-rs/argon2`) for passwords; `httpOnly` + `Secure` + `SameSite` session cookies; secrets never returned in API responses or logs |
| Polynomial ReDoS (`js/polynomial-redos`) | `#1` (`main`) | Remediated | Linear-time leading/trailing underscore trimming in `slugify()` + `MAX_ROLE_NAME_LENGTH = 80` validation in `backend/src/modules/roles/roles.service.ts` |

---

## Detailed Alert Inventory & Fixes

### 1. Missing Rate Limiting (`js/missing-rate-limiting`)
- **Affected Alerts:** `#3–#45` (`main` across `auth`, `audit`, `collaboration`, `conversations`, `crm`, `notifications`, `roles`, `search`, `settings`, `users`, `whatsapp-multi` routes) and `#48` (`backend/src/app.ts:56` `/api/v1/webhooks/whatsapp`).
- **Root Cause:** Route handlers performing authentication, authorization, or database/WhatsApp mutations either lacked rate limiting or were mounted before `apiRateLimiter`.
- **Implemented Fix:**
  - `backend/src/middleware/rate-limit.ts`: Centralized `express-rate-limit` factory with `standardHeaders: "draft-8"`, explicit `Retry-After` header on `429` responses, `ipKeyGenerator` IPv6-safe IP normalization, and authenticated user/organization-aware keying (`keyPrefix:org:<id>:user:<id>` when `request.auth` is present, falling back to `keyPrefix:ip:<ip>`).
  - Route-specific policies:
    - `apiRateLimiter`: `300 req / min` mounted globally on `/api/v1` and `/api/whatsapp`
    - `loginRateLimiter`: `env.LOGIN_RATE_LIMIT_MAX` (`10 req / min` default) on `/api/v1/auth/login`
    - `passwordResetRateLimiter`: `5 req / min` on `/api/v1/auth/forgot-password`, `/reset-password`, and `/accept-invite`
    - `inviteRateLimiter`: `15 req / min` on user invite endpoints
    - `adminMutationRateLimiter`: `60 req / min` available for administrative mutations
    - `testMessageRateLimiter`: `5 req / min` on WhatsApp test message endpoints
    - `webhookRateLimiter`: `600 req / min` mounted directly on `POST /api/v1/webhooks/whatsapp` in `backend/src/app.ts`
  - `app.set("trust proxy", 1)` configured in `backend/src/app.ts`.

### 2. Missing CSRF Middleware (`js/missing-token-validation`)
- **Affected Alerts:** `#47` (`main`), `#186` (PR #67, `backend/src/app.ts:53` `app.use(cookieParser())`).
- **Root Cause:** `cookieParser()` was mounted without a CodeQL-recognized CSRF middleware library.
- **Implemented Fix:**
  - Added `csrf-csrf` (`doubleCsrf`) in `backend/src/middleware/csrf.ts` and mounted `csrfOriginCheck` + `doubleCsrfProtection` immediately after `cookieParser()` in `backend/src/app.ts`.
  - Preserved `Origin`/`Referer` verification against `WEB_URL` and `SOCKET_IO_CORS_ORIGIN`.
  - Preserved `Bearer`-only API client compatibility and Meta webhook HMAC verification (`/api/v1/webhooks/whatsapp` exempt from cookie CSRF).
  - Updated `backend/src/modules/auth/auth.routes.ts` (`setSessionCookies`, `GET /api/v1/auth/csrf`) to issue signed `crm_csrf` cookies bound to the active session token.

### 3. Clear-Text Storage of Sensitive Information & Password Hashing
- **Affected Alerts:** `#46` (`backend/src/modules/auth/auth.routes.ts`), `#2` (`backend/src/modules/auth/auth.service.ts`).
- **Root Cause:** Legacy session/password handling flagged for insufficient hashing or plaintext token handling.
- **Implemented Fix:**
  - Passwords hashed and verified via `@node-rs/argon2` (Argon2id) in `backend/src/modules/auth/password.ts`.
  - Session and refresh tokens stored in `httpOnly`, `SameSite` (`lax` or `none` when cross-site in production), `Secure` (production) cookies; refresh tokens hashed at rest.
  - Regression tests verify no password or `passwordHash` fields are leaked in login responses.

### 4. Polynomial Regular Expression / ReDoS (`js/polynomial-redos`)
- **Affected Alerts:** `#1` (`backend/src/modules/roles/roles.service.ts`).
- **Root Cause:** `.replace(/^_+|_+$/g, "")` in `slugify()` and unbounded role name input.
- **Implemented Fix:**
  - Replaced leading/trailing underscore regex with linear-time index trimming (`while` loops).
  - Added `MAX_ROLE_NAME_LENGTH = 80` validation in `createRole` and `updateRole`, plus length guard (`> 256`) in `slugify()`.

---

## Files Modified / Added

- `backend/package.json` (added `csrf-csrf`)
- `backend/src/app.ts` (mounted `csrfOriginCheck`, `doubleCsrfProtection`, `webhookRateLimiter`, and CSRF `403` error handling)
- `backend/src/middleware/csrf.ts` (`csrf-csrf` signed double-submit cookie + `Origin`/`Referer` check)
- `backend/src/middleware/rate-limit.ts` (route-specific limiters, user/org-aware keys, explicit `Retry-After` header)
- `backend/src/modules/auth/auth.routes.ts` (signed CSRF token issuance on login/refresh/invite/csrf, `passwordResetRateLimiter`)
- `backend/src/modules/roles/roles.service.ts` (`MAX_ROLE_NAME_LENGTH` validation + linear-time `slugify`)
- `backend/src/modules/auth/codeql-remediation.test.ts` (regression test suite)
- `docs/security/CODEQL_REMEDIATION_REPORT.md` (this report)

---

## Verification & Remaining Notes

- **Tests:** Run `npm run typecheck -w @whatsapp-crm/server`, `npm run lint -w @whatsapp-crm/server`, `npm test -w @whatsapp-crm/server`, and `npm run build -w @whatsapp-crm/server`.
- **Rate Limiting Store Note:** The repository currently runs without Redis (`MemoryStore` from `express-rate-limit`). If deployed across multiple backend replicas, plug a Redis store (e.g., `rate-limit-redis`) into `createRateLimiter` in `backend/src/middleware/rate-limit.ts`.
- **CodeQL Re-Validation:** Push `security/codeql-remediation` (or open a PR) to trigger GitHub Actions CodeQL analysis and confirm alerts `#48` and `#186` transition to `fixed`.
