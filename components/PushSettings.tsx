"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/Icons";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

export function PushSettings({
  signedIn,
  configured,
  publicKey
}: {
  signedIn: boolean;
  configured: boolean;
  publicKey?: string;
}) {
  const [supported, setSupported] = useState<boolean | null>(null);
  const [permission, setPermission] = useState<NotificationPermission | "unknown">("unknown");
  const [subscribed, setSubscribed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const [installStatus, setInstallStatus] = useState<string | null>(null);

  useEffect(() => {
    const isSupported =
      typeof window !== "undefined" &&
      "serviceWorker" in navigator &&
      "PushManager" in window &&
      "Notification" in window;
    setSupported(isSupported);
    if (!isSupported) return;

    setPermission(Notification.permission);
    let cancelled = false;
    navigator.serviceWorker.ready
      .then((registration) => registration.pushManager.getSubscription())
      .then((subscription) => {
        if (!cancelled) setSubscribed(Boolean(subscription));
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    function onBeforeInstall(event: Event) {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    }
    function onInstalled() {
      setInstallPrompt(null);
      setInstallStatus("PriceTracked was installed on this device.");
    }
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  async function installApp() {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice.catch(() => ({ outcome: "dismissed" as const }));
    setInstallStatus(
      choice.outcome === "accepted"
        ? "Install prompt accepted."
        : "Install was dismissed — you can install later from your browser menu."
    );
    setInstallPrompt(null);
  }

  async function enablePush() {
    setBusy(true);
    setError(null);
    setStatus(null);
    try {
      if (!supported || !publicKey) {
        setError("Push notifications aren't available in this browser right now.");
        return;
      }
      const result = await Notification.requestPermission();
      setPermission(result);
      if (result !== "granted") {
        setError(
          result === "denied"
            ? "Notifications are blocked for this site. Allow them in your browser settings and try again."
            : "Notification permission wasn't granted."
        );
        return;
      }

      const registration = await navigator.serviceWorker.ready;
      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey)
        });
      }

      const response = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subscription: subscription.toJSON() })
      });
      const payload = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) {
        setError(payload?.error || "Could not save this push subscription. Please try again.");
        return;
      }
      setSubscribed(true);
      setStatus("Browser push notifications are on for this device.");
    } catch {
      setError("Could not enable browser push notifications. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function disablePush() {
    setBusy(true);
    setError(null);
    setStatus(null);
    try {
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();
      if (subscription) {
        const endpoint = subscription.endpoint;
        await subscription.unsubscribe().catch(() => undefined);
        await fetch("/api/push/subscribe", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint })
        }).catch(() => undefined);
      }
      setSubscribed(false);
      setStatus("Browser push notifications are off for this device.");
    } catch {
      setError("Could not disable browser push notifications. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const canToggle = signedIn && configured && supported !== false && permission !== "denied";

  return (
    <section className="settings-panel settings-wide" id="browser-push" aria-labelledby="app-push-heading">
      <div className="settings-panel-head">
        <span className="settings-icon"><Icon name="install" size={17} /></span>
        <div>
          <h2 id="app-push-heading">App &amp; browser notifications</h2>
          <p>Install PriceTracked on your device and choose whether browser push alerts are on.</p>
        </div>
      </div>

      <div className="install-card">
        <span className="settings-icon"><Icon name="install" size={17} /></span>
        <div className="install-copy">
          <strong>Install PriceTracked</strong>
          <p>Add it to your home screen or desktop for quick access. It still works in the browser without installing.</p>
          {installPrompt ? (
            <div className="action-row">
              <button type="button" className="button button-primary" onClick={installApp}>
                <Icon name="install" size={15} /> Install app
              </button>
            </div>
          ) : (
            <p className="settings-note">
              Use your browser&apos;s <strong>Install app</strong> or <strong>Add to home screen</strong> option to install.
            </p>
          )}
          {installStatus ? <p className="settings-note" role="status">{installStatus}</p> : null}
        </div>
      </div>

      <div className="push-block">
        {!signedIn ? (
          <p className="settings-note">
            Sign in with Google to enable browser push notifications. Guests never receive alerts
            or push.
          </p>
        ) : !configured ? (
          <p className="settings-note" role="status">
            <strong>Push status:</strong> push isn&apos;t available right now. In-app and email
            alerts still work when enabled.
          </p>
        ) : supported === false ? (
          <p className="settings-note" role="status">
            This browser doesn&apos;t support Web Push notifications.
          </p>
        ) : permission === "denied" ? (
          <p className="settings-note" role="status">
            Notifications are blocked for this site in your browser settings. Allow notifications
            for PriceTracked, then reload this page.
          </p>
        ) : (
          <div className="switch-row">
            <div className="switch-copy">
              <strong>Browser push alerts on this device</strong>
              <span>
                {supported === null
                  ? "Checking this browser's push support…"
                  : subscribed
                    ? "On — push fires when a genuine scan reaches your target or the automatic low-price rule."
                    : "Off — turn on to get push notifications when a genuine scan fires an alert."}
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={subscribed}
              aria-label="Browser push alerts"
              className="switch"
              onClick={() => (subscribed ? void disablePush() : void enablePush())}
              disabled={busy || !canToggle}
            >
              <span className="switch-knob" aria-hidden="true" />
            </button>
          </div>
        )}
        {status ? <p className="settings-note" role="status">{status}</p> : null}
        {error ? <p className="error" role="alert">{error}</p> : null}
      </div>
    </section>
  );
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  const output = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i += 1) {
    output[i] = raw.charCodeAt(i);
  }
  return output;
}
