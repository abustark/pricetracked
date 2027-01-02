"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Styled "G Sign in" pill wired to the browser-native Google sign-in prompt.
 *
 * Tapping Sign in asks Google through the browser FedCM API, which shows the
 * native account chooser as a bottom sheet on mobile and an in-browser prompt
 * on desktop - no separate popup window or extra tab. Browsers without FedCM
 * active mode fall back to Google's One Tap prompt, then to a same-tab OAuth
 * redirect. The returned ID token is exchanged at /api/auth/google for the
 * normal PriceTracked session cookie.
 */

type Phase = "idle" | "waiting" | "saving";

type FedcmCredentialRequestOptions = CredentialRequestOptions & {
  identity?: {
    context: "signin" | "signup" | "use";
    mode: "active" | "passive";
    providers: Array<{
      configURL: string;
      clientId: string;
      fields?: string[];
      params?: Record<string, string>;
    }>;
  };
  mediation?: CredentialMediationRequirement;
};

type FedcmResult =
  | { outcome: "ok"; token: string }
  | { outcome: "aborted" }
  | { outcome: "unsupported" };

type GisPromptOutcome = "prompted" | "unavailable" | "dismissed";

const FEDCM_CONFIG_URL = "https://accounts.google.com/gsi/fedcm.json";
const GIS_SCRIPT_ID = "pricetracked-google-gis";
const GIS_SCRIPT_SRC = "https://accounts.google.com/gsi/client";
const PKCE_STORAGE_PREFIX = "pricetracked-google-pkce:";
let gisScriptPromise: Promise<void> | null = null;

/**
 * Google's FedCM / Identity Services credential can be either a raw ID-token
 * JWT or a JSON envelope (`{ iss, id_token, authuser, prompt }`). Extract the
 * actual JWT so the server verifies a clean token.
 */
function normalizeGoogleCredential(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("{")) {
    try {
      const parsed = JSON.parse(trimmed) as {
        id_token?: unknown;
        credential?: unknown;
        token?: unknown;
      };
      for (const candidate of [parsed.id_token, parsed.credential, parsed.token]) {
        if (typeof candidate === "string" && candidate.trim()) return candidate.trim();
      }
    } catch {
      // Not JSON - fall through to the trimmed string.
    }
  }
  return trimmed;
}

function loadGisScript(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (window.google?.accounts?.id) return Promise.resolve();
  if (gisScriptPromise) return gisScriptPromise;

  gisScriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.getElementById(GIS_SCRIPT_ID) as HTMLScriptElement | null;
    const onError = () => {
      gisScriptPromise = null;
      reject(new Error("Google Identity Services failed to load."));
    };

    if (existing) {
      if (existing.dataset.loaded === "1") {
        resolve();
        return;
      }
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener("error", onError, { once: true });
      return;
    }

    const script = document.createElement("script");
    script.id = GIS_SCRIPT_ID;
    script.src = GIS_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.addEventListener(
      "load",
      () => {
        script.dataset.loaded = "1";
        resolve();
      },
      { once: true }
    );
    script.addEventListener("error", onError, { once: true });
    document.head.appendChild(script);
  });

  return gisScriptPromise;
}

async function requestFedcmCredential(clientId: string, nonce: string): Promise<FedcmResult> {
  if (
    typeof window.IdentityCredential !== "function" ||
    typeof navigator?.credentials?.get !== "function"
  ) {
    return { outcome: "unsupported" };
  }

  try {
    const options: FedcmCredentialRequestOptions = {
      identity: {
        context: "signin",
        mode: "active",
        providers: [
          {
            configURL: FEDCM_CONFIG_URL,
            clientId,
            fields: ["name", "email", "picture"],
            params: {
              response_type: "id_token",
              ss_domain: window.location.origin,
              scope: "email profile openid",
              nonce
            }
          }
        ]
      },
      mediation: "required"
    };
    const credential = await navigator.credentials.get(options as CredentialRequestOptions);
    const token = (credential as unknown as { token?: string } | null)?.token;
    if (token) return { outcome: "ok", token };
    return { outcome: "aborted" };
  } catch (error) {
    const name = error instanceof Error ? error.name : "";
    if (name === "TypeError" || name === "NotSupportedError") {
      return { outcome: "unsupported" };
    }
    return { outcome: "aborted" };
  }
}

async function requestGisPrompt(
  clientId: string,
  nonce: string,
  onCredential: (token: string) => void,
  onDismissed: () => void
): Promise<GisPromptOutcome> {
  try {
    await loadGisScript();
  } catch {
    return "unavailable";
  }

  const gisId = window.google?.accounts?.id;
  if (!gisId) return "unavailable";

  try {
    gisId.initialize({
      client_id: clientId,
      callback: (response) => {
        if (response?.credential) onCredential(response.credential);
      },
      auto_select: false,
      cancel_on_tap_outside: false,
      itp_support: true,
      use_fedcm_for_prompt: true,
      context: "signin",
      nonce
    });
  } catch {
    return "unavailable";
  }

  return await new Promise<GisPromptOutcome>((resolve) => {
    let resolved = false;
    try {
      gisId.prompt((notification) => {
        if (!resolved) {
          if (notification?.isNotDisplayed?.() || notification?.isSkippedMoment?.()) {
            resolved = true;
            resolve("unavailable");
            return;
          }
          if (notification?.isDismissedMoment?.()) {
            resolved = true;
            resolve("dismissed");
            return;
          }
          resolved = true;
          resolve("prompted");
          return;
        }
        if (notification?.isDismissedMoment?.()) onDismissed();
      });
    } catch {
      resolved = true;
      resolve("unavailable");
    }
  });
}

async function redirectToOAuth(clientId: string, state: string): Promise<void> {
  const params: Record<string, string> = {
    client_id: clientId,
    redirect_uri: `${window.location.origin}/auth/google/callback`,
    response_type: "code",
    scope: "openid email profile",
    state,
    prompt: "select_account"
  };

  const pkceSupported =
    typeof crypto !== "undefined" &&
    typeof crypto.subtle !== "undefined" &&
    typeof crypto.getRandomValues === "function";

  if (pkceSupported) {
    const verifier = generateCodeVerifier();
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
    params.code_challenge = base64UrlEncode(new Uint8Array(digest));
    params.code_challenge_method = "S256";
    try {
      window.sessionStorage.setItem(`${PKCE_STORAGE_PREFIX}${state}`, verifier);
    } catch {
      // Session storage can be unavailable in private browsing modes.
    }
  }

  const authUrl =
    "https://accounts.google.com/o/oauth2/v2/auth?" + new URLSearchParams(params).toString();
  window.location.assign(authUrl);
}

export function GoogleSignInPill({ clientId }: { clientId: string }) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [status, setStatus] = useState("");
  const activeRef = useRef(true);

  useEffect(() => {
    activeRef.current = true;
    return () => {
      activeRef.current = false;
    };
  }, []);

  const reset = useCallback((message = "") => {
    if (!activeRef.current) return;
    setPhase("idle");
    setStatus(message);
  }, []);

  const finishWithCredential = useCallback(
    async (rawToken: string, state: string) => {
      if (!activeRef.current) return;
      const token = normalizeGoogleCredential(rawToken);
      if (!token) {
        reset("Google sign-in couldn't be completed. Please try again.");
        return;
      }
      setPhase("saving");
      setStatus("Signing you in.");
      try {
        const response = await fetch("/api/auth/google", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ credential: token, state }),
          credentials: "include"
        });
        if (response.ok) {
          window.location.reload();
          return;
        }
      } catch {
        // Fall through to the visible idle state.
      }
      reset("Google sign-in couldn't be completed. Please try again.");
    },
    [reset]
  );

  const beginSignIn = async () => {
    if (!clientId || phase !== "idle") return;
    setPhase("waiting");
    setStatus("Opening Google sign-in.");

    try {
      // Bind this transaction to a server-issued state token used as the
      // FedCM / OIDC nonce and verified again when the token is exchanged.
      const startResponse = await fetch("/api/auth/google/start", {
        credentials: "include",
        cache: "no-store"
      });
      if (!startResponse.ok) {
        reset("Google sign-in is unavailable right now. Please try again.");
        return;
      }
      const { state } = (await startResponse.json()) as { state?: string };
      if (!state) {
        reset("Google sign-in is unavailable right now. Please try again.");
        return;
      }

      const fedcm = await requestFedcmCredential(clientId, state);
      if (!activeRef.current) return;
      if (fedcm.outcome === "ok") {
        await finishWithCredential(fedcm.token, state);
        return;
      }
      if (fedcm.outcome === "aborted") {
        reset();
        return;
      }

      // Browser without FedCM active mode: try Google's One Tap prompt.
      const gisOutcome = await requestGisPrompt(
        clientId,
        state,
        (token) => {
          void finishWithCredential(token, state);
        },
        () => reset()
      );
      if (!activeRef.current) return;
      if (gisOutcome === "prompted") {
        setStatus("Choose a Google account in the browser prompt.");
        return;
      }
      if (gisOutcome === "dismissed") {
        reset();
        return;
      }

      // Last resort: continue in this same tab (never a separate popup window).
      setStatus("Redirecting to Google sign-in.");
      await redirectToOAuth(clientId, state);
    } catch {
      reset("Google sign-in couldn't be completed. Please try again.");
    }
  };

  return (
    <>
      <button
        className="auth-pill"
        type="button"
        onClick={beginSignIn}
        disabled={phase !== "idle"}
        aria-busy={phase !== "idle"}
        aria-label={
          phase === "idle"
            ? "Sign in with Google"
            : phase === "waiting"
              ? "Waiting for Google sign-in"
              : "Signing in with Google"
        }
        title={phase === "idle" ? undefined : status}
      >
        {phase === "idle" ? (
          <>
            <span className="google-mark" aria-hidden="true">G</span>
            <span>Sign in</span>
          </>
        ) : (
          <>
            <span className="spinner" aria-hidden="true" />
            <span>{phase === "waiting" ? "Waiting for Google…" : "Signing in…"}</span>
          </>
        )}
      </button>
      <span className="sr-only" role="status" aria-live="polite">
        {status}
      </span>
    </>
  );
}

/** PKCE code_verifier: 43-128 URL-safe characters from a CSPRNG. */
function generateCodeVerifier(): string {
  const bytes = new Uint8Array(48);
  crypto.getRandomValues(bytes);
  return base64UrlEncode(bytes);
}

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = "";
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
