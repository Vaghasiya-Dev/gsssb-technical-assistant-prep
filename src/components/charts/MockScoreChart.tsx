"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

type TestPoint = { date: string; name: string; score: number; partA: number; partB: number };

export function MockScoreChart({ data }: { data: TestPoint[] }) {
  return (
    <div className="h-[210px] w-full">
      {data.length ? (
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 6, left: -20, bottom: 0 }}>
            <CartesianGrid stroke="var(--line)" strokeDasharray="4 5" vertical={false} />
            <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fill: "#94a3b8", fontSize: 10 }} />
            <YAxis domain={[0, 210]} axisLine={false} tickLine={false} tick={{ fill: "#94a3b8", fontSize: 10 }} />
            <Tooltip contentStyle={{ border: "1px solid var(--line)", borderRadius: 12, fontSize: 12, backgroundColor: "var(--surface)", color: "var(--foreground)" }} formatter={(value) => [`${value ?? 0}/210`, "Score"]} />
            <Line type="monotone" dataKey="score" stroke="#5b55e7" strokeWidth={2.5} dot={{ r: 3, fill: "#5b55e7" }} />
          </LineChart>
        </ResponsiveContainer>
      ) : <div className="flex h-full items-center justify-center text-sm text-slate-400">Mock test trends appear after you record results.</div>}
    </div>
  );
}
