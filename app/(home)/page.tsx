import Link from "next/link";
import type { Metadata } from "next";
import { getViewer } from "@/lib/viewer";
import { AppHeader } from "@/components/AppHeader";
import { Icon } from "@/components/Icons";
import { SiteFooter } from "@/components/SiteFooter";
import { TrackForm } from "@/components/TrackForm";
import { QuickAddTrigger } from "@/components/QuickAddSheet";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { absolute: "PriceTracked — buy at the right time" },
  description:
    "Paste a product link to see its genuine observed price trail, set a target, and get alerted when the price you want shows up."
};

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

export default async function Home() {
  const viewer = await getViewer();
  const signedIn = viewer.signedIn;

  return (
    <>
      <AppHeader />
      <main className="shell home-shell" id="main-content" tabIndex={-1}>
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
              <span className="hero-chip"><Icon name="tag" size={14} /> Drops vs observed history</span>
              <span className="hero-chip"><Icon name="clock" size={14} /> Rechecked daily</span>
            </div>
            {signedIn ? (
              <div className="hero-actions">
                <Link className="button button-secondary" href="/watchlist">
                  <Icon name="bookmark" size={15} /> Open your watchlist
                </Link>
              </div>
            ) : null}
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
              <TrackForm signedIn={signedIn} />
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
                synthetic history — and drops are measured against observed prices, with the
                retailer MRP kept as simple context.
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
              <h3>MRP is context, not a drop</h3>
              <p>The store&apos;s listed MRP sits beside the price for context. Real dips are measured against your observed history.</p>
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
              <QuickAddTrigger label="Track a product" />
              {signedIn ? (
                <Link className="button button-secondary" href="/watchlist">
                  Open watchlist
                </Link>
              ) : (
                <Link className="button button-secondary" href="/how-it-works">
                  How it works
                </Link>
              )}
            </div>
          </div>
        </section>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(HOME_JSON_LD) }}
        />
      </main>
      <SiteFooter />
    </>
  );
}
