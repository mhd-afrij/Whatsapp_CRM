# Engineering Workflow

This document captures the implementation rules for the project. The short project proposal in `docs/PROJECT_PROPOSAL.md` is the source of truth for the approved stack.

## For Every Milestone

1. Inspect the existing repository before making changes.
2. Review the relevant project documents.
3. Confirm the milestone requirements and acceptance criteria.
4. Propose the implementation plan.
5. Implement the smallest complete vertical slice.
6. Add or update tests.
7. Run linting, type checks and relevant tests.
8. Update documentation and environment examples.
9. Report completed work, outstanding issues and validation results.

## Architecture Rules

- Keep the Next.js application separate from the Node.js backend.
- Organize backend functionality into independent modules.
- Keep WhatsApp protocol operations inside a dedicated service/module.
- Keep CRM business logic separate from WhatsApp connection logic.
- Use Supabase for the database and object storage.
- Use Socket.IO for real-time updates.
- Validate all incoming API data.
- Enforce authentication and authorization on protected operations.
- Use secure session handling and encrypt sensitive WhatsApp session material.
- Make message processing resilient to duplicate events and temporary disconnections.
- Use asynchronous processing for media and other long-running tasks where appropriate.
- Never expose service-role or secret credentials or private secrets to the browser.

## Security Rules

- Hash passwords using a modern password-hashing algorithm.
- Use short-lived access tokens and secure refresh-token handling.
- Apply role-based access control on the server.
- Validate and sanitize user input.
- Apply rate limiting to authentication and sensitive endpoints.
- Configure secure CORS, HTTPS and security headers.
- Protect against common web vulnerabilities.
- Keep secrets in environment variables or a managed secret store.
- Do not log passwords, tokens, QR credentials or session secrets.
- Maintain an audit trail for important data-changing actions.

## Truthful Status Reporting

Clearly distinguish:

- Implemented
- Configured but not verified
- Requires external credentials
- Not implemented
- Blocked by an unresolved decision

Never claim that a service is connected, deployed or tested unless that has actually been verified.

## WhatsApp Constraint

Baileys uses an unofficial WhatsApp Web integration. Connections may disconnect, change behavior or be restricted. Do not promise uninterrupted connectivity or guaranteed account safety. Use a separate test WhatsApp account for staging and mock the WhatsApp integration in automated tests.
