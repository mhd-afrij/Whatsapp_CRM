"use client";

import * as React from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronDown,
  ChevronRight,
  MoreHorizontal,
} from "lucide-react";
import type { TaskAssignee, WorkspaceTask } from "@/lib/tasks-data";
import {
  formatDayHeading,
  formatTimeLabel,
  getTaskGroup,
  isTaskOverdue,
  type TaskGroup,
  type TaskPriority,
} from "@/lib/tasks-utils";
import { cn } from "@/lib/utils";

type SortColumn =
  | "status"
  | "title"
  | "linked"
  | "dueDate"
  | "priority"
  | "assignee";

interface SortSpec {
  col: SortColumn;
  dir: "asc" | "desc";
}

const GROUPS_ORDER: TaskGroup[] = [
  "Overdue",
  "Today",
  "Upcoming",
  "No date",
  "Done",
];

const PRIORITY_RANK: Record<TaskPriority, number> = {
  High: 3,
  Medium: 2,
  Normal: 1,
};

export function ListView({
  tasks,
  todayKey,
  assignees,
  onToggleComplete,
  onSelectTask,
  onEditTask,
  onDuplicateTask,
  onRescheduleToday,
  onReassignTask,
  onRequestDelete,
  onRetrySave,
  onDiscardUnsaved,
}: {
  tasks: WorkspaceTask[];
  todayKey: string;
  assignees: TaskAssignee[];
  onToggleComplete: (taskId: string) => void;
  onSelectTask: (taskId: string) => void;
  onEditTask: (task: WorkspaceTask) => void;
  onDuplicateTask: (task: WorkspaceTask) => void;
  onRescheduleToday: (taskId: string) => void;
  onReassignTask: (taskId: string, assigneeId: string | null) => void;
  onRequestDelete: (task: WorkspaceTask) => void;
  onRetrySave: (taskId: string) => void;
  onDiscardUnsaved: (taskId: string) => void;
}) {
  const [sorts, setSorts] = React.useState<SortSpec[]>([
    { col: "dueDate", dir: "asc" },
  ]);
  const [collapsedGroups, setCollapsedGroups] = React.useState<
    Record<string, boolean>
  >({});
  const [openMenuId, setOpenMenuId] = React.useState<string | null>(null);
  const [reassignId, setReassignId] = React.useState<string | null>(null);

  const handleSort = (col: SortColumn, shiftKey: boolean) => {
    setSorts((prev) => {
      const existing = prev.find((s) => s.col === col);
      const nextDir: "asc" | "desc" =
        existing?.dir === "asc" ? "desc" : "asc";
      if (!shiftKey) {
        return [{ col, dir: nextDir }];
      }
      const others = prev.filter((s) => s.col !== col);
      return [...others, { col, dir: nextDir }];
    });
  };

  const sortIcon = (col: SortColumn) => {
    const found = sorts.find((s) => s.col === col);
    if (!found) {
      return <ArrowUpDown className="size-3 text-[#93A1B0]/60" />;
    }
    return found.dir === "asc" ? (
      <ArrowUp className="size-3 text-[#1FD19A]" />
    ) : (
      <ArrowDown className="size-3 text-[#1FD19A]" />
    );
  };

  const grouped = React.useMemo(() => {
    const map = new Map<TaskGroup, WorkspaceTask[]>();
    for (const g of GROUPS_ORDER) map.set(g, []);
    for (const t of tasks) {
      const g = getTaskGroup(t, todayKey);
      map.get(g)?.push(t);
    }

    const compare = (a: WorkspaceTask, b: WorkspaceTask): number => {
      for (const spec of sorts) {
        let cmp = 0;
        if (spec.col === "title") {
          cmp = a.title.localeCompare(b.title);
        } else if (spec.col === "status") {
          cmp = a.status.localeCompare(b.status);
        } else if (spec.col === "linked") {
          cmp = (a.linked?.name ?? "").localeCompare(b.linked?.name ?? "");
        } else if (spec.col === "dueDate") {
          cmp = (a.dueDate || "9999-99-99").localeCompare(
            b.dueDate || "9999-99-99",
          );
        } else if (spec.col === "priority") {
          cmp = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
        } else if (spec.col === "assignee") {
          const an =
            assignees.find((x) => x.id === a.assigneeId)?.name ?? "";
          const bn =
            assignees.find((x) => x.id === b.assigneeId)?.name ?? "";
          cmp = an.localeCompare(bn);
        }
        if (cmp !== 0) return spec.dir === "asc" ? cmp : -cmp;
      }
      return 0;
    };

    for (const g of GROUPS_ORDER) {
      map.get(g)?.sort(compare);
    }
    return map;
  }, [assignees, sorts, tasks, todayKey]);

  const toggleGroup = (g: TaskGroup) => {
    setCollapsedGroups((prev) => ({ ...prev, [g]: !prev[g] }));
  };

  const headers: Array<{ col: SortColumn; label: string }> = [
    { col: "status", label: "Done" },
    { col: "title", label: "Title" },
    { col: "linked", label: "Contact or lead" },
    { col: "dueDate", label: "Due date" },
    { col: "priority", label: "Priority" },
    { col: "assignee", label: "Assignee" },
  ];

  return (
    <div className="overflow-x-auto rounded-[12px] border border-[#222D38] bg-[#111820]">
      <table className="w-full min-w-[780px] border-collapse text-left text-xs">
        <thead className="border-b border-[#222D38] bg-[#0E151C] text-[#93A1B0]">
          <tr>
            {headers.map((h) => (
              <th key={h.col} className="px-3 py-2.5 font-medium">
                <button
                  type="button"
                  onClick={(e) => handleSort(h.col, e.shiftKey)}
                  className="inline-flex items-center gap-1 hover:text-[#EAF0F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1FD19A]"
                >
                  <span>{h.label}</span>
                  {sortIcon(h.col)}
                </button>
              </th>
            ))}
            <th className="px-3 py-2.5 font-medium">
              <button
                type="button"
                onClick={(e) => handleSort("status", e.shiftKey)}
                className="inline-flex items-center gap-1 hover:text-[#EAF0F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1FD19A]"
              >
                <span>Status</span>
                {sortIcon("status")}
              </button>
            </th>
            <th className="w-12 px-3 py-2.5 text-right font-medium">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>

        <tbody>
          {GROUPS_ORDER.map((group) => {
            const list = grouped.get(group) ?? [];
            const collapsed = Boolean(collapsedGroups[group]);
            return (
              <React.Fragment key={group}>
                <tr className="border-b border-[#222D38] bg-[#0A0F14]/70">
                  <td colSpan={8} className="px-3 py-2">
                    <button
                      type="button"
                      onClick={() => toggleGroup(group)}
                      aria-expanded={!collapsed}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#EAF0F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1FD19A]"
                    >
                      {collapsed ? (
                        <ChevronRight className="size-3.5 text-[#93A1B0]" />
                      ) : (
                        <ChevronDown className="size-3.5 text-[#93A1B0]" />
                      )}
                      <span>{group}</span>
                      <span className="rounded-[6px] border border-[#222D38] bg-[#111820] px-1.5 py-0.5 text-[11px] font-medium text-[#93A1B0] tabular-nums">
                        {list.length}
                      </span>
                    </button>
                  </td>
                </tr>

                {!collapsed &&
                  list.map((task) => {
                    const overdue = isTaskOverdue(task, todayKey);
                    const assignee = assignees.find(
                      (a) => a.id === task.assigneeId,
                    );
                    const statusText =
                      task.status === "done"
                        ? "Done"
                        : overdue
                          ? "Overdue"
                          : "Open";

                    return (
                      <tr
                        key={task.id}
                        className="border-b border-[#222D38]/70 transition-colors hover:bg-[#16202A]/50"
                      >
                        <td className="px-3 py-2.5">
                          <input
                            type="checkbox"
                            checked={task.status === "done"}
                            onChange={() => onToggleComplete(task.id)}
                            aria-label={`Mark ${task.title} ${task.status === "done" ? "open" : "done"}`}
                            className="size-4 accent-[#1FD19A]"
                          />
                        </td>

                        <td className="px-3 py-2.5">
                          <div className="flex flex-col gap-0.5">
                            <button
                              type="button"
                              onClick={() => onSelectTask(task.id)}
                              className={cn(
                                "text-left font-medium text-[#EAF0F6] hover:text-[#1FD19A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1FD19A]",
                                task.status === "done" &&
                                  "line-through text-[#93A1B0]",
                              )}
                            >
                              {task.title}
                            </button>
                            {task.syncState === "failed" && (
                              <div className="flex items-center gap-2 text-[11px] text-[#FF8A8F]">
                                <span>Not saved</span>
                                <button
                                  type="button"
                                  onClick={() => onRetrySave(task.id)}
                                  className="underline hover:text-[#EAF0F6]"
                                >
                                  Retry
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDiscardUnsaved(task.id)}
                                  className="text-[#93A1B0] underline hover:text-[#EAF0F6]"
                                >
                                  Discard
                                </button>
                              </div>
                            )}
                          </div>
                        </td>

                        <td className="px-3 py-2.5 text-[#93A1B0]">
                          {task.linked ? (
                            task.linked.deleted ? (
                              <span className="italic text-[#FF8A8F]">
                                Record deleted
                              </span>
                            ) : (
                              <span className="text-[#EAF0F6]">
                                {task.linked.name}{" "}
                                <span className="text-[11px] text-[#93A1B0]">
                                  ({task.linked.type})
                                </span>
                              </span>
                            )
                          ) : (
                            <span>None</span>
                          )}
                        </td>

                        <td className="whitespace-nowrap px-3 py-2.5 text-[#EAF0F6] tabular-nums">
                          {task.dueDate ? (
                            <span>
                              {formatDayHeading(task.dueDate)}
                              {task.dueTime
                                ? ` · ${formatTimeLabel(task.dueTime)}`
                                : ""}
                            </span>
                          ) : (
                            <span className="text-[#93A1B0]">No date</span>
                          )}
                        </td>

                        <td className="px-3 py-2.5">
                          <span
                            className={cn(
                              "inline-flex whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-medium",
                              task.priority === "High"
                                ? "border-[#FF8A8F]/45 bg-[#FF8A8F]/10 text-[#FF8A8F]"
                                : task.priority === "Medium"
                                  ? "border-[#F5A524]/45 bg-[#F5A524]/10 text-[#F5A524]"
                                  : "border-[#344453] bg-[#0A0F14] text-[#93A1B0]",
                            )}
                          >
                            {task.priority}
                          </span>
                        </td>

                        <td className="px-3 py-2.5">
                          {reassignId === task.id ? (
                            <select
                              aria-label={`Reassign ${task.title}`}
                              value={task.assigneeId ?? ""}
                              onChange={(e) => {
                                onReassignTask(
                                  task.id,
                                  e.target.value || null,
                                );
                                setReassignId(null);
                              }}
                              onBlur={() => setReassignId(null)}
                              autoFocus
                              className="h-7 rounded-[6px] border border-[#344453] bg-[#0A0F14] px-2 text-xs text-[#EAF0F6]"
                            >
                              <option value="">Unassigned</option>
                              {assignees.map((a) => (
                                <option key={a.id} value={a.id}>
                                  {a.name}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span className="text-[#EAF0F6]">
                              {assignee?.name ?? "Unassigned"}
                            </span>
                          )}
                        </td>

                        <td className="px-3 py-2.5">
                          <span
                            className={cn(
                              "inline-flex whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-medium",
                              statusText === "Done"
                                ? "border-[#1FD19A]/40 bg-[#1FD19A]/10 text-[#1FD19A]"
                                : statusText === "Overdue"
                                  ? "border-[#F5A524]/45 bg-[#F5A524]/10 text-[#F5A524]"
                                  : "border-[#222D38] bg-[#0A0F14] text-[#93A1B0]",
                            )}
                          >
                            {statusText}
                          </span>
                        </td>

                        <td className="relative px-3 py-2.5 text-right">
                          <button
                            type="button"
                            aria-label={`Actions for ${task.title}`}
                            onClick={() =>
                              setOpenMenuId((cur) =>
                                cur === task.id ? null : task.id,
                              )
                            }
                            className="rounded-[6px] p-1 text-[#93A1B0] hover:bg-[#16202A] hover:text-[#EAF0F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1FD19A]"
                          >
                            <MoreHorizontal className="size-4" />
                          </button>

                          {openMenuId === task.id && (
                            <div
                              role="menu"
                              className="absolute right-3 top-9 z-30 w-44 rounded-[10px] border border-[#344453] bg-[#0E151C] p-1 text-left shadow-xl"
                            >
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setOpenMenuId(null);
                                  onEditTask(task);
                                }}
                                className="block w-full rounded-[6px] px-2.5 py-1.5 text-xs text-[#EAF0F6] hover:bg-[#16202A]"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setOpenMenuId(null);
                                  onDuplicateTask(task);
                                }}
                                className="block w-full rounded-[6px] px-2.5 py-1.5 text-xs text-[#EAF0F6] hover:bg-[#16202A]"
                              >
                                Duplicate
                              </button>
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setOpenMenuId(null);
                                  onRescheduleToday(task.id);
                                }}
                                className="block w-full rounded-[6px] px-2.5 py-1.5 text-xs text-[#EAF0F6] hover:bg-[#16202A]"
                              >
                                Reschedule to today
                              </button>
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setOpenMenuId(null);
                                  setReassignId(task.id);
                                }}
                                className="block w-full rounded-[6px] px-2.5 py-1.5 text-xs text-[#EAF0F6] hover:bg-[#16202A]"
                              >
                                Reassign
                              </button>
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setOpenMenuId(null);
                                  onRequestDelete(task);
                                }}
                                className="block w-full rounded-[6px] px-2.5 py-1.5 text-xs text-[#FF8A8F] hover:bg-[#16202A]"
                              >
                                Delete
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
              </React.Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
