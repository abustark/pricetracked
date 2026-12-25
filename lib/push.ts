import { sendNotification, setVapidDetails } from "web-push";
import { getDb } from "@/lib/db";
import { logEvent } from "@/lib/log";
import type { PushSubscriptionDocument } from "@/lib/types";

/**
 * Browser push notifications (Web Push with VAPID).
 *
 * Requires three Vercel env vars: NEXT_PUBLIC_VAPID_PUBLIC_KEY,
 * VAPID_PRIVATE_KEY and (optionally) VAPID_SUBJECT. Without them the feature is
 * honestly reported as unconfigured and no subscription/send is attempted.
 * Sending is best-effort: failures are logged as aggregate counts only and
 * never break a scan. Guests never receive push (signed-in accounts only).
 */

export type PushSubscriptionInput = {
  endpoint: string;
  expirationTime?: number | null;
  keys?: { p256dh?: string; auth?: string };
};

export type PushPayload = {
  title: string;
  body: string;
  url: string;
  tag?: string;
};

export type PushDeliveryResult = "unconfigured" | "sent" | "failed" | "no_subscriptions";

export function getPushPublicKey(): string | undefined {
  const key = (process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || "").trim();
  return key || undefined;
}

export function getPushPrivateKey(): string | undefined {
  const key = (process.env.VAPID_PRIVATE_KEY || "").trim();
  return key || undefined;
}

export function getPushSubject(): string {
  return (process.env.VAPID_SUBJECT || "").trim() || "mailto:basith5432@gmail.com";
}

export function isPushConfigured(): boolean {
  return Boolean(getPushPublicKey() && getPushPrivateKey());
}

function normalizeSubscription(input: PushSubscriptionInput): {
  endpoint: string;
  expirationTime?: number | null;
  keys: { p256dh: string; auth: string };
} | null {
  const endpoint = typeof input?.endpoint === "string" ? input.endpoint.trim() : "";
  if (!endpoint) return null;
  try {
    const parsed = new URL(endpoint);
    if (!["https:", "http:"].includes(parsed.protocol)) return null;
  } catch {
    return null;
  }
  const p256dh = typeof input.keys?.p256dh === "string" ? input.keys.p256dh.trim() : "";
  const auth = typeof input.keys?.auth === "string" ? input.keys.auth.trim() : "";
  if (!p256dh || !auth) return null;
  return {
    endpoint,
    expirationTime:
      typeof input.expirationTime === "number" && Number.isFinite(input.expirationTime)
        ? input.expirationTime
        : null,
    keys: { p256dh, auth }
  };
}

/** Store or update one browser subscription for a signed-in account. */
export async function savePushSubscription(
  userId: string,
  input: PushSubscriptionInput
): Promise<boolean> {
  const normalized = normalizeSubscription(input);
  if (!normalized) return false;
  const db = await getDb();
  const now = new Date();
  await db.collection<PushSubscriptionDocument>("push_subscriptions").updateOne(
    { userId, endpoint: normalized.endpoint },
    {
      $set: {
        userId,
        endpoint: normalized.endpoint,
        expirationTime: normalized.expirationTime ?? null,
        keys: normalized.keys,
        updatedAt: now
      },
      $setOnInsert: { createdAt: now }
    },
    { upsert: true }
  );
  return true;
}

export async function removePushSubscription(userId: string, endpoint: string): Promise<boolean> {
  const trimmed = (endpoint || "").trim();
  if (!trimmed) return false;
  const db = await getDb();
  const result = await db
    .collection<PushSubscriptionDocument>("push_subscriptions")
    .deleteOne({ userId, endpoint: trimmed });
  return result.deletedCount > 0;
}

export async function removeAllPushSubscriptionsForUser(userId: string): Promise<void> {
  try {
    const db = await getDb();
    await db.collection("push_subscriptions").deleteMany({ userId });
  } catch {
    // Best-effort cleanup.
  }
}

export async function countPushSubscriptions(userId: string): Promise<number> {
  try {
    const db = await getDb();
    return await db
      .collection<PushSubscriptionDocument>("push_subscriptions")
      .countDocuments({ userId });
  } catch {
    return 0;
  }
}

/** Send a push payload to every stored browser subscription for one account. */
export async function sendPushToUser(userId: string, payload: PushPayload): Promise<PushDeliveryResult> {
  if (!isPushConfigured()) return "unconfigured";
  if (!userId) return "no_subscriptions";

  try {
    const db = await getDb();
    const collection = db.collection<PushSubscriptionDocument>("push_subscriptions");
    const subscriptions = await collection.find({ userId }).toArray();
    if (subscriptions.length === 0) return "no_subscriptions";

    const publicKey = getPushPublicKey()!;
    const privateKey = getPushPrivateKey()!;
    setVapidDetails(getPushSubject(), publicKey, privateKey);

    const body = JSON.stringify(payload);
    let sent = 0;
    let failed = 0;

    for (const subscription of subscriptions) {
      try {
        await sendNotification(
          {
            endpoint: subscription.endpoint,
            keys: subscription.keys,
            expirationTime: subscription.expirationTime ?? null
          },
          body
        );
        sent += 1;
      } catch (error) {
        failed += 1;
        const statusCode = (error as { statusCode?: number })?.statusCode;
        if (statusCode === 404 || statusCode === 410) {
          // The browser revoked this subscription — remove it so we stop trying.
          await collection.deleteOne({ _id: subscription._id }).catch(() => undefined);
        }
      }
    }

    logEvent("push_notification", { result: sent > 0 ? "sent" : "failed", sent, failed }, sent > 0 ? "info" : "warn");
    return sent > 0 ? "sent" : "failed";
  } catch {
    logEvent("push_notification", { result: "failed" }, "warn");
    return "failed";
  }
}

/** Push counterpart of an alert email — only for signed-in accounts with VAPID set. */
export async function sendAlertPush(input: {
  userId: string;
  kind: "target" | "auto_low";
  productId: string;
  productTitle: string;
  currency: string;
  observedPrice: number;
  target: number;
  baseline?: number;
  dropPercent?: number;
}): Promise<PushDeliveryResult> {
  if (!isPushConfigured()) return "unconfigured";
  const price = formatMoney(input.observedPrice, input.currency);
  const threshold = formatMoney(input.target, input.currency);
  const title =
    input.kind === "auto_low"
      ? `${input.productTitle} is at ${price}`
      : `${input.productTitle} hit your target price`;
  const body =
    input.kind === "auto_low"
      ? `${price} is ${input.dropPercent ?? 0}% below its normal tracked price${input.baseline != null ? ` of ${formatMoney(input.baseline, input.currency)}` : ""}.`
      : `${price} is at or below your target of ${threshold}.`;

  return sendPushToUser(input.userId, {
    title: truncate(title, 90),
    body: truncate(body, 160),
    url: `/products/${encodeURIComponent(input.productId)}`,
    tag: `pricetracked-${input.productId}-${input.kind}`
  });
}

function formatMoney(value: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: currency || "INR",
      maximumFractionDigits: 0
    }).format(value);
  } catch {
    return `${currency || "INR"} ${Math.round(value)}`;
  }
}

function truncate(value: string, length: number): string {
  const clean = value.replace(/\s+/g, " ").trim();
  return clean.length <= length ? clean : `${clean.slice(0, length - 1).trimEnd()}…`;
}
