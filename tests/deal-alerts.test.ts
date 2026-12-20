import { afterEach, describe, expect, it, vi } from "vitest";
import {
  computeNormalPrice,
  evaluateLowPriceAlert,
  getLowDropPercent,
  percentile,
  type ObservedPricePoint
} from "@/lib/deal-alerts";

const NOW = new Date("2026-12-20T12:00:00.000Z");
const DAY = 24 * 60 * 60 * 1000;

function point(price: number, daysAgo: number): ObservedPricePoint {
  return { price, capturedAt: new Date(NOW.getTime() - daysAgo * DAY) };
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("percentile", () => {
  it("interpolates linearly", () => {
    expect(percentile([10, 20, 30, 40], 0.75)).toBe(32.5);
  });

  it("returns the single value or zero for empty", () => {
    expect(percentile([42], 0.75)).toBe(42);
    expect(percentile([], 0.75)).toBe(0);
  });
});

describe("computeNormalPrice", () => {
  it("uses the highest observed price before enough evidence exists", () => {
    const samples = [point(12000, 2), point(13000, 1)];
    const result = computeNormalPrice(samples, { now: NOW, currentPrice: 10400 });

    expect(result.source).toBe("max");
    expect(result.baseline).toBe(13000);
    expect(result.lowThreshold).toBe(10400);
    expect(result.rearmThreshold).toBe(11050);
  });

  it("uses the 75th percentile once 5+ observations span 7+ days", () => {
    const samples = [
      point(12000, 9),
      point(12200, 8),
      point(12500, 7),
      point(12600, 6),
      point(12800, 5),
      point(13000, 1)
    ];
    const result = computeNormalPrice(samples, { now: NOW, currentPrice: 9800 });

    expect(result.source).toBe("p75");
    expect(result.baseline).toBe(12750);
    expect(result.lowThreshold).toBe(10200);
    expect(result.rearmThreshold).toBe(10838);
    expect(result.actualDropPercent).toBe(23);
    expect(result.sampleCount).toBe(6);
  });

  it("ignores observations outside the 90-day window and in the future", () => {
    const samples = [
      point(20000, 120),
      point(9000, -1),
      point(12000, 10),
      point(12500, 9),
      point(12600, 8)
    ];
    const result = computeNormalPrice(samples, { now: NOW, currentPrice: 10000 });

    expect(result.sampleCount).toBe(3);
    expect(result.source).toBe("max");
    expect(result.baseline).toBe(12600);
  });

  it("returns no baseline without usable samples", () => {
    const result = computeNormalPrice([], { now: NOW, currentPrice: 10000 });
    expect(result.source).toBe("none");
    expect(result.baseline).toBeUndefined();
    expect(result.lowThreshold).toBeUndefined();
  });
});

describe("evaluateLowPriceAlert", () => {
  const baselineSamples = [
    point(12000, 9),
    point(12200, 8),
    point(12500, 7),
    point(12600, 6),
    point(12800, 5),
    point(13000, 1)
  ];

  it("triggers when the price enters the low zone for the first time", () => {
    const result = evaluateLowPriceAlert({
      samples: baselineSamples,
      currentPrice: 10200,
      now: NOW
    });
    expect(result.isLow).toBe(true);
    expect(result.shouldTrigger).toBe(true);
  });

  it("does not trigger above the low threshold", () => {
    const result = evaluateLowPriceAlert({
      samples: baselineSamples,
      currentPrice: 10201,
      now: NOW
    });
    expect(result.isLow).toBe(false);
    expect(result.shouldTrigger).toBe(false);
  });

  it("stays disarmed while the price sits low or only partly recovers", () => {
    const stillLow = evaluateLowPriceAlert({
      samples: baselineSamples,
      currentPrice: 9800,
      previouslyReached: true,
      now: NOW
    });
    expect(stillLow.isLow).toBe(true);
    expect(stillLow.shouldTrigger).toBe(false);
    expect(stillLow.isRearmed).toBe(false);

    const partialRecovery = evaluateLowPriceAlert({
      samples: baselineSamples,
      currentPrice: 10500,
      previouslyReached: true,
      now: NOW
    });
    expect(partialRecovery.isLow).toBe(false);
    expect(partialRecovery.isRearmed).toBe(false);
    expect(partialRecovery.shouldTrigger).toBe(false);
  });

  it("re-arms once the price recovers near normal and then triggers on a later drop", () => {
    const recovered = evaluateLowPriceAlert({
      samples: baselineSamples,
      currentPrice: 10838,
      previouslyReached: true,
      now: NOW
    });
    expect(recovered.isRearmed).toBe(true);

    const nextDrop = evaluateLowPriceAlert({
      samples: baselineSamples,
      currentPrice: 10000,
      previouslyReached: false,
      now: NOW
    });
    expect(nextDrop.shouldTrigger).toBe(true);
  });

  it("honours a custom drop percentage", () => {
    const at25 = evaluateLowPriceAlert({
      samples: baselineSamples,
      currentPrice: 9800,
      dropPercent: 25,
      now: NOW
    });
    // 25% below 12750 = 9562.5, so 9800 is not low enough.
    expect(at25.lowThreshold).toBe(9562);
    expect(at25.isLow).toBe(false);
  });
});

describe("getLowDropPercent", () => {
  it("defaults to 20 and clamps the env override to 5-80", () => {
    vi.stubEnv("ALERT_LOW_DROP_PERCENT", "");
    expect(getLowDropPercent()).toBe(20);

    vi.stubEnv("ALERT_LOW_DROP_PERCENT", "25");
    expect(getLowDropPercent()).toBe(25);

    vi.stubEnv("ALERT_LOW_DROP_PERCENT", "1");
    expect(getLowDropPercent()).toBe(5);

    vi.stubEnv("ALERT_LOW_DROP_PERCENT", "not-a-number");
    expect(getLowDropPercent()).toBe(20);

    vi.stubEnv("ALERT_LOW_DROP_PERCENT", "200");
    expect(getLowDropPercent()).toBe(80);
  });
});
