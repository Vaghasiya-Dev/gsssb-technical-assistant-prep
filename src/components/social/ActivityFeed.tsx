"use client";

import { formatDistanceToNow } from "date-fns";
import { Heart, LockKeyhole, Share2, UsersRound } from "lucide-react";
import { useEffect, useState } from "react";

type Activity = {
  id: string;
  userId: string;
  username: string;
  fullName: string;
  kind: string;
  message: string;
  isShared: boolean;
  createdAt: string;
  likedByMe: boolean;
  reactionCount: number;
};

export function ActivityFeed() {
  const [activities, setActivities] = useState<Activity[]>([]);
  const [currentUserId, setCurrentUserId] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const refresh = async () => {
    const feedResponse = await fetch("/api/activity", { cache: "no-store" });
    const feed = (await feedResponse.json()) as { activities?: Activity[]; currentUserId?: string; error?: string };
    if (!feedResponse.ok) throw new Error(feed.error ?? "Could not load activity.");
    setActivities(feed.activities ?? []);
    setCurrentUserId(feed.currentUserId ?? "");
  };
  useEffect(() => {
    void Promise.resolve().then(refresh).catch((caught: unknown) => setError(caught instanceof Error ? caught.message : "Could not load activity."));
  }, []);

  const action = async (payload: Record<string, unknown>, key: string) => {
    setBusy(key);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/activity", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = (await response.json()) as { error?: string; message?: string; liked?: boolean };
      if (!response.ok) throw new Error(result.error ?? "Activity action failed.");
      if (payload.action === "react") {
        setActivities((current) => current.map((item) => item.id === key ? { ...item, likedByMe: result.liked ?? !item.likedByMe, reactionCount: item.reactionCount + (result.liked ? 1 : -1) } : item));
      } else {
        setMessage(result.message ?? "Activity updated.");
        await refresh();
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Activity action failed.");
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <p className="eyebrow">MILESTONES, SHARED BY CHOICE</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950">Activity feed</h1>
        <p className="mt-1 text-sm text-slate-500">Your entries are private until you choose to share them. Private notes never appear here.</p>
      </div>
      {error && <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}
      {message && <p role="status" className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{message}</p>}
      {activities.length ? (
        <div className="space-y-3">
          {activities.map((activity) => {
            const own = activity.userId === currentUserId;
            return (
              <article key={activity.id} className="card flex gap-3 p-4 sm:p-5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-sm font-bold text-indigo-700">{activity.fullName.slice(0, 1).toUpperCase()}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="text-xs font-semibold text-slate-800">{own ? "You" : activity.fullName}</span>
                    <span className="text-[10px] text-slate-400">@{activity.username}</span>
                    <span className="text-[10px] text-slate-400">· {formatDistanceToNow(new Date(activity.createdAt), { addSuffix: true })}</span>
                  </div>
                  <p className="mt-2 text-sm leading-6 text-slate-700">{activity.message}</p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {own ? (
                      <button disabled={busy === activity.id} onClick={() => action({ action: "share", activityId: activity.id, shared: !activity.isShared }, activity.id)} className={`button-secondary !min-h-8 !px-2.5 text-[10px] ${activity.isShared ? "text-indigo-700" : ""}`}>
                        {activity.isShared ? <><UsersRound size={13} /> Shared with friends</> : <><LockKeyhole size={13} /> Share with friends</>}
                      </button>
                    ) : (
                      <button disabled={busy === activity.id} onClick={() => action({ action: "react", activityId: activity.id }, activity.id)} className={`button-secondary !min-h-8 !px-2.5 text-[10px] ${activity.likedByMe ? "border-rose-200 bg-rose-50 text-rose-600" : ""}`}>
                        <Heart size={13} fill={activity.likedByMe ? "currentColor" : "none"} /> Encourage · {activity.reactionCount}
                      </button>
                    )}
                    {own && activity.isShared && <span className="inline-flex items-center gap-1 text-[10px] text-slate-400"><Share2 size={11} /> Friends can see this milestone</span>}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : <div className="card py-14 text-center"><UsersRound size={24} className="mx-auto text-slate-300" /><p className="mt-3 text-sm font-medium text-slate-600">Nothing in your feed yet</p><p className="mt-1 text-xs text-slate-400">Complete a study target, then share a milestone with friends if you choose.</p></div>}
    </div>
  );
}
