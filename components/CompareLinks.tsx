"use client";

import { useMemo, useState } from "react";
import { Icon } from "@/components/Icons";
import type { CompareLinkView } from "@/lib/types";

type Props = {
  productId: string;
  currency: string;
  mainTitle: string;
  mainPrice?: number;
  mainStoreLabel: string;
  mainUrl: string;
  initialLinks: CompareLinkView[];
};

export function CompareLinks({
  productId,
  currency,
  mainTitle,
  mainPrice,
  mainStoreLabel,
  mainUrl,
  initialLinks
}: Props) {
  const [links, setLinks] = useState<CompareLinkView[]>(initialLinks);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState<"add" | "refresh" | string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const lowestPrice = useMemo(() => {
    const candidates = [
      mainPrice,
      ...links.map((link) => link.price)
    ].filter((value): value is number => typeof value === "number" && value > 0);
    return candidates.length > 0 ? Math.min(...candidates) : undefined;
  }, [links, mainPrice]);

  async function addLink(event: React.FormEvent) {
    event.preventDefault();
    if (!url.trim()) return;
    setBusy("add");
    setNotice(null);
    setError(null);
    try {
      const response = await fetch(`/api/products/${productId}/compare`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url })
      });
      const payload = (await response.json().catch(() => null)) as
        | { links?: CompareLinkView[]; link?: CompareLinkView; error?: string }
        | null;
      if (!response.ok) {
        setError(payload?.error || "Could not add this compare link. Please try again.");
        return;
      }
      if (payload?.links) setLinks(payload.links);
      setUrl("");
      setNotice(
        payload?.link?.lastError
          ? "Link saved, but the first scan couldn't read a price yet — use Refresh prices to try again."
          : "Compare link added and scanned."
      );
    } catch {
      setError("Could not add this compare link. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  async function refreshLinks() {
    setBusy("refresh");
    setNotice(null);
    setError(null);
    try {
      const response = await fetch(`/api/products/${productId}/compare`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh: true })
      });
      const payload = (await response.json().catch(() => null)) as
        | { links?: CompareLinkView[]; error?: string }
        | null;
      if (!response.ok) {
        setError(payload?.error || "Could not refresh compare prices. Please try again.");
        return;
      }
      if (payload?.links) setLinks(payload.links);
      setNotice("Compare prices refreshed from live scans.");
    } catch {
      setError("Could not refresh compare prices. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  async function removeLink(compareId: string) {
    setBusy(compareId);
    setNotice(null);
    setError(null);
    try {
      const response = await fetch(`/api/products/${productId}/compare/${compareId}`, {
        method: "DELETE"
      });
      if (!response.ok && response.status !== 404) {
        setError("Could not remove this compare link. Please try again.");
        return;
      }
      setLinks((current) => current.filter((link) => link.id !== compareId));
      setNotice("Compare link removed.");
    } catch {
      setError("Could not remove this compare link. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  const formatMoney = (value: number | undefined, linkCurrency?: string) => {
    if (value == null) return "Not scanned yet";
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: linkCurrency || currency || "INR",
      maximumFractionDigits: 0
    }).format(value);
  };

  return (
    <section className="panel compare-panel" aria-labelledby="compare-heading">
      <div className="panel-heading-row">
        <div>
          <h2 id="compare-heading">Compare stores</h2>
          <p className="email-rule">
            Add the same product&apos;s link from another store manually. Each link is scanned with
            the same genuine scanner — no automatic matching, no MRP discount claims.
          </p>
        </div>
        {links.length > 0 ? (
          <button
            type="button"
            className="button secondary"
            onClick={refreshLinks}
            disabled={busy !== null}
          >
            {busy === "refresh" ? <span className="spinner" aria-hidden="true" /> : <Icon name="refresh" size={14} />}
            {busy === "refresh" ? "Refreshing…" : "Refresh prices"}
          </button>
        ) : null}
      </div>

      <div className="compare-grid">
        <article className={`compare-card${lowestPrice != null && mainPrice != null && mainPrice <= lowestPrice ? " lowest" : ""}`}>
          <div className="compare-head">
            <span className="store-chip">
              <span className="store-dot" aria-hidden="true" />
              {mainStoreLabel}
            </span>
            <span className="compare-tag">This product</span>
          </div>
          <strong className="compare-title">{mainTitle}</strong>
          <div className="compare-price">{formatMoney(mainPrice, currency)}</div>
          <div className="compare-meta">
            {lowestPrice != null && mainPrice != null && mainPrice <= lowestPrice ? "Lowest current price" : "Tracked product"}
          </div>
          <a className="text-link" href={mainUrl} target="_blank" rel="noreferrer">
            Open store page <Icon name="external" size={12} />
          </a>
        </article>

        {links.map((link) => (
          <article
            key={link.id}
            className={`compare-card${lowestPrice != null && link.price != null && link.price <= lowestPrice ? " lowest" : ""}`}
          >
            <div className="compare-head">
              <span className="store-chip">
                <span className={`store-dot ${link.store}`} aria-hidden="true" />
                {link.storeLabel}
              </span>
              <button
                type="button"
                className="icon-button"
                onClick={() => removeLink(link.id)}
                disabled={busy !== null}
                aria-label={`Remove compare link from ${link.storeLabel}`}
                title="Remove compare link"
              >
                <Icon name="trash" size={14} />
              </button>
            </div>
            <strong className="compare-title">{link.title || "Manual compare link"}</strong>
            <div className="compare-price">{formatMoney(link.price, link.currency)}</div>
            <div className="compare-meta">
              {link.lastError
                ? `Last scan failed: ${link.lastError}`
                : link.lastCheckedAt
                ? `Checked ${formatRelative(link.lastCheckedAt)}`
                : "Not scanned yet"}
              {lowestPrice != null && link.price != null && link.price <= lowestPrice ? " · Lowest current price" : ""}
            </div>
            {link.mrp && link.price && link.mrp > link.price ? (
              <div className="compare-meta">Retailer MRP {formatMoney(link.mrp, link.currency)} (reference)</div>
            ) : null}
            <a className="text-link" href={link.url} target="_blank" rel="noreferrer">
              Open store page <Icon name="external" size={12} />
            </a>
          </article>
        ))}

        {links.length === 0 ? (
          <div className="compare-card compare-empty">
            <Icon name="link" size={18} />
            <strong>No other store links yet</strong>
            <span className="compare-meta">Paste the same product&apos;s link from another store below.</span>
          </div>
        ) : null}
      </div>

      <form className="compare-form" onSubmit={addLink}>
        <label className="sr-only" htmlFor="compare-url">Other store product link</label>
        <input
          id="compare-url"
          className="filter-input"
          type="url"
          placeholder="Paste the same product's link from another store…"
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          disabled={busy !== null}
        />
        <button type="submit" className="button secondary" disabled={busy !== null || !url.trim()}>
          {busy === "add" ? <span className="spinner" aria-hidden="true" /> : <Icon name="link" size={14} />}
          {busy === "add" ? "Scanning…" : "Add compare link"}
        </button>
      </form>

      {notice ? <p className="email-rule" role="status">{notice}</p> : null}
      {error ? <p className="error" role="alert">{error}</p> : null}
    </section>
  );
}

function formatRelative(iso: string): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "recently";
  const minutes = Math.round((Date.now() - then) / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}
