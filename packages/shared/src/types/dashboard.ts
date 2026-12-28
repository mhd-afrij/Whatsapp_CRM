export type DashboardRangePreset =
  | "today"
  | "yesterday"
  | "7d"
  | "30d"
  | "90d"
  | "this_month"
  | "prev_month"
  | "custom";

export type DashboardScope = "org" | "mine";

export interface DashboardWhatsAppAccount {
  id: string;
  name: string;
  phoneNumber: string | null;
  status: string;
  isDefault: boolean;
  lastConnectedAt: string | null;
  lastError: string | null;
  chatCount: number;
  inboundCount: number;
  outboundCount: number;
  failedCount: number;
}

export interface DashboardVolumePoint {
  date: string;
  label: string;
  inbound: number;
  outbound: number;
  activeChats: number;
}

export interface DashboardPipelineStageMetric {
  stage: string;
  count: number;
  value: number;
  probability: number;
}

export interface DashboardLeadSourceMetric {
  source: string;
  count: number;
  value: number;
}

export interface DashboardMessageTypeMetric {
  type: string;
  count: number;
}

export interface DashboardMessagingFunnel {
  sent: number;
  delivered: number;
  read: number;
  failed: number;
  pending: number;
  deliveryRate: number;
  readRate: number;
  byType: DashboardMessageTypeMetric[];
}

export interface DashboardTeamMemberMetric {
  userId: string;
  name: string;
  role: string;
  availability: string;
  assignedConversations: number;
  resolvedConversations: number;
  avgFirstResponseSec: number | null;
  followUpsCompleted: number;
}

export interface DashboardRecentConversation {
  id: string;
  contactName: string;
  phone: string;
  lastMessage: string;
  lastMessageAt: string;
  status: "Open" | "Waiting" | "Closed";
  stage: string;
  assignee: string;
  unread: number;
  accountId: string | null;
  accountName: string;
  priority: "High" | "Normal" | "Low";
}

export interface DashboardFollowUpItem {
  id: string;
  title: string;
  contactName: string;
  assignee: string;
  dueDate: string;
  priority: string;
  status: "overdue" | "today" | "upcoming" | "completed";
  completed: boolean;
}

export interface DashboardActivityItem {
  id: string;
  action: string;
  actor: string;
  target: string;
  timestamp: string;
  href: string;
}

export interface DashboardKpis {
  conversations: {
    total: number;
    active: number;
    open: number;
    unassigned: number;
    waiting: number;
    resolved: number;
  };
  messaging: {
    sent: number;
    received: number;
    delivered: number;
    read: number;
    failed: number;
    pending: number;
    deliveryRate: number;
    readRate: number;
  };
  contacts: {
    total: number;
    newContacts: number;
    returningContacts: number;
  };
  leads: {
    total: number;
    newLeads: number;
    qualifiedLeads: number;
    wonDeals: number;
    lostDeals: number;
    conversionRate: number;
    pipelineValue: number;
    wonRevenue: number;
  };
  team: {
    totalMembers: number;
    onlineAgents: number;
    offlineAgents: number;
    busyAgents: number;
    medianFirstResponseSec: number | null;
    avgResolutionSec: number | null;
  };
  followUps: {
    pending: number;
    overdue: number;
    dueToday: number;
    upcoming: number;
    completed: number;
  };
}

export interface DashboardOverviewResponse {
  meta: {
    workspaceName: string;
    timezone: string;
    generatedAt: string;
    range: DashboardRangePreset;
    from: string;
    to: string;
    accountId: string | null;
    scope: DashboardScope;
    roleName: string;
  };
  kpis: DashboardKpis;
  accounts: DashboardWhatsAppAccount[];
  volumeSeries: DashboardVolumePoint[];
  pipelineByStage: DashboardPipelineStageMetric[];
  leadSources: DashboardLeadSourceMetric[];
  messagingFunnel: DashboardMessagingFunnel;
  heatmap: number[][];
  teamPerformance: DashboardTeamMemberMetric[];
  recentConversations: DashboardRecentConversation[];
  followUps: DashboardFollowUpItem[];
  recentActivity: DashboardActivityItem[];
}
