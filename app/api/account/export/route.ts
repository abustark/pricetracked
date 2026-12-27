import { NextResponse } from "next/server";
import { exportAccountData } from "@/lib/account";
import { sanitizeErrorMessage } from "@/lib/errors";
import { getViewer } from "@/lib/viewer";

export const dynamic = "force-dynamic";

/** Download all stored watchlist, history, alerts, compare links and preferences. */
export async function GET() {
  const viewer = await getViewer();
  if (!viewer.signedIn || !viewer.userId) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  try {
    const data = await exportAccountData(viewer.userId);
    const stamp = new Date().toISOString().slice(0, 10);
    return NextResponse.json(data, {
      headers: {
        "content-disposition": `attachment; filename="pricetracked-export-${stamp}.json"`,
        "cache-control": "no-store"
      }
    });
  } catch (error) {
    return NextResponse.json(
      { error: sanitizeErrorMessage(error, "Could not export your data right now. Please try again.") },
      { status: 400 }
    );
  }
}
