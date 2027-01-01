import { cache, Suspense } from "react";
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
import { getStoreLabel } from "@/lib/store-shared";
import { formatDate, formatMoney, formatShortDate } from "@/lib/format";
import { getViewer } from "@/lib/viewer";
import type { ProductDocument } from "@/lib/types";
import { AppHeader } from "@/components/AppHeader";
import { AuthButton } from "@/components/AuthButton";
import { BackButton } from "@/components/BackButton";
import { BuyAdviceCard } from "@/components/BuyAdviceCard";
import { CompareLinks } from "@/components/CompareLinks";
import { Icon } from "@/components/Icons";
import { MobileActionBar } from "@/components/MobileActionBar";
import { ProductChart } from "@/components/ProductChart";
import { ProductHistoryTabs } from "@/components/ProductHistoryTabs";
import { ProductImage } from "@/components/ProductImage";
import { RescanButton } from "@/components/RescanButton";
import { ResetHistoryButton } from "@/components/ResetHistoryButton";
import { SharePanel } from "@/components/SharePanel";
import { SiteFooter } from "@/components/SiteFooter";
import { Skeleton } from "@/components/Skeleton";
import { TargetPriceAlert } from "@/components/TargetPriceAlert";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ id: string }>;
};

type ProductLookup =
  | {
      status: "found";
      product: ProductDocument;
      viewer: Awaited<ReturnType<typeof getViewer>>;
    }
  | { status: "signed-out" }
  | { status: "missing" };

/**
 * Shared, request-scoped product lookup for both `generateMetadata` and the
 * page render. Resolving the id/viewer before streaming lets bad or non-owned
 * ids return a real 404, while signed-out visitors get an honest sign-in prompt
 * instead of a generic missing-page message.
 */
const loadTrackedProduct = cache(async (id: string): Promise<ProductLookup> => {
  if (!ObjectId.isValid(id)) return { status: "missing" };
  const viewer = await getViewer();
  if (!viewer.userId) return { status: "signed-out" };

  const db = await getDb();
  const product = await db.collection<ProductDocument>("products").findOne({
    _id: new ObjectId(id),
    userId: viewer.userId
  });
  if (!product) return { status: "missing" };

  return { status: "found", product, viewer };
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const lookup = await loadTrackedProduct(id);
  if (lookup.status === "signed-out") {
    return {
      title: "Sign in to see this product",
      description: "This product belongs to a PriceTracked watchlist. Sign in to view it.",
      robots: { index: false, follow: false }
    };
  }
  if (lookup.status === "missing") notFound();

  const { product } = lookup;
  const title = product.title;
  const description = `Observed price history for ${product.title}: current price, lowest and highest tracked prices, and buy advice.`;

  return {
    title,
    description,
    robots: { index: false, follow: false },
    openGraph: { title, description, siteName: "PriceTracked", type: "website" },
    twitter: { card: "summary_large_image", title, description }
  };
}

function nextCheckLabel(product: ProductDocument): string {
  if (!product.active) return "Tracking paused";
  if (!product.nextScanAt) return "Next check at the daily run";
  const diff = product.nextScanAt.getTime() - Date.now();
  if (Number.isNaN(diff) || diff <= 0) return "Check due at the next daily run";
  const hours = Math.round(diff / 3600000);
  if (hours < 1) return "Next check in under 1h";
  if (hours < 48) return `Next check in ~${hours}h`;
  return `Next check in ~${Math.round(hours / 24)}d`;
}

export default async function ProductPage({ params }: Props) {
  const { id } = await params;
  const lookup = await loadTrackedProduct(id);
  if (lookup.status === "missing") notFound();

  if (lookup.status === "signed-out") {
    return (
      <>
        <AppHeader />
        <main className="shell" id="main-content" tabIndex={-1}>
          <section className="notfound" aria-labelledby="signed-out-title">
            <p className="notfound-code">Private watchlist item</p>
            <h1 id="signed-out-title">Sign in to see this watchlist item.</h1>
            <p>
              This product belongs to a PriceTracked watchlist. Sign in with Google to view its
              observed price history. If someone shared a read-only link with you, open that share
              link instead.
            </p>
            <div className="notfound-actions">
              <AuthButton session={null} />
              <Link className="button button-secondary" href="/watchlist">
                Back to watchlist
              </Link>
            </div>
            <nav className="notfound-links" aria-label="Helpful links">
              <Link href="/how-it-works">How it works</Link>
              <Link href="/settings">Settings</Link>
            </nav>
          </section>
        </main>
        <SiteFooter />
      </>
    );
  }

  const { product, viewer } = lookup;

  return (
    <>
      <AppHeader />
      <main className="shell product-page" id="main-content" tabIndex={-1}>
        <Suspense fallback={<ProductSkeleton />}>
          <ProductDetail id={id} product={product} viewer={viewer} />
        </Suspense>
      </main>
      <SiteFooter />
    </>
  );
}

function ProductSkeleton() {
  return (
    <div className="route-loading" aria-busy="true" aria-label="Loading product">
      <Skeleton className="skeleton-hero" />
      <Skeleton className="skeleton-panel" />
      <Skeleton className="skeleton-panel" />
    </div>
  );
}

type ProductDetailProps = {
  id: string;
  product: ProductDocument;
  viewer: Awaited<ReturnType<typeof getViewer>>;
};

async function ProductDetail({ id, product, viewer }: ProductDetailProps) {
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

  const storeLabel = getStoreLabel(product.store, product.normalizedUrl, product.storeLabel);
  const status = !product.active
    ? { label: "Paused", dot: "paused-dot" }
    : product.lastError
      ? { label: "Needs attention", dot: "error-dot" }
      : { label: "Tracking", dot: "" };
  const latestObserved = observedSamples[0];
  const latestSource = latestObserved?.source === "proxy" ? "Proxy scan" : latestObserved ? "Direct scan" : null;
  const mrpReference =
    product.mrp && product.lastPrice && product.mrp > product.lastPrice ? product.mrp : undefined;

  return (
    <>
        <nav className="product-breadcrumb" aria-label="Breadcrumb">
          <BackButton fallbackHref="/watchlist" label="Back" />
          <span className="muted" aria-hidden="true">/</span>
          <Link className="breadcrumb-link" href="/watchlist">Watchlist</Link>
        </nav>

        <section className="product-hero" id="product-hero" aria-labelledby="product-title">
          <div className="product-hero-grid">
            <div className="product-hero-image">
              <ProductImage src={product.imageUrl} alt="" priority />
            </div>

            <div className="product-hero-info">
              <div className="detail-kicker">
                <span className={`status-dot ${status.dot}`} aria-hidden="true" /> {status.label}
              </div>
              <h1 className="product-hero-title" id="product-title">{product.title}</h1>
              <div className="product-meta">
                <span className="store-chip">
                  <span className={`store-dot ${product.store}`} aria-hidden="true" />
                  {storeLabel}
                </span>
                {latestSource ? (
                  <span className="meta-chip">
                    {latestSource}
                    {product.lastScannedAt ? ` · ${formatDate(product.lastScannedAt)}` : ""}
                  </span>
                ) : null}
                <span className="meta-chip">Recheck every {getEffectiveScanEveryHours(product.scanEveryHours)}h</span>
                <span className="meta-chip">{nextCheckLabel(product)}</span>
              </div>
              {product.mrp && product.mrpSuspicious ? (
                <p className="mrp-warning">
                  <Icon name="info" size={13} />
                  <span>
                    Retailer MRP is well above observed prices, so it&apos;s flagged and left out of
                    drop and alert math. <Link href="/how-it-works#price-math">Why</Link>
                  </span>
                </p>
              ) : null}
            </div>

            <div className="price-block">
              <span>Current price</span>
              <strong>{product.lastPrice != null ? formatMoney(product.lastPrice, product.currency) : "—"}</strong>
              {mrpReference ? (
                <small className="mrp-reference" title="Retailer-stated MRP (context price)">
                  MRP {formatMoney(mrpReference, product.currency)}
                  {product.mrpSuspicious ? " · above observed range" : ""}
                </small>
              ) : null}
            </div>
          </div>

          {product.lastError ? (
            <p className="product-alert error" role="alert">
              <Icon name="info" size={15} />
              <span>
                Last scan attempt{product.lastAttemptAt ? ` on ${formatDate(product.lastAttemptAt)}` : ""} failed:{" "}
                {product.lastError}. Showing the last valid price
                {product.lastScannedAt ? ` from ${formatDate(product.lastScannedAt)}` : ""}; it will refresh at the next scheduled scan.
              </span>
            </p>
          ) : null}

          <div className="product-actions" role="group" aria-label="Product actions">
            <a className="button button-primary" href="#price-alert">
              <Icon name="target" size={15} /> Set target
            </a>
            <RescanButton productId={id} />
            <a className="button button-secondary" href={product.normalizedUrl} target="_blank" rel="noreferrer">
              <Icon name="external" size={15} /> Open store <span className="sr-only">(opens in new tab)</span>
            </a>
          </div>
        </section>

        <BuyAdviceCard
          advice={stats.advice}
          currency={product.currency}
          insight={insight}
          targetPrice={product.targetPrice}
        />

        <section className="panel chart-panel" aria-labelledby="price-history-heading">
          <div className="chart-head">
            <div>
              <h2 id="price-history-heading">Price history</h2>
              <p className="email-rule">
                Every point is a recorded direct or proxy scan. MRP is shown as the store&apos;s
                listed price for context.
              </p>
            </div>
          </div>
          <ProductChart
            samples={observedSamples.map((sample) => ({
              price: sample.price,
              capturedAt: sample.capturedAt.toISOString(),
              source: sample.source
            }))}
            currency={product.currency}
            mrp={mrpReference}
            targetPrice={product.targetPrice}
            usualPrice={insight.usualPrice}
          />
          <div className="stats-strip" aria-label="Observed price statistics">
            <div className="stat stat-featured">
              <span>Current</span>
              <strong>{product.lastPrice != null ? formatMoney(product.lastPrice, product.currency) : "—"}</strong>
              {latestObserved ? <p>as of {formatDate(latestObserved.capturedAt)}</p> : null}
            </div>
            <div className="stat">
              <span>Usual price (P75)</span>
              <strong>{insight.usualPrice != null ? formatMoney(insight.usualPrice, product.currency) : "Building"}</strong>
              <p>
                {insight.usualPrice != null
                  ? `75th percentile · ${insight.sampleCount} obs over ${Math.round(insight.spanDays)}d`
                  : "Needs 5+ observations over 7+ days"}
              </p>
            </div>
            <div className="stat">
              <span>Observed low</span>
              <strong>{stats.fullRange?.lowest ? formatMoney(stats.fullRange.lowest.price, product.currency) : "—"}</strong>
              <p>{stats.fullRange?.lowest ? formatDate(stats.fullRange.lowest.capturedAt) : "No observations yet"}</p>
            </div>
            <div className="stat">
              <span>Observed high</span>
              <strong>{stats.fullRange?.highest ? formatMoney(stats.fullRange.highest.price, product.currency) : "—"}</strong>
              <p>{stats.fullRange?.highest ? formatDate(stats.fullRange.highest.capturedAt) : "No observations yet"}</p>
            </div>
          </div>
          {insight.lowest90d ? (
            <p className="support-line">
              Lowest in 90 days: {formatMoney(insight.lowest90d.price, product.currency)} ·{" "}
              {insight.isLowestIn90Days
                ? "current price is at this low"
                : `seen ${formatShortDate(insight.lowest90d.capturedAt)}`}
              {" "}· {stats.fullRange?.sampleCount ?? samples.length} total observations ·{" "}
              {stats.changes.count} {stats.changes.count === 1 ? "change" : "changes"} observed
            </p>
          ) : (
            <p className="support-line">
              {stats.fullRange?.sampleCount ?? samples.length} total observations ·{" "}
              {stats.changes.count} {stats.changes.count === 1 ? "change" : "changes"} observed
            </p>
          )}
        </section>

        <div id="price-alert">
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
        </div>

        <ProductHistoryTabs
          samples={samples.map((sample) => ({
            id: sample._id?.toString() ?? `${sample.capturedAt.getTime()}-${sample.price}`,
            price: sample.price,
            currency: sample.currency,
            capturedAt: sample.capturedAt.toISOString(),
            source: sample.source,
            inStock: sample.inStock
          }))}
          events={priceEvents.map((event) => ({
            id: event.id,
            kind: event.kind,
            fromPrice: event.fromPrice,
            toPrice: event.toPrice,
            currency: event.currency,
            observedAt: event.observedAt,
            changePercent: event.changePercent
          }))}
        />

        <CompareLinks
          productId={id}
          currency={product.currency}
          mainTitle={product.title}
          mainPrice={product.lastPrice}
          mainStoreLabel={storeLabel}
          mainStore={product.store}
          mainUrl={product.normalizedUrl}
          initialLinks={compareLinks}
          initialNow={Date.now()}
        />

        <SharePanel productId={id} initialToken={product.shareToken} />

        <details className="danger-zone">
          <summary>Danger zone</summary>
          <div className="danger-zone-body">
            <p>
              <strong>Reset price history.</strong> Deletes{" "}
              {stats.fullRange?.sampleCount ?? samples.length} saved{" "}
              {(stats.fullRange?.sampleCount ?? samples.length) === 1 ? "observation" : "observations"},
              resets confidence to Building, and triggers a fresh scan. This cannot be undone.
              Deleting the product itself lives in the watchlist row menu.
            </p>
            <ResetHistoryButton productId={id} observationCount={stats.fullRange?.sampleCount ?? samples.length} />
          </div>
        </details>

        <MobileActionBar price={product.lastPrice} currency={product.currency} storeUrl={product.normalizedUrl} />
    </>
  );
}
