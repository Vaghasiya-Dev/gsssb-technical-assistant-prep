"use client";

import { addMonths, eachDayOfInterval, endOfMonth, format, getDay, isSameMonth, startOfMonth, subMonths } from "date-fns";
import { ArrowLeft, ArrowRight, CalendarCheck2, Check, Circle, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

type AttendanceDay = {
  date: string;
  isFuture: boolean;
  status: "PRESENT" | "PARTIAL" | "ABSENT" | "HOLIDAY" | "FUTURE" | null;
  notes: string;
  roadmapObjective: string | null;
  targetStatus: string | null;
  customTargets: Array<{ title: string; status: string }>;
};
type AttendancePayload = {
  days: AttendanceDay[];
  totals: { present: number; partial: number; absent: number; holidays: number; percentage: number };
};

const colors: Record<string, string> = {
  PRESENT: "bg-emerald-500 text-white",
  PARTIAL: "bg-amber-400 text-white",
  ABSENT: "bg-rose-400 text-white",
  HOLIDAY: "bg-slate-300 text-white",
  FUTURE: "bg-slate-50 text-slate-300",
};

export function AttendanceCalendar() {
  const [month, setMonth] = useState(startOfMonth(new Date()));
  const [payload, setPayload] = useState<AttendancePayload | null>(null);
  const [selected, setSelected] = useState<AttendanceDay | null>(null);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const monthKey = format(month, "yyyy-MM");
  const calendarDays = useMemo(() => {
    const start = startOfMonth(month);
    const end = endOfMonth(month);
    const days = eachDayOfInterval({ start, end });
    const blanks = Array.from({ length: getDay(start) }, () => null);
    return [...blanks, ...days];
  }, [month]);

  const refresh = useCallback(async () => {
    const response = await fetch(`/api/attendance?month=${monthKey}`, { cache: "no-store" });
    const data = (await response.json()) as AttendancePayload & { error?: string };
    if (!response.ok) throw new Error(data.error ?? "Could not load attendance.");
    setPayload(data);
    return data;
  }, [monthKey]);
  useEffect(() => {
    void Promise.resolve().then(refresh).catch((caught: unknown) => setError(caught instanceof Error ? caught.message : "Could not load attendance."));
  }, [refresh]);

  const updateStatus = async (status: "PRESENT" | "PARTIAL" | "ABSENT" | "HOLIDAY") => {
    if (!selected) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date: selected.date, status, notes }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Could not update attendance.");
      const updated = await refresh();
      setSelected(updated.days.find((day) => day.date === selected.date) ?? null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not update attendance.");
    } finally {
      setBusy(false);
    }
  };

  const entries = new Map((payload?.days ?? []).map((day) => [day.date, day]));
  const currentMonthRecords = payload?.days.filter((day) => day.status && day.status !== "FUTURE") ?? [];

  return (
    <div className="space-y-5">
      <div>
        <p className="eyebrow">YOUR STUDY CONSISTENCY</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950">Attendance calendar</h1>
        <p className="mt-1 text-sm text-slate-500">Future dates are never counted as absent; holidays are excluded from the percentage.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <AttendanceStat label="Attendance rate" value={`${payload?.totals.percentage ?? 0}%`} tone="indigo" />
        <AttendanceStat label="Present days" value={String(payload?.totals.present ?? 0)} tone="emerald" />
        <AttendanceStat label="Partial days" value={String(payload?.totals.partial ?? 0)} tone="amber" />
        <AttendanceStat label="Absent / holidays" value={`${payload?.totals.absent ?? 0} / ${payload?.totals.holidays ?? 0}`} tone="rose" />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(270px,.7fr)]">
        <section className="card p-4 sm:p-6">
          <div className="flex items-center justify-between">
            <button onClick={() => setMonth((value) => subMonths(value, 1))} className="button-secondary !h-9 !min-h-9 !w-9 !px-0" aria-label="Previous month"><ArrowLeft size={15} /></button>
            <h2 className="text-sm font-bold text-slate-800">{format(month, "MMMM yyyy")}</h2>
            <button onClick={() => setMonth((value) => addMonths(value, 1))} className="button-secondary !h-9 !min-h-9 !w-9 !px-0" aria-label="Next month"><ArrowRight size={15} /></button>
          </div>
          <div className="mt-5 grid grid-cols-7 gap-1">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((weekday) => (
              <div key={weekday} className="py-2 text-center text-[10px] font-semibold text-slate-400">{weekday}</div>
            ))}
            {calendarDays.map((date, index) => {
              if (!date) return <div key={`blank-${index}`} />;
              const key = format(date, "yyyy-MM-dd");
              const day = entries.get(key);
              const status = day?.status ?? (day?.isFuture ? "FUTURE" : null);
              const selectedDate = selected?.date === key;
              return (
                <button
                  key={key}
                  onClick={() => { if (day) { setSelected(day); setNotes(day.notes); setError(""); } }}
                  className={`relative mx-auto flex aspect-square w-full max-w-[48px] items-center justify-center rounded-xl text-xs font-medium transition ${status ? colors[status] : "text-slate-600 hover:bg-indigo-50 hover:text-indigo-700"} ${selectedDate ? "ring-2 ring-indigo-500 ring-offset-2" : ""} ${!isSameMonth(date, month) ? "opacity-30" : ""}`}
                  aria-label={`${format(date, "d MMMM")} ${status ?? "unmarked"}`}
                >
                  {format(date, "d")}
                  {day?.roadmapObjective && !status && <span className="absolute bottom-1 h-1 w-1 rounded-full bg-indigo-400" />}
                </button>
              );
            })}
          </div>
          <div className="mt-5 flex flex-wrap gap-x-4 gap-y-2 border-t border-slate-100 pt-4">
            <Legend color="bg-emerald-500" label="Present" />
            <Legend color="bg-amber-400" label="Partial" />
            <Legend color="bg-rose-400" label="Absent" />
            <Legend color="bg-slate-300" label="Holiday" />
            <Legend color="bg-slate-100" label="Future" />
          </div>
        </section>

        <section className="card p-5">
          <div className="flex items-center gap-2">
            <span className="rounded-xl bg-indigo-50 p-2 text-indigo-600"><CalendarCheck2 size={16} /></span>
            <div>
              <h2 className="section-title">{selected ? format(new Date(`${selected.date}T00:00:00`), "EEEE, d MMM") : "Select a date"}</h2>
              <p className="text-[11px] text-slate-400">Attendance details and targets</p>
            </div>
          </div>
          {selected ? (
            <div className="mt-4">
              {selected.roadmapObjective && (
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-[10px] font-semibold text-slate-400">ROADMAP TARGET</p>
                  <p className="mt-1 text-xs leading-5 text-slate-700">{selected.roadmapObjective}</p>
                  <p className="mt-2 text-[10px] text-slate-400">Target status: {selected.targetStatus?.toLowerCase() ?? "pending"}</p>
                </div>
              )}
              {selected.customTargets.map((target, index) => (
                <p key={`${target.title}-${index}`} className="mt-2 text-xs text-slate-600">{target.title} · {target.status.toLowerCase()}</p>
              ))}
              <label className="mt-4 block">
                <span className="mb-1.5 block text-xs font-medium text-slate-600">Private note</span>
                <textarea className="form-input min-h-20 resize-y text-xs" maxLength={5000} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="How did your study day go?" />
              </label>
              {error && <p role="alert" className="mt-3 text-xs text-rose-600">{error}</p>}
              <div className="mt-4 grid grid-cols-2 gap-2">
                <StatusButton disabled={busy || selected.isFuture} onClick={() => updateStatus("PRESENT")} color="emerald" icon={Check} label="Present" />
                <StatusButton disabled={busy || selected.isFuture} onClick={() => updateStatus("PARTIAL")} color="amber" icon={Circle} label="Partial" />
                <StatusButton disabled={busy || selected.isFuture} onClick={() => updateStatus("ABSENT")} color="rose" icon={X} label="Absent" />
                <StatusButton disabled={busy} onClick={() => updateStatus("HOLIDAY")} color="slate" icon={Circle} label="Holiday" />
              </div>
              {selected.isFuture && <p className="mt-3 text-[11px] text-slate-400">Future dates cannot be marked absent or studied.</p>}
            </div>
          ) : (
            <p className="mt-6 rounded-xl bg-slate-50 p-4 text-xs leading-5 text-slate-500">Choose any date to see its roadmap assignments and attendance record.</p>
          )}
          <p className="mt-5 border-t border-slate-100 pt-4 text-[11px] text-slate-400">
            {currentMonthRecords.length} recorded dates in this month.
          </p>
        </section>
      </div>
    </div>
  );
}

function AttendanceStat({ label, value, tone }: { label: string; value: string; tone: string }) {
  const text = tone === "indigo" ? "text-indigo-600" : tone === "emerald" ? "text-emerald-600" : tone === "amber" ? "text-amber-600" : "text-rose-600";
  return <section className="card p-4"><p className="card-title">{label}</p><p className={`mt-2 text-2xl font-bold ${text}`}>{value}</p></section>;
}

function StatusButton({
  disabled,
  onClick,
  color,
  icon: Icon,
  label,
}: {
  disabled: boolean;
  onClick: () => void;
  color: string;
  icon: typeof Check;
  label: string;
}) {
  const cls = color === "emerald" ? "text-emerald-700 hover:bg-emerald-50" : color === "amber" ? "text-amber-700 hover:bg-amber-50" : color === "rose" ? "text-rose-700 hover:bg-rose-50" : "text-slate-600 hover:bg-slate-100";
  return <button disabled={disabled} onClick={onClick} className={`button-secondary !min-h-9 ${cls}`}><Icon size={13} />{label}</button>;
}

function Legend({ color, label }: { color: string; label: string }) {
  return <span className="inline-flex items-center gap-1.5 text-[10px] text-slate-500"><span className={`h-2.5 w-2.5 rounded-full ${color}`} />{label}</span>;
}
