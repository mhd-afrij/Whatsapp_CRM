"use client";

import * as React from "react";
import {
  Bell,
  Calendar,
  Download,
  HelpCircle,
  Menu,
  Plus,
  Search,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { DateRangePreset } from "@/lib/overview-dashboard-data";

export interface OverviewTopbarProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  dateRange: DateRangePreset;
  onDateRangeChange: (range: DateRangePreset) => void;
  onOpenMobileNav: () => void;
  onQuickCreate: () => void;
  onExport: (format: "csv" | "pdf") => void;
}

const DATE_RANGE_LABELS: Record<DateRangePreset, string> = {
  "7d": "Last 7 days",
  "30d": "Last 30 days",
  "90d": "Last 90 days",
  custom: "Custom range",
};

export function OverviewTopbar({
  searchQuery,
  onSearchChange,
  dateRange,
  onDateRangeChange,
  onOpenMobileNav,
  onQuickCreate,
  onExport,
}: OverviewTopbarProps) {
  const searchInputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-zinc-200 bg-white/95 px-4 backdrop-blur-sm lg:px-6 dark:border-zinc-800 dark:bg-zinc-950/95">
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        <button
          type="button"
          onClick={onOpenMobileNav}
          aria-label="Open navigation"
          className="inline-flex size-8 items-center justify-center rounded-lg border border-zinc-200 text-zinc-600 hover:bg-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5] lg:hidden dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900"
        >
          <Menu className="size-4" />
        </button>

        <div className="relative w-full max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-zinc-400" />
          <input
            ref={searchInputRef}
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            aria-label="Global search"
            placeholder="Search conversations, contacts, leads..."
            className="h-8 w-full rounded-[12px] border border-zinc-200 bg-zinc-50 pr-12 pl-8 text-xs text-zinc-950 placeholder:text-zinc-400 focus-visible:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5] dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-50 dark:placeholder:text-zinc-500 dark:focus-visible:bg-zinc-950 dark:focus-visible:ring-[#818cf8]"
          />
          <kbd className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 rounded border border-zinc-200 bg-white px-1.5 py-0.5 text-[10px] font-medium text-zinc-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-400">
            ⌘K
          </kbd>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label="Select date range"
            className="inline-flex h-8 items-center gap-1.5 rounded-[12px] border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5] dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800 dark:focus-visible:ring-[#818cf8]"
          >
            <Calendar className="size-3.5 text-zinc-500 dark:text-zinc-400" />
            <span className="hidden sm:inline">
              {DATE_RANGE_LABELS[dateRange]}
            </span>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => onDateRangeChange("7d")}>
              7d — Last 7 days
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => onDateRangeChange("30d")}>
              30d — Last 30 days
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => onDateRangeChange("90d")}>
              90d — Last 90 days
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => onDateRangeChange("custom")}>
              Custom range
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label="Export report"
            className="inline-flex h-8 items-center gap-1.5 rounded-[12px] border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5] dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800 dark:focus-visible:ring-[#818cf8]"
          >
            <Download className="size-3.5 text-zinc-500 dark:text-zinc-400" />
            <span className="hidden sm:inline">Export</span>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => onExport("csv")}>
              Export as CSV
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => onExport("pdf")}>
              Export as PDF
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <button
          type="button"
          aria-label="Help and documentation"
          className="hidden size-8 items-center justify-center rounded-[12px] border border-zinc-200 text-zinc-600 hover:bg-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5] sm:inline-flex dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900 dark:focus-visible:ring-[#818cf8]"
        >
          <HelpCircle className="size-4" />
        </button>

        <button
          type="button"
          aria-label="Notifications (unread)"
          className="relative inline-flex size-8 items-center justify-center rounded-[12px] border border-zinc-200 text-zinc-600 hover:bg-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f46e5] dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900 dark:focus-visible:ring-[#818cf8]"
        >
          <Bell className="size-4" />
          <span
            aria-hidden="true"
            className="absolute top-1.5 right-1.5 size-1.5 rounded-full bg-[#dc3c3d]"
          />
        </button>

        <Button
          type="button"
          onClick={onQuickCreate}
          className="h-8 rounded-[12px] bg-[#4f46e5] px-3 text-xs font-medium text-white hover:bg-[#4338ca] dark:bg-[#818cf8] dark:text-zinc-950 dark:hover:bg-[#a5b4fc]"
        >
          <Plus className="size-3.5" />
          <span className="hidden sm:inline">Quick Create</span>
        </Button>
      </div>
    </header>
  );
}
