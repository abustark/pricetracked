import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { calculatePriceStats, isObservedSample } from "@/lib/analytics";
import { getFullRangeSummary } from "@/lib/history";
import { computePriceInsight } from "@/lib/price-insights";
import { loadSharedProduct, loadSharedSamples } from "@/lib/share";
import { getStoreLabel } from "@/lib/store-shared";
import { formatDate, formatMoney } from "@/lib/format";
import { Icon, LogoMark } from "@/components/Icons";
import { ProductChart } from "@/components/ProductChart";
import { ProductImage } from "@/components/ProductImage";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ token: string }>;
};

const CONFIDENCE_LABELS = {
  none: "No observations yet",
  building: "Building history",
  emerging: "Emerging history",
  established: "Established history"
} as const;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { token } = await params;
  const product = await loadSharedProduct(token);
  if (!product) notFound();

  const title = `${product.title} — observed price history`;
  const description = `Read-only observed price history for ${product.title}${product.lastPrice != null ? `, currently ${formatMoney(product.lastPrice, product.currency)}` : ""}.`;

  return {
    title,
    description,
    robots: { index: false, follow: false },
    openGraph: {
      title,
      description,
      siteName: "PriceTracked",
      type: "website"
    },
    twitter: { card: "summary_large_image", title, description }
  };
}

/**
 * Public read-only share page. Resolved only by an explicit random share
 * token; never shows owner/account info, alerts, targets or edit controls.
 */
export default async function SharedProductPage({ params }: Props) {
  const { token } = await params;
  const product = await loadSharedProduct(token);
  if (!product || !product._id) notFound();

  const [samples, fullRange] = await Promise.all([
    loadSharedSamples(product._id),
    getFullRangeSummary(product._id)
  ]);
  const stats = calculatePriceStats(samples, product.mrp);
  const observed = samples.filter(isObservedSample);
  const insight = computePriceInsight(
    observed.map((sample) => ({ price: sample.price, capturedAt: sample.capturedAt })),
    { now: new Date(), currentPrice: product.lastPrice }
  );
  const currency = product.currency || "INR";
  const storeLabel = getStoreLabel(product.store, product.normalizedUrl, product.storeLabel);
  const mrpReference =
    product.mrp && product.lastPrice && product.mrp > product.lastPrice ? product.mrp : undefined;

  return (
    <>
      <header className="share-topbar shell">
        <Link className="brand" href="/" aria-label="PriceTracked home">
          <LogoMark />
          <span>PriceTracked</span>
        </Link>
        <Link className="button button-primary" href="/">
          Track your own prices
        </Link>
      </header>
      <main className="shell share-page" id="main-content" tabIndex={-1}>
      <p className="share-readonly-note">
        <Icon name="lock" size={13} /> Public read-only price history. No account details, alerts or edit access.
      </p>

      <section className="product-hero" aria-labelledby="shared-product-title">
        <div className="product-hero-grid">
          <div className="product-hero-image">
            <ProductImage src={product.imageUrl} alt="" priority />
          </div>
          <div className="product-hero-info">
            <div className="detail-kicker">
              <span className="status-dot" aria-hidden="true" /> Shared price history
            </div>
            <h1 className="product-hero-title" id="shared-product-title">{product.title}</h1>
            <div className="product-meta">
              <span className="store-chip">
                <span className={`store-dot ${product.store}`} aria-hidden="true" />
                {storeLabel}
              </span>
              {product.lastScannedAt ? (
                <span className="meta-chip">Last observed {formatDate(product.lastScannedAt)}</span>
              ) : null}
              <span className={`confidence-pill confidence-${insight.confidence}`}>
                {CONFIDENCE_LABELS[insight.confidence]}
              </span>
            </div>
            <div className="price-insight-row">
              {insight.isRealDrop && insight.percentBelowUsual != null ? (
                <span className="price-insight real-drop">
                  <Icon name="trend" size={13} /> Real drop — {insight.percentBelowUsual}% below its usual price
                </span>
              ) : insight.isLowestIn90Days ? (
                <span className="price-insight">
                  <Icon name="trend" size={13} /> Lowest genuine observation in 90 days
                </span>
              ) : null}
              {insight.sampleCount > 0 ? (
                <span className="price-insight muted">
                  <Icon name="check" size={13} /> {insight.sampleCount} observations in 90 days
                </span>
              ) : null}
            </div>
          </div>
          <div className="price-block">
            <span>Current price</span>
            <strong>{product.lastPrice != null ? formatMoney(product.lastPrice, currency) : "—"}</strong>
            {mrpReference ? (
              <small className="mrp-reference" title="Retailer-stated MRP — reference only, not a real-drop claim">
                MRP {formatMoney(mrpReference, currency)} · reference only
                {product.mrpSuspicious ? " · flagged" : ""}
              </small>
            ) : null}
          </div>
        </div>

        <div className="product-actions">
          <a className="button button-secondary" href={product.normalizedUrl} target="_blank" rel="noreferrer">
            <Icon name="external" size={15} /> Open store <span className="sr-only">(opens in new tab)</span>
          </a>
        </div>
      </section>

      <section className="panel chart-panel" aria-labelledby="shared-chart-heading">
        <div className="chart-head">
          <div>
            <h2 id="shared-chart-heading">Observed price history</h2>
            <p className="email-rule">
              Genuine direct and proxy observations only. Stats use the same history window as the
              owner view.
            </p>
          </div>
        </div>
        <ProductChart
          samples={observed.map((sample) => ({
            price: sample.price,
            capturedAt: sample.capturedAt.toISOString(),
            source: sample.source
          }))}
          currency={currency}
          mrp={mrpReference}
          usualPrice={insight.usualPrice}
        />
        <div className="stats-strip" aria-label="Observed price statistics">
          <div className="stat stat-featured">
            <span>Current</span>
            <strong>{product.lastPrice != null ? formatMoney(product.lastPrice, currency) : "—"}</strong>
            {stats.current ? <p>as of {formatDate(stats.current.capturedAt)}</p> : null}
          </div>
          <div className="stat">
            <span>Usual price (P75)</span>
            <strong>{insight.usualPrice != null ? formatMoney(insight.usualPrice, currency) : "Building"}</strong>
            <p>{insight.usualPrice != null ? "75th percentile · last 90 days" : "Needs 5+ observations over 7+ days"}</p>
          </div>
          <div className="stat">
            <span>Observed low</span>
            <strong>{fullRange.lowest ? formatMoney(fullRange.lowest.price, currency) : "—"}</strong>
            <p>{fullRange.lowest ? formatDate(fullRange.lowest.capturedAt.toISOString()) : "No observations yet"}</p>
          </div>
          <div className="stat">
            <span>Observed high</span>
            <strong>{fullRange.highest ? formatMoney(fullRange.highest.price, currency) : "—"}</strong>
            <p>{fullRange.highest ? formatDate(fullRange.highest.capturedAt.toISOString()) : "No observations yet"}</p>
          </div>
        </div>
        <p className="support-line">
          {fullRange.sampleCount} total observations · {insight.sampleCount} in the last 90 days.{" "}
          <Link className="text-link" href="/how-it-works#price-math">How we measure this</Link>
        </p>
      </section>

      <section className="share-cta" aria-label="Track your own prices">
        <div>
          <h2>Track any product&apos;s observed price history.</h2>
          <p>Paste a product link, set a target, and see real drops against the usual observed price — never retailer MRP.</p>
        </div>
        <div className="cta-actions">
          <Link className="button button-primary" href="/">
            Track your own prices <Icon name="arrow" size={15} />
          </Link>
          <Link className="button button-secondary" href="/how-it-works">
            How it works
          </Link>
        </div>
      </section>

      </main>
      <footer className="share-footer shell">
        <p className="support-line">
          Price data is informational - always confirm the final price at checkout.{" "}
          <Link className="text-link" href="/privacy">Privacy</Link>
        </p>
      </footer>
    </>
  );
}
