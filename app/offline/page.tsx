import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Offline",
  description: "PriceTracked needs a connection to show live observed prices.",
  robots: { index: false, follow: false }
};

export const dynamic = "force-static";

export default function OfflinePage() {
  return (
    <main className="shell" id="main-content" tabIndex={-1}>
      <section className="notfound" aria-labelledby="offline-title">
        <p className="notfound-code">Offline</p>
        <h1 id="offline-title">You&apos;re offline.</h1>
        <p>
          PriceTracked doesn&apos;t show cached or stale watchlist prices as if they were live.
          Reconnect to load fresh observed prices and alerts.
        </p>
        <div className="notfound-actions">
          <Link className="button button-primary" href="/">
            Try again
          </Link>
        </div>
        <p className="support-line">
          Already-installed app? The shell opened from your device; live prices return with your
          connection.
        </p>
      </section>
    </main>
  );
}
