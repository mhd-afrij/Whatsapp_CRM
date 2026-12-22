"use client";

import { useCallback, useEffect, useState } from "react";
import {
  KeyRound,
  Plus,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Users,
  UserX,
} from "lucide-react";
import { AppShell } from "@/components/crm/AppShell";
import { apiRequest } from "@/lib/api";

interface RoleOption {
  id: string;
  name: string;
  slug: string;
}

interface ManagedUser {
  id: string;
  name: string;
  email: string;
  status: "active" | "suspended";
  role: RoleOption;
}

export default function TeamPage() {
  const [members, setMembers] = useState<ManagedUser[]>([]);
  const [roles, setRoles] = useState<RoleOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [roleId, setRoleId] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const fetchDirectory = useCallback(async () => {
    const [usersRes, rolesRes] = await Promise.all([
      apiRequest<{ data: ManagedUser[] }>("/api/v1/auth/users"),
      apiRequest<{ data: RoleOption[] }>("/api/v1/auth/roles"),
    ]);
    return {
      users: usersRes.data ?? [],
      roles: rolesRes.data ?? [],
    };
  }, []);

  const applyDirectory = useCallback(
    (users: ManagedUser[], loadedRoles: RoleOption[]) => {
      setMembers(users);
      setRoles(loadedRoles);
      if (loadedRoles.length > 0) {
        const defaultRole =
          loadedRoles.find((r) => r.slug === "agent") ?? loadedRoles[0];
        if (defaultRole) {
          setRoleId((prev) => prev || defaultRole.id);
        }
      }
    },
    [],
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { users, roles: loadedRoles } = await fetchDirectory();
      applyDirectory(users, loadedRoles);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load team directory",
      );
    } finally {
      setLoading(false);
    }
  }, [applyDirectory, fetchDirectory]);

  useEffect(() => {
    let active = true;
    fetchDirectory()
      .then(({ users, roles: loadedRoles }) => {
        if (!active) return;
        applyDirectory(users, loadedRoles);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Failed to load team directory",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [applyDirectory, fetchDirectory]);

  const handleCreateEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !roleId) return;
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<{ data: ManagedUser }>("/api/v1/auth/users", {
        method: "POST",
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          roleId,
          ...(password.trim() ? { password: password.trim() } : {}),
        }),
      });
      if (res.data) {
        setMembers((prev) => [...prev, res.data]);
      }
      setNotice(`Employee account created for ${email.trim()}.`);
      setName("");
      setEmail("");
      setPassword("");
      setShowCreate(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to create employee account",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleRoleChange = async (userId: string, nextRoleId: string) => {
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<{ data: ManagedUser }>(
        `/api/v1/auth/users/${userId}`,
        {
          method: "PATCH",
          body: JSON.stringify({ roleId: nextRoleId }),
        },
      );
      setMembers((prev) =>
        prev.map((m) => (m.id === userId ? res.data : m)),
      );
      setNotice("User role updated.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update role");
    }
  };

  const handleToggleStatus = async (member: ManagedUser) => {
    setError(null);
    setNotice(null);
    const endpoint =
      member.status === "active"
        ? `/api/v1/auth/users/${member.id}/suspend`
        : `/api/v1/auth/users/${member.id}/reactivate`;
    try {
      await apiRequest(endpoint, { method: "POST" });
      const nextStatus = member.status === "active" ? "suspended" : "active";
      setMembers((prev) =>
        prev.map((m) => (m.id === member.id ? { ...m, status: nextStatus } : m)),
      );
      setNotice(
        `${member.name} is now ${nextStatus === "active" ? "Active" : "Suspended"}.`,
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update account status",
      );
    }
  };

  const handleResetPassword = async (member: ManagedUser) => {
    setError(null);
    setNotice(null);
    try {
      await apiRequest(`/api/v1/auth/users/${member.id}/reset-password`, {
        method: "POST",
      });
      setNotice(`Password reset initiated for ${member.email}.`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to initiate password reset",
      );
    }
  };

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-[28px] leading-9 font-bold text-on-surface">
              Team Management
            </h1>
            <p className="text-[14px] text-secondary-text mt-1">
              Admin-managed employee accounts, RBAC roles, and account lifecycle
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadData()}
              className="inline-flex items-center gap-2 px-3 py-2.5 rounded-lg border border-border bg-surface text-on-surface text-[13px] font-medium hover:bg-surface-container transition cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => setShowCreate((v) => !v)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-primary text-white text-[14px] font-semibold hover:opacity-95 transition cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              Create Employee
            </button>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-error-container text-on-error-container text-[13px] font-medium">
            {error}
          </div>
        )}

        {notice && (
          <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-[13px] font-medium">
            {notice}
          </div>
        )}

        {showCreate && (
          <form
            onSubmit={handleCreateEmployee}
            className="bg-surface border border-border rounded-xl p-5 shadow-sm grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-end"
          >
            <div>
              <label className="block text-[12px] font-medium text-secondary-text mb-1">
                Full Name
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Priya Nair"
                className="w-full px-3 py-2 rounded-lg border border-border bg-background text-[14px]"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-secondary-text mb-1">
                Work Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="priya@company.com"
                className="w-full px-3 py-2 rounded-lg border border-border bg-background text-[14px]"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-secondary-text mb-1">
                Role
              </label>
              <select
                value={roleId}
                onChange={(e) => setRoleId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-border bg-background text-[14px]"
              >
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[12px] font-medium text-secondary-text mb-1">
                Initial Password (optional)
              </label>
              <input
                type="password"
                minLength={12}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min 12 characters"
                className="w-full px-3 py-2 rounded-lg border border-border bg-background text-[14px]"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-primary text-white text-[14px] font-semibold disabled:opacity-60 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {submitting ? "Creating..." : "Create Account"}
            </button>
          </form>
        )}

        <div className="bg-surface border border-border rounded-xl shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-border flex items-center gap-2">
            <Users className="w-4 h-4 text-primary" />
            <h2 className="text-[16px] font-bold text-on-surface">
              Team Members ({members.length})
            </h2>
          </div>

          {loading ? (
            <div className="p-8 text-center text-[14px] text-secondary-text">
              Loading team members...
            </div>
          ) : members.length === 0 ? (
            <div className="p-8 text-center text-[14px] text-secondary-text">
              No team members found or insufficient permissions to view directory.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[14px]">
                <thead>
                  <tr className="border-b border-border text-secondary-text text-[12px] uppercase bg-background/50">
                    <th className="py-3 px-6">Member</th>
                    <th className="py-3 px-6">Role</th>
                    <th className="py-3 px-6">Status</th>
                    <th className="py-3 px-6 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {members.map((member) => (
                    <tr
                      key={member.id}
                      className="border-b border-border last:border-b-0"
                    >
                      <td className="py-3.5 px-6">
                        <p className="font-semibold text-on-surface">
                          {member.name}
                        </p>
                        <p className="text-[12px] text-secondary-text">
                          {member.email}
                        </p>
                      </td>
                      <td className="py-3.5 px-6">
                        <div className="inline-flex items-center gap-1.5">
                          <ShieldCheck className="w-4 h-4 text-primary" />
                          <select
                            aria-label={`Role for ${member.name}`}
                            value={member.role?.id ?? ""}
                            onChange={(e) =>
                              void handleRoleChange(member.id, e.target.value)
                            }
                            className="px-2.5 py-1 rounded-md border border-border bg-background text-[13px]"
                          >
                            {roles.map((r) => (
                              <option key={r.id} value={r.id}>
                                {r.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      </td>
                      <td className="py-3.5 px-6">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[12px] font-semibold ${
                            member.status === "active"
                              ? "bg-emerald-500/15 text-emerald-300"
                              : "bg-red-500/15 text-red-300"
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              member.status === "active"
                                ? "bg-emerald-400"
                                : "bg-red-400"
                            }`}
                          />
                          {member.status === "active" ? "Active" : "Suspended"}
                        </span>
                      </td>
                      <td className="py-3.5 px-6 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void handleResetPassword(member)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-border text-[12px] text-secondary-text hover:text-on-surface cursor-pointer"
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                            Reset Password
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleToggleStatus(member)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-border text-[12px] text-secondary-text hover:text-on-surface cursor-pointer"
                          >
                            {member.status === "active" ? (
                              <>
                                <UserX className="w-3.5 h-3.5" />
                                Deactivate
                              </>
                            ) : (
                              <>
                                <UserCheck className="w-3.5 h-3.5" />
                                Activate
                              </>
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
