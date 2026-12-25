import { NextResponse } from "next/server";
import { refreshDueCompareLinks } from "@/lib/compare";
import { ensureIndexes } from "@/lib/db";
import { logEvent } from "@/lib/log";
import { scanDueProducts } from "@/lib/scanner";
import { CRON_SCHEDULE } from "@/lib/schedule";

export async function GET(request: Request) {
  const configuredSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");
  const bearerToken = authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : null;
  const token =
    new URL(request.url).searchParams.get("token") ||
    request.headers.get("x-cron-secret") ||
    bearerToken;

  if (process.env.NODE_ENV === "production" || configuredSecret) {
    if (!configuredSecret || token !== configuredSecret) {
      return NextResponse.json({ error: "Unauthorized cron request." }, { status: 401 });
    }
  }

  await ensureIndexes();
  const startedAt = Date.now();
  const results = await scanDueProducts();
  const compareRefresh = await refreshDueCompareLinks();
  const okCount = results.filter((result) => result.ok).length;
  const skippedCount = results.filter((result) => result.skipped).length;
  const durationMs = Date.now() - startedAt;

  logEvent("cron_scan_summary", {
    scanned: results.length,
    ok: okCount,
    failed: results.length - okCount - skippedCount,
    skipped: skippedCount,
    compareChecked: compareRefresh.checked,
    compareFailed: compareRefresh.failed,
    durationMs,
    schedule: CRON_SCHEDULE
  });

  return NextResponse.json({
    scanned: results.length,
    ok: okCount,
    failed: results.length - okCount - skippedCount,
    skipped: skippedCount,
    compareRefresh,
    durationMs,
    schedule: CRON_SCHEDULE,
    results
  });
}
