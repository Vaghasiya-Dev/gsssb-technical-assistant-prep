"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

type Point = { date: string; label: string; hours: number };

export function StudyHoursChart({ data }: { data: Point[] }) {
  return (
    <div className="h-[210px] w-full">
      {data.length ? (
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 8, right: 4, left: -20, bottom: 0 }}>
            <defs>
              <linearGradient id="studyHoursFill" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="#6366f1" stopOpacity={0.22} />
                <stop offset="95%" stopColor="#6366f1" stopOpacity={0.01} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="var(--line)" strokeDasharray="4 5" vertical={false} />
            <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: "#94a3b8", fontSize: 11 }} />
            <YAxis axisLine={false} tickLine={false} tick={{ fill: "#94a3b8", fontSize: 10 }} />
            <Tooltip
              contentStyle={{ border: "1px solid var(--line)", borderRadius: 12, fontSize: 12, backgroundColor: "var(--surface)", color: "var(--foreground)" }}
              formatter={(value) => [`${value ?? 0} hours`, "Study time"]}
            />
            <Area type="monotone" dataKey="hours" stroke="#5b55e7" strokeWidth={2.5} fill="url(#studyHoursFill)" />
          </AreaChart>
        </ResponsiveContainer>
      ) : (
        <div className="flex h-full items-center justify-center text-sm text-slate-400">
          Study sessions will appear here after you log time.
        </div>
      )}
    </div>
  );
}
