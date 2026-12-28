"use client";

import Link from "next/link";
import type { DashboardFollowUpItem } from "@whatsapp-crm/shared";
import { Calendar, CheckCircle2, Circle } from "lucide-react";
import { cn } from "@/lib/utils";

export function FollowUpOverviewCard({
  followUps,
  onToggleTask,
}: {
  followUps: DashboardFollowUpItem[];
  onToggleTask: (taskId: string, completed: boolean) => void;
}) {
  return (
    <section className="rounded-2xl border border-[#26364B] bg-[#111C2D] p-5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-[#F1F5F9]">
            Follow-ups & Tasks
          </h2>
          <p className="text-xs text-[#94A3B8]">
            Overdue, due today, and upcoming agent callbacks
          </p>
        </div>
        <Link
          href="/tasks"
          className="text-xs font-medium text-[#06D6B0] hover:underline"
        >
          Open tasks
        </Link>
      </div>

      {followUps.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-[#26364B] bg-[#0B1222] p-4 text-center text-xs text-[#94A3B8]">
          No follow-ups scheduled.
        </div>
      ) : (
        <ul className="mt-4 space-y-2">
          {followUps.slice(0, 6).map((task) => (
            <li
              key={task.id}
              className="flex items-start justify-between gap-3 rounded-xl border border-[#26364B] bg-[#0B1222] px-3 py-2.5"
            >
              <button
                type="button"
                onClick={() => onToggleTask(task.id, !task.completed)}
                aria-label={
                  task.completed ? `Mark ${task.title} open` : `Complete ${task.title}`
                }
                className="mt-0.5 shrink-0 text-[#94A3B8] hover:text-[#06D6B0]"
              >
                {task.completed ? (
                  <CheckCircle2 className="h-4 w-4 text-[#10B981]" />
                ) : (
                  <Circle className="h-4 w-4" />
                )}
              </button>
              <div className="min-w-0 flex-1">
                <p
                  className={cn(
                    "truncate text-xs font-medium",
                    task.completed
                      ? "text-[#94A3B8] line-through"
                      : "text-[#F1F5F9]",
                  )}
                >
                  {task.title}
                </p>
                <p className="mt-0.5 truncate text-[11px] text-[#94A3B8]">
                  {task.contactName} · {task.assignee}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <span
                  className={cn(
                    "inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium",
                    task.status === "overdue"
                      ? "bg-[#F43F5E]/15 text-[#F43F5E]"
                      : task.status === "today"
                        ? "bg-[#F59E0B]/15 text-[#F59E0B]"
                        : task.status === "completed"
                          ? "bg-[#10B981]/15 text-[#10B981]"
                          : "bg-[#22D3EE]/15 text-[#22D3EE]",
                  )}
                >
                  <Calendar className="h-2.5 w-2.5" />
                  {task.dueDate || task.status}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
