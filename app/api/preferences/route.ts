import { NextResponse } from "next/server";
import { sanitizeErrorMessage } from "@/lib/errors";
import {
  ensureUserEmail,
  getUserEmailPreferences,
  saveUserEmailPreferences
} from "@/lib/preferences";
import { getViewer } from "@/lib/viewer";

/** Read the signed-in account's email-alert preferences. */
export async function GET() {
  const viewer = await getViewer();
  if (!viewer.signedIn || !viewer.userId) {
    return NextResponse.json({ signedIn: false, emailAlertsEnabled: true });
  }

  try {
    await ensureUserEmail(viewer.userId, viewer.session?.user?.email);
    const preferences = await getUserEmailPreferences(viewer.userId);
    return NextResponse.json({
      signedIn: true,
      email: preferences.email || viewer.session?.user?.email || undefined,
      emailAlertsEnabled: preferences.emailAlertsEnabled
    });
  } catch (error) {
    return NextResponse.json(
      { error: sanitizeErrorMessage(error, "Could not load alert preferences. Please try again.") },
      { status: 400 }
    );
  }
}

/** Turn email reminders on or off for the signed-in account. */
export async function PATCH(request: Request) {
  const viewer = await getViewer();
  if (!viewer.signedIn || !viewer.userId) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  let body: { emailAlertsEnabled?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  if (typeof body.emailAlertsEnabled !== "boolean") {
    return NextResponse.json({ error: "Provide { emailAlertsEnabled: true | false }." }, { status: 400 });
  }

  try {
    const preferences = await saveUserEmailPreferences(viewer.userId, {
      email: viewer.session?.user?.email || undefined,
      emailAlertsEnabled: body.emailAlertsEnabled
    });
    return NextResponse.json({ ok: true, ...preferences });
  } catch (error) {
    return NextResponse.json(
      { error: sanitizeErrorMessage(error, "Could not save alert preferences. Please try again.") },
      { status: 400 }
    );
  }
}
