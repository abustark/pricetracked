import { ImageResponse } from "next/og";
import { isObservedSample } from "@/lib/analytics";
import { computePriceInsight, type PriceInsight } from "@/lib/price-insights";
import { loadSharedProduct, loadSharedSamples } from "@/lib/share";
import { getStoreLabel } from "@/lib/store-shared";

export const alt = "PriceTracked shared observed price history";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ token: string }>;
};

const CONFIDENCE_LABELS: Record<PriceInsight["confidence"], string> = {
  none: "No observations yet",
  building: "Building history",
  emerging: "Emerging history",
  established: "Established history"
};

function truncate(value: string, max: number): string {
  const clean = value.replace(/\s+/g, " ").trim();
  return clean.length <= max ? clean : `${clean.slice(0, max - 1).trimEnd()}…`;
}

function formatMoney(value: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: currency || "INR",
      maximumFractionDigits: 0
    }).format(value);
  } catch {
    return `${currency || "INR"} ${Math.round(value)}`;
  }
}

/** Downsampled sparkline path over observed samples (chronological). */
function buildSparkline(prices: number[], width: number, height: number): string {
  if (prices.length < 2) return "";
  const maxPoints = 48;
  const step = Math.max(1, Math.ceil(prices.length / maxPoints));
  const sampled: number[] = [];
  for (let i = 0; i < prices.length; i += step) sampled.push(prices[i]);
  if (sampled[sampled.length - 1] !== prices[prices.length - 1]) sampled.push(prices[prices.length - 1]);

  const min = Math.min(...sampled);
  const max = Math.max(...sampled);
  const range = max - min || 1;
  const padX = 4;
  const padY = 10;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;
  return sampled
    .map((price, index) => {
      const x = padX + (innerW * index) / Math.max(1, sampled.length - 1);
      const y = padY + innerH * (1 - (price - min) / range);
      return `${index === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(" ");
}

/**
 * Generated Open Graph card for a public share link. Uses only the shared
 * product's public fields and observed samples - never owner/account info.
 */
export default async function SharedProductOgImage({ params }: Props) {
  const { token } = await params;
  const product = await loadSharedProduct(token).catch(() => null);

  if (!product || !product._id) {
    return new ImageResponse(
      (
        <div
          style={{
            width: "100%",
            height: "100%",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "#123b37",
            background: "#f7f4ec",
            fontSize: 44,
            fontWeight: 700,
            fontFamily: "sans-serif"
          }}
        >
          PriceTracked · shared price history unavailable
        </div>
      ),
      { ...size }
    );
  }

  const samples = await loadSharedSamples(product._id).catch(() => []);
  const observed = samples.filter(isObservedSample);
  const insight = computePriceInsight(
    observed.map((sample) => ({ price: sample.price, capturedAt: sample.capturedAt })),
    { now: new Date(), currentPrice: product.lastPrice }
  );
  const prices = observed.map((sample) => sample.price);
  const low = prices.length ? Math.min(...prices) : null;
  const high = prices.length ? Math.max(...prices) : null;
  const sparkPath = buildSparkline(prices, 300, 84);

  const currency = product.currency || "INR";
  const price = product.lastPrice != null ? formatMoney(product.lastPrice, currency) : "Price not observed yet";
  const store = getStoreLabel(product.store, product.normalizedUrl, product.storeLabel);
  const title = truncate(product.title || "Tracked product", 64);
  const confidence = CONFIDENCE_LABELS[insight.confidence];
  const rangeLine = prices.length
    ? `Observed low ${low != null ? formatMoney(low, currency) : "—"} · high ${high != null ? formatMoney(high, currency) : "—"}`
    : "No genuine observations yet";
  const mrp =
    product.mrp && product.lastPrice && product.mrp > product.lastPrice
      ? `Retailer-stated MRP ${formatMoney(product.mrp, currency)} · reference only${product.mrpSuspicious ? " · flagged as inflated" : ""}`
      : null;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 60,
          color: "#1c2b28",
          background:
            "radial-gradient(circle at 88% 10%, rgba(11, 124, 112, 0.18), transparent 420px), radial-gradient(circle at 6% 92%, rgba(196, 138, 72, 0.16), transparent 360px), #f7f4ec",
          fontFamily: "sans-serif"
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <span style={{ fontSize: 30, fontWeight: 700, letterSpacing: -0.5, color: "#123b37" }}>
            PriceTracked
          </span>
          <span
            style={{
              display: "flex",
              padding: "8px 16px",
              border: "1px solid rgba(11, 124, 112, 0.3)",
              borderRadius: 999,
              background: "rgba(11, 124, 112, 0.1)",
              color: "#0b6b5f",
              fontSize: 17,
              fontWeight: 600
            }}
          >
            Read-only observed history
          </span>
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 36 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 12, maxWidth: 660 }}>
            <span style={{ fontSize: 20, color: "#52605c" }}>{store}</span>
            <span style={{ fontSize: 46, fontWeight: 700, letterSpacing: -1.2, lineHeight: 1.08, color: "#123b37" }}>
              {title}
            </span>
            <span style={{ fontSize: 56, fontWeight: 800, letterSpacing: -1.8, color: "#0b6b5f" }}>{price}</span>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span
                style={{
                  display: "flex",
                  padding: "5px 12px",
                  borderRadius: 999,
                  background: "rgba(255, 255, 255, 0.75)",
                  border: "1px solid rgba(11, 124, 112, 0.2)",
                  fontSize: 16,
                  fontWeight: 600,
                  color: "#0b6b5f"
                }}
              >
                {confidence}
              </span>
              <span style={{ fontSize: 17, color: "#52605c" }}>{rangeLine}</span>
            </div>
            {mrp ? <span style={{ fontSize: 17, color: "#52605c" }}>{mrp}</span> : null}
          </div>

          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 12,
              width: 340,
              padding: 20,
              borderRadius: 24,
              background: "rgba(255, 255, 255, 0.72)",
              border: "1px solid rgba(11, 124, 112, 0.2)"
            }}
          >
            <span style={{ fontSize: 14, fontWeight: 600, color: "#52605c", letterSpacing: 0.4 }}>
              OBSERVED SPARKLINE
            </span>
            {sparkPath ? (
              <svg width="300" height="84" viewBox="0 0 300 84" fill="none">
                <path d={sparkPath} stroke="#0b7c70" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            ) : (
              <span style={{ fontSize: 16, color: "#52605c", padding: "28px 0" }}>
                Waiting for genuine scans…
              </span>
            )}
            <span style={{ fontSize: 14, color: "#52605c" }}>
              {insight.isRealDrop && insight.percentBelowUsual != null
                ? `Real drop · ${insight.percentBelowUsual}% below usual price`
                : insight.isLowestIn90Days
                  ? "Lowest observed price in 90 days"
                  : `${insight.sampleCount} observations in 90 days`}
            </span>
          </div>
        </div>

        <div style={{ display: "flex", fontSize: 18, color: "#52605c" }}>
          Real drops measured only against genuine observed prices — never retailer MRP.
        </div>
      </div>
    ),
    { ...size }
  );
}
