"use client";

import { Medal, Trophy } from "lucide-react";
import { useEffect, useState } from "react";

type Category = "syllabus" | "attendance" | "hours" | "streak" | "mock" | "consistency" | "revisions" | "targets";
type BoardRow = { id: string; username: string; fullName: string; value: number; studyDays: number; rank: number };
type BoardData = { category: Category; period: string; formula: string | null; rows: BoardRow[] };

const categories: Array<{ value: Category; label: string }> = [
  { value: "consistency", label: "Consistency score" },
  { value: "syllabus", label: "Syllabus completed" },
  { value: "attendance", label: "Attendance" },
  { value: "hours", label: "Study hours" },
  { value: "streak", label: "Current streak" },
  { value: "mock", label: "Mock average" },
  { value: "revisions", label: "Completed revisions" },
  { value: "targets", label: "Completed targets" },
];

export function Leaderboard() {
  const [category, setCategory] = useState<Category>("consistency");
  const [period, setPeriod] = useState("week");
  const [data, setData] = useState<BoardData | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      setError("");
      try {
        const response = await fetch(`/api/leaderboard?category=${category}&period=${period}`, { cache: "no-store" });
        const result = (await response.json()) as BoardData & { error?: string };
        if (!response.ok) throw new Error(result.error ?? "Could not load leaderboard.");
        if (active) setData(result);
      } catch (caught) {
        if (active) setError(caught instanceof Error ? caught.message : "Could not load leaderboard.");
      }
    }
    void load();
    return () => { active = false; };
  }, [category, period]);

  const displayValue = (value: number) => {
    if (category === "attendance") return `${value}%`;
    if (category === "hours") return `${value}h`;
    if (category === "streak") return `${value} days`;
    if (category === "mock") return `${value}/210`;
    if (category === "consistency") return `${value}/100`;
    if (category === "syllabus") return `${value} nodes`;
    return String(value);
  };

  return (
    <div className="space-y-5">
      <div>
        <p className="eyebrow">HEALTHY, PRIVACY-AWARE COMPETITION</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950">Friends leaderboard</h1>
        <p className="mt-1 text-sm text-slate-500">Only eligible friends who allow this metric are included. Study hours never determine consistency by themselves.</p>
      </div>
      <section className="card p-5">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <label className="block max-w-sm flex-1"><span className="form-label">Rank by</span><select className="form-input" value={category} onChange={(event) => setCategory(event.target.value as Category)}>{categories.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
          <div className="flex rounded-xl bg-slate-100 p-1">
            {["week", "month", "overall"].map((item) => <button key={item} onClick={() => setPeriod(item)} className={`rounded-lg px-3 py-2 text-xs font-semibold capitalize ${period === item ? "bg-white text-indigo-700 shadow-sm" : "text-slate-500"}`}>{item === "week" ? "This week" : item === "month" ? "This month" : "Overall"}</button>)}
          </div>
        </div>
        {data?.formula && <p className="mt-4 rounded-xl bg-indigo-50 px-3.5 py-3 text-xs leading-5 text-indigo-800"><strong>Consistency formula:</strong> {data.formula}</p>}
        {error && <p role="alert" className="mt-4 text-xs text-rose-600">{error}</p>}
        <div className="mt-5">
          {data?.rows.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-xs">
                <thead className="text-[10px] uppercase tracking-wide text-slate-400"><tr><th className="px-3 py-3">Rank</th><th className="px-3 py-3">Student</th><th className="px-3 py-3">Value</th><th className="px-3 py-3">Study days</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {data.rows.map((row) => (
                    <tr key={row.id} className={row.rank === 1 ? "bg-amber-50/50" : ""}>
                      <td className="px-3 py-3.5"><span className={`inline-flex h-7 w-7 items-center justify-center rounded-full font-bold ${row.rank === 1 ? "bg-amber-100 text-amber-700" : row.rank === 2 ? "bg-slate-100 text-slate-600" : row.rank === 3 ? "bg-orange-50 text-orange-700" : "text-slate-400"}`}>{row.rank <= 3 ? <Medal size={14} /> : row.rank}</span></td>
                      <td className="px-3 py-3.5"><p className="font-semibold text-slate-800">{row.fullName}</p><p className="mt-0.5 text-[10px] text-slate-400">@{row.username}</p></td>
                      <td className="px-3 py-3.5 font-bold text-indigo-700">{displayValue(row.value)}</td>
                      <td className="px-3 py-3.5 text-slate-500">{row.studyDays}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : !error ? <div className="py-12 text-center"><Trophy size={24} className="mx-auto text-slate-300" /><p className="mt-3 text-sm font-medium text-slate-600">Your friends&apos; opted-in results will appear here.</p><p className="mt-1 text-xs text-slate-400">Connect with students and respect each person&apos;s visibility settings.</p></div> : null}
        </div>
        <p className="mt-4 border-t border-slate-100 pt-4 text-[10px] leading-5 text-slate-400">Attendance excludes holidays and future dates. Scores are based on saved records. Self-reported study sessions are not independently verified.</p>
      </section>
    </div>
  );
}
