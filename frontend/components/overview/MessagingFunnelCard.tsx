"use client";

import type { DashboardMessagingFunnel } from "@whatsapp-crm/shared";
import { AlertCircle, CheckCheck, Send } from "lucide-react";

export function MessagingFunnelCard({
  funnel,
}: {
  funnel: DashboardMessagingFunnel | null;
}) {
  const sent = funnel?.sent ?? 0;
  const pct = (val: number) =>
    sent > 0 ? Math.min(100, Math.round((val / sent) * 100)) : 0;

  const stages = [
    {
      label: "Sent",
      count: sent,
      percent: sent > 0 ? 100 : 0,
      barColor: "bg-[#1FD19A]",
    },
    {
      label: "Delivered",
      count: funnel?.delivered ?? 0,
      percent: pct(funnel?.delivered ?? 0),
      barColor: "bg-[#1FD19A]/70",
    },
    {
      label: "Read",
      count: funnel?.read ?? 0,
      percent: pct(funnel?.read ?? 0),
      barColor: "bg-[#1FD19A]/45",
    },
  ];

  return (
    <section className="rounded-xl border border-[#1C2733] bg-[#111820] p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-[#EAF0F6]">
          WhatsApp Messaging Funnel
        </h2>
        <span className="inline-flex items-center gap-1 rounded-md border border-[#1C2733] bg-[#0A0F14] px-2 py-0.5 text-[11px] font-medium text-[#1FD19A] tabular-nums">
          <CheckCheck className="h-3.5 w-3.5" />
          {funnel ? `${funnel.deliveryRate}% delivered` : "—"}
        </span>
      </div>

      {!funnel ? (
        <div className="mt-3 space-y-2.5">
          {stages.map((st) => (
            <div key={st.label} className="space-y-1">
              <div className="flex items-center justify-between text-xs text-[#93A1B0]">
                <span>{st.label}</span>
                <span>—</span>
              </div>
              <div className="h-2 w-full rounded-full bg-[#0A0F14]" />
            </div>
          ))}
        </div>
      ) : (
        <>
          <div className="mt-3 space-y-2.5">
            {stages.map((st) => (
              <div key={st.label} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#EAF0F6]">{st.label}</span>
                  <span className="tabular-nums text-[#93A1B0]">
                    {st.count.toLocaleString()} ({st.percent}%)
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[#0A0F14]">
                  <div
                    className={`h-full rounded-full ${st.barColor} transition-all`}
                    style={{ width: `${st.percent}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-[#1C2733] pt-2.5 text-[11px]">
            <span className="inline-flex items-center gap-1 text-[#93A1B0] tabular-nums">
              <Send className="h-3 w-3 text-[#1FD19A]" />
              Pending: <strong className="text-[#EAF0F6]">{funnel.pending}</strong>
            </span>
            <span className="inline-flex items-center gap-1 text-[#93A1B0] tabular-nums">
              <AlertCircle className="h-3 w-3 text-[#F43F5E]" />
              Failed:{" "}
              <strong className={funnel.failed > 0 ? "text-[#F43F5E]" : "text-[#EAF0F6]"}>
                {funnel.failed}
              </strong>
            </span>
            <span className="text-[#93A1B0] tabular-nums">
              Read rate: <strong className="text-[#EAF0F6]">{funnel.readRate}%</strong>
            </span>
          </div>

          {funnel.byType.length > 0 && (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {funnel.byType.slice(0, 6).map((t) => (
                <span
                  key={t.type}
                  className="rounded-md border border-[#1C2733] bg-[#0A0F14] px-2 py-0.5 text-[11px] text-[#93A1B0] tabular-nums"
                >
                  {t.type}: <span className="font-medium text-[#EAF0F6]">{t.count}</span>
                </span>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}
