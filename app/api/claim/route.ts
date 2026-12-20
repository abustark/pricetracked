import { NextResponse } from "next/server";
import { sanitizeErrorMessage } from "@/lib/errors";
import { ensureUserEmail } from "@/lib/preferences";
import { enforceRateLimit } from "@/lib/rate-limit";
import {
  claimGuestProducts,
  getViewer,
  setClaimStatusCookie
} from "@/lib/viewer";

/**
 * Explicit, idempotent guest→account watchlist claim.
 *
 * Runs once after a sign-in transition (the auth flows set the
 * `claim-pending` cookie when a session is established with a guest cookie
 * present). Plain reads never mutate anything — `getViewer()` is read-only,
 * and this endpoint is the only place the claim executes.
 */
export async function POST(request: Request) {
  const limited = enforceRateLimit(request, "track");
  if (limited) return limited;

  const viewer = await getViewer();
  if (!viewer.signedIn || !viewer.userId) {
    return NextResponse.json({ status: "none", claimed: 0, merged: 0 }, { status: 401 });
  }
  if (!viewer.guestId) {
    return NextResponse.json({ status: "none", claimed: 0, merged: 0 });
  }

  // Capture the Google account email before the claimed products start
  // scanning under the account, so future cron alerts have a recipient.
  await ensureUserEmail(viewer.userId, viewer.session?.user?.email);

  const result = await claimGuestProducts(viewer.userId, viewer.guestId);
  const response = NextResponse.json(
    result.status === "failed"
      ? {
          ...result,
          error: sanitizeErrorMessage(
            result.error,
            "Your browser watchlist could not be moved to your account yet."
          )
        }
      : result
  );
  setClaimStatusCookie(response, result);
  return response;
}
