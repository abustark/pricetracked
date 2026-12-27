# PriceTracked

[![CI](https://github.com/abustark/pricetracked/actions/workflows/ci.yml/badge.svg)](https://github.com/abustark/pricetracked/actions/workflows/ci.yml)
[![Live demo](https://img.shields.io/badge/live-pricetracked.vercel.app-000000?logo=vercel&logoColor=white)](https://pricetracked.vercel.app/)
[![Next.js 15](https://img.shields.io/badge/Next.js-15-000000?logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

> 📄 **[`PROJECT-INFO.md`](PROJECT-INFO.md)** — machine-readable project facts (stack + exact versions, architecture, metrics, keyword tags) designed so an AI can generate resume entries and portfolio project summaries from it alone.

> **Live demo:** https://pricetracked.vercel.app/  
> **Repo:** https://github.com/abustark/pricetracked

PriceTracked is a Vercel-ready ecommerce price tracker with a warm cream + teal "Warm Liquid Glass" interface, a landing page (compact hero + paste-a-link tracker with an abstract sample history preview) and dedicated product history pages. It has dedicated extraction paths for Amazon India, Flipkart, Myntra and AJIO, plus a generic structured-data adapter for product pages across the wider web. Guests can track products in a browser-scoped watchlist and move it into their Google account on sign-in; signed-in users get target-price and automatic low-price alerts (in-app inbox plus best-effort email reminders), a searchable watchlist with rescan/pause/remove actions, appearance controls (light/dark/system + glass intensity), account data export and deletion, and PWA install + browser push settings.

Paste one product URL to record price snapshots over time and report:

- highest tracked price and date
- lowest tracked price and date
- most common tracked price
- how many times the price changed
- average change frequency once enough history exists
- current price, stock state and scan source for recent observations

The generic adapter first looks for schema.org Product/Offer JSON-LD, then Open Graph price metadata, then common `data-price`, `data-testid` and commerce JSON fields. Dedicated store adapters can be added without changing the watchlist or analytics UI.

## Tech Stack

- Next.js 15 App Router + React 19 + TypeScript (strict)
- MongoDB Atlas (raw `mongodb` driver, no ORM)
- Auth.js / NextAuth (Google OAuth + server-bound popup PKCE flow)
- Vercel Functions + daily Vercel Cron (`0 0 * * *`, Hobby-safe)
- Hand-rolled SVG chart and custom CSS design system (no UI/chart libraries)
- Vitest unit tests + Playwright browser smoke tests + GitHub Actions CI

## Architecture

```mermaid
flowchart LR
  user[Browser] --> app[Next.js 15 App Router]
  app --> rsc[Server components + API routes]
  rsc --> mongo[(MongoDB Atlas<br/>products · price_samples · alert_events)]
  rsc --> scanner[lib/scanner.ts]
  scanner --> stores[Amazon.in · Flipkart · Myntra · AJIO<br/>+ generic JSON-LD / OG / data-* adapter]
  scanner -. optional .-> proxy[SCRAPER_PROXY_* render provider]
  cron[Vercel Cron 0 0 * * *] --> cronRoute[GET /api/cron/scan]
  cronRoute --> scanner
  cronRoute --> mongo
```

- **Scanner isolation:** `lib/scanner.ts` handles fetching, redirect/DNS/SSRF validation, identity-bound HTML parsing and availability extraction. `lib/analytics.ts`, `lib/history.ts` and `lib/chart-scale.ts` turn stored observations into stats, buy advice and the timestamp-scaled chart axis without knowing how prices were fetched.
- **Single scan policy:** every trigger (track, manual rescan, cron) flows through the same atomic claim → scan → release path, with a 5-minute stale-lock TTL, per-user product quota and manual-rescan cooldown.
- **Watchlist & settings:** shared sticky glass header + mobile tab bar; URL-driven search/store/status filters, latest/title/target/real-drop/lowest-90d sorting, 20-per-page pagination, sparkline cards and rescan/pause/remove row actions (`WatchlistTable`); product charts switch between 7D/30D/ALL windows client-side (`ProductChart` + `ChartRangeTabs`); `/alerts` inbox with filters, read/unread and pagination; `/settings` with theme light/dark/system + glass intensity (standard/clear/solid), account sign-out, email reminders, PWA install + browser push, JSON data export and guarded account deletion.
- **Genuine history only:** charts and advice use `direct`/`proxy` observations only - no synthetic rows. Deal insight (P75 usual price, real-drop threshold, confidence, lowest 90d) and the product price-change timeline use only genuine scans; retailer-stated MRP is shown as reference only and suspicious MRPs are flagged.
- **Compare, share, PWA:** product pages support manually added cross-store compare links (each scanned with the same honest scanner and refreshed by cron), an opt-in revocable public read-only `/share/[token]` page with a generated OG card (no account/alerts/edit access, `noindex`), and an installable PWA with Web Push (VAPID-gated, signed-in accounts only).

## Local Setup

```bash
bun install
cp .env.example .env.local
bun run dev
```

Set these environment variables:

```bash
MONGODB_URI=mongodb+srv://USER:PASSWORD@cluster.mongodb.net/price_tracker?retryWrites=true&w=majority
MONGODB_DB=price_tracker
CRON_SECRET=replace-with-a-long-random-secret
AUTH_SECRET=replace-with-a-long-random-auth-secret
AUTH_URL=http://localhost:3010
GOOGLE_CLIENT_ID=your-google-oauth-client-id
GOOGLE_CLIENT_SECRET=your-google-oauth-client-secret
```

Optional tuning variables (see `.env.example`): `CRON_SCAN_LIMIT` (products per cron run, default 20, max 50), `CRON_TIME_BUDGET_MS` (cron wall-clock budget, default 45,000, max 300,000), `MAX_PRODUCTS_PER_USER` (watchlist quota per viewer, default 20, max 100), `SCAN_COOLDOWN_MS` (manual-rescan cooldown, default 600,000, `0` disables), `RATE_LIMIT_MAX` / `RATE_LIMIT_WINDOW_MS` (write-endpoint rate limit, default 20 requests per 60s), `SCRAPER_PROXY_*` provider settings documented under [Scraping Notes](#scraping-notes), the alert-email settings `RESEND_API_KEY`, `ALERT_EMAIL_FROM` (optional verified sender), `ALERT_EMAIL_TO` (optional fixed recipient), `APP_BASE_URL` (optional links base), `ALERT_LOW_DROP_PERCENT` (default 20, range 5-80), `EMAIL_TOKEN_SECRET` (optional unsubscribe-link HMAC secret, falls back to `AUTH_SECRET`/`CRON_SECRET`), and the browser-push VAPID keys `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (generate with `bunx web-push generate-vapid-keys`; until set, Settings shows an honest "not configured" state).

Open `http://localhost:3010`, paste a product URL, and the app will scan and save the first price sample. Signed-out visitors keep a private watchlist in their browser; sign in with Google before tracking if you need access across devices.

## Testing

Unit tests use **Vitest** (`vitest.config.mts`) and never touch the network, DNS or MongoDB — `fetch`, `node:dns/promises` and the database are mocked, and only fixture HTML is parsed.

```bash
bun run test          # single run (unit suites)
bun run test:watch
```

Coverage includes price parsing (JSON-LD, Open Graph, every store adapter, generic fallback, missing/malformed prices, currency normalisation), **parser identity binding and offer-scoped availability**, URL and SSRF safety, **mobile share-link extraction / app-link resolution**, analytics provenance plus mixed-currency handling, scanner retry/blocked/proxy/redirect/size handling, **dispatcher due-slot scheduling, scan quotas/cooldowns**, target-alert crossings, **alert durability**, **automatic low-price math and scanner hysteresis**, **alert email building/delivery**, **history window queries and chart time-axis scaling**, **OAuth server-bound state/PKCE**, **explicit idempotent guest-claim + visible status**, **write-endpoint rate limiting**, route ownership and error sanitisation.

**Browser smoke tests (Playwright):** `playwright.config.ts` starts the dev server with placeholder env values and runs `tests/e2e/smoke.spec.ts` in Chromium — landing-page render (hero heading, navigation, paste-a-link form), skip link, theme persistence, `/how-it-works` navigation, header quick-add sheet open/Escape close with focus return, standalone `/alerts` and `/settings` pages, settings theme/glass controls, mobile tab bar navigation, legal pages, offline fallback, share 404 and real HTTP 404s for bad product ids and unknown routes.

```bash
bunx playwright install chromium   # once locally (CI installs Chromium too)
bun run test:e2e                   # local dev server on :3010
E2E_BASE_URL=https://pricetracked.vercel.app bun run test:e2e   # against production
```

**Live HTTP smoke check:** `scripts/smoke.mjs` is a zero-dependency check for any running deployment - readiness, public pages, real 404s and (with `--track`) a full guest tracking round trip: live scan → stored observation → product page → cleanup delete.

```bash
bun run smoke                                                            # local :3010
bun run smoke -- --base https://pricetracked.vercel.app --track          # production tracking check
```

CI (`.github/workflows/ci.yml`) runs `bun install --frozen-lockfile`, lint, typecheck, unit tests, a production build, then Playwright browser smoke tests on every push and pull request. The workflow uses placeholder env values only; no test connects to a real database or store.

## Google Sign In

PriceTracked uses Auth.js/NextAuth Google OAuth so tracked product links are saved to the signed-in user and available across devices.

Create OAuth credentials in Google Cloud Console and add this redirect URI:

```text
http://localhost:3010/api/auth/callback/google
```

For Vercel production, also add:

```text
https://your-vercel-domain.vercel.app/api/auth/callback/google
```

Set the same `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `AUTH_SECRET`, and production `AUTH_URL` in Vercel environment variables.

**Popup sign-in transaction binding:** the fast popup flow (styled pill → Google consent → `/auth/google/callback`) no longer trusts a client-side-only `state`. The client fetches a server-signed state token from `GET /api/auth/google/start` before opening Google; the code is only exchanged at `POST /api/auth/google` when the returned state verifies (HMAC signature, 10-minute window, single-use nonce) and the exchange carries the PKCE `code_verifier` for the S256 challenge (`lib/auth-state.ts`). A code captured from any other source is rejected with `400`.

**Guest→account watchlist claim:** `getViewer()` is a read-only resolver — it never mutates the database. The move of a signed-out browser watchlist into the signed-in Google account is an explicit, idempotent operation: the auth flows set a short-lived `claim-pending` cookie when a session is established with a guest cookie present, and `POST /api/claim` then moves the products (atomic per-product claims, duplicate URLs merged with samples re-pointed). The homepage shows honest inline status — a saved count or a failure with a retry — instead of a silent zero.

## Deployment

1. Push this folder to a GitHub repository.
2. Import the repo in Vercel.
3. Add the environment variables from `.env.example`.
4. Deploy.

The included `vercel.json` registers a cron job:

```json
{
  "path": "/api/cron/scan",
  "schedule": "0 0 * * *"
}
```

Vercel Cron sends an HTTP `GET` request to the configured path in production. The schedule runs in UTC. Vercel Hobby projects are limited to daily cron jobs; on Pro you can change the schedule back to every 6 hours with `0 */6 * * *`.

> **Scheduler constraint (Vercel Hobby):** this project runs on the free Hobby plan, which permits **daily cron only** (`0 0 * * *`). Scans therefore happen at most once per day in production regardless of the per-product `scanEveryHours` setting. The UI always shows the **effective** cadence — `max(scanEveryHours, 24)` from `lib/schedule.ts` — so products never advertise a 6-hour cadence they cannot get. Only after upgrading to Pro may the schedule become `0 */6 * * *`.
>
> **Due-slot policy:** the next scan is scheduled from the dispatcher slot boundary the attempt happened in (`nextDueSlot()` in `lib/schedule.ts`), never from "completion time + cadence". A scan finishing just after midnight is therefore due at the very next daily run instead of drifting out of it (~48h), and a mid-day manual rescan never silently postpones the scheduled freshness.

**Cron run safety:** each cron run scans at most `CRON_SCAN_LIMIT` products (default 20, max 50) sequentially within a ~45s wall-clock budget (`CRON_TIME_BUDGET_MS`). Due products are ordered round-robin by last attempt/scan time so every active product gets its turn over runs. Before any fetch, a product is claimed with an atomic `scanLockUntil` lock (5-minute TTL, stale locks self-expire) via `claimProductScan()` — overlapping cron runs and manual rescans cannot double-scan the same product. Failed scans preserve the last valid price, record `lastError`/`lastAttemptAt`, and retry at the next scheduled run; the product page shows the last successful scan separately from the last failed attempt. A 3-hour stale grace (`STALE_GRACE_HOURS`) keeps a normal ~24-27h gap between daily runs from flashing "Check delayed".

**Scan quotas and cooldowns:** every scan trigger (track-create, manual rescan, cron) flows through the same claim → scan → release policy (`requestProductScan()` / `scanClaimed()`). Watchlist creation is bounded by `MAX_PRODUCTS_PER_USER` (default 20, cap 100) per viewer — which also bounds guest creation — and manual rescans of the same product respect a cooldown (`SCAN_COOLDOWN_MS`, default 10 minutes, 0 disables) enforced before the scan lock is claimed.

## Rate Limiting

Public write endpoints are guarded by a lightweight, zero-dependency fixed-window limiter (`lib/rate-limit.ts`), keyed by caller IP (`x-forwarded-for` first hop, then `x-real-ip`):

- `POST /api/products` and `POST /api/claim` share the `track` bucket;
- `POST /api/products/[id]/scan` uses the `rescan` bucket;
- over the limit returns `429 { error }` with `Retry-After`, `X-RateLimit-Limit`, `X-RateLimit-Remaining` and `X-RateLimit-Reset` headers.

Defaults are **20 requests per 60 seconds per IP** (`RATE_LIMIT_MAX`, `RATE_LIMIT_WINDOW_MS`). The limiter is intentionally honest about scope: counters live in memory per serverless instance, so it is best-effort abuse protection on a warm instance, not a distributed quota — the per-viewer product quota (`MAX_PRODUCTS_PER_USER`) and rescan cooldown (`SCAN_COOLDOWN_MS`) are the durable limits stored in MongoDB.

## Observability

Operational events are emitted as single-line JSON (`lib/log.ts`) so Vercel log drains can parse them: `scan_ok` (store, source, attempts, duration), `scan_failed` (store, duration, short reason), `alert_email` (kind, result/status only) and `cron_scan_summary` (scanned/ok/failed/skipped, duration, schedule). Events never include URLs, cookies, tokens, emails, names or user ids.

Readiness is exposed at `GET /api/health`: it pings MongoDB and returns `200 {status:"ok",db:"up",...}` or `503 {status:"degraded",db:"down",...}`. The response contains no secrets, connection strings or error details and is sent with `cache-control: no-store`.

## Price History Provenance

All statistics, charts and buy advice are computed from **genuine observations only** — samples with source `direct` or `proxy` written by real scans (`OBSERVED_SOURCES` in `lib/analytics.ts`). The former six-point synthetic baseline (sources `historical` / `mrp-baseline`, generated from MRP factors) was removed in `2.0.2`: it is no longer created, no longer displayed, and excluded from every statistic. A newly tracked product starts with exactly one real observation and an honest "Gathering baseline" advice state until more scans accumulate.

Legacy synthetic rows in existing databases are removed with:

```bash
# 1. Dry run (default) — prints counts by source, deletes nothing
node scripts/migrate-synthetic-history.mjs

# 2. Execute — writes a JSON backup, deletes matching synthetic samples,
#    unsets the retired historyBackfilled flags on affected products
node scripts/migrate-synthetic-history.mjs --execute

# 3. Rollback — re-inserts the backed-up documents (original _ids preserved)
node scripts/migrate-synthetic-history.mjs --restore=backup-synthetic-history-<timestamp>.json
```

The script only deletes records whose `source` is `historical` or `mrp-baseline` (with a positive numeric price and a past `capturedAt`); `direct`/`proxy` observations are never touched. It is idempotent — re-running `--execute` after success deletes 0 documents. Requires `MONGODB_URI` (and optionally `MONGODB_DB`, default `price_tracker`).

## Target Price Alerts & Email Reminders

Alerts are shown in the app and — when `RESEND_API_KEY` is configured and the signed-in account has email reminders on (default) — emailed to the account's Google email. Push notifications are not implemented.

**Email setup (free tier):** create a Resend API key and set `RESEND_API_KEY` (optionally `ALERT_EMAIL_FROM` for a verified sender, `ALERT_EMAIL_TO` to route every alert to one address, `APP_BASE_URL` for links). Without `RESEND_API_KEY`, alert emails are skipped as `unconfigured`; in-app alerts still work. The account email is stored at sign-in/home, watchlist claim, track, update, settings, alerts and product view because cron scans run without a session. Guests never receive alerts or email. Email delivery is best-effort: the alert event is persisted first, failures never fail a scan, and the outcome (`sent`, `failed`, `disabled`, `unconfigured`, `no_recipient`) is recorded on the event. Turn reminders off in `/settings`.

**Automatic low-price rule (exact math):**

- **Normal tracked price (baseline):** from genuine `direct`/`proxy` observations in the last 90 days, the **75th percentile** once there are at least **5 observations spanning 7+ days**; before that, the **highest genuine observed price**.
- **Low zone:** current genuine price ≤ `floor(baseline × (1 − drop%))`, with `drop = 20%` by default (`ALERT_LOW_DROP_PERCENT` can be set 5–80, e.g. 25 or 30).
- **One email per episode:** after firing, the alert stays disarmed until the price recovers to ≥ `ceil(baseline × (1 − (drop − 5)%))` (15% below normal by default). Sitting low never re-emails. The disarmed state is `autoLowAlertReached` on the product, and a failed alert insert holds it back so the next genuine scan retries.
- **Example (Casio GBD-200):** tracked around ₹12,500 normal → low zone starts at ₹10,000 (20% below); ₹9,800 or ₹6,000 emails once; if it stays at ₹10,000 it stays disarmed until price recovers to about ₹10,625.
- Products with a **target price set** (active or paused) follow the target rule instead (no double emails); pausing a target suppresses all email alerts for that product, and clearing the target re-enables automatic low-price emails.

**Target-price alerts:**

- Each product can have one target price plus an enabled/paused state (`targetPrice`, `targetAlertEnabled`).
- A scan creates an alert event **only** when a genuine `direct`/`proxy` observation crosses the price from above the target to at-or-below it, **and** the alert is enabled. Repeated scans below the target never create duplicates — the product's `targetPriceReached` transition state is the idempotency guard, backed by a unique `{productId, target, observedAt}` index.
- **Durability:** the crossing event is persisted *before* the reached state advances. If the alert insert fails, `targetPriceReached` stays `false` and the next genuine scan retries the crossing (the event insert is idempotent) instead of losing the alert permanently.
- Setting a target while the current price is already at or below it shows the reached state immediately (with copy explaining the price was already below the target); it does not fabricate a crossing event.
- Pausing keeps the target and price tracking but suppresses new alerts until resumed.
- The watchlist shows a compact alert history (`AlertsPanel`), and the standalone `/alerts` page shows the same history: each event links to its product, can be marked read or dismissed, shows whether an email was sent or failed, and can be bulk-marked read. Deleting a product deletes its alert events. Signed-out/guest tracking has no alert history surface.

## Parsing, History & Honest Labels

- **Identity-bound parsing:** structured-data candidates are matched against the product identity in the requested URL (ASIN/SKU/GTIN/product id). A recommendation JSON-LD that appears before the main product no longer wins; when several priced candidates exist and none matches, the scan fails closed instead of saving an arbitrary plausible price. The extraction method and identity-verified flag are recorded on each observation.
- **Offer-scoped availability:** stock is read from the *selected* offer's structured availability and stored as `in_stock` / `out_of_stock` / `unknown`. `unknown` is never inferred from whole-page text, so a footer or recommendation cannot flip the main product to "out of stock".
- **Latest-window history:** product history endpoints return the **latest** 1,000 observed samples (chronological), never the earliest thousand; full-history count and extrema are computed separately via `lib/history.ts` so statistics stay correct as history grows. The chart x-axis is **timestamp-scaled** (`lib/chart-scale.ts`) — equal distance means equal elapsed time, and gaps stay visible.
- **Honest labels:** the advice statistic is a **range position** within the observed min–max, not a statistical percentile. Buy advice requires a minimum evidence gate (10 observations across 14+ days); below that the product page shows "Building history" instead of confident claims. The homepage hero chart is labelled **Illustrative chart**. Retailer MRP is shown as retailer-stated information, never as a genuine drop — the `/how-it-works` page explains the observed-history math and why MRP can be inflated.

## Scraping Notes

Direct HTML fetching can be blocked by ecommerce anti-bot systems. Amazon India, Flipkart, Myntra and AJIO routinely block requests from cloud/datacenter IPs (including Vercel Functions), so scans from a deployed instance usually need a render proxy to succeed. The scanner is intentionally isolated in `lib/scanner.ts` so you can replace or enhance it without changing the UI or analytics.

Paste-to-track accepts mobile app share links and share-sheet text, not just clean product URLs: it extracts the first `http(s)` link from pasted text, restores a missing scheme for known store domains, and follows app-link / shortener hosts — Amazon (`amzn.in`, `amzn.to`, `a.co`, `amzn.eu`, `amzn.asia`, `amazon.onelink.me`), Flipkart (`dl.flipkart.com`, `fkrt.it`, `fkrt.co`, `flipkart.onelink.me`), Myntra (`myntr.it`, `myntra.onelink.me`) and AJIO (`ajiio.in`, `ajioapps.onelink.me`) plus generic `*.onelink.me` / `*.app.link` — including 3xx redirects and HTML/JS landing pages that carry the destination in a query parameter or meta/JS redirect.

For production reliability, configure a legal scraping/rendering provider and set:

```bash
SCRAPER_PROXY_ENDPOINT=https://your-provider.example/render
SCRAPER_PROXY_TOKEN=your-token
SCRAPER_PROXY_URL_PARAM=url
SCRAPER_PROXY_TOKEN_PARAM=token
```

The proxy endpoint should accept the product URL as a query parameter and return rendered HTML. If your provider uses a different target URL parameter, change `SCRAPER_PROXY_URL_PARAM`.

If your provider expects the API key in a header instead of a query parameter, set:

```bash
SCRAPER_PROXY_AUTH_HEADER=x-api-key
```

When `SCRAPER_PROXY_AUTH_HEADER` is set, the app sends `SCRAPER_PROXY_TOKEN` in that header and does not append the token query parameter.

Examples:

```bash
# Query-token style
SCRAPER_PROXY_ENDPOINT=https://proxy.example/render
SCRAPER_PROXY_URL_PARAM=url
SCRAPER_PROXY_TOKEN_PARAM=api_key
SCRAPER_PROXY_TOKEN=your-api-key

# Header-token style
SCRAPER_PROXY_ENDPOINT=https://proxy.example/render
SCRAPER_PROXY_URL_PARAM=target
SCRAPER_PROXY_AUTH_HEADER=x-api-key
SCRAPER_PROXY_TOKEN=your-api-key
```

### Proxy fallback chain

You can add up to five fallback providers with `SCRAPER_PROXY_FALLBACK_<n>_*` (`n` = 1..5). The scanner tries them in order whenever the direct fetch fails to return a readable price and the previous provider fails (error, quota/HTTP 403/429, blocked render, or no readable price):

```bash
# Fallback 1 — example: ScrapingBee
SCRAPER_PROXY_FALLBACK_1_ENDPOINT=https://app.scrapingbee.com/api/v1/?render_js=true
SCRAPER_PROXY_FALLBACK_1_TOKEN=your-scrapingbee-key
SCRAPER_PROXY_FALLBACK_1_URL_PARAM=url
SCRAPER_PROXY_FALLBACK_1_TOKEN_PARAM=api_key

# Fallback 2 — example: Scrapingdog
SCRAPER_PROXY_FALLBACK_2_ENDPOINT=https://api.scrapingdog.com/scrape?dynamic=false
SCRAPER_PROXY_FALLBACK_2_TOKEN=your-scrapingdog-key
SCRAPER_PROXY_FALLBACK_2_TOKEN_PARAM=api_key
```

Each fallback accepts `ENDPOINT`, `TOKEN`, `URL_PARAM`, `TOKEN_PARAM` and `AUTH_HEADER`; any of `URL_PARAM` / `TOKEN_PARAM` / `AUTH_HEADER` you leave unset inherits the primary `SCRAPER_PROXY_*` value, then the defaults `url` / `token`. Provider-specific options (render flags, country, etc.) go in the endpoint query string, e.g. `https://api.scraperapi.com/?country_code=in`. A failing provider fails over immediately; a provider returning a valid, readable price wins and is recorded as a genuine `proxy` observation.

## API

Track a product:

```http
POST /api/products
Content-Type: application/json

{ "url": "https://www.amazon.in/..." }
```

Move a signed-out browser watchlist into the signed-in account (explicit, idempotent — runs once after sign-in):

```http
POST /api/claim
```

List products:

```http
GET /api/products
```

Get detail, samples and stats:

```http
GET /api/products/:id
```

Update target price / alert state, or delete the product:

```http
PATCH  /api/products/:id   # {"targetPrice": 12999, "targetAlertEnabled": true}
DELETE /api/products/:id
```

Manual rescan:

```http
POST /api/products/:id/scan
```

Clear observed history (then rescan rebuilds it):

```http
DELETE /api/products/:id/samples
```

Cron scan:

```http
GET /api/cron/scan
```

For manual cron calls outside Vercel Cron, pass `?token=<CRON_SECRET>` or the `x-cron-secret` header.

Write endpoints (`POST /api/products`, `POST /api/products/:id/scan`, `POST /api/claim`) are rate limited per IP (default 20 requests / 60s) and answer `429` with `Retry-After` when exceeded — see [Rate Limiting](#rate-limiting).

Readiness check:

```http
GET /api/health
```

In-app + email alerts (signed-in users only):

```http
GET    /api/alerts                          # ?filter=all|unread|target|auto&page=1&limit=20
GET    /api/alerts?count=unread             # lightweight unread count for nav badge
PATCH  /api/alerts                          # {"id": "...", "read": true|false}, {"all": true} or {"all": true, "read": false}
DELETE /api/alerts?id=<alertId>             # dismiss one alert
GET    /api/preferences                     # email reminder preference + stored account email
PATCH  /api/preferences                     # {"emailAlertsEnabled": true|false}
```

Account data (signed-in users only):

```http
GET    /api/account/export   # machine-readable JSON export of products, genuine samples, alerts, compare links and preferences
DELETE /api/account          # delete the account's stored data and sign out
```

## Data Model

`products`

- normalized product URL
- store key
- title and image
- last price and scan metadata
- scan interval, next scan time, last attempt, failure count and scan lock
- optional target price, reached state and alert enabled state
- automatic low-price hysteresis state (`autoLowAlertReached`)

`price_samples`

- product id
- price and currency
- captured date
- stock status when detected
- source: direct or proxy

`alert_events`

- product id and owning user id
- kind: `target` or `auto_low`
- target/threshold, baseline normal price, drop percentage, observed price/currency
- observation time, read state and email delivery outcome (`emailStatus`, `emailedAt`)
- removed automatically when the product (or its owner's account data) is deleted

`user_preferences`

- user id and stored Google account email
- `emailAlertsEnabled` toggle (default on; guests have no record)

## Legal and Operational Notes

Check each store's terms and applicable law before running a public tracker at scale. Use reasonable scan intervals, do not bypass access controls, and prefer official/affiliate/product APIs when available.

## License

[MIT](LICENSE) © 2026 Basith AbuSyed (abustark).
