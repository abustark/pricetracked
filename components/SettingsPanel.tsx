"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import type { Session } from "next-auth";
import { Icon } from "@/components/Icons";

const THEMES = [
  { id: "light", label: "Light", hint: "Bright, print-ready look" },
  { id: "dark", label: "Dark", hint: "Low-light reading" },
  { id: "system", label: "System", hint: "Follows your device preference" }
] as const;

/**
 * Appearance (theme) and account panel. Theme preference is persisted
 * client-side exactly like the header toggle, so it works without a backend.
 */
export function SettingsPanel({
  session,
  signedIn,
  initialEmailAlertsEnabled = true,
  initialEmail,
  dropPercent = 20,
  emailDeliveryConfigured = true
}: {
  session: Session | null;
  signedIn: boolean;
  initialEmailAlertsEnabled?: boolean;
  initialEmail?: string;
  dropPercent?: number;
  emailDeliveryConfigured?: boolean;
}) {
  const router = useRouter();
  const [theme, setTheme] = useState<string>("light");
  const [signingOut, setSigningOut] = useState(false);
  const [emailAlertsEnabled, setEmailAlertsEnabled] = useState(initialEmailAlertsEnabled);
  const [savingEmail, setSavingEmail] = useState(false);
  const [emailStatus, setEmailStatus] = useState("");
  const [emailError, setEmailError] = useState("");
  const emailAddress = initialEmail || session?.user?.email || "";

  async function handleEmailToggle() {
    const nextEnabled = !emailAlertsEnabled;
    setSavingEmail(true);
    setEmailError("");
    setEmailStatus("");
    try {
      const response = await fetch("/api/preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ emailAlertsEnabled: nextEnabled })
      });
      if (!response.ok) {
        throw new Error("Could not save email alert preference.");
      }
      setEmailAlertsEnabled(nextEnabled);
      setEmailStatus(
        nextEnabled
          ? emailDeliveryConfigured
            ? `Email alerts are on${emailAddress ? ` for ${emailAddress}` : ""}.`
            : "Email alerts are on, but delivery isn't configured on this deployment yet — alerts stay in-app."
          : "Email alerts are off — alerts still appear in your alert history."
      );
      router.refresh();
    } catch {
      setEmailError("Could not save email alerts. Please try again.");
    } finally {
      setSavingEmail(false);
    }
  }

  useEffect(() => {
    try {
      const saved = localStorage.getItem("pricetracked-theme");
      if (saved === "dark" || saved === "light" || saved === "system") {
        setTheme(saved);
      } else if (window.matchMedia("(prefers-color-scheme: dark)").matches) {
        setTheme("dark");
      }
    } catch {
      // localStorage can be unavailable in private modes — keep the default.
    }
  }, []);

  function applyTheme(next: string) {
    if (next === "system") {
      const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
      document.documentElement.dataset.theme = prefersDark ? "dark" : "light";
    } else {
      document.documentElement.dataset.theme = next;
    }
    try {
      localStorage.setItem("pricetracked-theme", next);
    } catch {
      // Theme still applies for this view even if persistence is blocked.
    }
  }

  async function handleSignOut() {
    setSigningOut(true);
    await signOut({ callbackUrl: "/" });
    router.refresh();
  }

  return (
    <div className="settings-grid">
      <section className="panel" aria-labelledby="appearance-heading">
        <div className="panel-heading-row">
          <h2 id="appearance-heading">Appearance</h2>
          <Icon name="sun" size={16} />
        </div>
        <div className="theme-options" role="radiogroup" aria-label="Theme">
          {THEMES.map((option) => (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={theme === option.id}
              className={`theme-option ${theme === option.id ? "is-active" : ""}`}
              onClick={() => {
                setTheme(option.id);
                applyTheme(option.id);
              }}
            >
              <strong>{option.label}</strong>
              <small className="muted">{option.hint}</small>
            </button>
          ))}
        </div>
      </section>

      <section className="panel" aria-labelledby="account-heading">
        <div className="panel-heading-row">
          <h2 id="account-heading">Account</h2>
          <Icon name="user" size={16} />
        </div>
        {signedIn ? (
          <div className="account-detail">
            <strong>{session?.user?.name || session?.user?.email || "Signed in"}</strong>
            <span className="muted">{session?.user?.email || "Google account"}</span>
            <button
              type="button"
              className="button secondary"
              onClick={handleSignOut}
              disabled={signingOut}
            >
              <Icon name="logout" size={15} /> {signingOut ? "Signing out…" : "Sign out"}
            </button>
          </div>
        ) : (
          <p className="muted account-detail">
            You are browsing as a guest. Sign in with Google from the home page to keep your watchlist
            and alerts tied to your account across devices and browsers.
          </p>
        )}
      </section>

      <section className="panel settings-wide" aria-labelledby="email-alerts-heading">
        <div className="panel-heading-row">
          <h2 id="email-alerts-heading">Email reminders</h2>
          <Icon name="bell" size={16} />
        </div>
        {signedIn ? (
          <div className="account-detail">
            <p className="muted" style={{ margin: 0 }}>
              {emailDeliveryConfigured ? (
                <>
                  Low-price and target alerts are emailed to{" "}
                  <strong>{emailAddress || "your Google account email"}</strong> by default. Turn
                  this off to keep them in-app only.
                </>
              ) : (
                <>
                  Email delivery isn&apos;t configured on this deployment yet, so reminders stay
                  in-app for now. You can still choose whether alerts should be emailed
                  {emailAddress ? ` to ${emailAddress}` : ""} once delivery is enabled.
                </>
              )}
            </p>
            {!emailDeliveryConfigured ? (
              <p className="email-rule" role="status">
                <strong>Delivery status:</strong> not configured yet — in-app alerts still work.
              </p>
            ) : null}
            <button
              type="button"
              className="button secondary"
              onClick={handleEmailToggle}
              disabled={savingEmail}
              aria-pressed={emailAlertsEnabled}
            >
              <Icon name="bell" size={15} />{" "}
              {savingEmail
                ? "Saving…"
                : emailAlertsEnabled
                ? "Email alerts on — turn off"
                : "Email alerts off — turn on"}
            </button>
            {emailStatus ? (
              <p className="muted" role="status" aria-live="polite" style={{ margin: 0 }}>
                {emailStatus}
              </p>
            ) : null}
            {emailError ? (
              <p className="error" role="status" aria-live="polite" style={{ margin: 0 }}>
                {emailError}
              </p>
            ) : null}
            <p className="email-rule">
              <strong>When does an automatic email fire?</strong> A genuine scan (live or proxy)
              compares the current price with the product&apos;s <em>normal tracked price</em>: the
              75th percentile of genuine observations from the last 90 days once there are at least
              5 observations spanning 7+ days, or the highest genuine price observed before that. An
              email fires when the price is at least <strong>{dropPercent}% below</strong> that
              baseline. After one email, the alert re-arms only once the price is at least{" "}
              {100 - Math.max(0, dropPercent - 5)}% of normal (
              {Math.max(0, dropPercent - 5)}% below normal), so a price sitting low never spams
              you.
              Products with a target price set (active or paused) use the target rule instead;
              pausing the target silences all alerts until you resume, and clearing the target
              re-enables automatic low-price emails.
            </p>
          </div>
        ) : (
          <p className="muted account-detail">
            Sign in with Google from the home page to receive email reminders. Guest watchlists
            stay in this browser and never send email.
          </p>
        )}
      </section>
    </div>
  );
}
