import { cache } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { ObjectId } from "mongodb";
import { notFound } from "next/navigation";
import { calculatePriceStats, isObservedSample } from "@/lib/analytics";
import { computeNormalPrice, getLowDropPercent } from "@/lib/deal-alerts";
import { isEmailConfigured } from "@/lib/email";
import { getDb } from "@/lib/db";
import { getFullRangeSummary, getLatestSamples } from "@/lib/history";
import { computePriceInsight } from "@/lib/price-insights";
import { loadPriceEvents } from "@/lib/price-events";
import { loadCompareLinks } from "@/lib/compare";
import { ensureUserEmail, getUserEmailPreferences } from "@/lib/preferences";
import { getEffectiveScanEveryHours } from "@/lib/schedule";
import { getViewer } from "@/lib/viewer";
import type { PriceSampleDocument, ProductDocument } from "@/lib/types";
import { ProductChart } from "@/components/ProductChart";
import { ProductImage } from "@/components/ProductImage";
import { RescanButton } from "@/components/RescanButton";
import { ResetHistoryButton } from "@/components/ResetHistoryButton";
import { ThemeToggle } from "@/components/ThemeToggle";
import { SiteFooter } from "@/components/SiteFooter";
import { Icon, LogoMark } from "@/components/Icons";
import { getStoreLabel } from "@/lib/stores";
import { AuthButton } from "@/components/AuthButton";
import { TargetPriceAlert } from "@/components/TargetPriceAlert";
import { BuyAdviceCard } from "@/components/BuyAdviceCard";
import { CompareLinks } from "@/components/CompareLinks";
import { SharePanel } from "@/components/SharePanel";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ id: string }>;
};

type LoadedProduct = {
  product: ProductDocument;
  viewer: Awaited<ReturnType<typeof getViewer>>;
};

/**
 * Shared, request-scoped product lookup for both `generateMetadata` and the
 * page render. Resolving the id/viewer before streaming is what lets a bad,
 * signed-out or non-owned product id return a real HTTP 404 instead of a
 * streamed 200 with a not-found body.
 */
const loadTrackedProduct = cache(async (id: string): Promise<LoadedProduct | null> => {
  if (!ObjectId.isValid(id)) return null;
  const viewer = await getViewer();
  if (!viewer.userId) return null;

  const db = await getDb();
  const product = await db.collection<ProductDocument>("products").findOne({
    _id: new ObjectId(id),
    userId: viewer.userId
  });
  if (!product) return null;

  return { product, viewer };
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const loaded = await loadTrackedProduct(id);
  if (!loaded) notFound();

  const { product } = loaded;
  const title = `${product.title} - PriceTracked`;
  const description = `Observed price history for ${product.title}: current price, lowest and highest tracked prices, and buy advice.`;

  return {
    title,
    description,
    openGraph: { title, description, siteName: "PriceTracked", type: "website" },
    twitter: { card: "summary_large_image", title, description }
  };
}

export default async function ProductPage({ params }: Props) {
  const { id } = await params;
  const loaded = await loadTrackedProduct(id);
  if (!loaded) notFound();

  const { product, viewer } = loaded;
  const productId = product._id!;

  const [samples, fullRange, priceEvents, compareLinks] = await Promise.all([
    getLatestSamples(productId),
    getFullRangeSummary(productId),
    loadPriceEvents(productId),
    loadCompareLinks(productId, viewer.userId!)
  ]);

  const observedSamples = samples.filter(isObservedSample);
  const insight = computePriceInsight(
    observedSamples.map((sample) => ({ price: sample.price, capturedAt: sample.capturedAt })),
    { now: new Date(), currentPrice: product.lastPrice }
  );
  const stats = {
    ...calculatePriceStats(samples, product.mrp),
    fullRange: {
      sampleCount: fullRange.sampleCount,
      highest: fullRange.highest
        ? { price: fullRange.highest.price, capturedAt: fullRange.highest.capturedAt.toISOString() }
        : undefined,
      lowest: fullRange.lowest
        ? { price: fullRange.lowest.price, capturedAt: fullRange.lowest.capturedAt.toISOString() }
        : undefined
    }
  };
  const currentPriceDrop = stats.current && stats.highest ? stats.highest.price - stats.current.price : 0;
  const isAtLowest = samples.length > 1 && stats.current?.price === stats.lowest?.price;

  // Automatic low-price baseline: same math as the scanner (prior genuine
  // observations only — the current observation is excluded so a drop cannot
  // move its own baseline).
  const dropPercent = getLowDropPercent();
  const priorPoints = samples
    .slice(0, Math.max(0, samples.length - 1))
    .map((sample) => ({ price: sample.price, capturedAt: sample.capturedAt }));
  const normalPrice = computeNormalPrice(priorPoints, {
    now: new Date(),
    currentPrice: product.lastPrice,
    dropPercent
  });
  const autoLow = {
    dropPercent,
    baseline: normalPrice.baseline,
    lowThreshold: normalPrice.lowThreshold,
    source: normalPrice.source,
    sampleCount: normalPrice.sampleCount,
    spanDays: Math.round(normalPrice.spanDays),
    isLow:
      normalPrice.lowThreshold != null && product.lastPrice != null
        ? product.lastPrice <= normalPrice.lowThreshold
        : false,
    actualDropPercent: normalPrice.actualDropPercent
  };

  let emailAlertsEnabled = true;
  let emailAddress: string | undefined = viewer.session?.user?.email || undefined;
  if (viewer.signedIn && viewer.userId) {
    await ensureUserEmail(viewer.userId, viewer.session?.user?.email);
    try {
      const preferences = await getUserEmailPreferences(viewer.userId);
      emailAlertsEnabled = preferences.emailAlertsEnabled;
      emailAddress = preferences.email || emailAddress;
    } catch {
      // Keep defaults if preferences cannot be read right now.
    }
  }

  return (
    <main className="shell" id="main-content">
      <header className="topbar">
        <Link className="brand" href="/" aria-label="PriceTracked home">
          <LogoMark />
          <span>PriceTracked</span>
        </Link>
        <div className="top-actions">
          <AuthButton session={viewer.session} />
          <ThemeToggle />
        </div>
      </header>

      <Link className="back-link" href="/" aria-label="Back to watchlist"><Icon name="arrow" size={16} /> Back to watchlist</Link>
      <section className="panel product-hero">
        <div className="product-hero-card">
          <ProductImage src={product.imageUrl} alt={product.title} priority />
          <div>
            <div className="detail-kicker"><span className="status-dot" aria-hidden="true" /> Watching price</div>
            <h1 className="product-hero-title">{product.title}</h1>
            <div className="product-meta">
              <span className="meta-chip">{getStoreLabel(product.store, product.normalizedUrl, product.storeLabel)}</span>
              <a className="meta-chip" href={product.normalizedUrl} target="_blank" rel="noreferrer">
                Open store page <Icon name="external" size={12} />
              </a>
              <span className="meta-chip">Every {getEffectiveScanEveryHours(product.scanEveryHours)}h</span>
              {product.lastScannedAt ? (
                <span className="meta-chip">Scanned {formatDate(product.lastScannedAt.toISOString())}</span>
              ) : null}
              {product.mrp && product.lastPrice && product.mrp > product.lastPrice ? (
                <span
                  className={`meta-chip${product.mrpSuspicious ? " mrp-flagged" : ""}`}
                  title={
                    product.mrpSuspicious
                      ? "Retailer-stated MRP looks inflated against our observed prices — reference only, not a real-drop claim"
                      : "Retailer-stated MRP — reference only, not a real-drop claim"
                  }
                >
                  Retailer-stated MRP {formatMoney(product.mrp, product.currency)} · reference only
                  {product.mrpSuspicious ? " · flagged" : ""}
                </span>
              ) : null}
            </div>
            <div className="price-insight-row">
              {insight.isRealDrop && insight.percentBelowUsual != null ? (
                <div className="price-insight real-drop">
                  <Icon name="trend" size={13} /> Real drop — {insight.percentBelowUsual}% below its usual tracked price
                </div>
              ) : insight.isLowestIn90Days ? (
                <div className="price-insight"><Icon name="trend" size={13} /> Lowest genuine observation in 90 days</div>
              ) : isAtLowest ? (
                <div className="price-insight"><Icon name="trend" size={13} /> Lowest observed price</div>
              ) : currentPriceDrop > 0 ? (
                <div className="price-insight"><Icon name="trend" size={13} /> {formatMoney(currentPriceDrop, product.currency)} below tracked high</div>
              ) : null}
              {insight.isLowestIn90Days && insight.isRealDrop ? (
                <div className="price-insight muted"><Icon name="check" size={13} /> Lowest in 90 days</div>
              ) : null}
            </div>
          </div>
          <div className="price-block">
            <span>Current price</span>
            <strong>{product.lastPrice != null ? formatMoney(product.lastPrice, product.currency) : "-"}</strong>
            {product.mrp && product.lastPrice && product.mrp > product.lastPrice ? (
              <small className="mrp-reference">
                Retailer-stated MRP: {formatMoney(product.mrp, product.currency)} (reference only)
              </small>
            ) : null}
          </div>
        </div>
        {product.lastError ? (
          <p className="error" role="status">
            Last scan attempt{product.lastAttemptAt ? ` on ${formatDate(product.lastAttemptAt.toISOString())}` : ""} failed: {product.lastError}. Showing the last valid price
            {product.lastScannedAt ? ` from ${formatDate(product.lastScannedAt.toISOString())}` : ""}; it will refresh at the next scheduled scan.
          </p>
        ) : null}
        <div className="product-actions" role="group" aria-label="Product actions">
          <RescanButton productId={id} />
          <ResetHistoryButton productId={id} />
        </div>
      </section>

      <BuyAdviceCard advice={stats.advice} currency={product.currency} />
      <p className="trust-note">
        Deal signals come from our own scanned price history, not retailer MRP.{" "}
        <Link href="/how-it-works#price-math">How we calculate this</Link>
      </p>
      {product.mrp && product.mrpSuspicious ? (
        <p className="mrp-warning" role="status">
          <Icon name="lock" size={13} /> The retailer-stated MRP ({formatMoney(product.mrp, product.currency)}) looks
          inflated compared with our observed prices. We show it as reference only and never count it as a real discount.
        </p>
      ) : null}

      <section className="panel insight-panel" aria-label="Deal insight from observed history">
        <div className="panel-heading-row">
          <div>
            <h2>Deal insight</h2>
            <p className="email-rule">
              Measured only against genuine direct/proxy observations from the last 90 days.
            </p>
          </div>
          <span className={`deal-pill confidence-${insight.confidence}`}>
            {insight.confidence === "established"
              ? "Established history"
              : insight.confidence === "emerging"
              ? "Emerging history"
              : insight.confidence === "building"
              ? "Building history"
              : "No observations yet"}
          </span>
        </div>
        <div className="insight-grid">
          <div className="insight-cell">
            <span>Usual tracked price (P75)</span>
            <strong>{insight.usualPrice != null ? formatMoney(insight.usualPrice, product.currency) : "Not enough history yet"}</strong>
            <small className="muted">
              {insight.usualPrice != null
                ? "75th percentile of genuine 90-day observations"
                : "Needs 5+ observations over 7+ days"}
            </small>
          </div>
          <div className="insight-cell">
            <span>Current vs usual</span>
            <strong>
              {insight.percentBelowUsual != null
                ? insight.percentBelowUsual > 0
                  ? `${insight.percentBelowUsual}% below usual`
                  : insight.percentBelowUsual < 0
                  ? `${Math.abs(insight.percentBelowUsual)}% above usual`
                  : "At usual price"
                : "—"}
            </strong>
            <small className="muted">
              Real drop threshold: {insight.dropPercent}% below usual
              {insight.lowThreshold != null ? ` (${formatMoney(insight.lowThreshold, product.currency)})` : ""}
            </small>
          </div>
          <div className="insight-cell">
            <span>Lowest in 90 days</span>
            <strong>{insight.lowest90d ? formatMoney(insight.lowest90d.price, product.currency) : "—"}</strong>
            <small className="muted">
              {insight.lowest90d
                ? `${insight.isLowestIn90Days ? "Current price is at this low" : `Seen ${formatShortDate(insight.lowest90d.capturedAt)}`}`
                : "No genuine observations in 90 days"}
            </small>
          </div>
          <div className="insight-cell">
            <span>Evidence</span>
            <strong>{insight.sampleCount} obs · {insight.spanDays}d</strong>
            <small className="muted">Genuine direct/proxy scans only</small>
          </div>
        </div>
      </section>

      <TargetPriceAlert
        productId={id}
        currentPrice={product.lastPrice}
        currency={product.currency}
        initialTargetPrice={product.targetPrice}
        initialTargetAlertEnabled={product.targetAlertEnabled}
        lowestPrice={stats.lowest?.price}
        mrp={product.mrp}
        autoLow={autoLow}
        emailAlertsEnabled={emailAlertsEnabled}
        emailAddress={emailAddress}
        emailDeliveryConfigured={isEmailConfigured()}
      />

      <section className="grid stats-grid" aria-label="Price statistics" data-reveal>
        <Stat label="Current price" value={stats.current ? formatMoney(stats.current.price, product.currency) : "None"} note={stats.current ? `as of ${formatDate(stats.current.capturedAt)}` : undefined} />
        <Stat
          label="Lowest observed"
          value={stats.fullRange?.lowest ? formatMoney(stats.fullRange.lowest.price, product.currency) : "None"}
          note={stats.fullRange?.lowest ? formatDate(stats.fullRange.lowest.capturedAt) : undefined}
        />
        <Stat label="Highest observed" value={stats.fullRange?.highest ? formatMoney(stats.fullRange.highest.price, product.currency) : "None"} note={stats.fullRange?.highest ? formatDate(stats.fullRange.highest.capturedAt) : undefined} />
        <Stat label="Typical price" value={stats.common ? formatMoney(stats.common.price, product.currency) : "None"} note={stats.common ? `most common snapshot · ${stats.common.percentage}% of observations` : undefined} />
        <Stat label="Price observations" value={String(stats.fullRange?.sampleCount ?? stats.sampleCount)} note={`${stats.changes.count} ${stats.changes.count === 1 ? "change" : "changes"} observed`} />
      </section>

      <section className="detail-grid" data-reveal>
        <div className="panel">
          <h2>Price history</h2>
          <ProductChart
            samples={samples
              .filter(isObservedSample)
              .map((sample) => ({
                price: sample.price,
                capturedAt: sample.capturedAt.toISOString(),
                source: sample.source
              }))}
            currency={product.currency}
            mrp={product.mrp}
          />
        </div>
        <div className="panel">
          <div className="panel-heading-row"><h2>Recent scans</h2><span className="list-count">{samples.length} total</span></div>
          <div className="samples">
            {[...samples].reverse().slice(0, 12).map((sample) => {
              return (
                <div className="sample-row" key={sample._id?.toString()}>
                  <div>
                    <span>{formatDate(sample.capturedAt.toISOString())}</span>
                    <small>
                      {sample.source === "proxy" ? "Proxy scan" : "Live scan"}
                      {sample.inStock === false ? " · Out of stock" : ""}
                    </small>
                  </div>
                  <strong>
                    {formatMoney(sample.price, sample.currency)}
                  </strong>
                </div>
              );
            })}
            {samples.length === 0 ? <p className="muted">Your first price snapshot will appear here.</p> : null}
          </div>
        </div>
      </section>

      <section className="panel timeline-panel" aria-labelledby="price-changes-heading" data-reveal>
        <div className="panel-heading-row">
          <h2 id="price-changes-heading">Price changes</h2>
          <span className="list-count">{priceEvents.length} recorded</span>
        </div>
        {priceEvents.length > 0 ? (
          <div className="timeline-list">
            {priceEvents.slice(0, 12).map((event) => (
              <div className="timeline-row" key={event.id}>
                <span className={`timeline-badge ${event.kind}`}>
                  {event.kind === "drop" ? "Drop" : "Rise"}
                </span>
                <div className="timeline-detail">
                  <strong>
                    {formatMoney(event.fromPrice, event.currency)} → {formatMoney(event.toPrice, event.currency)}
                  </strong>
                  <small className="muted">{formatDate(event.observedAt)}</small>
                </div>
                <span className={`timeline-change ${event.kind}`}>
                  {event.changePercent > 0 ? "+" : ""}
                  {event.changePercent}%
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="muted">
            Price changes between consecutive genuine scans will appear here.
          </p>
        )}
      </section>

      <CompareLinks
        productId={id}
        currency={product.currency}
        mainTitle={product.title}
        mainPrice={product.lastPrice}
        mainStoreLabel={getStoreLabel(product.store, product.normalizedUrl, product.storeLabel)}
        mainUrl={product.normalizedUrl}
        initialLinks={compareLinks}
      />

      <SharePanel productId={id} initialToken={product.shareToken} />

      <SiteFooter />
    </main>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="stat">
      <span>{label}</span>
      <strong>{value}</strong>
      {note ? <p className="muted">{note}</p> : null}
    </div>
  );
}

function formatMoney(value: number, currency: string) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: currency || "INR",
    maximumFractionDigits: 0
  }).format(value);
}

function formatShortDate(value: string) {
  return new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(value));
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(value));
}
