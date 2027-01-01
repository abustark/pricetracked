import { NextRequest, NextResponse } from "next/server";
import { OAuth2Client, type TokenPayload } from "google-auth-library";
import { encode } from "next-auth/jwt";
import { verifyAuthState } from "@/lib/auth-state";
import { isGuestId } from "@/lib/guest";
import {
  CLAIM_STATUS_COOKIE,
  GUEST_COOKIE,
  setClaimPendingCookie
} from "@/lib/viewer";

/**
 * Google sign-in session endpoint.
 *
 * Accepts either:
 * - a FedCM / Google Identity Services ID token credential (verified directly
 *   against Google's keys, bound to the single-use server sign-in state used
 *   as the OIDC nonce), or
 * - an authorization code returned to /auth/google/callback by the same-tab
 *   fallback, exchanged server-to-server.
 *
 * In both cases it mints the exact NextAuth-compatible JWT session cookie the
 * standard OAuth flow issued, so `auth()`, `getViewer()` and existing
 * sessions/watchlists keep working unchanged.
 */

const SESSION_MAX_AGE = 30 * 24 * 60 * 60; // matches Auth.js default
const POPUP_REDIRECT_PATH = "/auth/google/callback";

/**
 * Google's FedCM / Identity Services credential can arrive either as a raw
 * ID-token JWT or as the provider's JSON envelope
 * `{"iss":"https://accounts.google.com","id_token":"...","authuser":"0"}`.
 * Normalize both shapes to the actual JWT before verification.
 */
function normalizeIdToken(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed.startsWith("{")) return trimmed;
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
    // Not JSON - fall through and let verification reject it.
  }
  return trimmed;
}

function resolveAuthSecret(): string {
  const secret =
    process.env.AUTH_SECRET ||
    (process.env.NODE_ENV === "production" ? undefined : "pricetracked-local-development-secret");
  if (!secret) throw new Error("AUTH_SECRET is not configured.");
  return secret;
}

/**
 * Mirror Auth.js's cookie naming: `defaultCookies(useSecureCookies)` with
 * `useSecureCookies = url.protocol === "https:"` (init.ts). The cookie name
 * doubles as the HKDF salt for JWT encryption — it must match exactly or
 * `auth()` will not decode the cookie we set.
 */
function resolveSessionCookie(): { name: string; secure: boolean } {
  let secure = process.env.NODE_ENV === "production";
  const authUrl = process.env.AUTH_URL;
  if (authUrl) {
    try {
      secure = new URL(authUrl).protocol === "https:";
    } catch {
      // keep the NODE_ENV-derived default
    }
  }
  return {
    name: secure ? "__Secure-authjs.session-token" : "authjs.session-token",
    secure
  };
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      code?: string;
      state?: string;
      codeVerifier?: string;
      credential?: string;
      idToken?: string;
    };
    const rawCredential = body?.credential || body?.idToken;
    const credential = rawCredential ? normalizeIdToken(rawCredential) : rawCredential;
    const code = body?.code;
    if (!code && !credential) {
      return NextResponse.json({ error: "missing code or credential" }, { status: 400 });
    }

    // Every sign-in exchange must be bound to a server-issued, unexpired,
    // single-use sign-in state - this is what makes it a continuation of the
    // initiating browser transaction.
    if (!body?.state || !verifyAuthState(body.state).valid) {
      return NextResponse.json({ error: "invalid or expired sign-in state" }, { status: 400 });
    }

    const clientId = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
    if (!clientId || !clientSecret) {
      return NextResponse.json({ error: "sign-in is not configured" }, { status: 503 });
    }

    let payload: TokenPayload | undefined;

    if (credential) {
      // Native FedCM / Google Identity Services credential: verify signature,
      // issuer, expiry, audience and the nonce we bound to the sign-in state.
      const client = new OAuth2Client(clientId);
      const ticket = await client.verifyIdToken({ idToken: credential, audience: clientId });
      payload = ticket.getPayload();
      if (payload?.nonce && payload.nonce !== body.state) {
        return NextResponse.json({ error: "invalid token nonce" }, { status: 401 });
      }
    } else {
      // redirect_uri must byte-match the one sent in the authorization request
      // (the client built it from window.location.origin on this same origin).
      const redirectUri = `${new URL(req.url).origin}${POPUP_REDIRECT_PATH}`;

      // Server-to-server code exchange (client_secret stays on the server).
      // PKCE verifier is forwarded when the client used the S256 challenge.
      const client = new OAuth2Client(clientId, clientSecret, redirectUri);
      const { tokens } = await client.getToken({
        code: code as string,
        ...(body.codeVerifier ? { codeVerifier: body.codeVerifier } : {})
      });
      if (!tokens.id_token) {
        return NextResponse.json({ error: "no id_token in exchange" }, { status: 401 });
      }

      // One verification: signature, issuer, expiry, audience.
      const ticket = await client.verifyIdToken({ idToken: tokens.id_token, audience: clientId });
      payload = ticket.getPayload();
    }

    if (!payload?.sub || !payload.email) {
      return NextResponse.json({ error: "invalid token" }, { status: 401 });
    }

    // Same default token shape Auth.js builds on OAuth sign-in
    // ({ name, email, picture, sub: user.id }) — for Google user.id ===
    // profile.sub, so identity and existing watchlists carry over unchanged.
    const token = {
      name: payload.name ?? null,
      email: payload.email,
      picture: payload.picture ?? null,
      sub: payload.sub
    };

    const cookie = resolveSessionCookie();
    const encoded = await encode({
      token,
      secret: resolveAuthSecret(),
      salt: cookie.name,
      maxAge: SESSION_MAX_AGE
    });

    const response = NextResponse.json({ ok: true });
    response.cookies.set(cookie.name, encoded, {
      httpOnly: true,
      sameSite: "lax",
      secure: cookie.secure,
      path: "/",
      maxAge: SESSION_MAX_AGE
    });
    // Signal the guest-to-account watchlist claim transition: a guest cookie
    // exists and no claim has been recorded yet. The claim itself runs later,
    // from POST /api/claim, never during reads.
    const requestCookies = req.cookies;
    if (
      isGuestId(requestCookies.get(GUEST_COOKIE)?.value) &&
      !requestCookies.get(CLAIM_STATUS_COOKIE)?.value
    ) {
      setClaimPendingCookie(response);
    }
    return response;
  } catch (error) {
    console.warn(
      "[auth/google] sign-in rejected:",
      error instanceof Error ? error.message : error
    );
    return NextResponse.json({ error: "invalid code" }, { status: 401 });
  }
}
