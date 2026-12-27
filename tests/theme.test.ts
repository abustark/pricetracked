import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

function createStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => store.clear()
  };
}

describe("theme store", () => {
  let prefersDark = false;

  beforeEach(() => {
    vi.resetModules();
    prefersDark = false;
    const storage = createStorage();
    vi.stubGlobal("window", {
      localStorage: storage,
      matchMedia: () => ({
        matches: prefersDark,
        addEventListener: () => undefined,
        removeEventListener: () => undefined
      })
    });
    vi.stubGlobal("document", {
      documentElement: { dataset: {} as Record<string, string> }
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("defaults to system preference and resolves it from matchMedia", async () => {
    const theme = await import("@/lib/theme");
    expect(theme.getStoredTheme()).toBe("system");
    expect(theme.resolveTheme("system")).toBe("light");
    prefersDark = true;
    expect(theme.resolveTheme("system")).toBe("dark");
  });

  it("persists explicit theme and updates document dataset", async () => {
    const theme = await import("@/lib/theme");
    const resolved = theme.applyThemePreference("dark");
    expect(resolved).toBe("dark");
    expect(theme.getStoredTheme()).toBe("dark");
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(document.documentElement.dataset.themePref).toBe("dark");
  });

  it("persists glass intensity and notifies subscribers", async () => {
    const theme = await import("@/lib/theme");
    const listener = vi.fn();
    const unsubscribe = theme.subscribeAppearance(listener);

    theme.applyGlassPreference("solid");
    expect(theme.getStoredGlass()).toBe("solid");
    expect(document.documentElement.dataset.glass).toBe("solid");
    expect(listener).toHaveBeenCalledTimes(1);

    unsubscribe();
    theme.applyGlassPreference("clear");
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("falls back safely when storage is blocked", async () => {
    vi.stubGlobal("window", {
      localStorage: {
        getItem: () => {
          throw new Error("blocked");
        },
        setItem: () => {
          throw new Error("blocked");
        }
      },
      matchMedia: () => ({
        matches: false,
        addEventListener: () => undefined,
        removeEventListener: () => undefined
      })
    });
    const theme = await import("@/lib/theme");
    expect(theme.getStoredTheme()).toBe("system");
    expect(theme.getStoredGlass()).toBe("standard");
    expect(() => theme.applyThemePreference("light")).not.toThrow();
  });
});
