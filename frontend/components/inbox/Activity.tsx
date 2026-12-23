"use client";

import type { ActivityEvent } from "@/lib/inbox-data";

function formatActivityTime(iso: string): string {
  return new Date(iso).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function Activity({ events }: { events: ActivityEvent[] }) {
  return (
    <div className="space-y-2">
      <h3 className="text-xs font-semibold text-[#F1F5F9]">Activity</h3>
      {events.length === 0 ? (
        <p className="text-xs text-[#8996A8]">No recent activity.</p>
      ) : (
        <ol className="space-y-2">
          {events.slice(0, 8).map((ev) => (
            <li
              key={ev.id}
              className="border-l border-white/[0.1] pl-2.5 text-xs"
            >
              <div className="text-[#E2E8F0]">{ev.summary}</div>
              <div className="text-[10px] text-[#8996A8] tabular-nums">
                {ev.actor} · {formatActivityTime(ev.timestamp)}
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
