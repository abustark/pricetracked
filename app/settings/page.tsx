import type { Metadata } from "next";
import { getLowDropPercent } from "@/lib/deal-alerts";
import { isEmailConfigured } from "@/lib/email";
import { getPushPublicKey, isPushConfigured } from "@/lib/push";
import { ensureUserEmail, getUserEmailPreferences } from "@/lib/preferences";
import { getViewer } from "@/lib/viewer";
import { AccountDataPanel } from "@/components/AccountDataPanel";
import { AppHeader } from "@/components/AppHeader";
import { AuthButton } from "@/components/AuthButton";
import { PushSettings } from "@/components/PushSettings";
import { SettingsPanel } from "@/components/SettingsPanel";
import { SiteFooter } from "@/components/SiteFooter";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Settings",
  description: "Appearance, notification, account and data settings for PriceTracked."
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
    <>
      <AppHeader />
      <main className="shell settings-page" id="main-content" tabIndex={-1}>
        <header className="settings-head">
          <p className="eyebrow">Preferences</p>
          <h1>Settings</h1>
          <p>
            Choose how PriceTracked looks, manage notification delivery, your Google connection and
            the data tied to your account.
          </p>
        </header>

        <nav className="settings-subnav" aria-label="Settings sections">
          <a href="#appearance">Appearance</a>
          <a href="#notifications">Notifications</a>
          <a href="#account">Account</a>
          <a href="#data">Data</a>
        </nav>

        <div className="settings-grid">
          <SettingsPanel
            session={viewer.session}
            signedIn={viewer.signedIn}
            initialEmailAlertsEnabled={emailAlertsEnabled}
            initialEmail={email}
            dropPercent={getLowDropPercent()}
            emailDeliveryConfigured={isEmailConfigured()}
            signInAction={<AuthButton session={null} />}
          />

          <PushSettings
            signedIn={viewer.signedIn && Boolean(viewer.userId)}
            configured={isPushConfigured()}
            publicKey={getPushPublicKey()}
          />

          <AccountDataPanel signedIn={viewer.signedIn} />
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
