"use client";

import type { ReactNode } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";

export function SectionHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-5 border-b border-white/[0.07]">
      <div>
        <h2 className="text-xl font-semibold tracking-tight text-[#F1F5F9]">
          {title}
        </h2>
        <p className="text-sm text-[#8996A8] mt-1">{description}</p>
      </div>
      {actions ? <div className="flex items-center gap-2 shrink-0">{actions}</div> : null}
    </div>
  );
}

export function SectionSkeleton() {
  return (
    <div className="space-y-4 animate-pulse" aria-busy="true" aria-label="Loading section">
      <div className="h-6 w-48 rounded bg-[#182330]" />
      <div className="h-4 w-80 rounded bg-[#182330]" />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
        <div className="h-20 rounded-lg bg-[#182330]" />
        <div className="h-20 rounded-lg bg-[#182330]" />
      </div>
      <div className="h-32 rounded-lg bg-[#182330]" />
    </div>
  );
}

export function SectionErrorBanner({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex items-center justify-between gap-3 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200"
    >
      <div className="flex items-center gap-2.5">
        <AlertTriangle className="h-4 w-4 shrink-0 text-red-400" />
        <span>{message}</span>
      </div>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 rounded-md border border-red-400/40 bg-red-500/20 px-3 py-1.5 text-xs font-medium text-red-100 hover:bg-red-500/30 transition"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Retry
        </button>
      ) : null}
    </div>
  );
}

export function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <p className="mt-1 text-xs text-red-400">{message}</p>;
}

export function ToggleSwitch({
  label,
  description,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  description?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-2.5">
      <div>
        <span className="text-sm font-medium text-[#F1F5F9]">{label}</span>
        {description ? (
          <p className="text-xs text-[#8996A8] mt-0.5">{description}</p>
        ) : null}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00D6A0]",
          checked ? "bg-[#00D6A0]" : "bg-[#2A394A]",
          disabled && "opacity-50 cursor-not-allowed",
        )}
      >
        <span
          className={cn(
            "pointer-events-none inline-block h-5 w-5 transform rounded-full bg-[#080C12] shadow transition",
            checked ? "translate-x-5" : "translate-x-0",
          )}
        />
      </button>
    </div>
  );
}

export const inputCls =
  "w-full rounded-lg border border-[#263545] bg-[#0B111A] px-3 py-2 text-sm text-[#F1F5F9] placeholder-[#64748B] focus:border-[#00D6A0] focus:outline-none focus:ring-1 focus:ring-[#00D6A0]";

export const primaryBtnCls =
  "inline-flex items-center justify-center gap-2 rounded-lg bg-[#00D6A0] px-4 py-2 text-sm font-semibold text-[#080C12] hover:bg-[#00B98A] disabled:opacity-50 disabled:cursor-not-allowed transition cursor-pointer";

export const secondaryBtnCls =
  "inline-flex items-center justify-center gap-2 rounded-lg border border-[#263545] bg-[#182330] px-3.5 py-2 text-sm font-medium text-[#F1F5F9] hover:bg-[#1E2B3B] disabled:opacity-50 disabled:cursor-not-allowed transition cursor-pointer";

export const dangerBtnCls =
  "inline-flex items-center justify-center gap-2 rounded-lg border border-red-500/40 bg-red-500/15 px-3.5 py-2 text-sm font-medium text-red-200 hover:bg-red-500/25 disabled:opacity-50 disabled:cursor-not-allowed transition cursor-pointer";
