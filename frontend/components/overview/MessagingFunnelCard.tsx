"use client";

import type { DashboardMessagingFunnel } from "@whatsapp-crm/shared";
import { AlertCircle, CheckCheck, Send } from "lucide-react";

export function MessagingFunnelCard({
  funnel,
}: {
  funnel: DashboardMessagingFunnel | null;
}) {
  if (!funnel) {
    return (
      <section className="rounded-2xl border border-[#26364B] bg-[#111C2D] p-5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[#F1F5F9]">
              WhatsApp Messaging Funnel
            </h2>
            <p className="text-xs text-[#94A3B8]">
              Outbound delivery progression and message type mix
            </p>
          </div>
          <span className="inline-flex items-center gap-1 rounded-lg border border-[#26364B] bg-[#0B1222] px-2.5 py-1 text-[11px] font-medium text-[#94A3B8]">
            <CheckCheck className="h-3.5 w-3.5" />
            —
          </span>
        </div>
        <div className="mt-4 space-y-3">
          {["Sent", "Delivered", "Read"].map((label) => (
            <div key={label} className="space-y-1">
              <div className="flex items-center justify-between text-xs text-[#94A3B8]">
                <span>{label}</span>
                <span>—</span>
              </div>
              <div className="h-2 w-full rounded-full bg-[#0B1222]" />
            </div>
          ))}
        </div>
      </section>
    );
  }

  const { sent, delivered, read, failed, pending } = funnel;

  const pct = (val: number) =>
    sent > 0 ? Math.min(100, Math.round((val / sent) * 100)) : 0;

  const stages = [
    {
      label: "Sent",
      count: sent,
      percent: sent > 0 ? 100 : 0,
      barColor: "bg-[#22D3EE]",
    },
    {
      label: "Delivered",
      count: delivered,
      percent: pct(delivered),
      barColor: "bg-[#06D6B0]",
    },
    {
      label: "Read",
      count: read,
      percent: pct(read),
      barColor: "bg-[#8B5CF6]",
    },
  ];

  return (
    <section className="rounded-2xl border border-[#26364B] bg-[#111C2D] p-5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-[#F1F5F9]">
            WhatsApp Messaging Funnel
          </h2>
          <p className="text-xs text-[#94A3B8]">
            Outbound delivery progression and message type mix
          </p>
        </div>
        <span className="inline-flex items-center gap-1 rounded-lg border border-[#26364B] bg-[#0B1222] px-2.5 py-1 text-[11px] font-medium text-[#06D6B0] tabular-nums">
          <CheckCheck className="h-3.5 w-3.5" />
          {funnel ? `${funnel.deliveryRate}% delivered` : "—"}
        </span>
      </div>

      <div className="mt-4 space-y-3">
        {stages.map((st) => (
          <div key={st.label} className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[#F1F5F9]">{st.label}</span>
              <span className="tabular-nums text-[#94A3B8]">
                {st.count.toLocaleString()} ({st.percent}%)
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-[#0B1222]">
              <div
                className={`h-full rounded-full ${st.barColor} transition-all`}
                style={{ width: `${st.percent}%` }}
              />
            </div>
          </div>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-[#26364B] pt-3 text-[11px]">
        <span className="inline-flex items-center gap-1 text-[#94A3B8] tabular-nums">
          <Send className="h-3 w-3 text-[#22D3EE]" />
          Pending: <strong className="text-[#F1F5F9]">{pending}</strong>
        </span>
        <span className="inline-flex items-center gap-1 text-[#94A3B8] tabular-nums">
          <AlertCircle className="h-3 w-3 text-[#F43F5E]" />
          Failed:{" "}
          <strong className={failed > 0 ? "text-[#F43F5E]" : "text-[#F1F5F9]"}>
            {failed}
          </strong>
        </span>
        <span className="text-[#94A3B8] tabular-nums">
          Read rate: <strong className="text-[#F1F5F9]">{funnel?.readRate ?? 0}%</strong>
        </span>
      </div>

      {funnel && funnel.byType.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {funnel.byType.slice(0, 6).map((t) => (
            <span
              key={t.type}
              className="rounded-lg border border-[#26364B] bg-[#0B1222] px-2 py-0.5 text-[11px] text-[#94A3B8] tabular-nums"
            >
              {t.type}: <span className="font-medium text-[#F1F5F9]">{t.count}</span>
            </span>
          ))}
        </div>
      )}
    </section>
  );
}
