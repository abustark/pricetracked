"use client";

import { useRouter } from "next/navigation";
import { Icon } from "@/components/Icons";

/**
 * Origin-aware back control: goes back when the previous entry belongs to this
 * site, otherwise falls back to the provided route (e.g. Watchlist).
 */
export function BackButton({
  fallbackHref = "/watchlist",
  label = "Back"
}: {
  fallbackHref?: string;
  label?: string;
}) {
  const router = useRouter();

  return (
    <button
      className="back-button"
      type="button"
      onClick={() => {
        const referrer = document.referrer;
        let sameOrigin = false;
        try {
          sameOrigin = Boolean(referrer) && new URL(referrer).origin === window.location.origin;
        } catch {
          sameOrigin = false;
        }
        if (sameOrigin && window.history.length > 1) router.back();
        else router.push(fallbackHref);
      }}
    >
      <Icon name="arrow" size={16} />
      <span>{label}</span>
    </button>
  );
}
