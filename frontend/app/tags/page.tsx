"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { CrmSegment, CrmTag } from "@whatsapp-crm/shared";
import {
  Copy,
  Filter,
  GitMerge,
  Pencil,
  Play,
  Plus,
  Search,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { AppShell } from "@/components/crm/AppShell";
import { apiRequest } from "@/lib/api";
import { cn } from "@/lib/utils";

export default function TagsPage() {
  const [activeTab, setActiveTab] = useState<"tags" | "segments">("tags");
  const [tags, setTags] = useState<CrmTag[]>([]);
  const [segments, setSegments] = useState<CrmSegment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tagSearch, setTagSearch] = useState("");
  const [colorFilter, setColorFilter] = useState("Filter by Color");
  const [segmentSearch, setSegmentSearch] = useState("");
  const [tagModalOpen, setTagModalOpen] = useState(false);
  const [newTagName, setNewTagName] = useState("");
  const [newTagColor, setNewTagColor] = useState("#16A34A");
  const [savingTag, setSavingTag] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiRequest<{ items: CrmTag[] }>("/api/v1/tags"),
      apiRequest<{ items: CrmSegment[] }>("/api/v1/segments"),
    ])
      .then(([tagsRes, segRes]) => {
        if (!active) return;
        setTags(tagsRes.items);
        setSegments(segRes.items);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Failed to load tags and segments",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleCreateTag(e: FormEvent) {
    e.preventDefault();
    if (!newTagName.trim()) return;
    setSavingTag(true);
    setError(null);
    try {
      const res = await apiRequest<{ item: CrmTag }>("/api/v1/tags", {
        method: "POST",
        body: JSON.stringify({ name: newTagName, color: newTagColor }),
      });
      setTags((prev) => [res.item, ...prev]);
      setNewTagName("");
      setTagModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create tag");
    } finally {
      setSavingTag(false);
    }
  }

  async function handleDeleteTag(id: string) {
    setError(null);
    const prevTags = tags;
    setTags((cur) => cur.filter((t) => t.id !== id));
    try {
      await apiRequest(`/api/v1/tags/${id}`, { method: "DELETE" });
    } catch (err) {
      setTags(prevTags);
      setError(err instanceof Error ? err.message : "Failed to delete tag");
    }
  }

  async function handleDeleteSegment(id: string) {
    setError(null);
    const prevSegments = segments;
    setSegments((cur) => cur.filter((s) => s.id !== id));
    try {
      await apiRequest(`/api/v1/segments/${id}`, { method: "DELETE" });
    } catch (err) {
      setSegments(prevSegments);
      setError(err instanceof Error ? err.message : "Failed to delete segment");
    }
  }

  const filteredTags = tags.filter((tag) => {
    const matchesSearch =
      !tagSearch.trim() ||
      tag.name.toLowerCase().includes(tagSearch.trim().toLowerCase());
    const matchesColor =
      colorFilter === "Filter by Color" || colorFilter.includes(tag.color);
    return matchesSearch && matchesColor;
  });

  const filteredSegments = segments.filter((seg) => {
    const q = segmentSearch.trim().toLowerCase();
    return (
      !q ||
      seg.name.toLowerCase().includes(q) ||
      seg.rule.toLowerCase().includes(q)
    );
  });

  return (
    <AppShell searchPlaceholder="Search conversations, contacts, tags...">
      <div className="w-full space-y-5 text-[#EAF0F6]">
        <header className="flex flex-col gap-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#1FD19A]">
            CRM Data
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-[#EAF0F6]">
            Tags &amp; Segments
          </h1>
          <p className="text-[13px] leading-5 text-[#93A1B0]">
            Organize your customer interactions with custom color-coded tags
            and saved segmentation filters.
          </p>
        </header>

        {error && (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 rounded-[10px] border border-[#FF8A8F]/40 bg-[#FF8A8F]/10 px-4 py-2.5 text-xs text-[#FF8A8F]"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setError(null)}
              className="rounded p-0.5 hover:bg-[#FF8A8F]/15"
              aria-label="Dismiss error"
            >
              <X className="size-3.5" />
            </button>
          </div>
        )}

        <div
          role="tablist"
          aria-label="Tags and segments views"
          className="flex gap-6 border-b border-[#1C2733]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "tags"}
            onClick={() => setActiveTab("tags")}
            className={cn(
              "flex items-center gap-2 border-b-2 pb-3 text-sm font-semibold transition-colors cursor-pointer",
              activeTab === "tags"
                ? "border-[#1FD19A] text-[#1FD19A]"
                : "border-transparent text-[#93A1B0] hover:text-[#EAF0F6]",
            )}
          >
            <Tag className="size-4" aria-hidden="true" />
            <span>Tags Management</span>
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums",
                activeTab === "tags"
                  ? "bg-[#1FD19A]/15 text-[#1FD19A]"
                  : "bg-[#1A2530] text-[#93A1B0]",
              )}
            >
              {tags.length}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "segments"}
            onClick={() => setActiveTab("segments")}
            className={cn(
              "flex items-center gap-2 border-b-2 pb-3 text-sm font-semibold transition-colors cursor-pointer",
              activeTab === "segments"
                ? "border-[#1FD19A] text-[#1FD19A]"
                : "border-transparent text-[#93A1B0] hover:text-[#EAF0F6]",
            )}
          >
            <Filter className="size-4" aria-hidden="true" />
            <span>Saved Segments</span>
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums",
                activeTab === "segments"
                  ? "bg-[#1FD19A]/15 text-[#1FD19A]"
                  : "bg-[#1A2530] text-[#93A1B0]",
              )}
            >
              {segments.length}
            </span>
          </button>
        </div>

        {activeTab === "tags" ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[#1C2733] bg-[#0D141B] p-3.5">
              <div className="flex flex-1 flex-wrap items-center gap-2.5 min-w-0">
                <div className="relative min-w-[220px] flex-1 max-w-sm">
                  <span className="pointer-events-none absolute inset-y-0 start-0 flex items-center ps-3 text-[#93A1B0]">
                    <Search className="size-4" aria-hidden="true" />
                  </span>
                  <input
                    type="text"
                    value={tagSearch}
                    onChange={(e) => setTagSearch(e.target.value)}
                    placeholder="Search tags by name..."
                    aria-label="Search tags by name"
                    className="h-9 w-full rounded-[8px] border border-[#243140] bg-[#0A1016] ps-9 pe-3 text-[13px] text-[#EAF0F6] placeholder:text-[#6F7F90] focus:border-[#1FD19A] focus:outline-none focus:ring-2 focus:ring-[#1FD19A]/30"
                  />
                </div>
                <select
                  value={colorFilter}
                  onChange={(e) => setColorFilter(e.target.value)}
                  aria-label="Filter by color"
                  className="h-9 rounded-[8px] border border-[#243140] bg-[#0A1016] px-3 text-[13px] text-[#EAF0F6] focus:border-[#1FD19A] focus:outline-none focus:ring-2 focus:ring-[#1FD19A]/30"
                >
                  <option>Filter by Color</option>
                  <option>Green (#16A34A)</option>
                  <option>Blue (#3B82F6)</option>
                  <option>Amber (#F59E0B)</option>
                  <option>Purple (#A855F7)</option>
                  <option>Slate (#64748B)</option>
                </select>
              </div>
              <button
                type="button"
                onClick={() => setTagModalOpen(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded-[8px] bg-[#1FD19A] px-3.5 text-[13px] font-semibold text-[#04241A] transition-colors hover:bg-[#19B987] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1FD19A]"
              >
                <Plus className="size-4" aria-hidden="true" />
                <span>Create Tag</span>
              </button>
            </div>

            <div className="overflow-hidden rounded-[12px] border border-[#1C2733] bg-[#0D141B]">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-start">
                  <thead>
                    <tr className="border-b border-[#1C2733] bg-[#0A1016] text-[11px] font-semibold uppercase tracking-[0.08em] text-[#6F7F90]">
                      <th className="px-4 py-3 text-start">Tag Name</th>
                      <th className="px-4 py-3 text-start">Color Sample</th>
                      <th className="px-4 py-3 text-start">
                        Associated Contacts
                      </th>
                      <th className="px-4 py-3 text-start">
                        Associated Conversations
                      </th>
                      <th className="px-4 py-3 text-start">Created Date</th>
                      <th className="px-4 py-3 text-end">Row Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1C2733] text-[13px]">
                    {loading ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="px-4 py-10 text-center text-xs text-[#93A1B0]"
                        >
                          Loading tags...
                        </td>
                      </tr>
                    ) : filteredTags.length === 0 ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="px-4 py-10 text-center text-xs text-[#93A1B0]"
                        >
                          No tags match your current filter.
                        </td>
                      </tr>
                    ) : (
                      filteredTags.map((tag) => (
                        <tr
                          key={tag.id}
                          className="transition-colors hover:bg-white/[0.02]"
                        >
                          <td className="px-4 py-3">
                            <span
                              style={{
                                backgroundColor: `${tag.color}1A`,
                                borderColor: `${tag.color}4D`,
                                color: tag.color,
                              }}
                              className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold"
                            >
                              <span
                                aria-hidden="true"
                                className="size-1.5 rounded-full"
                                style={{ backgroundColor: tag.color }}
                              />
                              {tag.name}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              <span
                                aria-hidden="true"
                                className="size-3.5 rounded-full border border-white/10"
                                style={{ backgroundColor: tag.color }}
                              />
                              <span className="font-mono text-xs text-[#93A1B0]">
                                {tag.color}
                              </span>
                            </div>
                          </td>
                          <td className="px-4 py-3 font-medium text-[#EAF0F6] tabular-nums">
                            {tag.contacts}
                          </td>
                          <td className="px-4 py-3 font-medium text-[#EAF0F6] tabular-nums">
                            {tag.conversations}
                          </td>
                          <td className="px-4 py-3 text-[#93A1B0]">
                            {tag.createdAt}
                          </td>
                          <td className="px-4 py-3 text-end">
                            <div className="flex items-center justify-end gap-1">
                              <button
                                type="button"
                                className="rounded-[8px] p-1.5 text-[#93A1B0] transition-colors hover:bg-[#1A2530] hover:text-[#EAF0F6]"
                                title="Edit"
                                aria-label={`Edit ${tag.name}`}
                              >
                                <Pencil className="size-4" />
                              </button>
                              <button
                                type="button"
                                className="rounded-[8px] p-1.5 text-[#93A1B0] transition-colors hover:bg-[#1A2530] hover:text-[#EAF0F6]"
                                title="Merge"
                                aria-label={`Merge ${tag.name}`}
                              >
                                <GitMerge className="size-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteTag(tag.id)}
                                className="rounded-[8px] p-1.5 text-[#FF8A8F] transition-colors hover:bg-[#FF8A8F]/10 cursor-pointer"
                                title="Delete"
                                aria-label={`Delete ${tag.name}`}
                              >
                                <Trash2 className="size-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[#1C2733] bg-[#0D141B] p-3.5">
              <div className="relative min-w-[220px] flex-1 max-w-md">
                <span className="pointer-events-none absolute inset-y-0 start-0 flex items-center ps-3 text-[#93A1B0]">
                  <Search className="size-4" aria-hidden="true" />
                </span>
                <input
                  type="text"
                  value={segmentSearch}
                  onChange={(e) => setSegmentSearch(e.target.value)}
                  placeholder="Search saved segments..."
                  aria-label="Search saved segments"
                  className="h-9 w-full rounded-[8px] border border-[#243140] bg-[#0A1016] ps-9 pe-3 text-[13px] text-[#EAF0F6] placeholder:text-[#6F7F90] focus:border-[#1FD19A] focus:outline-none focus:ring-2 focus:ring-[#1FD19A]/30"
                />
              </div>
              <button
                type="button"
                className="inline-flex h-9 items-center gap-1.5 rounded-[8px] bg-[#1FD19A] px-3.5 text-[13px] font-semibold text-[#04241A] transition-colors hover:bg-[#19B987] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1FD19A]"
              >
                <Plus className="size-4" aria-hidden="true" />
                <span>Create Segment</span>
              </button>
            </div>

            {filteredSegments.length === 0 ? (
              <div className="rounded-[12px] border border-dashed border-[#243140] bg-[#0D141B] px-4 py-12 text-center text-xs text-[#93A1B0]">
                No saved segments match your search.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {filteredSegments.map((seg) => (
                  <div
                    key={seg.id}
                    className="flex flex-col justify-between space-y-4 rounded-[12px] border border-[#1C2733] bg-[#0D141B] p-5 transition-colors hover:border-[#2E3D4C]"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-[15px] font-semibold leading-6 text-[#EAF0F6]">
                          {seg.name}
                        </h3>
                        <span className="whitespace-nowrap rounded-full border border-[#1FD19A]/30 bg-[#1FD19A]/10 px-2.5 py-0.5 text-xs font-semibold text-[#1FD19A] tabular-nums">
                          {seg.matches}
                        </span>
                      </div>
                      <div className="rounded-[8px] border border-[#1C2733] bg-[#0A1016] p-3 font-mono text-xs text-[#93A1B0]">
                        {seg.rule}
                      </div>
                    </div>
                    <div className="flex items-center justify-between border-t border-[#1C2733] pt-3">
                      <span className="text-xs text-[#6F7F90]">
                        {seg.updatedAt}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          className="rounded-[8px] p-1.5 text-[#1FD19A] transition-colors hover:bg-[#1FD19A]/10"
                          title="Run Segment"
                          aria-label={`Run ${seg.name}`}
                        >
                          <Play className="size-4" />
                        </button>
                        <button
                          type="button"
                          className="rounded-[8px] p-1.5 text-[#93A1B0] transition-colors hover:bg-[#1A2530] hover:text-[#EAF0F6]"
                          title="Edit"
                          aria-label={`Edit ${seg.name}`}
                        >
                          <Pencil className="size-4" />
                        </button>
                        <button
                          type="button"
                          className="rounded-[8px] p-1.5 text-[#93A1B0] transition-colors hover:bg-[#1A2530] hover:text-[#EAF0F6]"
                          title="Duplicate"
                          aria-label={`Duplicate ${seg.name}`}
                        >
                          <Copy className="size-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteSegment(seg.id)}
                          className="rounded-[8px] p-1.5 text-[#FF8A8F] transition-colors hover:bg-[#FF8A8F]/10 cursor-pointer"
                          title="Delete"
                          aria-label={`Delete ${seg.name}`}
                        >
                          <Trash2 className="size-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {tagModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-tag-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md space-y-4 rounded-[14px] border border-[#1C2733] bg-[#0D141B] p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2
                id="create-tag-title"
                className="text-base font-semibold text-[#EAF0F6]"
              >
                Create Tag
              </h2>
              <button
                type="button"
                onClick={() => setTagModalOpen(false)}
                className="rounded-[8px] p-1 text-[#93A1B0] hover:bg-[#1A2530] hover:text-[#EAF0F6]"
                aria-label="Close modal"
              >
                <X className="size-4" />
              </button>
            </div>
            <form onSubmit={handleCreateTag} className="space-y-3">
              <div className="space-y-1.5">
                <label
                  htmlFor="new-tag-name"
                  className="block text-xs font-medium text-[#93A1B0]"
                >
                  Tag Name
                </label>
                <input
                  id="new-tag-name"
                  required
                  value={newTagName}
                  onChange={(e) => setNewTagName(e.target.value)}
                  placeholder="e.g. Priority Support"
                  className="h-9 w-full rounded-[8px] border border-[#243140] bg-[#0A1016] px-3 text-[13px] text-[#EAF0F6] placeholder:text-[#6F7F90] focus:border-[#1FD19A] focus:outline-none focus:ring-2 focus:ring-[#1FD19A]/30"
                />
              </div>
              <div className="space-y-1.5">
                <label
                  htmlFor="new-tag-color"
                  className="block text-xs font-medium text-[#93A1B0]"
                >
                  Tag Color
                </label>
                <select
                  id="new-tag-color"
                  value={newTagColor}
                  onChange={(e) => setNewTagColor(e.target.value)}
                  className="h-9 w-full rounded-[8px] border border-[#243140] bg-[#0A1016] px-3 text-[13px] text-[#EAF0F6] focus:border-[#1FD19A] focus:outline-none focus:ring-2 focus:ring-[#1FD19A]/30"
                >
                  <option value="#16A34A">Green (#16A34A)</option>
                  <option value="#3B82F6">Blue (#3B82F6)</option>
                  <option value="#F59E0B">Amber (#F59E0B)</option>
                  <option value="#A855F7">Purple (#A855F7)</option>
                  <option value="#64748B">Slate (#64748B)</option>
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setTagModalOpen(false)}
                  className="h-9 rounded-[8px] border border-[#243140] bg-[#0A1016] px-4 text-xs font-medium text-[#93A1B0] hover:text-[#EAF0F6]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingTag}
                  className="h-9 rounded-[8px] bg-[#1FD19A] px-4 text-xs font-semibold text-[#04241A] hover:bg-[#19B987] disabled:opacity-50"
                >
                  {savingTag ? "Saving..." : "Save Tag"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
