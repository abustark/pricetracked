"use client";

import { useEffect, useId, useRef, useState, useTransition, type CSSProperties, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/Icons";
import { formatMoney } from "@/lib/format";

type AutoLowInfo = {
  dropPercent: number;
  baseline?: number;
  lowThreshold?: number;
  source: "p75" | "max" | "none";
  sampleCount: number;
  spanDays: number;
  isLow: boolean;
  actualDropPercent?: number;
};

type Props = {
  productId: string;
  currentPrice?: number;
  currency: string;
  initialTargetPrice?: number;
  initialTargetAlertEnabled?: boolean;
  lowestPrice?: number;
  mrp?: number;
  autoLow?: AutoLowInfo;
  emailAlertsEnabled?: boolean;
  emailAddress?: string;
  emailDeliveryConfigured?: boolean;
};

export function TargetPriceAlert({
  productId,
  currentPrice,
  currency,
  initialTargetPrice,
  initialTargetAlertEnabled = true,
  lowestPrice,
  autoLow,
  emailAlertsEnabled = true,
  emailAddress,
  emailDeliveryConfigured = true
}: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [saving, setSaving] = useState(false);
  const [targetPrice, setTargetPrice] = useState<number | null>(initialTargetPrice ?? null);
  const [alertsEnabled, setAlertsEnabled] = useState<boolean>(initialTargetAlertEnabled);
  const [inputVal, setInputVal] = useState<string>(initialTargetPrice ? String(initialTargetPrice) : "");
  const [isEditing, setIsEditing] = useState(false);
  const [status, setStatus] = useState<{ tone: "ok" | "error"; message: string } | null>(null);
  const summaryRef = useRef<HTMLDivElement>(null);
  const inputId = useId();
  const statusId = useId();
  const headingId = useId();

  const busy = saving || isPending;
  const money = (value: number) => formatMoney(value, currency);
  const currencySymbol = currency === "INR" ? "₹" : currency;
  const errorStatus = status?.tone === "error";

  useEffect(() => {
    if (!errorStatus) return;
    // Keep validation hints visible; focus stays with the field the user can fix.
  }, [errorStatus]);

  async function handleSave(priceToSave: number | null) {
    setStatus(null);
    setSaving(true);
    try {
      const res = await fetch(`/api/products/${productId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetPrice: priceToSave,
          targetAlertEnabled: priceToSave ? true : false
        })
      });
      const payload = (await res.json().catch(() => null)) as
        | { product?: { targetPriceReached?: boolean } | null; error?: string }
        | null;
      if (!res.ok) {
        throw new Error(payload?.error || "Failed to update target price");
      }
      const alreadyBelow = payload?.product?.targetPriceReached === true;
      setTargetPrice(priceToSave);
      setAlertsEnabled(priceToSave ? true : alertsEnabled);
      setInputVal(priceToSave ? String(priceToSave) : "");
      setIsEditing(false);
      setStatus({
        tone: "ok",
        message: priceToSave
          ? alreadyBelow
            ? "Target saved — the current price is already at or below it, so it shows as reached."
            : "Target price saved. We'll alert you when a scan crosses it."
          : "Target alert cleared."
      });
      startTransition(() => router.refresh());
      requestAnimationFrame(() => summaryRef.current?.focus());
    } catch (error) {
      setStatus({
        tone: "error",
        message: error instanceof Error && error.message ? error.message : "Error updating target. Please try again."
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleEnabled() {
    const nextEnabled = !alertsEnabled;
    setStatus(null);
    setSaving(true);
    try {
      const res = await fetch(`/api/products/${productId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetAlertEnabled: nextEnabled })
      });
      const payload = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        throw new Error(payload?.error || "Failed to update alert state");
      }
      setAlertsEnabled(nextEnabled);
      setStatus({
        tone: "ok",
        message: nextEnabled
          ? "Alert resumed — you'll be alerted at your target."
          : "Alert paused — the target is kept and price tracking continues."
      });
      startTransition(() => router.refresh());
    } catch (error) {
      setStatus({
        tone: "error",
        message: error instanceof Error && error.message ? error.message : "Error updating alert. Please try again."
      });
    } finally {
      setSaving(false);
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const num = Number.parseFloat(inputVal.trim());
    if (Number.isNaN(num) || num <= 0) {
      setStatus({ tone: "error", message: "Enter a target price greater than zero." });
      return;
    }
    void handleSave(Math.round(num));
  }

  const presetCandidates = currentPrice
    ? [
        { label: "-5%", price: Math.round(currentPrice * 0.95) },
        { label: "-10%", price: Math.round(currentPrice * 0.9) },
        { label: "-15%", price: Math.round(currentPrice * 0.85) },
        ...(lowestPrice && lowestPrice < currentPrice
          ? [{ label: `Lowest (${money(lowestPrice)})`, price: lowestPrice }]
          : [])
      ]
    : [];
  const seenPresetPrices = new Set<number>();
  const presets = presetCandidates.filter((preset) => {
    if (preset.price <= 0 || preset.price >= currentPrice!) return false;
    if (seenPresetPrices.has(preset.price)) return false;
    seenPresetPrices.add(preset.price);
    return true;
  });

  const isTargetReached = currentPrice != null && targetPrice != null && currentPrice <= targetPrice;
  const difference =
    currentPrice != null && targetPrice != null && currentPrice > targetPrice ? currentPrice - targetPrice : 0;
  const diffPercent = currentPrice && difference > 0 ? Math.round((difference / currentPrice) * 100) : 0;
  const progress = Math.max(0, Math.min(100, 100 - diffPercent));
  const showForm = !targetPrice || isEditing;
  const statusNode = status ? (
    <p
      id={statusId}
      className={`target-status-banner${status.tone === "error" ? " error" : ""}`}
      role={status.tone === "error" ? "alert" : "status"}
    >
      {status.message}
    </p>
  ) : null;

  return (
    <section className="target-alert-card" aria-labelledby={headingId}>
      <div className="target-alert-header">
        <div className="target-alert-title">
          <span className="target-icon-wrap"><Icon name="bell" size={16} /></span>
          <div>
            <h2 id={headingId}>Price alert</h2>
            <p>Set a target price, or let automatic low-price alerts watch the usual tracked price.</p>
          </div>
        </div>

        {targetPrice ? (
          <div className="target-alert-actions">
            <span className={`target-alert-state ${alertsEnabled ? "on" : "off"}`}>
              <span className="dot" aria-hidden="true" />
              {alertsEnabled ? "Alert on" : "Paused"}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={alertsEnabled}
              aria-label="Target price alert"
              className="switch"
              onClick={() => void handleToggleEnabled()}
              disabled={busy}
            >
              <span className="switch-knob" aria-hidden="true" />
            </button>
            {!isEditing ? (
              <button
                type="button"
                className="target-edit-btn"
                onClick={() => {
                  setIsEditing(true);
                  setStatus(null);
                  requestAnimationFrame(() => document.getElementById(inputId)?.focus());
                }}
              >
                Edit
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      {statusNode}

      {targetPrice && !alertsEnabled ? (
        <p className="target-paused-banner" role="status">
          <Icon name="bell" size={14} />
          <span>
            Alert paused. Your target of <strong>{money(targetPrice)}</strong> is kept and price
            tracking continues — no alert will be created until you resume.
          </span>
        </p>
      ) : null}

      {autoLow ? (
        <p className="target-auto-note">
          <Icon name="bell" size={14} />
          <span>
            <strong>Automatic low-price alerts:</strong>{" "}
            {emailAlertsEnabled
              ? emailDeliveryConfigured
                ? `email is on${emailAddress ? ` — goes to ${emailAddress}` : ""}.`
                : "email is on in Settings, but delivery isn't available right now — alerts stay in-app."
              : "email is off in Settings — alerts stay in-app."}{" "}
            {targetPrice
              ? alertsEnabled
                ? "Your target price is set, so the target rule governs alerts; clear the target to use automatic low-price alerts."
                : "Your target alert is paused, so no target or automatic alerts fire until you resume or clear the target."
              : autoLow.lowThreshold != null && autoLow.baseline != null
                ? `Fires when a genuine scan is ${autoLow.dropPercent}% below the usual tracked price of ${money(autoLow.baseline)} — at or below ${money(autoLow.lowThreshold)}${autoLow.isLow ? " (current price is in the low zone)" : ""}. Baseline: ${
                    autoLow.source === "p75"
                      ? `75th percentile of ${autoLow.sampleCount} observations over ${autoLow.spanDays} days`
                      : `highest observed price so far (${autoLow.sampleCount} observation${autoLow.sampleCount === 1 ? "" : "s"})`
                  }. One alert per low-price episode.`
                : "Waiting for genuine observations before the usual price and low threshold are set."}{" "}
            <Link href="/settings#notifications">Notification settings</Link> ·{" "}
            <Link href="/how-it-works#alerts">How alerts work</Link>
          </span>
        </p>
      ) : null}

      {targetPrice ? (
        <div className="target-summary" ref={summaryRef} tabIndex={-1}>
          {isTargetReached ? (
            <div className="target-reached-box">
              <div className="target-reached-pill">
                <Icon name="target" size={15} /> Target reached
              </div>
              <p>
                Current price <strong>{money(currentPrice!)}</strong> is at or below your target of{" "}
                <strong>{money(targetPrice)}</strong>.
              </p>
              <p className="target-reached-note">
                A scan that crossed your target saved an alert to <Link href="/alerts">your alerts</Link>.
                Email is sent when email alerts are on in <Link href="/settings#notifications">Settings</Link>
                {emailDeliveryConfigured ? "." : " and delivery is available."}
              </p>
            </div>
          ) : (
            <div className="target-progress-box">
              <div className="target-progress-info">
                <span>Target: <strong>{money(targetPrice)}</strong></span>
                <span className="target-diff">
                  {money(difference)} away ({diffPercent}% drop needed)
                </span>
              </div>
              <div
                className="target-bar"
                role="progressbar"
                aria-label="Progress toward target price"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={progress}
                aria-valuetext={`${progress}% of the way from the current price to your target; ${money(difference)} to go`}
              >
                <div className="target-bar-fill" style={{ "--target-progress": progress / 100 } as CSSProperties} />
              </div>
            </div>
          )}
          {!isEditing ? (
            <p className="support-line">
              Alert {alertsEnabled ? "on" : "paused"} · target {money(targetPrice)}.
            </p>
          ) : null}
        </div>
      ) : null}

      {showForm ? (
        <form onSubmit={handleSubmit} className="target-form">
          <div className="target-input-row">
            <div className="target-field">
              <label htmlFor={inputId}>Target price ({currencySymbol})</label>
              <div className="target-input-wrap">
                <span className="target-currency-prefix" aria-hidden="true">{currencySymbol}</span>
                <input
                  id={inputId}
                  type="number"
                  name="targetPrice"
                  inputMode="numeric"
                  autoComplete="off"
                  min="1"
                  step="1"
                  placeholder={currentPrice ? `e.g. ${Math.round(currentPrice * 0.9)}` : "Target amount"}
                  value={inputVal}
                  onChange={(event) => setInputVal(event.target.value)}
                  className="target-input"
                  aria-invalid={errorStatus ? true : undefined}
                  aria-describedby={status ? statusId : undefined}
                  required
                />
              </div>
            </div>
            <button type="submit" disabled={busy} className="button button-primary target-save-btn">
              {busy ? "Saving…" : targetPrice ? "Save target" : "Set alert"}
            </button>
            {targetPrice ? (
              <button
                type="button"
                className="button button-ghost"
                onClick={() => void handleSave(null)}
                disabled={busy}
              >
                Clear
              </button>
            ) : null}
            {isEditing ? (
              <button
                type="button"
                className="button button-ghost"
                onClick={() => {
                  setIsEditing(false);
                  setStatus(null);
                  setInputVal(targetPrice ? String(targetPrice) : "");
                }}
              >
                Cancel
              </button>
            ) : null}
          </div>

          {presets.length > 0 ? (
            <div className="target-presets">
              <span className="target-preset-label">Quick set:</span>
              <div className="target-preset-chips">
                {presets.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    className="target-chip"
                    onClick={() => {
                      setInputVal(String(preset.price));
                      void handleSave(preset.price);
                    }}
                    disabled={busy}
                  >
                    {preset.label} ({money(preset.price)})
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </form>
      ) : null}
    </section>
  );
}
