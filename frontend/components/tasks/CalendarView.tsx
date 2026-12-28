"use client";

import * as React from "react";
import type { TaskAssignee, WorkspaceTask } from "@/lib/tasks-data";
import {
  addDays,
  formatDayHeading,
  formatTimeLabel,
  getMonthGridDays,
  getWeekDays,
  isTaskOverdue,
  parseLocalDateKey,
  type CalendarMode,
  type WeekStartsOn,
} from "@/lib/tasks-utils";
import { DayChip } from "@/components/tasks/DayChip";
import { cn } from "@/lib/utils";

const HOURS = Array.from({ length: 12 }, (_, i) => i + 8); // 08:00..19:00

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function CalendarView({
  mode,
  onModeChange,
  weekStartsOn,
  anchorDate,
  selectedDate,
  todayKey,
  tasks,
  assignees,
  onSelectDate,
  onPrefillNewTask,
  onSelectTask,
  onRescheduleTask,
}: {
  mode: CalendarMode;
  onModeChange: (m: CalendarMode) => void;
  weekStartsOn: WeekStartsOn;
  anchorDate: string;
  selectedDate: string;
  todayKey: string;
  tasks: WorkspaceTask[];
  assignees: TaskAssignee[];
  onSelectDate: (dateKey: string) => void;
  onPrefillNewTask: (dateKey: string, time?: string) => void;
  onSelectTask: (taskId: string) => void;
  onRescheduleTask: (taskId: string, dateKey: string, time?: string) => void;
}) {
  const [draggingId, setDraggingId] = React.useState<string | null>(null);
  const [dropKey, setDropKey] = React.useState<string | null>(null);
  const chipRefs = React.useRef<Map<string, HTMLDivElement>>(new Map());
  const prevRectsRef = React.useRef<Map<string, DOMRect>>(new Map());

  const captureRects = React.useCallback(() => {
    const m = new Map<string, DOMRect>();
    chipRefs.current.forEach((el, id) => {
      if (el.isConnected) m.set(id, el.getBoundingClientRect());
    });
    prevRectsRef.current = m;
  }, []);

  React.useLayoutEffect(() => {
    if (prefersReducedMotion()) {
      captureRects();
      return;
    }
    chipRefs.current.forEach((el, id) => {
      if (!el.isConnected) return;
      const prev = prevRectsRef.current.get(id);
      if (!prev) return;
      const next = el.getBoundingClientRect();
      const dx = prev.left - next.left;
      const dy = prev.top - next.top;
      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) return;
      el.style.transition = "none";
      el.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
      requestAnimationFrame(() => {
        if (!el.isConnected) return;
        el.style.transition = "transform 200ms cubic-bezier(0.22, 1, 0.36, 1)";
        el.style.transform = "translate3d(0, 0, 0)";
      });
    });
    captureRects();
  }, [tasks, mode, anchorDate, captureRects]);

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && draggingId) {
        setDraggingId(null);
        setDropKey(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [draggingId]);

  const tasksByDay = React.useMemo(() => {
    const map = new Map<string, WorkspaceTask[]>();
    for (const t of tasks) {
      if (!t.dueDate) continue;
      const list = map.get(t.dueDate) ?? [];
      list.push(t);
      map.set(t.dueDate, list);
    }
    return map;
  }, [tasks]);

  const weekdayLabels = React.useMemo(() => {
    const base =
      weekStartsOn === "monday"
        ? ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
        : ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    return base;
  }, [weekStartsOn]);

  const handleDragStart = (
    taskId: string,
    e: React.DragEvent<HTMLDivElement>,
  ) => {
    setDraggingId(taskId);
    e.dataTransfer.setData("text/plain", taskId);
    e.dataTransfer.effectAllowed = "move";
  };

  const handleDropOnTarget = (
    dateKey: string,
    time: string | undefined,
    e: React.DragEvent<HTMLDivElement>,
  ) => {
    e.preventDefault();
    const id = draggingId || e.dataTransfer.getData("text/plain");
    setDraggingId(null);
    setDropKey(null);
    if (!id) return;
    captureRects();
    onRescheduleTask(id, dateKey, time);
  };

  const handleDayKeyDown = (
    dateKey: string,
    e: React.KeyboardEvent<HTMLDivElement>,
  ) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      onSelectDate(addDays(dateKey, 1));
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      onSelectDate(addDays(dateKey, -1));
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      onSelectDate(addDays(dateKey, 7));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      onSelectDate(addDays(dateKey, -7));
    } else if (e.key === "Enter") {
      e.preventDefault();
      onPrefillNewTask(dateKey);
    }
  };

  const monthDays = React.useMemo(
    () => getMonthGridDays(anchorDate, weekStartsOn),
    [anchorDate, weekStartsOn],
  );
  const weekDays = React.useMemo(
    () =>
      mode === "day"
        ? [selectedDate]
        : getWeekDays(anchorDate, weekStartsOn),
    [anchorDate, mode, selectedDate, weekStartsOn],
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[14px] border border-[#1C2733] bg-[#0D141B]">
      <div className="flex items-center justify-between border-b border-[#1C2733] px-4 py-3">
        <div
          role="group"
          aria-label="Calendar mode"
          className="inline-flex rounded-[10px] border border-[#222D38] bg-[#0A0F14] p-0.5"
        >
          {(["month", "week", "day"] as const).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={mode === m}
              onClick={() => onModeChange(m)}
              className={cn(
                "rounded-[8px] px-2.5 py-1 text-xs font-medium capitalize transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1FD19A]",
                mode === m
                  ? "bg-[#1FD19A] text-[#04241A]"
                  : "text-[#93A1B0] hover:text-[#EAF0F6]",
              )}
            >
              {m}
            </button>
          ))}
        </div>
        <span className="text-[11px] text-[#93A1B0]">
          Double-click a day to add a task · Drag chips to reschedule
        </span>
      </div>

      {mode === "month" ? (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <div className="grid shrink-0 grid-cols-7 border-b border-[#1C2733] bg-[#0A1016]">
            {weekdayLabels.map((lbl) => (
              <div
                key={lbl}
                className="px-2 py-2.5 text-center text-[10px] font-semibold uppercase tracking-[0.1em] text-[#6F7F90]"
              >
                {lbl}
              </div>
            ))}
          </div>

          <div
            role="grid"
            aria-label="Tasks month calendar"
            className="grid min-h-0 flex-1 grid-cols-7 auto-rows-[minmax(96px,1fr)] overflow-y-auto [scrollbar-color:#223040_transparent] [scrollbar-width:thin]"
          >
            {monthDays.map(({ dateKey, inMonth }) => {
              const dayTasks = tasksByDay.get(dateKey) ?? [];
              const visible = dayTasks.slice(0, 3);
              const overflow = dayTasks.length - visible.length;
              const isToday = dateKey === todayKey;
              const isSelected = dateKey === selectedDate;
              const dayNum = parseLocalDateKey(dateKey).getDate();
              const dow = parseLocalDateKey(dateKey).getDay();
              const isWeekend = dow === 0 || dow === 6;
              const accessibleLabel = `${formatDayHeading(dateKey)}, ${dayTasks.length} ${dayTasks.length === 1 ? "task" : "tasks"}`;

              return (
                <div
                  key={dateKey}
                  role="gridcell"
                  tabIndex={isSelected ? 0 : -1}
                  data-day-cell={dateKey}
                  aria-label={accessibleLabel}
                  aria-selected={isSelected}
                  onClick={() => onSelectDate(dateKey)}
                  onDoubleClick={() => onPrefillNewTask(dateKey)}
                  onKeyDown={(e) => handleDayKeyDown(dateKey, e)}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDropKey(dateKey);
                  }}
                  onDragLeave={() => {
                    if (dropKey === dateKey) setDropKey(null);
                  }}
                  onDrop={(e) => handleDropOnTarget(dateKey, undefined, e)}
                  className={cn(
                    "flex min-h-[96px] min-w-0 flex-col gap-1 overflow-hidden border-b border-r border-[#1C2733] p-1.5 transition-colors hover:bg-white/[0.02] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1FD19A]",
                    inMonth && isWeekend && "bg-white/[0.012]",
                    !inMonth && "bg-[#080C11] text-[#93A1B0]/50",
                    isSelected && "bg-[#16202A]/60",
                    isToday && "ring-1 ring-inset ring-[#1FD19A]",
                    dropKey === dateKey && "bg-[#1FD19A]/10",
                  )}
                >
                  <div className="flex items-center justify-between px-0.5">
                    <span
                      className={cn(
                        "inline-flex size-5 items-center justify-center rounded-full text-[11px] font-medium tabular-nums",
                        isToday
                          ? "bg-[#1FD19A] font-semibold text-[#04241A]"
                          : inMonth
                            ? "text-[#EAF0F6]"
                            : "text-[#93A1B0]/60",
                      )}
                    >
                      {dayNum}
                    </span>
                  </div>

                  <div className="flex flex-1 flex-col gap-1">
                    {visible.map((t) => (
                      <DayChip
                        key={t.id}
                        task={t}
                        overdue={isTaskOverdue(t, todayKey)}
                        assignee={assignees.find((a) => a.id === t.assigneeId)}
                        chipRef={(el) => {
                          if (el) chipRefs.current.set(t.id, el);
                          else chipRefs.current.delete(t.id);
                        }}
                        onSelect={onSelectTask}
                        onDragStartTask={handleDragStart}
                        onDragEndTask={() => {
                          setDraggingId(null);
                          setDropKey(null);
                        }}
                        onAltReschedule={(id, delta) =>
                          onRescheduleTask(id, addDays(t.dueDate || dateKey, delta))
                        }
                      />
                    ))}

                    {overflow > 0 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectDate(dateKey);
                        }}
                        className="px-1 text-left text-[10px] font-medium text-[#1FD19A] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1FD19A]"
                      >
                        + {overflow} more
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col overflow-auto">
          <div
            className={cn(
              "grid border-b border-[#222D38] bg-[#0E151C]",
              mode === "day" ? "grid-cols-[72px_1fr]" : "grid-cols-[72px_repeat(7,minmax(120px,1fr))]",
            )}
          >
            <div className="border-r border-[#222D38] px-2 py-2 text-[11px] text-[#93A1B0]">
              All-day
            </div>
            {weekDays.map((dk) => {
              const allDayTasks = (tasksByDay.get(dk) ?? []).filter(
                (t) => !t.dueTime,
              );
              return (
                <div
                  key={dk}
                  data-day-cell={dk}
                  onClick={() => onSelectDate(dk)}
                  onDoubleClick={() => onPrefillNewTask(dk)}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDropKey(`all-${dk}`);
                  }}
                  onDrop={(e) => handleDropOnTarget(dk, "", e)}
                  className={cn(
                    "flex min-h-[56px] flex-col gap-1 border-r border-[#222D38] p-1.5",
                    dk === todayKey && "ring-1 ring-inset ring-[#1FD19A]/70",
                    dropKey === `all-${dk}` && "bg-[#1FD19A]/10",
                  )}
                >
                  <span className="text-[11px] font-medium text-[#EAF0F6]">
                    {formatDayHeading(dk)}
                  </span>
                  {allDayTasks.map((t) => (
                    <DayChip
                      key={t.id}
                      task={t}
                      overdue={isTaskOverdue(t, todayKey)}
                      assignee={assignees.find((a) => a.id === t.assigneeId)}
                      onSelect={onSelectTask}
                      onDragStartTask={handleDragStart}
                      onDragEndTask={() => {
                        setDraggingId(null);
                        setDropKey(null);
                      }}
                      onAltReschedule={(id, delta) =>
                        onRescheduleTask(id, addDays(t.dueDate || dk, delta))
                      }
                    />
                  ))}
                </div>
              );
            })}
          </div>

          <div className="flex-1 divide-y divide-[#222D38]">
            {HOURS.map((hr) => {
              const slotTime = `${String(hr).padStart(2, "0")}:00`;
              return (
                <div
                  key={hr}
                  className={cn(
                    "grid min-h-[54px]",
                    mode === "day"
                      ? "grid-cols-[72px_1fr]"
                      : "grid-cols-[72px_repeat(7,minmax(120px,1fr))]",
                  )}
                >
                  <div className="border-r border-[#222D38] px-2 py-1.5 text-[11px] text-[#93A1B0] tabular-nums">
                    {formatTimeLabel(slotTime)}
                  </div>
                  {weekDays.map((dk) => {
                    const slotTasks = (tasksByDay.get(dk) ?? []).filter((t) => {
                      if (!t.dueTime) return false;
                      const h = Number.parseInt(t.dueTime.split(":")[0] ?? "0", 10);
                      return h === hr;
                    });
                    const slotKey = `${dk}@${slotTime}`;
                    return (
                      <div
                        key={slotKey}
                        data-time-slot={slotKey}
                        onDoubleClick={() => onPrefillNewTask(dk, slotTime)}
                        onDragOver={(e) => {
                          e.preventDefault();
                          setDropKey(slotKey);
                        }}
                        onDrop={(e) => handleDropOnTarget(dk, slotTime, e)}
                        className={cn(
                          "flex flex-col gap-1 border-r border-[#222D38] p-1",
                          dropKey === slotKey && "bg-[#1FD19A]/10",
                        )}
                      >
                        {slotTasks.map((t) => (
                          <DayChip
                            key={t.id}
                            task={t}
                            overdue={isTaskOverdue(t, todayKey)}
                            assignee={assignees.find(
                              (a) => a.id === t.assigneeId,
                            )}
                            onSelect={onSelectTask}
                            onDragStartTask={handleDragStart}
                            onDragEndTask={() => {
                              setDraggingId(null);
                              setDropKey(null);
                            }}
                            onAltReschedule={(id, delta) =>
                              onRescheduleTask(
                                id,
                                addDays(t.dueDate || dk, delta),
                              )
                            }
                          />
                        ))}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
