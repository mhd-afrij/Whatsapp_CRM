"use client";

import { useEffect, useState } from "react";
import type { CrmAuditLog } from "@whatsapp-crm/shared";
import { AppShell } from "@/components/crm/AppShell";
import { apiRequest } from "@/lib/api";

export default function AuditLogsPage() {
  const [logs, setLogs] = useState<CrmAuditLog[]>([]);

  useEffect(() => {
    let active = true;
    apiRequest<{ items: CrmAuditLog[] }>("/api/v1/audit-logs")
      .then((res) => {
        if (active) setLogs(res.items);
      })
      .catch(() => {
        // Ignore if backend offline
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <AppShell>
      <div className="space-y-6">
        <div>
          <h1 className="text-[28px] leading-9 font-bold text-on-surface">
            Audit Logs
          </h1>
          <p className="text-[14px] text-secondary-text">
            Real-time log of ticket assignments, pipeline updates, and CRM
            changes.
          </p>
        </div>

        <div className="bg-surface border border-border rounded-xl p-6 shadow-sm">
          <div className="space-y-4">
            {logs.map((activity) => (
              <div
                key={activity.id}
                className="flex items-center justify-between py-3 border-b border-border last:border-0"
              >
                <div className="flex items-center space-x-3">
                  <div
                    className={`w-8 h-8 rounded-full bg-surface-container flex items-center justify-center font-bold text-[13px] ${activity.accentClass}`}
                  >
                    {activity.initials}
                  </div>
                  <div>
                    <p className="text-[14px] leading-5 text-on-surface font-medium">
                      {activity.title}
                    </p>
                    <p className="text-[13px] leading-[18px] text-secondary-text">
                      {activity.meta}
                    </p>
                  </div>
                </div>
                <span className="text-[12px] leading-4 font-medium bg-surface-container px-2.5 py-1 rounded-md text-on-surface-variant">
                  {activity.badge}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
