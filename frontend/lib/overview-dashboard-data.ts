export type DateRangePreset = "7d" | "30d" | "90d" | "custom";

export interface OverviewKpis {
  activeConversations: {
    value: number;
    delta: string;
    trend: "up" | "down";
    sublabel: string;
    breakdowns: { label: string; value: number }[];
  };
  conversionRate: {
    value: number;
    delta: string;
    trend: "up" | "down";
    sublabel: string;
    breakdowns: { label: string; value: number }[];
  };
  medianFirstResponseSec: {
    value: number;
    formatted: string;
    delta: string;
    trend: "up" | "down";
    sublabel: string;
    breakdowns: { label: string; value: string }[];
  };
  pendingFollowUps: {
    value: number;
    delta: string;
    trend: "up" | "down";
    sublabel: string;
    breakdowns: { label: string; value: number }[];
  };
}

export interface VolumePoint {
  date: string;
  inbound: number;
  replies: number;
}

export interface QuarterlyPipelinePoint {
  quarter: string;
  leadsCreated: number;
  dealsWon: number;
}

export interface RadarSourcePoint {
  axis: string;
  thisPeriod: number;
  lastPeriod: number;
}

export interface HeatmapCell {
  day: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  hour: number;
  count: number;
}

export type ConversationStatus = "Open" | "Waiting" | "Resolved" | "Overdue";

export interface ConversationRow {
  id: string;
  contact: string;
  phone: string;
  stage: string;
  assignee: string;
  lastMessageAt: string;
  responseTimeSec: number;
  status: ConversationStatus;
}

export const kpis: OverviewKpis = {
  activeConversations: {
    value: 4,
    delta: "+14.3%",
    trend: "up",
    sublabel: "Open WhatsApp threads across active lines",
    breakdowns: [
      { label: "Waiting on reply", value: 2 },
      { label: "Assigned", value: 3 },
      { label: "Unassigned", value: 1 },
    ],
  },
  conversionRate: {
    value: 11.1,
    delta: "+2.4%",
    trend: "up",
    sublabel: "Qualified leads converted to won deals",
    breakdowns: [
      { label: "New", value: 36 },
      { label: "Qualified", value: 16 },
      { label: "Won", value: 4 },
    ],
  },
  medianFirstResponseSec: {
    value: 400,
    formatted: "6m 40s",
    delta: "-18.0%",
    trend: "up",
    sublabel: "Faster than 8m 08s last period",
    breakdowns: [
      { label: "Mira", value: "3m" },
      { label: "Sarah", value: "4m" },
      { label: "Alex", value: "9m" },
      { label: "Ravi", value: "14m" },
    ],
  },
  pendingFollowUps: {
    value: 4,
    delta: "+1",
    trend: "down",
    sublabel: "Scheduled callbacks & WhatsApp check-ins",
    breakdowns: [
      { label: "Overdue", value: 2 },
      { label: "Due today", value: 1 },
      { label: "Upcoming", value: 1 },
    ],
  },
};

function buildVolumeSeries(): VolumePoint[] {
  const base = new Date("2026-12-23T00:00:00Z");
  const rows: VolumePoint[] = [];
  for (let i = 89; i >= 0; i -= 1) {
    const d = new Date(base);
    d.setUTCDate(base.getUTCDate() - i);
    const label = d.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    });
    const wave = Math.sin(i * 0.42) * 8 + Math.cos(i * 0.19) * 5;
    const inbound = Math.max(12, Math.round(34 + wave + (i % 5 === 0 ? 7 : 0)));
    const replies = Math.max(9, Math.round(inbound * (0.78 + ((i % 7) * 0.02))));
    rows.push({
      date: label,
      inbound,
      replies: Math.min(inbound + 2, replies),
    });
  }
  return rows;
}

export const volume: VolumePoint[] = buildVolumeSeries();

export const quarterly: QuarterlyPipelinePoint[] = [
  { quarter: "Q1 2026", leadsCreated: 64, dealsWon: 8 },
  { quarter: "Q2 2026", leadsCreated: 78, dealsWon: 11 },
  { quarter: "Q3 2026", leadsCreated: 92, dealsWon: 14 },
  { quarter: "Q4 2026", leadsCreated: 108, dealsWon: 18 },
];

export const radar: RadarSourcePoint[] = [
  { axis: "WhatsApp inbound", thisPeriod: 88, lastPeriod: 74 },
  { axis: "Website form", thisPeriod: 72, lastPeriod: 68 },
  { axis: "Referral", thisPeriod: 81, lastPeriod: 65 },
  { axis: "Ads", thisPeriod: 64, lastPeriod: 71 },
  { axis: "Cold outreach", thisPeriod: 53, lastPeriod: 49 },
  { axis: "Events", thisPeriod: 67, lastPeriod: 58 },
];

function buildHeatmap(): HeatmapCell[] {
  const cells: HeatmapCell[] = [];
  for (let day = 0 as 0 | 1 | 2 | 3 | 4 | 5 | 6; day < 7; day = (day + 1) as 0 | 1 | 2 | 3 | 4 | 5 | 6) {
    for (let hour = 0; hour < 24; hour += 1) {
      const isWeekend = day === 0 || day === 6;
      const businessBoost =
        hour >= 9 && hour <= 18 ? (isWeekend ? 4 : 11) : hour >= 19 && hour <= 21 ? 5 : 1;
      const peakMidday = hour >= 11 && hour <= 15 && !isWeekend ? 6 : 0;
      const jitter = ((day * 7 + hour * 3) % 5);
      const count = Math.max(0, businessBoost + peakMidday + jitter - (hour < 6 ? 2 : 0));
      cells.push({ day, hour, count });
    }
    if (day === 6) break;
  }
  return cells;
}

export const heatmap: HeatmapCell[] = buildHeatmap();

export const weeklyActivity = [
  { week: "Wk 1", inbound: 194, resolved: 168 },
  { week: "Wk 2", inbound: 218, resolved: 196 },
  { week: "Wk 3", inbound: 205, resolved: 189 },
  { week: "Wk 4", inbound: 242, resolved: 221 },
];

export const conversations: ConversationRow[] = [
  {
    id: "conv-1",
    contact: "Mr Blvck",
    phone: "+94 76 565 5026",
    stage: "Qualified",
    assignee: "Mira",
    lastMessageAt: "2026-12-23T09:12:00Z",
    responseTimeSec: 180,
    status: "Open",
  },
  {
    id: "conv-2",
    contact: "Jonathan Vance",
    phone: "+1 555 234 5678",
    stage: "Proposal",
    assignee: "Sarah",
    lastMessageAt: "2026-12-23T08:45:00Z",
    responseTimeSec: 240,
    status: "Waiting",
  },
  {
    id: "conv-3",
    contact: "Elena Rostova",
    phone: "+44 20 7946 0912",
    stage: "New Lead",
    assignee: "Alex",
    lastMessageAt: "2026-12-22T17:30:00Z",
    responseTimeSec: 540,
    status: "Overdue",
  },
  {
    id: "conv-4",
    contact: "Marcus Thorne",
    phone: "+1 555 987 6543",
    stage: "Won",
    assignee: "Ravi",
    lastMessageAt: "2026-12-22T14:15:00Z",
    responseTimeSec: 840,
    status: "Resolved",
  },
];
