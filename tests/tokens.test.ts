import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const cssPath = fileURLToPath(new URL("../app/globals.css", import.meta.url));

type Rgba = { r: number; g: number; b: number; a: number };

function parseBlock(selector: string): Record<string, string> {
  const css = readFileSync(cssPath, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = css.match(new RegExp(`${escaped}\\s*\\{([\\s\\S]*?)\\}`));
  if (!match) return {};
  const vars: Record<string, string> = {};
  for (const match2 of match[1].matchAll(/(--[\w-]+)\s*:\s*([^;]+)/g)) {
    vars[match2[1]] = match2[2].trim();
  }
  return vars;
}

function parseColor(value: string): Rgba | null {
  const hex = value.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hex) {
    let raw = hex[1];
    if (raw.length === 3) raw = raw.split("").map((c) => c + c).join("");
    return {
      r: parseInt(raw.slice(0, 2), 16),
      g: parseInt(raw.slice(2, 4), 16),
      b: parseInt(raw.slice(4, 6), 16),
      a: 1
    };
  }
  const rgb = value.match(/^rgba?\(([^)]+)\)$/i);
  if (rgb) {
    const parts = rgb[1].split(",").map((part) => parseFloat(part.trim()));
    if (parts.length >= 3) {
      return { r: parts[0], g: parts[1], b: parts[2], a: parts[3] ?? 1 };
    }
  }
  return null;
}

function composite(fg: Rgba, bg: Rgba): Rgba {
  const a = fg.a;
  return {
    r: fg.r * a + bg.r * (1 - a),
    g: fg.g * a + bg.g * (1 - a),
    b: fg.b * a + bg.b * (1 - a),
    a: 1
  };
}

function luminance(color: Rgba): number {
  const channel = (value: number) => {
    const s = value / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return (
    0.2126 * channel(color.r) +
    0.7152 * channel(color.g) +
    0.0722 * channel(color.b)
  );
}

function contrast(a: Rgba, b: Rgba): number {
  const l1 = luminance(a);
  const l2 = luminance(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function resolve(vars: Record<string, string>, name: string): Rgba {
  const parsed = parseColor(vars[name] ?? "");
  if (!parsed) throw new Error(`Missing or unparseable token ${name} (${vars[name]})`);
  return parsed;
}

function pairContrast(vars: Record<string, string>, fg: string, bg: string): number {
  const baseColor = resolve(vars, "--bg");
  const rawBg = resolve(vars, bg);
  const bgColor = rawBg.a < 1 ? composite(rawBg, baseColor) : rawBg;
  const rawFg = resolve(vars, fg);
  const fgColor = rawFg.a < 1 ? composite(rawFg, bgColor) : rawFg;
  return contrast(fgColor, bgColor);
}

const PAIRS: [string, string][] = [
  ["--text", "--bg"],
  ["--muted", "--bg"],
  ["--on-accent", "--accent"],
  ["--accent-strong", "--bg"],
  ["--accent-strong", "--accent-soft"],
  ["--success", "--success-soft"],
  ["--success", "--bg"],
  ["--danger", "--danger-soft"],
  ["--danger", "--bg"],
  ["--info", "--info-soft"],
  ["--warm-strong", "--warm-soft"],
  ["--violet-strong", "--violet-soft"]
];

describe.each([
  ["light theme", ":root"],
  ["dark theme", ':root[data-theme="dark"]']
])("%s token contrast", (_label, selector) => {
  const vars = parseBlock(selector);

  it("defines the core semantic tokens", () => {
    expect(vars["--bg"]).toBeTruthy();
    expect(vars["--text"]).toBeTruthy();
    expect(vars["--accent"]).toBeTruthy();
    expect(vars["--on-accent"]).toBeTruthy();
  });

  for (const [fg, bg] of PAIRS) {
    it(`${fg} on ${bg} meets AA 4.5:1`, () => {
      expect(pairContrast(vars, fg, bg)).toBeGreaterThanOrEqual(4.5);
    });
  }
});
