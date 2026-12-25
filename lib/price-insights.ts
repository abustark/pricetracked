import { ObjectId } from "mongodb";
import { OBSERVED_SOURCES } from "@/lib/analytics";
import {
  BASELINE_SAMPLE_LIMIT,
  BASELINE_WINDOW_DAYS,
  MIN_BASELINE_SAMPLES,
  MIN_BASELINE_SPAN_DAYS,
  computeNormalPrice,
  getLowDropPercent,
  percentile,
  type ObservedPricePoint
} from "@/lib/deal-alerts";
import { getDb } from "@/lib/db";

/**
 * Genuine deal scoring from our own observed price history.
 *
 * Store MRP is deliberately NOT an input here: retailers can inflate MRP, so a
 * "real drop" is only ever measured against what the product has actually sold
 * for in our direct/proxy observations.
 *
 * - Usual price = 75th percentile of genuine observations from the last 90
 *   days once there are ≥5 observations spanning ≥7 days.
 * - Real drop = current price at or below the same low threshold used by the
 *   automatic low-price rule (default 20% below the usual price).
 * - Confidence: building (<5 obs or <7 days), emerging (≥5 obs / ≥7 days),
 *   established (≥10 obs and ≥14 days).
 * - Lowest in 90 days only when the current price really is the minimum
 *   genuine observation in that window (at least 2 observations).
 */

export type DealConfidence = "none" | "building" | "emerging" | "established";

export type PriceInsight = {
  currentPrice?: number;
  /** P75 baseline — present only once the evidence gate (≥5 obs / ≥7 days) is met. */
  usualPrice?: number;
  median?: number;
  p25?: number;
  lowest90d?: { price: number; capturedAt: string };
  percentBelowUsual?: number;
  isLowestIn90Days: boolean;
  isRealDrop: boolean;
  confidence: DealConfidence;
  sampleCount: number;
  spanDays: number;
  dropPercent: number;
  lowThreshold?: number;
};

const DAY_MS = 24 * 60 * 60 * 1000;
const ESTABLISHED_MIN_SAMPLES = 10;
const ESTABLISHED_MIN_SPAN_DAYS = 14;

export function computePriceInsight(
  samples: ObservedPricePoint[],
  options: { now: Date; currentPrice?: number; dropPercent?: number }
): PriceInsight {
  const dropPercent = options.dropPercent ?? getLowDropPercent();
  const cutoff = options.now.getTime() - BASELINE_WINDOW_DAYS * DAY_MS;

  const window = samples
    .filter(
      (sample) =>
        Number.isFinite(sample.price) &&
        sample.price > 0 &&
        sample.capturedAt instanceof Date &&
        !Number.isNaN(sample.capturedAt.getTime()) &&
        sample.capturedAt.getTime() >= cutoff &&
        sample.capturedAt.getTime() <= options.now.getTime()
    )
    .sort((a, b) => a.capturedAt.getTime() - b.capturedAt.getTime());

  if (window.length === 0) {
    return {
      isLowestIn90Days: false,
      isRealDrop: false,
      confidence: "none",
      sampleCount: 0,
      spanDays: 0,
      dropPercent
    };
  }

  const prices = window.map((sample) => sample.price).sort((a, b) => a - b);
  const spanDays =
    (window[window.length - 1].capturedAt.getTime() - window[0].capturedAt.getTime()) / DAY_MS;
  const currentPrice = options.currentPrice ?? window[window.length - 1].price;
  const normal = computeNormalPrice(window, { now: options.now, currentPrice, dropPercent });
  const lowest = window.reduce((best, item) => (item.price < best.price ? item : best), window[0]);

  const hasBaselineEvidence =
    window.length >= MIN_BASELINE_SAMPLES && spanDays >= MIN_BASELINE_SPAN_DAYS;
  const confidence: DealConfidence =
    window.length >= ESTABLISHED_MIN_SAMPLES && spanDays >= ESTABLISHED_MIN_SPAN_DAYS
      ? "established"
      : hasBaselineEvidence
        ? "emerging"
        : "building";

  const usualPrice = hasBaselineEvidence ? normal.baseline : undefined;
  const isRealDrop =
    hasBaselineEvidence &&
    normal.lowThreshold != null &&
    currentPrice <= normal.lowThreshold;
  const isLowestIn90Days = window.length >= 2 && currentPrice <= lowest.price;

  return {
    currentPrice,
    usualPrice,
    median: percentile(prices, 0.5),
    p25: percentile(prices, 0.25),
    lowest90d: { price: lowest.price, capturedAt: lowest.capturedAt.toISOString() },
    percentBelowUsual:
      usualPrice && usualPrice > 0
        ? Math.round(((usualPrice - currentPrice) / usualPrice) * 100)
        : undefined,
    isLowestIn90Days,
    isRealDrop,
    confidence,
    sampleCount: window.length,
    spanDays: Math.round(spanDays * 10) / 10,
    dropPercent,
    lowThreshold: normal.lowThreshold
  };
}

/**
 * Load genuine 90-day observations for a set of products and compute their
 * insights in one query. Failures degrade to an empty map so read paths never
 * break just because the sample collection is unavailable.
 */
export async function loadPriceInsights(
  products: Array<{ _id?: ObjectId; lastPrice?: number }>,
  now = new Date()
): Promise<Map<string, PriceInsight>> {
  const result = new Map<string, PriceInsight>();
  const ids = products.map((product) => product._id).filter((id): id is ObjectId => Boolean(id));
  if (ids.length === 0) return result;

  try {
    const db = await getDb();
    const cutoff = new Date(now.getTime() - BASELINE_WINDOW_DAYS * DAY_MS);
    const samples = await db
      .collection("price_samples")
      .find({
        productId: { $in: ids },
        source: { $in: [...OBSERVED_SOURCES] },
        capturedAt: { $gte: cutoff, $lte: now }
      })
      .sort({ capturedAt: 1 })
      .toArray();

    const grouped = new Map<string, ObservedPricePoint[]>();
    for (const raw of samples as Array<{
      productId?: ObjectId;
      price?: number;
      capturedAt?: Date;
    }>) {
      if (!raw?.productId) continue;
      const key = raw.productId.toString();
      const list = grouped.get(key) ?? [];
      if (list.length < BASELINE_SAMPLE_LIMIT) {
        list.push({ price: Number(raw.price), capturedAt: raw.capturedAt as Date });
      }
      grouped.set(key, list);
    }

    for (const product of products) {
      if (!product._id) continue;
      const key = product._id.toString();
      result.set(
        key,
        computePriceInsight(grouped.get(key) ?? [], {
          now,
          currentPrice: product.lastPrice
        })
      );
    }
  } catch {
    return new Map();
  }

  return result;
}

/* -------------------------------------------------------------------------- */
/*  MRP sanity layer                                                          */
/* -------------------------------------------------------------------------- */

export type MrpAssessment = {
  /** Retailer-stated MRP when it is above the observed price, else undefined. */
  mrp?: number;
  /** Difference between MRP and price (information only — never a deal claim). */
  difference?: number;
  /** True when the retailer MRP looks inflated against our observed prices. */
  suspicious: boolean;
  reasons: string[];
};

export const MRP_SUSPICIOUS_RATIO = 2.5;
export const MRP_SUSPICIOUS_DISCOUNT_PERCENT = 80;
const STABLE_PRICE_SPREAD_RATIO = 0.1;

/**
 * Assess a retailer-stated MRP using our own observed prices only.
 *
 * A retailer MRP is flagged as suspicious when:
 * - it is more than 2.5× the median genuine observed price (requires at least
 *   one observation), or
 * - it implies an 80%+ discount while our observed price has been stable
 *   (spread ≤10% of the median, or fewer than two observations).
 */
export function assessMrp(input: {
  mrp?: number;
  price?: number;
  observedPrices?: number[];
}): MrpAssessment {
  const observed = (input.observedPrices ?? []).filter(
    (value) => Number.isFinite(value) && value > 0
  );
  const price =
    input.price != null && Number.isFinite(input.price) && input.price > 0
      ? input.price
      : observed[observed.length - 1];
  const rawMrp =
    input.mrp != null && Number.isFinite(input.mrp) && input.mrp > 0 ? input.mrp : undefined;

  if (rawMrp == null || price == null || rawMrp <= price) {
    return { suspicious: false, reasons: [] };
  }

  const prices = observed.length > 0 ? observed : [price];
  const sorted = [...prices].sort((a, b) => a - b);
  const median = percentile(sorted, 0.5);
  const reasons: string[] = [];

  if (median > 0 && rawMrp > median * MRP_SUSPICIOUS_RATIO) {
    reasons.push("mrp_far_above_observed_median");
  }

  const discountPercent = ((rawMrp - price) / rawMrp) * 100;
  const spread = median > 0 ? (sorted[sorted.length - 1] - sorted[0]) / median : 0;
  const priceStable = sorted.length < 2 || spread <= STABLE_PRICE_SPREAD_RATIO;
  if (discountPercent >= MRP_SUSPICIOUS_DISCOUNT_PERCENT && priceStable) {
    reasons.push("deep_discount_on_stable_price");
  }

  return {
    mrp: rawMrp,
    difference: rawMrp - price,
    suspicious: reasons.length > 0,
    reasons
  };
}

/* -------------------------------------------------------------------------- */
/*  Outlier detection                                                         */
/* -------------------------------------------------------------------------- */

/** A single-scan price change of 80% or more is treated as a likely parse error. */
export const PRICE_OUTLIER_CHANGE_RATIO = 0.8;

export function isPriceOutlier(priorPrice: number | undefined, nextPrice: number): boolean {
  if (priorPrice == null || !Number.isFinite(priorPrice) || priorPrice <= 0) return false;
  if (!Number.isFinite(nextPrice) || nextPrice <= 0) return false;
  return Math.abs(nextPrice - priorPrice) / priorPrice >= PRICE_OUTLIER_CHANGE_RATIO;
}
