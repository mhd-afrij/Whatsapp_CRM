# Open Decisions

The short project proposal fixes the approved stack. The following decisions are not specified there and require approval before the affected milestone.

| Decision | Proposed Solution | Status | Impact |
|---|---|---|---|
| Backend HTTP framework | Express 5 with TypeScript | Proposed; foundation uses it | Low; route modules can be reused with another framework |
| Monorepo tooling | npm workspaces, no extra build orchestrator | Proposed; foundation uses it | Low; proposal already requires npm |
| API style | REST under `/api/v1` | Proposed | Medium; affects clients and documentation |
| Database access | Direct `@supabase/supabase-js` server client, with SQL views/RPC for complex queries | Proposed | Medium; ORM can be introduced later |
| Authentication | Supabase Auth for identity, backend JWT verification, RBAC stored in Postgres | Proposed | High; must be approved before auth milestone |
| Refresh-token strategy | Short-lived access token plus rotating refresh token in an HttpOnly, Secure, SameSite cookie | Proposed | High; must be approved before auth milestone |
| WhatsApp session encryption | AES-256-GCM using `WHATSAPP_SESSION_ENCRYPTION_KEY`; key version stored with ciphertext | Proposed | High; must be approved before WhatsApp milestone |
| Background processing | Database-backed outbox plus an in-process worker, split into a Render worker if load requires it | Proposed | Medium; avoids adding a queue provider not in the proposal |
| Media storage | Private Supabase Storage bucket with short-lived signed URLs | Proposed | Medium; bucket policy must be verified with credentials |
| Frontend/API authentication transport | HttpOnly cookies rather than localStorage | Proposed | High; must be approved before auth milestone |
| License | To be determined by the repository owner | Open | Low |

## Approval Rule

An item marked proposed may be used for scaffolding, but the relevant feature milestone must not be declared complete until the owner approves the decision or an alternative.
