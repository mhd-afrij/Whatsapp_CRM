"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export interface WeeklyActivityPoint {
  week: string;
  inbound: number;
  resolved: number;
}

export function WeeklyActivityBarChart({
  data,
}: {
  data: WeeklyActivityPoint[];
}) {
  return (
    <Card className="shadow-none">
      <CardHeader>
        <CardTitle>Inbound vs. resolved by week</CardTitle>
        <CardDescription>
          Weekly conversation intake compared with resolved threads.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div
          role="img"
          aria-label="Weekly inbound versus resolved WhatsApp conversations bar chart"
          className="h-[220px] w-full text-zinc-500 dark:text-zinc-400"
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={data}
              margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
            >
              <CartesianGrid
                vertical={false}
                stroke="currentColor"
                strokeOpacity={0.12}
              />
              <XAxis
                dataKey="week"
                tickLine={false}
                axisLine={false}
                tick={{ fontSize: 11, fill: "currentColor" }}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                tick={{ fontSize: 11, fill: "currentColor" }}
              />
              <Tooltip contentStyle={{ borderRadius: "10px", fontSize: "12px" }} />
              <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }} />
              <Bar
                dataKey="inbound"
                name="Inbound"
                fill="#4f46e5"
                radius={[4, 4, 0, 0]}
                barSize={18}
              />
              <Bar
                dataKey="resolved"
                name="Resolved"
                fill="#c7d2fe"
                radius={[4, 4, 0, 0]}
                barSize={18}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
}
