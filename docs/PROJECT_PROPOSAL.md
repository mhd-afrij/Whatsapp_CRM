# Project Proposal

A web-based CRM and shared team inbox built around WhatsApp connectivity.

## Technology Stack

| Component | Technology |
|---|---|
| Frontend | Next.js, TypeScript |
| UI | Tailwind CSS, Shadcn UI |
| Backend | Node.js, TypeScript |
| WhatsApp | Baileys |
| Database | Supabase |
| File storage | Supabase Storage |
| Real-time | Socket.IO |
| Hosting | Render |
| Tests | Jest, Supertest, React Testing Library, Playwright |
| CI/CD | GitHub Actions |

## Project Structure

```text
apps/web        Next.js application
apps/server     Node.js backend and WhatsApp integration
packages/shared Shared types and validation
docs            Engineering and architecture documentation
```

## Product Goal

Create a shared WhatsApp inbox and CRM where authorized team members can manage conversations, customers, leads and team activities from one web application.

## Core Functional Areas

1. Authentication and account management
2. User roles and permissions
3. WhatsApp QR-code linking and connection status
4. Persistent WhatsApp session management
5. Incoming and outgoing messages
6. Shared inbox and conversation assignment
7. Contact and customer management
8. Lead management and sales pipeline
9. Internal notes and team collaboration
10. Tasks and reminders
11. Search, filters and tags
12. Analytics and reporting
13. Audit history
14. Notifications and administration

## Deployment

- Backend: Render, using an always-on service
- Frontend: Render
- Database and file storage: Supabase
- CI/CD: GitHub Actions

## WhatsApp Integration Risk

Baileys uses an unofficial WhatsApp Web integration. Connections may disconnect, change behavior or be restricted. Use a separate test WhatsApp account for staging and mock the integration in automated tests.
