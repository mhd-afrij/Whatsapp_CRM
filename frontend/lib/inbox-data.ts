export type ConversationStatus = "open" | "pending" | "resolved";
export type LeadStage =
  | "New"
  | "Contacted"
  | "Qualified"
  | "Negotiation"
  | "Won"
  | "Lost";

export type MessageDirection = "in" | "out" | "note";
export type DeliveryState =
  | "Pending"
  | "Sent"
  | "Delivered"
  | "Read"
  | "Failed";
export type FollowUpDue = "Today" | "Tomorrow" | "This week";

export interface CustomFieldItem {
  key: string;
  value: string;
}

export interface TaskItem {
  id: string;
  title: string;
  due: string;
  done: boolean;
}

export interface HistoryConversationItem {
  id: string;
  summary: string;
  date: string;
  status: string;
}

export interface LinkedCrmRecord {
  id: string;
  type: "Lead" | "Deal" | "Contact" | "Task";
  title: string;
  href: string;
}

export interface ContactProfile {
  id: string;
  name: string;
  phone: string;
  email: string;
  company: string;
  stage: LeadStage;
  linkedLeadId?: string | null;
  leadRecord: string;
  leadSource: string;
  leadValue: string;
  leadOwner: string;
  tags: string[];
  segments: string[];
  customFields: CustomFieldItem[];
}

export interface InboxMessage {
  id: string;
  messageId?: string;
  direction: MessageDirection;
  body: string;
  timestamp: string;
  deliveryState?: DeliveryState;
  sentAt?: string | null;
  deliveredAt?: string | null;
  readAt?: string | null;
  statusUpdatedAt?: string | null;
  template?: boolean;
  author?: string;
  messageType?:
    | "text"
    | "image"
    | "video"
    | "audio"
    | "voice"
    | "document"
    | "sticker";
  mediaUrl?: string | null;
  quotedContent?: string | null;
  isDeleted?: boolean;
  isEdited?: boolean;
}

export interface FollowUpItem {
  id: string;
  text: string;
  due: FollowUpDue;
  done: boolean;
  createdAt: string;
}

export interface ActivityEvent {
  id: string;
  summary: string;
  actor: string;
  timestamp: string;
}

export interface SessionWindowState {
  open: boolean;
  hoursLeft: number;
  minutesLeft: number;
  templateOnly?: boolean;
}

export interface Conversation {
  id: string;
  accountId: string;
  accountLabel?: string;
  remoteJid: string;
  contact: ContactProfile;
  status: ConversationStatus;
  assignee: string | null;
  team: string | null;
  unreadCount: number;
  sessionWindow: SessionWindowState;
  draft: string;
  messages: InboxMessage[];
  followUps: FollowUpItem[];
  tasks: TaskItem[];
  history: HistoryConversationItem[];
  linkedRecords: LinkedCrmRecord[];
  activity: ActivityEvent[];
}

export interface ApprovedTemplate {
  id: string;
  name: string;
  category: string;
  body: string;
}

export const APPROVED_TEMPLATES: ApprovedTemplate[] = [
  {
    id: "tpl-greeting",
    name: "Welcome greeting",
    category: "Onboarding",
    body: "Hello {{name}}, thanks for reaching out to CRM Workspace. How can our team help you today?",
  },
  {
    id: "tpl-followup",
    name: "Follow-up check-in",
    category: "Sales",
    body: "Hi {{name}}, following up on our recent conversation regarding your inquiry. Would you like to schedule a quick call?",
  },
  {
    id: "tpl-proposal",
    name: "Proposal summary",
    category: "Sales",
    body: "Hi {{name}}, we have prepared the requested plan details for your team. Reply here if you would like us to walk through them.",
  },
  {
    id: "tpl-support",
    name: "Support ticket update",
    category: "Support",
    body: "Hello {{name}}, our support team has an update on your request. Please reply when you are available to continue.",
  },
];

export const TEAM_ASSIGNEES = ["MBM Afrij", "Mira", "Sarah", "Alex", "Ravi"];
export const TEAMS = ["Sales", "Support", "Onboarding", "Enterprise"];

export const LEAD_STAGES: LeadStage[] = [
  "New",
  "Contacted",
  "Qualified",
  "Negotiation",
  "Won",
  "Lost",
];

export function normalizePhoneForMatch(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("0") && digits.length === 10) {
    return `94${digits.slice(1)}`;
  }
  return digits;
}

export function formatInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0];
  const last = parts[parts.length - 1];
  if (!first) return "WA";
  if (!last || parts.length === 1) return first.slice(0, 2).toUpperCase();
  return `${first[0] ?? ""}${last[0] ?? ""}`.toUpperCase() || "WA";
}

export function isValidWhatsAppSessionOpen(conv: Conversation): boolean {
  return conv.sessionWindow.open && !conv.sessionWindow.templateOnly;
}

export const MOCK_CONVERSATIONS: Conversation[] = [
  {
    id: "conv-mr-blvck",
    accountId: "acc-main",
    accountLabel: "Main Support",
    remoteJid: "94765655026@s.whatsapp.net",
    contact: {
      id: "ct-1",
      name: "Mr Blvck",
      phone: "+94 76 565 5026",
      email: "ops@blvckstudio.lk",
      company: "Blvck Studio",
      stage: "Qualified",
      leadRecord: "LD-1042 · Workspace Rollout",
      leadSource: "WhatsApp inbound",
      leadValue: "$2,400 / yr",
      leadOwner: "MBM Afrij",
      tags: ["WhatsApp", "Priority"],
      segments: ["Sri Lanka SMB"],
      customFields: [
        { key: "Lines needed", value: "2 numbers" },
        { key: "Timezone", value: "Asia/Colombo" },
      ],
    },
    status: "open",
    assignee: "MBM Afrij",
    team: "Sales",
    unreadCount: 1,
    sessionWindow: { open: true, hoursLeft: 14, minutesLeft: 18 },
    draft: "",
    messages: [
      {
        id: "m-1",
        direction: "in",
        body: "Hii, we want to connect two WhatsApp support numbers.",
        timestamp: "2026-12-23T08:10:00Z",
      },
      {
        id: "m-2",
        direction: "out",
        body: "Hello! Both lines can be linked in WhatsApp Connection and routed into Shared Inbox.",
        timestamp: "2026-12-23T08:14:00Z",
        deliveryState: "Read",
      },
      {
        id: "m-3",
        direction: "note",
        body: "Customer prefers afternoon onboarding call after 2:00 PM.",
        timestamp: "2026-12-23T08:18:00Z",
        author: "MBM Afrij",
      },
      {
        id: "m-4",
        direction: "in",
        body: "Great, can you share the onboarding checklist?",
        timestamp: "2026-12-23T09:05:00Z",
      },
    ],
    followUps: [
      {
        id: "fu-1",
        text: "Send onboarding checklist PDF",
        due: "Today",
        done: false,
        createdAt: "2026-12-23T08:20:00Z",
      },
    ],
    tasks: [
      {
        id: "tsk-1",
        title: "Verify second WhatsApp line QR",
        due: "Today",
        done: false,
      },
    ],
    history: [
      {
        id: "hist-1",
        summary: "Initial pricing inquiry via WhatsApp",
        date: "Dec 18",
        status: "Resolved",
      },
    ],
    linkedRecords: [
      {
        id: "rec-1",
        type: "Lead",
        title: "LD-1042 · Workspace Rollout",
        href: "/pipeline",
      },
      {
        id: "rec-2",
        type: "Contact",
        title: "Blvck Studio Profile",
        href: "/contacts",
      },
    ],
    activity: [
      {
        id: "act-1",
        summary: "Stage updated to Qualified",
        actor: "MBM Afrij",
        timestamp: "2026-12-23T08:15:00Z",
      },
      {
        id: "act-2",
        summary: "Assigned to MBM Afrij",
        actor: "System",
        timestamp: "2026-12-23T08:11:00Z",
      },
    ],
  },
  {
    id: "conv-jonathan",
    accountId: "acc-main",
    accountLabel: "Main Support",
    remoteJid: "15552345678@s.whatsapp.net",
    contact: {
      id: "ct-2",
      name: "Jonathan Vance",
      phone: "+1 555 234 5678",
      email: "j.vance@enterprise.io",
      company: "Enterprise.io",
      stage: "Negotiation",
      leadRecord: "LD-1038 · Multi-Agent Seat Pack",
      leadSource: "Website form",
      leadValue: "$8,500 / yr",
      leadOwner: "Sarah",
      tags: ["Enterprise", "Demo"],
      segments: ["North America"],
      customFields: [{ key: "Seats", value: "12 agents" }],
    },
    status: "pending",
    assignee: "Sarah",
    team: "Enterprise",
    unreadCount: 0,
    sessionWindow: {
      open: false,
      hoursLeft: 0,
      minutesLeft: 0,
      templateOnly: true,
    },
    draft: "",
    messages: [
      {
        id: "m-201",
        direction: "out",
        body: "Hi Jonathan, following up on our recent conversation regarding your inquiry. Would you like to schedule a quick call?",
        timestamp: "2026-12-21T16:30:00Z",
        deliveryState: "Delivered",
        template: true,
      },
    ],
    followUps: [
      {
        id: "fu-2",
        text: "Confirm team seat count",
        due: "Tomorrow",
        done: false,
        createdAt: "2026-12-21T16:35:00Z",
      },
    ],
    tasks: [],
    history: [],
    linkedRecords: [
      {
        id: "rec-201",
        type: "Deal",
        title: "LD-1038 · Multi-Agent Seat Pack",
        href: "/pipeline",
      },
    ],
    activity: [
      {
        id: "act-21",
        summary: "Sent template Follow-up check-in",
        actor: "Sarah",
        timestamp: "2026-12-21T16:30:00Z",
      },
    ],
  },
  {
    id: "conv-elena",
    accountId: "acc-main",
    accountLabel: "Main Support",
    remoteJid: "442079460912@s.whatsapp.net",
    contact: {
      id: "ct-3",
      name: "Elena Rostova",
      phone: "+44 20 7946 0912",
      email: "elena@rostova.co.uk",
      company: "Rostova Consulting",
      stage: "New",
      leadRecord: "LD-1045 · UK Partner Inquiry",
      leadSource: "Referral",
      leadValue: "$3,200 / yr",
      leadOwner: "Alex",
      tags: ["Partner"],
      segments: ["UK Partners"],
      customFields: [],
    },
    status: "open",
    assignee: null,
    team: "Support",
    unreadCount: 2,
    sessionWindow: { open: true, hoursLeft: 21, minutesLeft: 40 },
    draft: "",
    messages: [
      {
        id: "m-301",
        direction: "in",
        body: "Hi team, do you support UK numbers with shared agent assignment?",
        timestamp: "2026-12-23T06:50:00Z",
      },
    ],
    followUps: [],
    tasks: [],
    history: [],
    linkedRecords: [],
    activity: [
      {
        id: "act-31",
        summary: "Conversation opened from inbound message",
        actor: "System",
        timestamp: "2026-12-23T06:50:00Z",
      },
    ],
  },
  {
    id: "conv-marcus",
    accountId: "acc-main",
    accountLabel: "Main Support",
    remoteJid: "15559876543@s.whatsapp.net",
    contact: {
      id: "ct-4",
      name: "Marcus Thorne",
      phone: "+1 555 987 6543",
      email: "m.thorne@globaltech.com",
      company: "GlobalTech",
      stage: "Won",
      leadRecord: "LD-1019 · Support Desk Team",
      leadSource: "Ads",
      leadValue: "$4,800 / yr",
      leadOwner: "Mira",
      tags: ["Customer"],
      segments: ["Active Accounts"],
      customFields: [{ key: "Plan", value: "Team Pro" }],
    },
    status: "resolved",
    assignee: "Mira",
    team: "Onboarding",
    unreadCount: 0,
    sessionWindow: { open: true, hoursLeft: 6, minutesLeft: 5 },
    draft: "",
    messages: [
      {
        id: "m-401",
        direction: "in",
        body: "Everything is synced and working now. Thank you!",
        timestamp: "2026-12-22T14:12:00Z",
      },
      {
        id: "m-402",
        direction: "out",
        body: "Glad to hear it, Marcus. Marking this thread resolved—reach out anytime.",
        timestamp: "2026-12-22T14:15:00Z",
        deliveryState: "Read",
      },
    ],
    followUps: [
      {
        id: "fu-4",
        text: "30-day check-in after onboarding",
        due: "This week",
        done: true,
        createdAt: "2026-12-22T14:16:00Z",
      },
    ],
    tasks: [
      {
        id: "tsk-4",
        title: "Archive onboarding checklist",
        due: "Completed",
        done: true,
      },
    ],
    history: [],
    linkedRecords: [],
    activity: [
      {
        id: "act-41",
        summary: "Status changed to Resolved",
        actor: "Mira",
        timestamp: "2026-12-22T14:15:00Z",
      },
    ],
  },
];
