import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ getDb: vi.fn() }));
vi.mock("@/lib/preferences", () => ({
  getUserEmailPreferences: vi.fn(),
  saveUserEmailPreferences: vi.fn()
}));

import { createUnsubscribeToken, verifyUnsubscribeToken } from "@/lib/email-tokens";
import { generateShareToken } from "@/lib/share";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("email unsubscribe tokens", () => {
  it("signs and verifies a token bound to the account id", () => {
    vi.stubEnv("AUTH_SECRET", "test-secret-value");
    const token = createUnsubscribeToken("user-1");
    expect(token).toBeTruthy();
    expect(verifyUnsubscribeToken("user-1", token!)).toBe(true);
    expect(verifyUnsubscribeToken("user-2", token!)).toBe(false);
    expect(verifyUnsubscribeToken("user-1", "tampered")).toBe(false);
  });

  it("returns no token when no signing secret is configured", () => {
    vi.stubEnv("AUTH_SECRET", "");
    vi.stubEnv("CRON_SECRET", "");
    vi.stubEnv("EMAIL_TOKEN_SECRET", "");
    expect(createUnsubscribeToken("user-1")).toBeUndefined();
    expect(verifyUnsubscribeToken("user-1", "anything")).toBe(false);
  });
});

describe("share tokens", () => {
  it("generates random URL-safe tokens", () => {
    const a = generateShareToken();
    const b = generateShareToken();
    expect(a).not.toBe(b);
    expect(a).toMatch(/^[A-Za-z0-9_-]{16,64}$/);
  });
});
