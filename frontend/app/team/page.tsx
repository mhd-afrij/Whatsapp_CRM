"use client";

import { useEffect, useState } from "react";
import { Plus, ShieldCheck, UserPlus, Users } from "lucide-react";
import { AppShell } from "@/components/crm/AppShell";
import { apiRequest } from "@/lib/api";

type MemberRole = "Admin" | "Supervisor" | "Agent";
type Availability = "Online" | "Away" | "Offline";

interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: MemberRole;
  status: Availability;
  activeChats: number;
}

const INITIAL_TEAM: TeamMember[] = [
  {
    id: "1",
    name: "Alex Rivera",
    email: "alex@synthetix.live",
    role: "Admin",
    status: "Online",
    activeChats: 6,
  },
  {
    id: "2",
    name: "Sarah Jenkins",
    email: "sarah@synthetix.live",
    role: "Supervisor",
    status: "Online",
    activeChats: 4,
  },
  {
    id: "3",
    name: "Marcus Chen",
    email: "marcus@synthetix.live",
    role: "Agent",
    status: "Away",
    activeChats: 2,
  },
];

export default function TeamPage() {
  const [members, setMembers] = useState<TeamMember[]>(INITIAL_TEAM);
  const [showInvite, setShowInvite] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<MemberRole>("Agent");

  useEffect(() => {
    let active = true;
    apiRequest<{ items: TeamMember[] }>("/api/v1/team")
      .then((res) => {
        if (active && res?.items?.length) {
          setMembers(res.items);
        }
      })
      .catch(() => {
        // Keep initial team if backend endpoint is unavailable
      });
    return () => {
      active = false;
    };
  }, []);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim()) return;
    const newMember: TeamMember = {
      id: String(Date.now()),
      name: name.trim(),
      email: email.trim(),
      role,
      status: "Offline",
      activeChats: 0,
    };
    setMembers((prev) => [...prev, newMember]);
    setName("");
    setEmail("");
    setRole("Agent");
    setShowInvite(false);

    try {
      await apiRequest("/api/v1/team", {
        method: "POST",
        body: JSON.stringify(newMember),
      });
    } catch {
      // Optimistic local state retained
    }
  };

  const updateRole = (id: string, nextRole: MemberRole) => {
    setMembers((prev) =>
      prev.map((m) => (m.id === id ? { ...m, role: nextRole } : m)),
    );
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
              Manage agent roles, availability status, and shared inbox assignment rules
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowInvite((v) => !v)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-primary text-white text-[14px] font-semibold hover:opacity-95 transition cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            Invite Member
          </button>
        </div>

        {showInvite && (
          <form
            onSubmit={handleInvite}
            className="bg-surface border border-border rounded-xl p-5 shadow-sm grid grid-cols-1 sm:grid-cols-4 gap-4 items-end"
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
                Email Address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="priya@synthetix.live"
                className="w-full px-3 py-2 rounded-lg border border-border bg-background text-[14px]"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-secondary-text mb-1">
                Role
              </label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as MemberRole)}
                className="w-full px-3 py-2 rounded-lg border border-border bg-background text-[14px]"
              >
                <option value="Agent">Agent</option>
                <option value="Supervisor">Supervisor</option>
                <option value="Admin">Admin</option>
              </select>
            </div>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-primary text-white text-[14px] font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Send Invite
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
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[14px]">
              <thead>
                <tr className="border-b border-border text-secondary-text text-[12px] uppercase bg-background/50">
                  <th className="py-3 px-6">Member</th>
                  <th className="py-3 px-6">Role</th>
                  <th className="py-3 px-6">Availability</th>
                  <th className="py-3 px-6">Active Chats</th>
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
                          value={member.role}
                          onChange={(e) =>
                            updateRole(member.id, e.target.value as MemberRole)
                          }
                          className="px-2.5 py-1 rounded-md border border-border bg-background text-[13px]"
                        >
                          <option value="Admin">Admin</option>
                          <option value="Supervisor">Supervisor</option>
                          <option value="Agent">Agent</option>
                        </select>
                      </div>
                    </td>
                    <td className="py-3.5 px-6">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[12px] font-semibold ${
                          member.status === "Online"
                            ? "bg-green-100 text-green-700"
                            : member.status === "Away"
                              ? "bg-yellow-100 text-yellow-700"
                              : "bg-gray-100 text-gray-600"
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            member.status === "Online"
                              ? "bg-green-600"
                              : member.status === "Away"
                                ? "bg-yellow-600"
                                : "bg-gray-500"
                          }`}
                        />
                        {member.status}
                      </span>
                    </td>
                    <td className="py-3.5 px-6 font-medium">
                      {member.activeChats}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
