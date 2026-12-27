"use client";

import { useEffect } from "react";
import { useToast } from "@/components/Toast";

/**
 * Registers the PWA service worker (installability, offline shell and Web
 * Push) and offers a non-forcing refresh when an updated worker is waiting.
 */
export function ServiceWorkerRegister() {
  const { announce } = useToast();

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!("serviceWorker" in navigator)) return;
    if (window.location.protocol !== "https:" && window.location.hostname !== "localhost") return;

    let refreshing = false;
    let prompted = false;

    const offerUpdate = (registration: ServiceWorkerRegistration) => {
      if (prompted || !registration.waiting) return;
      prompted = true;
      const toastId = announce("New version of PriceTracked is ready.", {
        actionLabel: "Refresh",
        durationMs: 15000,
        onAction: () => {
          refreshing = true;
          registration.waiting?.postMessage({ type: "SKIP_WAITING" });
        }
      });
      const waiting = registration.waiting;
      waiting.addEventListener("statechange", () => {
        if (waiting.state === "activated" && toastId) {
          window.location.reload();
        }
      });
    };

    const onControllerChange = () => {
      if (refreshing) window.location.reload();
    };
    navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);

    const register = () => {
      navigator.serviceWorker
        .register("/sw.js")
        .then((registration) => {
          if (registration.waiting) offerUpdate(registration);
          registration.addEventListener("updatefound", () => {
            const installing = registration.installing;
            if (!installing) return;
            installing.addEventListener("statechange", () => {
              if (installing.state === "installed" && navigator.serviceWorker.controller) {
                offerUpdate(registration);
              }
            });
          });
        })
        .catch(() => {
          // Service worker registration is best-effort; the app works without it.
        });
    };

    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });

    return () => {
      window.removeEventListener("load", register);
      navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
    };
  }, [announce]);

  return null;
}
