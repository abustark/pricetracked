import Link from "next/link";
import type { Metadata } from "next";
import { AppHeader } from "@/components/AppHeader";
import { SiteFooter } from "@/components/SiteFooter";

export const metadata: Metadata = {
  title: "Terms",
  description: "The terms of using PriceTracked and its informational price data."
};

export default function TermsPage() {
  return (
    <>
      <AppHeader />
      <main className="shell" id="main-content" tabIndex={-1}>
        <article className="legal-page">
          <p className="eyebrow">Legal</p>
          <h1>Terms</h1>
          <p className="legal-updated">Last updated 27 December 2026</p>

          <p className="legal-lead">By using PriceTracked, you agree to these terms.</p>

          <h2>Use of the service</h2>
          <ul>
            <li>For personal price tracking of public product pages.</li>
            <li>
              No scraping, reselling or automated bulk access beyond the manual scan controls the
              app provides.
            </li>
            <li>
              You&apos;re responsible for the links you add under your account and for keeping your
              sign-in credentials secure.
            </li>
            <li>Free to use. PriceTracked doesn&apos;t process payments and has no paid plans.</li>
          </ul>

          <h2>Price data is informational</h2>
          <ul>
            <li>
              Prices are historical snapshots from genuine scans — they may be stale, incomplete or
              wrong.
            </li>
            <li>
              No guarantee of any price or discount — confirm at the store before buying. Retailer
              MRP is shown for context only, not as a measure of real drops.
            </li>
            <li>Product names and trademarks belong to their respective stores.</li>
          </ul>

          <h2>Your content</h2>
          <ul>
            <li>
              Share links you create are public read-only pages; anyone with the link can view the
              product title and observed price history. You can revoke them at any time.
            </li>
            <li>
              You can export or delete your account data from <Link href="/settings#data">Settings</Link>.
            </li>
          </ul>

          <h2>Acceptable use</h2>
          <ul>
            <li>Don&apos;t attempt to disrupt, overload or bypass rate limits on the service.</li>
            <li>Don&apos;t add links to unlawful or harmful content.</li>
          </ul>

          <h2>Availability</h2>
          <p>
            Provided as-is; may change or be discontinued without notice. We&apos;re not liable for
            decisions made on this data. Scheduled scans run once daily and may occasionally be
            delayed or fail.
          </p>

          <h2>Changes</h2>
          <p>Continued use after updates means you accept the revised terms.</p>

          <h2>Contact</h2>
          <p>
            Reach out through the project&apos;s{" "}
            <a href="https://github.com/abustark/pricetracked" target="_blank" rel="noreferrer">
              GitHub repository
            </a>
            .
          </p>
        </article>
      </main>
      <SiteFooter />
    </>
  );
}
