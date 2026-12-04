"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { CrmLead, LeadStage } from "@whatsapp-crm/shared";
import {
  ArrowRight,
  Calendar,
  Kanban,
  MoreVertical,
  Rows3,
  UserPlus,
  X,
} from "lucide-react";
import { AppShell } from "@/components/crm/AppShell";
import { apiRequest } from "@/lib/api";
import { cn } from "@/lib/utils";

const STAGES: { name: LeadStage; dotColor: string }[] = [
  { name: "New", dotColor: "bg-info" },
  { name: "Contacted", dotColor: "bg-warning" },
  { name: "Qualified", dotColor: "bg-success" },
  { name: "Proposal Sent", dotColor: "bg-info" },
  { name: "Negotiation", dotColor: "bg-warning" },
  { name: "Won", dotColor: "bg-success" },
  { name: "Lost", dotColor: "bg-danger" },
];

export default function PipelinePage() {
  const [leads, setLeads] = useState<CrmLead[]>([]);
  const [viewMode, setViewMode] = useState<"kanban" | "list">("kanban");
  const [agentFilter, setAgentFilter] = useState("All Agents");
  const [searchQuery, setSearchQuery] = useState("");
  const [modalOpen, setModalOpen] = useState(false);

  const [newTitle, setNewTitle] = useState("");
  const [newCompany, setNewCompany] = useState("");
  const [newValue, setNewValue] = useState("$25,000 / yr");
  const [newStage, setNewStage] = useState<LeadStage>("New");

  useEffect(() => {
    let active = true;
    apiRequest<{ items: CrmLead[] }>("/api/v1/leads")
      .then((res) => {
        if (active) setLeads(res.items);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const filterCard = (card: CrmLead) => {
    const matchesAgent =
      agentFilter === "All Agents" ||
      card.owner.startsWith(agentFilter.split(" ")[0]);
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      card.title.toLowerCase().includes(q) ||
      card.company.toLowerCase().includes(q);
    return matchesAgent && matchesSearch;
  };

  async function handleCreateLead(e: FormEvent) {
    e.preventDefault();
    if (!newTitle.trim() || !newCompany.trim()) return;
    const res = await apiRequest<{ item: CrmLead }>("/api/v1/leads", {
      method: "POST",
      body: JSON.stringify({
        title: newTitle,
        company: newCompany,
        value: newValue,
        stage: newStage,
      }),
    });
    setLeads((prev) => [res.item, ...prev]);
    setNewTitle("");
    setNewCompany("");
    setModalOpen(false);
  }

  async function handleAdvanceStage(lead: CrmLead) {
    const idx = STAGES.findIndex((s) => s.name === lead.stage);
    const nextStage = STAGES[(idx + 1) % STAGES.length].name;
    const res = await apiRequest<{ item: CrmLead }>(`/api/v1/leads/${lead.id}`, {
      method: "PATCH",
      body: JSON.stringify({ stage: nextStage }),
    });
    setLeads((prev) => prev.map((l) => (l.id === lead.id ? res.item : l)));
  }

  return (
    <AppShell
      searchPlaceholder="Search leads, companies, or phone numbers..."
      searchValue={searchQuery}
      onSearchChange={setSearchQuery}
    >
      <div className="flex flex-col h-full">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
          <div>
            <h2 className="text-[28px] leading-9 text-on-surface font-bold">
              Sales Pipeline
            </h2>
            <p className="text-[14px] leading-5 text-on-surface-variant">
              Manage deals, track stage velocity, and coordinate WhatsApp
              conversations.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <select className="bg-surface border border-border rounded-lg py-2 ps-3 pe-8 text-[14px] text-on-surface focus:outline-none focus:ring-2 focus:ring-primary">
              <option>Enterprise WhatsApp Pipeline (Default)</option>
              <option>SMB Direct Sales</option>
              <option>Partner Channel Q3</option>
            </select>

            <select
              value={agentFilter}
              onChange={(e) => setAgentFilter(e.target.value)}
              className="bg-surface border border-border rounded-lg py-2 ps-3 pe-8 text-[14px] text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
            >
              <option>All Agents</option>
              <option>Sarah J.</option>
              <option>Marcus V.</option>
              <option>Elena R.</option>
            </select>

            <button
              type="button"
              className="bg-surface border border-border px-3 py-2 rounded-lg text-[14px] text-on-surface hover:bg-surface-container flex items-center gap-2"
            >
              <Calendar className="w-4 h-4" />
              <span>This Quarter</span>
            </button>

            <div className="flex items-center bg-surface-container p-1 rounded-lg border border-border">
              <button
                type="button"
                onClick={() => setViewMode("kanban")}
                className={cn(
                  "px-3 py-1.5 rounded-md text-[12px] font-medium flex items-center gap-1.5 transition-colors",
                  viewMode === "kanban"
                    ? "bg-surface text-primary shadow-sm"
                    : "text-on-surface-variant hover:text-on-surface",
                )}
              >
                <Kanban className="w-4 h-4" />
                <span>Kanban</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode("list")}
                className={cn(
                  "px-3 py-1.5 rounded-md text-[12px] font-medium flex items-center gap-1.5 transition-colors",
                  viewMode === "list"
                    ? "bg-surface text-primary shadow-sm"
                    : "text-on-surface-variant hover:text-on-surface",
                )}
              >
                <Rows3 className="w-4 h-4" />
                <span>List</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setNewStage("New");
                setModalOpen(true);
              }}
              className="bg-primary hover:bg-primary-hover text-on-primary px-4 py-2 rounded-lg text-[14px] font-medium flex items-center gap-2 shadow-sm transition-all"
            >
              <UserPlus className="w-4 h-4" />
              <span>Add Lead</span>
            </button>
          </div>
        </div>

        {viewMode === "kanban" ? (
          <div className="flex-1 overflow-x-auto pb-4">
            <div className="inline-flex gap-4 min-w-full items-start">
              {STAGES.map((stage) => {
                const cards = leads
                  .filter((l) => l.stage === stage.name)
                  .filter(filterCard);
                return (
                  <div
                    key={stage.name}
                    className="w-80 flex-shrink-0 bg-surface-container-low rounded-xl border border-border flex flex-col max-h-[calc(100dvh-14rem)]"
                  >
                    <div className="p-3 border-b border-border flex items-center justify-between bg-surface rounded-t-xl">
                      <div className="flex items-center gap-2">
                        <span
                          className={cn(
                            "w-2.5 h-2.5 rounded-full",
                            stage.dotColor,
                          )}
                        />
                        <h3 className="text-[16px] leading-6 font-semibold text-on-surface">
                          {stage.name}
                        </h3>
                        <span className="bg-surface-container text-on-surface-variant px-2 py-0.5 rounded-full text-[12px] font-medium">
                          {cards.length}
                        </span>
                      </div>
                      <button
                        type="button"
                        aria-label={`${stage.name} options`}
                        className="text-on-surface-variant hover:text-on-surface p-1 rounded"
                      >
                        <MoreVertical className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="p-3 space-y-3 overflow-y-auto flex-1">
                      {cards.map((card) => (
                        <div
                          key={card.id}
                          className={cn(
                            "bg-surface p-4 rounded-xl border border-border shadow-sm hover:border-primary transition-all group",
                            stage.name === "Lost" && "opacity-80",
                          )}
                        >
                          <div className="flex items-start justify-between mb-2">
                            <span
                              className={cn(
                                "text-[12px] px-2 py-0.5 rounded font-semibold",
                                (card.priority === "High Priority" ||
                                  card.priority === "Closed Lost") &&
                                  "bg-danger/10 text-danger",
                                card.priority === "Medium" &&
                                  "bg-warning/10 text-warning",
                                card.priority === "Normal" &&
                                  "bg-surface-container text-on-surface-variant",
                                card.priority === "Closed Won" &&
                                  "bg-success/10 text-success",
                              )}
                            >
                              {card.priority}
                            </span>
                            <span className="text-xs text-on-surface-variant">
                              {card.age}
                            </span>
                          </div>
                          <h4 className="text-[14px] leading-5 font-semibold text-on-surface group-hover:text-primary">
                            {card.title}
                          </h4>
                          <p className="text-[12px] leading-4 text-on-surface-variant mb-3">
                            {card.company}
                          </p>
                          <div className="flex items-center justify-between mb-3">
                            <span
                              className={cn(
                                "text-[16px] leading-6 font-bold",
                                stage.name === "Lost"
                                  ? "text-on-surface-variant"
                                  : "text-success",
                              )}
                            >
                              {card.value}
                            </span>
                            <span className="bg-surface-container text-on-surface px-2 py-0.5 rounded text-[12px]">
                              {card.tag}
                            </span>
                          </div>
                          <div className="flex items-center justify-between pt-3 border-t border-border">
                            <div className="flex items-center gap-2">
                              <div className="w-6 h-6 rounded-full bg-secondary-container text-on-secondary-container text-[10px] font-bold flex items-center justify-center">
                                {card.ownerInitials}
                              </div>
                              <span className="text-[12px] text-on-surface-variant">
                                {card.owner}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => void handleAdvanceStage(card)}
                              className="text-[11px] font-medium text-primary hover:underline flex items-center gap-1"
                              title="Move to next stage"
                            >
                              <span>Next Stage</span>
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="p-3 border-t border-border bg-surface rounded-b-xl">
                      <button
                        type="button"
                        onClick={() => {
                          setNewStage(stage.name);
                          setModalOpen(true);
                        }}
                        className="w-full text-center text-primary font-medium text-[14px] py-1 hover:bg-surface-container rounded transition-all"
                      >
                        + Add Lead
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="bg-surface border border-border rounded-xl overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-start border-collapse">
                <thead>
                  <tr className="bg-surface-container-low border-b border-border text-[12px] font-medium text-on-surface-variant">
                    <th className="p-3">Deal Title</th>
                    <th className="p-3">Company</th>
                    <th className="p-3">Stage</th>
                    <th className="p-3">Value</th>
                    <th className="p-3">Priority</th>
                    <th className="p-3">Owner</th>
                    <th className="p-3">Timeline</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border text-[13px]">
                  {leads.filter(filterCard).map((card) => (
                    <tr
                      key={card.id}
                      className="hover:bg-surface-container-low transition-colors"
                    >
                      <td className="p-3 font-semibold text-on-surface">
                        {card.title}
                      </td>
                      <td className="p-3 text-on-surface-variant">
                        {card.company}
                      </td>
                      <td className="p-3">{card.stage}</td>
                      <td className="p-3 font-bold text-success">
                        {card.value}
                      </td>
                      <td className="p-3">{card.priority}</td>
                      <td className="p-3">{card.owner}</td>
                      <td className="p-3 text-secondary-text">
                        {card.expectedClose}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-surface border border-border rounded-xl max-w-md w-full p-6 space-y-4 shadow-lg">
            <div className="flex items-center justify-between">
              <h2 className="text-[18px] font-bold text-on-surface">
                Add Lead ({newStage})
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 rounded hover:bg-surface-container"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateLead} className="space-y-3">
              <input
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Deal Title"
                className="w-full px-3 py-2 border border-border rounded-lg text-[14px]"
              />
              <input
                required
                value={newCompany}
                onChange={(e) => setNewCompany(e.target.value)}
                placeholder="Company Name"
                className="w-full px-3 py-2 border border-border rounded-lg text-[14px]"
              />
              <input
                value={newValue}
                onChange={(e) => setNewValue(e.target.value)}
                placeholder="Deal Value (e.g. $45,000 / yr)"
                className="w-full px-3 py-2 border border-border rounded-lg text-[14px]"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 border border-border rounded-lg text-[13px]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-primary text-white rounded-lg text-[13px] font-medium hover:bg-primary-hover"
                >
                  Save Lead
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
