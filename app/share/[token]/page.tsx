import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { calculatePriceStats, isObservedSample } from "@/lib/analytics";
import { computePriceInsight } from "@/lib/price-insights";
import { loadSharedProduct, loadSharedSamples } from "@/lib/share";
import { getStoreLabel } from "@/lib/stores";
import { ProductChart } from "@/components/ProductChart";
import { ProductImage } from "@/components/ProductImage";
import { Icon, LogoMark } from "@/components/Icons";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ token: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { token } = await params;
  const product = await loadSharedProduct(token);
  if (!product) notFound();

  const title = `${product.title} — observed price history — PriceTracked`;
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

  const samples = await loadSharedSamples(product._id, 500);
  const stats = calculatePriceStats(samples, product.mrp);
  const observed = samples.filter(isObservedSample);
  const insight = computePriceInsight(
    observed.map((sample) => ({ price: sample.price, capturedAt: sample.capturedAt })),
    { now: new Date(), currentPrice: product.lastPrice }
  );
  const currency = product.currency || "INR";

  return (
    <main className="shell share-page" id="main-content">
      <header className="topbar">
        <Link className="brand" href="/" aria-label="PriceTracked home">
          <LogoMark />
          <span>PriceTracked</span>
        </Link>
        <Link className="button secondary" href="/">
          Track your own prices
        </Link>
      </header>

      <p className="share-readonly-note">
        <Icon name="lock" size={13} /> Public read-only price history. No account details, alerts or edit access.
      </p>

      <section className="panel product-hero">
        <div className="product-hero-card">
          <ProductImage src={product.imageUrl} alt={product.title} priority />
          <div>
            <div className="detail-kicker"><span className="status-dot" aria-hidden="true" /> Shared price history</div>
            <h1 className="product-hero-title">{product.title}</h1>
            <div className="product-meta">
              <span className="meta-chip">{getStoreLabel(product.store, product.normalizedUrl, product.storeLabel)}</span>
              <a className="meta-chip" href={product.normalizedUrl} target="_blank" rel="noreferrer">
                Open store page <Icon name="external" size={12} />
              </a>
              {product.lastScannedAt ? (
                <span className="meta-chip">Last observed {formatDate(product.lastScannedAt.toISOString())}</span>
              ) : null}
              {product.mrp && product.lastPrice && product.mrp > product.lastPrice ? (
                <span
                  className={`meta-chip${product.mrpSuspicious ? " mrp-flagged" : ""}`}
                  title="Retailer-stated MRP — reference only, not a real-drop claim"
                >
                  Retailer-stated MRP {formatMoney(product.mrp, currency)} · reference only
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
              ) : null}
            </div>
          </div>
          <div className="price-block">
            <span>Current price</span>
            <strong>{product.lastPrice != null ? formatMoney(product.lastPrice, currency) : "-"}</strong>
            {product.mrp && product.lastPrice && product.mrp > product.lastPrice ? (
              <small className="mrp-reference">
                Retailer-stated MRP: {formatMoney(product.mrp, currency)} (reference only)
              </small>
            ) : null}
          </div>
        </div>
      </section>

      <section className="grid stats-grid" aria-label="Price statistics">
        <Stat label="Current price" value={stats.current ? formatMoney(stats.current.price, currency) : "None"} note={stats.current ? `as of ${formatDate(stats.current.capturedAt)}` : undefined} />
        <Stat label="Lowest observed" value={stats.lowest ? formatMoney(stats.lowest.price, currency) : "None"} note={stats.lowest ? formatDate(stats.lowest.capturedAt) : undefined} />
        <Stat label="Highest observed" value={stats.highest ? formatMoney(stats.highest.price, currency) : "None"} note={stats.highest ? formatDate(stats.highest.capturedAt) : undefined} />
        <Stat
          label="Usual tracked price (P75)"
          value={insight.usualPrice != null ? formatMoney(insight.usualPrice, currency) : "Building"}
          note={insight.usualPrice != null ? "75th percentile · last 90 days" : "Needs 5+ observations over 7+ days"}
        />
        <Stat label="Observations" value={String(stats.sampleCount)} note={`${insight.sampleCount} in last 90 days`} />
      </section>

      <section className="panel" aria-label="Observed price chart">
        <h2>Observed price history</h2>
        <ProductChart
          samples={observed.map((sample) => ({
            price: sample.price,
            capturedAt: sample.capturedAt.toISOString(),
            source: sample.source
          }))}
          currency={currency}
          mrp={product.mrp}
        />
      </section>

      <p className="trust-note">
        Deal signals come from PriceTracked&apos;s own scanned price history, not retailer MRP.{" "}
        <Link href="/how-it-works#price-math">How we calculate this</Link>
      </p>

      <footer className="share-footer">
        <Link className="text-link" href="/">
          Track any product&apos;s price history on PriceTracked
        </Link>
      </footer>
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

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(value));
}
