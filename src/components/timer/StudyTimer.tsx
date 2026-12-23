"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, Pause, Play, RotateCcw, Settings2, Square, TimerReset } from "lucide-react";

type Session = {
  id: string;
  startedAt: string;
  endedAt: string | null;
  durationSeconds: number;
  status: "RUNNING" | "PAUSED" | "COMPLETED";
  isPomodoro: boolean;
  node: { id: string; title: string } | null;
};
type Topic = { id: string; title: string; part: "PART_A" | "PART_B" };
type TimerData = { active: Session | null; recent: Session[]; topics: Topic[]; todaySeconds: number };

function clock(seconds: number) {
  const safe = Math.max(0, seconds);
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const remaining = safe % 60;
  return `${hours ? `${String(hours).padStart(2, "0")}:` : ""}${String(minutes).padStart(2, "0")}:${String(remaining).padStart(2, "0")}`;
}

export function StudyTimer() {
  const [data, setData] = useState<TimerData>({ active: null, recent: [], topics: [], todaySeconds: 0 });
  const [topicId, setTopicId] = useState("");
  const [notes, setNotes] = useState("");
  const [pomodoro, setPomodoro] = useState(false);
  const [focusMinutes, setFocusMinutes] = useState(25);
  const [breakMinutes, setBreakMinutes] = useState(5);
  const [longBreakMinutes, setLongBreakMinutes] = useState(15);
  const [cyclesBeforeLongBreak, setCyclesBeforeLongBreak] = useState(4);
  const [cycleCount, setCycleCount] = useState(0);
  const [mode, setMode] = useState<"FOCUS" | "BREAK">("FOCUS");
  const [now, setNow] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [showSettings, setShowSettings] = useState(false);
  const [breakRemaining, setBreakRemaining] = useState(0);

  const refresh = useCallback(async () => {
    const response = await fetch("/api/sessions", { cache: "no-store" });
    const result = (await response.json()) as TimerData & { error?: string };
    if (!response.ok) throw new Error(result.error ?? "Could not load study sessions.");
    setData(result);
    if (result.active?.node) setTopicId(result.active.node.id);
  }, []);

  useEffect(() => {
    void Promise.resolve().then(refresh).catch((caught: unknown) => setError(caught instanceof Error ? caught.message : "Could not load study sessions."));
    void Promise.resolve().then(() => {
      const saved = window.localStorage.getItem("gsssb-pomodoro-settings");
      if (!saved) return;
      try {
        const settings = JSON.parse(saved) as {
          focusMinutes?: number; breakMinutes?: number; longBreakMinutes?: number; cyclesBeforeLongBreak?: number;
        };
        if (settings.focusMinutes) setFocusMinutes(settings.focusMinutes);
        if (settings.breakMinutes) setBreakMinutes(settings.breakMinutes);
        if (settings.longBreakMinutes) setLongBreakMinutes(settings.longBreakMinutes);
        if (settings.cyclesBeforeLongBreak) setCyclesBeforeLongBreak(settings.cyclesBeforeLongBreak);
      } catch {
        window.localStorage.removeItem("gsssb-pomodoro-settings");
      }
    });
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  const active = data.active;
  const elapsed = active
    ? active.durationSeconds +
      (active.status === "RUNNING"
        ? Math.max(0, Math.floor((now - new Date(active.startedAt).getTime()) / 1000))
        : 0)
    : 0;
  const pomodoroRemaining =
    mode === "BREAK"
      ? breakRemaining
      : Math.max(0, focusMinutes * 60 - elapsed);

  const runAction = useCallback(async (action: "start" | "pause" | "resume" | "stop") => {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          action === "start"
            ? { action, nodeId: topicId || undefined, isPomodoro: pomodoro }
            : action === "stop"
              ? { action, notes }
              : { action },
        ),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Timer action failed.");
      await refresh();
      if (action === "stop") setNotes("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Timer action failed.");
    } finally {
      setBusy(false);
    }
  }, [notes, pomodoro, refresh, topicId]);

  useEffect(() => {
    if (!active || active.status !== "RUNNING" || !active.isPomodoro || !pomodoro || mode !== "FOCUS") return;
    if (elapsed < focusMinutes * 60) return;
    void (async () => {
      await runAction("stop");
      const nextCycle = cycleCount + 1;
      setCycleCount(nextCycle);
      const duration = nextCycle % cyclesBeforeLongBreak === 0 ? longBreakMinutes : breakMinutes;
      setBreakRemaining(duration * 60);
      setMode("BREAK");
    })();
  }, [active, breakMinutes, cycleCount, cyclesBeforeLongBreak, elapsed, focusMinutes, longBreakMinutes, mode, pomodoro, runAction]);

  useEffect(() => {
    if (mode !== "BREAK" || breakRemaining <= 0) return;
    const timer = window.setTimeout(() => setBreakRemaining((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [mode, breakRemaining]);

  const totalToday = data.todaySeconds + (active ? elapsed : 0);
  const recentByDate = useMemo(() => data.recent, [data.recent]);

  const saveSettings = () => {
    window.localStorage.setItem("gsssb-pomodoro-settings", JSON.stringify({
      focusMinutes,
      breakMinutes,
      longBreakMinutes,
      cyclesBeforeLongBreak,
    }));
    setShowSettings(false);
  };

  return (
    <div className="space-y-5">
      <div>
        <p className="eyebrow">TRACK REAL STUDY TIME</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950">Study timer</h1>
        <p className="mt-1 text-sm text-slate-500">Completed sessions are saved to your account and used in your reports.</p>
      </div>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.1fr)_minmax(300px,.9fr)]">
        <section className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div>
              <h2 className="section-title">{pomodoro ? `Pomodoro · ${mode === "FOCUS" ? "Focus" : "Break"}` : "Focus session"}</h2>
              <p className="mt-1 text-[11px] text-slate-400">{pomodoro ? `${focusMinutes} min focus · ${breakMinutes} min break · long break every ${cyclesBeforeLongBreak} cycles` : "Start, pause, and save a focused study session"}</p>
            </div>
            <button onClick={() => setShowSettings((value) => !value)} className="button-secondary !h-9 !min-h-9 !w-9 !px-0" aria-label="Timer settings"><Settings2 size={16} /></button>
          </div>
          {showSettings && (
            <div className="grid gap-3 border-b border-slate-100 bg-slate-50 p-4 sm:grid-cols-4">
              <NumberSetting label="Focus min" value={focusMinutes} min={1} max={120} setValue={setFocusMinutes} />
              <NumberSetting label="Break min" value={breakMinutes} min={1} max={60} setValue={setBreakMinutes} />
              <NumberSetting label="Long break" value={longBreakMinutes} min={1} max={90} setValue={setLongBreakMinutes} />
              <NumberSetting label="Cycles" value={cyclesBeforeLongBreak} min={2} max={8} setValue={setCyclesBeforeLongBreak} />
              <button onClick={saveSettings} className="button-primary sm:col-span-4"><Check size={14} /> Save Pomodoro settings</button>
            </div>
          )}
          <div className="px-5 py-7 text-center sm:px-8">
            <div className="mx-auto flex max-w-sm items-center justify-center">
              <div className="relative flex h-60 w-60 items-center justify-center rounded-full border-[10px] border-slate-100">
                <div className={`absolute inset-[-10px] rounded-full border-[10px] ${mode === "BREAK" ? "border-emerald-400" : "border-indigo-500"} border-r-transparent border-b-transparent`} />
                <div>
                  <p className="text-[11px] font-semibold tracking-[0.16em] text-slate-400">{mode === "BREAK" ? "REST" : active?.status === "PAUSED" ? "PAUSED" : active ? "FOCUSING" : "READY"}</p>
                  <p className="mt-2 font-mono text-4xl font-semibold tracking-tight text-slate-900">
                    {pomodoro ? clock(pomodoroRemaining) : clock(elapsed)}
                  </p>
                  <p className="mt-2 text-xs text-slate-400">
                    {active?.node?.title ?? (pomodoro ? `Cycle ${cycleCount + 1}` : "No topic selected")}
                  </p>
                </div>
              </div>
            </div>
            <div className="mx-auto mt-6 grid max-w-sm gap-3 sm:grid-cols-[1fr_auto]">
              <select className="form-input" value={topicId} onChange={(event) => setTopicId(event.target.value)} disabled={Boolean(active)}>
                <option value="">Choose a syllabus topic (optional)</option>
                {data.topics.map((topic) => <option key={topic.id} value={topic.id}>{topic.part === "PART_A" ? "Part A" : "Part B"} · {topic.title}</option>)}
              </select>
              <label className="flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 px-3 text-xs font-medium text-slate-600">
                <input type="checkbox" checked={pomodoro} onChange={(event) => setPomodoro(event.target.checked)} disabled={Boolean(active)} className="accent-indigo-600" />
                Pomodoro
              </label>
            </div>
            {active && (
              <textarea className="form-input mx-auto mt-3 min-h-16 max-w-sm resize-y text-xs" value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Add a private session note (optional)" />
            )}
            {error && <p role="alert" className="mx-auto mt-3 max-w-sm text-left text-xs text-rose-600">{error}</p>}
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {!active && mode === "FOCUS" && (
                <button onClick={() => runAction("start")} disabled={busy} className="button-primary min-w-32"><Play size={15} /> Start</button>
              )}
              {active?.status === "RUNNING" && (
                <>
                  <button onClick={() => runAction("pause")} disabled={busy} className="button-secondary min-w-28"><Pause size={15} /> Pause</button>
                  <button onClick={() => runAction("stop")} disabled={busy} className="button-primary min-w-28"><Square size={14} /> Finish</button>
                </>
              )}
              {active?.status === "PAUSED" && (
                <>
                  <button onClick={() => runAction("resume")} disabled={busy} className="button-primary min-w-28"><Play size={15} /> Resume</button>
                  <button onClick={() => runAction("stop")} disabled={busy} className="button-secondary min-w-28"><Square size={14} /> Finish</button>
                </>
              )}
              {mode === "BREAK" && breakRemaining === 0 && (
                <button onClick={() => setMode("FOCUS")} className="button-primary"><RotateCcw size={14} /> Start next focus</button>
              )}
              {mode === "BREAK" && breakRemaining > 0 && (
                <button onClick={() => setBreakRemaining(0)} className="button-secondary"><TimerReset size={14} /> Skip break</button>
              )}
            </div>
          </div>
        </section>

        <aside className="space-y-4">
          <section className="card p-5">
            <p className="card-title">TOTAL STUDY TIME TODAY</p>
            <p className="mt-2 text-3xl font-bold tracking-tight text-slate-900">{clock(totalToday)}</p>
            <p className="mt-1 text-xs text-slate-400">From finished sessions saved to your account</p>
          </section>
          <section className="card p-5">
            <h2 className="section-title">Recent sessions</h2>
            {recentByDate.length ? (
              <div className="mt-3 divide-y divide-slate-100">
                {recentByDate.map((session) => (
                  <div key={session.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-slate-700">{session.node?.title ?? "General study"}</p>
                      <p className="mt-1 text-[10px] text-slate-400">{session.endedAt ? new Date(session.endedAt).toLocaleString() : ""}</p>
                    </div>
                    <span className="shrink-0 rounded-full bg-indigo-50 px-2.5 py-1 text-[10px] font-semibold text-indigo-700">{Math.round(session.durationSeconds / 60)} min</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-3 rounded-xl bg-slate-50 p-4 text-xs leading-5 text-slate-400">No completed sessions yet. Start the timer to record study time.</p>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}

function NumberSetting({
  label,
  value,
  min,
  max,
  setValue,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  setValue: (value: number) => void;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-[10px] font-medium text-slate-500">{label}</span>
      <input className="form-input !min-h-9 text-xs" type="number" value={value} min={min} max={max} onChange={(event) => setValue(Math.max(min, Math.min(max, Number(event.target.value))))} />
    </label>
  );
}
