"use client";

import { format } from "date-fns";
import { Check, Flag, Plus, Sparkles, X } from "lucide-react";
import { FormEvent, useEffect, useState } from "react";

type Friend = { id: string; fullName: string; username: string };
type Participant = { userId: string; username: string; fullName: string; status: string; value: number };
type Challenge = {
  id: string;
  title: string;
  description: string | null;
  metric: string;
  targetValue: number;
  startsAt: string;
  endsAt: string;
  participationStatus: string;
  currentValue: number;
  creator: { username: string; fullName: string };
  leaderboard: Participant[];
};
type PageData = { challenges: Challenge[] };
type FriendsData = { friends: Friend[] };

const metrics = [
  ["STUDY_MINUTES", "Study minutes"],
  ["COMPLETED_SUBTOPICS", "Completed subtopics"],
  ["STUDY_DAYS", "Study days"],
  ["REVISIONS", "Revision sessions"],
  ["TARGETS", "Completed targets"],
];

export function Challenges() {
  const [data, setData] = useState<PageData>({ challenges: [] });
  const [friends, setFriends] = useState<Friend[]>([]);
  const [selectedFriends, setSelectedFriends] = useState<string[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

  const refresh = async () => {
    const [challengeResponse, friendResponse] = await Promise.all([
      fetch("/api/challenges", { cache: "no-store" }),
      fetch("/api/friends", { cache: "no-store" }),
    ]);
    const challenges = (await challengeResponse.json()) as PageData & { error?: string };
    const friendList = (await friendResponse.json()) as FriendsData & { error?: string };
    if (!challengeResponse.ok) throw new Error(challenges.error ?? "Could not load challenges.");
    if (!friendResponse.ok) throw new Error(friendList.error ?? "Could not load friends.");
    setData(challenges);
    setFriends(friendList.friends);
  };
  useEffect(() => {
    void Promise.resolve().then(refresh).catch((caught: unknown) => setError(caught instanceof Error ? caught.message : "Could not load challenges."));
  }, []);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy("create");
    setError("");
    const form = new FormData(event.currentTarget);
    const payload = {
      action: "create",
      title: String(form.get("title") ?? ""),
      description: String(form.get("description") ?? ""),
      metric: String(form.get("metric") ?? "STUDY_MINUTES"),
      targetValue: Number(form.get("targetValue")),
      startsAt: String(form.get("startsAt") ?? ""),
      endsAt: String(form.get("endsAt") ?? ""),
      friendIds: selectedFriends,
    };
    try {
      const response = await fetch("/api/challenges", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Could not create challenge.");
      setShowForm(false);
      setSelectedFriends([]);
      await refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not create challenge.");
    } finally {
      setBusy("");
    }
  };

  const respond = async (challengeId: string, accept: boolean) => {
    setBusy(challengeId);
    setError("");
    try {
      const response = await fetch("/api/challenges", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "respond", challengeId, accept }) });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Could not respond to invitation.");
      await refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not respond to invitation.");
    } finally {
      setBusy("");
    }
  };

  const toggleFriend = (id: string) => setSelectedFriends((current) => current.includes(id) ? current.filter((value) => value !== id) : [...current, id]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div><p className="eyebrow">ACCOUNTABILITY, NOT PRESSURE</p><h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950">Study challenges</h1><p className="mt-1 text-sm text-slate-500">Progress is calculated from each participant&apos;s saved study records.</p></div>
        <button onClick={() => setShowForm((value) => !value)} className="button-primary self-start"><Plus size={15} /> Create challenge</button>
      </div>
      {error && <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}
      {showForm && (
        <section className="card p-5">
          <h2 className="section-title">Set a friendly goal</h2>
          <form onSubmit={submit} className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <Field label="Challenge name" name="title" placeholder="20 focused hours this week" required />
            <label><span className="form-label">Measure progress by</span><select className="form-input" name="metric">{metrics.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
            <Field label="Goal value" name="targetValue" type="number" min="1" defaultValue="20" required />
            <Field label="Starts" name="startsAt" type="date" defaultValue={today} required />
            <Field label="Ends" name="endsAt" type="date" defaultValue={format(new Date(`${today}T00:00:00`), "yyyy-MM-dd")} required />
            <Field label="Short description" name="description" placeholder="Optional" />
            <fieldset className="sm:col-span-2 xl:col-span-3">
              <legend className="form-label">Invite friends (optional)</legend>
              {friends.length ? <div className="mt-2 flex flex-wrap gap-2">{friends.map((friend) => <label key={friend.id} className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-xs ${selectedFriends.includes(friend.id) ? "border-indigo-300 bg-indigo-50 text-indigo-700" : "border-slate-200 text-slate-600"}`}><input className="accent-indigo-600" type="checkbox" checked={selectedFriends.includes(friend.id)} onChange={() => toggleFriend(friend.id)} />{friend.fullName}</label>)}</div> : <p className="mt-2 text-xs text-slate-400">Connect with friends before inviting them.</p>}
            </fieldset>
            <div className="flex gap-2 sm:col-span-2 xl:col-span-3"><button disabled={busy === "create"} className="button-primary"><Sparkles size={14} /> Create challenge</button><button type="button" onClick={() => setShowForm(false)} className="button-secondary">Cancel</button></div>
          </form>
        </section>
      )}
      {data.challenges.length ? (
        <div className="grid gap-4 xl:grid-cols-2">
          {data.challenges.map((challenge) => (
            <section key={challenge.id} className="card p-5">
              <div className="flex items-start gap-3">
                <span className="rounded-xl bg-indigo-50 p-2.5 text-indigo-600"><Flag size={17} /></span>
                <div className="min-w-0 flex-1"><h2 className="section-title">{challenge.title}</h2><p className="mt-1 text-[11px] text-slate-400">{metricLabel(challenge.metric)} · {challenge.startsAt} to {challenge.endsAt}</p>{challenge.description && <p className="mt-2 text-xs text-slate-600">{challenge.description}</p>}</div>
                <span className={`status-pill ${challenge.participationStatus === "COMPLETED" ? "bg-emerald-50 text-emerald-700" : challenge.participationStatus === "INVITED" ? "bg-amber-50 text-amber-700" : "bg-slate-100 text-slate-500"}`}>{challenge.participationStatus.toLowerCase()}</span>
              </div>
              {challenge.participationStatus === "INVITED" ? (
                <div className="mt-4 flex gap-2"><button disabled={busy === challenge.id} onClick={() => respond(challenge.id, true)} className="button-primary !min-h-8 !px-3 text-[11px]"><Check size={13} /> Accept</button><button disabled={busy === challenge.id} onClick={() => respond(challenge.id, false)} className="button-secondary !min-h-8 !px-3 text-[11px]"><X size={13} /> Decline</button></div>
              ) : (
                <>
                  <div className="mt-4 flex items-center justify-between rounded-xl bg-slate-50 p-3"><span className="text-xs text-slate-500">Your progress</span><strong className="text-sm text-indigo-700">{challenge.currentValue} / {challenge.targetValue}</strong></div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-indigo-500" style={{ width: `${Math.min(100, (challenge.currentValue / challenge.targetValue) * 100)}%` }} /></div>
                </>
              )}
              <div className="mt-4 border-t border-slate-100 pt-3">
                <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-slate-400">Participants</p>
                {challenge.leaderboard.map((participant, index) => <div key={participant.userId} className="flex items-center gap-2 py-1.5 text-xs"><span className="w-5 text-slate-400">{index + 1}.</span><span className="flex-1 text-slate-700">{participant.fullName}</span><span className="font-semibold text-slate-600">{participant.value}</span></div>)}
              </div>
            </section>
          ))}
        </div>
      ) : <div className="card py-14 text-center"><Sparkles size={25} className="mx-auto text-slate-300" /><p className="mt-3 text-sm font-medium text-slate-600">No challenges yet</p><p className="mt-1 text-xs text-slate-400">Create a personal goal or invite friends to join one.</p></div>}
    </div>
  );
}

function Field({ label, name, type = "text", placeholder, defaultValue, min, required }: { label: string; name: string; type?: string; placeholder?: string; defaultValue?: string; min?: string; required?: boolean }) {
  return <label><span className="form-label">{label}</span><input className="form-input" name={name} type={type} placeholder={placeholder} defaultValue={defaultValue} min={min} required={required} /></label>;
}
function metricLabel(metric: string) {
  return metrics.find(([value]) => value === metric)?.[1] ?? metric;
}
