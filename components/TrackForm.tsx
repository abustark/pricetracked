"use client";

import { useRouter } from "next/navigation";
import { ClipboardEvent, FormEvent, useEffect, useId, useMemo, useState } from "react";
import { Icon } from "@/components/Icons";
import { sanitizeErrorMessage } from "@/lib/errors";
import { detectStore, extractProductUrl, getStoreLabel } from "@/lib/store-shared";

const STEPS = ["Reading page", "Finding price", "Saving first observation", "Opening history"];

export function TrackForm({
  signedIn = false,
  initialUrl = "",
  onSubmitted
}: {
  signedIn?: boolean;
  initialUrl?: string;
  onSubmitted?: () => void;
}) {
  const router = useRouter();
  const inputId = useId();
  const statusId = useId();
  const [url, setUrl] = useState(initialUrl);
  const [status, setStatus] = useState<"idle" | "loading" | "navigating" | "error">("idle");
  const [message, setMessage] = useState("");
  const [pasteLoading, setPasteLoading] = useState(false);
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (initialUrl) {
      setUrl(initialUrl);
      setStatus("idle");
      setMessage("");
    }
  }, [initialUrl]);

  const busy = status === "loading" || status === "navigating";

  useEffect(() => {
    if (!busy) {
      setStep(0);
      return;
    }
    setStep(0);
    const timer = setInterval(() => {
      setStep((current) => Math.min(current + 1, 2));
    }, 900);
    return () => clearInterval(timer);
  }, [busy]);

  const detectedStore = useMemo(() => {
    const extracted = extractProductUrl(url);
    if (!extracted) return null;
    const store = detectStore(extracted);
    return store ? getStoreLabel(store, extracted) : null;
  }, [url]);

  async function trackUrl(targetUrl: string) {
    const trimmed = extractProductUrl(targetUrl) ?? "";
    if (!trimmed) {
      setStatus("error");
      setMessage("Paste a product link from any ecommerce store (starting with http:// or https://).");
      return;
    }

    setStatus("loading");
    setMessage("Reading the product page and saving your first observation.");

    try {
      const response = await fetch("/api/products", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: trimmed })
      });
      const payload = (await response.json().catch(() => null)) as
        | { product?: { _id?: string }; error?: string }
        | null;

      if (!response.ok || !payload?.product?._id) {
        setStatus("error");
        setMessage(sanitizeErrorMessage(payload?.error, "Could not scan this product. Please try again."));
        return;
      }

      const productPath = `/products/${payload.product._id}`;
      setStatus("navigating");
      setStep(3);
      setMessage("First snapshot saved. Opening price history.");
      setUrl("");
      onSubmitted?.();
      router.prefetch(productPath);
      router.push(productPath);
    } catch {
      setStatus("error");
      setMessage("Connection failed. Check your connection and try again.");
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await trackUrl(url);
  }

  function handlePaste(event: ClipboardEvent<HTMLInputElement>) {
    const pasted = event.clipboardData.getData("text");
    const extracted = extractProductUrl(pasted);
    if (extracted && extracted !== pasted.trim()) {
      event.preventDefault();
      setUrl(extracted);
      setMessage("");
      setStatus("idle");
    }
  }

  async function pasteFromClipboard() {
    if (!navigator.clipboard) {
      setMessage("Paste the product URL into the field above.");
      setStatus("error");
      return;
    }

    setPasteLoading(true);
    try {
      const clipboardText = await navigator.clipboard.readText();
      setUrl(extractProductUrl(clipboardText) ?? clipboardText.trim());
      setMessage("");
      setStatus("idle");
    } catch {
      setMessage("Clipboard access was blocked. Paste the link into the field above.");
      setStatus("error");
    } finally {
      setPasteLoading(false);
    }
  }

  return (
    <div className="track-panel">
      <form className="search-form" onSubmit={handleSubmit}>
        <div className="input-wrap">
          <Icon name="link" size={18} />
          <label className="sr-only" htmlFor={inputId}>Product URL</label>
          <input
            id={inputId}
            className="search-input"
            name="url"
            value={url}
            onChange={(event) => {
              setUrl(event.target.value);
              if (status === "error") {
                setStatus("idle");
                setMessage("");
              }
            }}
            onPaste={handlePaste}
            placeholder="Paste a product link…"
            type="text"
            inputMode="url"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            autoComplete="url"
            aria-label="Product URL"
            aria-invalid={status === "error" ? true : undefined}
            aria-describedby={message ? statusId : undefined}
            disabled={busy}
            required
          />
          {detectedStore ? <span className="store-detect-chip">{detectedStore}</span> : null}
          <button
            className="paste-button"
            type="button"
            onClick={pasteFromClipboard}
            disabled={busy || pasteLoading}
            aria-label="Paste URL from clipboard"
          >
            {pasteLoading ? "…" : "Paste"}
          </button>
        </div>
        <button className="button button-primary search-button" disabled={busy} type="submit">
          {busy ? <span className="spinner" aria-hidden="true" /> : <Icon name="arrow" size={17} />}
          <span>{status === "navigating" ? "Opening…" : status === "loading" ? "Scanning…" : "Track price"}</span>
        </button>
      </form>

      {busy ? (
        <ol className="track-steps" aria-label="Progress">
          {STEPS.map((label, index) => (
            <li
              key={label}
              className={index < step ? "is-done" : index === step ? "is-active" : "is-pending"}
            >
              <span className="track-step-dot" aria-hidden="true" />
              {label}
            </li>
          ))}
        </ol>
      ) : null}

      <p className="form-expectation">First snapshot in seconds · rechecked daily (once a day)</p>

      <details className="sample-preview">
        <summary>See how a sample history looks</summary>
        <div className="sample-preview-body">
          <svg className="sample-preview-chart" viewBox="0 0 260 64" role="img" aria-label="Illustration of a sample observed price history">
            <path
              d="M4 22 C 40 18, 56 34, 92 30 C 128 26, 142 46, 178 40 C 210 35, 226 20, 256 14"
              fill="none"
              stroke="var(--accent)"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
          </svg>
          <ul className="sample-preview-list">
            <li><span>Day 1</span><strong>Fictional sample</strong></li>
            <li><span>Day 30</span><strong>Fictional sample</strong></li>
            <li><span>Today</span><strong>Fictional sample</strong></li>
          </ul>
          <p className="muted">Sample illustration only — not a real product or tracked price.</p>
        </div>
      </details>

      <div className="form-note">
        <Icon name={signedIn ? "lock" : "globe"} size={14} />{" "}
        {signedIn
          ? "Saved to your account watchlist · rechecked daily"
          : "Saved to this browser · sign in anytime to sync across devices"}
      </div>
      <div className={`status-slot ${message ? "has-message" : ""}`}>
        {message ? (
          <div
            id={statusId}
            className={`status-banner ${status}`}
            role={status === "error" ? "alert" : "status"}
            aria-live={status === "error" ? "assertive" : "polite"}
            aria-atomic="true"
          >
            {busy ? <span className="pulse-dot" aria-hidden="true" /> : null}
            <span>{message}</span>
          </div>
        ) : null}
      </div>
    </div>
  );
}
