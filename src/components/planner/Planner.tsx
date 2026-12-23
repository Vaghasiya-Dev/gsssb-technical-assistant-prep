"use client";

import { addDays, format, parseISO } from "date-fns";
import { ArrowLeft, ArrowRight, Check, Circle, Clock3, Plus, RotateCcw, Trash2 } from "lucide-react";
import { FormEvent, useEffect, useMemo, useState } from "react";

type RoadmapDay = {
  date: string;
  weekNumber: number;
  title: string;
  objective: string;
  plannedMinutes: number;
  status: "PENDING" | "PARTIAL" | "COMPLETED" | "RESCHEDULED";
  topics: Array<{ node: { id: string; title: string; type: string } }>;
  rescheduledTo?: string | null;
};
type CustomTarget = {
  id: string;
  title: string;
  scheduledDate: string;
  originalDate: string | null;
  status: "PENDING" | "PARTIAL" | "COMPLETED" | "RESCHEDULED";
  plannedMinutes: number;
  notes: string | null;
};

export function Planner() {
  const todayKey = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
  const [selectedDate, setSelectedDate] = useState(todayKey);
  const [days, setDays] = useState<RoadmapDay[]>([]);
  const [customTargets, setCustomTargets] = useState<CustomTarget[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [title, setTitle] = useState("");
  const [plannedMinutes, setPlannedMinutes] = useState(30);
  const [rescheduleDate, setRescheduleDate] = useState("");

  const refresh = async () => {
    const response = await fetch("/api/planner?from=2026-12-24&to=2027-03-31", { cache: "no-store" });
    const data = (await response.json()) as { roadmapDays?: RoadmapDay[]; customTargets?: CustomTarget[]; error?: string };
    if (!response.ok) throw new Error(data.error ?? "Could not load planner.");
    setDays(data.roadmapDays ?? []);
    setCustomTargets(data.customTargets ?? []);
    setLoading(false);
  };
  useEffect(() => {
    void Promise.resolve().then(refresh).catch((caught: unknown) => {
      setError(caught instanceof Error ? caught.message : "Could not load planner.");
      setLoading(false);
    });
  }, []);

  const selectedDay = days.find((day) => day.date === selectedDate);
  const targets = customTargets.filter((target) => target.scheduledDate === selectedDate);
  const dateLabel = format(parseISO(`${selectedDate}T00:00:00`), "EEEE, d MMMM yyyy");
  const sortedDays = useMemo(() => days, [days]);
  const updateRoadmap = async (status: RoadmapDay["status"]) => {
    if (!selectedDay) return;
    setBusy("roadmap");
    setError("");
    try {
      const response = await fetch("/api/planner", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date: selectedDate, status }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Could not update target.");
      await refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not update target.");
    } finally {
      setBusy("");
    }
  };

  const addTarget = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!title.trim()) return;
    setBusy("create");
    setError("");
    try {
      const response = await fetch("/api/planner", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, scheduledDate: selectedDate, plannedMinutes }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Could not add target.");
      setTitle("");
      await refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not add target.");
    } finally {
      setBusy("");
    }
  };

  const updateCustom = async (target: CustomTarget, status: CustomTarget["status"], newDate?: string) => {
    setBusy(target.id);
    setError("");
    try {
      const response = await fetch("/api/planner", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: target.scheduledDate,
          status,
          customTargetId: target.id,
          rescheduledTo: newDate,
        }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Could not update target.");
      await refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not update target.");
    } finally {
      setBusy("");
    }
  };

  const deleteCustom = async (target: CustomTarget) => {
    setBusy(target.id);
    try {
      const response = await fetch("/api/planner", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ customTargetId: target.id }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Could not delete target.");
      await refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not delete target.");
    } finally {
      setBusy("");
    }
  };

  const goDay = (direction: -1 | 1) => {
    const next = format(addDays(parseISO(`${selectedDate}T00:00:00`), direction), "yyyy-MM-dd");
    setSelectedDate(next);
  };

  return (
    <div className="space-y-5">
      <div>
        <p className="eyebrow">98-DAY ROADMAP</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950">Daily planner</h1>
        <p className="mt-1 text-sm text-slate-500">The imported roadmap stays unchanged; personal targets and rescheduling are tracked separately.</p>
      </div>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(280px,.8fr)]">
        <section className="card min-w-0 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[11px] text-slate-400">SELECTED DAY</p>
              <h2 className="mt-1 text-lg font-bold text-slate-900">{dateLabel}</h2>
            </div>
            <div className="flex items-center gap-2">
              <button onClick={() => goDay(-1)} className="button-secondary !h-9 !min-h-9 !w-9 !px-0" aria-label="Previous day"><ArrowLeft size={15} /></button>
              <input aria-label="Choose date" type="date" className="form-input !min-h-9 !w-auto !py-1 text-xs" value={selectedDate} onChange={(event) => setSelectedDate(event.target.value)} />
              <button onClick={() => goDay(1)} className="button-secondary !h-9 !min-h-9 !w-9 !px-0" aria-label="Next day"><ArrowRight size={15} /></button>
            </div>
          </div>
          {error && <p role="alert" className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</p>}
          {loading ? (
            <p className="py-12 text-center text-sm text-slate-400">Loading your study plan…</p>
          ) : selectedDay ? (
            <div className="mt-5 rounded-2xl border border-indigo-100 bg-indigo-50/40 p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-indigo-700">Week {selectedDay.weekNumber}</span>
                <span className="inline-flex items-center gap-1 text-[11px] text-slate-500"><Clock3 size={12} />{selectedDay.plannedMinutes} min planned</span>
              </div>
              <p className="mt-4 whitespace-pre-line text-sm leading-7 text-slate-800">{selectedDay.objective}</p>
              {selectedDay.topics.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {selectedDay.topics.map(({ node }) => <span key={node.id} className="rounded-full border border-indigo-100 bg-white px-2.5 py-1 text-[10px] text-indigo-700">{node.title}</span>)}
                </div>
              )}
              <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-indigo-100 pt-4">
                <button onClick={() => updateRoadmap(selectedDay.status === "COMPLETED" ? "PENDING" : "COMPLETED")} disabled={busy === "roadmap" || selectedDate > todayKey} className="button-primary !min-h-9 text-xs">
                  {selectedDay.status === "COMPLETED" ? <><RotateCcw size={14} /> Reopen target</> : <><Check size={14} /> Mark complete</>}
                </button>
                <button onClick={() => updateRoadmap("PARTIAL")} disabled={busy === "roadmap" || selectedDate > todayKey} className="button-secondary !min-h-9 text-xs">Mark partial</button>
                {selectedDay.status === "RESCHEDULED" && <span className="status-pill bg-amber-50 text-amber-700">Rescheduled · original date retained</span>}
                <span className="status-pill bg-white text-slate-500">{selectedDay.status.toLowerCase()}</span>
              </div>
            </div>
          ) : (
            <div className="mt-5 rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 px-5 py-10 text-center">
              <p className="text-sm font-semibold text-slate-700">No supplied roadmap item on this date.</p>
              <p className="mx-auto mt-1 max-w-md text-xs leading-5 text-slate-400">The official study plan covers 24 December 2026 through 31 March 2027. Add personal targets for any other date.</p>
            </div>
          )}

          <div className="mt-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="section-title">Your additional targets</h3>
              <span className="text-[11px] text-slate-400">{targets.length} for this day</span>
            </div>
            {targets.length ? (
              <div className="divide-y divide-slate-100">
                {targets.map((target) => (
                  <div key={target.id} className="flex flex-wrap items-center gap-2 py-3">
                    <button
                      disabled={busy === target.id || selectedDate > todayKey}
                      onClick={() => updateCustom(target, target.status === "COMPLETED" ? "PENDING" : "COMPLETED")}
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${target.status === "COMPLETED" ? "border-emerald-500 bg-emerald-500 text-white" : "border-slate-300 text-transparent"}`}
                      aria-label={`Toggle ${target.title}`}
                    >
                      {target.status === "COMPLETED" ? <Check size={12} /> : <Circle size={10} />}
                    </button>
                    <span className={`min-w-[140px] flex-1 text-sm ${target.status === "COMPLETED" ? "text-slate-400 line-through" : "text-slate-700"}`}>{target.title}</span>
                    <span className="text-[10px] text-slate-400">{target.plannedMinutes} min</span>
                    {target.originalDate && <span className="text-[10px] text-amber-600">From {target.originalDate}</span>}
                    <input type="date" min={todayKey} value={rescheduleDate} onChange={(event) => setRescheduleDate(event.target.value)} className="form-input !min-h-8 !w-auto !py-1 text-[10px]" aria-label="Reschedule date" />
                    <button disabled={!rescheduleDate || busy === target.id} onClick={() => updateCustom(target, "RESCHEDULED", rescheduleDate)} className="button-secondary !min-h-8 !px-2.5 text-[10px]">Move</button>
                    <button disabled={busy === target.id} onClick={() => deleteCustom(target)} className="rounded-lg p-1.5 text-slate-300 hover:bg-rose-50 hover:text-rose-600" aria-label={`Delete ${target.title}`}><Trash2 size={14} /></button>
                  </div>
                ))}
              </div>
            ) : <p className="rounded-xl bg-slate-50 px-4 py-4 text-xs text-slate-400">No personal targets added for this date.</p>}
          </div>
        </section>

        <aside className="space-y-4">
          <section className="card p-5">
            <h2 className="section-title">Add a personal target</h2>
            <p className="mt-1 text-xs leading-5 text-slate-400">This is separate from the imported roadmap and can be edited or moved later.</p>
            <form className="mt-4 space-y-3" onSubmit={addTarget}>
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-slate-600">Target</span>
                <input className="form-input" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={300} required placeholder="e.g. Review yesterday's notes" />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-slate-600">Planned minutes</span>
                <input className="form-input" type="number" min={5} max={1440} value={plannedMinutes} onChange={(event) => setPlannedMinutes(Number(event.target.value))} />
              </label>
              <button type="submit" className="button-primary w-full" disabled={busy === "create"}><Plus size={15} /> Add target</button>
            </form>
          </section>
          <section className="card p-5">
            <h2 className="section-title">Roadmap quick jump</h2>
            <p className="mt-1 text-xs text-slate-400">Browse all 98 scheduled days.</p>
            <select className="form-input mt-3" value={selectedDate} onChange={(event) => setSelectedDate(event.target.value)}>
              {sortedDays.map((day) => <option key={day.date} value={day.date}>{format(parseISO(`${day.date}T00:00:00`), "d MMM")} · Week {day.weekNumber}</option>)}
            </select>
          </section>
        </aside>
      </div>
    </div>
  );
}
