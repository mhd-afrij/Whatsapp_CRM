# Deployment Guide (Render + GitHub Actions + Supabase)

This project deploys as two separate persistent **Render Web Services** from the repository root (npm workspaces monorepo). **Vercel is not used.**

## 1. Architecture Overview
- **Frontend (`frontend/`, `@whatsapp-crm/web`):** Next.js Web Service on Render.
- **Backend (`backend/`, `@whatsapp-crm/server`):** Persistent Node.js + Express + Socket.IO + WhatsApp (Baileys) Web Service on Render. **Run exactly one instance** (see `docs/WHATSAPP.md`).
- **Database:** Supabase PostgreSQL (`supabase/migrations/001_crm_schema.sql`, then `002_whatsapp_baileys.sql`).

## 2. Render Service Configuration

### Frontend Service
- **Provider:** Render Web Service
- **Branch:** `main`
- **Root Directory:** *(leave blank / repository root)*
- **Runtime:** Node (`>=24.9.0`)
- **Build Command:**
  `npm ci && npm run build:shared && npm run build -w @whatsapp-crm/web`
- **Start Command:**
  `npm run start -w @whatsapp-crm/web`
- **Auto-Deploy:** `Off` (triggered by GitHub Actions after CI passes)

### Backend Service (Persistent)
- **Provider:** Render Web Service *(must remain a persistent Web Service for WhatsApp & Socket.IO)*
- **Branch:** `main`
- **Root Directory:** *(leave blank / repository root)*
- **Runtime:** Node (`>=24.9.0`)
- **Build Command:**
  `npm ci && npm run build:shared && npm run build -w @whatsapp-crm/server`
- **Start Command:**
  `npm run start -w @whatsapp-crm/server`
- **Health Check Path:** `/health` (liveness) / `/api/v1/health` (readiness)
- **Auto-Deploy:** `Off` (triggered by GitHub Actions after CI passes)

## 3. Environment Variables

### Frontend (Browser-Safe Public Variables Only)
- `NEXT_PUBLIC_API_URL` — Public URL of the Render Backend service
- `NEXT_PUBLIC_SUPABASE_URL` — Supabase project URL
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` — Supabase anon/publishable key

*(Never place `SUPABASE_SECRET_KEY` or JWT secrets in frontend variables.)*

### Backend
- `NODE_ENV=production`
- `APP_NAME=WhatsApp CRM`
- `WEB_URL` — Public URL of the Render Frontend service
- `API_URL` — Public URL of the Render Backend service
- `PORT` — Provided automatically by Render
- `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `SUPABASE_JWKS_URL`, `SUPABASE_DB_URL`
- `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`
- `WHATSAPP_SESSION_ENCRYPTION_KEY` — 64 hexadecimal characters (32 bytes). Generate with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. Required; the backend refuses to start in production without it.
- `SOCKET_IO_CORS_ORIGIN` — Public URL of the Render Frontend service

WhatsApp sessions are stored encrypted in Supabase, so `SUPABASE_URL` and `SUPABASE_SECRET_KEY` are also required in production. Keep the backend scaled to **one** instance: no horizontal scaling or rolling overlap, or two servers will fight over the same WhatsApp sessions.

## 4. GitHub Actions & Secrets Setup
1. In Render Dashboard → Service → **Settings** → **Deploy Hook**, copy the deploy hook URLs for both services.
2. In GitHub Repository → **Settings** → **Secrets and variables** → **Actions**, add:
   - `RENDER_DEPLOY_HOOK_WEB`
   - `RENDER_DEPLOY_HOOK_API`
3. `.github/workflows/ci.yml` runs on `push` and `pull_request` to `main` and `develop`.
4. `.github/workflows/deploy-render.yml` runs only when `CI` completes with `success` on a `push` to `main`.
