"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { getStoreLabel } from "@/lib/stores";
import type { StoreKey } from "@/lib/types";
import { Icon } from "@/components/Icons";
import { ProductImage } from "@/components/ProductImage";

export type WatchlistProduct = {
  _id: string;
  title: string;
  url: string;
  normalizedUrl?: string;
  store: StoreKey;
  storeLabel?: string;
  imageUrl?: string;
  currency: string;
  active: boolean;
  lastPrice?: number;
  mrp?: number;
  mrpSuspicious?: boolean;
  targetPrice?: number;
  targetPriceReached?: boolean;
  targetAlertEnabled?: boolean;
  lastScannedAt?: string | null;
  lastError?: string;
  status: "fresh" | "stale" | "error" | "paused";
  insight?: {
    usualPrice?: number;
    percentBelowUsual?: number;
    isLowestIn90Days: boolean;
    isRealDrop: boolean;
    confidence: "none" | "building" | "emerging" | "established";
    sampleCount: number;
    spanDays: number;
  };
};

const PAGE_SIZE = 20;

const STATUS_LABELS: Record<WatchlistProduct["status"], string> = {
  fresh: "Fresh",
  stale: "Stale",
  error: "Needs attention",
  paused: "Paused"
};

function relativeTime(iso: string | null | undefined): string {
  if (!iso) return "waiting";
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "waiting";
  const seconds = Math.round((Date.now() - then) / 1000);
  if (seconds < 60) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric" }).format(new Date(then));
}

function formatMoney(value: number | undefined, currency: string): string {
  if (value === undefined) return "—";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: currency || "INR",
    maximumFractionDigits: 0
  }).format(value);
}

/**
 * Watchlist list in the classic card layout with the management features
 * added in 2.2.0: URL-driven search / store / status filters, sorting,
 * pagination and row actions (rescan, pause/resume, remove).
 */
export function WatchlistTable({
  initialProducts,
  initialTotal,
  stores,
  signedIn,
  summary
}: {
  initialProducts: WatchlistProduct[];
  initialTotal: number;
  stores: string[];
  signedIn: boolean;
  summary: { tracking: number; reached: number; attention: number };
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [products, setProducts] = useState<WatchlistProduct[]>(initialProducts);
  const [total, setTotal] = useState(initialTotal);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [rowBusy, setRowBusy] = useState<string | null>(null);
  const [rowNotice, setRowNotice] = useState<string | null>(null);

  const q = searchParams.get("q") ?? "";
  const store = searchParams.get("store") ?? "";
  const status = searchParams.get("status") ?? "";
  const sort = searchParams.get("sort") ?? "latest";
  const page = Math.max(1, Number.parseInt(searchParams.get("page") ?? "1", 10) || 1);

  const updateParams = useCallback(
    (next: Record<string, string | number | undefined>) => {
      const params = new URLSearchParams(searchParams.toString());
      for (const [key, value] of Object.entries(next)) {
        if (value === undefined || value === "") {
          params.delete(key);
        } else if (key === "page" && Number(value) <= 1) {
          params.delete(key);
        } else if (key === "sort" && value === "latest") {
          params.delete(key);
        } else {
          params.set(key, String(value));
        }
      }
      const query = params.toString();
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    },
    [pathname, router, searchParams]
  );

  const fetchList = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const params = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
      if (q) params.set("q", q);
      if (store) params.set("store", store);
      if (status) params.set("status", status);
      if (sort && sort !== "latest") params.set("sort", sort);
      const response = await fetch(`/api/products?${params.toString()}`, { credentials: "include" });
      if (!response.ok) {
        setLoadError("Could not load your watchlist. Please try again.");
        return;
      }
      const data = (await response.json()) as { products: WatchlistProduct[]; total: number };
      setProducts(data.products ?? []);
      setTotal(data.total ?? 0);
    } catch {
      setLoadError("Could not load your watchlist. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [page, q, store, status, sort]);

  // Refetch when URL-driven filter state changes; skip the first render since
  // the server already rendered the matching page.
  const firstRun = useRef(true);
  useEffect(() => {
    if (firstRun.current) {
      firstRun.current = false;
      return;
    }
    void fetchList();
  }, [fetchList]);

  async function rescan(product: WatchlistProduct) {
    setRowBusy(product._id);
    setRowNotice(null);
    try {
      const response = await fetch(`/api/products/${product._id}/scan`, {
        method: "POST",
        credentials: "include"
      });
      if (response.status === 429) {
        setRowNotice("A scan was already requested recently — it will run at the next scheduled slot.");
      } else if (response.status === 409) {
        setRowNotice("A scan is already running for this product.");
      } else if (!response.ok) {
        setRowNotice("The scan could not be started. Please try again.");
      } else {
        setRowNotice("Scan requested — it will refresh at the next slot.");
      }
      await fetchList();
      router.refresh();
    } catch {
      setRowNotice("The scan could not be started. Please try again.");
    } finally {
      setRowBusy(null);
    }
  }

  async function togglePause(product: WatchlistProduct) {
    setRowBusy(product._id);
    setRowNotice(null);
    try {
      const response = await fetch(`/api/products/${product._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: !product.active }),
        credentials: "include"
      });
      if (!response.ok) {
        setRowNotice("Could not update the tracking state. Please try again.");
      }
      await fetchList();
      router.refresh();
    } catch {
      setRowNotice("Could not update the tracking state. Please try again.");
    } finally {
      setRowBusy(null);
    }
  }

  async function remove(product: WatchlistProduct) {
    if (!window.confirm(`Stop tracking "${product.title}"? Its saved history is removed too.`)) {
      return;
    }
    setRowBusy(product._id);
    setRowNotice(null);
    try {
      const response = await fetch(`/api/products/${product._id}`, {
        method: "DELETE",
        credentials: "include"
      });
      if (!response.ok) {
        setRowNotice("Could not remove the product. Please try again.");
      }
      await fetchList();
      router.refresh();
    } catch {
      setRowNotice("Could not remove the product. Please try again.");
    } finally {
      setRowBusy(null);
    }
  }

  const hasFilters = Boolean(q || store || status);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  if (summary.tracking === 0 && !hasFilters) {
    return (
      <div className="empty-state">
        <div className="empty-icon"><Icon name="spark" size={21} /></div>
        <strong>Start your watchlist.</strong>
        <p>Paste a product link above or try an example to start tracking prices over time.</p>
        <a className="text-link" href="#main-content">Add a product ↑</a>
      </div>
    );
  }

  return (
    <div>
      {!signedIn ? (
        <div className="guest-sync-banner" role="status">
          <Icon name="lock" size={15} />
          <span>This watchlist is stored in your current browser. Sign in with Google to sync across your devices.</span>
        </div>
      ) : null}

      <p className="watchlist-summary">
        {summary.tracking} tracked · {summary.reached} {summary.reached === 1 ? "target" : "targets"} reached ·{" "}
        {summary.attention} need{summary.attention === 1 ? "s" : ""} attention
      </p>

      {summary.tracking > 0 ? (
        <div className="watchlist-filters">
          <label className="sr-only" htmlFor="wl-search">Search watchlist</label>
          <input
            id="wl-search"
            className="filter-input"
            type="search"
            placeholder="Search products…"
            value={q}
            onChange={(event) => updateParams({ q: event.target.value, page: 1 })}
          />
          <label className="sr-only" htmlFor="wl-store">Filter by store</label>
          <select
            id="wl-store"
            className="filter-select"
            value={store}
            onChange={(event) => updateParams({ store: event.target.value, page: 1 })}
          >
            <option value="">All stores</option>
            {stores.map((storeKey) => (
              <option key={storeKey} value={storeKey}>
                {getStoreLabel(storeKey as StoreKey, undefined, undefined)}
              </option>
            ))}
          </select>
          <label className="sr-only" htmlFor="wl-status">Filter by status</label>
          <select
            id="wl-status"
            className="filter-select"
            value={status}
            onChange={(event) => updateParams({ status: event.target.value, page: 1 })}
          >
            <option value="">All statuses</option>
            <option value="fresh">Fresh</option>
            <option value="stale">Stale</option>
            <option value="error">Needs attention</option>
            <option value="paused">Paused</option>
          </select>
          <label className="sr-only" htmlFor="wl-sort">Sort products</label>
          <select
            id="wl-sort"
            className="filter-select"
            value={sort}
            onChange={(event) => updateParams({ sort: event.target.value, page: 1 })}
          >
            <option value="latest">Latest observation</option>
            <option value="title">Product name</option>
            <option value="target">Target proximity</option>
            <option value="drop">Biggest drop vs usual</option>
            <option value="lowest">Lowest in 90 days</option>
          </select>
        </div>
      ) : null}

      {rowNotice ? (
        <div className="guest-sync-banner" role="status">{rowNotice}</div>
      ) : null}

      {loadError ? (
        <div className="service-notice" role="alert">{loadError}</div>
      ) : null}

      {loading ? (
        <div className="guest-sync-banner" role="status"><span className="spinner" aria-hidden="true" /> Updating…</div>
      ) : null}

      {products.length === 0 && !loading ? (
        <div className="empty-state">
          <div className="empty-icon"><Icon name="search" size={21} /></div>
          <strong>No matches.</strong>
          <p>No products match the current search or filters. Try clearing them.</p>
        </div>
      ) : (
        <div className="product-list">
          {products.map((product) => {
            const storeLabel = getStoreLabel(product.store, product.normalizedUrl, product.storeLabel);
            const reached =
              product.targetPrice != null &&
              (product.targetPriceReached ||
                (product.lastPrice != null && product.lastPrice <= product.targetPrice));

            return (
              <article className="product-card watchlist-card" key={product._id}>
                <Link className="watchlist-thumb" href={`/products/${product._id}`} aria-label={`Open ${product.title}`}>
                  <ProductImage src={product.imageUrl} alt={product.title} />
                </Link>
                <div className="product-card-main">
                  <Link className="product-title" href={`/products/${product._id}`}>{product.title}</Link>
                  <div className="product-meta">
                    <span className="store-chip">
                      <span className={`store-dot ${product.store}`} aria-hidden="true" />
                      {storeLabel}
                    </span>
                    <span className="scan-status">
                      <span className={product.status === "error" ? "status-dot error-dot" : "status-dot"} aria-hidden="true" />
                      {STATUS_LABELS[product.status]} · {relativeTime(product.lastScannedAt)}
                    </span>
                    {product.insight?.isRealDrop && product.insight.percentBelowUsual != null ? (
                      <span className="deal-pill real-deal" title="Measured against our own observed usual price (P75), not retailer MRP">
                        ▼ {product.insight.percentBelowUsual}% below usual
                      </span>
                    ) : product.insight?.isLowestIn90Days ? (
                      <span className="deal-pill real-deal" title="Lowest genuine observation in the last 90 days">
                        Lowest in 90 days
                      </span>
                    ) : null}
                    {product.mrp && product.lastPrice && product.mrp > product.lastPrice ? (
                      <span
                        className={`deal-pill neutral${product.mrpSuspicious ? " flagged" : ""}`}
                        title={
                          product.mrpSuspicious
                            ? "Retailer-stated MRP looks inflated against our observed prices — reference only, not a real drop"
                            : "Retailer-stated MRP — reference only, not a real-drop claim"
                        }
                      >
                        Retailer MRP {formatMoney(product.mrp, product.currency)}
                        {product.mrpSuspicious ? " · flagged" : ""}
                      </span>
                    ) : null}
                  </div>
                </div>
                <div className="product-card-price">
                  <span>Current price</span>
                  <strong>{formatMoney(product.lastPrice, product.currency)}</strong>
                  {product.targetPrice ? (
                    <span className={`target-card-badge ${reached ? "reached" : "pending"}`}>
                      {reached ? "🎯 Target reached" : `🎯 ${formatMoney(product.targetPrice, product.currency)}`}
                    </span>
                  ) : null}
                </div>
                <div className="watchlist-actions">
                  <button
                    type="button"
                    className="wl-action"
                    onClick={() => rescan(product)}
                    disabled={rowBusy === product._id}
                    title="Request a scan now"
                  >
                    {rowBusy === product._id ? <span className="spinner" aria-hidden="true" /> : <Icon name="refresh" size={13} />}
                    Rescan
                  </button>
                  <button
                    type="button"
                    className="wl-action"
                    onClick={() => togglePause(product)}
                    disabled={rowBusy === product._id}
                    title={product.active ? "Pause tracking" : "Resume tracking"}
                  >
                    {product.active ? "Pause" : "Resume"}
                  </button>
                  <button
                    type="button"
                    className="wl-action danger"
                    onClick={() => remove(product)}
                    disabled={rowBusy === product._id}
                    title="Stop tracking this product"
                    aria-label={`Remove ${product.title}`}
                  >
                    <Icon name="trash" size={14} />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {total > PAGE_SIZE ? (
        <div className="watchlist-pagination">
          <span className="list-count">
            Page {page} of {totalPages} · {total} {total === 1 ? "product" : "products"}
          </span>
          <div className="top-actions">
            <button
              type="button"
              className="button secondary"
              onClick={() => updateParams({ page: page - 1 })}
              disabled={page <= 1 || loading}
            >
              Previous
            </button>
            <button
              type="button"
              className="button secondary"
              onClick={() => updateParams({ page: page + 1 })}
              disabled={page >= totalPages || loading}
            >
              Next
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
