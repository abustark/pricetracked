import Link from "next/link";
import type { Metadata } from "next";
import { getViewer } from "@/lib/viewer";
import { AuthButton } from "@/components/AuthButton";
import { BackButton } from "@/components/BackButton";
import { SettingsPanel } from "@/components/SettingsPanel";
import { SiteFooter } from "@/components/SiteFooter";
import { ThemeToggle } from "@/components/ThemeToggle";
import { LogoMark } from "@/components/Icons";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Settings - PriceTracked",
  description: "Appearance and account settings for PriceTracked."
};

export default async function SettingsPage() {
  const viewer = await getViewer();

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
        <p>Choose how PriceTracked looks and manage your Google account connection.</p>
      </article>

      <SettingsPanel session={viewer.session} signedIn={viewer.signedIn} />

      <SiteFooter />
    </main>
  );
}
