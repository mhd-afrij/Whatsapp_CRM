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
  const [tagSearch, setTagSearch] = useState("");
  const [colorFilter, setColorFilter] = useState("Filter by Color");
  const [segmentSearch, setSegmentSearch] = useState("");
  const [tagModalOpen, setTagModalOpen] = useState(false);
  const [newTagName, setNewTagName] = useState("");
  const [newTagColor, setNewTagColor] = useState("#16A34A");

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
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  async function handleCreateTag(e: FormEvent) {
    e.preventDefault();
    if (!newTagName.trim()) return;
    const res = await apiRequest<{ item: CrmTag }>("/api/v1/tags", {
      method: "POST",
      body: JSON.stringify({ name: newTagName, color: newTagColor }),
    });
    setTags((prev) => [res.item, ...prev]);
    setNewTagName("");
    setTagModalOpen(false);
  }

  async function handleDeleteTag(id: string) {
    await apiRequest(`/api/v1/tags/${id}`, { method: "DELETE" });
    setTags((prev) => prev.filter((t) => t.id !== id));
  }

  async function handleDeleteSegment(id: string) {
    await apiRequest(`/api/v1/segments/${id}`, { method: "DELETE" });
    setSegments((prev) => prev.filter((s) => s.id !== id));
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
      <div className="space-y-6 max-w-7xl mx-auto w-full">
        <div className="flex flex-col gap-1">
          <h1 className="text-[28px] leading-9 font-semibold text-on-background">
            Tags &amp; Segments
          </h1>
          <p className="text-[14px] leading-5 text-on-surface-variant">
            Organize your customer interactions with custom color-coded tags
            and saved segmentation filters.
          </p>
        </div>

        <div className="flex border-b border-border gap-8">
          <button
            type="button"
            onClick={() => setActiveTab("tags")}
            className={cn(
              "pb-3 border-b-2 text-[16px] leading-6 font-semibold flex items-center gap-2 transition-all",
              activeTab === "tags"
                ? "border-primary text-primary"
                : "border-transparent text-on-surface-variant hover:text-on-surface",
            )}
          >
            <Tag className="w-4 h-4" />
            <span>Tags Management</span>
            <span
              className={cn(
                "ml-1.5 text-xs px-2 py-0.5 rounded-full font-bold",
                activeTab === "tags"
                  ? "bg-primary-container text-on-primary-container"
                  : "bg-surface-container text-on-surface-variant",
              )}
            >
              {tags.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("segments")}
            className={cn(
              "pb-3 border-b-2 text-[16px] leading-6 font-semibold flex items-center gap-2 transition-all",
              activeTab === "segments"
                ? "border-primary text-primary"
                : "border-transparent text-on-surface-variant hover:text-on-surface",
            )}
          >
            <Filter className="w-4 h-4" />
            <span>Saved Segments</span>
            <span
              className={cn(
                "ml-1.5 text-xs px-2 py-0.5 rounded-full font-bold",
                activeTab === "segments"
                  ? "bg-primary-container text-on-primary-container"
                  : "bg-surface-container text-on-surface-variant",
              )}
            >
              {segments.length}
            </span>
          </button>
        </div>

        {activeTab === "tags" ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4 bg-surface p-4 rounded-xl border border-border">
              <div className="flex flex-wrap items-center gap-3 flex-1 max-w-lg">
                <div className="relative flex-1 min-w-[200px]">
                  <span className="absolute inset-y-0 start-0 flex items-center ps-3 pointer-events-none text-on-surface-variant">
                    <Search className="w-4 h-4" />
                  </span>
                  <input
                    type="text"
                    value={tagSearch}
                    onChange={(e) => setTagSearch(e.target.value)}
                    placeholder="Search tags by name..."
                    className="w-full bg-background border border-border rounded-lg ps-9 pe-4 py-2 text-[13px] focus:outline-none focus:border-primary"
                  />
                </div>
                <select
                  value={colorFilter}
                  onChange={(e) => setColorFilter(e.target.value)}
                  className="bg-background border border-border rounded-lg px-3 py-2 text-[13px] text-on-surface-variant focus:outline-none focus:border-primary"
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
                className="bg-primary hover:bg-primary-hover text-on-primary px-4 py-2 rounded-lg text-[14px] font-medium flex items-center gap-2 transition-all"
              >
                <Plus className="w-4 h-4" />
                <span>Create Tag</span>
              </button>
            </div>

            <div className="bg-surface rounded-xl border border-border overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-start border-collapse">
                  <thead>
                    <tr className="bg-surface-container-low border-b border-border text-on-surface-variant text-[12px] uppercase tracking-wider">
                      <th className="py-3 px-4 font-semibold">Tag Name</th>
                      <th className="py-3 px-4 font-semibold">Color Sample</th>
                      <th className="py-3 px-4 font-semibold">
                        Associated Contacts
                      </th>
                      <th className="py-3 px-4 font-semibold">
                        Associated Conversations
                      </th>
                      <th className="py-3 px-4 font-semibold">Created Date</th>
                      <th className="py-3 px-4 font-semibold text-end">
                        Row Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border text-[14px]">
                    {filteredTags.map((tag) => (
                      <tr
                        key={tag.id}
                        className="hover:bg-surface-container-low/50 transition-colors"
                      >
                        <td className="py-3.5 px-4">
                          <span
                            className={cn(
                              "inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold border",
                              tag.pillClass,
                            )}
                          >
                            {tag.name}
                          </span>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2">
                            <div
                              className="w-4 h-4 rounded-full"
                              style={{ backgroundColor: tag.color }}
                            />
                            <span className="text-[12px] text-on-surface-variant">
                              {tag.color}
                            </span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-medium">
                          {tag.contacts}
                        </td>
                        <td className="py-3.5 px-4 font-medium">
                          {tag.conversations}
                        </td>
                        <td className="py-3.5 px-4 text-on-surface-variant">
                          {tag.createdAt}
                        </td>
                        <td className="py-3.5 px-4 text-end">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              className="p-1.5 hover:bg-surface-container rounded-lg text-on-surface-variant hover:text-on-surface transition-colors"
                              title="Edit"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              className="p-1.5 hover:bg-surface-container rounded-lg text-on-surface-variant hover:text-on-surface transition-colors"
                              title="Merge"
                            >
                              <GitMerge className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteTag(tag.id)}
                              className="p-1.5 hover:bg-error-container rounded-lg text-error transition-colors"
                              title="Delete"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4 bg-surface p-4 rounded-xl border border-border">
              <div className="flex items-center gap-3 flex-1 max-w-md">
                <div className="relative flex-1">
                  <span className="absolute inset-y-0 start-0 flex items-center ps-3 pointer-events-none text-on-surface-variant">
                    <Search className="w-4 h-4" />
                  </span>
                  <input
                    type="text"
                    value={segmentSearch}
                    onChange={(e) => setSegmentSearch(e.target.value)}
                    placeholder="Search saved segments..."
                    className="w-full bg-background border border-border rounded-lg ps-9 pe-4 py-2 text-[13px] focus:outline-none focus:border-primary"
                  />
                </div>
              </div>
              <button
                type="button"
                className="bg-primary hover:bg-primary-hover text-on-primary px-4 py-2 rounded-lg text-[14px] font-medium flex items-center gap-2 transition-all"
              >
                <Plus className="w-4 h-4" />
                <span>Create Segment</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {filteredSegments.map((seg) => (
                <div
                  key={seg.id}
                  className="bg-surface rounded-xl border border-border p-5 flex flex-col justify-between space-y-4 hover:border-primary transition-all"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-[16px] leading-6 font-semibold text-on-background">
                        {seg.name}
                      </h3>
                      <span className="bg-primary-container/20 text-primary px-2.5 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap">
                        {seg.matches}
                      </span>
                    </div>
                    <div className="bg-surface-container-low p-3 rounded-lg border border-border/60 text-[12px] text-on-surface-variant font-mono">
                      {seg.rule}
                    </div>
                  </div>
                  <div className="pt-3 border-t border-border flex items-center justify-between">
                    <span className="text-[12px] text-on-surface-variant">
                      {seg.updatedAt}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        className="p-1.5 hover:bg-primary-container text-primary rounded-lg transition-colors"
                        title="Run Segment"
                      >
                        <Play className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        className="p-1.5 hover:bg-surface-container text-on-surface-variant rounded-lg transition-colors"
                        title="Edit"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        className="p-1.5 hover:bg-surface-container text-on-surface-variant rounded-lg transition-colors"
                        title="Duplicate"
                      >
                        <Copy className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteSegment(seg.id)}
                        className="p-1.5 hover:bg-error-container text-error rounded-lg transition-colors"
                        title="Delete"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {tagModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-surface border border-border rounded-xl max-w-md w-full p-6 space-y-4 shadow-lg">
            <div className="flex items-center justify-between">
              <h2 className="text-[18px] font-bold text-on-surface">
                Create Tag
              </h2>
              <button
                type="button"
                onClick={() => setTagModalOpen(false)}
                className="p-1 rounded hover:bg-surface-container"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateTag} className="space-y-3">
              <input
                required
                value={newTagName}
                onChange={(e) => setNewTagName(e.target.value)}
                placeholder="Tag Name"
                className="w-full px-3 py-2 border border-border rounded-lg text-[14px]"
              />
              <select
                value={newTagColor}
                onChange={(e) => setNewTagColor(e.target.value)}
                className="w-full px-3 py-2 border border-border rounded-lg text-[14px]"
              >
                <option value="#16A34A">Green (#16A34A)</option>
                <option value="#3B82F6">Blue (#3B82F6)</option>
                <option value="#F59E0B">Amber (#F59E0B)</option>
                <option value="#A855F7">Purple (#A855F7)</option>
                <option value="#64748B">Slate (#64748B)</option>
              </select>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setTagModalOpen(false)}
                  className="px-4 py-2 border border-border rounded-lg text-[13px]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-primary text-white rounded-lg text-[13px] font-medium hover:bg-primary-hover"
                >
                  Save Tag
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
