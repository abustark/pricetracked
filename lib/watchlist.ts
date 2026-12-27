import { OBSERVED_SOURCES } from "@/lib/analytics";
import { getDb } from "@/lib/db";
import { loadPriceInsights, type PriceInsight } from "@/lib/price-insights";
import { getStaleThresholdMs } from "@/lib/schedule";
import type { PriceSampleDocument, ProductDocument } from "@/lib/types";

export type ProductStatus = "fresh" | "stale" | "error" | "paused";

export type ProductWithInsight = ProductDocument & {
  status: ProductStatus;
  insight?: PriceInsight;
  /** Downsampled recent genuine observations for the tiny list sparkline. */
  sparkline?: number[];
};

export type WatchlistQuery = {
  q?: string;
  store?: string;
  status?: string;
  sort?: string;
  page?: number;
  limit?: number;
};

export type WatchlistPage = {
  products: ProductWithInsight[];
  total: number;
  stores: string[];
};

/**
 * Freshness/status for a product, derived from stored state:
 * paused (rule off) → error (last scan failed) → stale (past the effective
 * cadence since the last successful scan) → fresh.
 */
export function productStatus(product: ProductDocument, now: number): ProductStatus {
  if (!product.active) return "paused";
  if (product.lastError) return "error";
  if (!product.lastScannedAt) return "stale";
  const thresholdMs = getStaleThresholdMs(product.scanEveryHours);
  return now - product.lastScannedAt.getTime() > thresholdMs ? "stale" : "fresh";
}

function sortProducts<T extends ProductWithInsight>(products: T[], sort: string): T[] {
  const sorted = [...products];
  if (sort === "title") {
    sorted.sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: "base" }));
  } else if (sort === "target") {
    // Target proximity: products with a target first, ordered by how close
    // the last accepted price is to it.
    sorted.sort((a, b) => {
      const aTarget =
        a.targetPrice !== undefined && a.lastPrice !== undefined
          ? a.targetPrice - a.lastPrice
          : Number.POSITIVE_INFINITY;
      const bTarget =
        b.targetPrice !== undefined && b.lastPrice !== undefined
          ? b.targetPrice - b.lastPrice
          : Number.POSITIVE_INFINITY;
      return aTarget - bTarget;
    });
  } else if (sort === "drop") {
    // Genuine observed drops vs the product's usual price (P75 baseline).
    sorted.sort((a, b) => {
      const aReal = a.insight?.isRealDrop ? 1 : 0;
      const bReal = b.insight?.isRealDrop ? 1 : 0;
      if (aReal !== bReal) return bReal - aReal;
      const aPct = a.insight?.percentBelowUsual;
      const bPct = b.insight?.percentBelowUsual;
      if (aPct != null && bPct != null && aPct !== bPct) return bPct - aPct;
      if (aPct != null && bPct == null) return -1;
      if (aPct == null && bPct != null) return 1;
      return (b.lastScannedAt?.getTime() ?? 0) - (a.lastScannedAt?.getTime() ?? 0);
    });
  } else if (sort === "lowest") {
    // Genuine 90-day lows first, then biggest drop below usual.
    sorted.sort((a, b) => {
      const aLow = a.insight?.isLowestIn90Days ? 1 : 0;
      const bLow = b.insight?.isLowestIn90Days ? 1 : 0;
      if (aLow !== bLow) return bLow - aLow;
      const aPct = a.insight?.percentBelowUsual;
      const bPct = b.insight?.percentBelowUsual;
      if (aPct != null && bPct != null && aPct !== bPct) return bPct - aPct;
      if (aPct != null && bPct == null) return -1;
      if (aPct == null && bPct != null) return 1;
      return (b.lastScannedAt?.getTime() ?? 0) - (a.lastScannedAt?.getTime() ?? 0);
    });
  } else {
    // Default: latest accepted observation first.
    sorted.sort((a, b) => {
      const aTime = a.lastScannedAt?.getTime() ?? 0;
      const bTime = b.lastScannedAt?.getTime() ?? 0;
      return bTime - aTime;
    });
  }
  return sorted;
}

/**
 * Paginated, filtered watchlist query. Per-user watchlists are bounded by
 * MAX_PRODUCTS_PER_USER (cap 100), so loading the viewer's products and
 * filtering in memory is simple and honest — no silent truncation beyond
 * the quota.
 */
export async function queryWatchlist(userId: string, query: WatchlistQuery = {}): Promise<WatchlistPage> {
  const db = await getDb();
  const products = db.collection<ProductDocument>("products");

  const filter: Record<string, unknown> = { userId };
  const q = query.q?.trim() ?? "";
  if (q) {
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.$or = [
      { title: { $regex: escaped, $options: "i" } },
      { url: { $regex: escaped, $options: "i" } },
      { normalizedUrl: { $regex: escaped, $options: "i" } }
    ];
  }
  if (query.store) filter.store = query.store;

  const all = await products.find(filter).toArray();
  const now = new Date();
  const insights = await loadPriceInsights(all, now);

  const withStatus: ProductWithInsight[] = all.map((product) => ({
    ...product,
    status: productStatus(product, now.getTime()),
    insight: product._id ? insights.get(product._id.toString()) : undefined
  }));
  const filtered = withStatus.filter((product) => {
    const status = query.status;
    if (!status || status === "all") return true;
    if (status === "reached") {
      return Boolean(
        product.targetPriceReached ||
          (product.targetPrice != null && product.lastPrice != null && product.lastPrice <= product.targetPrice)
      );
    }
    if (status === "drop") return product.insight?.isRealDrop === true;
    if (status === "attention") return product.status === "stale" || product.status === "error";
    return product.status === status;
  });

  const sorted = sortProducts(filtered, query.sort ?? "latest");
  const total = sorted.length;
  const limit = Math.min(100, Math.max(1, query.limit ?? 20));
  const page = Math.max(1, query.page ?? 1);
  const start = (page - 1) * limit;

  const pageProducts = sorted.slice(start, start + limit);
  const sparklines = await loadSparklines(pageProducts.map((product) => product._id));
  const productsWithSparklines = pageProducts.map((product) => ({
    ...product,
    sparkline: product._id ? sparklines.get(product._id.toString()) : undefined
  }));

  return {
    products: productsWithSparklines,
    total,
    stores: [...new Set(all.map((product) => product.store))].sort()
  };
}

/**
 * Tiny recent observed series for list sparklines. Best-effort: any failure
 * simply omits the decorative sparkline rather than breaking the watchlist.
 */
async function loadSparklines(ids: Array<ProductDocument["_id"]>): Promise<Map<string, number[]>> {
  const result = new Map<string, number[]>();
  const validIds = ids.filter((id): id is NonNullable<typeof id> => Boolean(id));
  if (validIds.length === 0) return result;
  try {
    const db = await getDb();
    const samples = db.collection<PriceSampleDocument>("price_samples");
    await Promise.all(
      validIds.map(async (id) => {
        try {
          const rows = await samples
            .find({ productId: id, source: { $in: [...OBSERVED_SOURCES] } })
            .sort({ capturedAt: -1 })
            .limit(18)
            .toArray();
          const prices = rows
            .map((row) => row.price)
            .filter((price) => typeof price === "number" && Number.isFinite(price))
            .reverse();
          if (prices.length > 1) result.set(id.toString(), prices);
        } catch {
          // Omit this sparkline only.
        }
      })
    );
  } catch {
    return new Map();
  }
  return result;
}

/**
 * Summary counts from real stored state: tracking (all products), targets
 * reached, and needs attention (stale or failed).
 */
export async function watchlistSummary(userId: string): Promise<{
  tracking: number;
  reached: number;
  attention: number;
  realDrops: number;
}> {
  const db = await getDb();
  const products = await db
    .collection<ProductDocument>("products")
    .find({ userId })
    .toArray();
  const now = new Date();

  let insights: Awaited<ReturnType<typeof loadPriceInsights>> = new Map();
  try {
    insights = await loadPriceInsights(products, now);
  } catch {
    insights = new Map();
  }

  let reached = 0;
  let attention = 0;
  let realDrops = 0;
  for (const product of products) {
    if (product.targetPriceReached) reached += 1;
    const status = productStatus(product, now.getTime());
    if (status === "stale" || status === "error") attention += 1;
    const insight = product._id ? insights.get(product._id.toString()) : undefined;
    if (insight?.isRealDrop) realDrops += 1;
  }

  return { tracking: products.length, reached, attention, realDrops };
}

