"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/", label: "Home", key: "home" },
  { href: "/watchlist", label: "Watchlist", key: "watchlist" },
  { href: "/alerts", label: "Alerts", key: "alerts" },
  { href: "/how-it-works", label: "How it works", key: "how" },
  { href: "/settings", label: "Settings", key: "settings" }
];

export function NavLinks({ unreadCount = 0 }: { unreadCount?: number }) {
  const pathname = usePathname() || "/";

  return (
    <nav className="main-nav nav-pills" aria-label="Main navigation">
      {ITEMS.map((item) => {
        const active =
          item.href === "/"
            ? pathname === "/" || pathname.startsWith("/products")
            : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`nav-pill${active ? " is-active" : ""}`}
            aria-current={active ? "page" : undefined}
          >
            <span>{item.label}</span>
            {item.key === "alerts" && unreadCount > 0 ? (
              <span className="nav-badge" aria-label={`${unreadCount} unread`}>
                {unreadCount > 99 ? "99+" : unreadCount}
              </span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}
