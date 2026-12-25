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
        setError("Push notifications aren't available in this browser or deployment.");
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

  return (
    <section className="panel settings-wide" aria-labelledby="app-push-heading">
      <div className="panel-heading-row">
        <h2 id="app-push-heading">App &amp; browser notifications</h2>
        <Icon name="bell" size={16} />
      </div>

      <div className="account-detail">
        <p className="muted" style={{ margin: 0 }}>
          <strong>Install PriceTracked:</strong> the site is installable as a web app (manifest +
          service worker) and works from your home screen or desktop.
        </p>
        {installPrompt ? (
          <button type="button" className="button secondary" onClick={installApp}>
            <Icon name="arrowUp" size={15} /> Install app
          </button>
        ) : (
          <p className="email-rule">
            Use your browser&apos;s <strong>Install app</strong> / <strong>Add to home screen</strong>{" "}
            option to install PriceTracked.
          </p>
        )}
        {installStatus ? (
          <p className="muted" role="status">{installStatus}</p>
        ) : null}

        <div className="push-block">
          <p className="muted" style={{ margin: 0 }}>
            <strong>Browser push alerts:</strong> get a push notification when a genuine scan
            reaches your target or fires the automatic low-price rule.
          </p>
          {!signedIn ? (
            <p className="email-rule">
              Sign in with Google to enable browser push notifications. Guests never receive alerts
              or push.
            </p>
          ) : !configured ? (
            <p className="email-rule" role="status">
              <strong>Push status:</strong> not configured on this deployment yet — add{" "}
              <code>NEXT_PUBLIC_VAPID_PUBLIC_KEY</code>, <code>VAPID_PRIVATE_KEY</code> and{" "}
              <code>VAPID_SUBJECT</code> in Vercel to turn it on. In-app and email alerts still
              work.
            </p>
          ) : supported === false ? (
            <p className="email-rule" role="status">
              This browser doesn&apos;t support Web Push notifications.
            </p>
          ) : permission === "denied" ? (
            <p className="email-rule" role="status">
              Notifications are blocked for this site in your browser settings. Allow notifications
              for PriceTracked, then reload this page.
            </p>
          ) : (
            <>
              <p className="email-rule">
                <strong>Push status:</strong>{" "}
                {subscribed ? "on for this device." : "off for this device."}
              </p>
              {subscribed ? (
                <button type="button" className="button secondary" onClick={disablePush} disabled={busy}>
                  <Icon name="bell" size={15} /> {busy ? "Saving…" : "Turn off push on this device"}
                </button>
              ) : (
                <button type="button" className="button secondary" onClick={enablePush} disabled={busy}>
                  <Icon name="bell" size={15} /> {busy ? "Saving…" : "Enable browser push"}
                </button>
              )}
            </>
          )}
          {status ? <p className="muted" role="status" aria-live="polite" style={{ margin: 0 }}>{status}</p> : null}
          {error ? <p className="error" role="status" aria-live="polite" style={{ margin: 0 }}>{error}</p> : null}
        </div>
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
