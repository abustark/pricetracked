import Link from "next/link";
import type { Metadata } from "next";
import { loadAlertEvents } from "@/lib/alerts";
import { ensureUserEmail } from "@/lib/preferences";
import { getViewer } from "@/lib/viewer";
import type { AlertEventView } from "@/lib/types";
import { AlertsPanel } from "@/components/AlertsPanel";
import { AuthButton } from "@/components/AuthButton";
import { BackButton } from "@/components/BackButton";
import { SiteFooter } from "@/components/SiteFooter";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Icon, LogoMark } from "@/components/Icons";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Alerts - PriceTracked",
  description: "Your target-price and automatic low-price alerts on genuine observed prices."
};

export default async function AlertsPage() {
  const viewer = await getViewer();

  let alerts: AlertEventView[] = [];
  let failed = false;
  if (viewer.signedIn && viewer.userId) {
    await ensureUserEmail(viewer.userId, viewer.session?.user?.email);
    try {
      alerts = await loadAlertEvents(viewer.userId, 50);
    } catch {
      failed = true;
    }
  }

  return (
    <main className="shell" id="main-content">
      <BackButton />
      <header className="topbar">
        <Link className="brand" href="/" aria-label="PriceTracked home">
          <LogoMark />
          <span>PriceTracked</span>
        </Link>
        <nav className="main-nav" aria-label="Main navigation">
          <Link href="/how-it-works">How it works</Link>
          <Link href="/#watchlist">Watchlist</Link>
          <Link href="/settings">Settings</Link>
        </nav>
        <div className="top-actions">
          <AuthButton session={viewer.session} />
          <ThemeToggle />
        </div>
      </header>

      <article className="legal-page">
        <p className="eyebrow">Alerts</p>
        <h1>Alerts</h1>
        <p>
          Target-price and automatic low-price alerts fire only when a genuine scan observes the
          price (never from estimated or synthetic history). Email reminders go to your Google
          account email by default — turn them on or off in <Link href="/settings">Settings</Link>.
        </p>
      </article>

      {!viewer.signedIn ? (
        <div className="guest-sync-banner" role="status">
          <Icon name="bell" size={15} />
          <span>Sign in to see your alerts. Use the Google sign-in button in the top bar.</span>
        </div>
      ) : failed ? (
        <div className="service-notice" role="status">
          <Icon name="globe" size={15} />
          <span>We couldn&apos;t load your alerts right now. Please refresh in a moment.</span>
        </div>
      ) : alerts.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon"><Icon name="bell" size={21} /></div>
          <strong>No alerts yet.</strong>
          <p>
            Set a target price, or wait for a genuine drop well below a product&apos;s normal
            tracked price — alerts will appear here.
          </p>
          <Link className="text-link" href="/#watchlist">Go to your watchlist ↑</Link>
        </div>
      ) : (
        <AlertsPanel initialAlerts={alerts} />
      )}

      <SiteFooter />
    </main>
  );
}
