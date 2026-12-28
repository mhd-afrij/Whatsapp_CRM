"use client";

import { Search, X } from "lucide-react";
import type { TaskAssignee } from "@/lib/tasks-data";
import type { TasksFilterState } from "@/hooks/useTasksStore";
import type { TaskPriority } from "@/lib/tasks-utils";
import { cn } from "@/lib/utils";

export function FilterBar({
  filters,
  onChange,
  assignees,
  counts,
}: {
  filters: TasksFilterState;
  onChange: (next: TasksFilterState) => void;
  assignees: TaskAssignee[];
  counts: { total: number; open: number; done: number; overdue: number };
}) {
  const statusChips: Array<{
    id: TasksFilterState["status"];
    label: string;
    count: number;
  }> = [
    { id: "all", label: "All", count: counts.total },
    { id: "open", label: "Open", count: counts.open },
    { id: "overdue", label: "Overdue", count: counts.overdue },
    { id: "done", label: "Done", count: counts.done },
  ];

  const activeRemovables: Array<{ key: string; label: string; clear: () => void }> = [];
  if (filters.assigneeId !== "all") {
    const name =
      assignees.find((a) => a.id === filters.assigneeId)?.name ?? "Assignee";
    activeRemovables.push({
      key: "assignee",
      label: `Assignee: ${name}`,
      clear: () => onChange({ ...filters, assigneeId: "all" }),
    });
  }
  if (filters.status !== "all") {
    activeRemovables.push({
      key: "status",
      label: `Status: ${filters.status}`,
      clear: () => onChange({ ...filters, status: "all" }),
    });
  }
  if (filters.priority !== "all") {
    activeRemovables.push({
      key: "priority",
      label: `Priority: ${filters.priority}`,
      clear: () => onChange({ ...filters, priority: "all" }),
    });
  }
  if (filters.linkedType !== "all") {
    activeRemovables.push({
      key: "linked",
      label: `Linked: ${filters.linkedType}`,
      clear: () => onChange({ ...filters, linkedType: "all" }),
    });
  }
  if (filters.search.trim()) {
    activeRemovables.push({
      key: "search",
      label: `Search: "${filters.search.trim()}"`,
      clear: () => onChange({ ...filters, search: "" }),
    });
  }

  return (
    <section
      aria-label="Task filters"
      className="flex shrink-0 flex-col gap-2 rounded-[12px] border border-[#1C2733] bg-[#0D141B] px-3 py-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Status filters"
          className="flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:pb-0"
        >
          {statusChips.map((chip) => {
            const active = filters.status === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onChange({ ...filters, status: chip.id })}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1.5 rounded-[8px] border px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1FD19A]",
                  active
                    ? "border-[#1FD19A]/60 bg-[#1FD19A]/15 text-[#1FD19A]"
                    : "border-[#1C2733] bg-[#0A1016] text-[#93A1B0] hover:text-[#EAF0F6]",
                )}
              >
                <span>{chip.label}</span>
                <span className="tabular-nums opacity-80">{chip.count}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-[#93A1B0]"
              aria-hidden="true"
            />
            <label htmlFor="tasks-search" className="sr-only">
              Search tasks by title or linked name
            </label>
            <input
              id="tasks-search"
              type="search"
              value={filters.search}
              onChange={(e) => onChange({ ...filters, search: e.target.value })}
              placeholder="Search title or contact/lead..."
              className="h-8 w-44 rounded-[8px] border border-[#243140] bg-[#0A1016] pl-8 pr-2.5 text-xs text-[#EAF0F6] placeholder:text-[#93A1B0]/70 focus-visible:border-[#1FD19A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1FD19A] sm:w-52"
            />
          </div>

          <label htmlFor="filter-assignee" className="sr-only">
            Filter by assignee
          </label>
          <select
            id="filter-assignee"
            value={filters.assigneeId}
            onChange={(e) =>
              onChange({ ...filters, assigneeId: e.target.value })
            }
            className="h-8 rounded-[8px] border border-[#243140] bg-[#0A1016] px-2.5 text-xs text-[#EAF0F6] focus-visible:border-[#1FD19A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1FD19A]"
          >
            <option value="all">All assignees</option>
            {assignees.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>

          <label htmlFor="filter-priority" className="sr-only">
            Filter by priority
          </label>
          <select
            id="filter-priority"
            value={filters.priority}
            onChange={(e) =>
              onChange({
                ...filters,
                priority: e.target.value as "all" | TaskPriority,
              })
            }
            className="h-8 rounded-[8px] border border-[#243140] bg-[#0A1016] px-2.5 text-xs text-[#EAF0F6] focus-visible:border-[#1FD19A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1FD19A]"
          >
            <option value="all">All priorities</option>
            <option value="High">High</option>
            <option value="Medium">Medium</option>
            <option value="Normal">Normal</option>
          </select>

          <label htmlFor="filter-linked" className="sr-only">
            Filter by linked record type
          </label>
          <select
            id="filter-linked"
            value={filters.linkedType}
            onChange={(e) =>
              onChange({
                ...filters,
                linkedType: e.target.value as TasksFilterState["linkedType"],
              })
            }
            className="h-8 rounded-[8px] border border-[#243140] bg-[#0A1016] px-2.5 text-xs text-[#EAF0F6] focus-visible:border-[#1FD19A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1FD19A]"
          >
            <option value="all">All records</option>
            <option value="contact">Contact</option>
            <option value="lead">Lead</option>
            <option value="none">No record</option>
          </select>
        </div>
      </div>

      {activeRemovables.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 border-t border-[#222D38] pt-2">
          <span className="text-[11px] text-[#93A1B0]">Active:</span>
          {activeRemovables.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={chip.clear}
              className="inline-flex items-center gap-1 rounded-[8px] border border-[#344453] bg-[#16202A] px-2 py-0.5 text-[11px] text-[#EAF0F6] hover:border-[#1FD19A]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1FD19A]"
            >
              <span>{chip.label}</span>
              <X className="size-3 text-[#93A1B0]" aria-hidden="true" />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
