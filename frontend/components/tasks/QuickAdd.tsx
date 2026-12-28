"use client";

import * as React from "react";
import { Plus, X } from "lucide-react";
import type { TaskAssignee } from "@/lib/tasks-data";
import {
  formatTimeLabel,
  parseQuickAdd,
  type TaskPriority,
} from "@/lib/tasks-utils";

export function QuickAdd({
  todayKey,
  assignees,
  onAdd,
}: {
  todayKey: string;
  assignees: TaskAssignee[];
  onAdd: (data: {
    title: string;
    dueDate: string;
    dueTime: string;
    priority: TaskPriority;
    assigneeId: string | null;
  }) => void;
}) {
  const [raw, setRaw] = React.useState("");
  const [clearedDate, setClearedDate] = React.useState(false);
  const [clearedTime, setClearedTime] = React.useState(false);
  const [clearedPriority, setClearedPriority] = React.useState(false);
  const [clearedAssignee, setClearedAssignee] = React.useState(false);

  const parsed = React.useMemo(
    () => parseQuickAdd(raw, todayKey, assignees),
    [assignees, raw, todayKey],
  );

  const effectiveDate = clearedDate ? "" : parsed.dueDate;
  const effectiveTime = clearedTime || clearedDate ? "" : parsed.dueTime;
  const effectivePriority: TaskPriority = clearedPriority
    ? "Normal"
    : parsed.priority;
  const effectiveAssigneeId = clearedAssignee ? null : parsed.assigneeId;

  const assigneeName = effectiveAssigneeId
    ? assignees.find((a) => a.id === effectiveAssigneeId)?.name
    : null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!parsed.title.trim()) return;
    onAdd({
      title: parsed.title,
      dueDate: effectiveDate,
      dueTime: effectiveTime,
      priority: effectivePriority,
      assigneeId: effectiveAssigneeId,
    });
    setRaw("");
    setClearedDate(false);
    setClearedTime(false);
    setClearedPriority(false);
    setClearedAssignee(false);
  };

  return (
    <form
      onSubmit={handleSubmit}
      aria-label="Quick add task"
      className="shrink-0 rounded-[12px] border border-[#1C2733] bg-[#0D141B] px-3 py-1.5"
    >
      <div className="flex items-center gap-2">
        <label htmlFor="quick-add-input" className="sr-only">
          Quick add task
        </label>
        <input
          id="quick-add-input"
          type="text"
          value={raw}
          onChange={(e) => {
            setRaw(e.target.value);
            setClearedDate(false);
            setClearedTime(false);
            setClearedPriority(false);
            setClearedAssignee(false);
          }}
          placeholder='Quick add: e.g. "Call Amara tomorrow 3pm !high @Sarah"'
          className="h-8 flex-1 bg-transparent text-xs text-[#EAF0F6] placeholder:text-[#93A1B0]/70 focus:outline-none"
        />
        <button
          type="submit"
          disabled={!raw.trim()}
          className="inline-flex h-7 shrink-0 items-center gap-1 rounded-[8px] bg-[#1FD19A] px-2.5 text-xs font-semibold text-[#04241A] hover:bg-[#19B987] disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1FD19A]"
        >
          <Plus className="size-3.5" aria-hidden="true" />
          Add
        </button>
      </div>

      {raw.trim() && parsed.parsedAny && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-[#222D38] pt-2 text-[11px]">
          <span className="text-[#93A1B0]">Parsed:</span>
          {effectiveDate && (
            <button
              type="button"
              onClick={() => setClearedDate(true)}
              className="inline-flex items-center gap-1 rounded-[8px] border border-[#344453] bg-[#0A0F14] px-2 py-0.5 text-[#EAF0F6]"
            >
              Date: {effectiveDate}
              <X className="size-3 text-[#93A1B0]" />
            </button>
          )}
          {effectiveTime && (
            <button
              type="button"
              onClick={() => setClearedTime(true)}
              className="inline-flex items-center gap-1 rounded-[8px] border border-[#344453] bg-[#0A0F14] px-2 py-0.5 text-[#EAF0F6]"
            >
              Time: {formatTimeLabel(effectiveTime)}
              <X className="size-3 text-[#93A1B0]" />
            </button>
          )}
          {effectivePriority !== "Normal" && (
            <button
              type="button"
              onClick={() => setClearedPriority(true)}
              className="inline-flex items-center gap-1 rounded-[8px] border border-[#344453] bg-[#0A0F14] px-2 py-0.5 text-[#F5A524]"
            >
              Priority: {effectivePriority}
              <X className="size-3 text-[#93A1B0]" />
            </button>
          )}
          {assigneeName && (
            <button
              type="button"
              onClick={() => setClearedAssignee(true)}
              className="inline-flex items-center gap-1 rounded-[8px] border border-[#344453] bg-[#0A0F14] px-2 py-0.5 text-[#1FD19A]"
            >
              Assignee: {assigneeName}
              <X className="size-3 text-[#93A1B0]" />
            </button>
          )}
        </div>
      )}
    </form>
  );
}
