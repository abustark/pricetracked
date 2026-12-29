"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Icon } from "@/components/Icons";

export default function Error({
  error,
  reset
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Error details stay in the browser console; the UI shows safe copy only.
    console.error(error);
  }, [error]);

  return (
    <main className="shell" id="main-content" tabIndex={-1}>
      <section className="notfound" role="alert" aria-labelledby="error-title">
        <p className="notfound-code">Something went wrong</p>
        <h1 id="error-title">The trail hit a bump.</h1>
        <p>
          We couldn&apos;t load this part of PriceTracked right now. Your saved watchlist and history
          are safe — try again, or head back to the watchlist.
        </p>
        <div className="notfound-actions">
          <button type="button" className="button button-primary" onClick={reset}>
            <Icon name="refresh" size={15} /> Try again
          </button>
          <Link className="button button-secondary" href="/watchlist">
            Back to watchlist
          </Link>
        </div>
      </section>
    </main>
  );
}
