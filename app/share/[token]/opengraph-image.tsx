import { ImageResponse } from "next/og";
import { loadSharedProduct } from "@/lib/share";
import { getStoreLabel } from "@/lib/stores";

export const alt = "PriceTracked shared price history";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ token: string }>;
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

/**
 * Generated Open Graph deal card for a public share link. Uses only the
 * shared product's public fields — never owner/account information.
 */
export default async function SharedProductOgImage({ params }: Props) {
  const { token } = await params;
  const product = await loadSharedProduct(token).catch(() => null);

  if (!product) {
    return new ImageResponse(
      (
        <div
          style={{
            width: "100%",
            height: "100%",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "#effcf8",
            background: "linear-gradient(135deg, #0a1917 0%, #123b37 100%)",
            fontSize: 46,
            fontWeight: 700,
            fontFamily: "sans-serif"
          }}
        >
          PriceTracked — shared price history unavailable
        </div>
      ),
      { ...size }
    );
  }

  const currency = product.currency || "INR";
  const price = product.lastPrice != null ? formatMoney(product.lastPrice, currency) : "Price not observed yet";
  const store = getStoreLabel(product.store, product.normalizedUrl, product.storeLabel);
  const title = truncate(product.title || "Tracked product", 72);
  const mrp =
    product.mrp && product.lastPrice && product.mrp > product.lastPrice
      ? `Retailer-stated MRP ${formatMoney(product.mrp, currency)} (reference${product.mrpSuspicious ? ", flagged" : ""})`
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
          padding: 64,
          color: "#effcf8",
          background:
            "radial-gradient(circle at 88% 12%, rgba(25, 182, 154, 0.24), transparent 420px), linear-gradient(135deg, #0a1917 0%, #123b37 100%)",
          fontFamily: "sans-serif"
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <span style={{ fontSize: 30, fontWeight: 700, letterSpacing: -0.5 }}>PriceTracked</span>
          <span
            style={{
              display: "flex",
              padding: "8px 16px",
              border: "1px solid rgba(117, 226, 210, 0.35)",
              borderRadius: 999,
              background: "rgba(117, 226, 210, 0.12)",
              color: "#a9e8dd",
              fontSize: 18,
              fontWeight: 600
            }}
          >
            Observed price history
          </span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <span style={{ fontSize: 22, color: "#a9d8ce" }}>{store}</span>
          <span style={{ fontSize: 54, fontWeight: 700, letterSpacing: -1.5, lineHeight: 1.08 }}>{title}</span>
          <span style={{ fontSize: 64, fontWeight: 800, letterSpacing: -2, color: "#7ce3d3" }}>{price}</span>
          {mrp ? <span style={{ fontSize: 20, color: "#a9d8ce" }}>{mrp}</span> : null}
        </div>

        <div style={{ display: "flex", fontSize: 20, color: "#a9d8ce" }}>
          Real drops measured only against genuine observed prices — never retailer MRP.
        </div>
      </div>
    ),
    { ...size }
  );
}
