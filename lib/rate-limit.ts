import { NextResponse } from "next/server";

/**
 * Lightweight in-memory fixed-window rate limiter for public write endpoints.
 *
 * Scope: best-effort per serverless instance (there is no shared store). It
 * cannot coordinate across cold or parallel Vercel instances, but it stops a
 * single client or script from hammering the tracking / rescan / claim
 * endpoints on a warm instance. Tune with `RATE_LIMIT_MAX` (requests per
 * window, default 20, cap 1000) and `RATE_LIMIT_WINDOW_MS` (default 60,000,
 * minimum 1,000, maximum 1 hour).
 */
export const DEFAULT_RATE_LIMIT_MAX = 20;
export const DEFAULT_RATE_LIMIT_WINDOW_MS = 60_000;
const MAX_RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000;
const MAX_TRACKED_KEYS = 5_000;

type RateLimitWindow = {
  count: number;
  resetAt: number;
};

const windows = new Map<string, RateLimitWindow>();

export type RateLimitResult = {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
  resetAt: number;
};

export function getRateLimitMax(): number {
  const raw = Number(process.env.RATE_LIMIT_MAX);
  if (!Number.isFinite(raw) || raw < 1) return DEFAULT_RATE_LIMIT_MAX;
  return Math.min(Math.floor(raw), 1000);
}

export function getRateLimitWindowMs(): number {
  const raw = Number(process.env.RATE_LIMIT_WINDOW_MS);
  if (!Number.isFinite(raw) || raw < 1_000) return DEFAULT_RATE_LIMIT_WINDOW_MS;
  return Math.min(raw, MAX_RATE_LIMIT_WINDOW_MS);
}

/** First hop of `x-forwarded-for`, else `x-real-ip`, else `"unknown"`. */
export function getClientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return headers.get("x-real-ip")?.trim() || "unknown";
}

export function checkRateLimit(bucket: string, key: string, now = Date.now()): RateLimitResult {
  const limit = getRateLimitMax();
  const windowMs = getRateLimitWindowMs();

  if (windows.size > MAX_TRACKED_KEYS) pruneWindows(now);

  const mapKey = `${bucket}:${key}`;
  let entry = windows.get(mapKey);
  if (!entry || entry.resetAt <= now) {
    entry = { count: 0, resetAt: now + windowMs };
    windows.set(mapKey, entry);
  }
  entry.count += 1;

  const allowed = entry.count <= limit;
  return {
    allowed,
    limit,
    remaining: Math.max(0, limit - entry.count),
    retryAfterSeconds: allowed ? 0 : Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
    resetAt: entry.resetAt
  };
}

export function rateLimitHeaders(result: RateLimitResult): Record<string, string> {
  const headers: Record<string, string> = {
    "X-RateLimit-Limit": String(result.limit),
    "X-RateLimit-Remaining": String(result.remaining),
    "X-RateLimit-Reset": String(Math.ceil(result.resetAt / 1000))
  };
  if (!result.allowed) headers["Retry-After"] = String(result.retryAfterSeconds);
  return headers;
}

/**
 * Check the caller's IP against a named bucket. Returns a ready-to-send 429
 * response when the limit is exceeded, or `null` when the request may proceed.
 */
export function enforceRateLimit(request: Request, bucket: string): NextResponse | null {
  const result = checkRateLimit(bucket, getClientIp(request.headers));
  if (result.allowed) return null;
  return NextResponse.json(
    { error: "Too many requests. Please wait a moment and try again." },
    { status: 429, headers: rateLimitHeaders(result) }
  );
}

/** Test helper: clear all counters (also useful after config changes). */
export function resetRateLimits(): void {
  windows.clear();
}

function pruneWindows(now: number): void {
  for (const [key, entry] of windows) {
    if (entry.resetAt <= now) windows.delete(key);
  }
  if (windows.size > MAX_TRACKED_KEYS) windows.clear();
}
