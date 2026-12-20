/**
 * Automatic low-price detection for email reminders.
 *
 * The rule is deliberately simple and explainable:
 *
 * - **Normal price (baseline):** the 75th percentile of genuine observed prices
 *   from the last 90 days once there are at least 5 observations spanning 7+
 *   days. Before that evidence exists, the highest genuine observed price is
 *   used. P75 approximates the price the product usually sells at, while
 *   ignoring one-off spikes and the minority of days spent on sale.
 * - **Low zone:** the current observed price is at or below
 *   `baseline * (1 - dropPercent / 100)` — 20% below normal by default.
 * - **Re-arm:** after an alert fires, the product stays in the "already
 *   alerted" state until the price recovers to within
 *   `dropPercent - 5` percentage points of normal (15% below by default).
 *   That hysteresis prevents repeat emails while a price simply sits low.
 *
 * Only genuine `direct` / `proxy` observations are passed in by the scanner.
 */

export const DEFAULT_LOW_DROP_PERCENT = 20;
export const LOW_REARM_HYSTERESIS_PERCENT = 5;
export const MIN_BASELINE_SAMPLES = 5;
export const MIN_BASELINE_SPAN_DAYS = 7;
export const BASELINE_WINDOW_DAYS = 90;
export const BASELINE_SAMPLE_LIMIT = 500;

const DAY_MS = 24 * 60 * 60 * 1000;

export type ObservedPricePoint = {
  price: number;
  capturedAt: Date;
};

export type BaselineSource = "p75" | "max" | "none";

export type NormalPriceResult = {
  baseline?: number;
  source: BaselineSource;
  sampleCount: number;
  spanDays: number;
  /** Highest price that still counts as "low" (inclusive). */
  lowThreshold?: number;
  /** Price at or above which a fired alert re-arms. */
  rearmThreshold?: number;
  /** Configured drop percentage that defines the low zone. */
  dropPercent: number;
  /** How far the current price sits below the baseline (rounded). */
  actualDropPercent?: number;
};

export type LowPriceEvaluation = NormalPriceResult & {
  isLow: boolean;
  isRearmed: boolean;
  shouldTrigger: boolean;
};

/** Env-tunable threshold, clamped to a sane 5–80% range. Default 20%. */
export function getLowDropPercent(): number {
  const rawText = (process.env.ALERT_LOW_DROP_PERCENT || "").trim();
  if (!rawText) return DEFAULT_LOW_DROP_PERCENT;
  const raw = Number(rawText);
  if (!Number.isFinite(raw)) return DEFAULT_LOW_DROP_PERCENT;
  return Math.min(80, Math.max(5, Math.round(raw)));
}

/** Linear-interpolation percentile over an ascending array. */
export function percentile(sortedValues: number[], fraction: number): number {
  if (sortedValues.length === 0) return 0;
  if (sortedValues.length === 1) return sortedValues[0];

  const position = (sortedValues.length - 1) * fraction;
  const lower = Math.floor(position);
  const upper = Math.ceil(position);
  if (lower === upper) return sortedValues[lower];

  return sortedValues[lower] + (sortedValues[upper] - sortedValues[lower]) * (position - lower);
}

export function computeNormalPrice(
  samples: ObservedPricePoint[],
  options: { now: Date; currentPrice?: number; dropPercent?: number }
): NormalPriceResult {
  const dropPercent = options.dropPercent ?? DEFAULT_LOW_DROP_PERCENT;
  const cutoff = options.now.getTime() - BASELINE_WINDOW_DAYS * DAY_MS;

  const inWindow = samples
    .filter(
      (sample) =>
        Number.isFinite(sample.price) &&
        sample.price > 0 &&
        sample.capturedAt.getTime() >= cutoff &&
        sample.capturedAt.getTime() <= options.now.getTime()
    )
    .sort((a, b) => a.capturedAt.getTime() - b.capturedAt.getTime());

  if (inWindow.length === 0) {
    return { source: "none", sampleCount: 0, spanDays: 0, dropPercent };
  }

  const prices = inWindow.map((sample) => sample.price).sort((a, b) => a - b);
  const spanDays =
    (inWindow[inWindow.length - 1].capturedAt.getTime() - inWindow[0].capturedAt.getTime()) / DAY_MS;
  const usePercentile =
    inWindow.length >= MIN_BASELINE_SAMPLES && spanDays >= MIN_BASELINE_SPAN_DAYS;
  const baseline = usePercentile ? percentile(prices, 0.75) : prices[prices.length - 1];
  const rearmDropPercent = Math.max(0, dropPercent - LOW_REARM_HYSTERESIS_PERCENT);

  const result: NormalPriceResult = {
    baseline,
    source: usePercentile ? "p75" : "max",
    sampleCount: inWindow.length,
    spanDays,
    // Floor the trigger so the displayed threshold and the comparison agree.
    lowThreshold: Math.floor(baseline * (1 - dropPercent / 100)),
    rearmThreshold: Math.ceil(baseline * (1 - rearmDropPercent / 100)),
    dropPercent
  };

  if (options.currentPrice != null && baseline > 0) {
    result.actualDropPercent = Math.round(((baseline - options.currentPrice) / baseline) * 100);
  }

  return result;
}

export function evaluateLowPriceAlert(input: {
  samples: ObservedPricePoint[];
  currentPrice: number;
  previouslyReached?: boolean;
  dropPercent?: number;
  now: Date;
}): LowPriceEvaluation {
  const normal = computeNormalPrice(input.samples, {
    now: input.now,
    currentPrice: input.currentPrice,
    dropPercent: input.dropPercent
  });
  const isLow = normal.lowThreshold != null && input.currentPrice <= normal.lowThreshold;
  const isRearmed = normal.rearmThreshold != null && input.currentPrice >= normal.rearmThreshold;

  return {
    ...normal,
    isLow,
    isRearmed,
    shouldTrigger: isLow && input.previouslyReached !== true
  };
}
