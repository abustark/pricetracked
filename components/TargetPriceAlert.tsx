"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/Icons";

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
  mrp,
  autoLow,
  emailAlertsEnabled = true,
  emailAddress,
  emailDeliveryConfigured = true
}: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [targetPrice, setTargetPrice] = useState<number | null>(initialTargetPrice ?? null);
  const [alertsEnabled, setAlertsEnabled] = useState<boolean>(initialTargetAlertEnabled);
  const [inputVal, setInputVal] = useState<string>(
    initialTargetPrice ? String(initialTargetPrice) : ""
  );
  const [isEditing, setIsEditing] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: currency || "INR",
      maximumFractionDigits: 0
    }).format(val);
  };

  const handleSave = async (priceToSave: number | null) => {
    setStatusMsg(null);
    try {
      const res = await fetch(`/api/products/${productId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetPrice: priceToSave,
          targetAlertEnabled: priceToSave ? true : false
        })
      });

      if (!res.ok) {
        throw new Error("Failed to update target price");
      }

      const payload = (await res.json().catch(() => null)) as
        | { product?: { targetPriceReached?: boolean } | null }
        | null;
      const alreadyBelow = payload?.product?.targetPriceReached === true;

      setTargetPrice(priceToSave);
      setAlertsEnabled(priceToSave ? true : alertsEnabled);
      setInputVal(priceToSave ? String(priceToSave) : "");
      setIsEditing(false);
      setStatusMsg(
        priceToSave
          ? alreadyBelow
            ? "Target saved — the current price is already at or below it, so it shows as reached."
            : "Target price saved!"
          : "Target alert cleared."
      );
      setTimeout(() => setStatusMsg(null), 3500);

      startTransition(() => {
        router.refresh();
      });
    } catch {
      setStatusMsg("Error updating target. Please try again.");
    }
  };

  const handleToggleEnabled = async () => {
    const nextEnabled = !alertsEnabled;
    setStatusMsg(null);
    try {
      const res = await fetch(`/api/products/${productId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetAlertEnabled: nextEnabled })
      });
      if (!res.ok) {
        throw new Error("Failed to update alert state");
      }
      setAlertsEnabled(nextEnabled);
      setStatusMsg(nextEnabled ? "Alert resumed — you'll be alerted at your target." : "Alert paused — the target is kept and price tracking continues.");
      setTimeout(() => setStatusMsg(null), 3500);
      startTransition(() => {
        router.refresh();
      });
    } catch {
      setStatusMsg("Error updating alert. Please try again.");
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(inputVal.trim());
    if (isNaN(num) || num <= 0) {
      handleSave(null);
    } else {
      handleSave(Math.round(num));
    }
  };

  const presets = currentPrice
    ? [
        { label: "-5%", price: Math.round(currentPrice * 0.95) },
        { label: "-10%", price: Math.round(currentPrice * 0.9) },
        { label: "-15%", price: Math.round(currentPrice * 0.85) },
        ...(lowestPrice && lowestPrice < currentPrice
          ? [{ label: `Lowest (${formatCurrency(lowestPrice)})`, price: lowestPrice }]
          : [])
      ]
    : [];

  const isTargetReached =
    currentPrice != null && targetPrice != null && currentPrice <= targetPrice;
  const difference =
    currentPrice != null && targetPrice != null && currentPrice > targetPrice
      ? currentPrice - targetPrice
      : 0;
  const diffPercent =
    currentPrice && difference > 0 ? Math.round((difference / currentPrice) * 100) : 0;

  return (
    <div className="target-alert-card" role="region" aria-label="Price drop target alert">
      <div className="target-alert-header">
        <div className="target-alert-title">
          <span className="target-icon-wrap">
            <Icon name="bell" size={16} />
          </span>
          <div>
            <strong>Price Drop Alert</strong>
            <p>Set a target, or let automatic low-price emails watch the normal price</p>
          </div>
        </div>
        {targetPrice && !isEditing ? (
          <div className="target-alert-actions">
            <span
              className={`target-alert-state ${alertsEnabled ? "on" : "off"}`}
              aria-label={alertsEnabled ? "Alert is on" : "Alert is paused"}
            >
              <span className="dot" aria-hidden="true" />
              {alertsEnabled ? "Alert on" : "Paused"}
            </span>
            <button
              type="button"
              className="target-edit-btn"
              onClick={handleToggleEnabled}
              disabled={isPending}
              aria-label={alertsEnabled ? "Pause target alert" : "Resume target alert"}
            >
              {alertsEnabled ? "Pause" : "Resume"}
            </button>
            <button
              type="button"
              className="target-edit-btn"
              onClick={() => setIsEditing(true)}
              aria-label="Edit target price"
            >
              Edit
            </button>
          </div>
        ) : null}
      </div>

      {statusMsg ? <div id="target-alert-status" className="target-status-banner" role="status" aria-live="polite">{statusMsg}</div> : null}

      {targetPrice && !alertsEnabled && !isEditing ? (
        <div className="target-paused-banner" role="status">
          <Icon name="bell" size={14} />
          <span>
            Alert paused. Your target of <strong>{formatCurrency(targetPrice)}</strong> is kept and
            price tracking continues — no alert (in-app or email) will be created until you resume.
          </span>
        </div>
      ) : null}

      {autoLow ? (
        <div className="target-auto-note" role="note">
          <Icon name="bell" size={14} />
          <span>
            <strong>Automatic low-price email:</strong>{" "}
            {emailAlertsEnabled
              ? emailDeliveryConfigured
                ? `on${emailAddress ? ` — goes to ${emailAddress}` : ""}.`
                : "on in Settings, but email delivery isn't configured on this deployment yet — alerts stay in-app for now."
              : "off in Settings — alerts stay in-app."}{" "}
            {targetPrice
              ? alertsEnabled
                ? "Your target price is set, so the target rule below governs alerts; clear the target to use automatic low-price emails."
                : "Your target alert is paused, so no target or automatic low-price emails fire until you resume or clear the target."
              : autoLow.lowThreshold != null && autoLow.baseline != null
              ? `Fires when a genuine scan is ${autoLow.dropPercent}% below the normal tracked price of ${formatCurrency(autoLow.baseline)} — at or below ${formatCurrency(autoLow.lowThreshold)}${
                  autoLow.isLow ? " (current price is in the low zone)" : ""
                }. Baseline: ${
                  autoLow.source === "p75"
                    ? `75th percentile of ${autoLow.sampleCount} observations over ${autoLow.spanDays} days`
                    : `highest observed price so far (${autoLow.sampleCount} observation${autoLow.sampleCount === 1 ? "" : "s"})`
                }. One email per low-price episode.`
              : "Waiting for genuine observations before the normal price and low threshold are set."}{" "}
            <Link href="/settings">Email settings</Link>
          </span>
        </div>
      ) : null}

      {/* Target status display when targetPrice is set and not editing */}
      {targetPrice && !isEditing ? (
        <div className="target-summary">
          {isTargetReached ? (
            <div className="target-reached-box">
              <div className="target-reached-pill">
                <span className="dot pulse" aria-hidden="true" /> 🎯 Target Price Reached!
              </div>
              <p>
                Current price <strong>{formatCurrency(currentPrice!)}</strong> is at or below your
                target of <strong>{formatCurrency(targetPrice)}</strong>!
              </p>
              <p className="target-reached-note">
                A scan that crosses your target saves the alert to your{" "}
                <Link href="/#alerts">alert history</Link> and emails a reminder when email
                alerts are on in <Link href="/settings">Settings</Link>
                {emailDeliveryConfigured ? "." : " and delivery is configured."}
              </p>
            </div>
          ) : (
            <div className="target-progress-box">
              <div className="target-progress-info">
                <span>
                  Target: <strong>{formatCurrency(targetPrice)}</strong>
                </span>
                <span className="target-diff">
                  {formatCurrency(difference)} away ({diffPercent}% drop needed)
                </span>
              </div>
              <div className="target-bar" role="progressbar" aria-valuenow={100 - diffPercent} aria-valuemin={0} aria-valuemax={100}>
                <div
                  className="target-bar-fill"
                  style={{ width: `${Math.max(10, Math.min(100, 100 - diffPercent))}%` }}
                />
              </div>
            </div>
          )}
        </div>
      ) : null}

      {/* Input form when no target or editing */}
      {(!targetPrice || isEditing) ? (
        <form onSubmit={handleSubmit} className="target-form">
          <div className="target-input-row">
            <div className="target-input-wrap">
              <span className="target-currency-prefix">{currency === "INR" ? "₹" : currency}</span>
              <input
                type="number"
                name="targetPrice"
                autoComplete="off"
                min="1"
                step="1"
                placeholder={currentPrice ? `e.g. ${Math.round(currentPrice * 0.9)}…` : "Target amount…"}
                value={inputVal}
                onChange={(e) => setInputVal(e.target.value)}
                className="target-input"
                aria-label="Target price in currency"
                aria-invalid={statusMsg?.startsWith("Error") ? true : undefined}
                aria-describedby={statusMsg ? "target-alert-status" : undefined}
                required
              />
            </div>
            <button
              type="submit"
              disabled={isPending}
              className="button button-primary target-save-btn"
            >
              {isPending ? "Saving…" : "Set Alert"}
            </button>
            {targetPrice ? (
              <button
                type="button"
                className="button button-ghost"
                onClick={() => handleSave(null)}
                disabled={isPending}
              >
                Clear
              </button>
            ) : null}
            {isEditing ? (
              <button
                type="button"
                className="button button-ghost"
                onClick={() => setIsEditing(false)}
              >
                Cancel
              </button>
            ) : null}
          </div>

          {/* Quick preset buttons */}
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
                      handleSave(preset.price);
                    }}
                    disabled={isPending}
                  >
                    {preset.label} ({formatCurrency(preset.price)})
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </form>
      ) : null}
    </div>
  );
}
