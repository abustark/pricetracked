"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/Icons";
import { formatMoney } from "@/lib/format";

export function MobileActionBar({
  price,
  currency,
  storeUrl
}: {
  price?: number;
  currency: string;
  storeUrl: string;
}) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const hero = document.getElementById("product-hero");
    if (!hero || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => setVisible(!entry.isIntersecting),
      { rootMargin: "-40px 0px 0px 0px", threshold: 0 }
    );
    observer.observe(hero);
    return () => observer.disconnect();
  }, []);

  return (
    <div className={`mobile-action-bar${visible ? " is-visible" : ""}`} aria-hidden={!visible}>
      <div className="mobile-bar-price">
        <span>Current</span>
        <strong>{price != null ? formatMoney(price, currency) : "—"}</strong>
      </div>
      <a className="button button-secondary" href="#price-alert" tabIndex={visible ? 0 : -1}>
        <Icon name="target" size={14} /> Set target
      </a>
      <a
        className="button button-primary"
        href={storeUrl}
        target="_blank"
        rel="noreferrer"
        tabIndex={visible ? 0 : -1}
      >
        Open store <span className="sr-only">(opens in new tab)</span>
      </a>
    </div>
  );
}
