import Link from "next/link";
import type { Metadata } from "next";
import { getLowDropPercent } from "@/lib/deal-alerts";
import { isEmailConfigured } from "@/lib/email";
import { ensureUserEmail, getUserEmailPreferences } from "@/lib/preferences";
import { getViewer } from "@/lib/viewer";
import { AuthButton } from "@/components/AuthButton";
import { BackButton } from "@/components/BackButton";
import { SettingsPanel } from "@/components/SettingsPanel";
import { PushSettings } from "@/components/PushSettings";
import { getPushPublicKey, isPushConfigured } from "@/lib/push";
import { SiteFooter } from "@/components/SiteFooter";
import { ThemeToggle } from "@/components/ThemeToggle";
import { LogoMark } from "@/components/Icons";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Settings - PriceTracked",
  description: "Appearance, account and email reminder settings for PriceTracked."
};

export default async function SettingsPage() {
  const viewer = await getViewer();

  let emailAlertsEnabled = true;
  let email: string | undefined = viewer.session?.user?.email || undefined;
  if (viewer.signedIn && viewer.userId) {
    await ensureUserEmail(viewer.userId, viewer.session?.user?.email);
    try {
      const preferences = await getUserEmailPreferences(viewer.userId);
      emailAlertsEnabled = preferences.emailAlertsEnabled;
      email = preferences.email || email;
    } catch {
      // Keep defaults if preferences cannot be read right now.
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
          <Link href="/alerts">Alerts</Link>
        </nav>
        <div className="top-actions">
          <AuthButton session={viewer.session} />
          <ThemeToggle />
        </div>
      </header>

      <article className="legal-page">
        <p className="eyebrow">Preferences</p>
        <h1>Settings</h1>
        <p>
          Choose how PriceTracked looks, manage your Google account connection and control email
          reminders.
        </p>
      </article>

      <SettingsPanel
        session={viewer.session}
        signedIn={viewer.signedIn}
        initialEmailAlertsEnabled={emailAlertsEnabled}
        initialEmail={email}
        dropPercent={getLowDropPercent()}
        emailDeliveryConfigured={isEmailConfigured()}
      />

      <PushSettings
        signedIn={viewer.signedIn && Boolean(viewer.userId)}
        configured={isPushConfigured()}
        publicKey={getPushPublicKey()}
      />

      <SiteFooter />
    </main>
  );
}
