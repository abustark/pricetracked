import Link from "next/link";
import type { Metadata } from "next";
import { AppHeader } from "@/components/AppHeader";
import { SiteFooter } from "@/components/SiteFooter";

export const metadata: Metadata = {
  title: "Privacy",
  description: "What PriceTracked stores, in plain terms."
};

export default function PrivacyPage() {
  return (
    <>
      <AppHeader />
      <main className="shell" id="main-content" tabIndex={-1}>
        <article className="legal-page">
          <p className="eyebrow">Legal</p>
          <h1>Privacy</h1>
          <p className="legal-updated">Last updated 27 December 2026</p>

          <p className="legal-lead">What we store, in plain terms — no hidden fine print.</p>

          <h2>What we store</h2>
          <ul>
            <li>
              <strong>Google sign-in:</strong> your account ID, name, email and photo — to attach
              your watchlist to your account and, when email reminders are on, to email you
              low-price and target alerts.
            </li>
            <li>
              <strong>Your watchlist:</strong> the links, observed prices, alert targets and alert
              (and email-delivery) history you add, so they sync across your devices.
            </li>
            <li>
              <strong>Alert email:</strong> the Google account email you sign in with is stored with
              your alert preference so scheduled scans can email you when a tracked price drops low.
              Turn email reminders off in Settings at any time.
            </li>
            <li>
              <strong>Guest watchlists:</strong> kept in this browser until you sign in and claim
              them.
            </li>
            <li>
              <strong>Web push subscriptions:</strong> stored only if you explicitly enable browser
              push notifications in Settings. The browser endpoint and keys are used to deliver
              alerts to that device and removed when you turn push off or delete your account.
            </li>
            <li>
              <strong>Public share links:</strong> if you create a share link, the product title,
              observed price history and a generated preview card are publicly readable to anyone
              with that link. Owner/account details and alerts are never included, and revoking the
              link makes it return 404.
            </li>
            <li>
              <strong>Appearance preferences:</strong> your theme (light, dark or system) and glass
              intensity are saved in this browser&apos;s local storage on your device.
            </li>
          </ul>

          <h2>What we don&apos;t do</h2>
          <ul>
            <li>No selling personal data to advertisers.</li>
            <li>No tracking cookies beyond Google sign-in.</li>
            <li>No payment data — PriceTracked doesn&apos;t process payments.</li>
            <li>No synthetic price history — only observations from genuine scans.</li>
          </ul>

          <h2>Price data</h2>
          <p>
            Snapshots of public product pages — informational only. Confirm the final price at the
            store before buying.
          </p>

          <h2>Your choices</h2>
          <p>
            Turn email or push alerts off in <Link href="/settings#notifications">Settings</Link>,
            export a JSON copy of your watchlist and observed history, or permanently delete your
            account data from <Link href="/settings#data">Settings → Data</Link>. Deleting account
            data removes your products, observations, alerts, share links, push subscriptions,
            preferences and account record.
          </p>
        </article>
      </main>
      <SiteFooter />
    </>
  );
}
