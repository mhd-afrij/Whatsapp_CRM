"use client";

import { useEffect, useState } from "react";
import type { CustomFieldType } from "@whatsapp-crm/shared";
import {
  ArrowLeft,
  ArrowRight,
  Merge,
  MoreVertical,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import {
  ConfirmationModal,
  DataTable,
  EmptyState,
  FormDrawer,
  PageHeader,
  SearchInput,
  StatusBadge,
} from "@/components/shared/CrmPrimitives";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  settingsApi,
  type CustomFieldItem,
  type PipelineItem,
  type PipelineStage,
  type SegmentItem,
  type TagItem,
} from "@/lib/settings-api";
import {
  dangerBtnCls,
  inputCls,
  primaryBtnCls,
  secondaryBtnCls,
  SectionErrorBanner,
  SectionSkeleton,
  ToggleSwitch,
} from "./SettingsShared";

export function PipelinesSection() {
  const [pipelines, setPipelines] = useState<PipelineItem[]>([]);
  const [selectedPipelineId, setSelectedPipelineId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionErr, setActionErr] = useState<string | null>(null);

  const [newPipelineOpen, setNewPipelineOpen] = useState(false);
  const [newPipelineName, setNewPipelineName] = useState("");
  const [newStageOpen, setNewStageOpen] = useState(false);
  const [newStageName, setNewStageName] = useState("");
  const [newStageProb, setNewStageProb] = useState(50);
  const [newStageColor, setNewStageColor] = useState("#00D6A0");
  const [editStage, setEditStage] = useState<PipelineStage | null>(null);
  const [editStageName, setEditStageName] = useState("");
  const [editStageProb, setEditStageProb] = useState(50);
  const [editStageColor, setEditStageColor] = useState("#00D6A0");

  const [deleteTarget, setDeleteTarget] = useState<{
    pipeline: PipelineItem;
    stage: PipelineStage;
  } | null>(null);
  const [moveToId, setMoveToId] = useState("");

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await settingsApi.listPipelines();
      setPipelines(list);
      if (list.length > 0) {
        setSelectedPipelineId((prev) => prev || list[0]!.id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load pipelines");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    settingsApi
      .listPipelines()
      .then((res) => {
        if (!active) return;
        setPipelines(res);
        if (res.length > 0) {
          setSelectedPipelineId((prev) => prev || res[0]!.id);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load pipelines");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) return <SectionSkeleton />;
  if (error) return <SectionErrorBanner message={error} onRetry={load} />;

  const activePipeline =
    pipelines.find((p) => p.id === selectedPipelineId) ?? pipelines[0] ?? null;

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumb={["Settings", "Pipelines & Stages"]}
        title="Pipelines & Stages"
        description="Manage your sales pipelines and stage probabilities synced with Leads & Pipeline."
        actions={
          <button
            type="button"
            onClick={() => setNewPipelineOpen(true)}
            className={primaryBtnCls}
          >
            <Plus className="h-4 w-4" />
            New Pipeline
          </button>
        }
      />

      {actionErr ? <SectionErrorBanner message={actionErr} /> : null}

      {activePipeline ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-xl border border-white/[0.08] bg-[#0E151F] p-4">
              <p className="text-xs text-[#8996A8]">Pipeline Stages</p>
              <p className="text-2xl font-semibold text-[#F1F5F9] tabular-nums mt-1">
                {activePipeline.stages.length}
              </p>
            </div>
            <div className="rounded-xl border border-white/[0.08] bg-[#0E151F] p-4">
              <p className="text-xs text-[#8996A8]">Total Leads</p>
              <p className="text-2xl font-semibold text-[#00D6A0] tabular-nums mt-1">
                {activePipeline.stages.reduce((sum, s) => sum + (s.leadCount ?? 0), 0)}
              </p>
            </div>
            <div className="rounded-xl border border-white/[0.08] bg-[#0E151F] p-4">
              <p className="text-xs text-[#8996A8]">Closed / Terminal Stages</p>
              <p className="text-2xl font-semibold text-[#F1F5F9] tabular-nums mt-1">
                {activePipeline.stages.filter((s) => s.isTerminal).length}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <select
              aria-label="Select pipeline"
              value={activePipeline.id}
              onChange={(e) => setSelectedPipelineId(e.target.value)}
              className="rounded-lg border border-[#263545] bg-[#0B111A] px-3 py-2 text-sm font-medium text-[#F1F5F9]"
            >
              {pipelines.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setNewStageOpen(true)}
              className={secondaryBtnCls}
            >
              <Plus className="h-4 w-4" />
              Add Stage
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {activePipeline.stages.map((stage, idx) => (
              <div
                key={stage.id}
                className="rounded-xl border border-white/[0.08] bg-[#0E151F] overflow-hidden flex flex-col"
              >
                <div
                  className="px-4 py-2.5 flex items-center justify-between text-white font-semibold text-sm"
                  style={{ backgroundColor: stage.color }}
                >
                  <span>
                    {stage.name} ({stage.leadCount ?? 0})
                  </span>
                  <span className="text-xs opacity-90 tabular-nums">
                    {stage.probability}%
                  </span>
                </div>
                <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
                  <p className="text-xs text-[#8996A8]">
                    {stage.leadCount ?? 0} active lead(s) in this stage
                  </p>
                  <div className="flex items-center justify-between pt-2 border-t border-white/[0.06]">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        aria-label={`Move ${stage.name} left`}
                        onClick={async () => {
                          const ids = activePipeline.stages.map((s) => s.id);
                          [ids[idx - 1], ids[idx]] = [ids[idx]!, ids[idx - 1]!];
                          await settingsApi.reorderStages(activePipeline.id, ids);
                          await load();
                        }}
                        className="p-1.5 rounded text-[#8996A8] hover:text-[#F1F5F9] disabled:opacity-30"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === activePipeline.stages.length - 1}
                        aria-label={`Move ${stage.name} right`}
                        onClick={async () => {
                          const ids = activePipeline.stages.map((s) => s.id);
                          [ids[idx], ids[idx + 1]] = [ids[idx + 1]!, ids[idx]!];
                          await settingsApi.reorderStages(activePipeline.id, ids);
                          await load();
                        }}
                        className="p-1.5 rounded text-[#8996A8] hover:text-[#F1F5F9] disabled:opacity-30"
                      >
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                      <button
                        type="button"
                        aria-label={`Edit ${stage.name}`}
                        onClick={() => {
                          setEditStage(stage);
                          setEditStageName(stage.name);
                          setEditStageProb(stage.probability);
                          setEditStageColor(stage.color);
                        }}
                        className="p-1.5 rounded text-[#8996A8] hover:text-[#F1F5F9]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${stage.name}`}
                      onClick={async () => {
                        setActionErr(null);
                        if ((stage.leadCount ?? 0) > 0) {
                          const fallback = activePipeline.stages.find((s) => s.id !== stage.id);
                          setMoveToId(fallback?.id ?? "");
                          setDeleteTarget({ pipeline: activePipeline, stage });
                          return;
                        }
                        try {
                          await settingsApi.deleteStage(activePipeline.id, stage.id);
                          await load();
                        } catch (err) {
                          setActionErr(err instanceof Error ? err.message : "Failed to delete stage");
                        }
                      }}
                      className="p-1.5 rounded text-red-400 hover:bg-red-500/15"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <FormDrawer open={newPipelineOpen} onOpenChange={setNewPipelineOpen} title="New Pipeline">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!newPipelineName.trim()) return;
            const created = await settingsApi.createPipeline(newPipelineName.trim());
            setNewPipelineName("");
            setNewPipelineOpen(false);
            setSelectedPipelineId(created.id);
            await load();
          }}
          className="space-y-4"
        >
          <div>
            <label htmlFor="pl-name" className="block text-xs font-medium text-[#8996A8] mb-1.5">
              Pipeline Name
            </label>
            <input
              id="pl-name"
              required
              placeholder="e.g. Enterprise Onboarding"
              value={newPipelineName}
              onChange={(e) => setNewPipelineName(e.target.value)}
              className={inputCls}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setNewPipelineOpen(false)} className={secondaryBtnCls}>
              Cancel
            </button>
            <button type="submit" className={primaryBtnCls}>Create Pipeline</button>
          </div>
        </form>
      </FormDrawer>

      <FormDrawer open={newStageOpen} onOpenChange={setNewStageOpen} title="Add Pipeline Stage">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!activePipeline || !newStageName.trim()) return;
            await settingsApi.createStage(activePipeline.id, {
              name: newStageName.trim(),
              probability: newStageProb,
              color: newStageColor,
            });
            setNewStageName("");
            setNewStageOpen(false);
            await load();
          }}
          className="space-y-4"
        >
          <div>
            <label htmlFor="st-name" className="block text-xs font-medium text-[#8996A8] mb-1.5">
              Stage Name
            </label>
            <input
              id="st-name"
              required
              value={newStageName}
              onChange={(e) => setNewStageName(e.target.value)}
              className={inputCls}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="st-prob" className="block text-xs font-medium text-[#8996A8] mb-1.5">
                Probability (%)
              </label>
              <input
                id="st-prob"
                type="number"
                min={0}
                max={100}
                value={newStageProb}
                onChange={(e) => setNewStageProb(Number(e.target.value))}
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="st-color" className="block text-xs font-medium text-[#8996A8] mb-1.5">
                Header Color
              </label>
              <input
                id="st-color"
                type="color"
                value={newStageColor}
                onChange={(e) => setNewStageColor(e.target.value)}
                className="h-10 w-full rounded-lg border border-[#263545] bg-[#0B111A] p-1"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setNewStageOpen(false)} className={secondaryBtnCls}>
              Cancel
            </button>
            <button type="submit" className={primaryBtnCls}>Add Stage</button>
          </div>
        </form>
      </FormDrawer>

      <FormDrawer
        open={Boolean(editStage)}
        onOpenChange={(open) => {
          if (!open) setEditStage(null);
        }}
        title={editStage ? `Edit ${editStage.name}` : "Edit Stage"}
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!activePipeline || !editStage || !editStageName.trim()) return;
            await settingsApi.updateStage(activePipeline.id, editStage.id, {
              name: editStageName.trim(),
              probability: editStageProb,
              color: editStageColor,
            });
            setEditStage(null);
            await load();
          }}
          className="space-y-4"
        >
          <div>
            <label htmlFor="edit-st-name" className="block text-xs font-medium text-[#8996A8] mb-1.5">
              Stage Name
            </label>
            <input
              id="edit-st-name"
              required
              value={editStageName}
              onChange={(e) => setEditStageName(e.target.value)}
              className={inputCls}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="edit-st-prob" className="block text-xs font-medium text-[#8996A8] mb-1.5">
                Probability (%)
              </label>
              <input
                id="edit-st-prob"
                type="number"
                min={0}
                max={100}
                value={editStageProb}
                onChange={(e) => setEditStageProb(Number(e.target.value))}
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="edit-st-color" className="block text-xs font-medium text-[#8996A8] mb-1.5">
                Header Color
              </label>
              <input
                id="edit-st-color"
                type="color"
                value={editStageColor}
                onChange={(e) => setEditStageColor(e.target.value)}
                className="h-10 w-full rounded-lg border border-[#263545] bg-[#0B111A] p-1"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditStage(null)} className={secondaryBtnCls}>
              Cancel
            </button>
            <button type="submit" className={primaryBtnCls}>Save Stage</button>
          </div>
        </form>
      </FormDrawer>

      {deleteTarget ? (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-xl border border-[#263545] bg-[#111923] p-5 space-y-4">
            <h3 className="text-base font-semibold text-[#F1F5F9]">
              Move leads before deleting &ldquo;{deleteTarget.stage.name}&rdquo;
            </h3>
            <p className="text-xs text-[#8996A8]">
              This stage holds {deleteTarget.stage.leadCount} lead(s). Choose a destination stage:
            </p>
            <select
              value={moveToId}
              onChange={(e) => setMoveToId(e.target.value)}
              className={inputCls}
            >
              {deleteTarget.pipeline.stages
                .filter((s) => s.id !== deleteTarget.stage.id)
                .map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
            </select>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDeleteTarget(null)} className={secondaryBtnCls}>
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await settingsApi.deleteStage(
                    deleteTarget.pipeline.id,
                    deleteTarget.stage.id,
                    moveToId,
                  );
                  setDeleteTarget(null);
                  await load();
                }}
                className={dangerBtnCls}
              >
                Move Leads &amp; Delete
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

const FIELD_TYPES: { value: CustomFieldType; label: string }[] = [
  { value: "text", label: "Text" },
  { value: "number", label: "Number" },
  { value: "date", label: "Date" },
  { value: "single_select", label: "Dropdown" },
  { value: "multi_select", label: "Multi Select" },
  { value: "boolean", label: "Yes / No" },
];

export function CustomFieldsSection() {
  const [fields, setFields] = useState<CustomFieldItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [name, setName] = useState("");
  const [type, setType] = useState<CustomFieldType>("text");
  const [optionsText, setOptionsText] = useState("");
  const [required, setRequired] = useState(false);
  const [showOnContact, setShowOnContact] = useState(true);
  const [showOnLead, setShowOnLead] = useState(false);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      setFields(await settingsApi.listCustomFields());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load custom fields");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    settingsApi
      .listCustomFields()
      .then((res) => {
        if (active) setFields(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load custom fields");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) return <SectionSkeleton />;
  if (error) return <SectionErrorBanner message={error} onRetry={load} />;

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumb={["Settings", "Custom Fields"]}
        title="Custom Fields"
        description="Add custom fields to capture structured contact and lead data. Deleting archives a field while preserving values."
        actions={
          <button type="button" onClick={() => setAddOpen(true)} className={primaryBtnCls}>
            <Plus className="h-4 w-4" />
            Add Field
          </button>
        }
      />

      <DataTable
        rowKey={(f) => f.id}
        rows={fields}
        empty={
          <EmptyState
            title="No custom fields"
            description="Add a custom field to capture extra contact or lead attributes."
          />
        }
        columns={[
          {
            key: "name",
            header: "Field Name",
            render: (f) => <span className="font-medium text-[#F1F5F9]">{f.name}</span>,
          },
          {
            key: "type",
            header: "Type",
            render: (f) => (
              <span className="text-[#94A3B8]">
                {FIELD_TYPES.find((t) => t.value === f.type)?.label ?? f.type}
              </span>
            ),
          },
          {
            key: "required",
            header: "Required",
            render: (f) => (
              <ToggleSwitch
                label={`${f.name} required`}
                checked={f.required}
                onChange={async (next) => {
                  await settingsApi.updateCustomField(f.id, { required: next });
                  await load();
                }}
              />
            ),
          },
          {
            key: "visibility",
            header: "Placement",
            render: (f) => (
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={async () => {
                    await settingsApi.updateCustomField(f.id, {
                      showOnContact: !f.showOnContact,
                    });
                    await load();
                  }}
                  className={
                    f.showOnContact
                      ? "rounded-full bg-[#00D6A0]/15 border border-[#00D6A0]/30 px-2 py-0.5 text-[11px] text-[#00D6A0]"
                      : "rounded-full bg-[#182330] border border-white/[0.08] px-2 py-0.5 text-[11px] text-[#64748B]"
                  }
                >
                  Contact
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await settingsApi.updateCustomField(f.id, {
                      showOnLead: !f.showOnLead,
                    });
                    await load();
                  }}
                  className={
                    f.showOnLead
                      ? "rounded-full bg-[#00D6A0]/15 border border-[#00D6A0]/30 px-2 py-0.5 text-[11px] text-[#00D6A0]"
                      : "rounded-full bg-[#182330] border border-white/[0.08] px-2 py-0.5 text-[11px] text-[#64748B]"
                  }
                >
                  Lead
                </button>
              </div>
            ),
          },
          {
            key: "actions",
            header: "Actions",
            className: "text-right",
            render: (f) => (
              <DropdownMenu>
                <DropdownMenuTrigger className="p-1.5 rounded-md text-[#8996A8] hover:text-[#F1F5F9]">
                  <MoreVertical className="h-4 w-4" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="bg-[#111923] border-[#263545] text-[#F1F5F9]">
                  <DropdownMenuItem
                    className="text-red-300"
                    onClick={async () => {
                      await settingsApi.archiveCustomField(f.id);
                      await load();
                    }}
                  >
                    Archive Field
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ),
          },
        ]}
      />

      <FormDrawer open={addOpen} onOpenChange={setAddOpen} title="Add Custom Field">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!name.trim()) return;
            await settingsApi.createCustomField({
              name: name.trim(),
              type,
              options: optionsText
                .split(",")
                .map((s) => s.trim())
                .filter(Boolean),
              required,
              showOnContact,
              showOnLead,
            });
            setName("");
            setOptionsText("");
            setAddOpen(false);
            await load();
          }}
          className="space-y-4"
        >
          <div>
            <label htmlFor="cf-name" className="block text-xs font-medium text-[#8996A8] mb-1.5">
              Field Name
            </label>
            <input
              id="cf-name"
              required
              placeholder="e.g. Budget Range"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="cf-type" className="block text-xs font-medium text-[#8996A8] mb-1.5">
              Field Type
            </label>
            <select
              id="cf-type"
              value={type}
              onChange={(e) => setType(e.target.value as CustomFieldType)}
              className={inputCls}
            >
              {FIELD_TYPES.map((t) => (
                <option key={t.value} value={t.value}>{t.label}</option>
              ))}
            </select>
          </div>
          {type === "single_select" || type === "multi_select" ? (
            <div>
              <label htmlFor="cf-opts" className="block text-xs font-medium text-[#8996A8] mb-1.5">
                Options (comma-separated)
              </label>
              <input
                id="cf-opts"
                placeholder="Small, Medium, Enterprise"
                value={optionsText}
                onChange={(e) => setOptionsText(e.target.value)}
                className={inputCls}
              />
            </div>
          ) : null}
          <div className="space-y-2 text-xs text-[#CBD5E1]">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={required} onChange={(e) => setRequired(e.target.checked)} className="accent-[#00D6A0]" />
              Required field
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={showOnContact} onChange={(e) => setShowOnContact(e.target.checked)} className="accent-[#00D6A0]" />
              Show on Contact panel
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={showOnLead} onChange={(e) => setShowOnLead(e.target.checked)} className="accent-[#00D6A0]" />
              Show on Lead card
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setAddOpen(false)} className={secondaryBtnCls}>
              Cancel
            </button>
            <button type="submit" className={primaryBtnCls}>Add Field</button>
          </div>
        </form>
      </FormDrawer>
    </div>
  );
}

export function TagsAndSegmentsSection() {
  const [tab, setTab] = useState<"tags" | "segments">("tags");
  const [tags, setTags] = useState<TagItem[]>([]);
  const [segments, setSegments] = useState<SegmentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [createTagOpen, setCreateTagOpen] = useState(false);
  const [tagName, setTagName] = useState("");
  const [tagColor, setTagColor] = useState("#00D6A0");
  const [renameTarget, setRenameTarget] = useState<TagItem | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [deleteTagTarget, setDeleteTagTarget] = useState<TagItem | null>(null);

  const [segName, setSegName] = useState("");
  const [segRule, setSegRule] = useState("");
  const [mergeSource, setMergeSource] = useState("");
  const [mergeTarget, setMergeTarget] = useState("");
  const [tagSearch, setTagSearch] = useState("");

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [t, s] = await Promise.all([
        settingsApi.listTags(),
        settingsApi.listSegments(),
      ]);
      setTags(t);
      setSegments(s);
      if (t.length >= 2) {
        setMergeSource((prev) => prev || t[0]!.id);
        setMergeTarget((prev) => prev || t[1]!.id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load tags & segments");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    Promise.all([settingsApi.listTags(), settingsApi.listSegments()])
      .then(([t, s]) => {
        if (!active) return;
        setTags(t);
        setSegments(s);
        if (t.length >= 2) {
          setMergeSource((prev) => prev || t[0]!.id);
          setMergeTarget((prev) => prev || t[1]!.id);
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load tags & segments");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) return <SectionSkeleton />;
  if (error) return <SectionErrorBanner message={error} onRetry={load} />;

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumb={["Settings", "Tags & Segments"]}
        title="Tags & Segments"
        description="Organize contacts with color-coded tags and server-saved audience segments."
        actions={
          <button type="button" onClick={() => setCreateTagOpen(true)} className={primaryBtnCls}>
            <Plus className="h-4 w-4" />
            New Tag
          </button>
        }
      />

      <div className="flex items-center gap-6 border-b border-white/[0.07]">
        {[
          { id: "tags" as const, label: `Tags (${tags.length})` },
          { id: "segments" as const, label: `Segments (${segments.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={
              tab === t.id
                ? "pb-2.5 text-sm font-medium text-[#00D6A0] border-b-2 border-[#00D6A0]"
                : "pb-2.5 text-sm font-medium text-[#8996A8] hover:text-[#F1F5F9]"
            }
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "tags" ? (
        <div className="space-y-4">
          <SearchInput
            value={tagSearch}
            onChange={setTagSearch}
            placeholder="Search tags..."
            className="max-w-xs"
          />
          <DataTable
            rowKey={(t) => t.id}
            rows={tags.filter((t) =>
              !tagSearch.trim()
                ? true
                : t.name.toLowerCase().includes(tagSearch.trim().toLowerCase()),
            )}
            columns={[
              {
                key: "name",
                header: "Tags",
                render: (t) => (
                  <div className="flex items-center gap-2.5">
                    <span className="h-3 w-3 rounded-full" style={{ backgroundColor: t.color || "#00D6A0" }} />
                    <span className="font-medium text-[#F1F5F9]">{t.name}</span>
                  </div>
                ),
              },
              {
                key: "contacts",
                header: "Contacts",
                render: (t) => (
                  <span className="text-[#94A3B8] tabular-nums">
                    {t.contacts.toLocaleString()} contacts
                  </span>
                ),
              },
              {
                key: "actions",
                header: "Actions",
                className: "text-right",
                render: (t) => (
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      aria-label={`Edit ${t.name}`}
                      onClick={() => {
                        setRenameTarget(t);
                        setRenameValue(t.name);
                      }}
                      className="p-1.5 rounded text-[#8996A8] hover:text-[#F1F5F9]"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${t.name}`}
                      onClick={() => setDeleteTagTarget(t)}
                      className="p-1.5 rounded text-red-400 hover:bg-red-500/15"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ),
              },
            ]}
          />

          {tags.length >= 2 ? (
            <div className="rounded-xl border border-white/[0.08] bg-[#0E151F] p-4 flex flex-wrap items-center gap-2">
              <span className="text-xs text-[#8996A8]">Merge</span>
              <select value={mergeSource} onChange={(e) => setMergeSource(e.target.value)} className="rounded-lg border border-[#263545] bg-[#0B111A] px-2.5 py-1.5 text-xs text-[#F1F5F9]">
                {tags.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
              <span className="text-xs text-[#8996A8]">into</span>
              <select value={mergeTarget} onChange={(e) => setMergeTarget(e.target.value)} className="rounded-lg border border-[#263545] bg-[#0B111A] px-2.5 py-1.5 text-xs text-[#F1F5F9]">
                {tags.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
              <button
                type="button"
                onClick={async () => {
                  if (!mergeSource || !mergeTarget || mergeSource === mergeTarget) return;
                  await settingsApi.mergeTags(mergeSource, mergeTarget);
                  await load();
                }}
                className={secondaryBtnCls}
              >
                <Merge className="h-3.5 w-3.5" />
                Merge Tags
              </button>
            </div>
          ) : null}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="rounded-xl border border-white/[0.08] bg-[#0E151F] p-4 grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input placeholder="Segment name" value={segName} onChange={(e) => setSegName(e.target.value)} className={inputCls} />
            <input placeholder="Filter rule (e.g. stage=Qualified)" value={segRule} onChange={(e) => setSegRule(e.target.value)} className={inputCls} />
            <button
              type="button"
              onClick={async () => {
                if (!segName.trim() || !segRule.trim()) return;
                await settingsApi.createSegment({ name: segName.trim(), rule: segRule.trim() });
                setSegName("");
                setSegRule("");
                await load();
              }}
              className={primaryBtnCls}
            >
              Save Segment
            </button>
          </div>
          <DataTable
            rowKey={(s) => s.id}
            rows={segments}
            columns={[
              { key: "name", header: "Segment", render: (s) => <span className="font-medium text-[#F1F5F9]">{s.name}</span> },
              { key: "rule", header: "Filter Rule", render: (s) => <span className="text-[#94A3B8]">{s.rule}</span> },
              { key: "matches", header: "Matches", render: (s) => <StatusBadge label={s.matches} tone="info" /> },
              {
                key: "actions",
                header: "Actions",
                className: "text-right",
                render: (s) => (
                  <button
                    type="button"
                    onClick={async () => {
                      await settingsApi.deleteSegment(s.id);
                      await load();
                    }}
                    className="p-1.5 rounded text-red-400 hover:bg-red-500/15"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                ),
              },
            ]}
          />
        </div>
      )}

      <FormDrawer open={createTagOpen} onOpenChange={setCreateTagOpen} title="New Tag">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!tagName.trim()) return;
            await settingsApi.createTag({ name: tagName.trim(), color: tagColor });
            setTagName("");
            setCreateTagOpen(false);
            await load();
          }}
          className="space-y-4"
        >
          <div>
            <label htmlFor="tag-name" className="block text-xs font-medium text-[#8996A8] mb-1.5">Tag Name</label>
            <input id="tag-name" required value={tagName} onChange={(e) => setTagName(e.target.value)} className={inputCls} />
          </div>
          <div>
            <label htmlFor="tag-color" className="block text-xs font-medium text-[#8996A8] mb-1.5">Color</label>
            <input id="tag-color" type="color" value={tagColor} onChange={(e) => setTagColor(e.target.value)} className="h-10 w-full rounded-lg border border-[#263545] bg-[#0B111A] p-1" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCreateTagOpen(false)} className={secondaryBtnCls}>Cancel</button>
            <button type="submit" className={primaryBtnCls}>Create Tag</button>
          </div>
        </form>
      </FormDrawer>

      <FormDrawer
        open={Boolean(renameTarget)}
        onOpenChange={(open) => {
          if (!open) setRenameTarget(null);
        }}
        title="Rename Tag"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!renameTarget || !renameValue.trim()) return;
            await settingsApi.renameTag(renameTarget.id, renameValue.trim());
            setRenameTarget(null);
            await load();
          }}
          className="space-y-4"
        >
          <input value={renameValue} onChange={(e) => setRenameValue(e.target.value)} className={inputCls} />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setRenameTarget(null)} className={secondaryBtnCls}>Cancel</button>
            <button type="submit" className={primaryBtnCls}>Save Name</button>
          </div>
        </form>
      </FormDrawer>

      <ConfirmationModal
        open={Boolean(deleteTagTarget)}
        destructive
        title="Delete tag"
        description={deleteTagTarget ? `Delete tag "${deleteTagTarget.name}"?` : ""}
        confirmLabel="Delete Tag"
        onCancel={() => setDeleteTagTarget(null)}
        onConfirm={async () => {
          if (!deleteTagTarget) return;
          await settingsApi.deleteTag(deleteTagTarget.id);
          setDeleteTagTarget(null);
          await load();
        }}
      />
    </div>
  );
}
