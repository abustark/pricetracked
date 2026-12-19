import type { StoreKey } from "@/lib/types";

const STORE_HOSTS: Record<Exclude<StoreKey, "other">, string[]> = {
  amazon: ["amazon.in", "www.amazon.in", "smile.amazon.in"],
  flipkart: ["flipkart.com", "www.flipkart.com"],
  myntra: ["myntra.com", "www.myntra.com"],
  ajio: ["ajio.com", "www.ajio.com"]
};

const SHORT_LINK_HOSTS: Partial<Record<Exclude<StoreKey, "other">, string[]>> = {
  amazon: ["amzn.in", "amzn.to", "a.co", "amzn.eu", "amzn.asia", "amazon.onelink.me", "amazon.app.link"],
  flipkart: ["fkrt.it", "fkrt.co", "dl.flipkart.com", "dl.dl.flipkart.com", "flipkart.onelink.me", "flipkart.app.link"],
  myntra: ["myntr.it", "myntra.onelink.me", "myntra.app.link"],
  ajio: ["ajiio.in", "ajioapps.onelink.me", "ajio.onelink.me", "ajio.app.link"]
};

/** Brand-agnostic app-link / link-shortener hosts. Any subdomain is followed
 * (the destination host decides the store). */
const GENERIC_SHORT_LINK_HOSTS = [
  "onelink.me",
  "app.link",
  "bit.ly",
  "tinyurl.com",
  "t.co",
  "goo.gl",
  "rb.gy",
  "cutt.ly",
  "shorturl.at",
  "tiny.cc",
  "s.id",
  "is.gd",
  "v.gd",
  "lnk.to"
];

const MAX_SHORT_LINK_HOPS = 5;
const SHORT_LINK_BODY_CAP = 64_000;
const STORE_DOMAINS = ["amazon\\.in", "flipkart\\.com", "myntra\\.com", "ajio\\.com"];

const EMBEDDED_URL_PATTERNS: RegExp[] = [
  /<meta[^>]+http-equiv\s*=\s*["']?refresh["']?[^>]*content\s*=\s*["'][^"']*?url=([^"'>\s]+)/i,
  /<meta[^>]+content\s*=\s*["'][^"']*?url=([^"'>\s]+)[^>]*http-equiv\s*=\s*["']?refresh/i,
  /<link[^>]+rel\s*=\s*["'][^"']*canonical[^"']*["'][^>]*href\s*=\s*["']([^"']+)["']/i,
  /<meta[^>]+property\s*=\s*["']og:url["'][^>]*content\s*=\s*["']([^"']+)["']/i,
  /<meta[^>]+content\s*=\s*["']([^"']+)["'][^>]*property\s*=\s*["']og:url["']/i,
  /(?:window\.)?location(?:\.href|\.replace|\.assign)?\s*(?:=|\()\s*["']([^"']+)["']/i,
  /"deep_link_value"\s*:\s*"([^"]+)"/i,
  /"url"\s*:\s*"(https?:[^"]+)"/i
];

const KEEP_PARAMS = new Set([
  "affExtParam1",
  "affExtParam2",
  "affid",
  "asin",
  "lid",
  "marketplace",
  "pid",
  "psc",
  "sku",
  "tag",
  "th",
  "variant"
].map((key) => key.toLowerCase()));

function hostMatches(hostname: string, suffix: string): boolean {
  return hostname === suffix || hostname.endsWith(`.${suffix}`);
}

function isShortLinkHostname(hostname: string): boolean {
  const normalized = normalizeHostname(hostname);
  const known = Object.values(SHORT_LINK_HOSTS).some((hosts) =>
    hosts?.some((host) => hostMatches(normalized, host))
  );
  return known || GENERIC_SHORT_LINK_HOSTS.some((host) => hostMatches(normalized, host));
}

/** True when the URL host is an app-link or link-shortener host that must be
 * followed before scanning. */
export function isShortLinkHost(input: string): boolean {
  try {
    return isShortLinkHostname(normalizeHostname(new URL(input).hostname));
  } catch {
    return false;
  }
}

export function extractProductUrl(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const cleaned = input.replace(/[\u200B-\u200D\uFEFF\u2060]/g, "").trim();
  if (!cleaned) return null;

  const schemeMatch = cleaned.match(/https?:\/\/[^\s<>"'`]+/i);
  if (schemeMatch) {
    return cleanExtractedUrl(schemeMatch[0]);
  }

  // Mobile share sheets often drop the scheme (e.g. "www.flipkart.com/.../p/itm...").
  const bareMatch = cleaned.match(
    /(?:^|\s)((?:www\.|m\.|dl\.)?(?:amazon\.in|flipkart\.com|myntra\.com|ajio\.com|amzn\.in|amzn\.to|fkrt\.it|myntr\.it|ajiio\.in|([a-z0-9-]+\.)?onelink\.me|([a-z0-9-]+\.)?app\.link)\/[^\s<>"'`]+)/i
  );
  if (bareMatch) {
    return cleanExtractedUrl(`https://${bareMatch[1]}`);
  }

  return null;
}

function cleanExtractedUrl(raw: string): string | null {
  const trimmed = raw.replace(/[)\].,;:!?'"”’]+$/g, "");
  try {
    const url = new URL(trimmed);
    if (!["http:", "https:"].includes(url.protocol)) return null;
    return url.toString();
  } catch {
    return null;
  }
}

/** Return a known adapter, or the generic ecommerce adapter for any public domain. */
export function detectStore(input: string): StoreKey | null {
  try {
    const url = new URL(input);
    if (!isSafePublicHostname(url.hostname)) return null;
    const hostname = normalizeHostname(url.hostname);
    const match = Object.entries(STORE_HOSTS).find(([, hosts]) => hosts.includes(hostname));
    if (match) return match[0] as StoreKey;
    if (isShortLinkHostname(hostname)) return null;
    return "other";
  } catch {
    return null;
  }
}

export function detectShortLinkStore(input: string): Exclude<StoreKey, "other"> | null {
  try {
    const hostname = normalizeHostname(new URL(input).hostname);
    const match = Object.entries(SHORT_LINK_HOSTS).find(([, hosts]) =>
      hosts?.some((host) => hostMatches(hostname, host))
    );
    return (match?.[0] as Exclude<StoreKey, "other"> | undefined) ?? null;
  } catch {
    return null;
  }
}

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

export function normalizeProductUrl(input: string): string {
  const url = new URL(input);
  url.hash = "";

  [...url.searchParams.keys()].forEach((key) => {
    if (!KEEP_PARAMS.has(key.toLowerCase())) {
      url.searchParams.delete(key);
    }
  });

  const store = detectStore(url.toString());
  return store ? canonicalizeStoreUrl(url.toString(), store) : url.toString();
}

export function assertAllowedProductUrl(input: string): { store: StoreKey; normalizedUrl: string } {
  const url = new URL(input);
  assertWebProtocol(url);
  assertNoUrlCredentials(url);

  const store = detectStore(input);
  if (!store) {
    throw new Error("Paste a public product link from any ecommerce store.");
  }

  return { store, normalizedUrl: normalizeProductUrl(input) };
}

/** Only intended web protocols may be fetched. */
export function assertWebProtocol(url: URL): void {
  if (!["https:", "http:"].includes(url.protocol)) {
    throw new Error("Only http and https product links are supported.");
  }
}

/** Reject URLs with embedded credentials (`user:pass@host`) outright. */
export function assertNoUrlCredentials(url: URL): void {
  if (url.username || url.password) {
    throw new Error("Product URLs with embedded credentials are not supported.");
  }
}

export function getStoreLabel(store: StoreKey, url?: string, storedLabel?: string): string {
  if (storedLabel) return storedLabel;
  if (store === "amazon") return "Amazon";
  if (store === "flipkart") return "Flipkart";
  if (store === "myntra") return "Myntra";
  if (store === "ajio") return "AJIO";

  try {
    return new URL(url || "").hostname.replace(/^www\./i, "");
  } catch {
    return "Online store";
  }
}

function normalizeHostname(hostname: string): string {
  return hostname.toLowerCase().replace(/^m\./, "www.");
}

export function canonicalizeStoreUrl(input: string, store: StoreKey): string {
  const url = new URL(input);
  url.protocol = "https:";

  if (store === "flipkart") {
    url.hostname = "www.flipkart.com";
  }

  if (store === "amazon" && url.hostname.toLowerCase() === "amazon.in") {
    url.hostname = "www.amazon.in";
  }

  url.hash = "";
  return url.toString();
}

/**
 * String-level safety check for a hostname OR a literal IP address.
 * Rejects localhost/link-local site names and every private, loopback,
 * link-local, CGNAT, benchmark, multicast or reserved IPv4/IPv6 form,
 * including numeric encodings (decimal `2130706433`, hex `0x7f000001`,
 * octal `0177.0.0.1`) and IPv4-mapped IPv6. Fails closed on malformed
 * numeric hosts. This alone is NOT a complete SSRF defence — pair it with
 * DNS resolution checks (lib/url-guard.ts) before fetching.
 */
export function isSafePublicHostname(hostname: string): boolean {
  const value = hostname.toLowerCase().trim().replace(/^\[|\]$/g, "").replace(/\.+$/, "");
  if (!value) return false;
  if (value === "localhost" || value.endsWith(".localhost") || value.endsWith(".local") || value.endsWith(".internal") || value.endsWith(".home.arpa")) {
    return false;
  }

  // IPv6 literal (URL.hostname keeps brackets stripped here via the replace above,
  // and a raw hostname can still contain colons).
  if (value.includes(":")) return isSafePublicIpv6(value);

  // Dotted-quad IPv4 literal (incl. hex/octal octet encodings, e.g.
  // 8.8.8.8 or 0x7f.0.0.1) — classify it properly.
  if (isIpv4Like(value)) return isSafePublicIpv4(value);

  // Any other purely numeric host — decimal/hex single-integer encodings
  // (2130706433, 0x7f000001) or short 1–3-part numeric forms — is never a
  // store hostname. A public store hostname always contains a letter.
  if (/^0x[0-9a-f]+$/.test(value) || !/[a-z]/.test(value)) return false;

  return true;
}

function isIpv4Like(value: string): boolean {
  const parts = value.split(".");
  if (parts.length === 4) {
    return parts.every((part) => /^\d+$/.test(part) || /^0x[0-9a-f]+$/i.test(part));
  }
  // Legacy 1–3 part numeric forms (a, a.b, a.b.c) — never valid store hosts.
  return false;
}

function parseIpPart(part: string): number | null {
  if (/^0x[0-9a-f]+$/i.test(part)) {
    const parsed = parseInt(part, 16);
    return Number.isFinite(parsed) && parsed <= 255 ? parsed : null;
  }
  if (/^0\d+$/.test(part)) {
    const parsed = parseInt(part, 8); // octal form, e.g. 0177 = 127
    return Number.isFinite(parsed) && parsed <= 255 ? parsed : null;
  }
  const parsed = Number(part);
  return Number.isInteger(parsed) && parsed >= 0 && parsed <= 255 ? parsed : null;
}

function isSafePublicIpv4(value: string): boolean {
  const parts = value.split(".");
  let octets: number[];

  if (parts.length === 4) {
    const parsed = parts.map(parseIpPart);
    // Malformed numeric components (overflowing octet, bad hex/octal) fail closed.
    if (parsed.some((octet) => octet === null)) return false;
    octets = parsed as number[];
  } else {
    return false; // unreachable — isIpv4Like gated above; kept for safety
  }

  const [a, b, c] = octets;
  if (a === 0 || a === 10 || a === 127) return false; // this-network, private, loopback
  if (a === 169 && b === 254) return false; // link-local
  if (a === 172 && b >= 16 && b <= 31) return false; // private
  if (a === 192 && b === 168) return false; // private
  if (a === 100 && b >= 64 && b <= 127) return false; // CGNAT 100.64.0.0/10
  if (a === 192 && b === 0 && c === 0) return false; // IETF protocol assignments
  if (a === 198 && (b === 18 || b === 19)) return false; // benchmarking
  if (a === 203 && b === 0 && c === 113) return false; // documentation
  if (a >= 224) return false; // multicast (224-239), reserved, broadcast (255)
  return true;
}

function isSafePublicIpv6(value: string): boolean {
  const v = value.toLowerCase();
  if (v === "::" || v === "::1") return false; // unspecified, loopback

  // IPv4-mapped / IPv4-compatible (::ffff:a.b.c.d) — treat fail-closed.
  if (v.includes("::ffff:")) return false;
  const embeddedV4 = v.match(/(\d+\.\d+\.\d+\.\d+)$/);
  if (embeddedV4) return false;

  // link-local fe80::/10, unique-local fc00::/7, multicast ff00::/8
  if (/^fe[89ab]/.test(v)) return false;
  if (/^f[cd]/.test(v)) return false;
  if (/^ff/.test(v)) return false;

  // documentation 2001:db8::/32, 6to4 2002::/16 (embeds arbitrary IPv4), Teredo 2001::/32
  if (v.startsWith("2001:db8:")) return false;
  if (v.startsWith("2002:")) return false;
  if (v.startsWith("2001:0:")) return false;

  // Only global unicast (first hextet 2xxx/3xxx, minus the blocks above) passes.
  const firstHextet = v.split(":")[0];
  if (!/^[23][0-9a-f]{3}$/.test(firstHextet)) return false;

  return true;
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
