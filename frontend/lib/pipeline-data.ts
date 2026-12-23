import type { CrmLead, LeadStage } from "@whatsapp-crm/shared";

export type StageId =
  | "new"
  | "contacted"
  | "qualified"
  | "proposal_sent"
  | "negotiation"
  | "won";

export type LeadPriority = "High" | "Medium" | "Normal";

export interface PipelineStage {
  id: StageId;
  name: string;
  apiStage: LeadStage;
  probability: number;
  dotColor: string;
}

export interface PipelineLead {
  id: string;
  title: string;
  company: string;
  value: number;
  priority: LeadPriority;
  tag: string;
  owner: string;
}

export type ColumnsMap = Record<StageId, string[]>;

export interface PipelineAuditEntry {
  id: string;
  actor: string;
  action: string;
  leadTitle: string;
  fromStage?: string;
  toStage?: string;
  timestamp: string;
}

export const STAGES: PipelineStage[] = [
  {
    id: "new",
    name: "New",
    apiStage: "New",
    probability: 10,
    dotColor: "#38BDF8",
  },
  {
    id: "contacted",
    name: "Contacted",
    apiStage: "Contacted",
    probability: 20,
    dotColor: "#A78BFA",
  },
  {
    id: "qualified",
    name: "Qualified",
    apiStage: "Qualified",
    probability: 40,
    dotColor: "#F472B6",
  },
  {
    id: "proposal_sent",
    name: "Proposal sent",
    apiStage: "Proposal Sent",
    probability: 60,
    dotColor: "#FB923C",
  },
  {
    id: "negotiation",
    name: "Negotiation",
    apiStage: "Negotiation",
    probability: 80,
    dotColor: "#2DD4BF",
  },
  {
    id: "won",
    name: "Won",
    apiStage: "Won",
    probability: 100,
    dotColor: "#1FD19A",
  },
];

export const STAGE_MAP: Record<StageId, PipelineStage> = STAGES.reduce(
  (acc, stage) => {
    acc[stage.id] = stage;
    return acc;
  },
  {} as Record<StageId, PipelineStage>,
);

export const PIPELINE_OWNERS = [
  "MBM Afrij",
  "Alex Rivera",
  "Sarah Jenkins",
  "Nimali Perera",
] as const;

export const MOCK_PIPELINE_LEADS: Array<PipelineLead & { stage: StageId }> = [
  {
    id: "lead-101",
    title: "WhatsApp Business API Onboarding",
    company: "Ceylon Logistics Ltd",
    value: 18000,
    priority: "High",
    tag: "Enterprise",
    owner: "MBM Afrij",
    stage: "new",
  },
  {
    id: "lead-102",
    title: "Multi-agent Shared Inbox Rollout",
    company: "Lanka Fresh Markets",
    value: 12000,
    priority: "Medium",
    tag: "Retail",
    owner: "Alex Rivera",
    stage: "new",
  },
  {
    id: "lead-103",
    title: "Automated Order Notifications",
    company: "Kandy Spice Exports",
    value: 9500,
    priority: "Normal",
    tag: "SMB",
    owner: "Sarah Jenkins",
    stage: "new",
  },
  {
    id: "lead-104",
    title: "Cloud Migration Support Desk",
    company: "Horizon Cloud Systems",
    value: 32000,
    priority: "High",
    tag: "VIP lead",
    owner: "MBM Afrij",
    stage: "contacted",
  },
  {
    id: "lead-105",
    title: "Clinic Appointment Reminders",
    company: "Metro Care Hospitals",
    value: 24000,
    priority: "Medium",
    tag: "Healthcare",
    owner: "Nimali Perera",
    stage: "contacted",
  },
  {
    id: "lead-106",
    title: "Regional Sales Team Expansion",
    company: "Apex Distribution",
    value: 45000,
    priority: "High",
    tag: "Enterprise",
    owner: "Sarah Jenkins",
    stage: "qualified",
  },
  {
    id: "lead-107",
    title: "Customer Support Automation",
    company: "Serendib Travels",
    value: 15000,
    priority: "Normal",
    tag: "SMB",
    owner: "Alex Rivera",
    stage: "qualified",
  },
  {
    id: "lead-108",
    title: "Enterprise SLA & Routing Pack",
    company: "Vanguard FinTech",
    value: 64000,
    priority: "High",
    tag: "VIP lead",
    owner: "MBM Afrij",
    stage: "proposal_sent",
  },
  {
    id: "lead-109",
    title: "Omnichannel Lead Capture",
    company: "BlueOcean Realty",
    value: 28000,
    priority: "Medium",
    tag: "Mid-market",
    owner: "Nimali Perera",
    stage: "negotiation",
  },
  {
    id: "lead-110",
    title: "Annual Support Desk Renewal",
    company: "Colombo Port Services",
    value: 52000,
    priority: "High",
    tag: "VIP lead",
    owner: "MBM Afrij",
    stage: "won",
  },
  {
    id: "lead-111",
    title: "Catalog Inquiry Bot Setup",
    company: "island Threads Co",
    value: 14000,
    priority: "Normal",
    tag: "SMB",
    owner: "Alex Rivera",
    stage: "won",
  },
];

export function emptyColumns(): ColumnsMap {
  return {
    new: [],
    contacted: [],
    qualified: [],
    proposal_sent: [],
    negotiation: [],
    won: [],
  };
}

export function buildColumnsFromLeads(
  items: Array<PipelineLead & { stage: StageId }>,
): { leadsById: Record<string, PipelineLead>; columns: ColumnsMap } {
  const leadsById: Record<string, PipelineLead> = {};
  const columns = emptyColumns();
  for (const item of items) {
    const { stage, ...lead } = item;
    leadsById[lead.id] = lead;
    columns[stage].push(lead.id);
  }
  return { leadsById, columns };
}

export function formatCurrencyAnnual(value: number): string {
  const safe = Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
  return `$${safe.toLocaleString("en-US")} / yr`;
}

export function formatCurrencyCompact(value: number): string {
  const safe = Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
  return `$${safe.toLocaleString("en-US")}`;
}

export function parseLeadValueNumber(raw: string | number | undefined): number {
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : 0;
  if (!raw) return 0;
  const digits = raw.replace(/[^\d]/g, "");
  return digits ? Number.parseInt(digits, 10) : 0;
}

export function mapApiStageToStageId(stage?: string | null): StageId {
  const norm = (stage ?? "").trim().toLowerCase();
  if (norm === "contacted") return "contacted";
  if (norm === "qualified") return "qualified";
  if (norm === "proposal sent" || norm === "proposal_sent")
    return "proposal_sent";
  if (norm === "negotiation") return "negotiation";
  if (norm === "won") return "won";
  return "new";
}

export function mapCrmLeadToPipelineLead(
  lead: CrmLead,
): PipelineLead & { stage: StageId } {
  const rawPrio = String(lead.priority ?? "").toLowerCase();
  const prio: LeadPriority =
    rawPrio.includes("high")
      ? "High"
      : rawPrio === "medium"
        ? "Medium"
        : "Normal";
  return {
    id: lead.id,
    title: lead.title,
    company: lead.company,
    value: parseLeadValueNumber(lead.value),
    priority: prio,
    tag: lead.tag || "WhatsApp",
    owner: lead.owner || "MBM Afrij",
    stage: mapApiStageToStageId(lead.stage),
  };
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "AG";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
}

export function findLeadStage(
  columns: ColumnsMap,
  leadId: string,
): StageId | null {
  for (const stage of STAGES) {
    if (columns[stage.id].includes(leadId)) {
      return stage.id;
    }
  }
  return null;
}

export function getNextStage(stageId: StageId): PipelineStage | null {
  const idx = STAGES.findIndex((s) => s.id === stageId);
  if (idx === -1 || idx >= STAGES.length - 1) return null;
  return STAGES[idx + 1] ?? null;
}
