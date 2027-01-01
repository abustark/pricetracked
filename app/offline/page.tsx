import type { Metadata } from "next";
import Link from "next/link";
import { LogoMark } from "@/components/Icons";
import { SiteFooter } from "@/components/SiteFooter";

export const metadata: Metadata = {
  title: "Offline",
  description: "PriceTracked needs a connection to show fresh observed prices.",
  robots: { index: false, follow: false }
};

export const dynamic = "force-static";

export default function OfflinePage() {
  return (
    <>
      <header className="site-header">
        <div className="header-island shell">
          <Link className="brand" href="/" aria-label="PriceTracked home">
            <LogoMark />
            <span>PriceTracked</span>
          </Link>
          <div className="top-actions">
            <Link className="button button-secondary quick-add-button" href="/">
              Home
            </Link>
          </div>
        </div>
      </header>
      <main className="shell" id="main-content" tabIndex={-1}>
        <section className="notfound" aria-labelledby="offline-title">
          <p className="notfound-code">Offline</p>
          <h1 id="offline-title">You&apos;re offline.</h1>
          <p>
            PriceTracked needs a connection to load fresh observed prices. Reconnect and reload to
            see current watchlist prices and alerts.
          </p>
          <div className="notfound-actions">
            <Link className="button button-primary" href="/">
              Go to home
            </Link>
          </div>
          <p className="support-line">
            Already-installed app? The shell opened from your device; fresh prices return with your
            connection.
          </p>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
