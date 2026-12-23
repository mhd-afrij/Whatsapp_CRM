"use client";

import * as React from "react";
import type { CrmContact, CrmLead, CrmTask } from "@whatsapp-crm/shared";
import { apiRequest } from "@/lib/api";
import {
  MOCK_LINKED_OPTIONS,
  TASK_ASSIGNEES,
  createMockTasks,
  type TaskActivityEntry,
  type TaskAssignee,
  type TaskLinkedRecord,
  type WorkspaceTask,
} from "@/lib/tasks-data";
import {
  computeNextRecurrenceDate,
  getTaskGroup,
  isTaskOverdue,
  toLocalDateKey,
  type CalendarMode,
  type TaskPriority,
  type TaskRecurrence,
  type TaskReminder,
  type TaskStatus,
  type WeekStartsOn,
} from "@/lib/tasks-utils";

export interface TasksFilterState {
  assigneeId: string;
  status: "all" | "open" | "done" | "overdue";
  priority: "all" | TaskPriority;
  linkedType: "all" | "contact" | "lead" | "none";
  search: string;
}

export interface TasksUndoState {
  taskId: string;
  taskTitle: string;
  createdNextId?: string;
}

function mapApiTask(
  row: CrmTask,
  todayKey: string,
  assignees: TaskAssignee[],
): WorkspaceTask {
  const tz =
    typeof Intl !== "undefined"
      ? Intl.DateTimeFormat().resolvedOptions().timeZone
      : "UTC";
  const matchedAssignee = assignees.find(
    (a) => a.name.toLowerCase() === (row.agent ?? "").toLowerCase(),
  );
  let dueDate = "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(row.dueDate)) {
    dueDate = row.dueDate;
  } else if (row.dueDate === "Today") {
    dueDate = todayKey;
  } else if (row.dueDate === "Tomorrow") {
    const dt = new Date();
    dt.setDate(dt.getDate() + 1);
    dueDate = toLocalDateKey(dt);
  }

  return {
    id: row.id,
    title: row.title,
    description: row.description ?? "",
    status: row.completed ? "done" : "open",
    priority:
      row.priority === "High" || row.priority === "Medium"
        ? row.priority
        : "Normal",
    dueDate,
    dueTime: "",
    timeZone: tz,
    assigneeId: matchedAssignee?.id ?? assignees[0]?.id ?? null,
    linked: row.customer
      ? { type: "contact", id: `ct-${row.id}`, name: row.customer }
      : row.relatedLead
        ? { type: "lead", id: `ld-${row.id}`, name: row.relatedLead }
        : null,
    reminder: "none",
    recurrence: "none",
    subtasks: [],
    comments: [],
    createdBy: row.agent || "MBM Afrij",
    createdAt: new Date().toISOString(),
    completedAt: row.completed ? new Date().toISOString() : null,
    syncState: "saved",
  };
}

export function useTasksStore(options?: {
  currentUser?: string;
  useMockFallback?: boolean;
}) {
  const currentUser = options?.currentUser ?? "MBM Afrij";
  const useMockFallback = options?.useMockFallback ?? true;
  const [todayKey, setTodayKey] = React.useState("2026-12-23");

  const [tasks, setTasks] = React.useState<WorkspaceTask[]>(() =>
    createMockTasks("2026-12-23"),
  );
  const [assignees] = React.useState<TaskAssignee[]>(TASK_ASSIGNEES);
  const [linkedOptions, setLinkedOptions] =
    React.useState<TaskLinkedRecord[]>(MOCK_LINKED_OPTIONS);
  const [isLiveMode, setIsLiveMode] = React.useState(false);

  const [viewMode, setViewMode] = React.useState<"calendar" | "list">(
    "calendar",
  );
  const [calendarMode, setCalendarMode] =
    React.useState<CalendarMode>("month");
  const [weekStartsOn, setWeekStartsOn] =
    React.useState<WeekStartsOn>("monday");
  const [anchorDate, setAnchorDate] = React.useState<string>(todayKey);
  const [selectedDate, setSelectedDate] = React.useState<string>(todayKey);

  const [filters, setFilters] = React.useState<TasksFilterState>({
    assigneeId: "all",
    status: "all",
    priority: "all",
    linkedType: "all",
    search: "",
  });

  const [activities, setActivities] = React.useState<TaskActivityEntry[]>([]);
  const [undoState, setUndoState] = React.useState<TasksUndoState | null>(null);
  const [announcement, setAnnouncement] = React.useState("");
  const undoTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const scheduleUndo = React.useCallback((next: TasksUndoState | null) => {
    if (undoTimerRef.current) {
      clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    setUndoState(next);
    if (next) {
      undoTimerRef.current = setTimeout(() => {
        setUndoState(null);
        undoTimerRef.current = null;
      }, 5000);
    }
  }, []);

  React.useEffect(() => {
    return () => {
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    };
  }, []);

  React.useEffect(() => {
    let active = true;
    const load = async () => {
      const realToday = toLocalDateKey(new Date());
      if (active) {
        setTodayKey(realToday);
        setAnchorDate(realToday);
        setSelectedDate(realToday);
      }
      try {
        const [tasksRes, contactsRes, leadsRes] = await Promise.all([
          apiRequest<{ items?: CrmTask[]; data?: CrmTask[] }>(
            "/api/v1/tasks?limit=500",
          ),
          apiRequest<{ items?: CrmContact[]; data?: CrmContact[] }>(
            "/api/v1/contacts?limit=200",
          ).catch(() => ({
            items: [] as CrmContact[],
            data: [] as CrmContact[],
          })),
          apiRequest<{ items?: CrmLead[]; data?: CrmLead[] }>(
            "/api/v1/leads",
          ).catch(() => ({
            items: [] as CrmLead[],
            data: [] as CrmLead[],
          })),
        ]);
        if (!active) return;

        const apiContacts = (contactsRes.items ?? contactsRes.data ?? []).map(
          (c): TaskLinkedRecord => ({
            type: "contact",
            id: c.id,
            name: c.name,
          }),
        );
        const apiLeads = (leadsRes.items ?? leadsRes.data ?? []).map(
          (l): TaskLinkedRecord => ({
            type: "lead",
            id: l.id,
            name: l.title,
          }),
        );
        if (apiContacts.length > 0 || apiLeads.length > 0) {
          setLinkedOptions([...apiContacts, ...apiLeads]);
        }

        const rawTasks = tasksRes.items ?? tasksRes.data ?? [];
        if (rawTasks.length > 0) {
          setTasks(
            rawTasks.map((t) => mapApiTask(t, realToday, TASK_ASSIGNEES)),
          );
          setIsLiveMode(true);
        } else if (!useMockFallback) {
          setTasks([]);
          setIsLiveMode(true);
        } else {
          setTasks(createMockTasks(realToday));
        }
      } catch {
        if (active) {
          setTasks(createMockTasks(realToday));
        }
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [useMockFallback]);

  const logActivity = React.useCallback(
    (taskId: string, action: string, before?: string, after?: string) => {
      setActivities((prev) => [
        {
          id: `ta-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          taskId,
          actor: currentUser,
          action,
          ...(before !== undefined ? { before } : {}),
          ...(after !== undefined ? { after } : {}),
          at: new Date().toISOString(),
        },
        ...prev,
      ]);
    },
    [currentUser],
  );

  const filteredTasks = React.useMemo(() => {
    const q = filters.search.trim().toLowerCase();
    return tasks.filter((t) => {
      if (filters.assigneeId !== "all" && t.assigneeId !== filters.assigneeId) {
        return false;
      }
      if (filters.status === "open" && t.status !== "open") return false;
      if (filters.status === "done" && t.status !== "done") return false;
      if (filters.status === "overdue" && !isTaskOverdue(t, todayKey)) {
        return false;
      }
      if (filters.priority !== "all" && t.priority !== filters.priority) {
        return false;
      }
      if (filters.linkedType === "none" && t.linked !== null) return false;
      if (
        (filters.linkedType === "contact" || filters.linkedType === "lead") &&
        t.linked?.type !== filters.linkedType
      ) {
        return false;
      }
      if (q) {
        const titleHit = t.title.toLowerCase().includes(q);
        const linkHit = (t.linked?.name ?? "").toLowerCase().includes(q);
        if (!titleHit && !linkHit) return false;
      }
      return true;
    });
  }, [filters, tasks, todayKey]);

  const counts = React.useMemo(() => {
    let open = 0;
    let done = 0;
    let overdue = 0;
    for (const t of tasks) {
      if (t.status === "done") {
        done += 1;
      } else {
        open += 1;
        if (isTaskOverdue(t, todayKey)) overdue += 1;
      }
    }
    return { total: tasks.length, open, done, overdue };
  }, [tasks, todayKey]);

  const persistCreate = React.useCallback(
    async (task: WorkspaceTask) => {
      if (!isLiveMode) return;
      try {
        const assigneeName =
          assignees.find((a) => a.id === task.assigneeId)?.name ?? currentUser;
        const res = await apiRequest<{ item?: CrmTask; data?: CrmTask }>(
          "/api/v1/tasks",
          {
            method: "POST",
            body: JSON.stringify({
              title: task.title,
              description: task.description,
              customer:
                task.linked?.type === "contact" ? task.linked.name : "Workspace",
              relatedLead:
                task.linked?.type === "lead" ? task.linked.name : "",
              agent: assigneeName,
              dueDate: task.dueDate || "Upcoming",
              priority: task.priority,
            }),
          },
        );
        const saved = res.item ?? res.data;
        setTasks((prev) =>
          prev.map((t) =>
            t.id === task.id
              ? { ...t, id: saved?.id ?? t.id, syncState: "saved" }
              : t,
          ),
        );
      } catch {
        setTasks((prev) =>
          prev.map((t) =>
            t.id === task.id ? { ...t, syncState: "failed" } : t,
          ),
        );
      }
    },
    [assignees, currentUser, isLiveMode],
  );

  const createTask = React.useCallback(
    (input: {
      title: string;
      description?: string;
      dueDate?: string;
      dueTime?: string;
      priority?: TaskPriority;
      assigneeId?: string | null;
      linked?: TaskLinkedRecord | null;
      status?: TaskStatus;
      reminder?: TaskReminder;
      recurrence?: TaskRecurrence;
    }): WorkspaceTask => {
      const tz =
        typeof Intl !== "undefined"
          ? Intl.DateTimeFormat().resolvedOptions().timeZone
          : "UTC";
      const newTask: WorkspaceTask = {
        id: `tsk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: input.title.trim(),
        description: input.description?.trim() ?? "",
        status: input.status ?? "open",
        priority: input.priority ?? "Normal",
        dueDate: input.dueDate ?? "",
        dueTime: input.dueTime ?? "",
        timeZone: tz,
        assigneeId: input.assigneeId ?? assignees[0]?.id ?? null,
        linked: input.linked ?? null,
        reminder: input.reminder ?? "none",
        recurrence: input.recurrence ?? "none",
        subtasks: [],
        comments: [],
        createdBy: currentUser,
        createdAt: new Date().toISOString(),
        completedAt:
          input.status === "done" ? new Date().toISOString() : null,
        syncState: isLiveMode ? "saving" : "saved",
      };

      setTasks((prev) => [newTask, ...prev]);
      logActivity(newTask.id, "Created task", undefined, newTask.title);
      setAnnouncement(`Created task ${newTask.title}`);
      void persistCreate(newTask);
      return newTask;
    },
    [assignees, currentUser, isLiveMode, logActivity, persistCreate],
  );

  const updateTask = React.useCallback(
    (id: string, patch: Partial<WorkspaceTask>) => {
      setTasks((prev) =>
        prev.map((t) => (t.id === id ? { ...t, ...patch } : t)),
      );
      logActivity(id, "Updated task details");
      if (isLiveMode && patch.status !== undefined) {
        void apiRequest(`/api/v1/tasks/${id}`, {
          method: "PATCH",
          body: JSON.stringify({ completed: patch.status === "done" }),
        }).catch(() => {});
      }
    },
    [isLiveMode, logActivity],
  );

  const rescheduleTask = React.useCallback(
    (id: string, dueDate: string, dueTime?: string) => {
      const target = tasks.find((t) => t.id === id);
      if (!target) return;
      const nextTime = dueTime !== undefined ? dueTime : target.dueTime;
      setTasks((prev) =>
        prev.map((t) =>
          t.id === id ? { ...t, dueDate, dueTime: nextTime } : t,
        ),
      );
      logActivity(
        id,
        "Rescheduled task",
        target.dueDate || "No date",
        `${dueDate}${nextTime ? ` ${nextTime}` : ""}`,
      );
      setAnnouncement(
        `${target.title} rescheduled to ${dueDate || "no date"}`,
      );
    },
    [logActivity, tasks],
  );

  const completeTask = React.useCallback(
    (id: string, nextDone?: boolean) => {
      const target = tasks.find((t) => t.id === id);
      if (!target) return;
      const markDone =
        nextDone !== undefined ? nextDone : target.status !== "done";
      const nowIso = new Date().toISOString();

      let spawnedTask: WorkspaceTask | null = null;
      if (markDone && target.recurrence !== "none") {
        const nextDue = computeNextRecurrenceDate(
          target.dueDate,
          target.recurrence,
          todayKey,
        );
        spawnedTask = {
          ...target,
          id: `tsk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          status: "open",
          dueDate: nextDue,
          completedAt: null,
          createdAt: nowIso,
          subtasks: target.subtasks.map((s) => ({ ...s, done: false })),
          comments: [],
          syncState: isLiveMode ? "saving" : "saved",
        };
      }

      setTasks((prev) => {
        const updated = prev.map((t) =>
          t.id === id
            ? {
                ...t,
                status: markDone ? ("done" as const) : ("open" as const),
                completedAt: markDone ? nowIso : null,
              }
            : t,
        );
        return spawnedTask ? [spawnedTask, ...updated] : updated;
      });

      if (markDone) {
        logActivity(
          id,
          spawnedTask
            ? `Completed recurring task; created next occurrence for ${spawnedTask.dueDate}`
            : "Marked done",
        );
        if (spawnedTask) {
          logActivity(
            spawnedTask.id,
            `Created recurring occurrence from ${target.title}`,
          );
          void persistCreate(spawnedTask);
        }
        scheduleUndo({
          taskId: id,
          taskTitle: target.title,
          ...(spawnedTask ? { createdNextId: spawnedTask.id } : {}),
        });
        setAnnouncement(`${target.title} marked done`);
      } else {
        logActivity(id, "Reopened task");
        setAnnouncement(`${target.title} reopened`);
      }

      if (isLiveMode) {
        void apiRequest(`/api/v1/tasks/${id}`, {
          method: "PATCH",
          body: JSON.stringify({ completed: markDone }),
        }).catch(() => {});
      }
    },
    [isLiveMode, logActivity, persistCreate, scheduleUndo, tasks, todayKey],
  );

  const undoComplete = React.useCallback(() => {
    if (!undoState) return;
    const snap = undoState;
    scheduleUndo(null);
    setTasks((prev) =>
      prev
        .filter((t) => t.id !== snap.createdNextId)
        .map((t) =>
          t.id === snap.taskId
            ? { ...t, status: "open", completedAt: null }
            : t,
        ),
    );
    logActivity(snap.taskId, "Undid completion");
    if (isLiveMode) {
      void apiRequest(`/api/v1/tasks/${snap.taskId}`, {
        method: "PATCH",
        body: JSON.stringify({ completed: false }),
      }).catch(() => {});
    }
  }, [isLiveMode, logActivity, scheduleUndo, undoState]);

  const deleteTask = React.useCallback(
    (id: string) => {
      const target = tasks.find((t) => t.id === id);
      setTasks((prev) => prev.filter((t) => t.id !== id));
      if (target) {
        logActivity(id, "Deleted task and removed reminders", target.title);
        setAnnouncement(`Deleted ${target.title}`);
      }
    },
    [logActivity, tasks],
  );

  const addSubtask = React.useCallback(
    (taskId: string, title: string) => {
      const trimmed = title.trim();
      if (!trimmed) return;
      setTasks((prev) =>
        prev.map((t) =>
          t.id === taskId
            ? {
                ...t,
                subtasks: [
                  ...t.subtasks,
                  {
                    id: `st-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                    title: trimmed,
                    done: false,
                  },
                ],
              }
            : t,
        ),
      );
      logActivity(taskId, `Added subtask: ${trimmed}`);
    },
    [logActivity],
  );

  const toggleSubtask = React.useCallback(
    (taskId: string, subtaskId: string) => {
      setTasks((prev) =>
        prev.map((t) =>
          t.id === taskId
            ? {
                ...t,
                subtasks: t.subtasks.map((s) =>
                  s.id === subtaskId ? { ...s, done: !s.done } : s,
                ),
              }
            : t,
        ),
      );
      logActivity(taskId, "Updated subtask");
    },
    [logActivity],
  );

  const removeSubtask = React.useCallback(
    (taskId: string, subtaskId: string) => {
      setTasks((prev) =>
        prev.map((t) =>
          t.id === taskId
            ? {
                ...t,
                subtasks: t.subtasks.filter((s) => s.id !== subtaskId),
              }
            : t,
        ),
      );
    },
    [],
  );

  const addComment = React.useCallback(
    (taskId: string, body: string) => {
      const trimmed = body.trim();
      if (!trimmed) return;
      setTasks((prev) =>
        prev.map((t) =>
          t.id === taskId
            ? {
                ...t,
                comments: [
                  ...t.comments,
                  {
                    id: `cm-${Date.now()}`,
                    author: currentUser,
                    body: trimmed,
                    at: new Date().toISOString(),
                  },
                ],
              }
            : t,
        ),
      );
      logActivity(taskId, "Added internal comment");
    },
    [currentUser, logActivity],
  );

  const retrySave = React.useCallback(
    (id: string) => {
      const target = tasks.find((t) => t.id === id);
      if (!target) return;
      setTasks((prev) =>
        prev.map((t) => (t.id === id ? { ...t, syncState: "saving" } : t)),
      );
      void persistCreate(target);
    },
    [persistCreate, tasks],
  );

  const discardUnsaved = React.useCallback((id: string) => {
    setTasks((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const markLinkedRecordDeleted = React.useCallback((recordId: string) => {
    setTasks((prev) =>
      prev.map((t) =>
        t.linked?.id === recordId
          ? { ...t, linked: { ...t.linked, deleted: true } }
          : t,
      ),
    );
  }, []);

  return {
    todayKey,
    tasks,
    filteredTasks,
    counts,
    assignees,
    linkedOptions,
    viewMode,
    setViewMode,
    calendarMode,
    setCalendarMode,
    weekStartsOn,
    setWeekStartsOn,
    anchorDate,
    setAnchorDate,
    selectedDate,
    setSelectedDate,
    filters,
    setFilters,
    activities,
    undoState,
    dismissUndo: () => scheduleUndo(null),
    undoComplete,
    announcement,
    getGroup: (t: WorkspaceTask) => getTaskGroup(t, todayKey),
    isOverdue: (t: WorkspaceTask) => isTaskOverdue(t, todayKey),
    createTask,
    updateTask,
    rescheduleTask,
    completeTask,
    deleteTask,
    addSubtask,
    toggleSubtask,
    removeSubtask,
    addComment,
    retrySave,
    discardUnsaved,
    markLinkedRecordDeleted,
  };
}
