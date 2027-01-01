import Link from "next/link";
import type { Metadata } from "next";
import { countUnreadAlerts } from "@/lib/alerts";
import { ensureUserEmail } from "@/lib/preferences";
import { getViewer } from "@/lib/viewer";
import { queryWatchlist, watchlistSummary } from "@/lib/watchlist";
import type { ProductWithInsight } from "@/lib/watchlist";
import { AppHeader } from "@/components/AppHeader";
import { ClaimWatchlist } from "@/components/ClaimWatchlist";
import { Icon } from "@/components/Icons";
import { QuickAddTrigger } from "@/components/QuickAddSheet";
import { SiteFooter } from "@/components/SiteFooter";
import { WatchlistTable } from "@/components/WatchlistTable";
import type { WatchlistProduct } from "@/components/WatchlistTable";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Watchlist",
  description: "Your tracked products and their genuine observed price history."
};

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function firstParam(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

export default async function WatchlistPage({ searchParams }: Props) {
  const viewer = await getViewer();
  const signedIn = viewer.signedIn;
  const userId = viewer.userId;
  const params = await searchParams;
  const page = Math.max(1, Number.parseInt(firstParam(params.page) || "1", 10) || 1);
  const query = {
    q: firstParam(params.q),
    store: firstParam(params.store),
    status: firstParam(params.status),
    sort: firstParam(params.sort) || "latest",
    page,
    limit: 20
  };

  // Keep the stored account email fresh so cron scans can email alerts even
  // for signed-in users who only browse the watchlist.
  if (signedIn && userId) {
    await ensureUserEmail(userId, viewer.session?.user?.email);
  }

  let products: WatchlistProduct[] = [];
  let total = 0;
  let stores: string[] = [];
  let summary = { tracking: 0, reached: 0, attention: 0, realDrops: 0 };
  let unreadAlerts = 0;
  let failed = false;

  if (userId) {
    try {
      const tasks: [
        ReturnType<typeof watchlistSummary>,
        ReturnType<typeof queryWatchlist>,
        Promise<number>
      ] = [
        watchlistSummary(userId),
        queryWatchlist(userId, query),
        signedIn ? countUnreadAlerts(userId).catch(() => 0) : Promise.resolve(0)
      ];
      const [summaryResult, pageResult, alertCount] = await Promise.all(tasks);
      summary = summaryResult;
      total = pageResult.total;
      stores = pageResult.stores;
      products = pageResult.products.map(serializeProduct);
      unreadAlerts = alertCount;
    } catch {
      failed = true;
    }
  }

  const showWorkspace = signedIn || summary.tracking > 0;

  return (
    <>
      <AppHeader />
      <main className="shell home-shell" id="main-content" tabIndex={-1}>
        <ClaimWatchlist pending={viewer.claimPending} claim={viewer.claim} />

        {showWorkspace ? (
          <>
            <section className="workspace-head" aria-labelledby="watchlist-title">
              <div className="workspace-title-row">
                <div>
                  <h1 id="watchlist-title">Watchlist</h1>
                  <p className="workspace-sub">
                    {summary.tracking === 0
                      ? "Track a product to start building its observed price trail."
                      : "Observed prices, real drops and targets across everything you track."}
                  </p>
                </div>
                <QuickAddTrigger label="Add a product" />
              </div>

              <div className="kpi-strip">
                <div className="kpi-tile">
                  <span className="kpi-label"><Icon name="bookmark" size={13} /> Tracked</span>
                  <span className="kpi-value">{summary.tracking}</span>
                </div>
                <div className="kpi-tile kpi-drop">
                  <span className="kpi-label"><Icon name="trend" size={13} /> Real drops</span>
                  <span className="kpi-value">{summary.realDrops}</span>
                </div>
                <div className="kpi-tile kpi-target">
                  <span className="kpi-label"><Icon name="target" size={13} /> At target</span>
                  <span className="kpi-value">{summary.reached}</span>
                </div>
                <div className="kpi-tile kpi-attention">
                  <span className="kpi-label"><Icon name="bell" size={13} /> Needs attention</span>
                  <span className="kpi-value">{summary.attention}</span>
                </div>
              </div>

              {signedIn && unreadAlerts > 0 ? (
                <div className="alerts-strip">
                  <span>{unreadAlerts} unread {unreadAlerts === 1 ? "alert" : "alerts"}</span>
                  <Link href="/alerts">View all <Icon name="arrow" size={14} /></Link>
                </div>
              ) : null}
            </section>

            <section className="watchlist-section" id="watchlist" aria-label="Your watchlist">
              {failed ? (
                <div className="service-notice" role="status">
                  <Icon name="globe" size={15} />
                  <span>
                    We couldn&apos;t load your watchlist right now. Your saved products are safe —
                    please refresh in a moment.
                  </span>
                </div>
              ) : (
                <>
                  {summary.tracking === 0 && signedIn ? (
                    <div className="onboarding-card" aria-label="Getting started">
                      <div className="onboarding-step">
                        <span className="onboarding-num">1</span>
                        <div><strong>Paste a product link</strong>Add any public product page.</div>
                      </div>
                      <div className="onboarding-step">
                        <span className="onboarding-num">2</span>
                        <div><strong>Get the first snapshot</strong>We read the page and save one observation.</div>
                      </div>
                      <div className="onboarding-step">
                        <span className="onboarding-num">3</span>
                        <div><strong>Set a target price</strong>We recheck daily and alert on real crossings.</div>
                      </div>
                      <div className="onboarding-actions">
                        <QuickAddTrigger label="Add a product" />
                      </div>
                    </div>
                  ) : null}
                  <WatchlistTable
                    initialProducts={products}
                    initialTotal={total}
                    stores={stores}
                    signedIn={signedIn}
                    summary={summary}
                    initialNow={Date.now()}
                  />
                </>
              )}
            </section>
          </>
        ) : (
          <section className="empty-state">
            <div className="empty-icon"><Icon name="bookmark" size={21} /></div>
            <strong>Your watchlist is empty.</strong>
            <p>
              Paste a product link to save its first genuine observation. From there we recheck once
              a day and show whether the price is really low against its own history.
            </p>
            <div className="empty-actions">
              <QuickAddTrigger label="Add a product" />
              <Link className="button button-secondary" href="/how-it-works">
                How it works
              </Link>
            </div>
            <p className="support-line">
              Your browser watchlist can be moved into your account after signing in.
            </p>
          </section>
        )}
      </main>
      <SiteFooter />
    </>
  );
}

function serializeProduct(product: ProductWithInsight): WatchlistProduct {
  return {
    ...product,
    _id: product._id?.toString() ?? "",
    lastScannedAt: product.lastScannedAt?.toISOString() ?? null,
    nextScanAt: product.nextScanAt?.toISOString() ?? null,
    sparkline: product.sparkline
  };
}
