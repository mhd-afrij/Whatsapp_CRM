import {
  addDays,
  type TaskPriority,
  type TaskRecurrence,
  type TaskReminder,
  type TaskStatus,
} from "@/lib/tasks-utils";

export interface TaskAssignee {
  id: string;
  name: string;
  initials: string;
}

export interface TaskLinkedRecord {
  type: "contact" | "lead";
  id: string;
  name: string;
  deleted?: boolean;
}

export interface SubtaskItem {
  id: string;
  title: string;
  done: boolean;
}

export interface TaskComment {
  id: string;
  author: string;
  body: string;
  at: string;
}

export interface TaskActivityEntry {
  id: string;
  taskId: string;
  actor: string;
  action: string;
  before?: string;
  after?: string;
  at: string;
}

export interface WorkspaceTask {
  id: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string;
  dueTime: string;
  timeZone: string;
  assigneeId: string | null;
  linked: TaskLinkedRecord | null;
  reminder: TaskReminder;
  recurrence: TaskRecurrence;
  subtasks: SubtaskItem[];
  comments: TaskComment[];
  createdBy: string;
  createdAt: string;
  completedAt: string | null;
  syncState?: "saved" | "saving" | "failed";
}

export const TASK_ASSIGNEES: TaskAssignee[] = [
  { id: "usr-afrij", name: "MBM Afrij", initials: "MA" },
  { id: "usr-sarah", name: "Sarah Jenkins", initials: "SJ" },
  { id: "usr-alex", name: "Alex Rivera", initials: "AR" },
  { id: "usr-mira", name: "Mira Patel", initials: "MP" },
  { id: "usr-ravi", name: "Ravi Silva", initials: "RS" },
];

export const MOCK_LINKED_OPTIONS: TaskLinkedRecord[] = [
  { type: "contact", id: "ct-mr-blvck", name: "Mr Blvck" },
  { type: "contact", id: "ct-amara", name: "Amara Fernando" },
  { type: "contact", id: "ct-nimali", name: "Nimali Perera" },
  { type: "lead", id: "lead-101", name: "WhatsApp Business API Onboarding" },
  { type: "lead", id: "lead-104", name: "Cloud Migration Support Desk" },
  { type: "lead", id: "lead-108", name: "Enterprise SLA & Routing Pack" },
];

export const REMINDER_LABELS: Record<TaskReminder, string> = {
  none: "None",
  at_due: "At due time",
  "15m_before": "15 minutes before",
  "1d_before": "1 day before",
};

export const RECURRENCE_LABELS: Record<TaskRecurrence, string> = {
  none: "Does not repeat",
  daily: "Daily",
  weekly: "Weekly",
  monthly: "Monthly",
};

export function createMockTasks(todayKey: string): WorkspaceTask[] {
  const tz =
    typeof Intl !== "undefined"
      ? Intl.DateTimeFormat().resolvedOptions().timeZone
      : "UTC";
  const isoDay = (offset: number) => `${addDays(todayKey, offset)}T09:00:00.000Z`;

  return [
    {
      id: "tsk-101",
      title: "Send revised WhatsApp SLA quote",
      description:
        "Share updated annual pricing tiers and multi-agent routing terms on WhatsApp.",
      status: "open",
      priority: "High",
      dueDate: addDays(todayKey, -2),
      dueTime: "10:00",
      timeZone: tz,
      assigneeId: "usr-afrij",
      linked: {
        type: "lead",
        id: "lead-108",
        name: "Enterprise SLA & Routing Pack",
      },
      reminder: "15m_before",
      recurrence: "none",
      subtasks: [
        { id: "st-1", title: "Confirm seat count with finance", done: true },
        { id: "st-2", title: "Export PDF proposal", done: true },
        { id: "st-3", title: "Send via WhatsApp document", done: false },
      ],
      comments: [
        {
          id: "cm-1",
          author: "Sarah Jenkins",
          body: "Customer asked for 5 agent seats instead of 3.",
          at: isoDay(-1),
        },
      ],
      createdBy: "MBM Afrij",
      createdAt: isoDay(-3),
      completedAt: null,
      syncState: "saved",
    },
    {
      id: "tsk-102",
      title: "Follow up on API onboarding demo",
      description:
        "Check if their engineering team verified the webhook callback URL.",
      status: "open",
      priority: "High",
      dueDate: todayKey,
      dueTime: "14:30",
      timeZone: tz,
      assigneeId: "usr-sarah",
      linked: { type: "contact", id: "ct-mr-blvck", name: "Mr Blvck" },
      reminder: "15m_before",
      recurrence: "weekly",
      subtasks: [
        { id: "st-4", title: "Verify Baileys session health", done: true },
        { id: "st-5", title: "Schedule technical Q&A", done: false },
      ],
      comments: [],
      createdBy: "Sarah Jenkins",
      createdAt: isoDay(-2),
      completedAt: null,
      syncState: "saved",
    },
    {
      id: "tsk-103",
      title: "Review inbound template approvals",
      description: "Audit pending WhatsApp greeting templates for Q1.",
      status: "open",
      priority: "Medium",
      dueDate: todayKey,
      dueTime: "",
      timeZone: tz,
      assigneeId: "usr-alex",
      linked: { type: "contact", id: "ct-amara", name: "Amara Fernando" },
      reminder: "none",
      recurrence: "none",
      subtasks: [],
      comments: [],
      createdBy: "Alex Rivera",
      createdAt: isoDay(-1),
      completedAt: null,
      syncState: "saved",
    },
    {
      id: "tsk-104",
      title: "Prepare cloud migration checklist",
      description: "Send onboarding prerequisites before Thursday kickoff.",
      status: "open",
      priority: "Normal",
      dueDate: addDays(todayKey, 2),
      dueTime: "11:00",
      timeZone: tz,
      assigneeId: "usr-mira",
      linked: {
        type: "lead",
        id: "lead-104",
        name: "Cloud Migration Support Desk",
      },
      reminder: "1d_before",
      recurrence: "none",
      subtasks: [],
      comments: [],
      createdBy: "Mira Patel",
      createdAt: isoDay(-1),
      completedAt: null,
      syncState: "saved",
    },
    {
      id: "tsk-105",
      title: "Clean up duplicate contact tags",
      description: "Merge legacy VIP tags into standard workspace segments.",
      status: "open",
      priority: "Normal",
      dueDate: "",
      dueTime: "",
      timeZone: tz,
      assigneeId: "usr-ravi",
      linked: null,
      reminder: "none",
      recurrence: "none",
      subtasks: [],
      comments: [],
      createdBy: "Ravi Silva",
      createdAt: isoDay(-1),
      completedAt: null,
      syncState: "saved",
    },
    {
      id: "tsk-106",
      title: "Send welcome kit to Ceylon Logistics",
      description: "Delivered onboarding guide and support hours.",
      status: "done",
      priority: "Medium",
      dueDate: addDays(todayKey, -1),
      dueTime: "09:30",
      timeZone: tz,
      assigneeId: "usr-afrij",
      linked: {
        type: "lead",
        id: "lead-101",
        name: "WhatsApp Business API Onboarding",
      },
      reminder: "at_due",
      recurrence: "none",
      subtasks: [
        { id: "st-6", title: "Share WhatsApp support number", done: true },
      ],
      comments: [],
      createdBy: "MBM Afrij",
      createdAt: isoDay(-4),
      completedAt: isoDay(-1),
      syncState: "saved",
    },
  ];
}
