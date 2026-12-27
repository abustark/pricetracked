"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/Icons";
import { ConfirmDialog } from "@/components/ConfirmDialog";

export function ResetHistoryButton({
  productId,
  observationCount
}: {
  productId: string;
  observationCount?: number;
}) {
  const router = useRouter();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const countLabel =
    observationCount != null
      ? `${observationCount} ${observationCount === 1 ? "observation" : "observations"}`
      : "all saved observations";

  async function resetHistory() {
    setLoading(true);
    setError("");
    setStatus("");
    try {
      const deleteResponse = await fetch(`/api/products/${productId}/samples`, { method: "DELETE" });
      if (!deleteResponse.ok) {
        const payload = (await deleteResponse.json().catch(() => null)) as { error?: string } | null;
        setError(payload?.error || "Could not reset history. Please try again.");
        setConfirmOpen(false);
        return;
      }

      const scanResponse = await fetch(`/api/products/${productId}/scan`, { method: "POST" });
      if (!scanResponse.ok) {
        const payload = (await scanResponse.json().catch(() => null)) as { error?: string } | null;
        setError(payload?.error || "History was cleared, but the rescan failed.");
        setConfirmOpen(false);
        router.refresh();
        return;
      }

      setConfirmOpen(false);
      setStatus("History reset. A fresh observation is being saved.");
      router.refresh();
    } catch {
      setError("Could not reset history. Check your connection and try again.");
      setConfirmOpen(false);
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <button
        type="button"
        className="button button-danger danger-outline"
        onClick={() => setConfirmOpen(true)}
        disabled={loading}
      >
        {loading ? <span className="spinner" aria-hidden="true" /> : <Icon name="trash" size={15} />}
        <span>{loading ? "Resetting…" : "Reset price history"}</span>
      </button>
      {error ? <p className="error" role="alert">{error}</p> : null}
      {status ? <p className="support-line" role="status">{status}</p> : null}
      <ConfirmDialog
        open={confirmOpen}
        title="Reset price history?"
        confirmLabel="Reset history"
        busyLabel="Resetting…"
        busy={loading}
        danger
        onConfirm={resetHistory}
        onClose={() => {
          if (!loading) setConfirmOpen(false);
        }}
      >
        <p>
          This deletes <strong>{countLabel}</strong>, resets confidence to Building, and triggers a
          fresh scan. This cannot be undone.
        </p>
      </ConfirmDialog>
    </>
  );
}
