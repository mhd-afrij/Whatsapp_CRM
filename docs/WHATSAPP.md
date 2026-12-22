# WhatsApp (Baileys) Operations

The WhatsApp channel uses [`@whiskeysockets/baileys`](https://github.com/WhiskeySockets/Baileys) directly. There is no `whatsapp-web.js`, no second login, and no public WhatsApp router: every HTTP endpoint lives under `/api/whatsapp` and requires the normal CRM session.

## Architecture

- `backend/src/modules/whatsapp/whatsapp.manager.ts` owns one Baileys socket per account, behind a per-account async lock. Connect, disconnect, unlink, delete and startup restore are serialized per account; one account failing does not stop the others.
- `whatsapp.auth-store.ts` persists the full auth state (`creds` + all Signal keys) through Baileys `BufferJSON`, encrypted with AES-256-GCM (`v1:<iv>:<tag>:<ciphertext>`).
- `whatsapp.repository.ts` is the only storage layer. With Supabase configured it uses the `whatsapp_*` tables; in development/tests it falls back to memory. In production an in-memory fallback is refused.
- `backend/src/realtime/whatsapp-bridge.ts` forwards manager events to the owner's Socket.IO room (`user:<id>`). The user id always comes from the verified token; client-supplied ids are ignored.
- Frontend: `frontend/app/whatsapp/page.tsx` is socket-first, with a 15 second REST fallback only while the socket is disconnected.

## Environment

| Variable | Required | Notes |
| --- | --- | --- |
| `WHATSAPP_SESSION_ENCRYPTION_KEY` | production | Exactly 64 hex characters (32 bytes). |
| `SUPABASE_URL` | production | Session/message persistence. |
| `SUPABASE_PUBLISHABLE_KEY` | production | Used by `isSupabaseAdminConfigured()`. |
| `SUPABASE_SECRET_KEY` | production | Server-only key. Never expose to the frontend. |
| `SOCKET_IO_CORS_ORIGIN` | yes | Frontend origin allowed to open the socket. |

Generate a key with:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Startup fails fast when `NODE_ENV=production` and the key is missing/malformed or Supabase is not configured. Development uses a hashed fallback key and logs a warning — never use that setup for real sessions.

## Database

Apply `supabase/migrations/002_whatsapp_baileys.sql` after `001_crm_schema.sql`. It creates `whatsapp_accounts`, `whatsapp_sessions`, `whatsapp_chats`, `whatsapp_messages` and enables RLS on them. The backend talks to them with the service key and enforces `user_id` ownership on every read/write.

`whatsapp_events` and `whatsapp_outbox` still exist from that migration but are unused: the old Meta webhook and outbox were removed because nothing consumed them.

Message dedupe relies on `unique (account_id, message_id)`; chats on `unique (account_id, remote_jid)`. Outbound messages are inserted immediately with a temporary `local:<uuid>` id and a `sending` status, then updated to the provider id and `sent` (or `failed`).

## Session lifecycle

- **Connect** → `CONNECTING` → QR (`QR_REQUIRED`, 60 s expiry, refreshed on each Baileys QR event) → `CONNECTED`.
- **Restore on boot** → every account except `LOGGED_OUT` is reconnected with bounded concurrency (3) during startup, before the server starts accepting traffic.
- **Disconnect** → flushes pending auth state, keeps the saved session for the next connect.
- **Unlink** → deletes the saved session and status becomes `DISCONNECTED`; a new QR is required.
- **Delete account** → stops the socket, clears the session, removes messages/chats via cascade.
- **`loggedOut` from WhatsApp** → session is cleared and status becomes `LOGGED_OUT`.
- Network drops → exponential backoff, max 5 attempts, then `ERROR`; the session is never deleted.

## Realtime events

Emitted only to the owner room: `whatsapp:connection:status`, `whatsapp:connection:qr`, `whatsapp:connection:error`, `whatsapp:message:received`, `whatsapp:message:sent`, `whatsapp:message:updated`, `whatsapp:chat:updated`, `whatsapp:account:created`, `whatsapp:account:updated`, `whatsapp:account:deleted`, `whatsapp:account:disconnected`. Payloads contain no credentials, keys or QR data beyond the current QR string.

## Backup and key rotation

- Back up the `whatsapp_sessions` rows together with `whatsapp_accounts` using the normal Supabase backup/PITR policy. A session row without its account row is useless (cascade delete).
- **Never lose `WHATSAPP_SESSION_ENCRYPTION_KEY`.** Without it, saved sessions cannot be decrypted and every account must scan a new QR.
- To rotate the key: stop the backend, decrypt each `whatsapp_sessions.encrypted_credentials` with the old key and re-encrypt with the new key (AES-256-GCM, keep `encryption_version = 1`), update the environment variable, then start the backend. Do not run both keys at once.
- Restoring an old database backup with a newer key (or vice versa) has the same effect: sessions become unreadable and re-pairing is required. Messages/chats are unaffected.

## Deployment constraint

Run **one** backend instance per database. There is no distributed lock: two instances would open competing sockets for the same account, fight over QR codes and duplicate receipts. Render rolling deploys with overlap must be avoided, or the app must be scaled to a single instance.

## Known limitations

- **Text only.** Inbound media is recorded as `message_type = "media"` with the caption (if any); files are not downloaded. Outbound sends are text only.
- **Contact linking is best effort.** A chat is linked to an existing `crm_contacts` row when the stored `phone` equals the WhatsApp number digits. Mismatched formatting stays unlinked; no contacts are ever created.
- **Unread counts only grow.** They are incremented for `notify` upserts; there is no "mark chat read" endpoint yet.
- **Receipts are best effort.** `messages.update` status 2/3/4 is stored as `sent`/`delivered`/`read`. A missing receipt leaves `sent`; the UI never claims more than confirmed.
- **No media, reactions or group metadata handling.** Group JIDs are stored as-is and displayed by their numeric prefix.

## Verifying locally

```bash
npm test -w @whatsapp-crm/server
npm run typecheck -w @whatsapp-crm/server
npm run build -w @whatsapp-crm/server
npm test -w @whatsapp-crm/web
npm run build -w @whatsapp-crm/web
```
