"use client";

import Link from "next/link";
import type { DashboardActivityItem } from "@whatsapp-crm/shared";
import { Activity, ArrowUpRight } from "lucide-react";

export function RecentActivityCard({
  activities,
}: {
  activities: DashboardActivityItem[];
}) {
  return (
    <section className="rounded-2xl border border-[#26364B] bg-[#111C2D] p-5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-[#F1F5F9]">
            Recent CRM Activity
          </h2>
          <p className="text-xs text-[#94A3B8]">
            Workspace audit trail and operational events
          </p>
        </div>
        <Link
          href="/audit-logs"
          className="text-xs font-medium text-[#06D6B0] hover:underline"
        >
          Audit logs
        </Link>
      </div>

      {activities.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-[#26364B] bg-[#0B1222] p-4 text-center text-xs text-[#94A3B8]">
          No recent activity events.
        </div>
      ) : (
        <ul className="mt-4 space-y-2">
          {activities.slice(0, 6).map((act) => (
            <li key={act.id}>
              <Link
                href={act.href}
                className="group flex items-start justify-between gap-2 rounded-xl border border-[#26364B] bg-[#0B1222] px-3 py-2.5 transition-colors hover:border-[#06D6B0]/40 hover:bg-[#16243A]"
              >
                <div className="flex min-w-0 items-start gap-2.5">
                  <span className="mt-0.5 rounded-lg bg-[#22D3EE]/10 p-1.5 text-[#22D3EE]">
                    <Activity className="h-3.5 w-3.5" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-[#F1F5F9]">
                      {act.action}
                    </p>
                    <p className="truncate text-[11px] text-[#94A3B8]">
                      {act.actor} · {act.target}
                    </p>
                  </div>
                </div>
                <ArrowUpRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#94A3B8] group-hover:text-[#06D6B0]" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
