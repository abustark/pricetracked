import Link from "next/link";
import { countUnreadAlerts } from "@/lib/alerts";
import { ensureUserEmail } from "@/lib/preferences";
import { getViewer } from "@/lib/viewer";
import { queryWatchlist, watchlistSummary } from "@/lib/watchlist";
import type { ProductWithInsight } from "@/lib/watchlist";
import { AppHeader } from "@/components/AppHeader";
import { ClaimWatchlist } from "@/components/ClaimWatchlist";
import { Icon } from "@/components/Icons";
import { QuickAddSheet } from "@/components/QuickAddSheet";
import { SiteFooter } from "@/components/SiteFooter";
import { TrackForm } from "@/components/TrackForm";
import { WatchlistTable } from "@/components/WatchlistTable";
import type { WatchlistProduct } from "@/components/WatchlistTable";

export const dynamic = "force-dynamic";

const HOME_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "PriceTracked",
  url: "https://pricetracked.vercel.app",
  applicationCategory: "ShoppingApplication",
  operatingSystem: "Web",
  description:
    "Observed price history for online shopping. Track genuine price observations across stores, set target alerts and see real drops.",
  publisher: {
    "@type": "Organization",
    name: "PriceTracked",
    url: "https://pricetracked.vercel.app"
  },
  offers: { "@type": "Offer", price: "0", priceCurrency: "INR" }
};

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function firstParam(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

export default async function Home({ searchParams }: Props) {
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
                      : `${summary.tracking} tracked · ${summary.realDrops} real ${summary.realDrops === 1 ? "drop" : "drops"} · ${summary.reached} at target`}
                  </p>
                </div>
                <QuickAddSheet signedIn={signedIn} label="Add a product" />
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
          <SignedOutLanding />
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

function SignedOutLanding() {
  return (
    <>
      <section className="hero hero-grid">
        <div className="hero-copy-block">
          <div className="hero-kicker">
            <span className="kicker-dot" aria-hidden="true" />
            Observed price history · daily recheck
          </div>
          <h1>
            Track prices <em>before you buy.</em>
          </h1>
          <p className="hero-copy">
            Paste a product link to see its observed price trail, set a target, and get alerted when
            the price you want actually shows up.
          </p>
          <div className="hero-chips">
            <span className="hero-chip"><Icon name="check" size={14} /> Genuine observations only</span>
            <span className="hero-chip"><Icon name="tag" size={14} /> MRP shown as reference only</span>
            <span className="hero-chip"><Icon name="clock" size={14} /> Rechecked daily</span>
          </div>
        </div>

        <div className="hero-visual">
          <div className="hero-tracker-card">
            <div className="tracker-card-heading">
              <div className="tracker-card-icon"><Icon name="spark" size={19} /></div>
              <div>
                <p className="eyebrow">Add a product</p>
                <h2>Paste a product link</h2>
                <p className="tracker-card-description">Start with any public product page.</p>
              </div>
            </div>
            <TrackForm signedIn={false} />
            <details className="sample-preview">
              <summary>See how a sample history looks</summary>
              <div className="sample-preview-body">
                <svg
                  className="sample-preview-chart"
                  viewBox="0 0 360 64"
                  fill="none"
                  role="img"
                  aria-label="Abstract sample price trail illustration"
                >
                  <path d="M4 46 C 42 40, 66 52, 102 48 S 168 32, 204 38 S 272 22, 300 30 S 338 40, 356 36" stroke="var(--line-strong)" strokeWidth="1.5" strokeDasharray="4 6" />
                  <path d="M4 38 C 42 30, 66 44, 102 40 S 168 22, 204 26 S 272 12, 300 20 S 338 30, 356 26" stroke="var(--accent)" strokeWidth="3" strokeLinecap="round" />
                  <circle cx="356" cy="26" r="4" fill="var(--accent)" />
                </svg>
                <ul className="sample-preview-list">
                  <li><span>Sample shape</span><strong>Usual range</strong></li>
                  <li><span>Sample shape</span><strong>Lower dip</strong></li>
                  <li><span>Sample shape</span><strong>Target recheck</strong></li>
                </ul>
                <p className="muted">
                  Illustrative only — these are not real products or live prices. Your first
                  snapshot is saved from the real page you paste.
                </p>
              </div>
            </details>
            <p className="tracker-card-foot">
              <Icon name="globe" size={15} /> Amazon · Flipkart · Myntra · AJIO · more
            </p>
          </div>
        </div>
      </section>

      <section className="landing-section" aria-labelledby="observed-history-title">
        <div className="history-showcase">
          <div className="history-copy">
            <div className="section-label"><span className="section-label-line" /> Honest by design</div>
            <h2 id="observed-history-title">A price trail built only from what we observe.</h2>
            <p>
              Every point comes from a successful direct or proxy scan of the product page. No
              invented history, no synthetic points, and no pretending a retailer MRP is a real
              drop.
            </p>
            <div>
              <Link className="text-link" href="/how-it-works#price-math">
                Read how the price math works <Icon name="arrow" size={14} />
              </Link>
            </div>
          </div>
          <figure className="history-illustration">
            <svg viewBox="0 0 440 190" fill="none" role="img" aria-label="Abstract observed-history illustration">
              <g className="history-illustration-grid">
                <line x1="8" y1="44" x2="432" y2="44" />
                <line x1="8" y1="96" x2="432" y2="96" />
                <line x1="8" y1="148" x2="432" y2="148" />
              </g>
              <path
                className="history-illustration-fill"
                d="M10 102 C 54 94, 76 118, 122 112 S 188 88, 230 98 S 302 72, 336 84 S 394 108, 430 100 L 430 168 L 10 168 Z"
              />
              <path
                className="history-illustration-line"
                pathLength={1}
                d="M10 102 C 54 94, 76 118, 122 112 S 188 88, 230 98 S 302 72, 336 84 S 394 108, 430 100"
              />
              <circle className="history-illustration-dot" cx="230" cy="98" r="4.5" />
              <circle className="history-illustration-dot" cx="336" cy="84" r="4.5" />
              <circle className="history-illustration-dot" cx="430" cy="100" r="5" />
            </svg>
            <figcaption className="history-illustration-caption">
              Illustration — not real price data
            </figcaption>
          </figure>
        </div>
      </section>

      <section className="landing-section" aria-label="What makes the data trustworthy">
        <div className="trust-grid">
          <article className="trust-card">
            <span className="trust-icon"><Icon name="check" size={18} /></span>
            <h3>Only genuine observations</h3>
            <p>Each history point is a real direct or proxy scan of the page, stored with its source and time.</p>
          </article>
          <article className="trust-card">
            <span className="trust-icon"><Icon name="tag" size={18} /></span>
            <h3>MRP is reference only</h3>
            <p>Retailer MRP is shown for context, never counted as a drop. Real dips are measured against your observed history.</p>
          </article>
          <article className="trust-card">
            <span className="trust-icon"><Icon name="bell" size={18} /></span>
            <h3>Daily recheck, honest alerts</h3>
            <p>We recheck once a day and alert on a target hit or a real drop. Email and push only when you turn them on.</p>
          </article>
        </div>
      </section>

      <section className="landing-section" aria-labelledby="home-steps-title">
        <div className="section-heading section-heading-wide">
          <div>
            <div className="section-label"><span className="section-label-line" /> How it works</div>
            <h2 id="home-steps-title">Three steps. No guesswork.</h2>
          </div>
          <Link className="text-link" href="/how-it-works">
            Full guide <Icon name="arrow" size={14} />
          </Link>
        </div>
        <ol className="steps">
          <li className="step">
            <span className="step-num">STEP 01</span>
            <span className="step-icon"><Icon name="link" size={18} /></span>
            <strong>Paste the product link</strong>
            <p>We detect the store and read the public product page.</p>
          </li>
          <li className="step">
            <span className="step-num">STEP 02</span>
            <span className="step-icon"><Icon name="spark" size={18} /></span>
            <strong>Save the first snapshot</strong>
            <p>One observed price starts the trail. Set a target whenever you are ready.</p>
          </li>
          <li className="step">
            <span className="step-num">STEP 03</span>
            <span className="step-icon"><Icon name="bell" size={18} /></span>
            <strong>Recheck daily and alert</strong>
            <p>See real drops against the usual price and get alerted at your target.</p>
          </li>
        </ol>
      </section>

      <section className="landing-section" aria-label="Next step">
        <div className="cta-band">
          <div>
            <h2>See the trail before the next purchase.</h2>
            <p>Paste a link above, or read the honest details of how tracking and alerts work.</p>
          </div>
          <div className="cta-actions">
            <Link className="button button-primary" href="/#main-content">
              Track a product <Icon name="arrow" size={15} />
            </Link>
            <Link className="button button-secondary" href="/how-it-works">
              How it works
            </Link>
          </div>
        </div>
      </section>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(HOME_JSON_LD) }}
      />
    </>
  );
}
