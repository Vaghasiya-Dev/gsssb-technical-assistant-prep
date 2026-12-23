"use client";

import { Search, UserPlus, UsersRound } from "lucide-react";
import { useEffect, useState } from "react";

type Student = {
  id: string;
  username: string;
  fullName: string;
  avatarUrl: string | null;
  bio: string | null;
  syllabusPercent: number | null;
  canRequest: boolean;
  status: "FRIENDS" | "REQUEST_SENT" | "REQUEST_RECEIVED" | "NOT_CONNECTED";
};

export function FindStudents() {
  const [query, setQuery] = useState("");
  const [students, setStudents] = useState<Student[]>([]);
  const [resultsQuery, setResultsQuery] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const value = query.trim();
    if (value.length < 2) return;
    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      setLoading(true);
      setError("");
      try {
        const response = await fetch(`/api/students?q=${encodeURIComponent(value)}`, { signal: controller.signal });
        const result = (await response.json()) as { students?: Student[]; error?: string };
        if (!response.ok) throw new Error(result.error ?? "Search failed.");
        setStudents(result.students ?? []);
        setResultsQuery(value);
      } catch (caught) {
        if (!controller.signal.aborted) setError(caught instanceof Error ? caught.message : "Search failed.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 250);
    return () => { controller.abort(); window.clearTimeout(timeout); };
  }, [query]);

  const sendRequest = async (student: Student) => {
    setBusy(student.id);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/friends", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "send", targetId: student.id }),
      });
      const result = (await response.json()) as { error?: string; message?: string };
      if (!response.ok) throw new Error(result.error ?? "Could not send request.");
      setMessage(`Request sent to ${student.fullName}.`);
      setStudents((current) => current.map((item) => item.id === student.id ? { ...item, status: "REQUEST_SENT" } : item));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not send request.");
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <p className="eyebrow">FIND YOUR STUDY COMMUNITY</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950">Find students</h1>
        <p className="mt-1 text-sm text-slate-500">Search verified students by username or full name. Private metrics are never shown here.</p>
      </div>
      <section className="card p-5">
        <label className="relative block max-w-xl">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input className="form-input pl-10" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Type at least two characters…" maxLength={60} />
        </label>
        {error && <p role="alert" className="mt-3 text-xs text-rose-600">{error}</p>}
        {message && <p role="status" className="mt-3 text-xs text-emerald-700">{message}</p>}
        <div className="mt-5">
          {query.trim().length < 2 ? (
            <div className="rounded-xl bg-slate-50 px-4 py-8 text-center"><UsersRound size={23} className="mx-auto text-slate-300" /><p className="mt-3 text-sm font-medium text-slate-600">Search the study community</p><p className="mt-1 text-xs text-slate-400">We only show profile details that members have made public.</p></div>
          ) : loading || resultsQuery !== query.trim() ? <p className="py-8 text-center text-xs text-slate-400">Searching students…</p> : students.length ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {students.map((student) => (
                <div key={student.id} className="flex items-center gap-3 rounded-xl border border-slate-100 p-4">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-sm font-bold text-indigo-700">{student.fullName.slice(0, 1).toUpperCase()}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-slate-800">{student.fullName}</p>
                    <p className="text-[10px] text-slate-400">@{student.username}</p>
                    {student.bio && <p className="mt-1 truncate text-[10px] text-slate-500">{student.bio}</p>}
                    {student.syllabusPercent !== null && <p className="mt-1 text-[10px] font-medium text-indigo-600">{student.syllabusPercent}% syllabus</p>}
                  </div>
                  {student.status === "NOT_CONNECTED" && student.canRequest ? (
                    <button disabled={busy === student.id} onClick={() => sendRequest(student)} className="button-secondary !min-h-8 !px-2.5 text-[10px]"><UserPlus size={13} /> Connect</button>
                  ) : <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-semibold text-slate-500">{statusLabel(student.status)}</span>}
                </div>
              ))}
            </div>
          ) : <p className="py-8 text-center text-xs text-slate-400">No matching students found.</p>}
        </div>
      </section>
    </div>
  );
}

function statusLabel(status: Student["status"]) {
  return status === "FRIENDS" ? "Connected" : status === "REQUEST_SENT" ? "Request sent" : status === "REQUEST_RECEIVED" ? "Request received" : "Requests closed";
}
