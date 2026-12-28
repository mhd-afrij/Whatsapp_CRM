export type AgentAvailabilityStatus =
  | "online"
  | "offline"
  | "away"
  | "busy"
  | "on_break";

export type TeamRoutingMode = "manual" | "round_robin" | "least_loaded";

export interface ShiftDaySchedule {
  enabled: boolean;
  start: string;
  end: string;
  breakStart: string;
  breakEnd: string;
}

export interface EmployeeWorkingSchedule {
  timezone: string;
  weekly: Record<
    | "monday"
    | "tuesday"
    | "wednesday"
    | "thursday"
    | "friday"
    | "saturday"
    | "sunday",
    ShiftDaySchedule
  >;
}

export interface EmployeeHoliday {
  id: string;
  date: string;
  label: string;
}

export interface TeamDepartment {
  id: string;
  organizationId: string;
  name: string;
  description: string;
  createdAt: string;
  updatedAt: string;
}

export interface TeamSummary {
  id: string;
  organizationId: string;
  departmentId: string | null;
  departmentName: string | null;
  name: string;
  description: string;
  leaderUserId: string | null;
  leaderName: string | null;
  routingMode: TeamRoutingMode;
  maxChatsPerAgent: number;
  memberIds: string[];
  memberCount: number;
  activeConversations: number;
  resolvedConversations: number;
  createdAt: string;
  updatedAt: string;
}

export interface WhatsAppAccessGrant {
  accountId: string;
  accountLabel: string;
  phoneNumber: string | null;
  status: string;
  canSend: boolean;
  canManage: boolean;
}

export interface TeamEmployeeRecord {
  id: string;
  email: string;
  name: string;
  employeeCode: string;
  status: "active" | "suspended";
  role: {
    id: string;
    name: string;
    slug: string;
    permissions: string[];
  };
  departmentId: string | null;
  departmentName: string | null;
  teams: { id: string; name: string; isLeader: boolean }[];
  availability: AgentAvailabilityStatus;
  maxActiveChats: number;
  activeConversations: number;
  pendingConversations: number;
  unreadMessages: number;
  assignedTasks: number;
  completedTasks: number;
  whatsappAccess: WhatsAppAccessGrant[];
  workingSchedule: EmployeeWorkingSchedule;
  holidays: EmployeeHoliday[];
  lastActiveAt: string;
  createdAt: string;
}

export interface TeamDashboardSummary {
  totalEmployees: number;
  activeMembers: number;
  onlineAgents: number;
  offlineAgents: number;
  activeConversations: number;
  pendingInvitations: number;
  organizationTimezone: string;
}

export interface ConversationAssignmentHistoryItem {
  id: string;
  conversationId: string;
  contactName: string;
  fromUserId: string | null;
  fromUserName: string | null;
  toUserId: string | null;
  toUserName: string | null;
  toTeamId: string | null;
  toTeamName: string | null;
  assignedBy: string | null;
  assignedByName: string | null;
  mode: "manual" | "auto" | "round_robin" | "transfer";
  reason: string;
  createdAt: string;
}

export interface AgentPerformanceMetric {
  userId: string;
  name: string;
  roleName: string;
  teamNames: string[];
  availability: AgentAvailabilityStatus;
  conversationsAssigned: number;
  conversationsResolved: number;
  unansweredConversations: number;
  activeWorkload: number;
  maxActiveChats: number;
  tasksCompleted: number;
  firstResponseTimeSec: number | null;
  avgResolutionTimeSec: number | null;
  csatScore: number | null;
}

export interface TeamPerformanceMetric {
  teamId: string;
  teamName: string;
  memberCount: number;
  conversationsAssigned: number;
  conversationsResolved: number;
  unansweredConversations: number;
  tasksCompleted: number;
  firstResponseTimeSec: number | null;
  avgResolutionTimeSec: number | null;
}
