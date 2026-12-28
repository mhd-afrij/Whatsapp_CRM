"use client";

import Link from "next/link";
import type { DashboardTeamMemberMetric } from "@whatsapp-crm/shared";
import { cn } from "@/lib/utils";

export function TeamPerformanceCard({
  members,
}: {
  members: DashboardTeamMemberMetric[];
}) {
  return (
    <section className="rounded-2xl border border-[#26364B] bg-[#111C2D] p-5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-[#F1F5F9]">
            Team Performance
          </h2>
          <p className="text-xs text-[#94A3B8]">
            Availability, active workload, and resolved chats
          </p>
        </div>
        <Link
          href="/team"
          className="text-xs font-medium text-[#06D6B0] hover:underline"
        >
          View team
        </Link>
      </div>

      {members.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-[#26364B] bg-[#0B1222] p-4 text-center text-xs text-[#94A3B8]">
          No team activity recorded yet.
        </div>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#26364B] text-[11px] text-[#94A3B8]">
                <th className="pb-2 font-medium">Agent</th>
                <th className="pb-2 font-medium">Status</th>
                <th className="pb-2 text-right font-medium">Assigned</th>
                <th className="pb-2 text-right font-medium">Resolved</th>
                <th className="pb-2 text-right font-medium">Tasks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#26364B]/60">
              {members.slice(0, 6).map((m) => (
                <tr key={m.userId}>
                  <td className="py-2.5 pr-2">
                    <p className="font-medium text-[#F1F5F9]">{m.name}</p>
                    <p className="text-[11px] text-[#94A3B8]">{m.role}</p>
                  </td>
                  <td className="py-2.5 pr-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] capitalize text-[#94A3B8]">
                      <span
                        className={cn(
                          "h-2 w-2 rounded-full",
                          m.availability === "online"
                            ? "bg-[#10B981]"
                            : m.availability === "busy"
                              ? "bg-[#F59E0B]"
                              : "bg-[#64748B]",
                        )}
                      />
                      {m.availability}
                    </span>
                  </td>
                  <td className="py-2.5 text-right font-medium tabular-nums text-[#F1F5F9]">
                    {m.assignedConversations}
                  </td>
                  <td className="py-2.5 text-right tabular-nums text-[#06D6B0]">
                    {m.resolvedConversations}
                  </td>
                  <td className="py-2.5 text-right tabular-nums text-[#94A3B8]">
                    {m.followUpsCompleted}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
