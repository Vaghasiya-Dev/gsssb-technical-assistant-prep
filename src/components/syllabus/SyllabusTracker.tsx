"use client";

import {
  Check,
  ChevronDown,
  ChevronRight,
  Circle,
  FileText,
  Search,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

type SyllabusItem = {
  id: string;
  title: string;
  type: "PART" | "TOPIC" | "SUBTOPIC" | "DETAIL";
  part: "PART_A" | "PART_B";
  status: "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED" | "NEEDS_REVISION";
  completionPercentage: number;
  difficulty: number | null;
  priority: number;
  notes: string;
  revisionCount: number;
  practiceScore: number | null;
  children: SyllabusItem[];
};

export function SyllabusTracker() {
  const [parts, setParts] = useState<SyllabusItem[]>([]);
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);

  const refresh = async () => {
    const response = await fetch("/api/syllabus", { cache: "no-store" });
    const data = (await response.json()) as { parts?: SyllabusItem[]; error?: string };
    if (!response.ok) throw new Error(data.error ?? "Could not load syllabus.");
    setParts(data.parts ?? []);
    setExpanded((current) => new Set([...current, ...(data.parts ?? []).map((part) => part.id)]));
    setLoaded(true);
  };

  useEffect(() => {
    void Promise.resolve().then(refresh).catch((caught: unknown) => {
      setError(caught instanceof Error ? caught.message : "Could not load syllabus.");
      setLoaded(true);
    });
  }, []);

  const counts = useMemo(() => {
    const result = {
      total: 0,
      completed: 0,
      partA: { total: 0, completed: 0 },
      partB: { total: 0, completed: 0 },
    };
    const walk = (item: SyllabusItem) => {
      if (item.type !== "PART") {
        result.total += 1;
        if (item.part === "PART_A") result.partA.total += 1;
        else result.partB.total += 1;
        if (item.completionPercentage === 100) {
          result.completed += 1;
          if (item.part === "PART_A") result.partA.completed += 1;
          else result.partB.completed += 1;
        }
      }
      item.children.forEach(walk);
    };
    parts.forEach(walk);
    return result;
  }, [parts]);

  const normalizedQuery = query.trim().toLowerCase();
  const visible = (item: SyllabusItem): boolean =>
    !normalizedQuery ||
    item.title.toLowerCase().includes(normalizedQuery) ||
    item.children.some(visible);

  const saveItem = async (
    item: SyllabusItem,
    patch: { status?: SyllabusItem["status"]; notes?: string },
  ) => {
    setBusy(item.id);
    setError("");
    try {
      const response = await fetch("/api/syllabus", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nodeId: item.id, ...patch }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Could not update syllabus item.");
      await refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not update syllabus item.");
    } finally {
      setBusy(null);
    }
  };

  const renderNode = (item: SyllabusItem, depth: number): React.ReactNode => {
    if (!visible(item)) return null;
    const isOpen = expanded.has(item.id) || Boolean(normalizedQuery);
    const isPart = item.type === "PART";
    const isComplete = item.completionPercentage === 100;
    const percent = item.completionPercentage;
    return (
      <div key={item.id}>
        <div
          className={`group flex items-start gap-2 rounded-xl py-2.5 pr-2 transition hover:bg-slate-50 ${isPart ? "mt-2 border-b border-slate-100 px-2 pb-3 pt-4" : ""}`}
          style={{ paddingLeft: isPart ? 8 : 10 + depth * 20 }}
        >
          <button
            type="button"
            className="mt-0.5 shrink-0 rounded p-0.5 text-slate-400 hover:text-slate-700"
            onClick={() =>
              setExpanded((current) => {
                const next = new Set(current);
                if (next.has(item.id)) next.delete(item.id);
                else next.add(item.id);
                return next;
              })
            }
            aria-label={isOpen ? "Collapse" : "Expand"}
          >
            {item.children.length ? (
              isOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />
            ) : <span className="block h-[15px] w-[15px]" />}
          </button>
          {!isPart && (
            <button
              type="button"
              onClick={() =>
                saveItem(item, {
                  status: isComplete ? "NOT_STARTED" : "COMPLETED",
                })
              }
              disabled={busy === item.id}
              className={`mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border ${isComplete ? "border-emerald-500 bg-emerald-500 text-white" : "border-slate-300 text-transparent hover:border-indigo-400"}`}
              aria-label={isComplete ? `Unmark ${item.title}` : `Complete ${item.title}`}
            >
              {isComplete ? <Check size={12} /> : <Circle size={10} />}
            </button>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className={`${isPart ? "text-sm font-bold text-slate-900" : item.type === "TOPIC" ? "text-[13px] font-semibold text-slate-800" : "text-xs text-slate-700"}`}>
                {item.title}
              </span>
              {isPart ? (
                <span className="text-[10px] text-slate-400">{item.part === "PART_A" ? "90 marks" : "120 marks"}</span>
              ) : (
                <span className={`status-pill px-2 py-0.5 ${isComplete ? "bg-emerald-50 text-emerald-700" : item.status === "NEEDS_REVISION" ? "bg-amber-50 text-amber-700" : "bg-slate-100 text-slate-500"}`}>
                  {percent}%{item.status === "NEEDS_REVISION" ? " · review" : ""}
                </span>
              )}
              {item.revisionCount > 0 && !isPart && (
                <span className="text-[10px] text-slate-400">{item.revisionCount} revisions</span>
              )}
            </div>
            {!isPart && item.children.length > 0 && (
              <div className="mt-1.5 h-1 max-w-[190px] overflow-hidden rounded-full bg-slate-100">
                <div className="h-full rounded-full bg-indigo-400" style={{ width: `${percent}%` }} />
              </div>
            )}
            {!isPart && isOpen && (
              <NoteEditor
                key={`${item.id}-${item.notes}`}
                initialNote={item.notes}
                busy={busy === item.id}
                onSave={(notes) => saveItem(item, { notes })}
              />
            )}
          </div>
          {!isPart && (
            <button
              type="button"
              className="mt-0.5 rounded-lg p-1.5 text-slate-300 opacity-0 transition hover:bg-indigo-50 hover:text-indigo-600 group-hover:opacity-100"
              onClick={() => setExpanded((current) => new Set(current).add(item.id))}
              aria-label={`Add note to ${item.title}`}
            >
              <FileText size={14} />
            </button>
          )}
        </div>
        {isOpen && item.children.map((child) => renderNode(child, isPart ? 0 : depth + 1))}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="eyebrow">536 TRACKABLE NODES</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950">Complete syllabus</h1>
          <p className="mt-1 text-sm text-slate-500">Expand each part and mark a topic complete when you can explain it confidently.</p>
        </div>
        <label className="relative block w-full sm:max-w-xs">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input className="form-input pl-9" placeholder="Search any syllabus item…" value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Overall completion" value={`${counts.total ? Math.round((counts.completed / counts.total) * 100) : 0}%`} sub={`${counts.completed} of ${counts.total} nodes`} />
        <StatCard label="Part A · 90 marks" value={`${counts.partA.total ? Math.round((counts.partA.completed / counts.partA.total) * 100) : 0}%`} sub={`${counts.partA.completed} of ${counts.partA.total} nodes`} />
        <StatCard label="Part B · 120 marks" value={`${counts.partB.total ? Math.round((counts.partB.completed / counts.partB.total) * 100) : 0}%`} sub={`${counts.partB.completed} of ${counts.partB.total} nodes`} />
      </div>

      {error && <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}
      <section className="card overflow-hidden p-3 sm:p-5">
        {!loaded ? (
          <p className="p-5 text-sm text-slate-400">Loading your syllabus…</p>
        ) : parts.length ? (
          parts.map((part) => renderNode(part, 0))
        ) : (
          <p className="p-5 text-sm text-slate-500">Syllabus data is not seeded yet. Run the database setup and seed steps in the README.</p>
        )}
      </section>
    </div>
  );
}

function NoteEditor({
  initialNote,
  busy,
  onSave,
}: {
  initialNote: string;
  busy: boolean;
  onSave: (note: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState(initialNote);
  return (
    <div className="mt-2">
      <button type="button" className="text-[10px] font-medium text-indigo-600 hover:text-indigo-800" onClick={() => setOpen(!open)}>
        {open ? "Hide personal note" : note ? "Edit personal note" : "Add personal note"}
      </button>
      {open && (
        <div className="mt-2 flex max-w-xl flex-col gap-2 sm:flex-row">
          <textarea className="form-input min-h-16 resize-y text-xs" value={note} maxLength={5000} onChange={(event) => setNote(event.target.value)} placeholder="Keep a private note about this topic…" />
          <button type="button" disabled={busy} onClick={() => onSave(note)} className="button-secondary self-start">Save note</button>
        </div>
      )}
    </div>
  );
}

function StatCard({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="card p-4">
      <p className="card-title">{label}</p>
      <p className="mt-2 text-2xl font-bold text-slate-900">{value}</p>
      <p className="mt-1 text-[11px] text-slate-400">{sub}</p>
    </div>
  );
}
