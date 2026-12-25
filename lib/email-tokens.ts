import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Signed tokens for one-click email unsubscribe links. The token is an HMAC
 * over the account id, so the route never needs a session and cannot be
 * forged without the server secret. The secret reuses `EMAIL_TOKEN_SECRET`
 * when set, otherwise falls back to `AUTH_SECRET` / `CRON_SECRET`.
 */
export function getEmailTokenSecret(): string | undefined {
  const secret =
    (process.env.EMAIL_TOKEN_SECRET || "").trim() ||
    (process.env.AUTH_SECRET || "").trim() ||
    (process.env.CRON_SECRET || "").trim();
  return secret || undefined;
}

function sign(userId: string, secret: string): string {
  return createHmac("sha256", secret).update(`unsubscribe:${userId}`).digest("base64url");
}

export function createUnsubscribeToken(userId: string): string | undefined {
  const secret = getEmailTokenSecret();
  if (!secret || !userId) return undefined;
  return sign(userId, secret);
}

export function verifyUnsubscribeToken(userId: string, token: string): boolean {
  const secret = getEmailTokenSecret();
  if (!secret || !userId || !token) return false;
  const expected = sign(userId, secret);
  const a = Buffer.from(token);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  try {
    return timingSafeEqual(a, b);
  } catch {
    return false;
  }
}
