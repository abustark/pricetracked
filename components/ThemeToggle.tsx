"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/Icons";
import {
  applyThemePreference,
  getResolvedTheme,
  getStoredTheme,
  subscribeAppearance,
  type ThemePreference
} from "@/lib/theme";

const LABELS: Record<ThemePreference, string> = {
  light: "Light",
  dark: "Dark",
  system: "System"
};

const NEXT: Record<ThemePreference, ThemePreference> = {
  system: "light",
  light: "dark",
  dark: "system"
};

export function ThemeToggle() {
  const [preference, setPreference] = useState<ThemePreference>("system");
  const [resolved, setResolved] = useState<"light" | "dark">("light");

  useEffect(() => {
    const sync = () => {
      setPreference(getStoredTheme());
      setResolved(getResolvedTheme());
    };
    sync();
    return subscribeAppearance(sync);
  }, []);

  function cycle() {
    const next = NEXT[preference];
    const result = applyThemePreference(next);
    setPreference(next);
    setResolved(result);
  }

  const label = LABELS[preference];

  return (
    <button
      className="theme-switch icon-button"
      type="button"
      onClick={cycle}
      aria-label={`Theme: ${label}. Change theme`}
      title={`Theme: ${label} — switch to ${LABELS[NEXT[preference]]}`}
    >
      <span className="theme-icon" aria-hidden="true">
        <Icon name={resolved === "dark" ? "moon" : "sun"} size={17} />
      </span>
      <span className="theme-text">{label}</span>
    </button>
  );
}
