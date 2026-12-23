"use client";

import * as React from "react";
import { Plus, Trash2 } from "lucide-react";
import type { FollowUpDue, FollowUpItem } from "@/lib/inbox-data";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export function FollowUps({
  items,
  onAdd,
  onToggle,
  onRemove,
}: {
  items: FollowUpItem[];
  onAdd: (text: string, due: FollowUpDue) => { ok: boolean; error?: string };
  onToggle: (id: string) => void;
  onRemove: (id: string) => void;
}) {
  const [text, setText] = React.useState("");
  const [due, setDue] = React.useState<FollowUpDue>("Today");
  const [error, setError] = React.useState<string | null>(null);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const res = onAdd(text, due);
    if (!res.ok) {
      setError(res.error ?? "Follow-up text is required.");
      return;
    }
    setError(null);
    setText("");
  };

  return (
    <div className="space-y-2.5">
      <h3 className="text-xs font-semibold text-[#F1F5F9]">Follow-ups</h3>

      <form onSubmit={handleAdd} className="space-y-2">
        <div className="space-y-1">
          <label htmlFor="followup-text" className="sr-only">
            Follow-up text
          </label>
          <Input
            id="followup-text"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              if (error) setError(null);
            }}
            placeholder="Add follow-up reminder..."
            className="h-8 border-white/[0.08] bg-[#111923] text-xs text-[#F1F5F9] placeholder:text-[#8996A8] focus-visible:ring-[#34d399]"
          />
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="followup-due" className="sr-only">
            Due window
          </label>
          <select
            id="followup-due"
            value={due}
            onChange={(e) => setDue(e.target.value as FollowUpDue)}
            className="h-8 flex-1 rounded-[10px] border border-white/[0.08] bg-[#111923] px-2 text-xs text-[#F1F5F9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34d399]"
          >
            <option value="Today">Today</option>
            <option value="Tomorrow">Tomorrow</option>
            <option value="This week">This week</option>
          </select>

          <Button
            type="submit"
            size="sm"
            className="h-8 bg-[#34d399] px-2.5 text-xs font-semibold text-zinc-950 hover:bg-[#10b981]"
          >
            <Plus className="size-3.5" />
            Add
          </Button>
        </div>

        {error && (
          <p role="alert" className="text-[11px] text-[#f87171]">
            {error}
          </p>
        )}
      </form>

      {items.length === 0 ? (
        <p className="text-xs text-[#8996A8]">No follow-ups scheduled.</p>
      ) : (
        <ul className="space-y-1.5">
          {items.map((item) => (
            <li
              key={item.id}
              className="flex items-start justify-between gap-2 rounded-lg border border-white/[0.06] bg-[#111923] px-2.5 py-2"
            >
              <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-2">
                <input
                  type="checkbox"
                  checked={item.done}
                  onChange={() => onToggle(item.id)}
                  className="mt-0.5 size-3.5 accent-[#34d399]"
                />
                <span className="min-w-0 flex-1">
                  <span
                    className={cn(
                      "block text-xs text-[#F1F5F9]",
                      item.done && "text-[#8996A8] line-through",
                    )}
                  >
                    {item.text}
                  </span>
                  <span className="block text-[10px] text-[#8996A8]">
                    {item.due}
                  </span>
                </span>
              </label>

              <button
                type="button"
                aria-label={`Remove follow-up ${item.text}`}
                onClick={() => onRemove(item.id)}
                className="rounded p-1 text-[#8996A8] hover:bg-[#182330] hover:text-[#f87171] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34d399]"
              >
                <Trash2 className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
