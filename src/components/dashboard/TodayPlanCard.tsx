"use client";

import { Check, Circle, Clock3, ExternalLink, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

type Plan = {
  date: string;
  status: "PENDING" | "PARTIAL" | "COMPLETED" | "RESCHEDULED";
  notes: string | null;
  actualMinutes: number;
  roadmap: { weekNumber: number; title: string; objective: string; plannedMinutes: number };
} | null;

export function TodayPlanCard({ plan }: { plan: Plan }) {
  const [status, setStatus] = useState(plan?.status ?? "PENDING");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const toggle = async () => {
    if (!plan) return;
    setBusy(true);
    setError("");
    const next = status === "COMPLETED" ? "PENDING" : "COMPLETED";
    try {
      const response = await fetch("/api/planner", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date: plan.date, status: next }),
      });
      const result = (await response.json()) as { error?: string; status?: typeof status };
      if (!response.ok) throw new Error(result.error ?? "Target update failed.");
      setStatus(result.status ?? next);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Target update failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card overflow-hidden">
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
        <div>
          <h2 className="section-title">Today&apos;s study plan</h2>
          <p className="mt-1 text-[11px] text-slate-400">
            {plan ? `Week ${plan.roadmap.weekNumber} · ${plan.roadmap.plannedMinutes / 60}h planned` : "From your supplied roadmap"}
          </p>
        </div>
        <Link href="/planner" className="rounded-lg p-2 text-slate-400 hover:bg-slate-50 hover:text-indigo-600" aria-label="Open planner">
          <ExternalLink size={16} />
        </Link>
      </div>
      {plan ? (
        <div className="p-5">
          <div className="flex gap-3">
            <button
              onClick={toggle}
              disabled={busy}
              aria-label={status === "COMPLETED" ? "Mark plan pending" : "Complete today's plan"}
              className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition ${status === "COMPLETED" ? "border-emerald-500 bg-emerald-500 text-white" : "border-slate-300 text-transparent hover:border-indigo-400"}`}
            >
              {status === "COMPLETED" ? <Check size={14} /> : <Circle size={12} />}
            </button>
            <div className="min-w-0 flex-1">
              <p className={`text-sm font-semibold ${status === "COMPLETED" ? "text-slate-400 line-through" : "text-slate-800"}`}>
                {plan.roadmap.objective}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                <span className="inline-flex items-center gap-1"><Clock3 size={12} />{plan.roadmap.plannedMinutes} min</span>
                <span className="rounded-full bg-slate-100 px-2 py-1">{status.replace("_", " ").toLowerCase()}</span>
              </div>
              {error && <p role="alert" className="mt-2 text-xs text-rose-600">{error}</p>}
            </div>
          </div>
          <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4">
            <span className="text-xs text-slate-400">
              {status === "COMPLETED" ? "Daily plan completed" : "Complete your required target to record attendance"}
            </span>
            {status === "COMPLETED" && <RotateCcw size={14} className="text-emerald-600" />}
          </div>
        </div>
      ) : (
        <div className="p-5">
          <p className="text-sm font-medium text-slate-700">No roadmap target is scheduled for today.</p>
          <p className="mt-1 text-xs leading-5 text-slate-400">
            The imported study calendar runs from 24 December 2026 through 31 March 2027. You can still add a personal target in the planner.
          </p>
        </div>
      )}
    </section>
  );
}
