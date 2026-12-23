"use client";

import Link from "next/link";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import type { OverviewKpis } from "@/lib/overview-dashboard-data";
import { cn } from "@/lib/utils";

interface StatCardSpec {
  label: string;
  href: string;
  value: string;
  delta: string;
  trend: "up" | "down";
  sublabel: string;
  breakdowns: { label: string; value: string | number }[];
}

function DeltaPill({ delta, trend }: { delta: string; trend: "up" | "down" }) {
  const isUp = trend === "up";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 rounded-md border px-1.5 py-0.5 text-[11px] font-medium tabular-nums",
        isUp
          ? "border-[#15803d]/35 bg-[#15803d]/15 text-[#4ade80]"
          : "border-[#dc3c3d]/35 bg-[#dc3c3d]/15 text-[#f87171]",
      )}
    >
      {isUp ? (
        <ArrowUpRight className="size-3" aria-hidden="true" />
      ) : (
        <ArrowDownRight className="size-3" aria-hidden="true" />
      )}
      {delta}
    </span>
  );
}

export function StatCards({ kpis }: { kpis: OverviewKpis }) {
  const cards: StatCardSpec[] = [
    {
      label: "Active Conversations",
      href: "/inbox",
      value: `${kpis.activeConversations.value} open`,
      delta: kpis.activeConversations.delta,
      trend: kpis.activeConversations.trend,
      sublabel: kpis.activeConversations.sublabel,
      breakdowns: kpis.activeConversations.breakdowns,
    },
    {
      label: "Pipeline conversion",
      href: "/pipeline",
      value: `${kpis.conversionRate.value}%`,
      delta: kpis.conversionRate.delta,
      trend: kpis.conversionRate.trend,
      sublabel: kpis.conversionRate.sublabel,
      breakdowns: kpis.conversionRate.breakdowns,
    },
    {
      label: "Median first response",
      href: "/analytics",
      value: kpis.medianFirstResponseSec.formatted,
      delta: kpis.medianFirstResponseSec.delta,
      trend: kpis.medianFirstResponseSec.trend,
      sublabel: kpis.medianFirstResponseSec.sublabel,
      breakdowns: kpis.medianFirstResponseSec.breakdowns,
    },
    {
      label: "Pending follow-ups",
      href: "/tasks",
      value: String(kpis.pendingFollowUps.value),
      delta: kpis.pendingFollowUps.delta,
      trend: kpis.pendingFollowUps.trend,
      sublabel: kpis.pendingFollowUps.sublabel,
      breakdowns: kpis.pendingFollowUps.breakdowns,
    },
  ];

  return (
    <section
      aria-label="Key performance metrics"
      className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4"
    >
      {cards.map((card) => (
        <Link
          key={card.label}
          href={card.href}
          className="group block rounded-[12px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00D6A0]"
        >
          <Card className="h-full border-white/[0.08] bg-[#111923] text-[#F1F5F9] shadow-none transition-colors group-hover:border-[#00D6A0]/40 group-hover:bg-[#15202D]">
          <CardContent className="flex h-full flex-col justify-between gap-3 p-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#8996A8]">
                  {card.label}
                </span>
                <DeltaPill delta={card.delta} trend={card.trend} />
              </div>

              <div className="text-2xl font-semibold tracking-tight text-[#00D6A0] tabular-nums">
                {card.value}
              </div>

              <p className="text-xs text-[#8996A8]">{card.sublabel}</p>
            </div>

            <dl className="space-y-1 border-t border-white/[0.06] pt-2.5">
              {card.breakdowns.map((item) => (
                <div
                  key={item.label}
                  className="flex items-center justify-between text-xs"
                >
                  <dt className="text-[#8996A8]">{item.label}</dt>
                  <dd className="font-medium text-[#E2E8F0] tabular-nums">
                    {item.value}
                  </dd>
                </div>
              ))}
            </dl>
          </CardContent>
          </Card>
        </Link>
      ))}
    </section>
  );
}
