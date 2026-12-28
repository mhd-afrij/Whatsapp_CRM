"use client";

import * as React from "react";
import Link from "next/link";
import { Plus, Trash2 } from "lucide-react";
import {
  RECURRENCE_LABELS,
  REMINDER_LABELS,
  type TaskActivityEntry,
  type TaskAssignee,
  type TaskLinkedRecord,
  type WorkspaceTask,
} from "@/lib/tasks-data";
import {
  formatDayHeading,
  formatTimeLabel,
  isTaskOverdue,
  type TaskPriority,
  type TaskRecurrence,
  type TaskReminder,
  type TaskStatus,
} from "@/lib/tasks-utils";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

export function DaySummary({
  selectedDate,
  todayKey,
  tasks,
  assignees,
  onSelectTask,
  onToggleComplete,
  onNewTaskForDay,
}: {
  selectedDate: string;
  todayKey: string;
  tasks: WorkspaceTask[];
  assignees: TaskAssignee[];
  onSelectTask: (taskId: string) => void;
  onToggleComplete: (taskId: string) => void;
  onNewTaskForDay: (dateKey: string) => void;
}) {
  const dayTasks = React.useMemo(
    () => tasks.filter((t) => t.dueDate === selectedDate),
    [selectedDate, tasks],
  );

  return (
    <aside
      aria-label="Selected day tasks"
      className="flex min-h-0 w-full shrink-0 flex-col rounded-[14px] border border-[#1C2733] bg-[#0D141B] p-4 lg:w-[320px] xl:w-[340px]"
    >
      <div className="flex items-center justify-between gap-2 border-b border-[#1C2733] pb-3">
        <div>
          <h2 className="text-sm font-semibold text-[#EAF0F6]">
            {formatDayHeading(selectedDate)}
          </h2>
          <p className="text-xs text-[#93A1B0] tabular-nums">
            {dayTasks.length} {dayTasks.length === 1 ? "task" : "tasks"} scheduled
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNewTaskForDay(selectedDate)}
          className="inline-flex items-center gap-1 rounded-[8px] border border-[#243140] bg-[#0A1016] px-2.5 py-1.5 text-xs font-medium text-[#EAF0F6] hover:border-[#1FD19A]/60 hover:text-[#1FD19A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1FD19A]"
        >
          <Plus className="size-3.5" />
          New task
        </button>
      </div>

      <div className="mt-3 flex-1 space-y-2 overflow-y-auto [scrollbar-color:#223040_transparent] [scrollbar-width:thin]">
        {dayTasks.length === 0 ? (
          <div className="flex flex-col items-center gap-2.5 rounded-[12px] border border-dashed border-[#243140] px-4 py-8 text-center">
            <p className="text-xs text-[#93A1B0]">
              No tasks scheduled for this day.
            </p>
            <button
              type="button"
              onClick={() => onNewTaskForDay(selectedDate)}
              className="inline-flex items-center gap-1 rounded-[8px] bg-[#1FD19A]/15 px-3 py-1.5 text-xs font-medium text-[#1FD19A] hover:bg-[#1FD19A]/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1FD19A]"
            >
              <Plus className="size-3.5" aria-hidden="true" />
              Add New Task
            </button>
          </div>
        ) : (
          dayTasks.map((t) => {
            const overdue = isTaskOverdue(t, todayKey);
            const assignee = assignees.find((a) => a.id === t.assigneeId);
            return (
              <div
                key={t.id}
                className="flex items-start gap-2.5 rounded-[10px] border border-[#1C2733] bg-[#0A1016] p-2.5 transition-colors hover:border-[#2E3D4C]"
              >
                <input
                  type="checkbox"
                  checked={t.status === "done"}
                  onChange={() => onToggleComplete(t.id)}
                  aria-label={`Mark ${t.title} ${t.status === "done" ? "open" : "done"}`}
                  className="mt-0.5 size-4 accent-[#1FD19A]"
                />
                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => onSelectTask(t.id)}
                    className={cn(
                      "text-left text-xs font-medium text-[#EAF0F6] hover:text-[#1FD19A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1FD19A]",
                      t.status === "done" && "line-through text-[#93A1B0]",
                    )}
                  >
                    {t.title}
                  </button>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-[#93A1B0]">
                    {t.dueTime && (
                      <span className="tabular-nums text-[#C9D3DE]">
                        {formatTimeLabel(t.dueTime)}
                      </span>
                    )}
                    <span
                      className={cn(
                        "rounded-full border px-1.5 py-0.5 text-[10px] font-medium",
                        t.priority === "High"
                          ? "border-[#FF8A8F]/40 bg-[#FF8A8F]/10 text-[#FF8A8F]"
                          : t.priority === "Medium"
                            ? "border-[#F5A524]/40 bg-[#F5A524]/10 text-[#F5A524]"
                            : "border-[#243140] bg-[#0D141B] text-[#93A1B0]",
                      )}
                    >
                      {t.priority}
                    </span>
                    {overdue && (
                      <span className="font-medium text-[#F5A524]">Overdue</span>
                    )}
                    {assignee && <span>· {assignee.name}</span>}
                  </div>
                  {t.linked && !t.linked.deleted && (
                    <p className="mt-1 truncate text-[11px] text-[#6F7F90]">
                      Linked {t.linked.type}:{" "}
                      <span className="text-[#93A1B0]">{t.linked.name}</span>
                    </p>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}

export function TaskFormSheet({
  open,
  initialTask,
  prefillDate,
  prefillTime,
  assignees,
  linkedOptions,
  onClose,
  onSubmit,
}: {
  open: boolean;
  initialTask: WorkspaceTask | null;
  prefillDate: string;
  prefillTime: string;
  assignees: TaskAssignee[];
  linkedOptions: TaskLinkedRecord[];
  onClose: () => void;
  onSubmit: (data: {
    title: string;
    description: string;
    dueDate: string;
    dueTime: string;
    priority: TaskPriority;
    assigneeId: string | null;
    linked: TaskLinkedRecord | null;
    status: TaskStatus;
    reminder: TaskReminder;
    recurrence: TaskRecurrence;
  }) => void;
}) {
  const [title, setTitle] = React.useState(initialTask?.title ?? "");
  const [description, setDescription] = React.useState(
    initialTask?.description ?? "",
  );
  const [dueDate, setDueDate] = React.useState(
    initialTask?.dueDate ?? prefillDate,
  );
  const [dueTime, setDueTime] = React.useState(
    initialTask?.dueTime ?? prefillTime,
  );
  const [priority, setPriority] = React.useState<TaskPriority>(
    initialTask?.priority ?? "Medium",
  );
  const [assigneeId, setAssigneeId] = React.useState<string>(
    initialTask?.assigneeId ?? assignees[0]?.id ?? "",
  );
  const [linkedSearch, setLinkedSearch] = React.useState("");
  const [selectedLinkedId, setSelectedLinkedId] = React.useState<string>(
    initialTask?.linked?.id ?? "",
  );
  const [status, setStatus] = React.useState<TaskStatus>(
    initialTask?.status ?? "open",
  );
  const [reminder, setReminder] = React.useState<TaskReminder>(
    initialTask?.reminder ?? "none",
  );
  const [recurrence, setRecurrence] = React.useState<TaskRecurrence>(
    initialTask?.recurrence ?? "none",
  );

  const [titleError, setTitleError] = React.useState<string | null>(null);
  const [timeError, setTimeError] = React.useState<string | null>(null);

  const filteredLinked = React.useMemo(() => {
    const q = linkedSearch.trim().toLowerCase();
    if (!q) return linkedOptions;
    return linkedOptions.filter((r) => r.name.toLowerCase().includes(q));
  }, [linkedOptions, linkedSearch]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    let hasError = false;
    if (!title.trim()) {
      setTitleError("Title is required.");
      hasError = true;
    } else {
      setTitleError(null);
    }
    if (dueTime.trim() && !dueDate.trim()) {
      setTimeError("Due time requires a due date.");
      hasError = true;
    } else {
      setTimeError(null);
    }
    if (hasError) return;

    const linked =
      linkedOptions.find((l) => l.id === selectedLinkedId) ?? null;

    onSubmit({
      title: title.trim(),
      description: description.trim(),
      dueDate: dueDate.trim(),
      dueTime: dueTime.trim(),
      priority,
      assigneeId: assigneeId || null,
      linked,
      status,
      reminder,
      recurrence,
    });
    onClose();
  };

  return (
    <Sheet open={open} onOpenChange={(v) => (!v ? onClose() : undefined)}>
      <SheetContent
        title={initialTask ? "Edit task" : "New task"}
        className="left-auto right-0 w-full max-w-md overflow-y-auto border-l border-r-0 border-[#222D38] bg-[#111820] p-5 text-[#EAF0F6] dark:border-[#222D38] dark:bg-[#111820]"
      >
        <div className="pr-8">
          <h2 className="text-base font-semibold text-[#EAF0F6]">
            {initialTask ? "Edit task" : "New task"}
          </h2>
          <p className="mt-0.5 text-xs text-[#93A1B0]">
            Set due date, reminder, recurrence, and linked contact or lead.
          </p>
        </div>

        <form onSubmit={handleSubmit} noValidate className="mt-4 space-y-3.5">
          <div>
            <label
              htmlFor="task-form-title"
              className="mb-1 block text-xs font-medium text-[#93A1B0]"
            >
              Title
            </label>
            <input
              id="task-form-title"
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (titleError) setTitleError(null);
              }}
              placeholder="Follow up on WhatsApp proposal"
              className="w-full rounded-[10px] border border-[#344453] bg-[#0A0F14] px-3 py-2 text-sm text-[#EAF0F6] focus-visible:border-[#1FD19A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1FD19A]"
            />
            {titleError && (
              <p role="alert" className="mt-1 text-xs text-[#FF8A8F]">
                {titleError}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="task-form-description"
              className="mb-1 block text-xs font-medium text-[#93A1B0]"
            >
              Description
            </label>
            <textarea
              id="task-form-description"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-[10px] border border-[#344453] bg-[#0A0F14] px-3 py-2 text-xs text-[#EAF0F6] focus-visible:border-[#1FD19A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1FD19A]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="task-form-date"
                className="mb-1 block text-xs font-medium text-[#93A1B0]"
              >
                Due date
              </label>
              <input
                id="task-form-date"
                type="date"
                value={dueDate}
                onChange={(e) => {
                  setDueDate(e.target.value);
                  if (timeError) setTimeError(null);
                }}
                className="w-full rounded-[10px] border border-[#344453] bg-[#0A0F14] px-3 py-2 text-xs text-[#EAF0F6] focus-visible:border-[#1FD19A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1FD19A]"
              />
            </div>

            <div>
              <label
                htmlFor="task-form-time"
                className="mb-1 block text-xs font-medium text-[#93A1B0]"
              >
                Due time
              </label>
              <input
                id="task-form-time"
                type="time"
                value={dueTime}
                onChange={(e) => {
                  setDueTime(e.target.value);
                  if (timeError) setTimeError(null);
                }}
                className="w-full rounded-[10px] border border-[#344453] bg-[#0A0F14] px-3 py-2 text-xs text-[#EAF0F6] focus-visible:border-[#1FD19A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1FD19A]"
              />
              {timeError && (
                <p role="alert" className="mt-1 text-xs text-[#FF8A8F]">
                  {timeError}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="task-form-priority"
                className="mb-1 block text-xs font-medium text-[#93A1B0]"
              >
                Priority
              </label>
              <select
                id="task-form-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className="w-full rounded-[10px] border border-[#344453] bg-[#0A0F14] px-3 py-2 text-xs text-[#EAF0F6] focus-visible:border-[#1FD19A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1FD19A]"
              >
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Normal">Normal</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="task-form-assignee"
                className="mb-1 block text-xs font-medium text-[#93A1B0]"
              >
                Assignee
              </label>
              <select
                id="task-form-assignee"
                value={assigneeId}
                onChange={(e) => setAssigneeId(e.target.value)}
                className="w-full rounded-[10px] border border-[#344453] bg-[#0A0F14] px-3 py-2 text-xs text-[#EAF0F6] focus-visible:border-[#1FD19A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1FD19A]"
              >
                <option value="">Unassigned</option>
                {assignees.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="task-form-linked-search"
              className="mb-1 block text-xs font-medium text-[#93A1B0]"
            >
              Linked contact or lead
            </label>
            <input
              id="task-form-linked-search"
              type="search"
              value={linkedSearch}
              onChange={(e) => setLinkedSearch(e.target.value)}
              placeholder="Search contacts and leads..."
              className="mb-1.5 w-full rounded-[10px] border border-[#344453] bg-[#0A0F14] px-3 py-1.5 text-xs text-[#EAF0F6]"
            />
            <select
              aria-label="Select linked contact or lead"
              value={selectedLinkedId}
              onChange={(e) => setSelectedLinkedId(e.target.value)}
              className="w-full rounded-[10px] border border-[#344453] bg-[#0A0F14] px-3 py-2 text-xs text-[#EAF0F6]"
            >
              <option value="">None</option>
              {filteredLinked.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} ({r.type})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label
                htmlFor="task-form-status"
                className="mb-1 block text-xs font-medium text-[#93A1B0]"
              >
                Status
              </label>
              <select
                id="task-form-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as TaskStatus)}
                className="w-full rounded-[10px] border border-[#344453] bg-[#0A0F14] px-2 py-2 text-xs text-[#EAF0F6]"
              >
                <option value="open">Open</option>
                <option value="done">Done</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="task-form-reminder"
                className="mb-1 block text-xs font-medium text-[#93A1B0]"
              >
                Reminder
              </label>
              <select
                id="task-form-reminder"
                value={reminder}
                onChange={(e) => setReminder(e.target.value as TaskReminder)}
                className="w-full rounded-[10px] border border-[#344453] bg-[#0A0F14] px-2 py-2 text-xs text-[#EAF0F6]"
              >
                {(Object.keys(REMINDER_LABELS) as TaskReminder[]).map((k) => (
                  <option key={k} value={k}>
                    {REMINDER_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="task-form-recurrence"
                className="mb-1 block text-xs font-medium text-[#93A1B0]"
              >
                Repeat
              </label>
              <select
                id="task-form-recurrence"
                value={recurrence}
                onChange={(e) =>
                  setRecurrence(e.target.value as TaskRecurrence)
                }
                className="w-full rounded-[10px] border border-[#344453] bg-[#0A0F14] px-2 py-2 text-xs text-[#EAF0F6]"
              >
                {(Object.keys(RECURRENCE_LABELS) as TaskRecurrence[]).map(
                  (k) => (
                    <option key={k} value={k}>
                      {RECURRENCE_LABELS[k]}
                    </option>
                  ),
                )}
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-[10px] border border-[#222D38] px-3.5 py-2 text-xs font-medium text-[#93A1B0] hover:text-[#EAF0F6]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-[10px] bg-[#1FD19A] px-3.5 py-2 text-xs font-semibold text-[#04241A] hover:bg-[#19B987]"
            >
              {initialTask ? "Save task" : "Create task"}
            </button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}

export function TaskDetailSheet({
  task,
  todayKey,
  assignees,
  activities,
  onClose,
  onEdit,
  onToggleComplete,
  onAddSubtask,
  onToggleSubtask,
  onRemoveSubtask,
  onAddComment,
}: {
  task: WorkspaceTask | null;
  todayKey: string;
  assignees: TaskAssignee[];
  activities: TaskActivityEntry[];
  onClose: () => void;
  onEdit: (task: WorkspaceTask) => void;
  onToggleComplete: (taskId: string) => void;
  onAddSubtask: (taskId: string, title: string) => void;
  onToggleSubtask: (taskId: string, subtaskId: string) => void;
  onRemoveSubtask: (taskId: string, subtaskId: string) => void;
  onAddComment: (taskId: string, body: string) => void;
}) {
  const [subtaskTitle, setSubtaskTitle] = React.useState("");
  const [commentBody, setCommentBody] = React.useState("");

  if (!task) return null;

  const assignee = assignees.find((a) => a.id === task.assigneeId);
  const overdue = isTaskOverdue(task, todayKey);
  const doneSubs = task.subtasks.filter((s) => s.done).length;
  const taskActivities = activities.filter((a) => a.taskId === task.id);

  return (
    <Sheet open={Boolean(task)} onOpenChange={(v) => (!v ? onClose() : undefined)}>
      <SheetContent
        title={task.title}
        className="left-auto right-0 w-full max-w-md overflow-y-auto border-l border-r-0 border-[#222D38] bg-[#111820] p-5 text-[#EAF0F6] dark:border-[#222D38] dark:bg-[#111820]"
      >
        <div className="pr-8">
          <h2 className="text-base font-semibold text-[#EAF0F6]">
            {task.title}
          </h2>
          <p className="mt-0.5 text-xs text-[#93A1B0]">
            {task.status === "done"
              ? "Done"
              : overdue
                ? "Overdue"
                : "Open"}{" "}
            · {task.priority} priority
          </p>
        </div>

        <div className="mt-4 space-y-4 text-xs">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onToggleComplete(task.id)}
              className="rounded-[8px] bg-[#1FD19A] px-3 py-1.5 font-semibold text-[#04241A] hover:bg-[#19B987]"
            >
              {task.status === "done" ? "Reopen" : "Mark done"}
            </button>
            <button
              type="button"
              onClick={() => onEdit(task)}
              className="rounded-[8px] border border-[#344453] bg-[#0A0F14] px-3 py-1.5 font-medium text-[#EAF0F6] hover:border-[#1FD19A]/60"
            >
              Edit
            </button>
          </div>

          <dl className="space-y-2 rounded-[10px] border border-[#222D38] bg-[#0A0F14] p-3">
            <div className="flex justify-between gap-2">
              <dt className="text-[#93A1B0]">Linked record</dt>
              <dd>
                {!task.linked ? (
                  <span className="text-[#93A1B0]">None</span>
                ) : task.linked.deleted ? (
                  <span className="text-[#FF8A8F]">Record deleted</span>
                ) : (
                  <Link
                    href={
                      task.linked.type === "lead" ? "/pipeline" : "/contacts"
                    }
                    className="font-medium text-[#1FD19A] hover:underline"
                  >
                    {task.linked.name}
                  </Link>
                )}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[#93A1B0]">Due</dt>
              <dd className="tabular-nums">
                {task.dueDate
                  ? `${formatDayHeading(task.dueDate)}${task.dueTime ? ` · ${formatTimeLabel(task.dueTime)}` : ""}`
                  : "No date"}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[#93A1B0]">Assignee</dt>
              <dd>{assignee?.name ?? "Unassigned"}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[#93A1B0]">Reminder</dt>
              <dd>{REMINDER_LABELS[task.reminder]}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[#93A1B0]">Recurrence</dt>
              <dd>{RECURRENCE_LABELS[task.recurrence]}</dd>
            </div>
          </dl>

          {task.description && (
            <div>
              <h3 className="mb-1 font-semibold text-[#EAF0F6]">Description</h3>
              <p className="whitespace-pre-wrap text-[#93A1B0]">
                {task.description}
              </p>
            </div>
          )}

          <div className="space-y-2 border-t border-[#222D38] pt-3">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-[#EAF0F6]">Subtasks</h3>
              {task.subtasks.length > 0 && (
                <span className="text-[#93A1B0] tabular-nums">
                  {doneSubs} of {task.subtasks.length}
                </span>
              )}
            </div>
            <div className="space-y-1.5">
              {task.subtasks.map((st) => (
                <div
                  key={st.id}
                  className="flex items-center justify-between gap-2 rounded-[8px] border border-[#222D38] bg-[#0A0F14] px-2.5 py-1.5"
                >
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={st.done}
                      onChange={() => onToggleSubtask(task.id, st.id)}
                      className="size-3.5 accent-[#1FD19A]"
                    />
                    <span
                      className={cn(
                        st.done && "line-through text-[#93A1B0]",
                      )}
                    >
                      {st.title}
                    </span>
                  </label>
                  <button
                    type="button"
                    aria-label={`Remove subtask ${st.title}`}
                    onClick={() => onRemoveSubtask(task.id, st.id)}
                    className="text-[#93A1B0] hover:text-[#FF8A8F]"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!subtaskTitle.trim()) return;
                onAddSubtask(task.id, subtaskTitle);
                setSubtaskTitle("");
              }}
              className="flex gap-1.5"
            >
              <input
                type="text"
                value={subtaskTitle}
                onChange={(e) => setSubtaskTitle(e.target.value)}
                placeholder="Add subtask..."
                className="h-8 flex-1 rounded-[8px] border border-[#344453] bg-[#0A0F14] px-2.5 text-xs text-[#EAF0F6]"
              />
              <button
                type="submit"
                className="rounded-[8px] border border-[#344453] bg-[#16202A] px-2.5 text-xs font-medium text-[#EAF0F6]"
              >
                Add
              </button>
            </form>
          </div>

          <div className="space-y-2 border-t border-[#222D38] pt-3">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-[#EAF0F6]">
                Internal comments
              </h3>
              <span className="text-[11px] text-[#F5A524]">Team only</span>
            </div>
            {task.comments.length === 0 ? (
              <p className="text-[#93A1B0]">No comments yet.</p>
            ) : (
              <div className="space-y-1.5">
                {task.comments.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-[8px] border border-dashed border-[#F5A524]/40 bg-[#332710]/35 px-2.5 py-2"
                  >
                    <p className="text-[11px] font-medium text-[#F5A524]">
                      {c.author}
                    </p>
                    <p className="mt-0.5 text-[#EAF0F6]">{c.body}</p>
                  </div>
                ))}
              </div>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!commentBody.trim()) return;
                onAddComment(task.id, commentBody);
                setCommentBody("");
              }}
              className="flex gap-1.5"
            >
              <input
                type="text"
                value={commentBody}
                onChange={(e) => setCommentBody(e.target.value)}
                placeholder="Add internal note..."
                className="h-8 flex-1 rounded-[8px] border border-[#344453] bg-[#0A0F14] px-2.5 text-xs text-[#EAF0F6]"
              />
              <button
                type="submit"
                className="rounded-[8px] border border-[#344453] bg-[#16202A] px-2.5 text-xs font-medium text-[#EAF0F6]"
              >
                Post
              </button>
            </form>
          </div>

          <div className="space-y-1.5 border-t border-[#222D38] pt-3">
            <h3 className="font-semibold text-[#EAF0F6]">Activity</h3>
            {taskActivities.length === 0 ? (
              <p className="text-[#93A1B0]">No activity recorded yet.</p>
            ) : (
              <ul className="space-y-1.5">
                {taskActivities.map((a) => (
                  <li key={a.id} className="text-[11px] text-[#93A1B0]">
                    <span className="font-medium text-[#EAF0F6]">
                      {a.actor}
                    </span>{" "}
                    · {a.action}
                    {a.after ? ` (${a.after})` : ""}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
