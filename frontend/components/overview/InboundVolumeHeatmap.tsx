"use client";

import * as React from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { HeatmapCell } from "@/lib/overview-dashboard-data";

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

function intensityClass(count: number, max: number): string {
  if (count <= 0 || max <= 0) {
    return "bg-[#0B111A]";
  }
  const ratio = count / max;
  if (ratio <= 0.25) return "bg-[#00D6A0]/20";
  if (ratio <= 0.5) return "bg-[#00D6A0]/45";
  if (ratio <= 0.75) return "bg-[#00D6A0]/70";
  return "bg-[#00D6A0]";
}

function formatHour(hour: number): string {
  return `${String(hour).padStart(2, "0")}:00`;
}

export function InboundVolumeHeatmap({ data }: { data: HeatmapCell[] }) {
  const [windowMode, setWindowMode] = React.useState<"all" | "business">("all");
  const [activeCell, setActiveCell] = React.useState<HeatmapCell | null>(null);
  const [focusedIndex, setFocusedIndex] = React.useState<number>(0);
  const cellRefs = React.useRef<(HTMLButtonElement | null)[]>([]);

  const visibleHours = React.useMemo(
    () =>
      windowMode === "business"
        ? Array.from({ length: 12 }, (_, idx) => idx + 8)
        : Array.from({ length: 24 }, (_, idx) => idx),
    [windowMode],
  );

  const lookup = React.useMemo(() => {
    const map = new Map<string, HeatmapCell>();
    for (const cell of data) {
      map.set(`${cell.day}-${cell.hour}`, cell);
    }
    return map;
  }, [data]);

  const maxCount = React.useMemo(
    () => data.reduce((m, c) => Math.max(m, c.count), 0),
    [data],
  );

  const cols = visibleHours.length;

  const handleKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    dayIdx: number,
    hourColIdx: number,
  ) => {
    let nextDay = dayIdx;
    let nextCol = hourColIdx;

    if (event.key === "ArrowRight") nextCol = Math.min(cols - 1, hourColIdx + 1);
    else if (event.key === "ArrowLeft") nextCol = Math.max(0, hourColIdx - 1);
    else if (event.key === "ArrowDown") nextDay = Math.min(6, dayIdx + 1);
    else if (event.key === "ArrowUp") nextDay = Math.max(0, dayIdx - 1);
    else return;

    event.preventDefault();
    const flatIdx = nextDay * cols + nextCol;
    setFocusedIndex(flatIdx);
    cellRefs.current[flatIdx]?.focus();
  };

  return (
    <Card className="border-white/[0.08] bg-[#111923] text-[#F1F5F9] shadow-none">
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <CardTitle className="text-[#F1F5F9]">Inbound volume heatmap</CardTitle>
          <CardDescription className="text-[#8996A8]">
            Hourly WhatsApp message arrivals across the week for staffing.
          </CardDescription>
        </div>

        <div
          role="group"
          aria-label="Heatmap hour window"
          className="inline-flex rounded-[10px] border border-white/[0.08] bg-[#0B111A] p-0.5"
        >
          {(
            [
              { id: "all", label: "24h" },
              { id: "business", label: "08:00–19:00" },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              aria-pressed={windowMode === opt.id}
              onClick={() => setWindowMode(opt.id)}
              className={cn(
                "rounded-lg px-2 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00D6A0]",
                windowMode === opt.id
                  ? "bg-[#182330] text-[#00D6A0]"
                  : "text-[#8996A8] hover:text-[#F1F5F9]",
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </CardHeader>

      <CardContent className="space-y-3">
        <div
          role="grid"
          aria-label="7-day by hour inbound WhatsApp volume heatmap"
          className="overflow-x-auto"
        >
          <div className="min-w-[520px] space-y-1">
            <div
              className="grid items-center gap-1"
              style={{
                gridTemplateColumns: `36px repeat(${cols}, minmax(0, 1fr))`,
              }}
            >
              <span />
              {visibleHours.map((hour) => (
                <span
                  key={hour}
                  className="text-center text-[10px] text-[#8996A8] tabular-nums"
                >
                  {hour % 3 === 0 ? formatHour(hour).slice(0, 2) : ""}
                </span>
              ))}
            </div>

            {DAY_LABELS.map((dayLabel, dayIdx) => (
              <div
                key={dayLabel}
                role="row"
                className="grid items-center gap-1"
                style={{
                  gridTemplateColumns: `36px repeat(${cols}, minmax(0, 1fr))`,
                }}
              >
                <span className="text-[11px] font-medium text-[#8996A8]">
                  {dayLabel}
                </span>
                {visibleHours.map((hour, colIdx) => {
                  const cell = lookup.get(`${dayIdx}-${hour}`) ?? {
                    day: dayIdx as HeatmapCell["day"],
                    hour,
                    count: 0,
                  };
                  const flatIdx = dayIdx * cols + colIdx;
                  return (
                    <button
                      key={`${dayIdx}-${hour}`}
                      ref={(el) => {
                        cellRefs.current[flatIdx] = el;
                      }}
                      type="button"
                      role="gridcell"
                      tabIndex={focusedIndex === flatIdx ? 0 : -1}
                      aria-label={`${dayLabel} ${formatHour(hour)}: ${cell.count} inbound messages`}
                      title={`${dayLabel} ${formatHour(hour)} — ${cell.count} messages`}
                      onFocus={() => {
                        setFocusedIndex(flatIdx);
                        setActiveCell(cell);
                      }}
                      onMouseEnter={() => setActiveCell(cell)}
                      onMouseLeave={() => setActiveCell(null)}
                      onKeyDown={(e) => handleKeyDown(e, dayIdx, colIdx)}
                      className={cn(
                        "h-5 w-full rounded-[4px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00D6A0]",
                        intensityClass(cell.count, maxCount),
                      )}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-2.5 text-xs text-[#8996A8]">
          <div className="min-h-4 tabular-nums">
            {activeCell
              ? `${DAY_LABELS[activeCell.day]} at ${formatHour(activeCell.hour)}: ${activeCell.count} inbound messages`
              : "Hover or use arrow keys on cells to inspect hourly volume."}
          </div>

          <div className="flex items-center gap-1.5">
            <span>0</span>
            <span className="size-3 rounded-[3px] bg-[#0B111A]" />
            <span className="size-3 rounded-[3px] bg-[#00D6A0]/20" />
            <span className="size-3 rounded-[3px] bg-[#00D6A0]/45" />
            <span className="size-3 rounded-[3px] bg-[#00D6A0]/70" />
            <span className="size-3 rounded-[3px] bg-[#00D6A0]" />
            <span className="tabular-nums">{maxCount}</span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
