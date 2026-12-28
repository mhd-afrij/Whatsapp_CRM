"use client";

import * as React from "react";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ListChecks,
  Sparkles,
} from "lucide-react";
import type { WorkspaceTask } from "@/lib/tasks-data";
import { isTaskOverdue } from "@/lib/tasks-utils";
import { cn } from "@/lib/utils";

export function ProductivityStrip({
  tasks,
  todayKey,
}: {
  tasks: WorkspaceTask[];
  todayKey: string;
}) {
  const stats = React.useMemo(() => {
    let completed = 0;
    let overdue = 0;
    let upcoming = 0;

    for (const t of tasks) {
      if (t.status === "done") {
        completed += 1;
      } else if (isTaskOverdue(t, todayKey)) {
        overdue += 1;
      } else if (t.dueDate && t.dueDate > todayKey) {
        upcoming += 1;
      }
    }

    const total = tasks.length;
    const completionRate = total > 0 ? Math.round((completed / total) * 100) : 0;

    return { total, completed, overdue, upcoming, completionRate };
  }, [tasks, todayKey]);

  const cards = [
    {
      label: "Total tasks",
      value: stats.total,
      caption: "Workspace follow-ups",
      icon: ListChecks,
      accent: "bg-[#38BDF8]",
      iconClass: "bg-[#38BDF8]/10 text-[#38BDF8]",
    },
    {
      label: "Completed",
      value: stats.completed,
      caption: `${stats.completionRate}% completion rate`,
      icon: CheckCircle2,
      accent: "bg-[#1FD19A]",
      iconClass: "bg-[#1FD19A]/10 text-[#1FD19A]",
    },
    {
      label: "Overdue",
      value: stats.overdue,
      caption: stats.overdue > 0 ? "Needs attention" : "All caught up",
      icon: AlertTriangle,
      accent: stats.overdue > 0 ? "bg-[#F5A524]" : "bg-[#344453]",
      iconClass:
        stats.overdue > 0
          ? "bg-[#F5A524]/15 text-[#F5A524]"
          : "bg-[#1A2530] text-[#93A1B0]",
    },
    {
      label: "Upcoming",
      value: stats.upcoming,
      caption: "Scheduled ahead",
      icon: CalendarClock,
      accent: "bg-[#2DD4BF]",
      iconClass: "bg-[#2DD4BF]/10 text-[#2DD4BF]",
    },
  ];

  const insightMessage =
    stats.total === 0
      ? "Create your first follow-up task to start tracking team SLA."
      : stats.overdue > 0
        ? `${stats.overdue} ${stats.overdue === 1 ? "follow-up is" : "follow-ups are"} overdue. Clear overdue items first to keep customer response SLAs on track.`
        : `Zero overdue tasks. ${stats.completed} of ${stats.total} follow-ups completed (${stats.completionRate}%).`;

  return (
    <section
      aria-label="Task productivity statistics"
      className="grid shrink-0 grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-12"
    >
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.label}
            className="relative flex items-center gap-3 overflow-hidden rounded-[12px] border border-[#1C2733] bg-[#0D141B] px-3.5 py-2.5 lg:col-span-2"
          >
            <span
              aria-hidden="true"
              className={cn("absolute inset-y-2 left-0 w-[3px] rounded-r-full", card.accent)}
            />
            <span
              className={cn(
                "flex size-8 shrink-0 items-center justify-center rounded-[9px]",
                card.iconClass,
              )}
            >
              <Icon className="size-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-[11px] font-medium text-[#93A1B0]">
                {card.label}
              </p>
              <div className="flex items-baseline gap-1.5">
                <span className="text-lg font-semibold leading-tight text-[#EAF0F6] tabular-nums">
                  {card.value}
                </span>
                <span className="hidden truncate text-[10px] text-[#6F7F90] xl:inline">
                  {card.caption}
                </span>
              </div>
            </div>
          </div>
        );
      })}

      <div className="col-span-2 flex items-center gap-3 rounded-[12px] border border-[#1C2733] bg-gradient-to-r from-[#0F1B22] to-[#0D141B] px-3.5 py-2.5 sm:col-span-4 lg:col-span-4">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-[9px] bg-[#1FD19A]/15 text-[#1FD19A]">
          <Sparkles className="size-4" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#1FD19A]">
            Productivity pulse
          </p>
          <p className="line-clamp-2 text-xs leading-snug text-[#C9D3DE]">
            {insightMessage}
          </p>
        </div>
      </div>
    </section>
  );
}
