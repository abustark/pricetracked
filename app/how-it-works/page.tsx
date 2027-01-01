import Link from "next/link";
import type { Metadata } from "next";
import { AppHeader } from "@/components/AppHeader";
import { Icon } from "@/components/Icons";
import { SiteFooter } from "@/components/SiteFooter";

export const metadata: Metadata = {
  title: "How it works",
  description:
    "How PriceTracked records genuine price observations, reads real drops against observed history, and sends target and automatic low-price alerts."
};

const JSON_LD = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "PriceTracked",
  url: "https://pricetracked.vercel.app",
  applicationCategory: "ShoppingApplication",
  operatingSystem: "Web",
  description:
    "Observed price history for online shopping. Track genuine price observations across stores, set target alerts and see real drops.",
  offers: { "@type": "Offer", price: "0", priceCurrency: "INR" }
};

export default function HowItWorksPage() {
  return (
    <>
      <AppHeader />
      <main className="shell how-page" id="main-content" tabIndex={-1}>
        <article className="legal-page">
          <p className="eyebrow">Guide</p>
          <h1>How it works</h1>
          <p className="legal-lead">
            Paste a product link, let PriceTracked record genuine observations, and buy when the
            price is actually low compared with its own observed history.
          </p>
        </article>

        <div className="how-layout">
          <nav className="toc" aria-label="On this page">
            <strong>On this page</strong>
            <a href="#how">Three steps</a>
            <a href="#tracking">What we track</a>
            <a href="#price-math">Price math</a>
            <a href="#alerts">Alerts</a>
            <a href="#more">Compare, share &amp; app</a>
            <a href="#faq">FAQ</a>
          </nav>

          <div className="how-content">
            <section className="how-section" id="how" aria-labelledby="how-heading">
              <div className="how-section-title">
                <p className="eyebrow">01 · Getting started</p>
                <h2 id="how-heading">Three real steps</h2>
                <p>No account is needed to try it. Guests keep a browser watchlist; signing in syncs it.</p>
              </div>
              <ol className="steps">
                <li className="step">
                  <span className="step-num" aria-hidden="true">01</span>
                  <div className="step-icon"><Icon name="link" size={17} /></div>
                  <strong>Paste a public product link</strong>
                  <p>
                    Amazon, Flipkart, Myntra, AJIO or any supported store page. PriceTracked reads
                    the product title, image and current price.
                  </p>
                </li>
                <li className="step">
                  <span className="step-num" aria-hidden="true">02</span>
                  <div className="step-icon"><Icon name="clock" size={17} /></div>
                  <strong>We record the first snapshot</strong>
                  <p>
                    That first genuine observation becomes the start of the price trail. A manual
                    rescan is available any time (with a short cooldown).
                  </p>
                </li>
                <li className="step">
                  <span className="step-num" aria-hidden="true">03</span>
                  <div className="step-icon"><Icon name="bell" size={17} /></div>
                  <strong>Daily recheck &amp; alerts</strong>
                  <p>
                    Active products are rechecked at the once-daily scheduled scan. Set a target
                    price or rely on automatic low-price alerts based on observed history.
                  </p>
                </li>
              </ol>
              <div className="works-with">
                <span className="works-label">Works with</span>
                <span className="works-chip"><span className="store-dot amazon" aria-hidden="true" /> Amazon</span>
                <span className="works-chip"><span className="store-dot flipkart" aria-hidden="true" /> Flipkart</span>
                <span className="works-chip"><span className="store-dot myntra" aria-hidden="true" /> Myntra</span>
                <span className="works-chip"><span className="store-dot ajio" aria-hidden="true" /> AJIO</span>
                <span className="works-chip"><Icon name="globe" size={13} /> + the wider web</span>
              </div>
            </section>

            <section className="how-section" id="tracking" aria-labelledby="tracking-heading">
              <div className="how-section-title">
                <p className="eyebrow">02 · Honesty</p>
                <h2 id="tracking-heading">What we track — and what we don&apos;t</h2>
                <p>Every number on PriceTracked comes from a genuine observation we actually recorded.</p>
              </div>
              <div className="trust-grid">
                <article className="trust-card">
                  <div className="trust-icon"><Icon name="check" size={18} /></div>
                  <h3>Direct &amp; proxy scans only</h3>
                  <p>
                    Each point is a live scan (<strong>direct</strong>) or a render-proxy scan
                    (<strong>proxy</strong>). Synthetic, estimated or generated price history is
                    never created and never used in charts, stats or advice.
                  </p>
                </article>
                <article className="trust-card">
                  <div className="trust-icon"><Icon name="clock" size={18} /></div>
                  <h3>Once-daily Hobby cadence</h3>
                  <p>
                    PriceTracked runs on a daily scan schedule. A product is usually rechecked about
                    once every 24 hours; slower per-product cadences are respected. Due products are
                    scanned oldest-first so every active item gets its turn.
                  </p>
                </article>
                <article className="trust-card">
                  <div className="trust-icon"><Icon name="info" size={18} /></div>
                  <h3>What &ldquo;Needs attention&rdquo; means</h3>
                  <p>
                    A product is flagged when the last scan failed or when it has gone past its
                    cadence plus a 3-hour grace window. A normal 24–27 hour gap between daily runs
                    never flashes a warning. The last valid price stays visible until a scan
                    succeeds.
                  </p>
                </article>
              </div>
            </section>

            <section className="how-section" id="price-math" aria-labelledby="price-math-heading">
              <div className="how-section-title">
                <p className="eyebrow">03 · Price math</p>
                <h2 id="price-math-heading">Real history, not inflated MRP.</h2>
                <p>A struck-out MRP is a store&apos;s claim. A real drop is measured against what the product actually sold for in our scans.</p>
              </div>
              <div className="trust-grid">
                <article className="trust-card">
                  <div className="trust-icon"><Icon name="trend" size={18} /></div>
                  <h3>Usual price = 75th percentile</h3>
                  <p>
                    The usual tracked price is the 75th percentile (P75) of genuine observations
                    from the last 90 days once there are at least 5 observations spanning 7+ days.
                    Before that, stats honestly say &ldquo;Building history&rdquo;.
                  </p>
                </article>
                <article className="trust-card">
                  <div className="trust-icon"><Icon name="check" size={18} /></div>
                  <h3>Lowest in 90 days</h3>
                  <p>
                    The lowest genuine observation in the last 90 days is shown with when it was
                    seen. Buy advice waits for 10 observations across 14+ days and otherwise shows
                    &ldquo;Building history&rdquo; instead of guessing.
                  </p>
                </article>
                <article className="trust-card">
                  <div className="trust-icon"><Icon name="info" size={18} /></div>
                  <h3>MRP is context, not a drop</h3>
                  <p>
                    The store&apos;s listed MRP sits beside the current price for context. Real
                    drops are measured only against observed prices, and an inflated MRP is flagged
                    and ignored by the advice and alert math.
                  </p>
                </article>
              </div>
            </section>

            <section className="how-section" id="alerts" aria-labelledby="alerts-heading">
              <div className="how-section-title">
                <p className="eyebrow">04 · Alerts</p>
                <h2 id="alerts-heading">How alerts work</h2>
                <p>Alerts fire only when a genuine scan observes the price. Every alert appears in your in-app inbox.</p>
              </div>
              <div className="rules-diagram" aria-label="Alert rules">
                <div className="rule-step">
                  <span className="rule-step-num">01 · Target</span>
                  <strong>Your target price</strong>
                  <span>A scan at or below your target fires one alert per crossing episode. The target overrides automatic low-price rules.</span>
                </div>
                <div className="rule-step">
                  <span className="rule-step-num">02 · Auto-low</span>
                  <strong>20% below usual</strong>
                  <span>Automatic low-price alerts fire when a genuine scan is at least 20% below the usual observed price baseline.</span>
                </div>
                <div className="rule-step">
                  <span className="rule-step-num">03 · Re-arm</span>
                  <strong>15% re-arm floor</strong>
                  <span>After an auto-low alert, it re-arms only once the price rises back above 15% below the baseline — hysteresis, no spam.</span>
                </div>
                <div className="rule-step">
                  <span className="rule-step-num">04 · Delivery</span>
                  <strong>In-app, email, push</strong>
                  <span>Email and browser push are delivered only when configured and enabled. Guests never receive email or push, and pausing a target pauses both rules.</span>
                </div>
              </div>
            </section>

            <section className="how-section" id="more" aria-labelledby="more-heading">
              <div className="how-section-title">
                <p className="eyebrow">05 · More tools</p>
                <h2 id="more-heading">Compare, share &amp; app</h2>
              </div>
              <div className="trust-grid">
                <article className="trust-card">
                  <div className="trust-icon"><Icon name="link" size={18} /></div>
                  <h3>Compare links</h3>
                  <p>
                    Add the same product&apos;s link from another store manually. Each link is
                    scanned by the same scanner and shows its own price and delta, with no automatic
                    matching and no MRP-based discounts.
                  </p>
                </article>
                <article className="trust-card">
                  <div className="trust-icon"><Icon name="share" size={18} /></div>
                  <h3>Read-only share links</h3>
                  <p>
                    Create a public page with the observed price history and a generated preview
                    card. It never shows account details, alerts or edit access, and you can rotate
                    or revoke the link at any time.
                  </p>
                </article>
                <article className="trust-card">
                  <div className="trust-icon"><Icon name="install" size={18} /></div>
                  <h3>Install &amp; offline shell</h3>
                  <p>
                    Install PriceTracked from your browser. The app shell loads offline, but
                    personalized prices are never cached as if they were live — you always see
                    fresh server data or an honest offline notice.
                  </p>
                </article>
              </div>
            </section>

            <section className="how-section" id="faq" aria-labelledby="faq-heading">
              <div className="how-section-title">
                <p className="eyebrow">06 · FAQ</p>
                <h2 id="faq-heading">Common questions</h2>
              </div>
              <div className="faq-list">
                <details className="faq-item">
                  <summary>Do I need an account?</summary>
                  <div className="faq-body">
                    No. Guests can track products in this browser with a local watchlist. Sign in
                    with Google to sync your watchlist across devices and receive email or push
                    alerts. Guest watchlists can be moved to your account after signing in.
                  </div>
                </details>
                <details className="faq-item">
                  <summary>How often are prices checked?</summary>
                  <div className="faq-body">
                    Once per day on the deployed schedule. Manual rescans are available from a
                    product page with a short cooldown. A product may show a next-check estimate,
                    but the daily run is the source of truth.
                  </div>
                </details>
                <details className="faq-item">
                  <summary>Why does my product say &ldquo;Needs attention&rdquo;?</summary>
                  <div className="faq-body">
                    Usually a store blocked or failed the last scan, or the product has not been
                    rechecked within its cadence plus a 3-hour grace window. The last valid price
                    stays visible and the next scan retries automatically.
                  </div>
                </details>
                <details className="faq-item">
                  <summary>Why not show the MRP discount?</summary>
                  <div className="faq-body">
                    Retailer MRP can be inflated, so a struck-out price is not proof of a real
                    discount. We show MRP as context beside the price and measure drops against the
                    product&apos;s own observed price history. See{" "}
                    <a href="#price-math">Price math</a>.
                  </div>
                </details>
                <details className="faq-item">
                  <summary>Can I export or delete my data?</summary>
                  <div className="faq-body">
                    Yes. Signed-in users can export a JSON copy or delete their account data from{" "}
                    <Link href="/settings#data">Settings → Data</Link>. Deleting account data
                    removes products, observations, alerts, share links, push subscriptions and
                    preferences.
                  </div>
                </details>
              </div>
            </section>

            <section className="cta-band" aria-label="Get started">
              <div>
                <h2>See a real price trail before you buy.</h2>
                <p>Paste any supported product link and PriceTracked records the first observation.</p>
              </div>
              <div className="cta-actions">
                <Link className="button button-primary" href="/?add=1">
                  Track a product <Icon name="arrow" size={15} />
                </Link>
                <Link className="button button-secondary" href="/watchlist">
                  Open watchlist
                </Link>
              </div>
            </section>
          </div>
        </div>
      </main>
      <SiteFooter />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }}
      />
    </>
  );
}
