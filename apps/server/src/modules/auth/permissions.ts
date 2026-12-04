export const PERMISSIONS = [
  "users.read",
  "users.invite",
  "users.update",
  "users.suspend",
  "users.delete",
  "users.force_logout",
  "roles.read",
  "roles.manage",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export interface SystemRole {
  slug: string;
  name: string;
  permissions: Permission[];
}

export const SYSTEM_ROLES: SystemRole[] = [
  { slug: "owner", name: "Owner", permissions: [...PERMISSIONS] },
  { slug: "administrator", name: "Administrator", permissions: [...PERMISSIONS] },
  {
    slug: "team_lead",
    name: "Team Lead",
    permissions: ["users.read", "roles.read"],
  },
  { slug: "agent", name: "Agent", permissions: [] },
];

export function isPermission(value: string): value is Permission {
  return (PERMISSIONS as readonly string[]).includes(value);
}
