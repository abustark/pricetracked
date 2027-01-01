"use client";

import { useEffect, useState, type KeyboardEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { Session } from "next-auth";
import { signOutAction } from "@/app/actions/account";
import { GoogleSignOutButton } from "@/components/GoogleSignOutButton";
import { Icon } from "@/components/Icons";
import {
  applyGlassPreference,
  applyThemePreference,
  getStoredGlass,
  getStoredTheme,
  subscribeAppearance,
  type GlassPreference,
  type ThemePreference
} from "@/lib/theme";

const THEMES: { id: ThemePreference; label: string; hint: string }[] = [
  { id: "light", label: "Light", hint: "Bright, print-ready look" },
  { id: "dark", label: "Dark", hint: "Low-light reading" },
  { id: "system", label: "System", hint: "Follows your device preference" }
];

const GLASS: { id: GlassPreference; label: string; hint: string }[] = [
  { id: "standard", label: "Standard", hint: "Balanced frosted glass" },
  { id: "clear", label: "Clear", hint: "More transparent layers" },
  { id: "solid", label: "Solid", hint: "Near-opaque surfaces" }
];

function radioKeyNav<T extends string>(
  event: KeyboardEvent<HTMLDivElement>,
  ids: T[],
  current: T,
  select: (id: T) => void
) {
  const index = Math.max(0, ids.indexOf(current));
  let nextIndex = index;
  if (event.key === "ArrowRight" || event.key === "ArrowDown") nextIndex = (index + 1) % ids.length;
  else if (event.key === "ArrowLeft" || event.key === "ArrowUp") nextIndex = (index - 1 + ids.length) % ids.length;
  else if (event.key === "Home") nextIndex = 0;
  else if (event.key === "End") nextIndex = ids.length - 1;
  else return;
  event.preventDefault();
  const next = ids[nextIndex];
  select(next);
  const group = event.currentTarget;
  requestAnimationFrame(() => {
    group.querySelector<HTMLElement>(`[data-radio-id="${next}"]`)?.focus();
  });
}

export function SettingsPanel({
  session,
  signedIn,
  initialEmailAlertsEnabled = true,
  initialEmail,
  dropPercent = 20,
  emailDeliveryConfigured = true,
  signInAction
}: {
  session: Session | null;
  signedIn: boolean;
  initialEmailAlertsEnabled?: boolean;
  initialEmail?: string;
  dropPercent?: number;
  emailDeliveryConfigured?: boolean;
  signInAction?: ReactNode;
}) {
  const router = useRouter();
  const [theme, setTheme] = useState<ThemePreference>("system");
  const [glass, setGlass] = useState<GlassPreference>("standard");
  const [emailAlertsEnabled, setEmailAlertsEnabled] = useState(initialEmailAlertsEnabled);
  const [savingEmail, setSavingEmail] = useState(false);
  const [emailStatus, setEmailStatus] = useState("");
  const [emailError, setEmailError] = useState("");
  const emailAddress = initialEmail || session?.user?.email || "";

  useEffect(() => {
    const sync = () => {
      setTheme(getStoredTheme());
      setGlass(getStoredGlass());
    };
    sync();
    return subscribeAppearance(sync);
  }, []);

  function selectTheme(next: ThemePreference) {
    setTheme(next);
    applyThemePreference(next);
  }

  function selectGlass(next: GlassPreference) {
    setGlass(next);
    applyGlassPreference(next);
  }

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
      const payload = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) {
        throw new Error(payload?.error || "Could not save email alert preference.");
      }
      setEmailAlertsEnabled(nextEnabled);
      setEmailStatus(
        nextEnabled
          ? emailDeliveryConfigured
            ? `Email alerts are on${emailAddress ? ` for ${emailAddress}` : ""}.`
            : "Email alerts are on, but delivery isn't available right now — alerts stay in-app."
          : "Email alerts are off — alerts still appear in your alert inbox."
      );
      router.refresh();
    } catch {
      setEmailError("Could not save email alerts. Please try again.");
    } finally {
      setSavingEmail(false);
    }
  }

  const rearmPercent = Math.max(0, dropPercent - 5);

  return (
    <>
      <section className="settings-panel" id="appearance" aria-labelledby="appearance-heading">
        <div className="settings-panel-head">
          <span className="settings-icon"><Icon name="sun" size={17} /></span>
          <div>
            <h2 id="appearance-heading">Appearance</h2>
            <p>Choose a theme and how much glass effect you want. Saved on this device and synced with the header.</p>
          </div>
        </div>

        <div
          className="theme-options"
          role="radiogroup"
          aria-label="Theme"
          onKeyDown={(event) => radioKeyNav(event, THEMES.map((item) => item.id), theme, selectTheme)}
        >
          {THEMES.map((option) => (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={theme === option.id}
              tabIndex={theme === option.id ? 0 : -1}
              data-radio-id={option.id}
              className={`theme-option ${theme === option.id ? "is-active" : ""}`}
              onClick={() => selectTheme(option.id)}
            >
              <span className={`theme-option-swatch ${option.id}`} aria-hidden="true" />
              <strong>{option.label}</strong>
              <small>{option.hint}</small>
            </button>
          ))}
        </div>

        <div
          className="glass-options"
          role="radiogroup"
          aria-label="Glass intensity"
          onKeyDown={(event) => radioKeyNav(event, GLASS.map((item) => item.id), glass, selectGlass)}
        >
          {GLASS.map((option) => (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={glass === option.id}
              tabIndex={glass === option.id ? 0 : -1}
              data-radio-id={option.id}
              className={`glass-option ${glass === option.id ? "is-active" : ""}`}
              onClick={() => selectGlass(option.id)}
            >
              <span className={`glass-swatch ${option.id}`} aria-hidden="true" />
              {option.label}
              <small>{option.hint}</small>
            </button>
          ))}
        </div>

        <p className="settings-note">
          <strong>Motion:</strong> animations follow your device&apos;s reduced-motion setting.
          <strong> Transparency:</strong> glass falls back to solid surfaces when your device asks
          for reduced transparency or higher contrast.
        </p>
      </section>

      <section className="settings-panel" id="account" aria-labelledby="account-heading">
        <div className="settings-panel-head">
          <span className="settings-icon"><Icon name="user" size={17} /></span>
          <div>
            <h2 id="account-heading">Account</h2>
            <p>Your identity and sign-in session.</p>
          </div>
        </div>
        {signedIn ? (
          <div className="account-detail">
            <div className="account-identity">
              <span className="identity-avatar" aria-hidden="true">
                {(session?.user?.name || session?.user?.email || "U").slice(0, 1).toUpperCase()}
              </span>
              <div>
                <strong>{session?.user?.name || session?.user?.email || "Signed in"}</strong>
                <span>{session?.user?.email || "Google account"}</span>
              </div>
            </div>
            <form action={signOutAction}>
              <GoogleSignOutButton className="button button-secondary">
                <Icon name="logout" size={15} /> Sign out
              </GoogleSignOutButton>
            </form>
          </div>
        ) : (
          <div className="account-detail">
            <p>
              You are browsing as a guest. Sign in with Google to keep your watchlist and alerts tied
              to your account across devices and browsers. Guest watchlists stay in this browser and
              never send email.
            </p>
            {signInAction ? <div className="empty-actions">{signInAction}</div> : null}
          </div>
        )}
      </section>

      <section className="settings-panel settings-wide" id="notifications" aria-labelledby="email-alerts-heading">
        <div className="settings-panel-head">
          <span className="settings-icon"><Icon name="bell" size={17} /></span>
          <div>
            <h2 id="email-alerts-heading">Email alerts</h2>
            <p>Target and automatic low-price alerts, delivered honestly and only from genuine scans.</p>
          </div>
        </div>
        {signedIn ? (
          <>
            <div className="switch-row">
              <div className="switch-copy">
                <strong>Email me when an alert fires</strong>
                <span>
                  {emailAddress ? `Sent to ${emailAddress}. ` : ""}
                  {emailDeliveryConfigured
                    ? "Turn off at any time — alerts still appear in your inbox."
                    : "Email delivery isn't available right now, so alerts stay in-app."}
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={emailAlertsEnabled}
                aria-label="Email alerts"
                className="switch"
                onClick={handleEmailToggle}
                disabled={savingEmail}
              >
                <span className="switch-knob" aria-hidden="true" />
              </button>
            </div>
            {!emailDeliveryConfigured ? (
              <p className="settings-note" role="status">
                <strong>Delivery status:</strong> email delivery isn&apos;t available right now —
                in-app alerts still work.
              </p>
            ) : null}
            {emailStatus ? <p className="settings-note" role="status">{emailStatus}</p> : null}
            {emailError ? <p className="error" role="alert">{emailError}</p> : null}
          </>
        ) : (
          <p className="settings-note">
            Sign in with Google to receive email reminders. Guests never receive email or alerts.
          </p>
        )}

        <div className="rules-diagram" aria-label="How alert rules work">
          <div className="rule-step">
            <span className="rule-step-num">01 · Baseline</span>
            <strong>Usual price (P75)</strong>
            <span>75th percentile of genuine 90-day observations once there are 5+ observations over 7+ days.</span>
          </div>
          <div className="rule-step">
            <span className="rule-step-num">02 · Low zone</span>
            <strong>{dropPercent}% below usual</strong>
            <span>An automatic alert fires when a genuine scan lands at or below this threshold.</span>
          </div>
          <div className="rule-step">
            <span className="rule-step-num">03 · Re-arm</span>
            <strong>{rearmPercent}% below usual</strong>
            <span>After one alert, it re-arms only once the price rises back above this level — no spam.</span>
          </div>
          <div className="rule-step">
            <span className="rule-step-num">04 · Target</span>
            <strong>Target overrides auto-low</strong>
            <span>One alert per crossing episode; pausing a target silences all alerts until resumed.</span>
          </div>
        </div>
        <p className="settings-note">
          Email and push only fire when configured and enabled; guests never receive alerts.{" "}
          <a className="text-link" href="/how-it-works#alerts">How alerts work</a>
        </p>
      </section>
    </>
  );
}
