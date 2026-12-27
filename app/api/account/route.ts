import { NextResponse } from "next/server";
import { deleteAccountData } from "@/lib/account";
import { sanitizeErrorMessage } from "@/lib/errors";
import { getViewer } from "@/lib/viewer";

export const dynamic = "force-dynamic";

/**
 * Permanently delete all account-owned data. The Settings UI uses the
 * equivalent server action so the stateless session is also signed out.
 */
export async function DELETE() {
  const viewer = await getViewer();
  if (!viewer.signedIn || !viewer.userId) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  try {
    await deleteAccountData(viewer.userId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: sanitizeErrorMessage(error, "Could not delete your account data. Please try again.") },
      { status: 400 }
    );
  }
}
