"use client";

export type ThemePreference = "light" | "dark" | "system";
export type ResolvedTheme = "light" | "dark";
export type GlassPreference = "standard" | "clear" | "solid";

export const THEME_STORAGE_KEY = "pricetracked-theme";
export const GLASS_STORAGE_KEY = "pricetracked-glass";

type Listener = () => void;
const listeners = new Set<Listener>();
let initialized = false;

function emit() {
  listeners.forEach((listener) => listener());
}

export function subscribeAppearance(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getStoredTheme(): ThemePreference {
  if (typeof window === "undefined") return "system";
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === "light" || saved === "dark" || saved === "system") return saved;
  } catch {
    // localStorage may be blocked in private modes.
  }
  return "system";
}

export function getStoredGlass(): GlassPreference {
  if (typeof window === "undefined") return "standard";
  try {
    const saved = window.localStorage.getItem(GLASS_STORAGE_KEY);
    if (saved === "standard" || saved === "clear" || saved === "solid") return saved;
  } catch {
    // Ignore storage errors.
  }
  return "standard";
}

export function resolveTheme(preference: ThemePreference): ResolvedTheme {
  if (preference === "light" || preference === "dark") return preference;
  if (typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches) {
    return "dark";
  }
  return "light";
}

export function getResolvedTheme(): ResolvedTheme {
  return resolveTheme(getStoredTheme());
}

export function applyThemePreference(preference: ThemePreference): ResolvedTheme {
  const resolved = resolveTheme(preference);
  if (typeof document !== "undefined") {
    document.documentElement.dataset.theme = resolved;
    document.documentElement.dataset.themePref = preference;
  }
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, preference);
    } catch {
      // Theme still applies for this view even if persistence is blocked.
    }
  }
  emit();
  return resolved;
}

export function applyGlassPreference(preference: GlassPreference): void {
  if (typeof document !== "undefined") {
    document.documentElement.dataset.glass = preference;
  }
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(GLASS_STORAGE_KEY, preference);
    } catch {
      // Ignore storage errors.
    }
  }
  emit();
}

/**
 * Wires the OS colour-scheme listener and cross-tab storage sync once per tab.
 * The initial paint is handled by the inline script in app/layout.tsx.
 */
export function initializeAppearance(): void {
  if (typeof window === "undefined" || initialized) return;
  initialized = true;

  const media = window.matchMedia("(prefers-color-scheme: dark)");
  const onMediaChange = () => {
    if (getStoredTheme() === "system") {
      const resolved = resolveTheme("system");
      document.documentElement.dataset.theme = resolved;
      emit();
    }
  };
  media.addEventListener?.("change", onMediaChange);

  window.addEventListener("storage", (event) => {
    if (event.key !== THEME_STORAGE_KEY && event.key !== GLASS_STORAGE_KEY) return;
    const theme = getStoredTheme();
    document.documentElement.dataset.theme = resolveTheme(theme);
    document.documentElement.dataset.themePref = theme;
    const glass = getStoredGlass();
    document.documentElement.dataset.glass = glass;
    emit();
  });
}
