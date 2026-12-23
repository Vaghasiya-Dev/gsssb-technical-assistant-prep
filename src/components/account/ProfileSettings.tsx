"use client";

import { Award, LockKeyhole, Save, ShieldCheck, Trash2, UserRound } from "lucide-react";
import { FormEvent, useEffect, useState } from "react";
import Image from "next/image";

type SettingsData = {
  user: { id: string; fullName: string; username: string; email: string; emailVerifiedAt: string | null; createdAt: string };
  profile: { bio: string | null; preparationGoal: string | null; avatarUrl: string | null; examName: string } | null;
  privacy: Record<string, boolean> | null;
  stats: { totalStudyHours: number; attendancePercent: number; syllabusPercent: number; currentStreak: number; longestStreak: number; mockAverage: number; achievements: Array<{ id: string; title: string; description: string | null; earnedAt: string }> };
};
type PageMode = "profile" | "settings";

const privacyLabels: Array<[string, string, string]> = [
  ["profilePublic", "Public profile", "Let other verified students discover your profile."],
  ["showAttendance", "Share attendance", "Friends can view your recorded attendance calendar."],
  ["showStudyHours", "Share study hours", "Friends can see time from completed sessions."],
  ["showSyllabusProgress", "Share syllabus progress", "Friends can see completed topics and Part A/B progress."],
  ["showMockResults", "Share mock test results", "Friends can view your test scores and averages."],
  ["showAchievements", "Share achievements", "Friends can see achievements and competition metrics."],
  ["showActivityFeed", "Share activity feed", "Choose individual milestones to share with friends."],
  ["allowFriendRequests", "Accept friend requests", "Allow other verified students to send connection requests."],
  ["allowMotivationalNotes", "Accept motivational messages", "Friends can send you short encouragement notes."],
  ["notifyFriendRequests", "Friend request alerts", "Notify you when a student connects with you."],
  ["notifyAchievements", "Achievement alerts", "Notify you about study milestones."],
  ["notifyChallengeInvites", "Challenge invitations", "Notify you about friendly study challenges."],
  ["notifyDailyTargets", "Daily target reminders", "In-app reminders for incomplete targets."],
  ["notifyOverdueRevisions", "Overdue revision reminders", "In-app reminders when revisions are due."],
  ["notifyMotivational", "Motivational message alerts", "Notify you about messages from friends."],
];

export function ProfileSettings({ mode }: { mode: PageMode }) {
  const [data, setData] = useState<SettingsData | null>(null);
  const [fullName, setFullName] = useState("");
  const [bio, setBio] = useState("");
  const [goal, setGoal] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [privacy, setPrivacy] = useState<Record<string, boolean>>({});
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const refresh = async () => {
    const response = await fetch("/api/profile", { cache: "no-store" });
    const result = (await response.json()) as SettingsData & { error?: string };
    if (!response.ok) throw new Error(result.error ?? "Could not load profile.");
    setData(result);
    setFullName(result.user.fullName);
    setBio(result.profile?.bio ?? "");
    setGoal(result.profile?.preparationGoal ?? "");
    setAvatarUrl(result.profile?.avatarUrl ?? "");
    setPrivacy(Object.fromEntries(privacyLabels.map(([key]) => [key, result.privacy?.[key] ?? false])));
  };
  useEffect(() => {
    void Promise.resolve().then(refresh).catch((caught: unknown) => setError(caught instanceof Error ? caught.message : "Could not load profile."));
  }, []);

  const save = async (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName, bio, preparationGoal: goal, avatarUrl: avatarUrl || null, ...privacy }),
      });
      const result = (await response.json()) as { error?: string; message?: string };
      if (!response.ok) throw new Error(result.error ?? "Could not save changes.");
      setNotice(result.message ?? "Changes saved.");
      await refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save changes.");
    } finally {
      setBusy(false);
    }
  };

  const changePassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/account/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword: String(form.get("currentPassword")),
          newPassword: String(form.get("newPassword")),
          confirmPassword: String(form.get("confirmPassword")),
        }),
      });
      const result = (await response.json()) as { error?: string; message?: string };
      if (!response.ok) throw new Error(result.error ?? "Could not change password.");
      setNotice(result.message ?? "Password changed.");
      event.currentTarget.reset();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not change password.");
    } finally {
      setBusy(false);
    }
  };

  const deleteAccount = async () => {
    const password = window.prompt("Enter your password to permanently delete your account and personal study data.");
    if (!password) return;
    if (!window.confirm("This permanently deletes your account and all personal study records. Continue?")) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/profile", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const result = (await response.json()) as { error?: string; redirectTo?: string };
      if (!response.ok) throw new Error(result.error ?? "Could not delete account.");
      window.location.assign(result.redirectTo ?? "/");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not delete account.");
    } finally {
      setBusy(false);
    }
  };

  if (!data) return <p className="text-sm text-slate-400">Loading account details…</p>;

  return (
    <div className="space-y-5">
      <div>
        <p className="eyebrow">{mode === "profile" ? "YOUR PREPARATION PROFILE" : "ACCOUNT CONTROL"}</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950">{mode === "profile" ? "My profile" : "Settings & privacy"}</h1>
        <p className="mt-1 text-sm text-slate-500">{mode === "profile" ? "Review your own preparation statistics and update your profile." : "Control what friends can see and how the app contacts you."}</p>
      </div>
      {error && <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}
      {notice && <p role="status" className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</p>}

      {mode === "profile" && (
        <>
          <section className="card flex flex-col gap-5 p-5 sm:flex-row sm:items-center">
            {avatarUrl ? <Image src={avatarUrl} alt="" width={64} height={64} unoptimized className="h-16 w-16 rounded-full bg-slate-100 object-cover" /> : <span className="flex h-16 w-16 items-center justify-center rounded-full bg-indigo-100 text-xl font-bold text-indigo-700">{fullName.slice(0, 1).toUpperCase()}</span>}
            <div className="flex-1"><h2 className="text-lg font-bold text-slate-900">{data.user.fullName}</h2><p className="mt-1 text-xs text-slate-400">@{data.user.username} · {data.user.emailVerifiedAt ? "Verified account" : "Email not verified"}</p><p className="mt-1 text-[11px] text-slate-400">{data.profile?.examName ?? "GSSSB Technical Assistant (Class-3)"}</p></div>
            <span className="status-pill bg-indigo-50 text-indigo-700">Started {new Date(data.user.createdAt).toLocaleDateString()}</span>
          </section>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Metric label="Syllabus completion" value={`${data.stats.syllabusPercent}%`} />
            <Metric label="Attendance" value={`${data.stats.attendancePercent}%`} />
            <Metric label="Study hours" value={`${data.stats.totalStudyHours}h`} />
            <Metric label="Current streak" value={`${data.stats.currentStreak} days`} />
          </div>
          <div className="grid gap-4 xl:grid-cols-[1.15fr_.85fr]">
            <section className="card p-5">
              <div className="flex items-center gap-2"><span className="rounded-lg bg-indigo-50 p-2 text-indigo-600"><UserRound size={15} /></span><h2 className="section-title">Edit profile</h2></div>
              <form className="mt-4 grid gap-3 sm:grid-cols-2" onSubmit={(event) => save(event)}>
                <Field label="Full name" value={fullName} setValue={setFullName} />
                <Field label="Profile picture URL (HTTPS)" value={avatarUrl} setValue={setAvatarUrl} placeholder="https://…" />
                <label className="sm:col-span-2"><span className="form-label">Bio</span><textarea className="form-input min-h-20 resize-y" maxLength={500} value={bio} onChange={(event) => setBio(event.target.value)} placeholder="A short introduction" /></label>
                <label className="sm:col-span-2"><span className="form-label">Preparation goal</span><textarea className="form-input min-h-20 resize-y" maxLength={500} value={goal} onChange={(event) => setGoal(event.target.value)} placeholder="What are you aiming to accomplish?" /></label>
                <button disabled={busy} className="button-primary sm:col-span-2"><Save size={14} /> Save profile</button>
              </form>
            </section>
            <section className="card p-5">
              <div className="flex items-center gap-2"><span className="rounded-lg bg-amber-50 p-2 text-amber-600"><Award size={15} /></span><h2 className="section-title">Achievements</h2></div>
              {data.stats.achievements.length ? <div className="mt-3 space-y-2">{data.stats.achievements.map((achievement) => <div key={achievement.id} className="rounded-xl bg-slate-50 p-3"><p className="text-xs font-semibold text-slate-800">{achievement.title}</p><p className="mt-1 text-[10px] text-slate-500">{achievement.description}</p></div>)}</div> : <p className="mt-4 rounded-xl bg-slate-50 p-4 text-xs text-slate-400">Achievements will appear after study milestones are reached.</p>}
              <p className="mt-4 text-[10px] text-slate-400">Longest streak: {data.stats.longestStreak} days · Mock test average: {data.stats.mockAverage}/210</p>
            </section>
          </div>
        </>
      )}

      {mode === "settings" && (
        <>
          <section className="card p-5">
            <div className="flex items-center gap-2"><span className="rounded-lg bg-indigo-50 p-2 text-indigo-600"><ShieldCheck size={15} /></span><div><h2 className="section-title">Privacy and notifications</h2><p className="mt-1 text-[11px] text-slate-400">Private study notes and account details are never shared.</p></div></div>
            <div className="mt-4 divide-y divide-slate-100">
              {privacyLabels.map(([key, title, description]) => (
                <label key={key} className="flex cursor-pointer items-center gap-4 py-3">
                  <span className="flex-1"><span className="block text-xs font-semibold text-slate-700">{title}</span><span className="mt-0.5 block text-[10px] leading-4 text-slate-400">{description}</span></span>
                  <input type="checkbox" className="h-4 w-4 accent-indigo-600" checked={privacy[key] ?? false} onChange={(event) => setPrivacy((current) => ({ ...current, [key]: event.target.checked }))} />
                </label>
              ))}
            </div>
            <button onClick={() => save()} disabled={busy} className="button-primary mt-4"><Save size={14} /> Save privacy settings</button>
          </section>
          <section className="card p-5">
            <div className="flex items-center gap-2"><span className="rounded-lg bg-slate-100 p-2 text-slate-600"><LockKeyhole size={15} /></span><div><h2 className="section-title">Change password</h2><p className="mt-1 text-[11px] text-slate-400">Your other sessions will be signed out after the password changes.</p></div></div>
            <form className="mt-4 grid gap-3 sm:grid-cols-3" onSubmit={changePassword}>
              <FieldInput name="currentPassword" label="Current password" />
              <FieldInput name="newPassword" label="New password (10+ characters)" />
              <FieldInput name="confirmPassword" label="Confirm new password" />
              <button disabled={busy} className="button-secondary sm:col-span-3">Update password</button>
            </form>
          </section>
          <section className="card border-rose-100 p-5">
            <div className="flex items-center gap-2"><span className="rounded-lg bg-rose-50 p-2 text-rose-600"><Trash2 size={15} /></span><div><h2 className="section-title text-rose-700">Delete account</h2><p className="mt-1 text-[11px] text-slate-400">Permanently remove your account and personal study data. Shared syllabus reference data remains.</p></div></div>
            <button disabled={busy} onClick={deleteAccount} className="button-secondary mt-4 border-rose-200 text-rose-700 hover:bg-rose-50"><Trash2 size={14} /> Delete my account</button>
          </section>
        </>
      )}
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return <section className="card p-4"><p className="card-title">{label}</p><p className="mt-2 text-2xl font-bold text-slate-900">{value}</p></section>;
}
function Field({ label, value, setValue, placeholder }: { label: string; value: string; setValue: (value: string) => void; placeholder?: string }) {
  return <label><span className="form-label">{label}</span><input className="form-input" value={value} onChange={(event) => setValue(event.target.value)} maxLength={2048} placeholder={placeholder} /></label>;
}
function FieldInput({ name, label }: { name: string; label: string }) {
  return <label><span className="form-label">{label}</span><input className="form-input" type="password" name={name} minLength={name === "currentPassword" ? 1 : 10} maxLength={128} required /></label>;
}
