"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

const PKCE_STORAGE_PREFIX = "pricetracked-google-pkce:";

/**
 * Same-tab fallback landing page for the Google OAuth code flow. Completes
 * the exchange itself (including the PKCE verifier stored before the
 * redirect) and sends the user back to the current PriceTracked site.
 */
function CallbackHandler() {
  const params = useSearchParams();
  const code = params.get("code");
  const state = params.get("state");
  const googleError = params.get("error");
  const [status, setStatus] = useState<"working" | "failed">(code ? "working" : "failed");

  useEffect(() => {
    if (googleError || !code) {
      setStatus("failed");
      return;
    }

    let codeVerifier: string | undefined;
    if (state) {
      const key = `${PKCE_STORAGE_PREFIX}${state}`;
      try {
        codeVerifier = window.sessionStorage.getItem(key) ?? undefined;
        window.sessionStorage.removeItem(key);
      } catch {
        // Ignore storage restrictions.
      }
    }

    fetch("/api/auth/google", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, state, ...(codeVerifier ? { codeVerifier } : {}) }),
      credentials: "include"
    })
      .then((res) => {
        if (res.ok) {
          window.location.replace("/");
        } else {
          setStatus("failed");
        }
      })
      .catch(() => setStatus("failed"));
  }, [code, state, googleError]);

  if (status === "failed") {
    return (
      <main className="shell" id="main-content">
        <section className="notfound">
          <p className="notfound-code">Google sign-in</p>
          <h1>Sign-in cancelled.</h1>
          <p>Google didn&apos;t hand back an authorization code. Try again whenever you like.</p>
          <Link className="button" href="/">
            Back to home
          </Link>
        </section>
      </main>
    );
  }

  return (
    <main className="shell" id="main-content">
      <section className="notfound">
        <p className="notfound-code">Google sign-in</p>
        <h1>Completing sign-in.</h1>
        <p>Hang tight - taking you back to PriceTracked.</p>
      </section>
    </main>
  );
}

export default function GoogleAuthCallbackPage() {
  return (
    <Suspense
      fallback={
        <main className="shell" id="main-content">
          <section className="notfound">
            <p className="notfound-code">Google sign-in</p>
            <h1>Completing sign-in.</h1>
          </section>
        </main>
      }
    >
      <CallbackHandler />
    </Suspense>
  );
}
