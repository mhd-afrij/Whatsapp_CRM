import { z } from "zod";

export const loginRequestSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
  rememberDevice: z.boolean().optional(),
});

export const authUserSchema = z.object({
  id: z.string(),
  email: z.string().email(),
  fullName: z.string(),
  role: z.string(),
  initials: z.string(),
  status: z.string(),
});

export type LoginRequest = z.infer<typeof loginRequestSchema>;
export type AuthUser = z.infer<typeof authUserSchema>;

export const leadStageSchema = z.enum([
  "New",
  "Contacted",
  "Qualified",
  "Proposal Sent",
  "Negotiation",
  "Won",
  "Lost",
]);
export type LeadStage = z.infer<typeof leadStageSchema>;

export const createContactSchema = z.object({
  name: z.string().trim().min(1),
  role: z.string().trim().optional().default("Customer"),
  company: z.string().trim().optional().default(""),
  phone: z.string().trim().min(3),
  email: z.string().trim().optional().default(""),
  location: z.string().trim().optional().default(""),
  tags: z.array(z.string()).optional().default(["Inbound"]),
  agent: z.string().trim().optional().default("Unassigned"),
  leadStatus: z
    .enum(["Qualified", "Contacted", "Negotiation", "New Lead"])
    .optional()
    .default("New Lead"),
  companySize: z.string().trim().optional().default("50-100 employees"),
  contractValue: z.string().trim().optional().default("$15,000 / yr"),
});

export const createMessageSchema = z.object({
  kind: z.enum(["outgoing", "note"]).default("outgoing"),
  text: z.string().trim().min(1),
});

export const createLeadSchema = z.object({
  title: z.string().trim().min(1),
  company: z.string().trim().min(1),
  stage: leadStageSchema.default("New"),
  value: z.string().trim().default("$25,000 / yr"),
  priority: z
    .enum(["High Priority", "Medium", "Normal", "Closed Won", "Closed Lost"])
    .default("Medium"),
  tag: z.string().trim().default("Enterprise"),
  owner: z.string().trim().default("Alex Rivera"),
  expectedClose: z.string().trim().default("Next Month"),
});

export const updateLeadSchema = z.object({
  stage: leadStageSchema.optional(),
  priority: z
    .enum(["High Priority", "Medium", "Normal", "Closed Won", "Closed Lost"])
    .optional(),
});

export const createTaskSchema = z.object({
  title: z.string().trim().min(1),
  description: z.string().trim().optional().default(""),
  customer: z.string().trim().min(1),
  relatedLead: z.string().trim().optional().default("General"),
  agent: z.string().trim().optional().default("Sarah Jenkins"),
  dueDate: z.string().trim().optional().default("Tomorrow, 10:00 AM"),
  priority: z.enum(["Urgent", "High", "Medium", "Low"]).default("Medium"),
});

export const updateTaskSchema = z.object({
  completed: z.boolean().optional(),
  priority: z.enum(["Urgent", "High", "Medium", "Low"]).optional(),
});

export const createTagSchema = z.object({
  name: z.string().trim().min(1),
  color: z.string().trim().default("#16A34A"),
});

export const createSegmentSchema = z.object({
  name: z.string().trim().min(1),
  rule: z.string().trim().min(1),
});

export interface CrmContact {
  id: string;
  name: string;
  initials: string;
  role: string;
  company: string;
  phone: string;
  whatsappId: string;
  email: string;
  location: string;
  tags: string[];
  agent: string;
  agentInitials: string;
  lastInteraction: string;
  leadStatus: "Qualified" | "Contacted" | "Negotiation" | "New Lead";
  companySize: string;
  contractValue: string;
  lastMessagePreview: string;
}

export interface ThreadMessage {
  id: string;
  kind: "incoming" | "outgoing" | "voice" | "note";
  text?: string;
  duration?: string;
  author?: string;
  time: string;
}

export interface CrmConversation {
  id: string;
  contactId: string;
  name: string;
  initials: string;
  role: string;
  company: string;
  phone: string;
  email: string;
  location: string;
  status: "online" | "away" | "offline";
  inboxStatus: "Open" | "Pending" | "Closed";
  lastMessage: string;
  time: string;
  tags: string[];
  unread: number;
  assignedTo: string;
  dealSize: string;
  probability: string;
  stage: string;
  messages: ThreadMessage[];
}

export interface CrmLead {
  id: string;
  title: string;
  company: string;
  stage: LeadStage;
  value: string;
  priority: "High Priority" | "Medium" | "Normal" | "Closed Won" | "Closed Lost";
  tag: string;
  owner: string;
  ownerInitials: string;
  expectedClose: string;
  age: string;
}

export interface CrmTask {
  id: string;
  title: string;
  description: string;
  customer: string;
  customerInitials: string;
  relatedLead: string;
  agent: string;
  agentInitials: string;
  dueDate: string;
  dueTone: "danger" | "warning" | "normal";
  priority: "Urgent" | "High" | "Medium" | "Low";
  completed: boolean;
}

export interface CrmTag {
  id: string;
  name: string;
  color: string;
  pillClass: string;
  contacts: number;
  conversations: number;
  createdAt: string;
}

export interface CrmSegment {
  id: string;
  name: string;
  matches: string;
  rule: string;
  updatedAt: string;
}

export interface CrmAuditLog {
  id: string;
  initials: string;
  accentClass: string;
  title: string;
  meta: string;
  badge: string;
}

export interface OverviewData {
  storageMode: "supabase" | "memory";
  activeConversations: number;
  unreadCount: number;
  pipelineConversion: string;
  newLeads: number;
  activeLeads: number;
  pendingFollowUps: number;
  unreadConversations: number;
  webhookLatency: string;
  recentActivities: CrmAuditLog[];
  newLeads: number;
  activeLeads: number;
  pendingFollowUps: number;
  unreadConversations: number;
}
