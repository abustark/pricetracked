"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { getStoreLabel } from "@/lib/store-shared";
import { formatMoney } from "@/lib/format";
import type { StoreKey } from "@/lib/types";
import { Icon } from "@/components/Icons";
import { ProductImage } from "@/components/ProductImage";
import { Sparkline } from "@/components/Sparkline";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { openQuickAdd } from "@/components/QuickAddSheet";
import { WatchlistSkeletonRows } from "@/components/Skeleton";
import { useToast } from "@/components/Toast";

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
  nextScanAt?: string | null;
  sparkline?: number[];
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
  stale: "Check delayed",
  error: "Needs attention",
  paused: "Paused"
};

const FILTER_CHIPS = [
  { id: "", label: "All" },
  { id: "reached", label: "On target" },
  { id: "drop", label: "Real drop" },
  { id: "attention", label: "Needs attention" },
  { id: "paused", label: "Paused" }
] as const;

function relativeTime(iso: string | null | undefined, now: number): string {
  if (!iso) return "waiting for first scan";
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "waiting for first scan";
  const seconds = Math.round((now - then) / 1000);
  if (seconds < 60) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric" }).format(new Date(then));
}

function nextCheckLabel(iso: string | null | undefined, active: boolean, now: number): string {
  if (!active) return "Tracking paused";
  if (!iso) return "Next check scheduled daily";
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "Next check scheduled daily";
  const diff = then - now;
  if (diff <= 0) return "Check due at next daily run";
  const hours = Math.round(diff / 3600000);
  if (hours < 1) return "Next check in under 1h";
  if (hours < 48) return `Next check in ~${hours}h`;
  const days = Math.round(hours / 24);
  return `Next check in ~${days}d`;
}

/**
 * Watchlist workspace list: URL-driven search/store/status filter chips, sort,
 * pagination, sparkline + next-check ETA per row, overflow menu actions,
 * optimistic row updates, confirm dialog + undo toast for removal.
 */
export function WatchlistTable({
  initialProducts,
  initialTotal,
  stores,
  signedIn,
  summary,
  initialNow
}: {
  initialProducts: WatchlistProduct[];
  initialTotal: number;
  stores: string[];
  signedIn: boolean;
  summary: { tracking: number; reached: number; attention: number; realDrops?: number };
  initialNow: number;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { announce } = useToast();

  const [now, setNow] = useState(initialNow);
  const [products, setProducts] = useState<WatchlistProduct[]>(initialProducts);
  const [total, setTotal] = useState(initialTotal);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [searchText, setSearchText] = useState(searchParams.get("q") ?? "");
  const [confirmProduct, setConfirmProduct] = useState<WatchlistProduct | null>(null);
  const [removing, setRemoving] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const firstRun = useRef(true);
  const searchRef = useRef<HTMLInputElement>(null);
  const listHeadingRef = useRef<HTMLSpanElement>(null);

  const q = searchParams.get("q") ?? "";
  const store = searchParams.get("store") ?? "";
  const status = searchParams.get("status") ?? "";
  const sort = searchParams.get("sort") ?? "latest";
  const page = Math.max(1, Number.parseInt(searchParams.get("page") ?? "1", 10) || 1);

  // Keep relative times fresh after hydration; the first render uses the
  // server timestamp so markup matches on both sides.
  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);

  // Details-based row menus close on outside click, Escape, or opening another.
  useEffect(() => {
    const closeAll = (except?: HTMLDetailsElement | null) => {
      document.querySelectorAll<HTMLDetailsElement>(".row-menu[open]").forEach((menu) => {
        if (menu !== except) menu.removeAttribute("open");
      });
    };
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Element | null;
      closeAll(target?.closest<HTMLDetailsElement>(".row-menu") ?? null);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      const open = document.querySelector<HTMLDetailsElement>(".row-menu[open]");
      if (!open) return;
      open.removeAttribute("open");
      open.querySelector<HTMLElement>("summary")?.focus();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  // Keep input in sync when navigation clears filters.
  useEffect(() => {
    setSearchText(q);
  }, [q]);

  const updateParams = useCallback(
    (next: Record<string, string | number | undefined>) => {
      const params = new URLSearchParams(searchParams.toString());
      for (const [key, value] of Object.entries(next)) {
        if (value === undefined || value === "") params.delete(key);
        else if (key === "page" && Number(value) <= 1) params.delete(key);
        else if (key === "sort" && value === "latest") params.delete(key);
        else params.set(key, String(value));
      }
      const query = params.toString();
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    },
    [pathname, router, searchParams]
  );

  // Debounced search input → URL param (single data path).
  useEffect(() => {
    if (searchText === q) return;
    const timer = setTimeout(() => {
      updateParams({ q: searchText.trim() || undefined, page: 1 });
    }, 250);
    return () => clearTimeout(timer);
  }, [searchText, q, updateParams]);

  const fetchList = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setLoadError(null);
    try {
      const params = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
      if (q) params.set("q", q);
      if (store) params.set("store", store);
      if (status) params.set("status", status);
      if (sort && sort !== "latest") params.set("sort", sort);
      const response = await fetch(`/api/products?${params.toString()}`, {
        credentials: "include",
        signal: controller.signal
      });
      if (!response.ok) {
        setLoadError("Could not load your watchlist. Please try again.");
        return;
      }
      const data = (await response.json()) as { products?: WatchlistProduct[]; total?: number };
      setProducts(data.products ?? []);
      setTotal(data.total ?? 0);
    } catch (error) {
      if ((error as { name?: string })?.name === "AbortError") return;
      setLoadError("Could not load your watchlist. Please try again.");
    } finally {
      if (abortRef.current === controller) setLoading(false);
    }
  }, [page, q, store, status, sort]);

  useEffect(() => {
    if (firstRun.current) {
      firstRun.current = false;
      return;
    }
    void fetchList();
  }, [fetchList]);

  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  async function rescan(product: WatchlistProduct) {
    setBusyId(product._id);
    try {
      const response = await fetch(`/api/products/${product._id}/scan`, {
        method: "POST",
        credentials: "include"
      });
      const payload = (await response.json().catch(() => null)) as { error?: string } | null;
      if (response.status === 429) {
        announce(
          payload?.error || "A scan was requested recently — it will run at the next scheduled slot.",
          { tone: "error" }
        );
      } else if (response.status === 409) {
        announce("A scan is already running for this product.", { tone: "error" });
      } else if (!response.ok) {
        announce(payload?.error || "The scan could not be started. Please try again.", { tone: "error" });
      } else {
        announce("Scan requested — it will run at the next scheduled slot.");
        router.refresh();
      }
    } catch {
      announce("The scan could not be started. Please try again.", { tone: "error" });
    } finally {
      setBusyId(null);
    }
  }

  async function togglePause(product: WatchlistProduct) {
    const nextActive = !product.active;
    setBusyId(product._id);
    const previous = products;
    setProducts((current) =>
      current.map((item) =>
        item._id === product._id
          ? { ...item, active: nextActive, status: nextActive ? (item.lastError ? "error" : "fresh") : "paused" }
          : item
      )
    );
    try {
      const response = await fetch(`/api/products/${product._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: nextActive }),
        credentials: "include"
      });
      if (!response.ok) {
        setProducts(previous);
        announce("Could not update the tracking state. Please try again.", { tone: "error" });
        return;
      }
      announce(nextActive ? "Tracking resumed." : "Tracking paused — the price history is kept.");
      router.refresh();
    } catch {
      setProducts(previous);
      announce("Could not update the tracking state. Please try again.", { tone: "error" });
    } finally {
      setBusyId(null);
    }
  }

  async function confirmRemove() {
    const product = confirmProduct;
    if (!product) return;
    setRemoving(true);
    setBusyId(product._id);
    try {
      const response = await fetch(`/api/products/${product._id}`, {
        method: "DELETE",
        credentials: "include"
      });
      if (!response.ok) {
        announce("Could not remove the product. Please try again.", { tone: "error" });
        return;
      }
      setProducts((current) => current.filter((item) => item._id !== product._id));
      setTotal((current) => Math.max(0, current - 1));
      setConfirmProduct(null);
      announce(`Removed “${product.title}” from your watchlist.`, {
        actionLabel: "Undo",
        onAction: async () => {
          try {
            const restore = await fetch("/api/products", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ url: product.url }),
              credentials: "include"
            });
            if (!restore.ok) {
              const payload = (await restore.json().catch(() => null)) as { error?: string } | null;
              announce(payload?.error || "Could not restore the product.", { tone: "error" });
              return;
            }
            announce("Product restored — a fresh observation will be saved.");
            await fetchList();
            router.refresh();
          } catch {
            announce("Could not restore the product.", { tone: "error" });
          }
        }
      });
      listHeadingRef.current?.focus();
      router.refresh();
    } catch {
      announce("Could not remove the product. Please try again.", { tone: "error" });
    } finally {
      setRemoving(false);
      setBusyId(null);
    }
  }

  const hasFilters = Boolean(q || store || status || sort !== "latest");
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  function clearFilters() {
    setSearchText("");
    updateParams({ q: undefined, store: undefined, status: undefined, sort: undefined, page: undefined });
  }

  if (summary.tracking === 0 && !hasFilters) {
    // The page shows the onboarding card (signed in) or guest empty state (guest).
    return null;
  }

  return (
    <div className="watchlist-panel">
      {!signedIn ? (
        <div className="guest-sync-banner" role="status">
          <Icon name="lock" size={15} />
          <span>
            This watchlist is stored in your current browser. Sign in with Google to sync it across
            your devices.
          </span>
        </div>
      ) : null}

      {summary.tracking > 0 ? (
        <div className="watchlist-toolbar">
          <div className="toolbar-row">
            <div className="search-field">
              <Icon name="search" size={16} />
              <label className="sr-only" htmlFor="wl-search">Search watchlist</label>
              <input
                id="wl-search"
                ref={searchRef}
                className="filter-input"
                type="search"
                placeholder="Search products…"
                value={searchText}
                onChange={(event) => setSearchText(event.target.value)}
              />
              {searchText ? (
                <button
                  type="button"
                  className="search-clear"
                  onClick={() => {
                    setSearchText("");
                    updateParams({ q: undefined, page: 1 });
                    searchRef.current?.focus();
                  }}
                  aria-label="Clear search"
                >
                  <Icon name="close" size={14} />
                </button>
              ) : null}
            </div>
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
          <div className="chip-row" role="group" aria-label="Filter by status">
            {FILTER_CHIPS.map((chip) => {
              const active = status === chip.id;
              return (
                <button
                  key={chip.id || "all"}
                  type="button"
                  className={`filter-chip${active ? " is-active" : ""}`}
                  aria-pressed={active}
                  onClick={() => updateParams({ status: chip.id || undefined, page: 1 })}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      <p className="watchlist-summary" role="status" aria-live="polite" aria-atomic="true">
        <span ref={listHeadingRef} tabIndex={-1}>
          {summary.tracking} tracked · {summary.reached} {summary.reached === 1 ? "target" : "targets"} reached ·{" "}
          {summary.attention} need{summary.attention === 1 ? "s" : ""} attention
        </span>
        {hasFilters ? ` · showing ${total} matching` : ""}
      </p>

      {loadError ? (
        <div className="service-notice" role="alert">
          <Icon name="info" size={15} />
          <span>{loadError}</span>
        </div>
      ) : null}

      {loading && products.length === 0 ? (
        <WatchlistSkeletonRows rows={4} />
      ) : products.length === 0 && !loading ? (
        <div className="empty-state">
          <div className="empty-icon"><Icon name="search" size={21} /></div>
          <strong>No matches.</strong>
          <p>No products match the current search or filters. Try clearing them.</p>
          <div className="empty-actions">
            <button type="button" className="button button-secondary" onClick={clearFilters}>
              Clear filters
            </button>
          </div>
        </div>
      ) : (
        <ul className={`product-list${loading ? " is-updating" : ""}`} aria-busy={loading}>
          {products.map((product) => {
            const storeLabel = getStoreLabel(product.store, product.normalizedUrl, product.storeLabel);
            const reached =
              product.targetPrice != null &&
              (product.targetPriceReached ||
                (product.lastPrice != null && product.lastPrice <= product.targetPrice));
            const isBusy = busyId === product._id;

            return (
              <li className="product-card watchlist-card" key={product._id}>
                <Link
                  className="watchlist-thumb"
                  href={`/products/${product._id}`}
                  aria-label={`Open ${product.title}`}
                  tabIndex={-1}
                >
                  <ProductImage src={product.imageUrl} alt="" />
                </Link>
                <div className="product-card-main">
                  <Link className="product-title" href={`/products/${product._id}`}>
                    {product.title}
                  </Link>
                  <div className="product-meta">
                    <span className="store-chip">
                      <span className={`store-dot ${product.store}`} aria-hidden="true" />
                      {storeLabel}
                    </span>
                    <span className="scan-status">
                      <span
                        className={
                          product.status === "error"
                            ? "status-dot error-dot"
                            : product.status === "paused"
                            ? "status-dot paused-dot"
                            : product.status === "stale"
                            ? "status-dot stale-dot"
                            : "status-dot"
                        }
                        aria-hidden="true"
                      />
                      <span>
                        {STATUS_LABELS[product.status]} · {relativeTime(product.lastScannedAt, now)}
                      </span>
                    </span>
                    {product.insight?.isRealDrop && product.insight.percentBelowUsual != null ? (
                      <span
                        className="deal-pill real-deal"
                        title="Measured against our own observed usual price (P75), not retailer MRP"
                      >
                        <Icon name="trend" size={12} /> {product.insight.percentBelowUsual}% below usual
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
                            ? "Retailer-listed MRP is far above the observed price — shown for context, not counted as a drop"
                            : "Retailer-listed MRP shown for context; real drops use observed prices"
                        }
                      >
                        MRP {formatMoney(product.mrp, product.currency)}
                        {product.mrpSuspicious ? " · above observed range" : ""}
                      </span>
                    ) : null}
                  </div>
                </div>
                <div className="product-card-price">
                  <span>Current price</span>
                  <strong>{formatMoney(product.lastPrice, product.currency)}</strong>
                  {product.targetPrice ? (
                    <span className={`target-card-badge ${reached ? "reached" : "pending"}`}>
                      {reached ? "Target reached" : `Target ${formatMoney(product.targetPrice, product.currency)}`}
                    </span>
                  ) : null}
                  <Sparkline values={product.sparkline} />
                  <span className="next-check">
                    {nextCheckLabel(product.nextScanAt, product.active, now)}
                  </span>
                </div>
                <div className="watchlist-actions">
                  <div className="desktop-only-actions">
                    <button
                      type="button"
                      className="wl-action icon-only"
                      onClick={() => rescan(product)}
                      disabled={isBusy}
                      title="Request a scan now"
                      aria-label={`Rescan ${product.title}`}
                    >
                      {isBusy ? <span className="spinner" aria-hidden="true" /> : <Icon name="refresh" size={14} />}
                    </button>
                    <button
                      type="button"
                      className="wl-action icon-only"
                      onClick={() => togglePause(product)}
                      disabled={isBusy}
                      title={product.active ? "Pause tracking" : "Resume tracking"}
                      aria-label={product.active ? `Pause tracking ${product.title}` : `Resume tracking ${product.title}`}
                    >
                      <Icon name={product.active ? "pause" : "play"} size={14} />
                    </button>
                  </div>
                  <details className="row-menu">
                    <summary aria-label={`More actions for ${product.title}`} aria-haspopup="menu">
                      <Icon name="more" size={16} />
                    </summary>
                    <div className="row-menu-popover" role="menu">
                      <button
                        type="button"
                        className="row-menu-item"
                        role="menuitem"
                        disabled={isBusy}
                        onClick={(event) => {
                          event.currentTarget.closest("details")?.removeAttribute("open");
                          void rescan(product);
                        }}
                      >
                        <Icon name="refresh" size={14} /> Rescan now
                      </button>
                      <button
                        type="button"
                        className="row-menu-item"
                        role="menuitem"
                        disabled={isBusy}
                        onClick={(event) => {
                          event.currentTarget.closest("details")?.removeAttribute("open");
                          void togglePause(product);
                        }}
                      >
                        <Icon name={product.active ? "pause" : "play"} size={14} />
                        {product.active ? "Pause tracking" : "Resume tracking"}
                      </button>
                      <Link
                        className="row-menu-item"
                        role="menuitem"
                        href={`/products/${product._id}#share`}
                        onClick={(event) => event.currentTarget.closest("details")?.removeAttribute("open")}
                      >
                        <Icon name="share" size={14} /> Share read-only page
                      </Link>
                      <button
                        type="button"
                        className="row-menu-item danger"
                        role="menuitem"
                        disabled={isBusy}
                        onClick={(event) => {
                          event.currentTarget.closest("details")?.removeAttribute("open");
                          setConfirmProduct(product);
                        }}
                      >
                        <Icon name="trash" size={14} /> Remove
                      </button>
                    </div>
                  </details>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {total > PAGE_SIZE ? (
        <div className="watchlist-pagination">
          <span className="list-count">
            Page {page} of {totalPages} · {total} {total === 1 ? "product" : "products"}
          </span>
          <div className="watchlist-actions">
            <button
              type="button"
              className="button button-secondary"
              onClick={() => updateParams({ page: page - 1 })}
              disabled={page <= 1 || loading}
            >
              Previous
            </button>
            <button
              type="button"
              className="button button-secondary"
              onClick={() => updateParams({ page: page + 1 })}
              disabled={page >= totalPages || loading}
            >
              Next
            </button>
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={Boolean(confirmProduct)}
        title="Remove from watchlist?"
        confirmLabel="Remove product"
        busyLabel="Removing…"
        busy={removing}
        danger
        onConfirm={confirmRemove}
        onClose={() => {
          if (!removing) setConfirmProduct(null);
        }}
      >
        <p>
          Stop tracking <strong>{confirmProduct?.title}</strong>? Its saved price history and alert
          events for this product are removed too. You can undo right after removing.
        </p>
      </ConfirmDialog>
    </div>
  );
}
