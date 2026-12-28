export const PERMISSIONS = [
  // User & Role Administration
  "users.read",
  "users.invite",
  "users.update",
  "users.suspend",
  "users.delete",
  "users.force_logout",
  "roles.read",
  "roles.manage",
  "teams.read",
  "teams.manage",

  // Organization Management
  "org.read",
  "org.manage",
  "org.members.manage",

  // Shared Inbox & Conversations
  "inbox.view_assigned",
  "inbox.view_all",
  "inbox.claim",
  "inbox.assign",
  "inbox.manage",
  "inbox.supervise",

  // WhatsApp Accounts & Messaging
  "whatsapp.accounts.view",
  "whatsapp.accounts.manage",
  "whatsapp.messages.send",

  // CRM Leads & Contacts
  "crm.lead.view",
  "crm.lead.edit",
  "crm.lead.manage",
  "crm.contact.view",
  "crm.contact.manage",

  // Collaboration (Notes, Tasks, Tags)
  "collab.notes.view",
  "collab.notes.manage",
  "collab.tasks.view",
  "collab.tasks.manage",
  "collab.tags.view",
  "collab.tags.manage",

  // Media
  "media.view",
  "media.upload",
  "media.retry",

  // Audit, Search, Analytics, Billing & Settings
  "audit.view",
  "search.view",
  "analytics.view",
  "analytics.export",
  "settings.view",
  "settings.manage",
  "billing.view",
  "billing.manage",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export interface PermissionMetadata {
  key: Permission;
  area:
    | "Inbox"
    | "Contacts"
    | "Leads & Pipeline"
    | "Tasks"
    | "Analytics"
    | "Team"
    | "Settings"
    | "WhatsApp Connection"
    | "Audit Logs"
    | "Billing";
  label: string;
}

export const PERMISSION_MATRIX: PermissionMetadata[] = [
  { key: "inbox.view_assigned", area: "Inbox", label: "View assigned chats" },
  { key: "inbox.view_all", area: "Inbox", label: "View all workspace chats" },
  { key: "inbox.claim", area: "Inbox", label: "Claim unassigned chats" },
  { key: "inbox.assign", area: "Inbox", label: "Assign chats to agents" },
  { key: "inbox.manage", area: "Inbox", label: "Manage inbox status & notes" },
  { key: "inbox.supervise", area: "Inbox", label: "Supervise & transfer team chats" },
  { key: "media.view", area: "Inbox", label: "View media & voice notes" },
  { key: "media.upload", area: "Inbox", label: "Upload & send media" },
  { key: "media.retry", area: "Inbox", label: "Retry failed media sync" },

  { key: "crm.contact.view", area: "Contacts", label: "View contacts" },
  { key: "crm.contact.manage", area: "Contacts", label: "Create, edit & delete contacts" },
  { key: "collab.tags.view", area: "Contacts", label: "View tags & segments" },
  { key: "collab.tags.manage", area: "Contacts", label: "Manage tags & segments" },

  { key: "crm.lead.view", area: "Leads & Pipeline", label: "View leads & pipeline" },
  { key: "crm.lead.edit", area: "Leads & Pipeline", label: "Create & move leads" },
  { key: "crm.lead.manage", area: "Leads & Pipeline", label: "Manage pipelines & custom fields" },

  { key: "collab.tasks.view", area: "Tasks", label: "View tasks & follow-ups" },
  { key: "collab.tasks.manage", area: "Tasks", label: "Create & complete tasks" },
  { key: "collab.notes.view", area: "Tasks", label: "View internal notes" },
  { key: "collab.notes.manage", area: "Tasks", label: "Add internal notes" },

  { key: "analytics.view", area: "Analytics", label: "View analytics & reports" },
  { key: "analytics.export", area: "Analytics", label: "Export team & analytics reports" },
  { key: "search.view", area: "Analytics", label: "Use global workspace search" },

  { key: "users.read", area: "Team", label: "View team members" },
  { key: "users.invite", area: "Team", label: "Invite & create team members" },
  { key: "users.update", area: "Team", label: "Edit member roles & profiles" },
  { key: "users.suspend", area: "Team", label: "Deactivate & reactivate members" },
  { key: "users.delete", area: "Team", label: "Remove team members" },
  { key: "users.force_logout", area: "Team", label: "Force sign-out sessions" },
  { key: "roles.read", area: "Team", label: "View roles & permissions" },
  { key: "roles.manage", area: "Team", label: "Create, edit & delete custom roles" },
  { key: "teams.read", area: "Team", label: "View teams & departments" },
  { key: "teams.manage", area: "Team", label: "Create, edit & delete teams & shifts" },

  { key: "org.read", area: "Settings", label: "View organization profile" },
  { key: "org.manage", area: "Settings", label: "Manage organization & danger zone" },
  { key: "org.members.manage", area: "Settings", label: "Manage organization memberships" },
  { key: "settings.view", area: "Settings", label: "View workspace settings" },
  { key: "settings.manage", area: "Settings", label: "Edit workspace & security settings" },

  { key: "whatsapp.accounts.view", area: "WhatsApp Connection", label: "View WhatsApp connections" },
  { key: "whatsapp.accounts.manage", area: "WhatsApp Connection", label: "Manage WhatsApp tokens & accounts" },
  { key: "whatsapp.messages.send", area: "WhatsApp Connection", label: "Send WhatsApp & test messages" },

  { key: "audit.view", area: "Audit Logs", label: "View & export audit logs" },

  { key: "billing.view", area: "Billing", label: "View plan, usage & invoices" },
  { key: "billing.manage", area: "Billing", label: "Manage billing & subscription" },
];

export interface SystemRole {
  slug: string;
  name: string;
  permissions: Permission[];
}

const VIEWER_PERMISSIONS: Permission[] = [
  "org.read",
  "inbox.view_assigned",
  "whatsapp.accounts.view",
  "crm.lead.view",
  "crm.contact.view",
  "collab.notes.view",
  "collab.tasks.view",
  "collab.tags.view",
  "media.view",
  "analytics.view",
  "search.view",
  "settings.view",
];

const AGENT_PERMISSIONS: Permission[] = [
  ...VIEWER_PERMISSIONS,
  "inbox.claim",
  "whatsapp.messages.send",
  "crm.lead.edit",
  "crm.contact.manage",
  "collab.notes.manage",
  "collab.tasks.manage",
  "media.upload",
];

const TEAM_LEAD_PERMISSIONS: Permission[] = [
  ...AGENT_PERMISSIONS,
  "users.read",
  "roles.read",
  "teams.read",
  "inbox.view_all",
  "inbox.assign",
  "inbox.manage",
  "whatsapp.accounts.manage",
  "crm.lead.manage",
  "collab.tags.manage",
  "media.retry",
  "audit.view",
];

const SUPERVISOR_PERMISSIONS: Permission[] = [
  ...TEAM_LEAD_PERMISSIONS,
  "teams.manage",
  "inbox.supervise",
  "analytics.export",
];

export const SYSTEM_ROLES: SystemRole[] = [
  { slug: "owner", name: "Owner", permissions: [...PERMISSIONS] },
  {
    slug: "administrator",
    name: "Administrator",
    permissions: [...PERMISSIONS],
  },
  {
    slug: "supervisor",
    name: "Supervisor",
    permissions: SUPERVISOR_PERMISSIONS,
  },
  {
    slug: "team_lead",
    name: "Team Lead",
    permissions: TEAM_LEAD_PERMISSIONS,
  },
  { slug: "agent", name: "Agent", permissions: AGENT_PERMISSIONS },
  { slug: "viewer", name: "Viewer", permissions: VIEWER_PERMISSIONS },
];

export function isPermission(value: string): value is Permission {
  return (PERMISSIONS as readonly string[]).includes(value);
}
