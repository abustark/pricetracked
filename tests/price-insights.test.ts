import { describe, expect, it } from "vitest";
import { assessMrp, computePriceInsight, isPriceOutlier } from "@/lib/price-insights";

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date("2026-12-20T00:00:00.000Z");

function points(prices: number[], startDayAgo = 30, stepDays = 4) {
  return prices.map((price, index) => ({
    price,
    capturedAt: new Date(NOW.getTime() - (startDayAgo - index * stepDays) * DAY)
  }));
}

describe("computePriceInsight", () => {
  it("marks a genuine 20%+ drop below the P75 usual price as a real drop", () => {
    const samples = points([1000, 1000, 1000, 900, 1000, 1000], 30, 5);
    const insight = computePriceInsight(samples, { now: NOW, currentPrice: 750, dropPercent: 20 });

    expect(insight.usualPrice).toBe(1000);
    expect(insight.percentBelowUsual).toBe(25);
    expect(insight.isRealDrop).toBe(true);
    expect(insight.isLowestIn90Days).toBe(true);
    expect(insight.confidence).toBe("emerging");
  });

  it("refuses real-drop claims while history is still building", () => {
    const samples = points([1000, 1000], 2, 1);
    const insight = computePriceInsight(samples, { now: NOW, currentPrice: 500, dropPercent: 20 });

    expect(insight.confidence).toBe("building");
    expect(insight.usualPrice).toBeUndefined();
    expect(insight.isRealDrop).toBe(false);
  });

  it("returns an empty insight with no observations", () => {
    const insight = computePriceInsight([], { now: NOW, currentPrice: 500 });
    expect(insight.confidence).toBe("none");
    expect(insight.isLowestIn90Days).toBe(false);
  });
});

describe("assessMrp", () => {
  it("flags an MRP above 2.5x the observed median", () => {
    const result = assessMrp({ mrp: 5000, price: 1000, observedPrices: [1000, 1000, 1100] });
    expect(result.suspicious).toBe(true);
    expect(result.reasons).toContain("mrp_far_above_observed_median");
  });

  it("flags 80%+ discount on a stable observed price", () => {
    const result = assessMrp({ mrp: 10000, price: 1500, observedPrices: [1500, 1520] });
    expect(result.suspicious).toBe(true);
    expect(result.reasons).toContain("deep_discount_on_stable_price");
  });

  it("does not flag a plausible MRP", () => {
    const result = assessMrp({ mrp: 2200, price: 1800, observedPrices: [1800, 2000, 2100] });
    expect(result.suspicious).toBe(false);
    expect(result.reasons).toEqual([]);
  });
});

describe("isPriceOutlier", () => {
  it("rejects single-scan jumps of 80% or more and accepts normal changes", () => {
    expect(isPriceOutlier(1000, 2000)).toBe(true);
    expect(isPriceOutlier(1000, 100)).toBe(true);
    expect(isPriceOutlier(1000, 1300)).toBe(false);
    expect(isPriceOutlier(undefined, 1300)).toBe(false);
  });
});
