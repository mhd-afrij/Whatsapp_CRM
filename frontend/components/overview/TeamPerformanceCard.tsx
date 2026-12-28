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
    <section className="rounded-xl border border-[#1C2733] bg-[#111820] p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-[#EAF0F6]">
          Team Performance
        </h2>
        <Link
          href="/team"
          className="text-xs font-medium text-[#1FD19A] hover:underline"
        >
          View team
        </Link>
      </div>

      {members.length === 0 ? (
        <div className="mt-3 rounded-lg border border-dashed border-[#1C2733] bg-[#0A0F14] p-4 text-center text-xs text-[#93A1B0]">
          No team activity recorded yet.
        </div>
      ) : (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#1C2733] text-[11px] text-[#93A1B0]">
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
