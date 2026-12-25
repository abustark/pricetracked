"use client";

import { useState } from "react";
import { Icon } from "@/components/Icons";

export function SharePanel({
  productId,
  initialToken
}: {
  productId: string;
  initialToken?: string;
}) {
  const [token, setToken] = useState<string | undefined>(initialToken);
  const [url, setUrl] = useState<string | undefined>(
    initialToken ? `/share/${initialToken}` : undefined
  );
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const shareUrl =
    url && url.startsWith("/") && typeof window !== "undefined"
      ? `${window.location.origin}${url}`
      : url;

  async function createLink() {
    setBusy(true);
    setError(null);
    setStatus(null);
    try {
      const response = await fetch(`/api/products/${productId}/share`, { method: "POST" });
      const payload = (await response.json().catch(() => null)) as
        | { token?: string; url?: string; error?: string }
        | null;
      if (!response.ok || !payload?.token) {
        setError(payload?.error || "Could not create a share link. Please try again.");
        return;
      }
      setToken(payload.token);
      setUrl(payload.url || `/share/${payload.token}`);
      setStatus("Public read-only link created. Anyone with the link can view observed price history.");
    } catch {
      setError("Could not create a share link. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function revokeLink() {
    setBusy(true);
    setError(null);
    setStatus(null);
    try {
      const response = await fetch(`/api/products/${productId}/share`, { method: "DELETE" });
      if (!response.ok) {
        setError("Could not revoke the share link. Please try again.");
        return;
      }
      setToken(undefined);
      setUrl(undefined);
      setStatus("Share link revoked — the old link now returns 404.");
    } catch {
      setError("Could not revoke the share link. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function copyLink() {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setStatus("Share link copied.");
    } catch {
      setStatus("Copy failed — select the link above and copy it manually.");
    }
  }

  return (
    <section className="panel share-panel" aria-labelledby="share-heading">
      <div className="panel-heading-row">
        <div>
          <h2 id="share-heading">Share read-only page</h2>
          <p className="email-rule">
            Creates a public page with observed price history and a generated preview card. No
            account info, alerts, targets or edit access — revoke it any time.
          </p>
        </div>
      </div>

      {token && shareUrl ? (
        <div className="share-row">
          <label className="sr-only" htmlFor="share-url">Public share link</label>
          <input id="share-url" className="filter-input" readOnly value={shareUrl} />
          <button type="button" className="button secondary" onClick={copyLink} disabled={busy}>
            <Icon name="link" size={14} /> Copy
          </button>
          <a className="button secondary" href={`/share/${token}`} target="_blank" rel="noreferrer">
            <Icon name="external" size={14} /> Open
          </a>
          <button
            type="button"
            className="button secondary danger-outline"
            onClick={revokeLink}
            disabled={busy}
          >
            Revoke
          </button>
        </div>
      ) : (
        <button type="button" className="button secondary" onClick={createLink} disabled={busy}>
          <Icon name={busy ? "refresh" : "link"} size={14} /> {busy ? "Creating…" : "Create public share link"}
        </button>
      )}

      {status ? <p className="email-rule" role="status">{status}</p> : null}
      {error ? <p className="error" role="alert">{error}</p> : null}
    </section>
  );
}
