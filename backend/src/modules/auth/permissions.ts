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

  // Audit, Search & Settings
  "audit.view",
  "search.view",
  "settings.view",
  "settings.manage",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export interface SystemRole {
  slug: string;
  name: string;
  permissions: Permission[];
}

const AGENT_PERMISSIONS: Permission[] = [
  "org.read",
  "inbox.view_assigned",
  "inbox.claim",
  "whatsapp.accounts.view",
  "whatsapp.messages.send",
  "crm.lead.view",
  "crm.lead.edit",
  "crm.contact.view",
  "crm.contact.manage",
  "collab.notes.view",
  "collab.notes.manage",
  "collab.tasks.view",
  "collab.tasks.manage",
  "collab.tags.view",
  "media.view",
  "media.upload",
  "search.view",
  "settings.view",
];

const TEAM_LEAD_PERMISSIONS: Permission[] = [
  ...AGENT_PERMISSIONS,
  "users.read",
  "roles.read",
  "inbox.view_all",
  "inbox.assign",
  "inbox.manage",
  "whatsapp.accounts.manage",
  "crm.lead.manage",
  "collab.tags.manage",
  "media.retry",
  "audit.view",
];

export const SYSTEM_ROLES: SystemRole[] = [
  { slug: "owner", name: "Owner", permissions: [...PERMISSIONS] },
  {
    slug: "administrator",
    name: "Administrator",
    permissions: [...PERMISSIONS],
  },
  {
    slug: "team_lead",
    name: "Team Lead",
    permissions: TEAM_LEAD_PERMISSIONS,
  },
  { slug: "agent", name: "Agent", permissions: AGENT_PERMISSIONS },
];

export function isPermission(value: string): value is Permission {
  return (PERMISSIONS as readonly string[]).includes(value);
}
