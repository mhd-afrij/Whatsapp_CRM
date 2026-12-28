"use client";

import * as React from "react";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { AppShell } from "@/components/crm/AppShell";
import { useTasksStore } from "@/hooks/useTasksStore";
import type { WorkspaceTask } from "@/lib/tasks-data";
import {
  addDays,
  addMonths,
  formatDayHeading,
  formatRangeLabel,
  formatTimeLabel,
  isTaskOverdue,
} from "@/lib/tasks-utils";
import type { AppNotification } from "@/components/crm/NotificationsBell";
import { FilterBar } from "@/components/tasks/FilterBar";
import { QuickAdd } from "@/components/tasks/QuickAdd";
import { CalendarView } from "@/components/tasks/CalendarView";
import { ListView } from "@/components/tasks/ListView";
import { ProductivityStrip } from "@/components/tasks/ProductivityStrip";
import {
  DaySummary,
  TaskDetailSheet,
  TaskFormSheet,
} from "@/components/tasks/SidePanel";
import { cn } from "@/lib/utils";

export default function TasksPage() {
  const store = useTasksStore();

  const [formOpen, setFormOpen] = React.useState(false);
  const [editingTask, setEditingTask] = React.useState<WorkspaceTask | null>(
    null,
  );
  const [prefillDate, setPrefillDate] = React.useState("");
  const [prefillTime, setPrefillTime] = React.useState("");
  const [detailTaskId, setDetailTaskId] = React.useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] =
    React.useState<WorkspaceTask | null>(null);

  const detailTask = React.useMemo(
    () => store.tasks.find((t) => t.id === detailTaskId) ?? null,
    [detailTaskId, store.tasks],
  );

  const openNewTask = React.useCallback(
    (dateKey = store.selectedDate, time = "") => {
      setEditingTask(null);
      setPrefillDate(dateKey);
      setPrefillTime(time);
      setFormOpen(true);
    },
    [store.selectedDate],
  );

  const navigatePeriod = React.useCallback(
    (dir: -1 | 1) => {
      if (store.calendarMode === "month") {
        store.setAnchorDate((cur) => addMonths(cur, dir));
      } else if (store.calendarMode === "week") {
        store.setAnchorDate((cur) => addDays(cur, dir * 7));
      } else {
        store.setAnchorDate((cur) => addDays(cur, dir));
        store.setSelectedDate((cur) => addDays(cur, dir));
      }
    },
    [store],
  );

  // Global keyboard shortcuts: N = New task, T = Today, Escape = close sheets/dialogs
  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if (e.key === "Escape") {
        if (deleteTarget) setDeleteTarget(null);
        else if (formOpen) setFormOpen(false);
        else if (detailTaskId) setDetailTaskId(null);
        return;
      }

      if (isInput || e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === "n" || e.key === "N") {
        e.preventDefault();
        openNewTask(store.selectedDate, "");
      } else if (e.key === "t" || e.key === "T") {
        e.preventDefault();
        store.setAnchorDate(store.todayKey);
        store.setSelectedDate(store.todayKey);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [deleteTarget, detailTaskId, formOpen, openNewTask, store]);

  const rangeLabel = formatRangeLabel(
    store.calendarMode,
    store.anchorDate,
    store.weekStartsOn,
  );

  // Open tasks that are overdue or due today, shown in the bell's panel.
  // Built from the full task list so they stay visible whatever the filters are.
  const notifications = React.useMemo<AppNotification[]>(
    () =>
      store.tasks
        .filter(
          (t) =>
            t.status === "open" &&
            Boolean(t.dueDate) &&
            t.dueDate <= store.todayKey,
        )
        .sort(
          (a, b) =>
            a.dueDate.localeCompare(b.dueDate) ||
            a.dueTime.localeCompare(b.dueTime),
        )
        .slice(0, 8)
        .map((t) => {
          const overdue = isTaskOverdue(t, store.todayKey);
          const when = t.dueTime ? ` at ${formatTimeLabel(t.dueTime)}` : "";
          return {
            id: t.id,
            title: t.title,
            detail: `${overdue ? "Overdue" : "Due today"} · ${formatDayHeading(t.dueDate)}${when}`,
            tone: overdue ? "danger" : "warning",
            onSelect: () => setDetailTaskId(t.id),
          };
        }),
    [store.tasks, store.todayKey],
  );

  return (
    <AppShell
      searchPlaceholder="Search tasks or linked records..."
      searchValue={store.filters.search}
      onSearchChange={(val) =>
        store.setFilters({ ...store.filters, search: val })
      }
      notifications={notifications}
      fullBleed
    >
      <div className="flex h-full min-h-0 flex-col gap-3 overflow-hidden bg-[#0A0F14] p-4 text-[#EAF0F6] sm:p-5">
        <header className="flex shrink-0 flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#1FD19A]">
              Follow-ups
            </p>
            <h1 className="text-2xl font-semibold tracking-tight text-[#EAF0F6]">
              Tasks & Calendar
            </h1>
            <p className="mt-1 max-w-xl text-[13px] leading-5 text-[#93A1B0]">
              Track due, overdue, and upcoming follow-ups across contacts and
              leads.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="View switch"
              className="inline-flex rounded-[10px] border border-[#222D38] bg-[#111820] p-0.5"
            >
              {(["calendar", "list"] as const).map((vm) => (
                <button
                  key={vm}
                  type="button"
                  aria-pressed={store.viewMode === vm}
                  onClick={() => store.setViewMode(vm)}
                  className={cn(
                    "rounded-[8px] px-3 py-1.5 text-xs font-medium capitalize transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1FD19A]",
                    store.viewMode === vm
                      ? "bg-[#1FD19A] text-[#04241A]"
                      : "text-[#93A1B0] hover:text-[#EAF0F6]",
                  )}
                >
                  {vm}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 rounded-[10px] border border-[#222D38] bg-[#111820] px-1.5 py-1">
              <button
                type="button"
                onClick={() => {
                  store.setAnchorDate(store.todayKey);
                  store.setSelectedDate(store.todayKey);
                }}
                className="rounded-[6px] px-2 py-1 text-xs font-medium text-[#EAF0F6] hover:bg-[#16202A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1FD19A]"
              >
                Today
              </button>
              <button
                type="button"
                aria-label="Previous period"
                onClick={() => navigatePeriod(-1)}
                className="rounded-[6px] p-1 text-[#93A1B0] hover:bg-[#16202A] hover:text-[#EAF0F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1FD19A]"
              >
                <ChevronLeft className="size-4" />
              </button>
              <span
                data-testid="calendar-range-label"
                className="min-w-[132px] text-center text-xs font-medium text-[#EAF0F6] tabular-nums"
              >
                {rangeLabel}
              </span>
              <button
                type="button"
                aria-label="Next period"
                onClick={() => navigatePeriod(1)}
                className="rounded-[6px] p-1 text-[#93A1B0] hover:bg-[#16202A] hover:text-[#EAF0F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1FD19A]"
              >
                <ChevronRight className="size-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={() =>
                store.setWeekStartsOn((w) =>
                  w === "monday" ? "sunday" : "monday",
                )
              }
              title="Toggle week start day"
              className="h-9 rounded-[10px] border border-[#222D38] bg-[#111820] px-2.5 text-xs text-[#93A1B0] hover:text-[#EAF0F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1FD19A]"
            >
              Week: {store.weekStartsOn === "monday" ? "Mon" : "Sun"}
            </button>

            <button
              type="button"
              onClick={() => openNewTask(store.selectedDate, "")}
              className="inline-flex h-9 items-center gap-1.5 rounded-[10px] bg-[#1FD19A] px-3.5 text-xs font-semibold text-[#04241A] hover:bg-[#19B987] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1FD19A]"
            >
              <Plus className="size-3.5" aria-hidden="true" />
              New task
            </button>
          </div>
        </header>

        <FilterBar
          filters={store.filters}
          onChange={store.setFilters}
          assignees={store.assignees}
          counts={store.counts}
        />

        <QuickAdd
          todayKey={store.todayKey}
          assignees={store.assignees}
          onAdd={(parsed) => {
            store.createTask(parsed);
          }}
        />

        <div className="flex min-h-0 flex-1 flex-col gap-3 lg:flex-row">
          {store.viewMode === "calendar" ? (
            <>
              <CalendarView
                mode={store.calendarMode}
                onModeChange={store.setCalendarMode}
                weekStartsOn={store.weekStartsOn}
                anchorDate={store.anchorDate}
                selectedDate={store.selectedDate}
                todayKey={store.todayKey}
                tasks={store.filteredTasks}
                assignees={store.assignees}
                onSelectDate={(dk) => store.setSelectedDate(dk)}
                onPrefillNewTask={(dk, tm) => openNewTask(dk, tm ?? "")}
                onSelectTask={(id) => setDetailTaskId(id)}
                onRescheduleTask={(id, dk, tm) =>
                  store.rescheduleTask(id, dk, tm)
                }
              />
              <DaySummary
                selectedDate={store.selectedDate}
                todayKey={store.todayKey}
                tasks={store.filteredTasks}
                assignees={store.assignees}
                onSelectTask={(id) => setDetailTaskId(id)}
                onToggleComplete={(id) => store.completeTask(id)}
                onNewTaskForDay={(dk) => openNewTask(dk, "")}
              />
            </>
          ) : (
            <div className="min-h-0 flex-1 overflow-y-auto">
              <ListView
                tasks={store.filteredTasks}
                todayKey={store.todayKey}
                assignees={store.assignees}
                onToggleComplete={(id) => store.completeTask(id)}
                onSelectTask={(id) => setDetailTaskId(id)}
                onEditTask={(t) => {
                  setEditingTask(t);
                  setFormOpen(true);
                }}
                onDuplicateTask={(t) => {
                  store.createTask({
                    title: `${t.title} (copy)`,
                    description: t.description,
                    dueDate: t.dueDate,
                    dueTime: t.dueTime,
                    priority: t.priority,
                    assigneeId: t.assigneeId,
                    linked: t.linked,
                    reminder: t.reminder,
                    recurrence: t.recurrence,
                  });
                }}
                onRescheduleToday={(id) =>
                  store.rescheduleTask(id, store.todayKey)
                }
                onReassignTask={(id, assigneeId) =>
                  store.updateTask(id, { assigneeId })
                }
                onRequestDelete={(t) => setDeleteTarget(t)}
                onRetrySave={(id) => store.retrySave(id)}
                onDiscardUnsaved={(id) => store.discardUnsaved(id)}
              />
            </div>
          )}
        </div>

        <ProductivityStrip tasks={store.tasks} todayKey={store.todayKey} />

        <TaskFormSheet
          key={`${editingTask?.id ?? "new"}-${prefillDate}-${prefillTime}-${formOpen ? "open" : "closed"}`}
          open={formOpen}
          initialTask={editingTask}
          prefillDate={prefillDate}
          prefillTime={prefillTime}
          assignees={store.assignees}
          linkedOptions={store.linkedOptions}
          onClose={() => setFormOpen(false)}
          onSubmit={(data) => {
            if (editingTask) {
              store.updateTask(editingTask.id, data);
            } else {
              store.createTask(data);
            }
          }}
        />

        <TaskDetailSheet
          task={detailTask}
          todayKey={store.todayKey}
          assignees={store.assignees}
          activities={store.activities}
          onClose={() => setDetailTaskId(null)}
          onEdit={(t) => {
            setDetailTaskId(null);
            setEditingTask(t);
            setFormOpen(true);
          }}
          onToggleComplete={(id) => store.completeTask(id)}
          onAddSubtask={(id, title) => store.addSubtask(id, title)}
          onToggleSubtask={(id, sid) => store.toggleSubtask(id, sid)}
          onRemoveSubtask={(id, sid) => store.removeSubtask(id, sid)}
          onAddComment={(id, body) => store.addComment(id, body)}
        />

        {deleteTarget && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Confirm delete task"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          >
            <div className="w-full max-w-sm rounded-[12px] border border-[#222D38] bg-[#111820] p-5 text-[#EAF0F6] shadow-2xl">
              <h2 className="text-sm font-semibold">Delete task?</h2>
              <p className="mt-1.5 text-xs text-[#93A1B0]">
                Deleting &ldquo;{deleteTarget.title}&rdquo; will permanently
                remove the task and its reminders.
              </p>
              <div className="mt-4 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDeleteTarget(null)}
                  className="rounded-[8px] border border-[#222D38] px-3 py-1.5 text-xs text-[#93A1B0] hover:text-[#EAF0F6]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    store.deleteTask(deleteTarget.id);
                    setDeleteTarget(null);
                  }}
                  className="rounded-[8px] bg-[#FF8A8F] px-3 py-1.5 text-xs font-semibold text-[#04241A]"
                >
                  Delete
                </button>
              </div>
            </div>
          </div>
        )}

        {store.undoState && (
          <div className="pointer-events-none fixed inset-x-0 bottom-5 z-50 flex justify-center px-4">
            <div
              role="status"
              className="pointer-events-auto flex items-center gap-3 rounded-[12px] border border-[#344453] bg-[#111820] px-4 py-2.5 text-xs text-[#EAF0F6] shadow-xl"
            >
              <span>
                <strong className="font-semibold">
                  {store.undoState.taskTitle}
                </strong>{" "}
                marked done
              </span>
              <button
                type="button"
                onClick={store.undoComplete}
                className="rounded-[8px] bg-[#1FD19A] px-2.5 py-1 font-semibold text-[#04241A] hover:bg-[#19B987]"
              >
                Undo
              </button>
              <button
                type="button"
                aria-label="Dismiss undo"
                onClick={store.dismissUndo}
                className="text-[#93A1B0] hover:text-[#EAF0F6]"
              >
                ×
              </button>
            </div>
          </div>
        )}

        <div aria-live="polite" aria-atomic="true" className="sr-only">
          {store.announcement}
        </div>
      </div>
    </AppShell>
  );
}
