import { NextResponse } from "next/server";
import { sanitizeErrorMessage } from "@/lib/errors";
import {
  countPushSubscriptions,
  getPushPublicKey,
  isPushConfigured,
  removePushSubscription,
  savePushSubscription,
  type PushSubscriptionInput
} from "@/lib/push";
import { enforceRateLimit } from "@/lib/rate-limit";
import { getViewer } from "@/lib/viewer";

export const dynamic = "force-dynamic";

/** Push configuration + whether the signed-in account has a stored subscription. */
export async function GET() {
  const viewer = await getViewer();
  const configured = isPushConfigured();
  if (!viewer.signedIn || !viewer.userId) {
    return NextResponse.json({
      configured,
      publicKey: configured ? getPushPublicKey() : undefined,
      signedIn: false,
      subscribed: false,
      count: 0
    });
  }

  const count = configured ? await countPushSubscriptions(viewer.userId) : 0;
  return NextResponse.json({
    configured,
    publicKey: configured ? getPushPublicKey() : undefined,
    signedIn: true,
    subscribed: count > 0,
    count
  });
}

/** Store a browser push subscription for the signed-in account. */
export async function POST(request: Request) {
  const limited = enforceRateLimit(request, "push");
  if (limited) return limited;

  const viewer = await getViewer();
  if (!viewer.signedIn || !viewer.userId) {
    return NextResponse.json(
      { error: "Sign in with Google to enable browser push notifications." },
      { status: 401 }
    );
  }
  if (!isPushConfigured()) {
    return NextResponse.json(
      { error: "Push notifications are not configured on this deployment yet." },
      { status: 503 }
    );
  }

  let body: { subscription?: PushSubscriptionInput };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  if (!body?.subscription || typeof body.subscription !== "object") {
    return NextResponse.json({ error: "Push subscription is required." }, { status: 400 });
  }

  try {
    const saved = await savePushSubscription(viewer.userId, body.subscription);
    if (!saved) {
      return NextResponse.json({ error: "This browser push subscription is invalid." }, { status: 400 });
    }
    const count = await countPushSubscriptions(viewer.userId);
    return NextResponse.json({ ok: true, subscribed: true, count });
  } catch (error) {
    return NextResponse.json(
      { error: sanitizeErrorMessage(error, "Could not save push notifications. Please try again.") },
      { status: 400 }
    );
  }
}

/** Remove one browser push subscription for the signed-in account. */
export async function DELETE(request: Request) {
  const viewer = await getViewer();
  if (!viewer.signedIn || !viewer.userId) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  let endpoint = "";
  try {
    const body = (await request.json()) as { endpoint?: unknown };
    endpoint = typeof body?.endpoint === "string" ? body.endpoint : "";
  } catch {
    endpoint = new URL(request.url).searchParams.get("endpoint") || "";
  }
  if (!endpoint.trim()) {
    return NextResponse.json({ error: "Subscription endpoint is required." }, { status: 400 });
  }

  try {
    await removePushSubscription(viewer.userId, endpoint);
    const count = await countPushSubscriptions(viewer.userId);
    return NextResponse.json({ ok: true, subscribed: count > 0, count });
  } catch (error) {
    return NextResponse.json(
      { error: sanitizeErrorMessage(error, "Could not remove push notifications. Please try again.") },
      { status: 400 }
    );
  }
}
