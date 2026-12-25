import type { ObjectId } from "mongodb";

/** Known adapters plus a structured-data fallback for any public ecommerce domain. */
export type StoreKey = "amazon" | "flipkart" | "myntra" | "ajio" | "other";

export type ProductDocument = {
  _id?: ObjectId;
  url: string;
  normalizedUrl: string;
  userId?: string;
  store: StoreKey;
  storeLabel?: string;
  title: string;
  imageUrl?: string;
  currency: string;
  active: boolean;
  scanEveryHours: number;
  nextScanAt: Date;
  lastScannedAt?: Date;
  lastAttemptAt?: Date;
  scanLockUntil?: Date | null;
  scanStartedAt?: Date;
  failureCount?: number;
  lastPrice?: number;
  /** Retailer-stated MRP from the latest genuine scan (reference only). */
  mrp?: number;
  /** When the stored MRP was last observed in a genuine scan. */
  mrpObservedAt?: Date;
  /** True when the retailer MRP looks inflated against our observed prices. */
  mrpSuspicious?: boolean;
  /** Opt-in random token for a public read-only share page; absent = private. */
  shareToken?: string;
  targetPrice?: number;
  targetPriceReached?: boolean;
  targetAlertEnabled?: boolean;
  /** Hysteresis state for the automatic low-price email alert: true once a
   * low-price alert has fired for the current episode, reset when the price
   * recovers to the re-arm threshold. Only maintained for accounts with an
   * email (guests never receive alerts). */
  autoLowAlertReached?: boolean;
  lastError?: string;
  createdAt: Date;
  updatedAt: Date;
};

/** Offer-scoped availability. `unknown` is deliberately distinct from
 * `out_of_stock`: availability must come from the selected offer, never from
 * whole-page text that may belong to a recommendation or footer. */
export type Availability = "in_stock" | "out_of_stock" | "unknown";

export type PriceSampleDocument = {
  _id?: ObjectId;
  productId: ObjectId;
  price: number;
  currency: string;
  availability?: Availability;
  inStock?: boolean;
  source: "direct" | "proxy" | "historical" | "mrp-baseline";
  capturedAt: Date;
  createdAt: Date;
};

export type ScanResult = {
  title: string;
  price: number;
  mrp?: number;
  discountPercent?: number;
  currency: string;
  imageUrl?: string;
  availability?: Availability;
  inStock?: boolean;
  /** How the price was extracted (structured data, meta, store adapter, …). */
  extractionMethod?: string;
  /** True when the parsed offer was bound to the product identity in the
   * requested URL. False means a single priced candidate was accepted without
   * verifiable identity (the page exposed no identity fields). */
  identityVerified?: boolean;
  source: "direct" | "proxy";
  /** Fetch attempts used (1 = no retry). Operational signal only. */
  attempts?: number;
};

export type DealVerdict = "buy_now" | "fair_price" | "wait";

export type BuyAdvice = {
  verdict: DealVerdict;
  headline: string;
  reason: string;
  score: number;
  /** Position of the current price within the observed min–max range (0–100).
   * This is a range position, NOT an empirical percentile. */
  rangePosition: number;
  recentTrend: "falling" | "stable" | "rising";
  recentChangeAmount?: number;
  potentialSavings?: number;
  /** True when there is not yet enough evidence (observation count and span)
   * for a buy recommendation — the advice falls back to a building-history
   * state instead of confident claims. */
  limitedHistory?: boolean;
};

export type AlertEventKind = "target" | "auto_low";

export type AlertEmailStatus =
  | "sent"
  | "failed"
  | "disabled"
  | "unconfigured"
  | "no_recipient";

/** Price alert event. Created only when a genuine scan observes a price
 * crossing the user's target or dropping below the automatic low-price
 * threshold. Emails are sent best-effort and the delivery outcome is stored
 * for honest UI copy; the in-app event is always kept. */
export type AlertEventDocument = {
  _id?: ObjectId;
  productId: ObjectId;
  userId: string;
  /** Missing on legacy events = "target". */
  kind?: AlertEventKind;
  /** Manual target, or the computed low-price threshold for `auto_low`. */
  target: number;
  /** Normal tracked price used by the automatic low-price rule. */
  baseline?: number;
  /** Actual percentage below the baseline at the crossing. */
  dropPercent?: number;
  observedPrice: number;
  currency: string;
  observedAt: Date;
  emailStatus?: AlertEmailStatus;
  emailedAt?: Date;
  readAt?: Date;
  createdAt: Date;
};

/** Serialized alert event for client components. */
export type AlertEventView = {
  id: string;
  productId: string;
  productTitle: string;
  productStoreLabel?: string;
  kind: AlertEventKind;
  target: number;
  baseline?: number;
  dropPercent?: number;
  observedPrice: number;
  currency: string;
  observedAt: string;
  emailStatus?: AlertEmailStatus;
  read: boolean;
};

export type PriceEventKind = "drop" | "rise";

/** Genuine observed price change between two consecutive scans. */
export type PriceEventDocument = {
  _id?: ObjectId;
  productId: ObjectId;
  userId?: string;
  kind: PriceEventKind;
  fromPrice: number;
  toPrice: number;
  changeAmount: number;
  changePercent: number;
  currency: string;
  observedAt: Date;
  createdAt: Date;
};

export type PriceEventView = {
  id: string;
  kind: PriceEventKind;
  fromPrice: number;
  toPrice: number;
  changeAmount: number;
  changePercent: number;
  currency: string;
  observedAt: string;
};

/** One manually added store link compared side by side with a tracked product. */
export type CompareLinkDocument = {
  _id?: ObjectId;
  productId: ObjectId;
  userId: string;
  url: string;
  normalizedUrl: string;
  store: StoreKey;
  storeLabel?: string;
  title?: string;
  imageUrl?: string;
  price?: number;
  currency?: string;
  mrp?: number;
  available?: boolean;
  lastCheckedAt?: Date;
  lastError?: string;
  createdAt: Date;
  updatedAt: Date;
};

export type CompareLinkView = {
  id: string;
  url: string;
  store: StoreKey;
  storeLabel: string;
  title?: string;
  imageUrl?: string;
  price?: number;
  currency?: string;
  mrp?: number;
  lastCheckedAt?: string;
  lastError?: string;
};

/** Opt-in browser push subscription for a signed-in account. */
export type PushSubscriptionDocument = {
  _id?: ObjectId;
  userId: string;
  endpoint: string;
  expirationTime?: number | null;
  keys: { p256dh: string; auth: string };
  createdAt: Date;
  updatedAt: Date;
};

export type PriceStats = {
  sampleCount: number;
  highest?: { price: number; capturedAt: string };
  lowest?: { price: number; capturedAt: string };
  common?: { price: number; occurrences: number; percentage: number };
  current?: { price: number; capturedAt: string };
  /** Retailer-stated MRP from the latest scan — reference only. */
  mrp?: number;
  changes: {
    count: number;
    averageHoursBetweenChanges?: number;
    averageDaysBetweenChanges?: number;
    description: string;
  };
  advice?: BuyAdvice;
  /** Aggregates over the ENTIRE observed history, not just the display
   * window (latest `HISTORY_WINDOW_LIMIT` samples). */
  fullRange?: {
    sampleCount: number;
    highest?: { price: number; capturedAt: string };
    lowest?: { price: number; capturedAt: string };
  };
};
