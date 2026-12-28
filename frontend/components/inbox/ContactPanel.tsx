"use client";

import * as React from "react";
import Link from "next/link";
import { Pencil, Plus, Trash2 } from "lucide-react";
import {
  formatInitials,
  TEAM_ASSIGNEES,
  TEAMS,
  type ContactProfile,
  type Conversation,
  type FollowUpDue,
} from "@/lib/inbox-data";
import { ContactEdit } from "@/components/inbox/ContactEdit";
import { FollowUps } from "@/components/inbox/FollowUps";
import { Activity } from "@/components/inbox/Activity";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export function ContactPanel({
  conversation,
  onEditContact,
  onCreateLead,
  onChangeAssignee,
  onChangeTeam,
  onAddNote,
  onUpsertCustomField,
  onRemoveCustomField,
  onAddFollowUp,
  onToggleFollowUp,
  onRemoveFollowUp,
  onAddTask,
  onToggleTask,
  onRemoveTask,
  teamAssignees,
}: {
  conversation: Conversation;
  onEditContact: (patch: Partial<ContactProfile>) => void;
  onCreateLead?: () => Promise<void>;
  onChangeAssignee: (assignee: string | null) => void;
  onChangeTeam: (team: string | null) => void;
  onAddNote: (body: string) => Promise<{ ok: boolean; error?: string }>;
  onUpsertCustomField: (key: string, value: string) => void;
  onRemoveCustomField: (key: string) => void;
  onAddFollowUp: (
    text: string,
    due: FollowUpDue,
  ) => { ok: boolean; error?: string };
  onToggleFollowUp: (id: string) => void;
  onRemoveFollowUp: (id: string) => void;
  onAddTask: (
    title: string,
    due: string,
  ) => { ok: boolean; error?: string };
  onToggleTask: (id: string) => void;
  onRemoveTask: (id: string) => void;
  teamAssignees?: string[];
}) {
  const assigneeOptions = teamAssignees && teamAssignees.length > 0 ? teamAssignees : TEAM_ASSIGNEES;
  const [editing, setEditing] = React.useState(false);
  const [cfKey, setCfKey] = React.useState("");
  const [cfValue, setCfValue] = React.useState("");
  const [noteBody, setNoteBody] = React.useState("");
  const [taskTitle, setTaskTitle] = React.useState("");

  const privateNotes = React.useMemo(
    () => conversation.messages.filter((m) => m.direction === "note"),
    [conversation.messages],
  );

  const handleAddCustomField = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cfKey.trim() || !cfValue.trim()) return;
    onUpsertCustomField(cfKey, cfValue);
    setCfKey("");
    setCfValue("");
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteBody.trim()) return;
    const res = await onAddNote(noteBody);
    if (res.ok) setNoteBody("");
  };

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    const res = onAddTask(taskTitle, "This week");
    if (res.ok) setTaskTitle("");
  };

  return (
    <aside
      aria-label="Contact details"
      className="hidden h-full w-[300px] shrink-0 flex-col overflow-y-auto border-l border-white/[0.08] bg-[#0B111A] p-4 min-[1180px]:flex"
    >
      <div className="space-y-4">
        {/* 1. Profile Header */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#182330] text-xs font-semibold text-[#34d399]">
              {formatInitials(conversation.contact.name)}
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-sm font-semibold text-[#F1F5F9]">
                {conversation.contact.name}
              </h2>
              <p className="truncate text-xs text-[#8996A8] tabular-nums">
                {conversation.contact.phone}
              </p>
            </div>
          </div>

          {!editing && (
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="inline-flex h-7 shrink-0 items-center gap-1 rounded-lg border border-white/[0.08] bg-[#111923] px-2 text-[11px] font-medium text-[#E2E8F0] hover:bg-[#182330] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34d399]"
            >
              <Pencil className="size-3" />
              Edit contact
            </button>
          )}
        </div>

        {editing ? (
          <ContactEdit
            contact={conversation.contact}
            onSave={(patch) => {
              onEditContact(patch);
              setEditing(false);
            }}
            onCancel={() => setEditing(false)}
          />
        ) : (
          <>
            {/* Profile Details */}
            <div className="space-y-1.5 border-t border-white/[0.06] pt-3 text-xs">
              <h3 className="font-semibold text-[#F1F5F9]">Profile</h3>
              <dl className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[#8996A8]">Email</dt>
                  <dd className="truncate text-[#E2E8F0]">
                    {conversation.contact.email || "Not set"}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[#8996A8]">Company</dt>
                  <dd className="truncate text-[#E2E8F0]">
                    {conversation.contact.company || "Not set"}
                  </dd>
                </div>
              </dl>
            </div>

            {/* 2. Lead */}
            <div className="space-y-1.5 border-t border-white/[0.06] pt-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-semibold text-[#F1F5F9]">Lead</h3>
                {conversation.contact.linkedLeadId ? (
                  <Link
                    href="/pipeline"
                    className="text-[11px] font-medium text-[#34d399] hover:underline"
                  >
                    View deal →
                  </Link>
                ) : (
                  onCreateLead && (
                    <button
                      type="button"
                      onClick={() => void onCreateLead()}
                      className="text-[11px] font-medium text-[#34d399] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34d399]"
                    >
                      + Create lead
                    </button>
                  )
                )}
              </div>
              <dl className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[#8996A8]">Stage</dt>
                  <dd className="font-medium text-[#34d399]">
                    {conversation.contact.stage}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[#8996A8]">Source</dt>
                  <dd className="truncate text-[#E2E8F0]">
                    {conversation.contact.leadSource || "WhatsApp"}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[#8996A8]">Value</dt>
                  <dd className="tabular-nums text-[#E2E8F0]">
                    {conversation.contact.leadValue || "Not set"}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[#8996A8]">Owner</dt>
                  <dd className="truncate text-[#E2E8F0]">
                    {conversation.contact.leadOwner || "Unassigned"}
                  </dd>
                </div>
              </dl>
            </div>

            {/* 3. Assignment */}
            <div className="space-y-2 border-t border-white/[0.06] pt-3 text-xs">
              <h3 className="font-semibold text-[#F1F5F9]">Assignment</h3>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label
                    htmlFor="panel-team-select"
                    className="mb-1 block text-[10px] text-[#8996A8]"
                  >
                    Team
                  </label>
                  <select
                    id="panel-team-select"
                    value={conversation.team ?? ""}
                    onChange={(e) => onChangeTeam(e.target.value || null)}
                    className="h-7 w-full rounded-lg border border-white/[0.08] bg-[#111923] px-2 text-xs text-[#F1F5F9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34d399]"
                  >
                    <option value="">No team</option>
                    {TEAMS.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="panel-agent-select"
                    className="mb-1 block text-[10px] text-[#8996A8]"
                  >
                    Agent
                  </label>
                  <select
                    id="panel-agent-select"
                    value={conversation.assignee ?? ""}
                    onChange={(e) => onChangeAssignee(e.target.value || null)}
                    className="h-7 w-full rounded-lg border border-white/[0.08] bg-[#111923] px-2 text-xs text-[#F1F5F9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34d399]"
                  >
                    <option value="">Unassigned</option>
                    {assigneeOptions.map((a) => (
                      <option key={a} value={a}>
                        {a}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* 4. Tags & Segments */}
            <div className="space-y-2 border-t border-white/[0.06] pt-3">
              <h3 className="text-xs font-semibold text-[#F1F5F9]">Tags</h3>
              <div className="flex flex-wrap gap-1.5">
                {conversation.contact.tags.length === 0 &&
                conversation.contact.segments.length === 0 ? (
                  <span className="text-xs text-[#8996A8]">
                    No tags or segments
                  </span>
                ) : (
                  <>
                    {conversation.contact.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-md border border-white/[0.08] bg-[#111923] px-2 py-0.5 text-[11px] font-medium text-[#E2E8F0]"
                      >
                        {tag}
                      </span>
                    ))}
                    {conversation.contact.segments.map((seg) => (
                      <span
                        key={seg}
                        className="rounded-md border border-[#34d399]/30 bg-[#34d399]/10 px-2 py-0.5 text-[11px] font-medium text-[#34d399]"
                      >
                        {seg}
                      </span>
                    ))}
                  </>
                )}
              </div>
            </div>
          </>
        )}

        {/* 5. Custom Fields */}
        <div className="space-y-2 border-t border-white/[0.06] pt-3">
          <h3 className="text-xs font-semibold text-[#F1F5F9]">Custom fields</h3>
          {conversation.contact.customFields.length > 0 && (
            <dl className="space-y-1 text-xs">
              {conversation.contact.customFields.map((field) => (
                <div
                  key={field.key}
                  className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-[#111923] px-2.5 py-1.5"
                >
                  <dt className="truncate text-[#8996A8]">{field.key}</dt>
                  <dd className="flex items-center gap-1.5 font-medium text-[#E2E8F0]">
                    <span className="truncate">{field.value}</span>
                    <button
                      type="button"
                      aria-label={`Remove field ${field.key}`}
                      onClick={() => onRemoveCustomField(field.key)}
                      className="text-[#8996A8] hover:text-[#f87171]"
                    >
                      <Trash2 className="size-3" />
                    </button>
                  </dd>
                </div>
              ))}
            </dl>
          )}
          <form onSubmit={handleAddCustomField} className="flex gap-1.5">
            <Input
              value={cfKey}
              onChange={(e) => setCfKey(e.target.value)}
              aria-label="Custom field name"
              placeholder="Field"
              className="h-7 border-white/[0.08] bg-[#111923] text-xs text-[#F1F5F9]"
            />
            <Input
              value={cfValue}
              onChange={(e) => setCfValue(e.target.value)}
              aria-label="Custom field value"
              placeholder="Value"
              className="h-7 border-white/[0.08] bg-[#111923] text-xs text-[#F1F5F9]"
            />
            <Button
              type="submit"
              size="sm"
              aria-label="Add custom field"
              className="h-7 shrink-0 bg-[#182330] px-2 text-xs text-[#34d399] hover:bg-[#1E2B3B]"
            >
              <Plus className="size-3.5" />
            </Button>
          </form>
        </div>

        {/* 6. Private Internal Notes */}
        <div className="space-y-2 border-t border-white/[0.06] pt-3">
          <h3 className="text-xs font-semibold text-[#F1F5F9]">Notes</h3>
          <form onSubmit={(e) => void handleAddNote(e)} className="flex gap-1.5">
            <Input
              value={noteBody}
              onChange={(e) => setNoteBody(e.target.value)}
              aria-label="Add private note"
              placeholder="Add private note..."
              className="h-7 border-amber-500/30 bg-amber-950/20 text-xs text-[#F1F5F9] placeholder:text-[#8996A8]"
            />
            <Button
              type="submit"
              size="sm"
              className="h-7 shrink-0 bg-amber-500/20 px-2.5 text-xs text-amber-300 hover:bg-amber-500/30"
            >
              Save
            </Button>
          </form>
          {privateNotes.length === 0 ? (
            <p className="text-xs text-[#8996A8]">No private notes yet.</p>
          ) : (
            <ul className="space-y-1.5">
              {privateNotes.slice(-3).map((n) => (
                <li
                  key={n.id}
                  className="rounded-lg border border-dashed border-amber-500/40 bg-amber-950/20 px-2.5 py-1.5 text-xs text-amber-100"
                >
                  {n.body}
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* 7. Follow-ups */}
        <div className="border-t border-white/[0.06] pt-3">
          <FollowUps
            items={conversation.followUps}
            onAdd={onAddFollowUp}
            onToggle={onToggleFollowUp}
            onRemove={onRemoveFollowUp}
          />
        </div>

        {/* 8. Tasks */}
        <div className="space-y-2 border-t border-white/[0.06] pt-3">
          <h3 className="text-xs font-semibold text-[#F1F5F9]">Tasks</h3>
          <form onSubmit={handleAddTask} className="flex gap-1.5">
            <Input
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              aria-label="Add task"
              placeholder="New task..."
              className="h-7 border-white/[0.08] bg-[#111923] text-xs text-[#F1F5F9]"
            />
            <Button
              type="submit"
              size="sm"
              aria-label="Add task button"
              className="h-7 shrink-0 bg-[#182330] px-2 text-xs text-[#34d399] hover:bg-[#1E2B3B]"
            >
              <Plus className="size-3.5" />
            </Button>
          </form>
          {conversation.tasks.length === 0 ? (
            <p className="text-xs text-[#8996A8]">No tasks linked.</p>
          ) : (
            <ul className="space-y-1.5">
              {conversation.tasks.map((task) => (
                <li
                  key={task.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-[#111923] px-2.5 py-1.5"
                >
                  <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={task.done}
                      onChange={() => onToggleTask(task.id)}
                      className="size-3.5 accent-[#34d399]"
                    />
                    <span
                      className={cn(
                        "truncate text-[#F1F5F9]",
                        task.done && "text-[#8996A8] line-through",
                      )}
                    >
                      {task.title}
                    </span>
                  </label>
                  <button
                    type="button"
                    aria-label={`Remove task ${task.title}`}
                    onClick={() => onRemoveTask(task.id)}
                    className="text-[#8996A8] hover:text-[#f87171]"
                  >
                    <Trash2 className="size-3" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* 9. History */}
        <div className="space-y-2 border-t border-white/[0.06] pt-3">
          <h3 className="text-xs font-semibold text-[#F1F5F9]">History</h3>
          {conversation.history.length === 0 ? (
            <p className="text-xs text-[#8996A8]">No previous conversations.</p>
          ) : (
            <ul className="space-y-1.5">
              {conversation.history.map((h) => (
                <li
                  key={h.id}
                  className="rounded-lg border border-white/[0.06] bg-[#111923] px-2.5 py-1.5 text-xs"
                >
                  <div className="text-[#E2E8F0]">{h.summary}</div>
                  <div className="text-[10px] text-[#8996A8]">
                    {h.date} · {h.status}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* 10. Activity */}
        <div className="border-t border-white/[0.06] pt-3">
          <Activity events={conversation.activity} />
        </div>

        {/* 11. Linked CRM Records */}
        <div className="space-y-2 border-t border-white/[0.06] pt-3">
          <h3 className="text-xs font-semibold text-[#F1F5F9]">Records</h3>
          {conversation.linkedRecords.length === 0 ? (
            <p className="text-xs text-[#8996A8]">No linked CRM records.</p>
          ) : (
            <ul className="space-y-1.5">
              {conversation.linkedRecords.map((rec) => (
                <li key={rec.id}>
                  <Link
                    href={rec.href}
                    className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-[#111923] px-2.5 py-1.5 text-xs text-[#E2E8F0] hover:border-[#34d399]/40 hover:text-[#34d399]"
                  >
                    <span className="truncate">{rec.title}</span>
                    <span className="ml-2 shrink-0 text-[10px] text-[#8996A8]">
                      {rec.type}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </aside>
  );
}
