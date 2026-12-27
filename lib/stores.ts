import {
  EMBEDDED_URL_PATTERNS,
  MAX_SHORT_LINK_HOPS,
  SHORT_LINK_BODY_CAP,
  STORE_DOMAINS,
  assertNoUrlCredentials,
  assertWebProtocol,
  canonicalizeStoreUrl,
  detectShortLinkStore,
  detectStore,
  extractProductUrl,
  isSafePublicHostname,
  isShortLinkHost
} from "@/lib/store-shared";

export * from "@/lib/store-shared";

export async function resolveSupportedProductUrl(input: string): Promise<string> {
  const extracted = extractProductUrl(input);
  if (!extracted) {
    throw new Error("Paste a public product link from any ecommerce store.");
  }

  const url = new URL(extracted);
  assertWebProtocol(url);
  assertNoUrlCredentials(url);

  const directStore = detectStore(extracted);
  if (directStore) {
    return canonicalizeStoreUrl(extracted, directStore);
  }

  const shortLinkStore = detectShortLinkStore(extracted);
  if (!shortLinkStore && !isShortLinkHost(extracted)) {
    throw new Error("Paste a public product link from any ecommerce store.");
  }

  const resolvedUrl = await followKnownShortLink(extracted);
  const resolvedStore = detectStore(resolvedUrl);
  if (!resolvedStore || (shortLinkStore && resolvedStore !== shortLinkStore && resolvedStore !== "other")) {
    throw new Error("The short link did not resolve to a supported ecommerce product page.");
  }

  return canonicalizeStoreUrl(resolvedUrl, resolvedStore);
}

async function followKnownShortLink(input: string): Promise<string> {
  let current = input;

  for (let hop = 0; hop < MAX_SHORT_LINK_HOPS; hop += 1) {
    assertSafeShortLinkHop(current);

    // Some app-link URLs carry the destination in a query parameter instead of redirecting.
    const fromQuery = embeddedStoreUrlFromQuery(current);
    if (fromQuery) return fromQuery;

    let response = await fetchRedirect(current, "HEAD");

    // Some shorteners reject HEAD; retry the same hop with GET (still manual).
    if (!isRedirectStatus(response.status)) {
      response = await fetchRedirect(current, "GET");
    }

    if (isRedirectStatus(response.status)) {
      const location = response.headers.get("location");
      if (!location) break;
      current = new URL(location, current).toString();
      if (detectStore(current)) return current;
      if (!isShortLinkHost(current)) break;
      continue;
    }

    // Mobile app links / deferred-deeplink pages often answer 200 with an HTML
    // or JS redirect to the store product page instead of a 3xx Location.
    const html = await readLimitedText(response, SHORT_LINK_BODY_CAP);
    const embedded = findEmbeddedStoreUrl(html);
    if (embedded) return embedded;
    break;
  }

  if (detectStore(current)) return current;

  throw new Error("Could not resolve this short link. Paste the final product URL if the short link fails.");
}

function embeddedStoreUrlFromQuery(input: string): string | null {
  try {
    const url = new URL(input);
    for (const value of url.searchParams.values()) {
      if (!/^https?:\/\//i.test(value.trim())) continue;
      const candidate = extractProductUrl(value);
      if (!candidate) continue;
      const store = detectStore(candidate);
      if (store && store !== "other" && !isShortLinkHost(candidate)) {
        return canonicalizeStoreUrl(candidate, store);
      }
    }
  } catch {
    // Malformed query — fall through to network resolution.
  }
  return null;
}

function findEmbeddedStoreUrl(html: string): string | null {
  const text = html
    .replace(/\\u002[fF]/g, "/")
    .replace(/\\\//g, "/")
    .replace(/&amp;/gi, "&");

  for (const pattern of EMBEDDED_URL_PATTERNS) {
    const raw = pattern.exec(text)?.[1];
    if (!raw) continue;
    const candidate = extractProductUrl(safeDecode(raw));
    if (!candidate) continue;
    const store = detectStore(candidate);
    if (store && store !== "other" && !isShortLinkHost(candidate)) {
      return canonicalizeStoreUrl(candidate, store);
    }
  }

  const storeUrlPattern = new RegExp(
    `https?:\\/\\/(?:www\\.)?(?:${STORE_DOMAINS.join("|")})\\/[^\\s"'<>\\\\]+`,
    "gi"
  );
  for (const match of text.match(storeUrlPattern) ?? []) {
    const candidate = extractProductUrl(match);
    if (!candidate) continue;
    const store = detectStore(candidate);
    if (!store || store === "other" || isShortLinkHost(candidate)) continue;
    if (new URL(candidate).pathname.replace(/\/+$/, "").length > 1) {
      return canonicalizeStoreUrl(candidate, store);
    }
  }

  return null;
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

async function readLimitedText(response: Response, cap: number): Promise<string> {
  const contentType = (response.headers.get("content-type") || "").toLowerCase();
  if (contentType && !/html|text|json|javascript/i.test(contentType)) return "";

  const body = response.body;
  if (!body) return "";

  const reader = body.getReader();
  const decoder = new TextDecoder();
  let received = 0;
  let output = "";

  try {
    while (received < cap) {
      const { done, value } = await reader.read();
      if (done) break;
      received += value.byteLength;
      output += decoder.decode(value, { stream: true });
      if (received >= cap) break;
    }
  } catch {
    // Partial body is still useful for embedded-redirect extraction.
  } finally {
    try {
      await reader.cancel();
    } catch {
      // Stream already closed.
    }
  }

  return output + decoder.decode();
}

function isRedirectStatus(status: number): boolean {
  return status >= 300 && status < 400;
}

function assertSafeShortLinkHop(input: string): void {
  const url = new URL(input);
  assertWebProtocol(url);
  assertNoUrlCredentials(url);
  if (!isSafePublicHostname(url.hostname)) {
    throw new Error("The short link redirected to a non-public host.");
  }
}

async function fetchRedirect(input: string, method: "GET" | "HEAD") {
  try {
    return await fetch(input, {
      method,
      redirect: "manual",
      headers: {
        accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
        "accept-language": "en-IN,en-US;q=0.9,en;q=0.8",
        "cache-control": "no-cache",
        pragma: "no-cache",
        "user-agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36"
      },
      cache: "no-store"
    });
  } catch {
    if (method === "HEAD") {
      return fetchRedirect(input, "GET");
    }
    throw new Error("Could not resolve this short link. Paste the final product URL if the short link fails.");
  }
}
