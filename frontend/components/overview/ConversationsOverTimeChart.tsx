"use client";

import * as React from "react";
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Table2 } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import type { VolumePoint } from "@/lib/overview-dashboard-data";

export function ConversationsOverTimeChart({
  data,
  defaultRange = "30d",
}: {
  data: VolumePoint[];
  defaultRange?: "7d" | "30d" | "90d";
}) {
  const [range, setRange] = React.useState<"7d" | "30d" | "90d">(defaultRange);
  const [showTable, setShowTable] = React.useState(false);

  const sliced = React.useMemo(() => {
    const count = range === "7d" ? 7 : range === "30d" ? 30 : 90;
    return data.slice(-count);
  }, [data, range]);

  const summary = React.useMemo(() => {
    const totalInbound = sliced.reduce((sum, d) => sum + d.inbound, 0);
    const totalReplies = sliced.reduce((sum, d) => sum + d.replies, 0);
    const rate =
      totalInbound > 0 ? Math.round((totalReplies / totalInbound) * 100) : 0;
    return `Conversations over time for last ${range}: ${totalInbound} inbound messages and ${totalReplies} replies sent (${rate}% reply rate).`;
  }, [sliced, range]);

  return (
    <Card className="border-white/[0.08] bg-[#111923] text-[#F1F5F9] shadow-none">
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <CardTitle className="text-[#F1F5F9]">Conversations over time</CardTitle>
          <CardDescription className="text-[#8996A8]">
            Daily inbound WhatsApp messages compared against team replies sent.
          </CardDescription>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Chart time range"
            className="inline-flex rounded-[10px] border border-white/[0.08] bg-[#0B111A] p-0.5"
          >
            {(["7d", "30d", "90d"] as const).map((preset) => (
              <button
                key={preset}
                type="button"
                aria-pressed={range === preset}
                onClick={() => setRange(preset)}
                className={cn(
                  "rounded-lg px-2 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00D6A0]",
                  range === preset
                    ? "bg-[#182330] text-[#00D6A0]"
                    : "text-[#8996A8] hover:text-[#F1F5F9]",
                )}
              >
                {preset}
              </button>
            ))}
          </div>

          <button
            type="button"
            aria-pressed={showTable}
            onClick={() => setShowTable((v) => !v)}
            className="inline-flex h-7 items-center gap-1.5 rounded-[10px] border border-white/[0.08] bg-[#0B111A] px-2.5 text-xs font-medium text-[#E2E8F0] hover:bg-[#182330] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00D6A0]"
          >
            <Table2 className="size-3.5" />
            {showTable ? "View as chart" : "View as table"}
          </button>
        </div>
      </CardHeader>

      <CardContent>
        {showTable ? (
          <div className="max-h-[260px] overflow-y-auto rounded-[10px] border border-white/[0.08]">
            <Table>
              <TableHeader className="border-white/[0.08]">
                <TableRow className="border-white/[0.08] hover:bg-transparent">
                  <TableHead className="text-[#8996A8]">Date</TableHead>
                  <TableHead className="text-right text-[#8996A8]">
                    Inbound
                  </TableHead>
                  <TableHead className="text-right text-[#8996A8]">
                    Replies sent
                  </TableHead>
                  <TableHead className="text-right text-[#8996A8]">
                    Reply rate
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sliced.map((row) => {
                  const rate =
                    row.inbound > 0
                      ? Math.round((row.replies / row.inbound) * 100)
                      : 0;
                  return (
                    <TableRow
                      key={row.date}
                      className="border-white/[0.06] hover:bg-[#182330]/60"
                    >
                      <TableCell className="text-xs font-medium text-[#F1F5F9]">
                        {row.date}
                      </TableCell>
                      <TableCell className="text-right text-xs tabular-nums text-[#E2E8F0]">
                        {row.inbound}
                      </TableCell>
                      <TableCell className="text-right text-xs tabular-nums text-[#E2E8F0]">
                        {row.replies}
                      </TableCell>
                      <TableCell className="text-right text-xs tabular-nums text-[#00D6A0]">
                        {rate}%
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        ) : (
          <div
            role="img"
            aria-label={summary}
            className="h-[260px] w-full text-[#8996A8]"
          >
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={sliced}
                margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
              >
                <CartesianGrid
                  vertical={false}
                  stroke="#94a3b8"
                  strokeOpacity={0.12}
                />
                <XAxis
                  dataKey="date"
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 11, fill: "#8996A8" }}
                  minTickGap={18}
                />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 11, fill: "#8996A8" }}
                />
                <Tooltip
                  content={({ active, payload, label }) => {
                    if (!active || !payload?.length) return null;
                    const inbound =
                      Number(
                        payload.find((p) => p.dataKey === "inbound")?.value,
                      ) || 0;
                    const replies =
                      Number(
                        payload.find((p) => p.dataKey === "replies")?.value,
                      ) || 0;
                    const rate =
                      inbound > 0 ? Math.round((replies / inbound) * 100) : 0;
                    return (
                      <div className="rounded-[10px] border border-white/[0.1] bg-[#0B111A] px-3 py-2 text-xs text-[#F1F5F9]">
                        <div className="mb-1 font-semibold">{label}</div>
                        <div className="flex items-center justify-between gap-4">
                          <span className="text-[#8996A8]">Inbound</span>
                          <span className="font-medium tabular-nums">
                            {inbound}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-4">
                          <span className="text-[#8996A8]">Replies sent</span>
                          <span className="font-medium tabular-nums">
                            {replies}
                          </span>
                        </div>
                        <div className="mt-1 flex items-center justify-between gap-4 border-t border-white/[0.08] pt-1">
                          <span className="text-[#8996A8]">Reply rate</span>
                          <span className="font-semibold text-[#00D6A0] tabular-nums">
                            {rate}%
                          </span>
                        </div>
                      </div>
                    );
                  }}
                />
                <Legend
                  wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }}
                />
                <Bar
                  dataKey="inbound"
                  name="Inbound messages"
                  fill="#99F6E4"
                  fillOpacity={0.75}
                  radius={[4, 4, 0, 0]}
                  barSize={range === "90d" ? 4 : range === "30d" ? 10 : 22}
                />
                <Area
                  type="monotone"
                  dataKey="replies"
                  name="Replies sent"
                  stroke="#00D6A0"
                  strokeWidth={2}
                  fill="#00D6A0"
                  fillOpacity={0.18}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
