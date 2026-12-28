"use client";

import { useEffect, useMemo, useState } from "react";
import { Lock, MoreVertical, Plus, Shield } from "lucide-react";
import {
  ConfirmationModal,
  DataTable,
  FormDrawer,
  PageHeader,
  StatusBadge,
} from "@/components/shared/CrmPrimitives";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  settingsApi,
  type PermissionMeta,
  type RoleItem,
} from "@/lib/settings-api";
import {
  inputCls,
  primaryBtnCls,
  secondaryBtnCls,
  SectionErrorBanner,
  SectionSkeleton,
} from "./SettingsShared";

function roleDescription(role: RoleItem): string {
  if (role.slug === "owner") return "Full access to all features and billing";
  if (role.slug === "administrator") return "Manage team, settings and workspace data";
  if (role.slug === "team_lead") return "Supervise inbox, leads and team assignments";
  if (role.slug === "agent") return "Handle conversations & assigned tasks";
  if (role.slug === "viewer") return "View only access across permitted areas";
  return `Custom role (${role.permissions.length} permissions)`;
}

function roleSummaryBadge(role: RoleItem, totalPerms: number) {
  if (role.slug === "owner") return <StatusBadge label="All Permissions" tone="success" />;
  if (role.permissions.length >= totalPerms - 2) return <StatusBadge label="Full Access" tone="info" />;
  if (role.permissions.length <= 12) return <StatusBadge label="Read Only" tone="neutral" />;
  return <StatusBadge label="Limited Access" tone="warning" />;
}

export function PermissionsMatrixSection() {
  const [roles, setRoles] = useState<RoleItem[]>([]);
  const [matrix, setMatrix] = useState<PermissionMeta[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [newRoleName, setNewRoleName] = useState("");
  const [editingRole, setEditingRole] = useState<RoleItem | null>(null);
  const [draftPerms, setDraftPerms] = useState<string[]>([]);
  const [showDiffConfirm, setShowDiffConfirm] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [r, perms] = await Promise.all([
        settingsApi.listRoles(),
        settingsApi.listPermissions(),
      ]);
      setRoles(r);
      setMatrix(perms.matrix);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load roles");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    Promise.all([settingsApi.listRoles(), settingsApi.listPermissions()])
      .then(([r, perms]) => {
        if (!active) return;
        setRoles(r);
        setMatrix(perms.matrix);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load roles");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const groupedMatrix = useMemo(() => {
    const groups = new Map<string, PermissionMeta[]>();
    for (const meta of matrix) {
      const list = groups.get(meta.area) ?? [];
      list.push(meta);
      groups.set(meta.area, list);
    }
    return [...groups.entries()];
  }, [matrix]);

  const diff = useMemo(() => {
    if (!editingRole) return { added: [] as string[], removed: [] as string[] };
    const orig = new Set(editingRole.permissions);
    const next = new Set(draftPerms);
    return {
      added: draftPerms.filter((p) => !orig.has(p)),
      removed: editingRole.permissions.filter((p) => !next.has(p)),
    };
  }, [editingRole, draftPerms]);

  if (loading) return <SectionSkeleton />;
  if (error) return <SectionErrorBanner message={error} onRetry={load} />;

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumb={["Settings", "Roles & Permissions"]}
        title="Roles & Permissions"
        description="Control access and granular permissions across your workspace."
        actions={
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className={primaryBtnCls}
          >
            <Plus className="h-4 w-4" />
            Create Role
          </button>
        }
      />

      {actionError ? <SectionErrorBanner message={actionError} /> : null}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-white/[0.08] bg-[#0E151F] p-4">
          <p className="text-xs text-[#8996A8]">Total Roles</p>
          <p className="text-2xl font-semibold text-[#F1F5F9] tabular-nums mt-1">{roles.length}</p>
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-[#0E151F] p-4">
          <p className="text-xs text-[#8996A8]">Custom Roles</p>
          <p className="text-2xl font-semibold text-[#00D6A0] tabular-nums mt-1">
            {roles.filter((r) => !r.isSystem).length}
          </p>
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-[#0E151F] p-4">
          <p className="text-xs text-[#8996A8]">Permission Controls</p>
          <p className="text-2xl font-semibold text-[#F1F5F9] tabular-nums mt-1">{matrix.length}</p>
        </div>
      </div>

      <DataTable
        rowKey={(r) => r.id}
        rows={roles}
        columns={[
          {
            key: "name",
            header: "Role",
            render: (r) => (
              <div className="flex items-center gap-2.5">
                <span className="h-7 w-7 rounded-full bg-[#182330] flex items-center justify-center text-[#00D6A0]">
                  {r.slug === "owner" ? <Lock className="h-3.5 w-3.5" /> : <Shield className="h-3.5 w-3.5" />}
                </span>
                <span className="font-medium text-[#F1F5F9]">{r.name}</span>
              </div>
            ),
          },
          {
            key: "description",
            header: "Description",
            render: (r) => <span className="text-[#94A3B8]">{roleDescription(r)}</span>,
          },
          {
            key: "permissions",
            header: "Permissions",
            render: (r) => roleSummaryBadge(r, matrix.length),
          },
          {
            key: "actions",
            header: "Actions",
            className: "text-right",
            render: (r) => (
              <DropdownMenu>
                <DropdownMenuTrigger
                  aria-label={`Actions for ${r.name}`}
                  className="p-1.5 rounded-md text-[#8996A8] hover:text-[#F1F5F9] hover:bg-white/[0.05]"
                >
                  <MoreVertical className="h-4 w-4" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="bg-[#111923] border-[#263545] text-[#F1F5F9]">
                  <DropdownMenuItem
                    onClick={() => {
                      setEditingRole(r);
                      setDraftPerms([...r.permissions]);
                    }}
                  >
                    {r.isSystem ? "View Permissions" : "Edit Permissions"}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={async () => {
                      await settingsApi.duplicateRole(r.id);
                      await load();
                    }}
                  >
                    Duplicate Role
                  </DropdownMenuItem>
                  {!r.isSystem ? (
                    <DropdownMenuItem
                      className="text-red-300"
                      onClick={async () => {
                        setActionError(null);
                        try {
                          await settingsApi.deleteRole(r.id);
                          await load();
                        } catch (err) {
                          setActionError(
                            err instanceof Error ? err.message : "Failed to delete role",
                          );
                        }
                      }}
                    >
                      Delete Role
                    </DropdownMenuItem>
                  ) : null}
                </DropdownMenuContent>
              </DropdownMenu>
            ),
          },
        ]}
      />

      <FormDrawer open={createOpen} onOpenChange={setCreateOpen} title="Create Custom Role">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!newRoleName.trim()) return;
            setActionError(null);
            try {
              const created = await settingsApi.createRole({
                name: newRoleName.trim(),
                permissions: ["org.read", "inbox.view_assigned", "settings.view"],
              });
              setNewRoleName("");
              setCreateOpen(false);
              await load();
              setEditingRole(created);
              setDraftPerms([...created.permissions]);
            } catch (err) {
              setActionError(err instanceof Error ? err.message : "Failed to create role");
            }
          }}
          className="space-y-4"
        >
          <div>
            <label htmlFor="new-role-name" className="block text-xs font-medium text-[#8996A8] mb-1.5">
              Role Name
            </label>
            <input
              id="new-role-name"
              required
              placeholder="e.g. Support Supervisor"
              value={newRoleName}
              onChange={(e) => setNewRoleName(e.target.value)}
              className={inputCls}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCreateOpen(false)} className={secondaryBtnCls}>
              Cancel
            </button>
            <button type="submit" className={primaryBtnCls}>
              Create &amp; Configure
            </button>
          </div>
        </form>
      </FormDrawer>

      <FormDrawer
        open={Boolean(editingRole)}
        onOpenChange={(open) => {
          if (!open) setEditingRole(null);
        }}
        title={editingRole ? `${editingRole.name} Permissions` : "Role Permissions"}
      >
        {editingRole ? (
          <div className="space-y-4">
            {editingRole.isSystem ? (
              <p className="text-xs text-[#8996A8]">
                System roles are locked to preserve baseline security. Duplicate this role to customize permissions.
              </p>
            ) : null}

            <div className="max-h-[60vh] overflow-y-auto space-y-4 pr-1">
              {groupedMatrix.map(([area, items]) => (
                <div key={area} className="rounded-lg border border-white/[0.08] bg-[#0B111A] p-3 space-y-2">
                  <p className="text-xs font-semibold text-[#00D6A0]">{area}</p>
                  {items.map((perm) => {
                    const checked = draftPerms.includes(perm.key);
                    return (
                      <label
                        key={perm.key}
                        className="flex items-center justify-between gap-2 text-xs text-[#CBD5E1] py-1 cursor-pointer"
                      >
                        <span>{perm.label}</span>
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={editingRole.isSystem}
                          onChange={() => {
                            setDraftPerms((prev) =>
                              prev.includes(perm.key)
                                ? prev.filter((p) => p !== perm.key)
                                : [...prev, perm.key],
                            );
                          }}
                          className="h-4 w-4 accent-[#00D6A0]"
                        />
                      </label>
                    );
                  })}
                </div>
              ))}
            </div>

            {!editingRole.isSystem ? (
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditingRole(null)} className={secondaryBtnCls}>
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={diff.added.length === 0 && diff.removed.length === 0}
                  onClick={() => setShowDiffConfirm(true)}
                  className={primaryBtnCls}
                >
                  Save Changes
                </button>
              </div>
            ) : null}
          </div>
        ) : null}
      </FormDrawer>

      <ConfirmationModal
        open={showDiffConfirm}
        busy={saving}
        title="Confirm permission changes"
        description={`Added: ${diff.added.join(", ") || "None"} | Removed: ${diff.removed.join(", ") || "None"}`}
        confirmLabel="Apply Permissions"
        onCancel={() => setShowDiffConfirm(false)}
        onConfirm={async () => {
          if (!editingRole) return;
          setSaving(true);
          try {
            await settingsApi.updateRole(editingRole.id, { permissions: draftPerms });
            setShowDiffConfirm(false);
            setEditingRole(null);
            await load();
          } catch (err) {
            setActionError(err instanceof Error ? err.message : "Failed to save permissions");
          } finally {
            setSaving(false);
          }
        }}
      />
    </div>
  );
}
