"use client";

import { useEffect, useState } from "react";
import { Mail, MoreVertical, RotateCw, UserPlus } from "lucide-react";
import {
  ConfirmationModal,
  DataTable,
  EmptyState,
  FormDrawer,
  PageHeader,
  SearchInput,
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
  type PendingInvite,
  type RoleItem,
  type TeamMember,
} from "@/lib/settings-api";
import {
  inputCls,
  primaryBtnCls,
  secondaryBtnCls,
  SectionErrorBanner,
  SectionSkeleton,
} from "./SettingsShared";

function roleTone(slug: string): "purple" | "info" | "success" | "neutral" {
  if (slug === "owner") return "purple";
  if (slug === "administrator") return "info";
  if (slug === "agent" || slug === "team_lead") return "success";
  return "neutral";
}

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts[parts.length - 1]?.[0] ?? "")).toUpperCase() || "CR";
}

export function TeamRolesSection() {
  const [tab, setTab] = useState<"members" | "invitations">("members");
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [invites, setInvites] = useState<PendingInvite[]>([]);
  const [roles, setRoles] = useState<RoleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRoleId, setInviteRoleId] = useState("");
  const [inviting, setInviting] = useState(false);

  const [removeTarget, setRemoveTarget] = useState<TeamMember | null>(null);
  const [removing, setRemoving] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "suspended">("all");
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [u, inv, r] = await Promise.all([
        settingsApi.listUsers(),
        settingsApi.listInvitations(),
        settingsApi.listRoles(),
      ]);
      setMembers(u);
      setInvites(inv);
      setRoles(r);
      if (r.length > 0) {
        const agent = r.find((role) => role.slug === "agent") ?? r[0]!;
        setInviteRoleId((prev) => prev || agent.id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load team members");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    Promise.all([
      settingsApi.listUsers(),
      settingsApi.listInvitations(),
      settingsApi.listRoles(),
    ])
      .then(([u, inv, r]) => {
        if (!active) return;
        setMembers(u);
        setInvites(inv);
        setRoles(r);
        if (r.length > 0) {
          const agent = r.find((role) => role.slug === "agent") ?? r[0]!;
          setInviteRoleId((prev) => prev || agent.id);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load team members");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const activeOwnerCount = members.filter(
    (m) => m.role.slug === "owner" && m.status === "active",
  ).length;

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim() || !inviteRoleId) return;
    setInviting(true);
    setActionError(null);
    try {
      await settingsApi.inviteUser({
        email: inviteEmail.trim(),
        roleId: inviteRoleId,
      });
      setInviteEmail("");
      setInviteOpen(false);
      setSuccessMsg(`Invitation sent to ${inviteEmail.trim()}.`);
      await load();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to send invitation");
    } finally {
      setInviting(false);
    }
  };

  const handleRoleChange = async (member: TeamMember, nextRoleId: string) => {
    if (member.role.slug === "owner" && activeOwnerCount <= 1) {
      setActionError("The last Owner cannot be demoted.");
      return;
    }
    setActionError(null);
    try {
      await settingsApi.updateUserRole(member.id, nextRoleId);
      await load();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to update role");
    }
  };

  const handleToggleStatus = async (member: TeamMember) => {
    if (member.status === "active" && member.role.slug === "owner" && activeOwnerCount <= 1) {
      setActionError("The last Owner cannot be deactivated.");
      return;
    }
    setActionError(null);
    try {
      if (member.status === "active") {
        await settingsApi.suspendUser(member.id);
      } else {
        await settingsApi.reactivateUser(member.id);
      }
      await load();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to update member status");
    }
  };

  if (loading) return <SectionSkeleton />;
  if (error) return <SectionErrorBanner message={error} onRetry={load} />;

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumb={["Settings", "Team & Roles"]}
        title="Team & Roles"
        description="Manage your team members, role assignments, and pending email invitations."
        actions={
          <button
            type="button"
            onClick={() => setInviteOpen(true)}
            className={primaryBtnCls}
          >
            <UserPlus className="h-4 w-4" />
            Invite Member
          </button>
        }
      />

      {actionError ? <SectionErrorBanner message={actionError} /> : null}
      {successMsg ? (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-200">
          {successMsg}
        </div>
      ) : null}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-white/[0.08] bg-[#0E151F] p-4">
          <p className="text-xs text-[#8996A8]">Total Members</p>
          <p className="text-2xl font-semibold text-[#F1F5F9] tabular-nums mt-1">{members.length}</p>
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-[#0E151F] p-4">
          <p className="text-xs text-[#8996A8]">Active Seats</p>
          <p className="text-2xl font-semibold text-[#00D6A0] tabular-nums mt-1">
            {members.filter((m) => m.status === "active").length}
          </p>
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-[#0E151F] p-4">
          <p className="text-xs text-[#8996A8]">Pending Invites</p>
          <p className="text-2xl font-semibold text-[#F1F5F9] tabular-nums mt-1">{invites.length}</p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-6 border-b border-white/[0.07]">
          {[
            { id: "members" as const, label: `Team Members (${members.length})` },
            { id: "invitations" as const, label: `Invitations (${invites.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={
                tab === t.id
                  ? "pb-2.5 text-sm font-medium text-[#00D6A0] border-b-2 border-[#00D6A0]"
                  : "pb-2.5 text-sm font-medium text-[#8996A8] hover:text-[#F1F5F9]"
              }
            >
              {t.label}
            </button>
          ))}
        </div>
        {tab === "members" ? (
          <div className="flex flex-wrap items-center gap-2">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search name or email..."
              className="w-56"
            />
            <select
              aria-label="Filter members by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as "all" | "active" | "suspended")}
              className="rounded-lg border border-[#263545] bg-[#0B111A] px-3 py-2 text-sm text-[#F1F5F9]"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
            </select>
          </div>
        ) : null}
      </div>

      {tab === "members" ? (
        <DataTable
          rowKey={(m) => m.id}
          rows={members.filter((m) => {
            if (statusFilter !== "all" && m.status !== statusFilter) return false;
            if (!search.trim()) return true;
            const q = search.trim().toLowerCase();
            return m.name.toLowerCase().includes(q) || m.email.toLowerCase().includes(q);
          })}
          columns={[
            {
              key: "name",
              header: "Name",
              render: (m) => (
                <div className="flex items-center gap-2.5">
                  <span className="h-7 w-7 rounded-full bg-[#182330] border border-white/[0.08] flex items-center justify-center text-[11px] font-semibold text-[#00D6A0]">
                    {initialsOf(m.name)}
                  </span>
                  <span className="font-medium text-[#F1F5F9]">{m.name}</span>
                </div>
              ),
            },
            {
              key: "email",
              header: "Email",
              render: (m) => <span className="text-[#94A3B8]">{m.email}</span>,
            },
            {
              key: "role",
              header: "Role",
              render: (m) => {
                const isLastOwner = m.role.slug === "owner" && activeOwnerCount <= 1;
                return (
                  <div className="flex items-center gap-2">
                    <StatusBadge label={m.role.name} tone={roleTone(m.role.slug)} />
                    <select
                      aria-label={`Role for ${m.email}`}
                      value={m.role.id}
                      disabled={isLastOwner}
                      title={isLastOwner ? "Last Owner cannot be demoted" : "Change role"}
                      onChange={(e) => handleRoleChange(m, e.target.value)}
                      className="rounded-md border border-[#263545] bg-[#0B111A] px-2 py-1 text-xs text-[#CBD5E1] disabled:opacity-45"
                    >
                      {roles.map((r) => (
                        <option key={r.id} value={r.id}>{r.name}</option>
                      ))}
                    </select>
                  </div>
                );
              },
            },
            {
              key: "status",
              header: "Status",
              render: (m) => (
                <StatusBadge
                  dot
                  label={m.status === "active" ? "Active" : "Suspended"}
                  tone={m.status === "active" ? "success" : "warning"}
                />
              ),
            },
            {
              key: "actions",
              header: "Actions",
              className: "text-right",
              render: (m) => {
                const isLastOwner = m.role.slug === "owner" && activeOwnerCount <= 1;
                return (
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      aria-label={`Actions for ${m.email}`}
                      className="p-1.5 rounded-md text-[#8996A8] hover:text-[#F1F5F9] hover:bg-white/[0.05]"
                    >
                      <MoreVertical className="h-4 w-4" />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="bg-[#111923] border-[#263545] text-[#F1F5F9]">
                      <DropdownMenuItem
                        disabled={isLastOwner}
                        onClick={() => handleToggleStatus(m)}
                      >
                        {m.status === "active" ? "Deactivate" : "Reactivate"}
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        disabled={isLastOwner}
                        onClick={() => setRemoveTarget(m)}
                        className="text-red-300"
                      >
                        Remove member
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                );
              },
            },
          ]}
        />
      ) : (
        <DataTable
          rowKey={(inv) => inv.id}
          rows={invites}
          empty={
            <EmptyState
              title="No pending invitations"
              description="Invite new team members by email to collaborate in CRM Workspace."
            />
          }
          columns={[
            {
              key: "email",
              header: "Email",
              render: (inv) => (
                <div className="flex items-center gap-2 text-[#F1F5F9]">
                  <Mail className="h-4 w-4 text-[#8996A8]" />
                  {inv.email}
                </div>
              ),
            },
            {
              key: "role",
              header: "Role",
              render: (inv) => <StatusBadge label={inv.roleName} tone="info" />,
            },
            {
              key: "actions",
              header: "Actions",
              className: "text-right",
              render: (inv) => (
                <div className="inline-flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await settingsApi.resendInvitation(inv.id);
                      await load();
                    }}
                    className={secondaryBtnCls}
                  >
                    <RotateCw className="h-3.5 w-3.5" />
                    Resend
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await settingsApi.revokeInvitation(inv.id);
                      await load();
                    }}
                    className="rounded-lg border border-red-500/40 bg-red-500/15 px-3 py-1.5 text-xs font-medium text-red-200 hover:bg-red-500/25"
                  >
                    Revoke
                  </button>
                </div>
              ),
            },
          ]}
        />
      )}

      <FormDrawer open={inviteOpen} onOpenChange={setInviteOpen} title="Invite Member">
        <form onSubmit={handleInvite} className="space-y-4">
          <div>
            <label htmlFor="invite-email" className="block text-xs font-medium text-[#8996A8] mb-1.5">
              Work email
            </label>
            <input
              id="invite-email"
              type="email"
              required
              placeholder="teammate@company.com"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="invite-role" className="block text-xs font-medium text-[#8996A8] mb-1.5">
              Role
            </label>
            <select
              id="invite-role"
              value={inviteRoleId}
              onChange={(e) => setInviteRoleId(e.target.value)}
              className={inputCls}
            >
              {roles.map((r) => (
                <option key={r.id} value={r.id}>{r.name}</option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setInviteOpen(false)} className={secondaryBtnCls}>
              Cancel
            </button>
            <button type="submit" disabled={inviting} className={primaryBtnCls}>
              {inviting ? "Sending..." : "Send Invitation"}
            </button>
          </div>
        </form>
      </FormDrawer>

      <ConfirmationModal
        open={Boolean(removeTarget)}
        destructive
        busy={removing}
        title="Remove team member"
        description={
          removeTarget
            ? `Remove ${removeTarget.name} (${removeTarget.email}) from this workspace? Their active sessions will be revoked.`
            : ""
        }
        confirmLabel="Remove member"
        onCancel={() => setRemoveTarget(null)}
        onConfirm={async () => {
          if (!removeTarget) return;
          setRemoving(true);
          try {
            await settingsApi.removeUser(removeTarget.id);
            setRemoveTarget(null);
            await load();
          } catch (err) {
            setActionError(err instanceof Error ? err.message : "Failed to remove member");
          } finally {
            setRemoving(false);
          }
        }}
      />
    </div>
  );
}
