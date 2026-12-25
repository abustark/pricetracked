import { ObjectId } from "mongodb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { getDbMock } = vi.hoisted(() => ({ getDbMock: vi.fn() }));

vi.mock("@/lib/db", () => ({
  getDb: getDbMock
}));

vi.mock("@/lib/url-guard", () => ({
  assertSafeFetchTarget: vi.fn(async () => undefined)
}));

import { scanAndSaveProduct } from "@/lib/scanner";
import { htmlResponse } from "./fixtures";

const PRODUCT_URL = "https://www.amazon.in/dp/B0DGJ9N27P";
const ACCOUNT_ID = "108231234567890123456";
const DAY_MS = 24 * 60 * 60 * 1000;

function pricedHtml(price: number) {
  return `<html><head><script type="application/ld+json">
    {"@type":"Product","name":"Casio GBD-200","sku":"B0DGJ9N27P","offers":{"@type":"Offer","price":"${price}","priceCurrency":"INR","availability":"https://schema.org/InStock"}}
  </script></head><body></body></html>`;
}

function existingProduct(overrides: Record<string, unknown> = {}) {
  return {
    _id: new ObjectId(),
    url: PRODUCT_URL,
    normalizedUrl: PRODUCT_URL,
    userId: ACCOUNT_ID,
    store: "amazon",
    title: "Casio GBD-200",
    currency: "INR",
    active: true,
    scanEveryHours: 24,
    nextScanAt: new Date(),
    lastPrice: 12600,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides
  };
}

function priorSamples() {
  const prices = [13000, 12000, 12500, 12200, 12600, 12800];
  // Spread across 10 days so the 5+ observations / 7+ day P75 baseline applies.
  return prices.map((price, index) => ({
    productId: new ObjectId(),
    price,
    currency: "INR",
    source: "proxy",
    capturedAt: new Date(Date.now() - (index * 2 + 1) * DAY_MS),
    createdAt: new Date()
  }));
}

function dbMock(existing: Record<string, unknown>, samples = priorSamples()) {
  const alertInsertOne = vi.fn().mockResolvedValue({});
  const alertUpdateOne = vi.fn().mockResolvedValue({});
  const productUpdateOne = vi.fn().mockResolvedValue({});
  const sampleInsertOne = vi.fn().mockResolvedValue({});
  const samplesChain = {
    sort: vi.fn(),
    limit: vi.fn(),
    toArray: vi.fn().mockResolvedValue(samples)
  };
  samplesChain.sort.mockReturnValue(samplesChain);
  samplesChain.limit.mockReturnValue(samplesChain);

  const collections: Record<string, unknown> = {
    products: { findOne: vi.fn().mockResolvedValue(existing), updateOne: productUpdateOne },
    price_samples: { find: vi.fn(() => samplesChain), insertOne: sampleInsertOne },
    price_events: { insertOne: vi.fn().mockResolvedValue({}) },
    alert_events: { insertOne: alertInsertOne, updateOne: alertUpdateOne }
  };
  getDbMock.mockResolvedValue({
    collection: (name: string) => collections[name] ?? {}
  });

  return { alertInsertOne, alertUpdateOne, productUpdateOne };
}

const fetchMock = vi.fn();

beforeEach(() => {
  getDbMock.mockReset();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  // No email provider configured in unit tests; delivery stays skipped.
  vi.stubEnv("RESEND_API_KEY", "");
  vi.stubEnv("ALERT_EMAIL_TO", "");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("automatic low-price alerts in the scanner", () => {
  it("fires once when a genuine scan enters the low zone, with baseline math stored", async () => {
    const { alertInsertOne, alertUpdateOne, productUpdateOne } = dbMock(existingProduct());
    fetchMock.mockResolvedValue(htmlResponse(pricedHtml(9800)));

    const result = await scanAndSaveProduct(PRODUCT_URL, ACCOUNT_ID);

    expect(alertInsertOne).toHaveBeenCalledTimes(1);
    const event = alertInsertOne.mock.calls[0][0];
    expect(event.kind).toBe("auto_low");
    expect(event.target).toBe(10200);
    expect(event.baseline).toBe(12750);
    expect(event.dropPercent).toBe(23);
    expect(event.observedPrice).toBe(9800);
    expect(event.userId).toBe(ACCOUNT_ID);

    expect(productUpdateOne.mock.calls[0][1].$set.autoLowAlertReached).toBe(true);
    // No RESEND_API_KEY in tests → skipped delivery is recorded honestly.
    expect(alertUpdateOne).toHaveBeenCalledWith(
      { _id: event._id },
      expect.objectContaining({ $set: expect.objectContaining({ emailStatus: "unconfigured" }) })
    );
    expect(result.lastPrice).toBe(9800);
  });

  it("does not re-fire while the price stays low (hysteresis)", async () => {
    const { alertInsertOne, productUpdateOne } = dbMock(
      existingProduct({ autoLowAlertReached: true })
    );
    fetchMock.mockResolvedValue(htmlResponse(pricedHtml(9800)));

    await scanAndSaveProduct(PRODUCT_URL, ACCOUNT_ID);

    expect(alertInsertOne).not.toHaveBeenCalled();
    expect(productUpdateOne.mock.calls[0][1].$set.autoLowAlertReached).toBe(true);
  });

  it("re-arms after the price recovers to within 5 points of the threshold", async () => {
    const { alertInsertOne, productUpdateOne } = dbMock(
      existingProduct({ autoLowAlertReached: true })
    );
    fetchMock.mockResolvedValue(htmlResponse(pricedHtml(11000)));

    await scanAndSaveProduct(PRODUCT_URL, ACCOUNT_ID);

    expect(alertInsertOne).not.toHaveBeenCalled();
    expect(productUpdateOne.mock.calls[0][1].$set.autoLowAlertReached).toBe(false);
  });

  it("leaves products with a target price set to the target rule, active or paused", async () => {
    for (const targetAlertEnabled of [true, false]) {
      getDbMock.mockReset();
      const { alertInsertOne } = dbMock(
        existingProduct({
          targetPrice: 5000,
          targetAlertEnabled,
          targetPriceReached: false
        })
      );
      fetchMock.mockResolvedValue(htmlResponse(pricedHtml(9800)));

      await scanAndSaveProduct(PRODUCT_URL, ACCOUNT_ID);

      expect(alertInsertOne).not.toHaveBeenCalled();
    }
  });

  it("still creates the target alert with kind target and no duplicate auto-low alert", async () => {
    const { alertInsertOne } = dbMock(
      existingProduct({
        targetPrice: 10000,
        targetAlertEnabled: true,
        targetPriceReached: false,
        lastPrice: 12600
      })
    );
    fetchMock.mockResolvedValue(htmlResponse(pricedHtml(9800)));

    await scanAndSaveProduct(PRODUCT_URL, ACCOUNT_ID);

    expect(alertInsertOne).toHaveBeenCalledTimes(1);
    expect(alertInsertOne.mock.calls[0][0].kind).toBe("target");
    expect(alertInsertOne.mock.calls[0][0].target).toBe(10000);
  });

  it("passes product image, store link and highest genuine price to the alert email", async () => {
    dbMock(
      existingProduct({
        targetPrice: 10000,
        targetAlertEnabled: true,
        targetPriceReached: false,
        lastPrice: 12600
      })
    );
    const html = `<html><head><script type="application/ld+json">
      {"@type":"Product","name":"Casio GBD-200","sku":"B0DGJ9N27P","image":"https://m.media-amazon.com/images/I/watch.jpg","offers":{"@type":"Offer","price":"9800","highPrice":"15999","priceCurrency":"INR","availability":"https://schema.org/InStock"}}
    </script></head><body></body></html>`;
    vi.stubEnv("RESEND_API_KEY", "re_test_key");
    vi.stubEnv("ALERT_EMAIL_TO", "owner@example.com");
    fetchMock.mockImplementation(async (url: string) =>
      String(url).includes("api.resend.com")
        ? new Response(JSON.stringify({ id: "email-1" }), { status: 200 })
        : htmlResponse(html)
    );

    await scanAndSaveProduct(PRODUCT_URL, ACCOUNT_ID);

    const resendCall = fetchMock.mock.calls.find(([url]) => String(url).includes("api.resend.com"));
    expect(resendCall).toBeTruthy();
    const body = JSON.parse(resendCall![1].body);
    expect(body.html).toContain('src="https://m.media-amazon.com/images/I/watch.jpg"');
    expect(body.html).toContain("₹13,000");
    expect(body.html).toContain("Retailer-stated MRP");
    expect(body.html).toContain("₹15,999");
    expect(body.html).not.toContain("39% off MRP");
    expect(body.html).toContain('href="https://www.amazon.in/dp/B0DGJ9N27P"');
  });

  it("does not create auto-low events for guest products", async () => {
    const guestId = "3f9c1a2b-1234-4abc-9def-0123456789ab";
    const { alertInsertOne, productUpdateOne } = dbMock(existingProduct({ userId: guestId }));
    fetchMock.mockResolvedValue(htmlResponse(pricedHtml(9800)));

    await scanAndSaveProduct(PRODUCT_URL, guestId);

    expect(alertInsertOne).not.toHaveBeenCalled();
    expect(productUpdateOne.mock.calls[0][1].$set.autoLowAlertReached).toBeUndefined();
  });
});
