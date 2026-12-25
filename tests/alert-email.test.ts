import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { getPreferencesMock } = vi.hoisted(() => ({ getPreferencesMock: vi.fn() }));

vi.mock("@/lib/preferences", () => ({
  getUserEmailPreferences: getPreferencesMock
}));

import { buildAlertEmail, sendAlertEmail, type AlertEmailInput } from "@/lib/email";

const baseInput: AlertEmailInput = {
  userId: "108231234567890123456",
  kind: "auto_low",
  productId: "507f1f77bcf86cd799439011",
  productTitle: "Casio GBD-200 <watch>",
  productUrl: "https://www.amazon.in/dp/B0DGJ9N27P",
  storeLabel: "Amazon",
  imageUrl: "https://m.media-amazon.com/images/I/watch.jpg",
  observedPrice: 9800,
  currency: "INR",
  target: 10000,
  baseline: 12600,
  dropPercent: 22,
  mrp: 15999,
  highestPrice: 13000,
  observedAt: new Date("2026-12-20T00:00:00.000Z")
};

const fetchMock = vi.fn();

beforeEach(() => {
  getPreferencesMock.mockReset();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("buildAlertEmail", () => {
  it("explains the automatic low-price rule with baseline, threshold and percentage", () => {
    const email = buildAlertEmail(baseInput);

    expect(email.subject).toContain("₹9,800");
    expect(email.subject).toContain("22% below its normal price");
    expect(email.text).toContain("Store: Amazon — https://www.amazon.in/dp/B0DGJ9N27P");
    expect(email.text).toContain("Highest tracked price: ₹13,000");
    expect(email.text).toContain("Retailer-stated MRP: ₹15,999 (reference only, not a real-drop claim)");
    expect(email.text).toContain("Normal tracked price: ₹12,600");
    expect(email.text).toContain("Low-price threshold: ₹10,000");
    expect(email.html).toContain("Casio GBD-200 &lt;watch&gt;");
    expect(email.html).toContain("/products/507f1f77bcf86cd799439011");
    expect(email.html).toContain('src="https://m.media-amazon.com/images/I/watch.jpg"');
    expect(email.html).toContain('href="https://www.amazon.in/dp/B0DGJ9N27P"');
    expect(email.html).toContain(">Highest price</div>");
    expect(email.html).toContain("₹13,000");
    expect(email.html).toContain("Retailer-stated MRP");
    expect(email.html).toContain("₹15,999");
    expect(email.html).not.toContain("39% off MRP");
    expect(email.html).toContain("Noticed on");
    expect(email.html).not.toContain("<watch>");
  });

  it("omits the discount when no real MRP is available", () => {
    const email = buildAlertEmail({ ...baseInput, mrp: undefined });

    expect(email.text).not.toContain("MRP:");
    expect(email.html).not.toContain("off MRP");
    expect(email.html).not.toContain("MRP discount");
    expect(email.html).not.toContain("below normal");
  });

  it("omits unsafe image URLs and escapes store labels", () => {
    const email = buildAlertEmail({
      ...baseInput,
      imageUrl: "javascript:alert(1)",
      storeLabel: "Amazon <img src=x>"
    });

    expect(email.html).not.toContain("javascript:alert");
    expect(email.html).not.toContain("<img src=x>");
    expect(email.html).toContain("Amazon &lt;img src=x&gt;");

    const relative = buildAlertEmail({ ...baseInput, imageUrl: "//cdn.store/p.jpg" });
    expect(relative.html).toContain('src="https://cdn.store/p.jpg"');
  });

  it("builds a target-crossing email", () => {
    const email = buildAlertEmail({
      ...baseInput,
      kind: "target",
      target: 10000,
      baseline: undefined,
      dropPercent: undefined
    });

    expect(email.subject).toBe("Casio GBD-200 <watch> hit your target price at ₹9,800");
    expect(email.text).toContain("Your target: ₹10,000");
    expect(email.text).not.toContain("Normal tracked price");
  });
});

describe("sendAlertEmail", () => {
  it("returns unconfigured without calling the API when no key is set", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    await expect(sendAlertEmail(baseInput)).resolves.toBe("unconfigured");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sends to the stored account email with the API key", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test_key");
    vi.stubEnv("APP_BASE_URL", "https://example.test/");
    getPreferencesMock.mockResolvedValue({ email: "owner@example.com", emailAlertsEnabled: true });
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ id: "email-1" }), { status: 200 }));

    await expect(sendAlertEmail(baseInput)).resolves.toBe("sent");

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.resend.com/emails");
    expect(init.method).toBe("POST");
    expect(init.headers.authorization).toBe("Bearer re_test_key");
    const body = JSON.parse(init.body);
    expect(body.to).toEqual(["owner@example.com"]);
    expect(body.html).toContain("https://example.test/products/507f1f77bcf86cd799439011");
  });

  it("skips delivery when the account turned email alerts off", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test_key");
    getPreferencesMock.mockResolvedValue({ email: "owner@example.com", emailAlertsEnabled: false });

    await expect(sendAlertEmail(baseInput)).resolves.toBe("disabled");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns no_recipient when no account email was stored and reports failures honestly", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test_key");
    vi.stubEnv("ALERT_EMAIL_TO", "");
    getPreferencesMock.mockResolvedValue({ email: undefined, emailAlertsEnabled: true });
    await expect(sendAlertEmail(baseInput)).resolves.toBe("no_recipient");

    getPreferencesMock.mockResolvedValue({ email: "owner@example.com", emailAlertsEnabled: true });
    fetchMock.mockResolvedValue(new Response("nope", { status: 500 }));
    await expect(sendAlertEmail(baseInput)).resolves.toBe("failed");
  });

  it("uses ALERT_EMAIL_TO as an override recipient", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test_key");
    vi.stubEnv("ALERT_EMAIL_TO", "override@example.com");
    getPreferencesMock.mockResolvedValue({ email: "owner@example.com", emailAlertsEnabled: true });
    fetchMock.mockResolvedValue(new Response("{}", { status: 200 }));

    await expect(sendAlertEmail(baseInput)).resolves.toBe("sent");
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.to).toEqual(["override@example.com"]);
  });
});
