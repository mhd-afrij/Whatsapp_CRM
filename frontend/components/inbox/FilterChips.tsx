"use client";

import { cn } from "@/lib/utils";

export type InboxFilterKey =
  | "all"
  | "mine"
  | "unassigned"
  | "open"
  | "pending"
  | "resolved";

export interface FilterChipOption {
  key: InboxFilterKey;
  label: string;
  count: number;
}

export function FilterChips({
  options,
  active,
  onChange,
}: {
  options: FilterChipOption[];
  active: InboxFilterKey;
  onChange: (key: InboxFilterKey) => void;
}) {
  return (
    <div
      role="tablist"
      aria-label="Filter conversations"
      className="flex flex-wrap gap-1.5"
    >
      {options.map((opt) => {
        const isSelected = active === opt.key;
        return (
          <button
            key={opt.key}
            type="button"
            role="tab"
            aria-selected={isSelected}
            onClick={() => onChange(opt.key)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34d399]",
              isSelected
                ? "border-[#34d399]/40 bg-[#34d399]/15 text-[#34d399]"
                : "border-white/[0.08] bg-[#0B111A] text-[#8996A8] hover:text-[#F1F5F9]",
            )}
          >
            <span>{opt.label}</span>
            <span className="tabular-nums opacity-80">{opt.count}</span>
          </button>
        );
      })}
    </div>
  );
}
