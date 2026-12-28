"use client";

import * as React from "react";
import type { TaskAssignee, WorkspaceTask } from "@/lib/tasks-data";
import { formatTimeLabel, type TaskPriority } from "@/lib/tasks-utils";
import { cn } from "@/lib/utils";

const PRIORITY_BORDER: Record<TaskPriority, string> = {
  High: "border-l-[#FF8A8F]",
  Medium: "border-l-[#F5A524]",
  Normal: "border-l-[#344453]",
};

export function DayChip({
  task,
  overdue,
  assignee,
  onSelect,
  onDragStartTask,
  onDragEndTask,
  onAltReschedule,
  chipRef,
}: {
  task: WorkspaceTask;
  overdue: boolean;
  assignee: TaskAssignee | undefined;
  onSelect: (taskId: string) => void;
  onDragStartTask: (taskId: string, e: React.DragEvent<HTMLDivElement>) => void;
  onDragEndTask: () => void;
  onAltReschedule: (taskId: string, deltaDays: number) => void;
  chipRef?: (el: HTMLDivElement | null) => void;
}) {
  const timeStr = task.dueTime ? formatTimeLabel(task.dueTime) : "";
  const statusText = task.status === "done" ? "Done" : overdue ? "Overdue" : "Open";
  const accessibleName = [
    task.title,
    timeStr || "All day",
    `priority ${task.priority}`,
    statusText,
  ].join(", ");

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.altKey && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
      e.preventDefault();
      e.stopPropagation();
      onAltReschedule(task.id, e.key === "ArrowRight" ? 1 : -1);
      return;
    }
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      e.stopPropagation();
      onSelect(task.id);
    }
  };

  return (
    <div
      ref={chipRef}
      role="button"
      tabIndex={0}
      draggable
      data-task-chip={task.id}
      aria-label={accessibleName}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(task.id);
      }}
      onKeyDown={handleKeyDown}
      onDragStart={(e) => onDragStartTask(task.id, e)}
      onDragEnd={onDragEndTask}
      className={cn(
        "group flex w-full min-w-0 shrink-0 cursor-grab items-center justify-between gap-1 overflow-hidden rounded-[8px] border border-[#222D38] border-l-[3px] bg-[#0A0F14] px-1.5 py-1 text-left text-[11px] transition-colors hover:border-[#344453] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1FD19A] active:cursor-grabbing",
        PRIORITY_BORDER[task.priority],
        task.status === "done" && "opacity-55",
      )}
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1">
          {timeStr && (
            <span className="shrink-0 font-medium text-[#93A1B0] tabular-nums">
              {timeStr}
            </span>
          )}
          <span
            className={cn(
              "truncate font-medium text-[#EAF0F6]",
              task.status === "done" && "line-through text-[#93A1B0]",
            )}
          >
            {task.title}
          </span>
        </div>
        <div className="mt-0.5 flex min-w-0 items-center gap-1 overflow-hidden whitespace-nowrap text-[10px] leading-tight">
          <span className="truncate text-[#93A1B0]">{task.priority}</span>
          {overdue && (
            <span className="shrink-0 font-medium text-[#F5A524]">Overdue</span>
          )}
          {task.status === "done" && (
            <span className="shrink-0 text-[#1FD19A]">Done</span>
          )}
        </div>
      </div>

      {assignee && (
        <span
          title={assignee.name}
          aria-hidden="true"
          className="flex size-4 shrink-0 items-center justify-center rounded-full border border-[#344453] bg-[#16202A] text-[8px] font-semibold text-[#EAF0F6]"
        >
          {assignee.initials}
        </span>
      )}
    </div>
  );
}
