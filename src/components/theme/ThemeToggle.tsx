"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(subscribe, () => true, () => false);
  const current = mounted ? theme ?? "system" : "system";
  const options = {
    light: { label: "light", Icon: Sun },
    dark: { label: "dark", Icon: Moon },
    system: { label: "system", Icon: Monitor },
  } as const;
  const order = ["system", "light", "dark"] as const;
  const currentTheme = order.find((value) => value === current) ?? "system";
  const next = order[(order.indexOf(currentTheme) + 1) % order.length];
  const Icon = options[currentTheme].Icon;
  return (
    <button
      type="button"
      className="theme-toggle"
      aria-label={`Theme is ${options[currentTheme].label}. Switch to ${next} theme.`}
      title={`Theme: ${options[currentTheme].label}. Click for ${next}.`}
      onClick={() => setTheme(next)}
    >
      <Icon size={17} aria-hidden="true" />
    </button>
  );
}
