import Link from "next/link";
import type { Metadata } from "next";
import { queryAlertEvents } from "@/lib/alerts";
import type { AlertFilter } from "@/lib/alerts";
import { ensureUserEmail } from "@/lib/preferences";
import { getViewer } from "@/lib/viewer";
import { AppHeader } from "@/components/AppHeader";
import { AlertsPanel } from "@/components/AlertsPanel";
import { AuthButton } from "@/components/AuthButton";
import { Icon } from "@/components/Icons";
import { SiteFooter } from "@/components/SiteFooter";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Alerts",
  description: "Your target-price and automatic low-price alerts on genuine observed prices."
};

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function firstParam(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

function parseFilter(value: string): AlertFilter {
  if (value === "unread" || value === "target" || value === "auto") return value;
  return "all";
}

export default async function AlertsPage({ searchParams }: Props) {
  const viewer = await getViewer();
  const params = await searchParams;
  const filter = parseFilter(firstParam(params.filter));
  const page = Math.max(1, Number.parseInt(firstParam(params.page) || "1", 10) || 1);
  const limit = 20;

  let alerts: Awaited<ReturnType<typeof queryAlertEvents>>["alerts"] = [];
  let total = 0;
  let unreadCount = 0;
  let failed = false;

  if (viewer.signedIn && viewer.userId) {
    await ensureUserEmail(viewer.userId, viewer.session?.user?.email);
    try {
      const result = await queryAlertEvents(viewer.userId, { filter, page, limit });
      alerts = result.alerts;
      total = result.total;
      unreadCount = result.unreadCount;
    } catch {
      failed = true;
    }
  }

  return (
    <>
      <AppHeader />
      <main className="shell alerts-page" id="main-content" tabIndex={-1}>
        <div className="alerts-page-head">
          <div>
            <p className="eyebrow">Inbox</p>
            <h1>Alerts</h1>
            <p className="workspace-sub">
              Target-price and automatic low-price alerts fire only when a genuine scan observes the
              price. Email reminders go to your account email — manage them in{" "}
              <Link href="/settings#notifications">Settings</Link>.
            </p>
          </div>
        </div>

        {!viewer.signedIn ? (
          <div className="empty-state">
            <div className="empty-icon"><Icon name="bell" size={21} /></div>
            <strong>Sign in to see your alerts.</strong>
            <p>
              Alerts are tied to your account so they can appear here and reach you by email or push
              when you enable them. Your browser watchlist can be moved over after signing in.
            </p>
            <div className="empty-actions">
              <AuthButton session={null} />
              <Link className="button button-secondary" href="/watchlist">Back to watchlist</Link>
            </div>
          </div>
        ) : failed ? (
          <div className="service-notice" role="status">
            <Icon name="globe" size={15} />
            <span>We couldn&apos;t load your alerts right now. Please refresh in a moment.</span>
          </div>
        ) : (
          <AlertsPanel
            initialAlerts={alerts}
            initialTotal={total}
            initialUnreadCount={unreadCount}
            initialHasMore={page * limit < total}
            initialFilter={filter}
            initialPage={page}
          />
        )}
      </main>
      <SiteFooter />
    </>
  );
}
