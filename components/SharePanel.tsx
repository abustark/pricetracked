"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/Icons";
import { ConfirmDialog } from "@/components/ConfirmDialog";

export function SharePanel({
  productId,
  initialToken
}: {
  productId: string;
  initialToken?: string;
}) {
  const [token, setToken] = useState<string | undefined>(initialToken);
  const [origin, setOrigin] = useState("");
  const [busy, setBusy] = useState<"create" | "rotate" | "revoke" | null>(null);
  const [canWebShare, setCanWebShare] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmRevoke, setConfirmRevoke] = useState(false);
  const urlInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setOrigin(window.location.origin);
    setCanWebShare(typeof navigator !== "undefined" && typeof navigator.share === "function");
  }, []);

  const shareUrl = token ? `${origin || ""}${origin ? "" : ""}/share/${token}` : undefined;

  function focusUrl() {
    requestAnimationFrame(() => {
      urlInputRef.current?.focus();
      urlInputRef.current?.select();
    });
  }

  async function createLink(rotate = false) {
    setBusy(rotate ? "rotate" : "create");
    setError(null);
    setStatus(null);
    try {
      const response = await fetch(`/api/products/${productId}/share`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(rotate ? { rotate: true } : {})
      });
      const payload = (await response.json().catch(() => null)) as
        | { token?: string; url?: string; error?: string }
        | null;
      if (!response.ok || !payload?.token) {
        setError(payload?.error || "Could not create a share link. Please try again.");
        return;
      }
      setToken(payload.token);
      setStatus(
        rotate
          ? "New link created — the previous link no longer works."
          : "Public read-only link created. Anyone with the link can view observed price history."
      );
      focusUrl();
    } catch {
      setError("Could not create a share link. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  async function revokeLink() {
    setBusy("revoke");
    setError(null);
    setStatus(null);
    try {
      const response = await fetch(`/api/products/${productId}/share`, { method: "DELETE" });
      if (!response.ok) {
        setError("Could not revoke the share link. Please try again.");
        return;
      }
      setToken(undefined);
      setConfirmRevoke(false);
      setStatus("Share link revoked — the old link now returns 404.");
    } catch {
      setError("Could not revoke the share link. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  async function copyLink() {
    if (!token) return;
    const absolute = `${window.location.origin}/share/${token}`;
    try {
      await navigator.clipboard.writeText(absolute);
      setStatus("Share link copied to clipboard.");
    } catch {
      setStatus("Copy failed — select the link above and copy it manually.");
      focusUrl();
    }
  }

  async function nativeShare() {
    if (!token || typeof navigator.share !== "function") return;
    const absolute = `${window.location.origin}/share/${token}`;
    try {
      await navigator.share({
        title: "Observed price history",
        text: "Read-only observed price history on PriceTracked",
        url: absolute
      });
      setStatus("Shared.");
    } catch {
      // User dismissed the native share sheet; no error needed.
    }
  }

  return (
    <section className="share-panel" aria-labelledby="share-heading">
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
        <>
          <div className="share-row">
            <label className="sr-only" htmlFor="share-url">Public share link</label>
            <input
              id="share-url"
              ref={urlInputRef}
              className="filter-input"
              readOnly
              value={shareUrl}
              onFocus={(event) => event.currentTarget.select()}
            />
            <button type="button" className="button button-secondary" onClick={() => void copyLink()} disabled={busy !== null}>
              <Icon name="link" size={14} /> Copy
            </button>
            {canWebShare ? (
              <button type="button" className="button button-secondary" onClick={() => void nativeShare()} disabled={busy !== null}>
                <Icon name="share" size={14} /> Share
              </button>
            ) : null}
            <a className="button button-secondary" href={`/share/${token}`} target="_blank" rel="noreferrer">
              <Icon name="external" size={14} /> Open <span className="sr-only">(opens in new tab)</span>
            </a>
          </div>
          <div className="action-row">
            <button
              type="button"
              className="button button-secondary"
              onClick={() => void createLink(true)}
              disabled={busy !== null}
            >
              {busy === "rotate" ? <span className="spinner" aria-hidden="true" /> : <Icon name="refresh" size={14} />}
              {busy === "rotate" ? "Rotating…" : "Rotate link"}
            </button>
            <button
              type="button"
              className="button button-secondary danger-outline"
              onClick={() => setConfirmRevoke(true)}
              disabled={busy !== null}
            >
              {busy === "revoke" ? <span className="spinner" aria-hidden="true" /> : <Icon name="trash" size={14} />}
              {busy === "revoke" ? "Revoking…" : "Revoke link"}
            </button>
          </div>
          <p className="support-line">
            Preview hint: the link opens a read-only page with the price chart, observed stats, and a
            generated preview card showing the observed range — never retailer MRP as a discount.
          </p>
        </>
      ) : (
        <div>
          <button
            type="button"
            className="button button-secondary"
            onClick={() => void createLink(false)}
            disabled={busy !== null}
          >
            {busy === "create" ? <span className="spinner" aria-hidden="true" /> : <Icon name="link" size={14} />}
            {busy === "create" ? "Creating…" : "Create public share link"}
          </button>
        </div>
      )}

      {status ? <p className="support-line" role="status">{status}</p> : null}
      {error ? <p className="error" role="alert">{error}</p> : null}

      <ConfirmDialog
        open={confirmRevoke}
        title="Revoke share link?"
        confirmLabel="Revoke link"
        busyLabel="Revoking…"
        busy={busy === "revoke"}
        danger
        onConfirm={() => void revokeLink()}
        onClose={() => {
          if (busy !== "revoke") setConfirmRevoke(false);
        }}
      >
        <p>Anyone with the current link will see a 404. You can create a new link later.</p>
      </ConfirmDialog>
    </section>
  );
}
