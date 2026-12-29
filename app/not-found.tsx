import Link from "next/link";
import { AppHeader } from "@/components/AppHeader";
import { Icon } from "@/components/Icons";
import { SiteFooter } from "@/components/SiteFooter";

export default function NotFound() {
  return (
    <>
      <AppHeader />
      <main className="shell" id="main-content" tabIndex={-1}>
        <section className="notfound" aria-labelledby="notfound-title">
          <p className="notfound-code">Error 404 · lost trail</p>
          <h1 id="notfound-title">This trail went cold.</h1>
          <p>
            The page you&apos;re after doesn&apos;t exist, moved, or dropped off the chart. Head back
            home and keep tracking — or paste a product link to start a fresh trail.
          </p>
          <div className="notfound-actions">
            <Link className="button button-primary" href="/?add=1">
              <Icon name="plus" size={15} /> Paste a product link
            </Link>
            <Link className="button button-secondary" href="/watchlist">
              Back to watchlist
            </Link>
          </div>
          <nav className="notfound-links" aria-label="Helpful links">
            <Link href="/how-it-works">How it works</Link>
            <Link href="/how-it-works#price-math">Price math</Link>
            <Link href="/settings">Settings</Link>
            <Link href="/alerts">Alerts</Link>
          </nav>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
