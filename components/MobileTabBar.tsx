"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "@/components/Icons";

function openQuickAdd() {
  window.dispatchEvent(new CustomEvent("pricetracked:open-add"));
}

export function MobileTabBar({ unreadCount = 0 }: { unreadCount?: number }) {
  const pathname = usePathname() || "/";

  return (
    <nav className="mobile-tabbar" aria-label="Mobile navigation">
      <Link
        href="/"
        className={`tab-item${pathname === "/" ? " is-active" : ""}`}
        aria-current={pathname === "/" ? "page" : undefined}
      >
        <Icon name="bookmark" size={20} />
        <span>Watchlist</span>
      </Link>
      <Link
        href="/alerts"
        className={`tab-item${pathname.startsWith("/alerts") ? " is-active" : ""}`}
        aria-current={pathname.startsWith("/alerts") ? "page" : undefined}
      >
        <span className="tab-icon-wrap">
          <Icon name="bell" size={20} />
          {unreadCount > 0 ? <span className="tab-badge" aria-label={`${unreadCount} unread`}>{unreadCount > 9 ? "9+" : unreadCount}</span> : null}
        </span>
        <span>Alerts</span>
      </Link>
      <button type="button" className="tab-add" onClick={openQuickAdd} aria-label="Add a product">
        <Icon name="plus" size={22} strokeWidth={2.2} />
      </button>
      <Link
        href="/settings"
        className={`tab-item${pathname.startsWith("/settings") ? " is-active" : ""}`}
        aria-current={pathname.startsWith("/settings") ? "page" : undefined}
      >
        <Icon name="settings" size={20} />
        <span>Settings</span>
      </Link>
      <details className="tab-more">
        <summary className="tab-item" aria-label="More links">
          <Icon name="more" size={20} />
          <span>More</span>
        </summary>
        <div className="tab-more-menu">
          <Link href="/how-it-works">How it works</Link>
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
        </div>
      </details>
    </nav>
  );
}
