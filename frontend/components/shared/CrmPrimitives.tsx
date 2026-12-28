"use client";

import type { ReactNode } from "react";
import { ChevronRight, Search } from "lucide-react";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

export function PageHeader({
  breadcrumb,
  title,
  description,
  actions,
}: {
  breadcrumb: string[];
  title: string;
  description: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-white/[0.07]">
      <div>
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-[#64748B] mb-1">
          {breadcrumb.map((part, idx) => (
            <span key={part} className="inline-flex items-center gap-1.5">
              {idx > 0 ? <ChevronRight className="h-3 w-3" /> : null}
              <span className={idx === breadcrumb.length - 1 ? "text-[#94A3B8]" : undefined}>
                {part}
              </span>
            </span>
          ))}
        </nav>
        <h2 className="text-xl font-semibold tracking-tight text-[#F1F5F9]">
          {title}
        </h2>
        <p className="text-sm text-[#8996A8] mt-0.5">{description}</p>
      </div>
      {actions ? <div className="flex items-center gap-2 shrink-0">{actions}</div> : null}
    </div>
  );
}

export function SearchInput({
  value,
  onChange,
  placeholder = "Search...",
  className,
}: {
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  className?: string;
}) {
  return (
    <div className={cn("relative", className)}>
      <Search className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#64748B]" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-lg border border-[#263545] bg-[#0B111A] ps-9 pe-3 py-2 text-sm text-[#F1F5F9] placeholder-[#64748B] focus:border-[#00D6A0] focus:outline-none focus:ring-1 focus:ring-[#00D6A0]"
      />
    </div>
  );
}

export function StatusBadge({
  label,
  tone = "neutral",
  dot = false,
}: {
  label: string;
  tone?: "success" | "warning" | "danger" | "info" | "purple" | "neutral";
  dot?: boolean;
}) {
  const styles: Record<NonNullable<typeof tone>, string> = {
    success: "bg-emerald-500/15 text-emerald-300 border-emerald-500/25",
    warning: "bg-amber-500/15 text-amber-300 border-amber-500/25",
    danger: "bg-red-500/15 text-red-300 border-red-500/25",
    info: "bg-sky-500/15 text-sky-300 border-sky-500/25",
    purple: "bg-purple-500/15 text-purple-300 border-purple-500/25",
    neutral: "bg-[#182330] text-[#94A3B8] border-white/[0.08]",
  };
  const dotColor: Record<NonNullable<typeof tone>, string> = {
    success: "bg-emerald-400",
    warning: "bg-amber-400",
    danger: "bg-red-400",
    info: "bg-sky-400",
    purple: "bg-purple-400",
    neutral: "bg-[#94A3B8]",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium",
        styles[tone],
      )}
    >
      {dot ? <span className={cn("h-1.5 w-1.5 rounded-full", dotColor[tone])} /> : null}
      {label}
    </span>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-xl border border-dashed border-white/[0.1] bg-[#0B111A]/60 px-6 py-10 text-center">
      <p className="text-sm font-medium text-[#F1F5F9]">{title}</p>
      <p className="text-xs text-[#8996A8] mt-1 max-w-md mx-auto">{description}</p>
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
    </div>
  );
}

export function ConfirmationModal({
  open,
  title,
  description,
  confirmLabel = "Confirm",
  destructive = false,
  busy = false,
  onCancel,
  onConfirm,
  children,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  destructive?: boolean;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  children?: ReactNode;
}) {
  if (!open) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
    >
      <div className="w-full max-w-md rounded-xl border border-[#263545] bg-[#111923] p-5 space-y-4 shadow-2xl">
        <div>
          <h3 className="text-base font-semibold text-[#F1F5F9]">{title}</h3>
          <p className="text-xs text-[#8996A8] mt-1">{description}</p>
          {children ? <div className="mt-3">{children}</div> : null}
        </div>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-[#263545] bg-[#182330] px-3.5 py-2 text-xs font-medium text-[#F1F5F9] hover:bg-[#1E2B3B]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={cn(
              "rounded-lg px-3.5 py-2 text-xs font-semibold transition disabled:opacity-50",
              destructive
                ? "bg-red-500/20 border border-red-500/40 text-red-200 hover:bg-red-500/30"
                : "bg-[#00D6A0] text-[#080C12] hover:bg-[#00B98A]",
            )}
          >
            {busy ? "Working..." : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function FormDrawer({
  open,
  title,
  description,
  widthClass,
  onOpenChange,
  children,
}: {
  open: boolean;
  title: string;
  description?: string;
  widthClass?: string;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        title={title}
        side="right"
        className={cn(
          "border-[#1C2733] bg-[#0D141B] text-[#EAF0F6] w-full sm:w-[560px] p-0 overflow-hidden",
          widthClass,
        )}
      >
        <div className="flex h-full min-h-0 flex-col">
          <div className="border-b border-[#1C2733] px-6 py-4 pr-12 shrink-0">
            <h3 className="text-base font-semibold text-[#EAF0F6] truncate">{title}</h3>
            {description ? (
              <p className="mt-0.5 text-xs text-[#93A1B0] truncate">{description}</p>
            ) : null}
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5">{children}</div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  empty,
}: {
  columns: { key: string; header: string; className?: string; render: (row: T) => ReactNode }[];
  rows: T[];
  rowKey: (row: T) => string;
  empty?: ReactNode;
}) {
  if (rows.length === 0 && empty) {
    return <>{empty}</>;
  }
  return (
    <div className="rounded-xl border border-white/[0.08] bg-[#0E151F] overflow-x-auto">
      <table className="w-full text-left border-collapse">
        <thead>
          <tr className="border-b border-white/[0.07] bg-[#111923]/80">
            {columns.map((col) => (
              <th
                key={col.key}
                className={cn(
                  "px-4 py-3 text-xs font-medium text-[#8996A8]",
                  col.className,
                )}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-white/[0.06]">
          {rows.map((row) => (
            <tr key={rowKey(row)} className="hover:bg-white/[0.02] transition-colors">
              {columns.map((col) => (
                <td key={col.key} className={cn("px-4 py-3 text-sm", col.className)}>
                  {col.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Pagination({
  offset,
  limit,
  total,
  onChange,
}: {
  offset: number;
  limit: number;
  total: number;
  onChange: (nextOffset: number) => void;
}) {
  return (
    <div className="flex items-center justify-between text-xs text-[#8996A8]">
      <span className="tabular-nums">
        Showing {total === 0 ? 0 : offset + 1}–{Math.min(offset + limit, total)} of {total}
      </span>
      <div className="flex gap-2">
        <button
          type="button"
          disabled={offset === 0}
          onClick={() => onChange(Math.max(0, offset - limit))}
          className="rounded-lg border border-[#263545] bg-[#182330] px-3 py-1.5 text-xs font-medium text-[#F1F5F9] hover:bg-[#1E2B3B] disabled:opacity-40"
        >
          Previous
        </button>
        <button
          type="button"
          disabled={offset + limit >= total}
          onClick={() => onChange(offset + limit)}
          className="rounded-lg border border-[#263545] bg-[#182330] px-3 py-1.5 text-xs font-medium text-[#F1F5F9] hover:bg-[#1E2B3B] disabled:opacity-40"
        >
          Next
        </button>
      </div>
    </div>
  );
}
