import { describe, expect, it } from "vitest";
import { downsampleChartSamples } from "@/lib/chart-utils";

describe("downsampleChartSamples", () => {
  it("returns the original array when within the cap", () => {
    const samples = Array.from({ length: 10 }, (_, i) => ({ price: 100 + i }));
    expect(downsampleChartSamples(samples, 20)).toBe(samples);
  });

  it("preserves endpoints, the lowest and highest samples", () => {
    const samples = Array.from({ length: 500 }, (_, i) => ({
      price: 1000 + Math.sin(i / 7) * 120,
      index: i
    }));
    samples[137].price = 12; // lowest
    samples[411].price = 99999; // highest

    const result = downsampleChartSamples(samples, 40);
    expect(result.length).toBeLessThanOrEqual(40);
    expect(result.length).toBeGreaterThan(2);
    expect(result[0]).toBe(samples[0]);
    expect(result[result.length - 1]).toBe(samples[samples.length - 1]);
    expect(result).toContain(samples[137]);
    expect(result).toContain(samples[411]);
  });

  it("keeps chronological order after selecting points", () => {
    const samples = Array.from({ length: 200 }, (_, i) => ({ price: 100 + i }));
    const result = downsampleChartSamples(samples, 30);
    for (let i = 1; i < result.length; i += 1) {
      expect(result[i].price).toBeGreaterThanOrEqual(result[i - 1].price);
    }
  });
});
