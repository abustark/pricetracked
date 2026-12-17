import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_RATE_LIMIT_MAX,
  DEFAULT_RATE_LIMIT_WINDOW_MS,
  checkRateLimit,
  enforceRateLimit,
  getClientIp,
  getRateLimitMax,
  getRateLimitWindowMs,
  rateLimitHeaders,
  resetRateLimits
} from "@/lib/rate-limit";

const T0 = 1_800_000_000_000;

beforeEach(() => {
  resetRateLimits();
  vi.unstubAllEnvs();
});

afterEach(() => {
  vi.unstubAllEnvs();
  resetRateLimits();
});

describe("rate limit configuration", () => {
  it("defaults to the documented limit and window", () => {
    expect(getRateLimitMax()).toBe(DEFAULT_RATE_LIMIT_MAX);
    expect(getRateLimitWindowMs()).toBe(DEFAULT_RATE_LIMIT_WINDOW_MS);
  });

  it("reads RATE_LIMIT_MAX and clamps it to 1..1000", () => {
    vi.stubEnv("RATE_LIMIT_MAX", "7");
    expect(getRateLimitMax()).toBe(7);

    vi.stubEnv("RATE_LIMIT_MAX", "0");
    expect(getRateLimitMax()).toBe(DEFAULT_RATE_LIMIT_MAX);

    vi.stubEnv("RATE_LIMIT_MAX", "99999");
    expect(getRateLimitMax()).toBe(1000);
  });

  it("reads RATE_LIMIT_WINDOW_MS and clamps it to 1s..1h", () => {
    vi.stubEnv("RATE_LIMIT_WINDOW_MS", "30000");
    expect(getRateLimitWindowMs()).toBe(30000);

    vi.stubEnv("RATE_LIMIT_WINDOW_MS", "200");
    expect(getRateLimitWindowMs()).toBe(DEFAULT_RATE_LIMIT_WINDOW_MS);

    vi.stubEnv("RATE_LIMIT_WINDOW_MS", "999999999");
    expect(getRateLimitWindowMs()).toBe(60 * 60 * 1000);
  });
});

describe("getClientIp", () => {
  it("uses the first x-forwarded-for hop", () => {
    const headers = new Headers({ "x-forwarded-for": " 203.0.113.9, 10.0.0.1 ", "x-real-ip": "198.51.100.4" });
    expect(getClientIp(headers)).toBe("203.0.113.9");
  });

  it("falls back to x-real-ip, then to a shared unknown key", () => {
    expect(getClientIp(new Headers({ "x-real-ip": "198.51.100.4" }))).toBe("198.51.100.4");
    expect(getClientIp(new Headers())).toBe("unknown");
  });
});

describe("checkRateLimit", () => {
  it("allows up to the limit inside a window, then blocks with a retry delay", () => {
    vi.stubEnv("RATE_LIMIT_MAX", "3");
    vi.stubEnv("RATE_LIMIT_WINDOW_MS", "60000");

    const first = checkRateLimit("track", "1.1.1.1", T0);
    const second = checkRateLimit("track", "1.1.1.1", T0 + 1000);
    const third = checkRateLimit("track", "1.1.1.1", T0 + 2000);
    const blocked = checkRateLimit("track", "1.1.1.1", T0 + 3000);

    expect([first.allowed, second.allowed, third.allowed]).toEqual([true, true, true]);
    expect(first.remaining).toBe(2);
    expect(third.remaining).toBe(0);
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
    expect(blocked.retryAfterSeconds).toBe(57);
  });

  it("isolates keys and buckets from each other", () => {
    vi.stubEnv("RATE_LIMIT_MAX", "1");

    expect(checkRateLimit("track", "a", T0).allowed).toBe(true);
    expect(checkRateLimit("track", "a", T0).allowed).toBe(false);
    expect(checkRateLimit("track", "b", T0).allowed).toBe(true);
    expect(checkRateLimit("rescan", "a", T0).allowed).toBe(true);
  });

  it("starts a fresh window once the current one expires", () => {
    vi.stubEnv("RATE_LIMIT_MAX", "1");
    vi.stubEnv("RATE_LIMIT_WINDOW_MS", "10000");

    expect(checkRateLimit("track", "a", T0).allowed).toBe(true);
    expect(checkRateLimit("track", "a", T0 + 9000).allowed).toBe(false);
    const afterReset = checkRateLimit("track", "a", T0 + 10000);
    expect(afterReset.allowed).toBe(true);
    expect(afterReset.remaining).toBe(0);
  });
});

describe("enforceRateLimit / headers", () => {
  it("returns null while allowed and a 429 response with Retry-After once blocked", async () => {
    vi.stubEnv("RATE_LIMIT_MAX", "1");
    const request = () =>
      new Request("http://localhost:3010/api/products", {
        method: "POST",
        headers: { "x-forwarded-for": "203.0.113.7" }
      });

    expect(enforceRateLimit(request(), "track")).toBeNull();

    const blocked = enforceRateLimit(request(), "track");
    expect(blocked).not.toBeNull();
    expect(blocked!.status).toBe(429);
    expect(blocked!.headers.get("Retry-After")).toMatch(/^\d+$/);
    expect(blocked!.headers.get("X-RateLimit-Limit")).toBe("1");
    expect(blocked!.headers.get("X-RateLimit-Remaining")).toBe("0");
    await expect(blocked!.json()).resolves.toEqual({
      error: "Too many requests. Please wait a moment and try again."
    });
  });

  it("adds Retry-After only for blocked results", () => {
    const allowed = rateLimitHeaders({
      allowed: true,
      limit: 20,
      remaining: 19,
      retryAfterSeconds: 0,
      resetAt: T0
    });
    expect(allowed["Retry-After"]).toBeUndefined();
    expect(allowed["X-RateLimit-Limit"]).toBe("20");

    const blocked = rateLimitHeaders({
      allowed: false,
      limit: 20,
      remaining: 0,
      retryAfterSeconds: 42,
      resetAt: T0
    });
    expect(blocked["Retry-After"]).toBe("42");
  });
});
