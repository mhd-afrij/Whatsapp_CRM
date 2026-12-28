"use client";

import * as React from "react";
import { AlertTriangle, Bell, CalendarClock, Info } from "lucide-react";
import { cn } from "@/lib/utils";

export interface AppNotification {
  id: string;
  title: string;
  detail: string;
  tone: "danger" | "warning" | "info";
  onSelect?: () => void;
}

const TONE_ICON: Record<AppNotification["tone"], typeof Bell> = {
  danger: AlertTriangle,
  warning: CalendarClock,
  info: Info,
};

const TONE_CLASS: Record<AppNotification["tone"], string> = {
  danger: "bg-error/15 text-error",
  warning: "bg-amber-400/15 text-amber-300",
  info: "bg-emerald-400/15 text-emerald-300",
};

export function NotificationsBell({ items }: { items: AppNotification[] }) {
  const [open, setOpen] = React.useState(false);
  const wrapRef = React.useRef<HTMLDivElement>(null);
  const buttonRef = React.useRef<HTMLButtonElement>(null);
  const count = items.length;

  React.useEffect(() => {
    if (!open) return;

    const onPointerDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={wrapRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-label={
          count > 0 ? `Notifications, ${count} need attention` : "Notifications"
        }
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="relative rounded-lg p-2 text-on-surface-variant transition hover:bg-surface-container hover:text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
      >
        <Bell className="h-5 w-5" aria-hidden="true" />
        {count > 0 && (
          <span
            aria-hidden="true"
            className="absolute -end-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-error px-1 text-[10px] font-bold leading-none text-on-error tabular-nums"
          >
            {count > 9 ? "9+" : count}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          className="absolute end-0 top-full z-50 mt-2 w-80 overflow-hidden rounded-xl border border-white/[0.08] bg-surface shadow-[0_18px_40px_rgba(0,0,0,0.5)]"
        >
          <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3">
            <h2 className="text-[14px] font-semibold text-on-surface">
              Notifications
            </h2>
            <span className="text-[11px] text-on-surface-variant tabular-nums">
              {count} to review
            </span>
          </div>

          {count === 0 ? (
            <div className="flex flex-col items-center gap-1.5 px-4 py-10 text-center">
              <span className="flex size-9 items-center justify-center rounded-full bg-emerald-400/10 text-emerald-300">
                <Bell className="size-4" aria-hidden="true" />
              </span>
              <p className="text-[13px] font-medium text-on-surface">
                You&rsquo;re all caught up
              </p>
              <p className="text-[12px] text-on-surface-variant">
                Overdue and due-today tasks will appear here.
              </p>
            </div>
          ) : (
            <ul className="max-h-80 divide-y divide-white/[0.06] overflow-y-auto">
              {items.map((item) => {
                const Icon = TONE_ICON[item.tone];
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        item.onSelect?.();
                      }}
                      className="flex w-full items-start gap-3 px-4 py-3 text-start transition hover:bg-white/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-400/60"
                    >
                      <span
                        className={cn(
                          "mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg",
                          TONE_CLASS[item.tone],
                        )}
                      >
                        <Icon className="size-3.5" aria-hidden="true" />
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-[13px] font-medium text-on-surface">
                          {item.title}
                        </span>
                        <span className="mt-0.5 block text-[11px] text-on-surface-variant">
                          {item.detail}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
