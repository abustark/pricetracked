"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "@/components/Icons";
import { openQuickAdd } from "@/components/QuickAddSheet";

function pathActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function MobileTabBar({ unreadCount = 0 }: { unreadCount?: number }) {
  const pathname = usePathname() || "/";
  const isHome = pathname === "/";
  const isProduct = pathname.startsWith("/products");
  const watchlistActive = pathActive(pathname, "/watchlist") || isProduct;
  const howActive = pathActive(pathname, "/how-it-works") || pathActive(pathname, "/privacy") || pathActive(pathname, "/terms");
  const moreActive = howActive;
  const moreRef = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    function onPointerDown(event: PointerEvent | MouseEvent) {
      const details = moreRef.current;
      if (!details?.open) return;
      if (!details.contains(event.target as Node)) details.open = false;
    }
    function onKeyDown(event: KeyboardEvent) {
      const details = moreRef.current;
      if (details?.open && event.key === "Escape") {
        details.open = false;
        details.querySelector<HTMLElement>("summary")?.focus();
      }
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [pathname]);

  return (
    <nav className={`mobile-tabbar${isHome ? "" : " has-add"}`} aria-label="Mobile navigation">
      <Link
        href="/"
        className={`tab-item${isHome ? " is-active" : ""}`}
        aria-current={isHome ? "page" : undefined}
      >
        <Icon name="home" size={20} />
        <span>Home</span>
      </Link>
      <Link
        href="/watchlist"
        className={`tab-item${watchlistActive ? " is-active" : ""}`}
        aria-current={watchlistActive ? "page" : undefined}
      >
        <Icon name="bookmark" size={20} />
        <span>Watchlist</span>
      </Link>
      {!isHome ? (
        <button type="button" className="tab-item tab-add" onClick={() => openQuickAdd("")} aria-label="Add a product">
          <span className="tab-add-icon" aria-hidden="true">
            <Icon name="plus" size={19} strokeWidth={2.4} />
          </span>
          <span>Add</span>
        </button>
      ) : null}
      <Link
        href="/alerts"
        className={`tab-item${pathActive(pathname, "/alerts") ? " is-active" : ""}`}
        aria-current={pathActive(pathname, "/alerts") ? "page" : undefined}
      >
        <span className="tab-icon-wrap">
          <Icon name="bell" size={20} />
          {unreadCount > 0 ? <span className="tab-badge" aria-label={`${unreadCount} unread`}>{unreadCount > 9 ? "9+" : unreadCount}</span> : null}
        </span>
        <span>Alerts</span>
      </Link>
      <Link
        href="/settings"
        className={`tab-item${pathActive(pathname, "/settings") ? " is-active" : ""}`}
        aria-current={pathActive(pathname, "/settings") ? "page" : undefined}
      >
        <Icon name="settings" size={20} />
        <span>Settings</span>
      </Link>
      <details className="tab-more" ref={moreRef}>
        <summary className={`tab-item${moreActive ? " is-active" : ""}`} aria-label="More links">
          <Icon name="more" size={20} />
          <span>More</span>
        </summary>
        <div className="tab-more-menu">
          <Link href="/how-it-works" className={pathActive(pathname, "/how-it-works") ? "is-active" : undefined}>How it works</Link>
          <Link href="/privacy" className={pathActive(pathname, "/privacy") ? "is-active" : undefined}>Privacy</Link>
          <Link href="/terms" className={pathActive(pathname, "/terms") ? "is-active" : undefined}>Terms</Link>
        </div>
      </details>
    </nav>
  );
}
