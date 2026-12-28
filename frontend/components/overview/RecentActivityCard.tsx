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
    <section className="rounded-xl border border-[#1C2733] bg-[#111820] p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-[#EAF0F6]">
          Recent CRM Activity
        </h2>
        <Link
          href="/audit-logs"
          className="text-xs font-medium text-[#1FD19A] hover:underline"
        >
          Audit logs
        </Link>
      </div>

      {activities.length === 0 ? (
        <div className="mt-3 rounded-lg border border-dashed border-[#1C2733] bg-[#0A0F14] p-4 text-center text-xs text-[#93A1B0]">
          No recent activity events.
        </div>
      ) : (
        <ul className="mt-3 space-y-2">
          {activities.slice(0, 6).map((act) => (
            <li key={act.id}>
              <Link
                href={act.href}
                className="group flex items-start justify-between gap-2 rounded-lg border border-[#1C2733] bg-[#0A0F14] px-3 py-2 transition-colors hover:border-[#2A3A4B]"
              >
                <div className="flex min-w-0 items-start gap-2.5">
                  <span className="mt-0.5 rounded-md bg-[#1FD19A]/10 p-1.5 text-[#1FD19A]">
                    <Activity className="h-3.5 w-3.5" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-[#EAF0F6]">
                      {act.action}
                    </p>
                    <p className="truncate text-[11px] text-[#93A1B0]">
                      {act.actor} · {act.target}
                    </p>
                  </div>
                </div>
                <ArrowUpRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#93A1B0] group-hover:text-[#1FD19A]" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
