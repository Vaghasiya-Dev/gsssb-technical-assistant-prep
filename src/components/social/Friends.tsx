"use client";

import { format } from "date-fns";
import { Check, MessageCircle, ShieldAlert, UserMinus, UsersRound, X } from "lucide-react";
import { useEffect, useState } from "react";

type Person = { id: string; username: string; fullName: string; profile?: { bio?: string | null } | null };
type FriendPayload = { friends: Person[]; sent: Array<{ id: string; user: Person; createdAt: string }>; received: Array<{ id: string; user: Person; createdAt: string }>; blocked: Person[] };
type FriendReport = {
  profile: { username: string; fullName: string; bio: string | null };
  shared: {
    syllabus: { total: number; completed: number; percent: number; partA: { completed: number; total: number }; partB: { completed: number; total: number } } | null;
    attendance: { present: number; partial: number; absent: number; percent: number; days: Array<{ date: string; status: string }> } | null;
    studyHours: number | null;
    mockTests: { count: number; average: number } | null;
    completedRevisions: number | null;
  };
};

export function Friends() {
  const [data, setData] = useState<FriendPayload>({ friends: [], sent: [], received: [], blocked: [] });
  const [selected, setSelected] = useState<Person | null>(null);
  const [report, setReport] = useState<FriendReport | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");

  const refresh = async () => {
    const response = await fetch("/api/friends", { cache: "no-store" });
    const result = (await response.json()) as FriendPayload & { error?: string };
    if (!response.ok) throw new Error(result.error ?? "Could not load connections.");
    setData(result);
  };
  useEffect(() => {
    void Promise.resolve().then(refresh).catch((caught: unknown) => setError(caught instanceof Error ? caught.message : "Could not load connections."));
  }, []);

  const action = async (payload: Record<string, string>) => {
    setBusy(payload.requestId ?? payload.targetId ?? "");
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/friends", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = (await response.json()) as { error?: string; message?: string };
      if (!response.ok) throw new Error(result.error ?? "Connection action failed.");
      setMessage(result.message ?? "Connection updated.");
      await refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Connection action failed.");
    } finally {
      setBusy("");
    }
  };

  const openReport = async (person: Person) => {
    setSelected(person);
    setReport(null);
    setError("");
    try {
      const response = await fetch(`/api/friend-report?userId=${encodeURIComponent(person.id)}`);
      const result = (await response.json()) as FriendReport & { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Shared report is unavailable.");
      setReport(result);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Shared report is unavailable.");
    }
  };

  const sendMotivation = async () => {
    if (!selected || !message.trim()) return;
    setBusy("message");
    setError("");
    try {
      const response = await fetch("/api/activity", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "motivate", targetId: selected.id, message }),
      });
      const result = (await response.json()) as { error?: string; message?: string };
      if (!response.ok) throw new Error(result.error ?? "Could not send message.");
      setMessage(result.message ?? "Message sent.");
      window.setTimeout(() => setMessage(""), 3000);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not send message.");
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <p className="eyebrow">STUDY TOGETHER</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950">Friends</h1>
        <p className="mt-1 text-sm text-slate-500">Shared progress is limited to what each friend has allowed you to see.</p>
      </div>
      {error && <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}
      {message && <p role="status" className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{message}</p>}

      <div className="grid gap-4 xl:grid-cols-2">
        <section className="card p-5">
          <div className="flex items-center gap-2"><span className="rounded-lg bg-indigo-50 p-2 text-indigo-600"><UsersRound size={15} /></span><h2 className="section-title">Your friends</h2><span className="ml-auto text-[11px] text-slate-400">{data.friends.length} connected</span></div>
          {data.friends.length ? (
            <div className="mt-3 divide-y divide-slate-100">
              {data.friends.map((friend) => (
                <div key={friend.id} className="flex items-center gap-3 py-3">
                  <Avatar name={friend.fullName} />
                  <button onClick={() => openReport(friend)} className="min-w-0 flex-1 text-left">
                    <span className="block truncate text-xs font-semibold text-slate-800">{friend.fullName}</span>
                    <span className="block text-[10px] text-slate-400">@{friend.username}</span>
                  </button>
                  <button onClick={() => void action({ action: "remove", targetId: friend.id })} disabled={busy === friend.id} className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600" title="Remove friend" aria-label="Remove friend"><UserMinus size={15} /></button>
                  <button onClick={() => void action({ action: "block", targetId: friend.id })} disabled={busy === friend.id} className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600" title="Block" aria-label="Block friend"><ShieldAlert size={15} /></button>
                </div>
              ))}
            </div>
          ) : <EmptyState text="Find students by username or name to start connecting." />}
        </section>

        <section className="card p-5">
          <div className="flex items-center gap-2"><span className="rounded-lg bg-amber-50 p-2 text-amber-600"><Check size={15} /></span><h2 className="section-title">Incoming requests</h2><span className="ml-auto text-[11px] text-slate-400">{data.received.length} pending</span></div>
          {data.received.length ? (
            <div className="mt-3 divide-y divide-slate-100">
              {data.received.map((request) => (
                <div key={request.id} className="flex items-center gap-3 py-3">
                  <Avatar name={request.user.fullName} />
                  <div className="min-w-0 flex-1"><p className="truncate text-xs font-semibold text-slate-800">{request.user.fullName}</p><p className="text-[10px] text-slate-400">@{request.user.username} · {format(new Date(request.createdAt), "d MMM")}</p></div>
                  <button onClick={() => void action({ action: "accept", requestId: request.id })} disabled={busy === request.id} className="button-primary !min-h-8 !px-3 text-[10px]"><Check size={13} /> Accept</button>
                  <button onClick={() => void action({ action: "reject", requestId: request.id })} disabled={busy === request.id} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100" aria-label="Decline request"><X size={15} /></button>
                </div>
              ))}
            </div>
          ) : <EmptyState text="New connection requests will appear here." />}
          <div className="mt-5 border-t border-slate-100 pt-4">
            <h3 className="text-xs font-semibold text-slate-700">Outgoing requests</h3>
            {data.sent.length ? data.sent.map((request) => (
              <div key={request.id} className="mt-2 flex items-center gap-2 text-xs">
                <span className="flex-1 text-slate-600">{request.user.fullName} <span className="text-slate-400">@{request.user.username}</span></span>
                <button onClick={() => void action({ action: "cancel", requestId: request.id })} disabled={busy === request.id} className="text-[10px] font-semibold text-slate-500 hover:text-rose-600">Cancel</button>
              </div>
            )) : <p className="mt-2 text-[11px] text-slate-400">No outgoing requests.</p>}
          </div>
        </section>
      </div>

      {selected && (
        <section className="card p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-3"><Avatar name={selected.fullName} size="large" /><div><h2 className="section-title">{selected.fullName}</h2><p className="mt-1 text-xs text-slate-400">@{selected.username}{selected.profile?.bio ? ` · ${selected.profile.bio}` : ""}</p></div></div>
            <button onClick={() => { setSelected(null); setReport(null); }} className="button-secondary !min-h-8">Close</button>
          </div>
          {report ? (
            <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {report.shared.syllabus && <ShareCard label="Syllabus progress" value={`${report.shared.syllabus.percent}%`} detail={`${report.shared.syllabus.completed}/${report.shared.syllabus.total} nodes`} />}
              {report.shared.attendance && <ShareCard label="Attendance" value={`${report.shared.attendance.percent}%`} detail={`${report.shared.attendance.present} present days`} />}
              {report.shared.studyHours !== null && <ShareCard label="Study hours" value={`${report.shared.studyHours}h`} detail="Completed sessions" />}
              {report.shared.mockTests && <ShareCard label="Mock average" value={`${report.shared.mockTests.average}/210`} detail={`${report.shared.mockTests.count} tests`} />}
              {report.shared.completedRevisions !== null && <ShareCard label="Revisions" value={String(report.shared.completedRevisions)} detail="Completed revision sessions" />}
              {!report.shared.syllabus && !report.shared.attendance && report.shared.studyHours === null && !report.shared.mockTests && <p className="text-xs text-slate-500">This friend has not shared study metrics with you.</p>}
            </div>
          ) : <p className="mt-5 text-xs text-slate-400">Loading permitted friend report…</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            <input className="form-input max-w-md" value={message} onChange={(event) => setMessage(event.target.value)} maxLength={300} placeholder="Send a short motivational message" />
            <button onClick={sendMotivation} disabled={busy === "message" || !message.trim()} className="button-secondary"><MessageCircle size={14} /> Send motivation</button>
          </div>
        </section>
      )}

      {data.blocked.length > 0 && (
        <section className="card p-5"><h2 className="section-title">Blocked accounts</h2><div className="mt-3 flex flex-wrap gap-2">{data.blocked.map((person) => <button key={person.id} onClick={() => void action({ action: "unblock", targetId: person.id })} className="button-secondary text-xs">Unblock @{person.username}</button>)}</div></section>
      )}
    </div>
  );
}

function Avatar({ name, size }: { name: string; size?: "large" }) {
  return <span className={`flex shrink-0 items-center justify-center rounded-full bg-indigo-100 font-bold text-indigo-700 ${size === "large" ? "h-11 w-11 text-sm" : "h-9 w-9 text-xs"}`}>{name.slice(0, 1).toUpperCase()}</span>;
}
function EmptyState({ text }: { text: string }) {
  return <p className="mt-4 rounded-xl bg-slate-50 p-4 text-xs leading-5 text-slate-400">{text}</p>;
}
function ShareCard({ label, value, detail }: { label: string; value: string; detail: string }) {
  return <div className="rounded-xl border border-slate-100 p-4"><p className="card-title">{label}</p><p className="mt-2 text-xl font-bold text-slate-900">{value}</p><p className="mt-1 text-[10px] text-slate-400">{detail}</p></div>;
}
