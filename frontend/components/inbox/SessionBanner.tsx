"use client";

import { AlertTriangle, Clock } from "lucide-react";
import type { SessionWindowState } from "@/lib/inbox-data";

export function SessionBanner({
  contactName,
  sessionWindow,
}: {
  contactName: string;
  sessionWindow: SessionWindowState;
}) {
  const firstName = contactName.trim().split(/\s+/)[0] || "contact";
  const isOpen = sessionWindow.open && !sessionWindow.templateOnly;

  if (isOpen) {
    return (
      <div
        role="status"
        className="flex items-center gap-2 border-b border-[#34d399]/20 bg-[#34d399]/10 px-4 py-1.5 text-xs text-[#6ee7b7]"
      >
        <Clock className="size-3.5 shrink-0" aria-hidden="true" />
        <span>
          Session open · {sessionWindow.hoursLeft}h {sessionWindow.minutesLeft}m
          left. Free-form replies allowed.
        </span>
      </div>
    );
  }

  return (
    <div
      role="status"
      className="flex items-center gap-2 border-b border-amber-500/25 bg-amber-500/10 px-4 py-1.5 text-xs text-amber-300"
    >
      <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
      <span>
        Session closed. Only an approved template can reach {firstName} until
        they reply.
      </span>
    </div>
  );
}
