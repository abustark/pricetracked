"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Icon } from "@/components/Icons";
import { useToast } from "@/components/Toast";
import { formatMoney } from "@/lib/format";
import type { CompareLinkView } from "@/lib/types";

type Props = {
  productId: string;
  currency: string;
  mainTitle: string;
  mainPrice?: number;
  mainStoreLabel: string;
  mainUrl: string;
  mainStore?: string;
  initialLinks: CompareLinkView[];
  initialNow: number;
};

function formatRelative(iso: string, now: number): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "recently";
  const minutes = Math.round((now - then) / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

export function CompareLinks({
  productId,
  currency,
  mainTitle,
  mainPrice,
  mainStoreLabel,
  mainUrl,
  mainStore = "other",
  initialLinks,
  initialNow
}: Props) {
  const { announce } = useToast();
  const [now, setNow] = useState(initialNow);
  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);
  const [links, setLinks] = useState<CompareLinkView[]>(initialLinks);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState<"add" | "refresh" | string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const errorId = "compare-url-error";

  function deltaLabel(price: number | undefined, linkCurrency?: string, against = mainPrice, againstCurrency = currency) {
    if (price == null || against == null || price <= 0 || against <= 0) return null;
    const diff = Math.abs(against - price);
    if (diff < 1) return { text: "Same as this product", cheaper: false };
    if (price < against) {
      return { text: `${formatMoney(diff, againstCurrency || linkCurrency)} cheaper than this product`, cheaper: true };
    }
    return { text: `${formatMoney(diff, linkCurrency)} more than this product`, cheaper: false };
  }

  async function addLink(event: FormEvent) {
    event.preventDefault();
    const trimmed = url.trim();
    if (!trimmed) {
      setFieldError("Paste a product link from another store.");
      inputRef.current?.focus();
      return;
    }
    setBusy("add");
    setNotice(null);
    setError(null);
    setFieldError(null);
    try {
      const response = await fetch(`/api/products/${productId}/compare`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: trimmed })
      });
      const payload = (await response.json().catch(() => null)) as
        | { links?: CompareLinkView[]; link?: CompareLinkView; error?: string }
        | null;
      if (!response.ok) {
        const message = payload?.error || "Could not add this compare link. Please try again.";
        setFieldError(message);
        setError(message);
        inputRef.current?.focus();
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
      setNotice("Compare prices refreshed from genuine scans.");
    } catch {
      setError("Could not refresh compare prices. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  async function removeLink(link: CompareLinkView) {
    setBusy(link.id);
    setNotice(null);
    setError(null);
    try {
      const response = await fetch(`/api/products/${productId}/compare/${link.id}`, {
        method: "DELETE"
      });
      if (!response.ok && response.status !== 404) {
        setError("Could not remove this compare link. Please try again.");
        return;
      }
      setLinks((current) => current.filter((item) => item.id !== link.id));
      announce(`Compare link from ${link.storeLabel} removed.`, {
        actionLabel: "Undo",
        onAction: async () => {
          try {
            const restore = await fetch(`/api/products/${productId}/compare`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ url: link.url })
            });
            const payload = (await restore.json().catch(() => null)) as
              | { links?: CompareLinkView[]; error?: string }
              | null;
            if (!restore.ok) {
              setError(payload?.error || "Could not restore the compare link.");
              return;
            }
            if (payload?.links) setLinks(payload.links);
          } catch {
            setError("Could not restore the compare link.");
          }
        },
        durationMs: 7000
      });
    } catch {
      setError("Could not remove this compare link. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  const linkPrices = links
    .map((link) => link.price)
    .filter((value): value is number => typeof value === "number" && value > 0);
  const lowestLinkPrice = linkPrices.length > 0 ? Math.min(...linkPrices) : undefined;
  const mainIsLowest =
    mainPrice != null &&
    mainPrice > 0 &&
    (lowestLinkPrice == null || mainPrice <= lowestLinkPrice);
  const cheapestLink =
    lowestLinkPrice != null && mainPrice != null && lowestLinkPrice < mainPrice
      ? links.find((link) => link.price === lowestLinkPrice)
      : undefined;

  return (
    <section className="compare-panel" aria-labelledby="compare-heading">
      <div className="panel-heading-row">
        <div>
          <h2 id="compare-heading">Compare stores</h2>
          <p className="email-rule">
            Paste the same product&apos;s link from another store. Each link is scanned with the same
            scanner and checked on the same schedule.
          </p>
        </div>
        {links.length > 0 ? (
          <button
            type="button"
            className="button button-secondary"
            onClick={refreshLinks}
            disabled={busy !== null}
          >
            {busy === "refresh" ? <span className="spinner" aria-hidden="true" /> : <Icon name="refresh" size={14} />}
            {busy === "refresh" ? "Refreshing…" : "Refresh prices"}
          </button>
        ) : null}
      </div>

      <div className="compare-grid">
        <article className={`compare-card${mainIsLowest ? " lowest" : ""}`}>
          <div className="compare-head">
            <span className="store-chip">
              <span className={`store-dot ${mainStore}`} aria-hidden="true" />
              {mainStoreLabel}
            </span>
            <span className="compare-tag">This product</span>
          </div>
          <h3 className="compare-title">{mainTitle}</h3>
          <div className="compare-price">{mainPrice != null ? formatMoney(mainPrice, currency) : "Not scanned yet"}</div>
          {cheapestLink && mainPrice != null && lowestLinkPrice != null ? (
            <span className="compare-delta">
              {formatMoney(mainPrice - lowestLinkPrice, currency)} more than {cheapestLink.storeLabel}
            </span>
          ) : (
            <div className="compare-meta">
              {mainIsLowest && mainPrice != null ? "Lowest current price" : "Tracked product"}
            </div>
          )}
          <a className="text-link" href={mainUrl} target="_blank" rel="noreferrer">
            Open store page <span className="sr-only">(opens in new tab)</span> <Icon name="external" size={12} />
          </a>
        </article>

        {links.map((link) => {
          const delta = deltaLabel(link.price, link.currency);
          const isLowest = link.price != null && lowestLinkPrice != null && link.price === lowestLinkPrice;
          return (
            <article
              key={link.id}
              className={`compare-card${isLowest ? " lowest" : ""}`}
              aria-busy={busy === link.id}
            >
              <div className="compare-head">
                <span className="store-chip">
                  <span className={`store-dot ${link.store}`} aria-hidden="true" />
                  {link.storeLabel}
                </span>
                <button
                  type="button"
                  className="icon-button danger"
                  onClick={() => removeLink(link)}
                  disabled={busy !== null}
                  aria-busy={busy === link.id}
                  aria-label={`Remove compare link from ${link.storeLabel}`}
                  title="Remove compare link"
                >
                  {busy === link.id ? <span className="spinner" aria-hidden="true" /> : <Icon name="trash" size={14} />}
                </button>
              </div>
              <h3 className="compare-title">{link.title || "Manual compare link"}</h3>
              <div className="compare-price">
                {link.price != null ? formatMoney(link.price, link.currency || currency) : "Not scanned yet"}
              </div>
              {delta ? (
                <span className={`compare-delta${delta.cheaper ? " cheaper" : ""}`}>{delta.text}</span>
              ) : null}
              <div className="compare-meta">
                {link.lastError
                  ? `Last scan failed: ${link.lastError}`
                  : link.lastCheckedAt
                    ? `Checked ${formatRelative(link.lastCheckedAt, now)}`
                    : "Not scanned yet"}
                {isLowest ? " · Lowest current price" : ""}
              </div>
              {link.mrp && link.price && link.mrp > link.price ? (
                <div className="compare-meta">MRP {formatMoney(link.mrp, link.currency)}</div>
              ) : null}
              <a className="text-link" href={link.url} target="_blank" rel="noreferrer">
                Open store page <span className="sr-only">(opens in new tab)</span> <Icon name="external" size={12} />
              </a>
            </article>
          );
        })}

        {links.length === 0 ? (
          <div className="compare-card compare-empty">
            <Icon name="link" size={18} />
            <strong>No other store links yet</strong>
            <span className="compare-meta">Paste the same product&apos;s link from another store below.</span>
          </div>
        ) : null}
      </div>

      <form className="compare-form" onSubmit={addLink} noValidate>
        <label className="sr-only" htmlFor="compare-url">Other store product link</label>
        <input
          id="compare-url"
          ref={inputRef}
          className="filter-input"
          type="url"
          placeholder="Paste the same product's link from another store…"
          value={url}
          onChange={(event) => {
            setUrl(event.target.value);
            if (fieldError) setFieldError(null);
          }}
          disabled={busy !== null}
          aria-invalid={fieldError ? true : undefined}
          aria-describedby={fieldError ? errorId : undefined}
          required
        />
        <button type="submit" className="button button-secondary" disabled={busy !== null || !url.trim()}>
          {busy === "add" ? <span className="spinner" aria-hidden="true" /> : <Icon name="link" size={14} />}
          {busy === "add" ? "Scanning…" : "Add compare link"}
        </button>
      </form>

      {fieldError ? <p id={errorId} className="error" role="alert">{fieldError}</p> : null}
      {notice ? <p className="support-line" role="status">{notice}</p> : null}
      {error && !fieldError ? <p className="error" role="alert">{error}</p> : null}
    </section>
  );
}
