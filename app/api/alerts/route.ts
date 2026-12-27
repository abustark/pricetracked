import { NextResponse } from "next/server";
import {
  countUnreadAlerts,
  dismissAlert,
  markAlertsRead,
  queryAlertEvents,
  setAlertReadState
} from "@/lib/alerts";
import type { AlertFilter } from "@/lib/alerts";
import { sanitizeErrorMessage } from "@/lib/errors";
import { getViewer } from "@/lib/viewer";

function parseFilter(value: string | null): AlertFilter {
  if (value === "unread" || value === "target" || value === "auto") return value;
  return "all";
}

/** List the signed-in user's alert events (filtered + paginated). */
export async function GET(request: Request) {
  const viewer = await getViewer();
  if (!viewer.signedIn || !viewer.userId) {
    return NextResponse.json(
      { error: "Sign in required.", alerts: [], total: 0, unreadCount: 0, page: 1, limit: 20 },
      { status: 401 }
    );
  }

  try {
    const url = new URL(request.url);
    if (url.searchParams.get("count") === "unread") {
      const unreadCount = await countUnreadAlerts(viewer.userId);
      return NextResponse.json({ unreadCount });
    }
    const page = Math.max(1, Number.parseInt(url.searchParams.get("page") ?? "1", 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(url.searchParams.get("limit") ?? "20", 10) || 20));
    const result = await queryAlertEvents(viewer.userId, {
      filter: parseFilter(url.searchParams.get("filter")),
      page,
      limit
    });
    return NextResponse.json({
      ...result,
      hasMore: result.page * result.limit < result.total
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: sanitizeErrorMessage(error, "Could not load alerts. Please try again."),
        alerts: [],
        total: 0,
        unreadCount: 0,
        page: 1,
        limit: 20,
        hasMore: false
      },
      { status: 400 }
    );
  }
}

/** Mark one event read/unread, or all events read. */
export async function PATCH(request: Request) {
  const viewer = await getViewer();
  if (!viewer.signedIn || !viewer.userId) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  let body: { id?: string; all?: boolean; read?: boolean };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  if (!body.all && (!body.id || typeof body.id !== "string")) {
    return NextResponse.json({ error: "Provide an alert id, or {all: true}." }, { status: 400 });
  }

  try {
    if (body.all) {
      const updated = await markAlertsRead(viewer.userId, { all: true });
      return NextResponse.json({ ok: true, updated });
    }
    const read = body.read !== false;
    const updated = await setAlertReadState(viewer.userId, body.id!, read);
    if (!updated) {
      return NextResponse.json({ error: "Alert not found." }, { status: 404 });
    }
    return NextResponse.json({ ok: true, updated: 1, read });
  } catch (error) {
    return NextResponse.json(
      { error: sanitizeErrorMessage(error, "Could not update alerts. Please try again.") },
      { status: 400 }
    );
  }
}

/** Dismiss (delete) one alert event: /api/alerts?id=<id>. */
export async function DELETE(request: Request) {
  const viewer = await getViewer();
  if (!viewer.signedIn || !viewer.userId) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  const id = new URL(request.url).searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Provide the alert id to dismiss." }, { status: 400 });
  }

  try {
    const dismissed = await dismissAlert(viewer.userId, id);
    if (!dismissed) {
      return NextResponse.json({ error: "Alert not found." }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: sanitizeErrorMessage(error, "Could not dismiss the alert. Please try again.") },
      { status: 400 }
    );
  }
}
