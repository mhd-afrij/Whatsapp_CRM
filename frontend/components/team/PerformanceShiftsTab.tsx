"use client";

import { useEffect, useState } from "react";
import { BarChart3, Download } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { teamApi, type TeamAnalyticsPayload } from "@/lib/team-api";

export function PerformanceShiftsTab() {
  const [range, setRange] = useState("30d");
  const [data, setData] = useState<TeamAnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    teamApi
      .getAnalytics(range)
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load team analytics");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [range]);

  if (loading) {
    return (
      <div className="rounded-xl border border-[#1C2733] bg-[#0D141B] p-8 text-center text-xs text-[#93A1B0]">
        Loading performance analytics...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-xs text-red-300">
        {error ?? "Unable to load performance metrics."}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-4 w-4 text-[#1FD19A]" />
          <h2 className="text-sm font-semibold text-[#EAF0F6]">
            Team & Agent Performance
          </h2>
        </div>
        <div className="flex items-center gap-2">
          {(["7d", "30d", "90d"] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => {
                setLoading(true);
                setRange(r);
              }}
              className={`rounded-lg px-2.5 py-1.5 text-xs font-medium cursor-pointer border ${
                range === r
                  ? "border-[#1FD19A]/40 bg-[#1FD19A]/15 text-[#1FD19A]"
                  : "border-[#1C2733] bg-[#0D141B] text-[#93A1B0] hover:text-[#EAF0F6]"
              }`}
            >
              Last {r}
            </button>
          ))}
          <button
            type="button"
            onClick={() => void teamApi.downloadCsvExport().catch(() => {})}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#1C2733] bg-[#0D141B] px-3 py-1.5 text-xs font-medium text-[#EAF0F6] hover:border-[#1FD19A]/40 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Export Report
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-[#1C2733] bg-[#0D141B] p-4">
        <p className="text-xs font-medium text-[#93A1B0] mb-3">
          Assigned vs Resolved Conversations by Agent
        </p>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.agents}>
              <CartesianGrid stroke="#1C2733" strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="name" stroke="#93A1B0" fontSize={11} />
              <YAxis stroke="#93A1B0" fontSize={11} allowDecimals={false} />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#0D141B",
                  borderColor: "#1C2733",
                  color: "#EAF0F6",
                  fontSize: "12px",
                }}
              />
              <Bar dataKey="conversationsAssigned" name="Assigned" fill="#1FD19A" radius={[4, 4, 0, 0]} />
              <Bar dataKey="conversationsResolved" name="Resolved" fill="#38BDF8" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="rounded-xl border border-[#1C2733] bg-[#0D141B] overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-[#1C2733] text-[11px] uppercase tracking-wider text-[#93A1B0]">
              <th className="px-4 py-3">Agent</th>
              <th className="px-4 py-3">Assigned</th>
              <th className="px-4 py-3">Resolved</th>
              <th className="px-4 py-3">Unanswered</th>
              <th className="px-4 py-3">Workload</th>
              <th className="px-4 py-3">Tasks Done</th>
              <th className="px-4 py-3">First Response</th>
              <th className="px-4 py-3">CSAT</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1C2733]">
            {data.agents.map((a) => (
              <tr key={a.userId} className="hover:bg-[#111A24]/60">
                <td className="px-4 py-3 font-medium text-[#EAF0F6]">{a.name}</td>
                <td className="px-4 py-3 tabular-nums text-[#EAF0F6]">
                  {a.conversationsAssigned}
                </td>
                <td className="px-4 py-3 tabular-nums text-[#1FD19A]">
                  {a.conversationsResolved}
                </td>
                <td className="px-4 py-3 tabular-nums text-amber-300">
                  {a.unansweredConversations}
                </td>
                <td className="px-4 py-3 tabular-nums text-[#93A1B0]">
                  {a.activeWorkload} / {a.maxActiveChats}
                </td>
                <td className="px-4 py-3 tabular-nums text-[#EAF0F6]">
                  {a.tasksCompleted}
                </td>
                <td className="px-4 py-3 text-[#64748B]">
                  {a.firstResponseTimeSec == null ? "Unavailable" : `${a.firstResponseTimeSec}s`}
                </td>
                <td className="px-4 py-3 text-[#64748B]">
                  {a.csatScore == null ? "Unavailable" : `${a.csatScore}%`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
