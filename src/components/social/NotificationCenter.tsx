"use client";

import { formatDistanceToNow } from "date-fns";
import { Bell, Check, CheckCheck, MailOpen } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

type Notice = { id: string; kind: string; title: string; message: string; href: string | null; readAt: string | null; createdAt: string };

export function NotificationCenter() {
  const [notifications, setNotifications] = useState<Notice[]>([]);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const refresh = async () => {
    const response = await fetch("/api/notifications", { cache: "no-store" });
    const data = (await response.json()) as { notifications?: Notice[]; error?: string };
    if (!response.ok) throw new Error(data.error ?? "Could not load notifications.");
    setNotifications(data.notifications ?? []);
  };
  useEffect(() => {
    void Promise.resolve().then(refresh).catch((caught: unknown) => setError(caught instanceof Error ? caught.message : "Could not load notifications."));
  }, []);

  const markRead = async (id?: string) => {
    setBusy(id ?? "all");
    setError("");
    try {
      const response = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(id ? { notificationId: id } : { markAllRead: true }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Could not update notification.");
      await refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not update notification.");
    } finally {
      setBusy("");
    }
  };

  const unread = notifications.filter((item) => !item.readAt).length;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><p className="eyebrow">IN-APP UPDATES</p><h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950">Notifications</h1><p className="mt-1 text-sm text-slate-500">Manage friend updates and study reminders in one place.</p></div>
        <button disabled={!unread || busy === "all"} onClick={() => markRead()} className="button-secondary"><CheckCheck size={14} /> Mark all read</button>
      </div>
      {error && <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}
      <section className="card overflow-hidden">
        {notifications.length ? notifications.map((notification) => (
          <div key={notification.id} className={`flex items-start gap-3 border-b border-slate-100 p-4 last:border-b-0 sm:p-5 ${notification.readAt ? "" : "bg-indigo-50/30"}`}>
            <span className={`mt-0.5 rounded-xl p-2 ${notification.readAt ? "bg-slate-100 text-slate-500" : "bg-indigo-100 text-indigo-600"}`}><Bell size={15} /></span>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-slate-800">{notification.title}</p>
              <p className="mt-1 text-xs leading-5 text-slate-600">{notification.message}</p>
              <p className="mt-1 text-[10px] text-slate-400">{formatDistanceToNow(new Date(notification.createdAt), { addSuffix: true })}</p>
              {notification.href && <Link href={notification.href} className="mt-2 inline-block text-[10px] font-semibold text-indigo-600">Open</Link>}
            </div>
            {!notification.readAt && (
              <button disabled={busy === notification.id} onClick={() => markRead(notification.id)} className="rounded-lg p-2 text-slate-400 hover:bg-white hover:text-indigo-600" title="Mark as read" aria-label="Mark as read"><Check size={15} /></button>
            )}
            {notification.readAt && <span className="p-2 text-slate-300"><MailOpen size={15} /></span>}
          </div>
        )) : <div className="py-14 text-center"><Bell size={24} className="mx-auto text-slate-300" /><p className="mt-3 text-sm font-medium text-slate-600">You&apos;re all caught up</p><p className="mt-1 text-xs text-slate-400">New requests, challenge invitations, and study reminders will appear here.</p></div>}
      </section>
    </div>
  );
}
