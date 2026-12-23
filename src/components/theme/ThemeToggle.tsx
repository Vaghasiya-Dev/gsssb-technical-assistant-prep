"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";

const cycle = ["light", "dark", "system"] as const;
const subscribe = () => () => {};

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(subscribe, () => true, () => false);
  const current = mounted ? theme ?? "system" : "system";
  const Icon = current === "light" ? Sun : current === "dark" ? Moon : Monitor;
  const next = cycle[(cycle.indexOf(current as (typeof cycle)[number]) + 1) % cycle.length];
  return (
    <button
      type="button"
      onClick={() => setTheme(next)}
      className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 hover:text-indigo-600"
      title={`Theme: ${current}. Switch to ${next}.`}
      aria-label={`Theme is ${current}. Switch to ${next}.`}
    >
      <Icon size={17} />
    </button>
  );
}
