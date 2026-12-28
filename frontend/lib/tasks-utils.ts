export type TaskStatus = "open" | "done";
export type TaskPriority = "High" | "Medium" | "Normal";
export type TaskReminder = "none" | "at_due" | "15m_before" | "1d_before";
export type TaskRecurrence = "none" | "daily" | "weekly" | "monthly";
export type TaskGroup = "Overdue" | "Today" | "Upcoming" | "No date" | "Done";
export type CalendarMode = "month" | "week" | "day";
export type WeekStartsOn = "monday" | "sunday";

export interface TaskDateSource {
  status: TaskStatus;
  dueDate: string;
}

export function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function parseLocalDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split("-").map((n) => Number.parseInt(n, 10));
  return new Date(y || 2026, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

export function addDays(dateKey: string, delta: number): string {
  const dt = parseLocalDateKey(dateKey);
  dt.setDate(dt.getDate() + delta);
  return toLocalDateKey(dt);
}

export function addMonths(dateKey: string, delta: number): string {
  const dt = parseLocalDateKey(dateKey);
  const day = dt.getDate();
  dt.setDate(1);
  dt.setMonth(dt.getMonth() + delta);
  const maxDay = new Date(dt.getFullYear(), dt.getMonth() + 1, 0).getDate();
  dt.setDate(Math.min(day, maxDay));
  return toLocalDateKey(dt);
}

export function startOfWeek(
  dateKey: string,
  weekStartsOn: WeekStartsOn,
): string {
  const dt = parseLocalDateKey(dateKey);
  const dayOfWeek = dt.getDay(); // 0=Sun..6=Sat
  const startIdx = weekStartsOn === "monday" ? 1 : 0;
  const diff = (dayOfWeek - startIdx + 7) % 7;
  dt.setDate(dt.getDate() - diff);
  return toLocalDateKey(dt);
}

export function getMonthGridDays(
  anchorKey: string,
  weekStartsOn: WeekStartsOn,
): Array<{ dateKey: string; inMonth: boolean }> {
  const anchor = parseLocalDateKey(anchorKey);
  const year = anchor.getFullYear();
  const month = anchor.getMonth();
  const firstOfMonth = toLocalDateKey(new Date(year, month, 1, 12));
  const gridStart = startOfWeek(firstOfMonth, weekStartsOn);

  const days: Array<{ dateKey: string; inMonth: boolean }> = [];
  for (let i = 0; i < 42; i += 1) {
    const key = addDays(gridStart, i);
    const dt = parseLocalDateKey(key);
    days.push({
      dateKey: key,
      inMonth: dt.getMonth() === month && dt.getFullYear() === year,
    });
  }
  return days;
}

export function getWeekDays(
  anchorKey: string,
  weekStartsOn: WeekStartsOn,
): string[] {
  const start = startOfWeek(anchorKey, weekStartsOn);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

export function formatRangeLabel(
  mode: CalendarMode,
  anchorKey: string,
  weekStartsOn: WeekStartsOn,
): string {
  const anchor = parseLocalDateKey(anchorKey);
  if (mode === "month") {
    return anchor.toLocaleDateString(undefined, {
      month: "long",
      year: "numeric",
    });
  }
  if (mode === "day") {
    return anchor.toLocaleDateString(undefined, {
      weekday: "short",
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  }
  const days = getWeekDays(anchorKey, weekStartsOn);
  const start = parseLocalDateKey(days[0]!);
  const end = parseLocalDateKey(days[6]!);
  const startStr = start.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
  const endStr = end.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  return `${startStr} – ${endStr}`;
}

export function formatTimeLabel(time24: string): string {
  if (!time24) return "";
  const [rawH, rawM] = time24.split(":");
  const h = Number.parseInt(rawH ?? "0", 10);
  const m = Number.parseInt(rawM ?? "0", 10);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return time24;
  const dt = new Date(2026, 0, 1, h, m);
  return dt.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

export function formatDayHeading(dateKey: string): string {
  if (!dateKey) return "No date";
  const dt = parseLocalDateKey(dateKey);
  return dt.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

export function isTaskOverdue(task: TaskDateSource, todayKey: string): boolean {
  return (
    task.status === "open" &&
    Boolean(task.dueDate) &&
    task.dueDate < todayKey
  );
}

export function getTaskGroup(task: TaskDateSource, todayKey: string): TaskGroup {
  if (task.status === "done") return "Done";
  if (!task.dueDate) return "No date";
  if (task.dueDate < todayKey) return "Overdue";
  if (task.dueDate === todayKey) return "Today";
  return "Upcoming";
}

export function computeNextRecurrenceDate(
  dueDate: string,
  recurrence: TaskRecurrence,
  todayKey: string,
): string {
  const base = dueDate || todayKey;
  if (recurrence === "daily") return addDays(base, 1);
  if (recurrence === "weekly") return addDays(base, 7);
  if (recurrence === "monthly") return addMonths(base, 1);
  return base;
}

export interface ParsedQuickAdd {
  title: string;
  dueDate: string;
  dueTime: string;
  priority: TaskPriority;
  assigneeId: string | null;
  parsedAny: boolean;
}

const WEEKDAY_TOKENS: Record<string, number> = {
  sun: 0,
  sunday: 0,
  mon: 1,
  monday: 1,
  tue: 2,
  tues: 2,
  tuesday: 2,
  wed: 3,
  wednesday: 3,
  thu: 4,
  thur: 4,
  thurs: 4,
  thursday: 4,
  fri: 5,
  friday: 5,
  sat: 6,
  saturday: 6,
};

export function parseQuickAdd(
  rawInput: string,
  todayKey: string,
  assignees: Array<{ id: string; name: string }>,
): ParsedQuickAdd {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      title: "",
      dueDate: "",
      dueTime: "",
      priority: "Normal",
      assigneeId: null,
      parsedAny: false,
    };
  }

  let working = trimmed;
  let dueDate = "";
  let dueTime = "";
  let priority: TaskPriority = "Normal";
  let assigneeId: string | null = null;
  let parsedAny = false;

  // Priority: !high | !medium | !normal
  const prioMatch = working.match(/(?:^|\s)!(high|medium|normal)\b/i);
  if (prioMatch) {
    const p = prioMatch[1]!.toLowerCase();
    priority = p === "high" ? "High" : p === "medium" ? "Medium" : "Normal";
    working = working.replace(prioMatch[0], " ");
    parsedAny = true;
  }

  // Assignee: @Name
  const assigneeMatch = working.match(/(?:^|\s)@([a-zA-Z0-9._-]+)/);
  if (assigneeMatch) {
    const needle = assigneeMatch[1]!.toLowerCase();
    const found = assignees.find(
      (a) =>
        a.name.toLowerCase() === needle ||
        a.name.toLowerCase().split(/\s+/)[0] === needle,
    );
    if (found) {
      assigneeId = found.id;
      working = working.replace(assigneeMatch[0], " ");
      parsedAny = true;
    }
  }

  // Time: 3pm, 3:30pm, 15:00
  const time12Match = working.match(
    /(?:^|\s)(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i,
  );
  if (time12Match) {
    let h = Number.parseInt(time12Match[1]!, 10);
    const m = Number.parseInt(time12Match[2] ?? "0", 10);
    const mer = time12Match[3]!.toLowerCase();
    if (h >= 1 && h <= 12 && m >= 0 && m <= 59) {
      if (mer === "pm" && h < 12) h += 12;
      if (mer === "am" && h === 12) h = 0;
      dueTime = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
      working = working.replace(time12Match[0], " ");
      parsedAny = true;
    }
  } else {
    const time24Match = working.match(/(?:^|\s)([01]?\d|2[0-3]):([0-5]\d)\b/);
    if (time24Match) {
      const h = Number.parseInt(time24Match[1]!, 10);
      const m = Number.parseInt(time24Match[2]!, 10);
      dueTime = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
      working = working.replace(time24Match[0], " ");
      parsedAny = true;
    }
  }

  // Date: today, tomorrow, next week, YYYY-MM-DD, weekday
  const isoMatch = working.match(/(?:^|\s)(\d{4}-\d{2}-\d{2})\b/);
  if (isoMatch) {
    dueDate = isoMatch[1]!;
    working = working.replace(isoMatch[0], " ");
    parsedAny = true;
  } else if (/(?:^|\s)tomorrow\b/i.test(working)) {
    dueDate = addDays(todayKey, 1);
    working = working.replace(/(?:^|\s)tomorrow\b/i, " ");
    parsedAny = true;
  } else if (/(?:^|\s)today\b/i.test(working)) {
    dueDate = todayKey;
    working = working.replace(/(?:^|\s)today\b/i, " ");
    parsedAny = true;
  } else if (/(?:^|\s)next week\b/i.test(working)) {
    dueDate = addDays(todayKey, 7);
    working = working.replace(/(?:^|\s)next week\b/i, " ");
    parsedAny = true;
  } else {
    const wdRegex =
      /(?:^|\s)(sun(?:day)?|mon(?:day)?|tue(?:s|sday)?|wed(?:nesday)?|thu(?:r|rs|rsday)?|fri(?:day)?|sat(?:urday)?)\b/i;
    const wdMatch = working.match(wdRegex);
    if (wdMatch) {
      const targetDow = WEEKDAY_TOKENS[wdMatch[1]!.toLowerCase()];
      if (targetDow !== undefined) {
        const todayDow = parseLocalDateKey(todayKey).getDay();
        let diff = (targetDow - todayDow + 7) % 7;
        if (diff === 0) diff = 7;
        dueDate = addDays(todayKey, diff);
        working = working.replace(wdMatch[0], " ");
        parsedAny = true;
      }
    }
  }

  // If a time was parsed without a date, default date to today so quick-add stays valid.
  if (dueTime && !dueDate) {
    dueDate = todayKey;
  }

  const cleanTitle = working.replace(/\s+/g, " ").trim();
  if (!cleanTitle) {
    return {
      title: trimmed,
      dueDate: "",
      dueTime: "",
      priority: "Normal",
      assigneeId: null,
      parsedAny: false,
    };
  }

  return {
    title: cleanTitle,
    dueDate,
    dueTime,
    priority,
    assigneeId,
    parsedAny,
  };
}
