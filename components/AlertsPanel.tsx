"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/Icons";
import { SegmentedControl } from "@/components/SegmentedControl";
import { Skeleton } from "@/components/Skeleton";
import { useToast } from "@/components/Toast";
import { formatDateTime, formatMoney } from "@/lib/format";
import type { AlertEventView } from "@/lib/types";

type AlertFilter = "all" | "unread" | "target" | "auto";

type Props = {
  initialAlerts: AlertEventView[];
  initialTotal?: number;
  initialUnreadCount?: number;
  initialHasMore?: boolean;
  initialFilter?: AlertFilter;
  initialPage?: number;
  headingLevel?: 2 | 3;
};

const FILTERS = [
  { id: "all", label: "All" },
  { id: "unread", label: "Unread" },
  { id: "target", label: "Target price" },
  { id: "auto", label: "Auto-low" }
] as const;

const PAGE_LIMIT = 20;

/**
 * Alert inbox: filters, date groups, read/unread toggles, dismiss with undo
 * (deferred delete), and load more. Guests never mount this component.
 */
export function AlertsPanel({
  initialAlerts,
  initialTotal,
  initialUnreadCount,
  initialHasMore,
  initialFilter = "all",
  initialPage = 1,
  headingLevel = 2
}: Props) {
  const router = useRouter();
  const { announce } = useToast();
  const [alerts, setAlerts] = useState<AlertEventView[]>(initialAlerts);
  const [total, setTotal] = useState(initialTotal ?? initialAlerts.length);
  const [unreadCount, setUnreadCount] = useState(
    initialUnreadCount ?? initialAlerts.filter((alert) => !alert.read).length
  );
  const [hasMore, setHasMore] = useState(
    initialHasMore ?? initialAlerts.length < (initialTotal ?? initialAlerts.length)
  );
  const [filter, setFilter] = useState<AlertFilter>(initialFilter);
  const [page, setPage] = useState(initialPage);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);
  const [error, setError] = useState("");
  const [today, setToday] = useState("");
  const listRef = useRef<HTMLElement>(null);
  const mounted = useRef(false);
  const deleteTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  useEffect(() => {
    setToday(new Date().toDateString());
    const timers = deleteTimers.current;
    return () => {
      for (const timer of timers.values()) clearTimeout(timer);
      timers.clear();
    };
  }, []);

  const loadAlerts = useCallback(
    async (nextFilter: AlertFilter, nextPage: number, append: boolean) => {
      if (append) setLoadingMore(true);
      else setLoading(true);
      setError("");
      try {
        const params = new URLSearchParams({
          filter: nextFilter,
          page: String(nextPage),
          limit: String(PAGE_LIMIT)
        });
        const response = await fetch(`/api/alerts?${params.toString()}`);
        const payload = (await response.json().catch(() => null)) as
          | {
              alerts?: AlertEventView[];
              total?: number;
              unreadCount?: number;
              hasMore?: boolean;
              error?: string;
            }
          | null;
        if (!response.ok || !payload?.alerts) {
          setError(payload?.error || "Could not load alerts. Please try again.");
          return;
        }
        setAlerts((current) => (append ? [...current, ...payload.alerts!] : payload.alerts!));
        setTotal(payload.total ?? payload.alerts.length);
        setUnreadCount(payload.unreadCount ?? 0);
        setHasMore(Boolean(payload.hasMore));
        setPage(nextPage);
      } catch {
        setError("Could not load alerts. Check your connection and try again.");
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    []
  );

  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    const url = filter === "all" ? "/alerts" : `/alerts?filter=${filter}`;
    router.replace(url, { scroll: false });
    void loadAlerts(filter, 1, false);
  }, [filter, loadAlerts, router]);

  function focusNextAlert(removedId: string) {
    requestAnimationFrame(() => {
      const list = listRef.current;
      if (!list) return;
      const items = Array.from(list.querySelectorAll<HTMLElement>("[data-alert-id]"));
      const index = items.findIndex((item) => item.dataset.alertId === removedId);
      const next = items[Math.max(0, index)] ?? list;
      next?.focus();
    });
  }

  async function toggleRead(alert: AlertEventView) {
    const nextRead = !alert.read;
    setBusyId(alert.id);
    setError("");
    try {
      const response = await fetch("/api/alerts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: alert.id, read: nextRead })
      });
      const payload = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) {
        setError(payload?.error || "Could not update the alert. Please try again.");
        return;
      }
      if (filter === "unread" && nextRead) {
        setAlerts((current) => current.filter((item) => item.id !== alert.id));
        setTotal((count) => Math.max(0, count - 1));
      } else {
        setAlerts((current) =>
          current.map((item) => (item.id === alert.id ? { ...item, read: nextRead } : item))
        );
      }
      setUnreadCount((count) => Math.max(0, count + (nextRead ? -1 : 1)));
      setError("");
      focusNextAlert(alert.id);
      router.refresh();
    } catch {
      setError("Could not update the alert. Check your connection and try again.");
    } finally {
      setBusyId(null);
    }
  }

  async function markAllRead() {
    setMarkingAll(true);
    setError("");
    try {
      const response = await fetch("/api/alerts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ all: true })
      });
      const payload = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) {
        setError(payload?.error || "Could not mark alerts as read. Please try again.");
        return;
      }
      if (filter === "unread") {
        setAlerts([]);
        setTotal(0);
        setHasMore(false);
      } else {
        setAlerts((current) => current.map((alert) => ({ ...alert, read: true })));
      }
      setUnreadCount(0);
      router.refresh();
    } catch {
      setError("Could not mark alerts as read. Check your connection and try again.");
    } finally {
      setMarkingAll(false);
    }
  }

  function dismiss(alert: AlertEventView) {
    setError("");
    setAlerts((current) => current.filter((item) => item.id !== alert.id));
    setTotal((count) => Math.max(0, count - 1));
    if (!alert.read) setUnreadCount((count) => Math.max(0, count - 1));
    focusNextAlert(alert.id);

    const timer = setTimeout(async () => {
      deleteTimers.current.delete(alert.id);
      try {
        const response = await fetch(`/api/alerts?id=${encodeURIComponent(alert.id)}`, {
          method: "DELETE"
        });
        if (!response.ok && response.status !== 404) {
          throw new Error("dismiss failed");
        }
        router.refresh();
      } catch {
        setAlerts((current) =>
          [...current, alert].sort(
            (a, b) => new Date(b.observedAt).getTime() - new Date(a.observedAt).getTime()
          )
        );
        setTotal((count) => count + 1);
        if (!alert.read) setUnreadCount((count) => count + 1);
        setError("Could not dismiss the alert. It was restored — please try again.");
      }
    }, 6500);
    deleteTimers.current.set(alert.id, timer);

    announce("Alert dismissed.", {
      actionLabel: "Undo",
      durationMs: 6000,
      onAction: () => {
        const pending = deleteTimers.current.get(alert.id);
        if (pending) {
          clearTimeout(pending);
          deleteTimers.current.delete(alert.id);
        }
        setAlerts((current) =>
          [...current.filter((item) => item.id !== alert.id), alert].sort(
            (a, b) => new Date(b.observedAt).getTime() - new Date(a.observedAt).getTime()
          )
        );
        setTotal((count) => count + 1);
        if (!alert.read) setUnreadCount((count) => count + 1);
        requestAnimationFrame(() => {
          listRef.current
            ?.querySelector<HTMLElement>(`[data-alert-id="${CSS.escape(alert.id)}"]`)
            ?.focus();
        });
      }
    });
  }

  const HeadingTag = headingLevel === 3 ? "h3" : "h2";
  const headingId = headingLevel === 3 ? "alerts-compact-heading" : "alerts-inbox-heading";

  const groups: { label: string; items: AlertEventView[] }[] = [];
  for (const alert of alerts) {
    const day = new Date(alert.observedAt).toDateString();
    const label = today && day === today ? "Today" : "Earlier";
    const last = groups[groups.length - 1];
    if (last && last.label === label) last.items.push(alert);
    else groups.push({ label, items: [alert] });
  }

  return (
    <section className="alerts-panel" aria-labelledby={headingId} ref={listRef}>
      <div className="alerts-head">
        <div className="alerts-head-title">
          <span className="alerts-icon-wrap"><Icon name="bell" size={16} /></span>
          <div>
            <HeadingTag id={headingId}>Price alerts</HeadingTag>
            {headingLevel === 2 ? (
              <p>
                New alerts arrive as scans check your products. Manage email and push in{" "}
                <Link href="/settings#notifications">Settings</Link>.
              </p>
            ) : null}
          </div>
        </div>
        <div className="alerts-head-actions">
          {unreadCount > 0 ? (
            <span className="alerts-unread" aria-label={`${unreadCount} unread alerts`}>
              {unreadCount} unread
            </span>
          ) : null}
          {unreadCount > 0 ? (
            <button type="button" className="alerts-mark-all" onClick={markAllRead} disabled={markingAll}>
              {markingAll ? "Marking…" : "Mark all read"}
            </button>
          ) : null}
        </div>
      </div>

      <div className="alerts-toolbar">
        <SegmentedControl
          options={FILTERS.map((item) => ({ id: item.id, label: item.label }))}
          value={filter}
          onChange={(id) => setFilter(id as AlertFilter)}
          ariaLabel="Filter alerts"
        />
        <span className="list-count" role="status" aria-live="polite">
          {loading ? "Loading…" : `${total} ${total === 1 ? "alert" : "alerts"}`}
        </span>
      </div>

      {error ? <p className="alerts-error" role="alert">{error}</p> : null}

      {loading ? (
        <div className="skeleton-list" aria-hidden="true">
          {Array.from({ length: 3 }).map((_, index) => (
            <div className="skeleton-card alert-skeleton" key={index}>
              <div className="skeleton-lines">
                <Skeleton className="skeleton-line skeleton-line-lg" />
                <Skeleton className="skeleton-line skeleton-line-sm" />
              </div>
            </div>
          ))}
        </div>
      ) : alerts.length === 0 ? (
        <div className="alerts-empty">
          <Icon name="bell" size={18} />
          <p>
            {filter === "all"
              ? "No alerts yet. Set a target price, or wait for a genuine drop well below a product's usual tracked price — alerts will appear here."
              : "No alerts match this filter."}
          </p>
        </div>
      ) : (
        groups.map((group) => (
          <div key={group.label}>
            <h3 className="alert-group-heading" suppressHydrationWarning>{group.label}</h3>
            <ul className="alerts-list">
              {group.items.map((alert) => {
                const isAutoLow = alert.kind === "auto_low";
                const observed = formatMoney(alert.observedPrice, alert.currency);
                const baselineText =
                  alert.baseline != null ? ` of ${formatMoney(alert.baseline, alert.currency)}` : "";
                const dropText = alert.dropPercent != null ? `${alert.dropPercent}% ` : "";
                const delivery = alert.emailStatus === "sent"
                  ? "Emailed"
                  : alert.emailStatus === "failed"
                    ? "Email failed"
                    : null;
                return (
                  <li
                    className={`alert-item ${alert.read ? "read" : "unread"}`}
                    key={alert.id}
                    data-alert-id={alert.id}
                    tabIndex={-1}
                  >
                    <Link className="alert-item-main" href={`/products/${alert.productId}`}>
                      <span className="alert-item-title">
                        <span className="alert-item-dot" aria-hidden="true" />
                        {alert.productTitle}
                        <span className={`alert-type-badge ${alert.kind}`}>
                          {isAutoLow ? "Auto-low" : "Target"}
                        </span>
                      </span>
                      <span className="alert-item-meta">
                        {isAutoLow ? (
                          <>
                            <strong>{observed}</strong> is {dropText}below its usual price
                            {baselineText} · low threshold {formatMoney(alert.target, alert.currency)}
                          </>
                        ) : (
                          <>
                            <strong>{observed}</strong> met your target of{" "}
                            {formatMoney(alert.target, alert.currency)}
                          </>
                        )}
                        {alert.productStoreLabel ? ` · ${alert.productStoreLabel}` : ""}
                      </span>
                      <span className="alert-item-time" suppressHydrationWarning>
                        {formatDateTime(alert.observedAt)} · In-app
                        {delivery ? ` · ${delivery}` : ""}
                        {alert.read ? "" : " · Unread"}
                      </span>
                    </Link>
                    <div className="alert-item-actions">
                      <button
                        type="button"
                        className="alert-action"
                        onClick={() => void toggleRead(alert)}
                        disabled={busyId === alert.id}
                        aria-label={`Mark alert for ${alert.productTitle} as ${alert.read ? "unread" : "read"}`}
                      >
                        {busyId === alert.id ? "Saving…" : alert.read ? "Mark unread" : "Mark read"}
                      </button>
                      <button
                        type="button"
                        className="alert-action dismiss"
                        onClick={() => dismiss(alert)}
                        disabled={busyId === alert.id}
                        aria-label={`Dismiss alert for ${alert.productTitle}`}
                      >
                        Dismiss
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        ))
      )}

      {hasMore && !loading ? (
        <div className="alerts-more">
          <button
            type="button"
            className="button button-secondary"
            onClick={() => void loadAlerts(filter, page + 1, true)}
            disabled={loadingMore}
          >
            {loadingMore ? <span className="spinner" aria-hidden="true" /> : null}
            {loadingMore ? "Loading…" : "Load more alerts"}
          </button>
        </div>
      ) : null}
    </section>
  );
}
