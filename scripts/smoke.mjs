#!/usr/bin/env node
/**
 * Zero-dependency HTTP smoke check for a running PriceTracked deployment.
 *
 *   bun scripts/smoke.mjs                          # check the local dev server
 *   bun scripts/smoke.mjs --base https://pricetracked.vercel.app
 *   bun scripts/smoke.mjs --base https://pricetracked.vercel.app --track
 *
 * Default checks are read-only: readiness, public pages, PWA manifest/service worker and 404 handling.
 * `--track` additionally runs a real guest price-tracking
 * flow (POST a product URL -> verify the stored observation and product page
 * -> delete the product again), which exercises live scraping end to end.
 */
const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const option = (name, fallback) => {
  const index = args.indexOf(name);
  return index !== -1 && args[index + 1] ? args[index + 1] : fallback;
};

const BASE = option("--base", process.env.SMOKE_BASE_URL || "http://localhost:3010").replace(/\/+$/, "");
const TRACK = flag("--track");
const PRODUCT_URL = option(
  "--url",
  "https://www.amazon.in/iPhone-16-128-GB-Control/dp/B0DGJHBX5Y"
);
const GUEST_COOKIE = "pricetracked-guest-id";

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function request(path, init) {
  const response = await fetch(`${BASE}${path}`, {
    redirect: "follow",
    signal: AbortSignal.timeout(45000),
    ...init
  });
  const text = await response.text();
  return { response, text };
}

async function check(name, fn) {
  const startedAt = Date.now();
  try {
    const detail = await fn();
    passed += 1;
    console.log(`PASS  ${name} (${Date.now() - startedAt}ms)${detail ? ` - ${detail}` : ""}`);
    return true;
  } catch (error) {
    failed += 1;
    console.log(`FAIL  ${name} (${Date.now() - startedAt}ms) - ${error instanceof Error ? error.message : String(error)}`);
    return false;
  }
}

function readGuestCookie(response) {
  const cookies =
    typeof response.headers.getSetCookie === "function"
      ? response.headers.getSetCookie()
      : [response.headers.get("set-cookie") || ""];
  for (const cookie of cookies) {
    const match = cookie.match(new RegExp(`${GUEST_COOKIE}=([^;]+)`));
    if (match) return match[1];
  }
  return null;
}

console.log(`PriceTracked smoke check -> ${BASE}\n`);

await check("readiness /api/health reports database up", async () => {
  const { response, text } = await request("/api/health");
  assert(response.status === 200, `expected 200, got ${response.status}`);
  const body = JSON.parse(text);
  assert(body.status === "ok", `status is ${body.status}`);
  assert(body.db === "up", `db is ${body.db}`);
  return `db=${body.db} schedule=${body.schedule}`;
});

for (const [path, marker] of [
  ["/", "Track prices"],
  ["/alerts", "Alerts"],
  ["/settings", "Settings"],
  ["/how-it-works", "PriceTracked"],
  ["/privacy", "Privacy"],
  ["/terms", "Terms"]
]) {
  await check(`page ${path} renders`, async () => {
    const { response, text } = await request(path);
    assert(response.status === 200, `expected 200, got ${response.status}`);
    const type = response.headers.get("content-type") || "";
    assert(type.includes("text/html"), `unexpected content-type ${type}`);
    assert(text.includes(marker), `missing expected content "${marker}"`);
  });
}

await check("unknown route returns a real 404", async () => {
  const { response } = await request(`/definitely-not-a-page-${Date.now()}`);
  assert(response.status === 404, `expected 404, got ${response.status}`);
});

await check("invalid product page returns a real 404", async () => {
  const { response } = await request("/products/not-an-id");
  assert(response.status === 404, `expected 404, got ${response.status}`);
});

await check("removed recent-drops feed returns 404", async () => {
  const { response } = await request("/api/recent-drops");
  assert(response.status === 404, `expected 404, got ${response.status}`);
});

await check("PWA manifest is served", async () => {
  const { response, text } = await request("/manifest.webmanifest");
  assert(response.status === 200, `expected 200, got ${response.status}`);
  assert(text.includes("PriceTracked"), "manifest missing app name");
  assert(text.includes("display_override"), "manifest missing display_override");
  assert(text.includes("shortcuts"), "manifest missing shortcuts");
});

await check("service worker is served", async () => {
  const { response, text } = await request("/sw.js");
  assert(response.status === 200, `expected 200, got ${response.status}`);
  assert(text.includes("addEventListener"), "service worker missing listener");
  assert(text.includes("SKIP_WAITING"), "service worker missing update flow");
});

await check("offline fallback page renders", async () => {
  const { response, text } = await request("/offline");
  assert(response.status === 200, `expected 200, got ${response.status}`);
  assert(text.includes("You") && text.includes("offline"), "offline page missing expected copy");
});

await check("robots and sitemap are served", async () => {
  const robots = await request("/robots.txt");
  assert(robots.response.status === 200, `robots expected 200, got ${robots.response.status}`);
  const sitemap = await request("/sitemap.xml");
  assert(sitemap.response.status === 200, `sitemap expected 200, got ${sitemap.response.status}`);
  assert(sitemap.text.includes("/how-it-works"), "sitemap missing public pages");
});

await check("alerts API requires sign-in", async () => {
  const { response, text } = await request("/api/alerts?count=unread");
  assert(response.status === 401, `expected 401, got ${response.status}`);
  const body = JSON.parse(text);
  assert(body.unreadCount === 0, `expected unreadCount 0, got ${body.unreadCount}`);
});

await check("account export API requires sign-in", async () => {
  const { response } = await request("/api/account/export");
  assert(response.status === 401, `expected 401, got ${response.status}`);
});

await check("unknown share token returns a real 404", async () => {
  const { response } = await request("/share/invalid-share-token-0000");
  assert(response.status === 404, `expected 404, got ${response.status}`);
});

if (TRACK) {
  let productId = null;
  let cookieHeader = null;

  const cleanup = async () => {
    if (!productId || !cookieHeader) return;
    try {
      const { response } = await request(`/api/products/${productId}`, {
        method: "DELETE",
        headers: { cookie: cookieHeader }
      });
      console.log(`      cleanup DELETE /api/products/${productId} -> ${response.status}`);
    } catch (error) {
      console.log(`      cleanup failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  };

  try {
    await check("track a product as a guest (live scan)", async () => {
      const { response, text } = await request("/api/products", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: PRODUCT_URL })
      });
      assert(response.status === 200, `expected 200, got ${response.status}: ${text.slice(0, 200)}`);
      const guestId = readGuestCookie(response);
      assert(guestId, "response did not set a guest cookie");
      cookieHeader = `${GUEST_COOKIE}=${guestId}`;

      const body = JSON.parse(text);
      const product = body.product;
      assert(product && typeof product._id === "string", "missing product id");
      assert(typeof product.lastPrice === "number" && product.lastPrice > 0, `invalid price ${product.lastPrice}`);
      productId = product._id;
      return `id=${productId} price=${product.currency} ${product.lastPrice} source=${product.store}`;
    });

    if (productId) {
      await check("stored observation is readable via /api/products/:id", async () => {
        const { response, text } = await request(`/api/products/${productId}`, {
          headers: { cookie: cookieHeader }
        });
        assert(response.status === 200, `expected 200, got ${response.status}`);
        const body = JSON.parse(text);
        assert(body.product && body.product._id === productId, "product id mismatch");
        assert(body.samples.length >= 1, "no price samples stored");
        assert(body.samples[0].source === "direct" || body.samples[0].source === "proxy", "unexpected sample source");
        return `${body.samples.length} sample(s), ${body.stats.sampleCount} observed`;
      });

      await check("product detail page renders with the observation", async () => {
        const { response, text } = await request(`/products/${productId}`, {
          headers: { cookie: cookieHeader }
        });
        assert(response.status === 200, `expected 200, got ${response.status}`);
        assert(text.includes("Price history"), "missing price history section");
        assert(!text.includes("Product not found"), "page rendered a not-found state");
      });
    }
  } finally {
    await cleanup();
  }

  if (productId) {
    await check("deleted guest product is gone", async () => {
      const { response } = await request(`/api/products/${productId}`, {
        headers: { cookie: cookieHeader }
      });
      assert(response.status === 404, `expected 404, got ${response.status}`);
    });
  }
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
