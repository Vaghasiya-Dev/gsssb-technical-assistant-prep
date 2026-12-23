"use client";

import { format, parseISO } from "date-fns";
import { CalendarClock, Check, Clock3, RotateCcw } from "lucide-react";
import { useEffect, useState } from "react";

type RevisionItem = {
  id: string;
  scheduledFor: string;
  intervalDays: number;
  node: { id: string; title: string; part: "PART_A" | "PART_B"; type: string };
};
type RevisionPayload = { due: RevisionItem[]; upcoming: RevisionItem[]; completed: Array<{ id: string; nodeId: string; completedAt: string; notes: string | null; practiceScore: number | null }> };

export function RevisionQueue() {
  const [data, setData] = useState<RevisionPayload>({ due: [], upcoming: [], completed: [] });
  const [scores, setScores] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [reschedule, setReschedule] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");

  const refresh = async () => {
    const response = await fetch("/api/revisions", { cache: "no-store" });
    const result = (await response.json()) as RevisionPayload & { error?: string };
    if (!response.ok) throw new Error(result.error ?? "Could not load revisions.");
    setData(result);
  };
  useEffect(() => {
    void Promise.resolve().then(refresh).catch((caught: unknown) => setError(caught instanceof Error ? caught.message : "Could not load revisions."));
  }, []);

  const action = async (item: RevisionItem, kind: "complete" | "reschedule") => {
    setBusy(item.id);
    setError("");
    try {
      const response = await fetch("/api/revisions", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          revisionId: item.id,
          action: kind,
          notes: notes[item.id] ?? "",
          practiceScore: scores[item.id] === "" ? undefined : Number(scores[item.id]),
          scheduledFor: reschedule[item.id],
        }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Could not update revision.");
      await refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not update revision.");
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <p className="eyebrow">SPACED REPETITION</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950">Revision queue</h1>
        <p className="mt-1 text-sm text-slate-500">Completion schedules revisions after 1, 7, and 30 days. Scores below 60% add short follow-up reviews.</p>
      </div>
      {error && <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}
      <div className="grid gap-4 xl:grid-cols-2">
        <RevisionList
          title="Due today or overdue"
          icon={CalendarClock}
          items={data.due}
          empty="No revisions are due. Your next reviews will appear here."
          scores={scores}
          notes={notes}
          reschedule={reschedule}
          busy={busy}
          setScore={(id, value) => setScores((current) => ({ ...current, [id]: value }))}
          setNote={(id, value) => setNotes((current) => ({ ...current, [id]: value }))}
          setReschedule={(id, value) => setReschedule((current) => ({ ...current, [id]: value }))}
          action={action}
        />
        <RevisionList
          title="Upcoming · next 30 days"
          icon={Clock3}
          items={data.upcoming}
          empty="No upcoming revisions in the next 30 days."
          scores={scores}
          notes={notes}
          reschedule={reschedule}
          busy={busy}
          setScore={(id, value) => setScores((current) => ({ ...current, [id]: value }))}
          setNote={(id, value) => setNotes((current) => ({ ...current, [id]: value }))}
          setReschedule={(id, value) => setReschedule((current) => ({ ...current, [id]: value }))}
          action={action}
        />
      </div>
      <section className="card p-5">
        <div className="flex items-center gap-2"><span className="rounded-lg bg-emerald-50 p-2 text-emerald-600"><Check size={15} /></span><h2 className="section-title">Revision history</h2></div>
        {data.completed.length ? (
          <div className="mt-3 divide-y divide-slate-100">
            {data.completed.map((entry) => (
              <div key={entry.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-xs">
                <span className="text-slate-700">{entry.notes || "Revision completed"}</span>
                <span className="text-slate-400">{format(new Date(entry.completedAt), "d MMM yyyy")}{entry.practiceScore !== null ? ` · ${entry.practiceScore}%` : ""}</span>
              </div>
            ))}
          </div>
        ) : <p className="mt-3 text-xs text-slate-400">Completed revision sessions will be recorded here.</p>}
      </section>
    </div>
  );
}

function RevisionList({
  title,
  icon: Icon,
  items,
  empty,
  scores,
  notes,
  reschedule,
  busy,
  setScore,
  setNote,
  setReschedule,
  action,
}: {
  title: string;
  icon: typeof Clock3;
  items: RevisionItem[];
  empty: string;
  scores: Record<string, string>;
  notes: Record<string, string>;
  reschedule: Record<string, string>;
  busy: string;
  setScore: (id: string, value: string) => void;
  setNote: (id: string, value: string) => void;
  setReschedule: (id: string, value: string) => void;
  action: (item: RevisionItem, kind: "complete" | "reschedule") => void;
}) {
  return (
    <section className="card p-5">
      <div className="flex items-center gap-2"><span className="rounded-lg bg-indigo-50 p-2 text-indigo-600"><Icon size={15} /></span><h2 className="section-title">{title}</h2><span className="ml-auto rounded-full bg-slate-100 px-2 py-0.5 text-[10px] text-slate-500">{items.length}</span></div>
      {items.length ? (
        <div className="mt-3 space-y-3">
          {items.map((item) => (
            <div key={item.id} className="rounded-xl border border-slate-100 p-3.5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-slate-800">{item.node.title}</p>
                  <p className="mt-1 text-[10px] text-slate-400">{item.node.part.replace("_", " ")} · Revision {item.intervalDays}</p>
                </div>
                <span className="shrink-0 rounded-full bg-slate-50 px-2 py-1 text-[10px] text-slate-500">{format(parseISO(`${item.scheduledFor.slice(0, 10)}T00:00:00`), "d MMM")}</span>
              </div>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                <input className="form-input !min-h-9 text-xs" placeholder="Score (%) optional" type="number" min={0} max={100} value={scores[item.id] ?? ""} onChange={(event) => setScore(item.id, event.target.value)} />
                <input className="form-input !min-h-9 text-xs" placeholder="Revision note (private)" value={notes[item.id] ?? ""} maxLength={5000} onChange={(event) => setNote(item.id, event.target.value)} />
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <button disabled={busy === item.id} onClick={() => action(item, "complete")} className="button-primary !min-h-8 !px-3 text-[11px]"><Check size={13} /> Complete</button>
                <input className="form-input !min-h-8 !w-auto !py-1 text-[10px]" type="date" value={reschedule[item.id] ?? ""} onChange={(event) => setReschedule(item.id, event.target.value)} />
                <button disabled={busy === item.id || !reschedule[item.id]} onClick={() => action(item, "reschedule")} className="button-secondary !min-h-8 !px-2.5 text-[10px]"><RotateCcw size={12} /> Reschedule</button>
              </div>
            </div>
          ))}
        </div>
      ) : <p className="mt-4 rounded-xl bg-slate-50 p-4 text-xs leading-5 text-slate-400">{empty}</p>}
    </section>
  );
}
