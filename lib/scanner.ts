import { ObjectId, type Db } from "mongodb";
import { getDb } from "@/lib/db";
import { recordAlertEvent, shouldCreateAlertEvent, updateAlertEmailStatus } from "@/lib/alerts";
import { OBSERVED_SOURCES } from "@/lib/analytics";
import {
  BASELINE_SAMPLE_LIMIT,
  computeNormalPrice,
  evaluateLowPriceAlert,
  getLowDropPercent
} from "@/lib/deal-alerts";
import { sendAlertEmail, type AlertEmailInput } from "@/lib/email";
import { isGuestId } from "@/lib/guest";
import { logEvent } from "@/lib/log";
import { recordPriceEvent } from "@/lib/price-events";
import { assessMrp, isPriceOutlier } from "@/lib/price-insights";
import { sendAlertPush } from "@/lib/push";
import {
  DEFAULT_SCAN_EVERY_HOURS,
  INTER_PRODUCT_DELAY_MS,
  SCAN_LOCK_TTL_MINUTES,
  getCronScanLimit,
  getCronTimeBudgetMs,
  getEffectiveScanEveryHours,
  getScanCooldownMs,
  nextDueSlot
} from "@/lib/schedule";
import { assertAllowedProductUrl, canonicalizeStoreUrl, detectStore, getStoreLabel, resolveSupportedProductUrl } from "@/lib/stores";
import type { Availability, PriceSampleDocument, ProductDocument, ScanResult, StoreKey } from "@/lib/types";
import { assertSafeFetchTarget } from "@/lib/url-guard";

const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36";
const FETCH_TIMEOUT_MS = 18000;
const MAX_ATTEMPTS = 3;
const MAX_REDIRECT_HOPS = 5;
const MAX_RESPONSE_BYTES = 2_000_000;
const MAX_PROXY_FALLBACKS = 5;

type ParsedProduct = {
  title: string;
  price?: number;
  mrp?: number;
  discountPercent?: number;
  currency: string;
  imageUrl?: string;
  availability?: Availability;
  inStock?: boolean;
  extractionMethod?: string;
  identityVerified?: boolean;
};

type ProxyConfig = {
  endpoint?: string;
  token?: string;
  urlParam: string;
  tokenParam?: string;
  authHeader?: string;
};

export async function fetchProductSnapshot(url: string): Promise<ScanResult> {
  const { store } = assertAllowedProductUrl(url);
  const canonicalUrl = canonicalizeStoreUrl(url, store);
  const proxyConfigs = getProxyConfigs();
  const proxyConfigured = proxyConfigs.length > 0;
  let directError: unknown;

  try {
    const direct = await fetchHtml(canonicalUrl, store, "direct");
    const parsed = parseProductHtml(direct.html, store, { requestedUrl: canonicalUrl });
    if (parsed.price) {
      return {
        ...parsed,
        price: parsed.price,
        mrp: parsed.mrp,
        discountPercent: parsed.discountPercent,
        source: direct.source,
        attempts: direct.attempts
      };
    }
    directError = new Error("The store page did not contain a readable product price.");
  } catch (error) {
    directError = error;
  }

  // Try each configured scraper provider in order. A failed primary (expired
  // quota, provider outage, blocked render) falls through to the next one
  // instead of failing the whole scan.
  for (const proxyConfig of proxyConfigs) {
    try {
      const proxy = await fetchHtml(canonicalUrl, store, "proxy", proxyConfig);
      const proxyParsed = parseProductHtml(proxy.html, store, { requestedUrl: canonicalUrl });
      if (proxyParsed.price) {
        return {
          ...proxyParsed,
          price: proxyParsed.price,
          mrp: proxyParsed.mrp,
          discountPercent: proxyParsed.discountPercent,
          source: proxy.source,
          attempts: proxy.attempts
        };
      }
    } catch {
      // Provider failed or returned no readable price — try the next provider.
    }
  }

  throw buildUserFacingScanError(store, directError, proxyConfigured);
}

export async function scanAndSaveProduct(inputUrl: string, userId?: string): Promise<ProductDocument> {
  const resolvedUrl = await resolveSupportedProductUrl(inputUrl);
  const { store, normalizedUrl } = assertAllowedProductUrl(resolvedUrl);
  const canonicalUrl = canonicalizeStoreUrl(normalizedUrl, store);
  const scanStartedAt = Date.now();
  let snapshot: ScanResult;

  try {
    snapshot = await fetchProductSnapshot(canonicalUrl);
  } catch (error) {
    logEvent(
      "scan_failed",
      {
        store,
        durationMs: Date.now() - scanStartedAt,
        reason: (error instanceof Error ? error.message : "unknown").slice(0, 160)
      },
      "warn"
    );
    throw error;
  }

  // Operational signal: success/failure counts, duration, provider source and
  // retry count. Never logs URLs, cookies, tokens or user identifiers.
  logEvent("scan_ok", {
    store,
    source: snapshot.source,
    attempts: snapshot.attempts ?? 1,
    durationMs: Date.now() - scanStartedAt
  });

  const db = await getDb();
  const now = new Date();

  const existing = await db.collection<ProductDocument>("products").findOne({ normalizedUrl: canonicalUrl, userId });
  const productId = existing?._id || new ObjectId();

  // Outlier guard: a single scan that jumps ≥80% in either direction is far
  // more likely to be a page/parser error than a genuine price change. Refuse
  // it so chart history and alerts are not corrupted; the last valid price is
  // kept and the next scheduled scan retries.
  const priorPrice =
    existing?.lastPrice != null && Number.isFinite(existing.lastPrice) && existing.lastPrice > 0
      ? existing.lastPrice
      : undefined;
  if (existing && isPriceOutlier(priorPrice, snapshot.price)) {
    logEvent(
      "scan_outlier",
      { store, priorPrice, observedPrice: snapshot.price, durationMs: Date.now() - scanStartedAt },
      "warn"
    );
    throw new Error(
      "Price changed more than 80% since the last scan — likely a parsing error, so the last valid price was kept."
    );
  }

  // Target-alert crossing detection happens BEFORE the reached state is
  // advanced. The event is persisted first, and `targetPriceReached` flips to
  // true only when the crossing was durably recorded. If the alert insert
  // fails, the state stays false and the next genuine scan retries the
  // crossing (idempotent via the unique event index) instead of losing the
  // event permanently. A target created while the price is already below it
  // never fires here — it is handled in the PATCH route with its own copy.
  const prevReached = existing?.targetPriceReached === true;
  const priceAtOrBelowTarget =
    existing?.targetPrice != null && snapshot.price != null
      ? snapshot.price <= existing.targetPrice
      : false;
  const crossedToTarget = shouldCreateAlertEvent({
    hasExistingProduct: existing != null,
    targetPrice: existing?.targetPrice,
    targetAlertEnabled: existing?.targetAlertEnabled,
    previouslyReached: prevReached,
    nowReached: priceAtOrBelowTarget
  });

  // Automatic low-price detection uses genuine prior observations only (the
  // current observation is inserted below, so it can never move its own
  // baseline). It runs for signed-in products with no target price set — an
  // explicit target (active or paused) suppresses the automatic rule so the
  // two rules never double-email and pausing silences every alert.
  const autoLowEligible =
    existing != null &&
    Boolean(existing.userId) &&
    !isGuestId(existing.userId) &&
    existing.targetPrice == null;
  const priorSamples =
    autoLowEligible || crossedToTarget ? await loadObservedPricePoints(db, productId) : [];
  // Retailer-stated MRP sanity: compare the store MRP against our own observed
  // prices only (reference information; never used to claim a real drop).
  let mrpAssessment: ReturnType<typeof assessMrp> | undefined;
  if (snapshot.mrp) {
    const observedPoints =
      priorSamples.length > 0
        ? priorSamples
        : existing
          ? await loadObservedPricePoints(db, productId)
          : [];
    mrpAssessment = assessMrp({
      mrp: snapshot.mrp,
      price: snapshot.price,
      observedPrices: [...observedPoints.map((point) => point.price), snapshot.price]
    });
  }
  const dropPercent = getLowDropPercent();
  const normalPrice = computeNormalPrice(priorSamples, {
    now,
    currentPrice: snapshot.price,
    dropPercent
  });
  // Highest genuine observed price for the alert email: prior genuine
  // observations plus this scan (never synthetic history or store MRP).
  const highestObservedPrice = priorSamples.reduce(
    (highest, sample) => (Number.isFinite(sample.price) && sample.price > highest ? sample.price : highest),
    snapshot.price
  );
  const autoLow = autoLowEligible
    ? evaluateLowPriceAlert({
        samples: priorSamples,
        currentPrice: snapshot.price,
        previouslyReached: existing?.autoLowAlertReached === true,
        dropPercent,
        now
      })
    : null;
  const autoLowTriggered = autoLow?.shouldTrigger === true && autoLow.lowThreshold != null;

  let alertPersisted = true;
  let targetEventId: ObjectId | undefined;
  if (crossedToTarget && existing?.targetPrice != null) {
    const recorded = await recordAlertEvent({
      productId,
      userId: existing.userId,
      kind: "target",
      target: existing.targetPrice,
      baseline: normalPrice.baseline,
      dropPercent: normalPrice.actualDropPercent,
      observedPrice: snapshot.price,
      currency: snapshot.currency,
      observedAt: now
    });
    alertPersisted = recorded.recorded;
    targetEventId = recorded.eventId;
  }

  let autoLowReached = existing?.autoLowAlertReached;
  let autoLowEventId: ObjectId | undefined;
  if (autoLowTriggered && autoLow?.lowThreshold != null) {
    const recorded = await recordAlertEvent({
      productId,
      userId: existing?.userId,
      kind: "auto_low",
      target: autoLow.lowThreshold,
      baseline: autoLow.baseline,
      dropPercent: autoLow.actualDropPercent,
      observedPrice: snapshot.price,
      currency: snapshot.currency,
      observedAt: now
    });
    autoLowEventId = recorded.eventId;
    // Only advance the hysteresis state when the event was durably recorded;
    // a failed insert retries on the next genuine scan.
    autoLowReached = recorded.recorded ? true : existing?.autoLowAlertReached === true;
  } else if (autoLowEligible && autoLow?.isRearmed) {
    // Price recovered near normal — re-arm so a later drop can alert again.
    autoLowReached = false;
  }

  const targetPriceReached = crossedToTarget
    ? alertPersisted
    : existing?.targetPrice != null && snapshot.price != null
    ? snapshot.price <= existing.targetPrice
    : existing?.targetPriceReached;

  const productUpdate: Omit<ProductDocument, "_id" | "createdAt"> = {
    url: canonicalUrl,
    normalizedUrl: canonicalUrl,
    userId,
    store,
    storeLabel: getStoreLabel(store, canonicalUrl, existing?.storeLabel),
    title: snapshot.title,
    imageUrl: snapshot.imageUrl,
    currency: snapshot.currency,
    active: true,
    scanEveryHours: existing?.scanEveryHours || DEFAULT_SCAN_EVERY_HOURS,
    // Stable dispatcher slot: due at the next cron slot boundary, not at
    // "completion time + cadence" (which drifts and can skip a daily run).
    nextScanAt: nextDueSlot(now, getEffectiveScanEveryHours(existing?.scanEveryHours)),
    lastScannedAt: now,
    lastPrice: snapshot.price,
    mrp: snapshot.mrp || existing?.mrp,
    mrpObservedAt: snapshot.mrp ? now : existing?.mrpObservedAt,
    mrpSuspicious: snapshot.mrp
      ? mrpAssessment?.suspicious === true
      : existing?.mrpSuspicious,
    targetPrice: existing?.targetPrice,
    targetPriceReached,
    targetAlertEnabled: existing?.targetAlertEnabled,
    autoLowAlertReached: autoLowReached,
    updatedAt: now
  };

  await db.collection<ProductDocument>("products").updateOne(
    { _id: productId },
    {
      $set: productUpdate,
      $unset: { lastError: "" },
      $setOnInsert: {
        _id: productId,
        createdAt: now
      }
    },
    { upsert: true }
  );

  await db.collection<PriceSampleDocument>("price_samples").insertOne({
    productId,
    price: snapshot.price,
    currency: snapshot.currency,
    availability: snapshot.availability,
    inStock: snapshot.inStock,
    source: snapshot.source,
    capturedAt: now,
    createdAt: now
  });

  if (existing && priorPrice != null && snapshot.price !== priorPrice) {
    await recordPriceEvent(db, {
      productId,
      userId: existing.userId,
      fromPrice: priorPrice,
      toPrice: snapshot.price,
      currency: snapshot.currency,
      observedAt: now
    });
  }

  // Email reminders are best-effort and after persistence: the in-app event is
  // already saved, and a delivery failure is recorded on the event without
  // failing the scan.
  const storeLabel = getStoreLabel(store, canonicalUrl, existing?.storeLabel);
  const pendingEmails: Array<{ eventId?: ObjectId; input: AlertEmailInput }> = [];
  if (targetEventId && existing?.userId && existing.targetPrice != null) {
    pendingEmails.push({
      eventId: targetEventId,
      input: {
        userId: existing.userId,
        kind: "target",
        productId: productId.toString(),
        productTitle: snapshot.title,
        productUrl: canonicalUrl,
        storeLabel,
        imageUrl: snapshot.imageUrl,
        observedPrice: snapshot.price,
        currency: snapshot.currency,
        target: existing.targetPrice,
        baseline: normalPrice.baseline,
        dropPercent: normalPrice.actualDropPercent,
        mrp: snapshot.mrp,
        highestPrice: highestObservedPrice,
        observedAt: now
      }
    });
  }
  if (autoLowEventId && existing?.userId && autoLow?.lowThreshold != null) {
    pendingEmails.push({
      eventId: autoLowEventId,
      input: {
        userId: existing.userId,
        kind: "auto_low",
        productId: productId.toString(),
        productTitle: snapshot.title,
        productUrl: canonicalUrl,
        storeLabel,
        imageUrl: snapshot.imageUrl,
        observedPrice: snapshot.price,
        currency: snapshot.currency,
        target: autoLow.lowThreshold,
        baseline: autoLow.baseline,
        dropPercent: autoLow.actualDropPercent,
        mrp: snapshot.mrp,
        highestPrice: highestObservedPrice,
        observedAt: now
      }
    });
  }
  for (const pending of pendingEmails) {
    const status = await sendAlertEmail(pending.input);
    await updateAlertEmailStatus(pending.eventId, status);
    // Browser push is best-effort and only attempted when VAPID is configured;
    // the in-app alert is already durably stored.
    await sendAlertPush({
      userId: pending.input.userId,
      kind: pending.input.kind,
      productId: pending.input.productId,
      productTitle: pending.input.productTitle,
      currency: pending.input.currency,
      observedPrice: pending.input.observedPrice,
      target: pending.input.target,
      baseline: pending.input.baseline,
      dropPercent: pending.input.dropPercent
    }).catch(() => undefined);
  }

  return {
    _id: productId,
    createdAt: existing?.createdAt || now,
    ...productUpdate
  };
}

/**
 * Genuine prior observations for low-price baseline math. Missing/failed reads
 * return an empty list, which simply means no automatic alert this scan.
 */
async function loadObservedPricePoints(db: Db, productId: ObjectId) {
  try {
    const samples = await db
      .collection<PriceSampleDocument>("price_samples")
      .find({ productId, source: { $in: [...OBSERVED_SOURCES] } })
      .sort({ capturedAt: -1 })
      .limit(BASELINE_SAMPLE_LIMIT)
      .toArray();

    return samples
      .filter(
        (sample) =>
          Number.isFinite(sample.price) &&
          sample.price > 0 &&
          sample.capturedAt instanceof Date &&
          !Number.isNaN(sample.capturedAt.getTime())
      )
      .map((sample) => ({ price: sample.price, capturedAt: sample.capturedAt }));
  } catch {
    return [];
  }
}

export type DueScanOutcome = {
  id: string;
  ok: boolean;
  skipped?: "locked" | "time-budget";
  error?: string;
};

/**
 * Atomically claim a product for scanning. Uses findOneAndUpdate on the
 * due-state + unlocked condition so concurrent cron/manual triggers can never
 * both claim the same product. Stale locks (crashed worker) expire on their own
 * once `scanLockUntil` passes.
 */
export async function claimProductScan(
  productId: ObjectId,
  now = new Date()
): Promise<ProductDocument | null> {
  const db = await getDb();
  const lockUntil = new Date(now.getTime() + SCAN_LOCK_TTL_MINUTES * 60 * 1000);
  const claimed = await db
    .collection<ProductDocument>("products")
    .findOneAndUpdate(
      {
        _id: productId,
        active: true,
        $or: [{ scanLockUntil: { $exists: false } }, { scanLockUntil: null }, { scanLockUntil: { $lte: now } }]
      },
      {
        $set: { scanLockUntil: lockUntil, scanStartedAt: now, lastAttemptAt: now, updatedAt: now }
      },
      { returnDocument: "after" }
    );
  return claimed ?? null;
}

/** Release the scan lock and record the scan outcome. Never erases lastPrice. */
export async function releaseScanLock(
  product: ProductDocument,
  outcome: { ok: boolean; error?: string },
  now = new Date()
): Promise<void> {
  const db = await getDb();
  const productId = product._id;
  if (!productId) return;

  if (outcome.ok) {
    await db.collection<ProductDocument>("products").updateOne(
      { _id: productId },
      {
        $unset: { scanLockUntil: "", scanStartedAt: "" },
        $set: { failureCount: 0, updatedAt: now }
      }
    );
    return;
  }

  // Failed scan: keep the last valid price, record the error, schedule the next
  // attempt on the stable dispatcher slot (same policy as the success path —
  // a failure must never drift the product out of the next daily selection).
  const cadenceHours = getEffectiveScanEveryHours(product.scanEveryHours);
  await db.collection<ProductDocument>("products").updateOne(
    { _id: productId },
    {
      $unset: { scanLockUntil: "", scanStartedAt: "" },
      $set: {
        lastError: outcome.error || "Scan failed.",
        lastAttemptAt: now,
        failureCount: (product.failureCount || 0) + 1,
        nextScanAt: nextDueSlot(now, cadenceHours),
        updatedAt: now
      }
    }
  );
}

/**
 * Run one already-claimed product through a scan and always release its lock.
 * Shared by the cron loop, the manual rescan route and the track (create)
 * request path so every scan trigger follows the same claim → scan → release
 * policy.
 */
export async function scanClaimed(claimed: ProductDocument): Promise<ProductDocument> {
  let result: ProductDocument;
  try {
    result = await scanAndSaveProduct(claimed.normalizedUrl, claimed.userId);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Scan failed.";
    await releaseScanLock(claimed, { ok: false, error: message }, new Date());
    throw error;
  }
  await releaseScanLock(claimed, { ok: true }, new Date());
  return result;
}

/**
 * Scan request policy shared by every trigger (create, manual rescan).
 * - Existing product: enforce the manual-scan cooldown, then atomically claim
 *   the scan lock so a create/rescan cannot race a cron run.
 * - New product: no lock to claim; the initial scan proceeds.
 */
export async function requestProductScan(inputUrl: string, userId?: string): Promise<ProductDocument> {
  const resolvedUrl = await resolveSupportedProductUrl(inputUrl);
  const { store, normalizedUrl } = assertAllowedProductUrl(resolvedUrl);
  const canonicalUrl = canonicalizeStoreUrl(normalizedUrl, store);

  const db = await getDb();
  const existing = await db
    .collection<ProductDocument>("products")
    .findOne({ normalizedUrl: canonicalUrl, userId });

  if (existing?._id) {
    const remaining = scanCooldownRemainingMs(existing);
    if (remaining > 0) {
      throw new Error(`A scan was requested recently for this product. Try again in ${Math.ceil(remaining / 60000)} minutes.`);
    }

    const claimed = await claimProductScan(existing._id);
    if (!claimed) {
      throw new Error("A scan is already in progress for this product. Try again in a minute.");
    }
    return scanClaimed(claimed);
  }

  return scanAndSaveProduct(canonicalUrl, userId);
}

/** Milliseconds until a manual rescan of this product is allowed (0 = ready). */
export function scanCooldownRemainingMs(product: ProductDocument, now = new Date()): number {
  const cooldownMs = getScanCooldownMs();
  if (cooldownMs <= 0) return 0;
  const last = product.lastAttemptAt ?? product.lastScannedAt;
  if (!last) return 0;
  return Math.max(0, cooldownMs - (now.getTime() - last.getTime()));
}

/**
 * Due-product selection filter. Kept as a pure exported helper so the scheduler
 * contract (active, due, has a real non-guest owner) is unit-testable.
 */
export function buildDueProductFilter(now: Date) {
  return {
    active: true,
    nextScanAt: { $lte: now },
    userId: { $exists: true, $nin: ["", "guest"] }
  };
}

/**
 * Scan due products. Every product is atomically claimed before fetching, so
 * overlapping cron runs or a manual rescan cannot double-scan. The batch is
 * bounded (CRON_SCAN_LIMIT, default 20 = per-viewer quota) and the run is bounded by a wall-clock
 * budget (45s) so the serverless function never exceeds its duration limit.
 * Products are processed sequentially (bounded concurrency = 1) with a short
 * respectful delay between stores.
 */
export async function scanDueProducts(limit?: number): Promise<DueScanOutcome[]> {
  const db = await getDb();
  const now = new Date();
  const batchLimit = Math.min(Math.max(limit ?? getCronScanLimit(), 1), 50);
  const startedAt = Date.now();

  // Oldest due slot first, then least-recently-scanned: products that missed a
  // run stay at the front of the queue instead of being starved behind newly
  // due products (fair round-robin with the default batch = per-user quota).
  const due = await db
    .collection<ProductDocument>("products")
    .find(buildDueProductFilter(now))
    .sort({ nextScanAt: 1, lastScannedAt: 1 })
    .limit(batchLimit)
    .toArray();

  const results: DueScanOutcome[] = [];

  for (const product of due) {
    if (Date.now() - startedAt > getCronTimeBudgetMs()) {
      results.push({ id: product._id?.toString() || "", ok: false, skipped: "time-budget" });
      continue;
    }

    const claimed = await claimProductScan(product._id!, now);
    if (!claimed) {
      results.push({ id: product._id?.toString() || "", ok: false, skipped: "locked" });
      continue;
    }

    try {
      await scanClaimed(claimed);
      results.push({ id: claimed._id?.toString() || "", ok: true });
    } catch (error) {
      // scanClaimed released the lock on both paths — only the outcome is
      // recorded here.
      const message = error instanceof Error ? error.message : "Unknown scan error";
      results.push({ id: claimed._id?.toString() || "", ok: false, error: message });
    }

    await sleep(INTER_PRODUCT_DELAY_MS);
  }

  return results;
}

async function fetchHtml(
  url: string,
  store: StoreKey,
  mode: "direct" | "proxy",
  proxyConfig?: ProxyConfig
): Promise<{ html: string; source: "direct" | "proxy"; attempts: number }> {
  if (mode === "proxy" && !proxyConfig) {
    throw new Error("No scraper proxy is configured.");
  }
  const baseTarget = mode === "proxy" ? buildProxyUrl(url, proxyConfig!) : url;
  let lastError: unknown;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    try {
      let redirects = 0;
      let target = baseTarget;

      // Every redirect hop re-enters this loop and is re-validated before the
      // next fetch — no unchecked redirect chain is ever followed automatically.
      while (true) {
        if (mode === "direct") {
          await assertSafeFetchTarget(target);
        } else {
          assertProxyTarget(target, proxyConfig!);
        }

        const response = await fetchWithTimeout(target, {
          // Both paths follow redirects manually; the proxy is no longer allowed
          // to auto-follow an unchecked chain on our behalf.
          redirect: "manual",
          headers: {
            ...buildBrowserHeaders(store, mode === "direct" ? target : url),
            ...buildProxyHeaders(proxyConfig!)
          },
          cache: "no-store"
        });

        if (isRedirect(response.status)) {
          redirects += 1;
          if (redirects > MAX_REDIRECT_HOPS) {
            throw new Error("The store returned too many redirects.");
          }
          target =
            mode === "direct"
              ? followSafeRedirect(target, response, store)
              : followProxyRedirect(target, response);
          continue;
        }

        if (!response.ok) {
          throw new Error(`Store request failed with HTTP ${response.status}`);
        }

        assertHtmlResponse(response);
        const html = await readBodyWithCap(response, MAX_RESPONSE_BYTES);
        if (looksBlocked(html)) {
          throw new Error("The store returned a bot-check or blocked response instead of the product page.");
        }

        return { html, source: mode, attempts: attempt };
      }
    } catch (error) {
      lastError = error;
      if (!isRetryableFetchError(error) || attempt === MAX_ATTEMPTS) break;
      await sleep(Math.min(1000 * attempt, 3000));
    }
  }

  throw lastError instanceof Error ? lastError : new Error("Product page fetch failed.");
}

function readProxyConfig(prefix: string, isPrimary: boolean): ProxyConfig | null {
  const endpoint = (process.env[`${prefix}ENDPOINT`] || "").trim();
  if (!endpoint) return null;

  // Ignore misconfigured endpoints here so the scanner can move on to the
  // next configured provider instead of routing through a non-web URL.
  try {
    const parsed = new URL(endpoint);
    if (!["https:", "http:"].includes(parsed.protocol)) return null;
    if (parsed.username || parsed.password) return null;
  } catch {
    return null;
  }

  const read = (suffix: string) => (process.env[`${prefix}${suffix}`] || "").trim();
  // Per-provider params win; otherwise reuse the generic primary settings
  // for fallbacks so a chain of same-style providers only needs endpoints+tokens.
  const generic = (suffix: string) => (isPrimary ? "" : (process.env[`SCRAPER_PROXY_${suffix}`] || "").trim());

  return {
    endpoint,
    token: read("TOKEN") || undefined,
    urlParam: read("URL_PARAM") || generic("URL_PARAM") || "url",
    tokenParam: read("TOKEN_PARAM") || generic("TOKEN_PARAM") || "token",
    authHeader: read("AUTH_HEADER") || generic("AUTH_HEADER") || undefined
  };
}

/** Ordered scraper-provider chain: primary `SCRAPER_PROXY_*` first, then any
 * `SCRAPER_PROXY_FALLBACK_<n>_*` providers (n = 1..MAX_PROXY_FALLBACKS). */
function getProxyConfigs(): ProxyConfig[] {
  const configs: ProxyConfig[] = [];
  const primary = readProxyConfig("SCRAPER_PROXY_", true);
  if (primary) configs.push(primary);

  for (let index = 1; index <= MAX_PROXY_FALLBACKS; index += 1) {
    const fallback = readProxyConfig(`SCRAPER_PROXY_FALLBACK_${index}_`, false);
    if (fallback) configs.push(fallback);
  }

  return configs;
}

function buildProxyUrl(url: string, config: ProxyConfig): string {
  if (!config.endpoint) return url;

  const proxy = new URL(config.endpoint);
  if (!["https:", "http:"].includes(proxy.protocol)) {
    // Misconfigured endpoint: never route fetches through a non-web scheme.
    return url;
  }

  proxy.searchParams.set(config.urlParam, url);
  if (config.token && config.tokenParam && !config.authHeader) {
    proxy.searchParams.set(config.tokenParam, config.token);
  }

  return proxy.toString();
}

/** The proxy endpoint is operator-configured infrastructure: require web
 * protocol, no credentials, and the exact configured origin. */
function assertProxyTarget(target: string, config: ProxyConfig): void {
  const url = new URL(target);
  if (!["https:", "http:"].includes(url.protocol)) {
    throw new Error("The scraper proxy endpoint must use http or https.");
  }
  if (url.username || url.password) {
    throw new Error("The scraper proxy endpoint must not embed credentials in the URL.");
  }
  if (config.endpoint && url.origin !== new URL(config.endpoint).origin) {
    throw new Error("The proxy redirected to an unexpected origin.");
  }
}

function followProxyRedirect(currentUrl: string, response: Response): string {
  const location = response.headers.get("location");
  if (!location) {
    throw new Error("The proxy redirected without a destination URL.");
  }
  return new URL(location, currentUrl).toString();
}

/** Reject clearly non-HTML or binary responses before parsing. */
function assertHtmlResponse(response: Response): void {
  const contentType = (response.headers.get("content-type") || "").toLowerCase();
  if (!contentType) return; // No header: fall through to parsing as before.
  if (/^(image|video|audio)\//.test(contentType) || /application\/(pdf|zip|gzip|octet-stream|json)\b/.test(contentType)) {
    throw new Error("The store returned a non-HTML response instead of the product page.");
  }
}

/** Read the body as text while enforcing a hard size cap — never buffer an
 * arbitrarily large page. Aborts the stream once the cap is exceeded. */
async function readBodyWithCap(response: Response, cap: number): Promise<string> {
  const body = response.body;
  if (!body) return "";

  const reader = body.getReader();
  const decoder = new TextDecoder();
  let received = 0;
  let output = "";

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      received += value.byteLength;
      if (received > cap) {
        throw new Error("The store response was too large to read.");
      }
      output += decoder.decode(value, { stream: true });
    }
  } finally {
    try {
      await reader.cancel();
    } catch {
      // Stream already closed — nothing to release.
    }
  }

  return output + decoder.decode();
}

function buildProxyHeaders(config?: ProxyConfig): Record<string, string> {
  if (!config || !config.token || !config.authHeader) return {};
  return { [config.authHeader]: config.token };
}

async function fetchWithTimeout(input: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    return await fetch(input, {
      ...init,
      signal: controller.signal
    });
  } finally {
    clearTimeout(timeout);
  }
}

function buildBrowserHeaders(store: StoreKey, url: string): Record<string, string> {
  const origin = new URL(url).origin;
  return {
    accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8",
    "accept-encoding": "gzip, deflate, br",
    "accept-language": "en-IN,en-US;q=0.9,en;q=0.8",
    "cache-control": "no-cache",
    pragma: "no-cache",
    priority: "u=0, i",
    referer: store === "flipkart" ? "https://www.flipkart.com/" : origin,
    "sec-ch-ua": "\"Chromium\";v=\"125\", \"Google Chrome\";v=\"125\", \"Not.A/Brand\";v=\"24\"",
    "sec-ch-ua-mobile": "?0",
    "sec-ch-ua-platform": "\"Windows\"",
    "sec-fetch-dest": "document",
    "sec-fetch-mode": "navigate",
    "sec-fetch-site": "same-origin",
    "sec-fetch-user": "?1",
    "upgrade-insecure-requests": "1",
    "user-agent": USER_AGENT
  };
}

function isRedirect(status: number): boolean {
  return status >= 300 && status < 400;
}

function followSafeRedirect(currentUrl: string, response: Response, store: StoreKey): string {
  const location = response.headers.get("location");
  if (!location) {
    throw new Error("The store redirected without a destination URL.");
  }

  const nextUrl = new URL(location, currentUrl).toString();
  const nextStore = detectStore(nextUrl);
  if (nextStore !== store) {
    throw new Error("The product URL redirected away from the supported store.");
  }

  return canonicalizeStoreUrl(nextUrl, store);
}

export function looksBlocked(html: string): boolean {
  // Real blocked / challenge pages are tiny (< 50KB) and have captcha in the <title> or <h1>
  if (html.length > 50000) return false;
  const title = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || "").toLowerCase();
  return /robot check|captcha|access denied|request blocked|unusual traffic|are you a human/i.test(title) ||
    /<h1>\s*(?:access denied|blocked|captcha)\s*<\/h1>/i.test(html);
}

export function isRetryableFetchError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /fetch failed|network|timeout|aborted|econnreset|etimedout|tls|ssl|handshake|internal error|HTTP 429|HTTP 500|HTTP 502|HTTP 503|HTTP 504/i.test(
    message
  );
}

function buildUserFacingScanError(store: StoreKey, error: unknown, proxyConfigured = false): Error {
  const message = error instanceof Error ? error.message : String(error || "");

  if (/multiple priced products/i.test(message)) {
    return new Error(
      "Could not confirm the price belongs to the product in your link — the store page listed multiple priced items. Paste the exact product page URL and try again."
    );
  }

  // Cloud hosts (Vercel) are widely rejected directly by Amazon / Flipkart /
  // Myntra / AJIO — retrying the same URL or pasting the final product page
  // will not help; an operator-configured render proxy is the reliability path.
  if (!proxyConfigured) {
    const storeName = getStoreLabel(store);
    return new Error(
      `Could not read this product price — ${storeName} blocked the scan from this server. Configure SCRAPER_PROXY_ENDPOINT for reliable scans.`
    );
  }

  return new Error(
    "Could not read this product price even through the scraper proxy. The store may have blocked the request — try again later."
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Parse a product page. Structured data is bound to the product identity in
 * the requested URL: candidates whose SKU/GTIN/identifier/URL match the
 * requested product win over recommendations; if several priced candidates
 * exist and none match, parsing fails closed instead of saving an arbitrary
 * plausible price. Availability is read from the SELECTED offer only — never
 * from whole-page text — and `unknown` is distinct from `out_of_stock`.
 */
export function parseProductHtml(
  html: string,
  store: StoreKey,
  options: { requestedUrl?: string } = {}
): ParsedProduct {
  const jsonLd = selectJsonLdProduct(html, store, options.requestedUrl);
  const meta = parseMeta(html);
  const title = cleanText(jsonLd.title || meta.title || extractTitle(html) || "Tracked product");
  const price = jsonLd.price || meta.price || parseStoreSpecificPrice(html, store) || parseVisiblePrice(html);
  const mrp = jsonLd.mrp || parseStoreSpecificMrp(html, store);
  const currency = normalizeCurrency(jsonLd.currency || meta.currency || "INR");
  const imageUrl = jsonLd.imageUrl || meta.imageUrl;

  const extractionMethod = jsonLd.price
    ? jsonLd.identityVerified
      ? "jsonld-identity"
      : "jsonld"
    : meta.price
    ? "meta"
    : parseStoreSpecificPrice(html, store)
    ? `store:${store}`
    : parseVisiblePrice(html)
    ? "visible"
    : "none";

  const availability = jsonLd.availability ?? "unknown";

  const discountPercent = mrp && price && mrp > price
    ? Math.round(((mrp - price) / mrp) * 100)
    : undefined;

  return {
    title,
    price,
    mrp: mrp && price && mrp > price ? mrp : undefined,
    discountPercent,
    currency,
    imageUrl,
    availability,
    inStock:
      availability === "in_stock" ? true : availability === "out_of_stock" ? false : undefined,
    extractionMethod,
    identityVerified: jsonLd.identityVerified
  };
}

type JsonLdCandidate = {
  title?: string;
  price: number;
  mrp?: number;
  currency: string;
  imageUrl?: string;
  availability: Availability;
  identity?: string;
};

/**
 * Pick the JSON-LD product that belongs to the requested product. Identity
 * match wins; a single priced candidate without verifiable identity is
 * accepted (flagged `identityVerified: false`); multiple priced candidates
 * with no identity match is ambiguous and fails closed.
 */
function selectJsonLdProduct(
  html: string,
  store: StoreKey,
  requestedUrl?: string
): Partial<JsonLdCandidate> & { identityVerified?: boolean } {
  const candidates = parseJsonLdCandidates(html);
  if (candidates.length === 0) return {};

  const requested = requestedUrl ? extractRequestedIdentity(requestedUrl, store) : undefined;

  if (requested) {
    const matched = candidates.filter(
      (candidate) =>
        candidate.identity && candidate.identity.toLowerCase() === requested.toLowerCase()
    );
    if (matched.length > 0) {
      return { ...matched[0], identityVerified: true };
    }
    if (candidates.length > 1) {
      // Fail closed: never save an arbitrary plausible price from an
      // unverifiable page (e.g. a recommendation JSON-LD before the main one).
      throw new Error(
        "The page exposed multiple priced products and none matched the product in your link."
      );
    }
    return { ...candidates[0], identityVerified: false };
  }

  return { ...candidates[0], identityVerified: false };
}

function parseJsonLdCandidates(html: string): JsonLdCandidate[] {
  const matches = html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi);
  const candidates: JsonLdCandidate[] = [];

  for (const match of matches) {
    const content = decodeHtml(match[1].trim());
    const parsed = parseJsonSafely(content);
    for (const item of flattenJsonLd(parsed)) {
      const type = Array.isArray(item?.["@type"]) ? item["@type"].join(" ") : item?.["@type"];
      if (!/product/i.test(String(type || "")) && !item?.offers) continue;

      const offer = Array.isArray(item.offers) ? item.offers[0] : item.offers;
      const price = toPrice(offer?.price || offer?.lowPrice || item.price);
      if (!price) continue;

      const mrp = toPrice(
        offer?.highPrice ||
          item?.highPrice ||
          (offer?.price && offer?.lowPrice && offer.price > offer.lowPrice ? offer.price : undefined)
      );

      candidates.push({
        title: item.name,
        price,
        mrp,
        currency: offer?.priceCurrency || item.priceCurrency || "INR",
        imageUrl: Array.isArray(item.image) ? item.image[0] : item.image,
        availability: normalizeAvailability(offer?.availability),
        identity: extractCandidateIdentity(item, offer)
      });
    }
  }

  return candidates;
}

/** Identity token for the requested product, derived from the product URL. */
export function extractRequestedIdentity(url: string, store: StoreKey): string | undefined {
  try {
    const parsed = new URL(url);
    const path = parsed.pathname;

    if (store === "amazon") {
      const asin = path.match(/\/(?:dp|gp\/product)\/([A-Za-z0-9]{10})/i)?.[1];
      if (asin) return asin.toUpperCase();
    }
    if (store === "flipkart") {
      // Modern Flipkart URLs carry the listing SKU in `pid`; JSON-LD exposes
      // the same value as `sku`. Fall back to the path id on older links.
      const pid = parsed.searchParams.get("pid");
      if (pid && /^[A-Za-z0-9_-]{4,}$/.test(pid)) return pid.toLowerCase();
      const id = path.match(/\/p\/([a-z0-9]+)/i)?.[1];
      if (id) return id.toLowerCase();
    }
    if (store === "myntra") {
      const id = path.match(/\/(\d{5,})\/buy/i)?.[1];
      if (id) return id;
    }
    if (store === "ajio") {
      const id = path.match(/-(\d{4,})(?:\.html)?(?:\/|\?|$)/i)?.[1];
      if (id) return id;
    }

    const segments = path.split("/").filter(Boolean);
    const last = segments[segments.length - 1];
    if (last && /^[A-Za-z0-9_-]{4,}$/.test(last)) return last;
    return undefined;
  } catch {
    return undefined;
  }
}

/** Identity token for a JSON-LD candidate, from SKU/GTIN/identifier/URL fields. */
function extractCandidateIdentity(item: any, offer: any): string | undefined {
  const identifier = item?.identifier;
  const identifierValue =
    typeof identifier === "string"
      ? identifier
      : identifier && typeof identifier === "object"
      ? identifier.value
      : undefined;

  const values = [
    item?.sku,
    item?.gtin13,
    item?.gtin8,
    item?.mpn,
    identifierValue,
    item?.url,
    offer?.url,
    item?.["@id"]
  ];

  for (const value of values) {
    if (typeof value !== "string" || value.length < 4) continue;
    const token = identityTokenFromValue(value);
    if (token) return token;
  }
  return undefined;
}

function identityTokenFromValue(value: string): string | undefined {
  const trimmed = value.trim();
  if (/^[A-Za-z0-9]{10}$/.test(trimmed)) return trimmed.toUpperCase(); // ASIN
  if (/^[A-Za-z0-9_-]{4,}$/.test(trimmed)) return trimmed;

  // URLs: extract the product id from the path.
  try {
    const url = new URL(trimmed);
    const asin = url.pathname.match(/\/(?:dp|gp\/product)\/([A-Za-z0-9]{10})/i)?.[1];
    if (asin) return asin.toUpperCase();
    const flipkartId = url.pathname.match(/\/p\/([a-z0-9]+)/i)?.[1];
    if (flipkartId) return flipkartId.toLowerCase();
    const segments = url.pathname.split("/").filter(Boolean);
    const last = segments[segments.length - 1];
    if (last && /^[A-Za-z0-9_-]{4,}$/.test(last)) return last;
  } catch {
    return undefined;
  }
  return undefined;
}

function normalizeAvailability(value: unknown): Availability {
  const raw = String(value || "").trim().toLowerCase();
  if (!raw) return "unknown";
  const leaf = raw.split("/").pop() || raw;
  if (leaf === "instock") return "in_stock";
  if (leaf === "outofstock") return "out_of_stock";
  return "unknown";
}

function parseMeta(html: string) {
  const values = new Map<string, string>();
  const tags = html.matchAll(/<meta\b[^>]*>/gi);

  for (const match of tags) {
    const tag = match[0];
    const key = readAttribute(tag, "property") || readAttribute(tag, "name");
    const content = readAttribute(tag, "content");
    if (key && content) values.set(key.toLowerCase(), decodeHtml(content));
  }

  const meta = (name: string) => values.get(name.toLowerCase());
  return {
    title: meta("og:title"),
    price: toPrice(meta("product:price:amount") || meta("og:price:amount")),
    currency: meta("product:price:currency") || meta("og:price:currency") || "INR",
    imageUrl: meta("og:image")
  };
}

function readAttribute(tag: string, attribute: string): string | undefined {
  const match = tag.match(new RegExp(`${attribute}\\s*=\\s*["']([^"']+)["']`, "i"));
  return match?.[1];
}

function parseStoreSpecificPrice(html: string, store: StoreKey): number | undefined {
  const decoded = decodeHtml(html);
  const candidates: Array<number | undefined> = [];

  if (store === "flipkart") {
    candidates.push(
      parseFirst(decoded, /class=["'][^"']*(?:_30jeq3|Nx9bqj|CxhGGd|hl05eU|_16Jk6d|yRaY8j)[^"']*["'][^>]*>\s*(?:\u20b9|Rs\.?)\s*([0-9,]+(?:\.[0-9]{1,2})?)/i),
      parseFirst(decoded, /"finalPrice"\s*:\s*\{[^{}]*"value"\s*:\s*([0-9,.]+)/i),
      parseFirst(decoded, /"sellingPrice"\s*:\s*\{[^{}]*"value"\s*:\s*([0-9,.]+)/i),
      parseFirst(decoded, /"discountedPrice"\s*:\s*([0-9,.]+)/i),
      parseFirst(decoded, /"price"\s*:\s*([0-9,.]+)\s*,\s*"discount"/i),
      parseFirst(decoded, /"displayAmount"\s*:\s*"?\s*(?:\u20b9|Rs\.?)?\s*([0-9,.]+)"?/i),
      parseFirst(decoded, /"specialPrice"\s*:\s*([0-9,.]+)/i)
    );
  }

  if (store === "amazon") {
    candidates.push(
      parseFirst(decoded, /class=["'][^"']*a-price-whole[^"']*["'][^>]*>\s*([0-9,]+)\s*</i),
      parseFirst(decoded, /id=["']priceblock_(?:ourprice|dealprice|saleprice)["'][^>]*>\s*(?:\u20b9|Rs\.?)\s*([0-9,]+(?:\.[0-9]{1,2})?)/i),
      parseFirst(decoded, /"priceToPay"\s*:\s*\{[^{}]*"amount"\s*:\s*([0-9,.]+)/i)
    );
  }

  if (store === "myntra") {
    candidates.push(
      parseFirst(decoded, /class=["'][^"']*pdp-price[^"']*["'][^>]*>\s*(?:\u20b9|Rs\.?)\s*([0-9,]+(?:\.[0-9]{1,2})?)/i),
      parseFirst(decoded, /"discountedPrice"\s*:\s*([0-9,.]+)/i),
      parseFirst(decoded, /"price"\s*:\s*([0-9,.]+)\s*,\s*"discountedPrice"/i)
    );
  }

  if (store === "ajio") {
    candidates.push(
      parseFirst(decoded, /class=["'][^"']*(?:prod-sp|price)[^"']*["'][^>]*>\s*(?:\u20b9|Rs\.?)\s*([0-9,]+(?:\.[0-9]{1,2})?)/i),
      parseFirst(decoded, /"wasPriceData"\s*:\s*\{[^{}]*"value"\s*:\s*([0-9,.]+)/i),
      parseFirst(decoded, /"price"\s*:\s*\{[^{}]*"formattedValue"[^{}]*(?:\u20b9|Rs\.?)\s*([0-9,]+(?:\.[0-9]{1,2})?)/i)
    );
  }

  // The generic adapter handles stores that expose common ecommerce markup but
  // do not have a dedicated adapter. JSON-LD and Open Graph are preferred above.
  if (store === "other") {
    candidates.push(
      parseFirst(decoded, /data-testid=["'][^"']*(?:sale|current|selling)?price[^"']*["'][^>]*>\s*(?:[^0-9]{0,8})?([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i),
      parseFirst(decoded, /(?:data-price|data-sale-price|data-current-price)=["']([0-9,.]+)["']/i),
      parseFirst(decoded, /class=["'][^"']*(?:sale-price|current-price|selling-price|product-price|price)[^"']*["'][^>]*>\s*(?:[^0-9]{0,8})([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i),
      parseFirst(decoded, /"(?:salePrice|currentPrice|sellingPrice)"\s*:\s*["']?([0-9,.]+)/i)
    );
  }

  return candidates.find((price) => price && price > 0);
}

function parseStoreSpecificMrp(html: string, store: StoreKey): number | undefined {
  const decoded = decodeHtml(html);
  const candidates: Array<number | undefined> = [];

  if (store === "flipkart") {
    candidates.push(
      parseFirst(decoded, /class=["'][^"']*(?:yRaY8j|_2p6MwQ|cPHDOP)[^"']*["'][^>]*>\s*(?:\u20b9|Rs\.?)\s*([0-9,]+(?:\.[0-9]{1,2})?)/i),
      parseFirst(decoded, /style=["'][^"']*line-through[^"']*["'][^>]*>\s*(?:\u20b9|Rs\.?)?\s*([0-9,]+(?:\.[0-9]{1,2})?)\s*</i),
      parseFirst(decoded, /"mrp"\s*:\s*\{[^{}]*"value"\s*:\s*([0-9,.]+)/i),
      parseFirst(decoded, /"maximumRetailPrice"\s*:\s*([0-9,.]+)/i),
      parseFirst(decoded, /"originalPrice"\s*:\s*([0-9,.]+)/i),
      parseFirst(decoded, /"strikeOffPrice"\s*:\s*([0-9,.]+)/i)
    );
  }

  if (store === "amazon") {
    candidates.push(
      parseFirst(decoded, /class=["'][^"']*a-text-price[^"']*["'][^>]*>\s*<span[^>]*>(?:\u20b9|Rs\.?)\s*([0-9,]+)/i),
      parseFirst(decoded, /"basisPrice"\s*:\s*\{[^{}]*"amount"\s*:\s*([0-9,.]+)/i),
      parseFirst(decoded, /"listPrice"\s*:\s*\{[^{}]*"amount"\s*:\s*([0-9,.]+)/i),
      parseFirst(decoded, /"recommendedRetailPrice"\s*:\s*([0-9,.]+)/i)
    );
  }

  if (store === "myntra") {
    candidates.push(
      parseFirst(decoded, /"mrp"\s*:\s*([0-9,.]+)/i),
      parseFirst(decoded, /class=["'][^"']*pdp-mrp[^"']*["'][^>]*>\s*(?:\u20b9|Rs\.?)\s*([0-9,]+)/i)
    );
  }

  if (store === "ajio") {
    candidates.push(
      parseFirst(decoded, /"wasPriceData"\s*:\s*\{[^{}]*"value"\s*:\s*([0-9,.]+)/i),
      parseFirst(decoded, /class=["'][^"']*orginal-price[^"']*["'][^>]*>\s*(?:\u20b9|Rs\.?)\s*([0-9,]+)/i)
    );
  }

  if (store === "other") {
    candidates.push(
      parseFirst(decoded, /(?:data-mrp|data-original-price|data-list-price)=["']([0-9,.]+)["']/i),
      parseFirst(decoded, /class=["'][^"']*(?:mrp|original-price|list-price|was-price|regular-price|strike)[^"']*["'][^>]*>\s*(?:[^0-9]{0,8})([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i)
    );
  }

  return candidates.find((mrp) => mrp && mrp > 0);
}

function parseVisiblePrice(html: string): number | undefined {
  const patterns = [/data-price=["']([0-9,.]+)["']/i, /itemprop=["']price["'][^>]+content=["']([0-9,.]+)["']/i];

  for (const pattern of patterns) {
    const match = html.match(pattern);
    const price = toPrice(match?.[1]);
    if (price) return price;
  }

  return undefined;
}

function parseFirst(value: string, pattern: RegExp): number | undefined {
  const match = value.match(pattern);
  return toPrice(match?.[1]);
}

function extractTitle(html: string): string | undefined {
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return match ? decodeHtml(match[1]) : undefined;
}

function parseJsonSafely(value: string): unknown[] {
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [parsed];
  } catch {
    return [];
  }
}

function flattenJsonLd(items: unknown[]): any[] {
  const output: any[] = [];
  for (const item of items as any[]) {
    if (Array.isArray(item?.["@graph"])) output.push(...item["@graph"]);
    output.push(item);
  }
  return output;
}

function toPrice(value: unknown): number | undefined {
  if (typeof value !== "string" && typeof value !== "number") return undefined;
  const price = Number(String(value).replace(/[^0-9.]/g, ""));
  return Number.isFinite(price) && price > 0 ? price : undefined;
}

function normalizeCurrency(value: unknown): string {
  const raw = String(value || "INR").trim().toUpperCase();
  if (raw === "₹" || raw === "RS" || raw === "RS.") return "INR";
  if (raw === "$" || raw === "US$") return "USD";
  if (raw === "£") return "GBP";
  if (raw === "€") return "EUR";
  return /^[A-Z]{3}$/.test(raw) ? raw : "INR";
}

function cleanText(value: string): string {
  return decodeHtml(value).replace(/\s+/g, " ").trim();
}

function decodeHtml(value: string): string {
  return value
    .replace(/&quot;/g, "\"")
    .replace(/&amp;/g, "&")
    .replace(/&#039;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}
