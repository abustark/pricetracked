"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/Icons";

export function RescanButton({ productId }: { productId: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");

  async function rescan() {
    setLoading(true);
    setError("");
    setStatus("");
    try {
      const response = await fetch(`/api/products/${productId}/scan`, { method: "POST" });
      const payload = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) {
        setError(payload?.error || "Scan failed. Please try again.");
        return;
      }
      setStatus("Scan requested — the latest observation will appear here shortly.");
      router.refresh();
    } catch {
      setError("Scan failed. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="rescan-wrap">
      <button className="button button-secondary" disabled={loading} onClick={rescan} type="button">
        {loading ? <span className="spinner" aria-hidden="true" /> : <Icon name="refresh" size={15} />}
        <span>{loading ? "Scanning…" : "Scan now"}</span>
      </button>
      {error ? <p className="error" role="alert">{error}</p> : null}
      {status ? <p className="support-line" role="status">{status}</p> : null}
    </div>
  );
}
