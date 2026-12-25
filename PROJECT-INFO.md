# PriceTracked — Project Info Sheet (source of truth for resume & portfolio summaries)

> **Purpose:** every fact an AI (or a person) needs to write a resume "Projects"
> entry or a portfolio project summary for PriceTracked — without reading the code.
> Generate prose from these facts only; do not invent beyond them. Tune length
> and tone to the target (resume = dense & quantified; portfolio = readable &
> story-driven).
>
> **Last reconciled with the code:** `2.2.10` (2026-12-20).

---

## 1. Project identity

| Field | Value |
|---|---|
| Name | **PriceTracked — Ecommerce Price Tracker** |
| Type | Full-stack web application (consumer price-tracking utility) |
| Author | ABu (`abustark` on GitHub) |
| Live site | https://pricetracked.vercel.app |
| Source | https://github.com/abustark/pricetracked |
| License | MIT (see `LICENSE`) |
| Status | Production-deployed on Vercel, actively maintained (2026, 89 commits on `main` per GitHub) |

**One-liners (pick by context):**
- *10 words:* Ecommerce price tracker with Google sign-in, history charts, cron rescans.
- *25 words:* PriceTracked is a Next.js + MongoDB price tracker for Amazon India, Flipkart, Myntra and AJIO with Google sign-in, guest watchlists, daily cron scans and SVG history charts.
- *Elevator pitch:* PriceTracked tracks ecommerce prices before you buy. Paste any product URL to record snapshots over time, see highest/lowest/typical prices with change frequency, get a BUY/WAIT verdict with deal score, set target alerts or automatic low-price email reminders, and let daily cron rescans keep history fresh. Guests keep a private browser watchlist that migrates to their Google account on sign-in.

---

## 2. Tech stack — exact versions

| Category | Technology | Version | Role |
|---|---|---|---|
| Framework | Next.js (App Router) | ^15.3.0 | SSR pages + API routes, Turbopack dev `:3010` |
| UI | React | ^19.0.0 | Server + client components (20 in `components/`) |
| UI DOM | react-dom | ^19.0.0 | Rendering |
| Language | TypeScript | ^5.8.0 | Strict, `tsc --noEmit` gate |
| Database | MongoDB Atlas | via `mongodb` ^6.16.0 driver (no ORM) | `products` + `price_samples` + `alert_events` + `price_events` + `compare_links` + `push_subscriptions` + `user_preferences` |
| Auth | Auth.js / NextAuth | ^5.0.0-beta.31 | Google OAuth, JWT sessions, `trustHost:true` |
| Auth helper | google-auth-library | ^11.1.0 | Popup code exchange + `verifyIdToken` |
| Validation | zod | ^3.24.3 | `POST /api/products {url}` schema |
| Web Push | web-push | ^4.0.0 | VAPID-gated browser push (honest unconfigured state until keys are set) |
| Hosting | Vercel Functions | `app/api/*` routes | Production deployment |
| Cron | Vercel Cron | `0 0 * * *` daily UTC → `GET /api/cron/scan` | Scheduled rescans (Hobby: daily maximum) |
| Styling | Custom CSS | `app/globals.css` 999 lines, no framework | Light/dark themes, paper `#f7f4ec` / dark `#0c1414` |
| Fonts | Geist, Geist_Mono, Fraunces, Playfair_Display | via Next fonts | Body / mono / display |
| Charts | Hand-rolled SVG | `PriceChart.tsx` 379 lines, no chart lib | 720×300 interactive chart, timestamp-scaled x-axis |
| SEO | metadataBase, OG ImageResponse, `icon.svg` | — | Discoverability |
| Lint | ESLint | ^9.25.0 + `eslint-config-next` | `bun run lint` |
| Tests | Vitest + Playwright | ^5.1.0 / ^1.66.0 | `bun run test` - 24 unit suites / 229 tests (I/O mocked); `bun run test:e2e` - Playwright Chromium smoke; `scripts/smoke.mjs` live HTTP check |
| CI | GitHub Actions | `.github/workflows/ci.yml` | `bun install --frozen-lockfile` → lint → typecheck → test → build → Playwright browser smoke |
| VCS | Git / GitHub | `main` only | 89 commits, trunk-based |

---

## 3. Architecture (how it fits together)

- **App Router + Auth.js + raw Mongo driver:** server components (`page.tsx`, `products/[id]/page.tsx`, `BuyAdviceCard`) read Mongo via `lib/db.ts` (global client caching, indexes for products/samples/alerts/price-events/compare-links/push-subscriptions/preferences) or the shared `lib/watchlist.ts` query layer; client components (`TrackForm`, `WatchlistTable`, `ProductChart`, `PriceChart`, `ChartRangeTabs`, `TargetPriceAlert`, `RescanButton`, `GoogleSignInPill`, `AlertsPanel`, `SettingsPanel`, `CompareLinks`, `SharePanel`, `PushSettings`, `ServiceWorkerRegister`) call the 17 API routes.
- **Two auth paths, one session cookie:** standard `[...nextauth]` handler plus a fast popup flow — `GoogleSignInPill` fetches a server-signed state token (`GET /api/auth/google/start`), opens Google OAuth (520×620) with an S256 PKCE challenge, `/auth/google/callback` posts the code to `POST /api/auth/google`, which verifies the server-bound state (HMAC, 10-min window, single-use nonce) before exchanging + verifying and sets the same `authjs.session-token` JWT cookie, then reloads.
- **History window + time axis:** `lib/history.ts` serves the latest 1,000 observed samples (chronological) plus full-range aggregates, and `lib/chart-scale.ts` scales the chart x-axis by timestamp so equal distance means equal elapsed time and gaps stay visible.
- **Guest-first with explicit claim:** signed-out visitors get an httpOnly `pricetracked-guest-id` UUID cookie (180d) via `getOrCreateViewer`; lists are guest-scoped with a sync banner. `getViewer()` is a **read-only** resolver; the guest→account move is an **explicit, idempotent operation** (`POST /api/claim`, `claimGuestProducts` in `lib/viewer.ts`) triggered once by a `claim-pending` cookie the auth flows set at the sign-in transition — atomic per-product claims, sample re-pointing on URL merges, and honest inline status (saved count / failure + retry) on the homepage. Guests never receive alert events (`lib/guest.ts`).
- **Scanner isolated:** `lib/scanner.ts` does direct fetch (Chrome/125 UA, 18s timeout, 3 attempts with 1s/2s backoff) then optional `SCRAPER_PROXY_*` render fallback chain (primary plus up to five `SCRAPER_PROXY_FALLBACK_<n>_*` providers tried in order); manual redirect handling (≤5 hops, re-validated each hop); 2 MB streaming body cap; non-HTML content-type rejection; parse order JSON-LD → OG price meta → store-specific regex (Flipkart/Amazon/Myntra/AJIO selectors) → generic `data-price/data-testid/commerce JSON`; **identity-bound parsing** — JSON-LD candidates are matched against the requested product's identity (ASIN/SKU/GTIN/id) and the scan fails closed on ambiguity; **offer-scoped availability** (`in_stock`/`out_of_stock`/`unknown` from the selected offer only); MRP variants, currency normalisation (`₹→INR`), blocked-page (<50KB + captcha/robot) detection. All fetch targets pass `lib/url-guard.ts` (protocol, no credentials, private-host blocklist + DNS-resolved public-IP check). Scan failures distinguish store/cloud-IP blocks: with no proxy configured the error states the store blocked the scan from the server and names `SCRAPER_PROXY_ENDPOINT`; with a proxy configured it reports that both paths were blocked. Every scan trigger (create, rescan, cron) flows through one claim → scan → release policy (`requestProductScan`/`scanClaimed`) with quota and cooldown enforcement. Replaceable without touching UI/analytics.
- **Paste-to-track link ingestion (`lib/stores.ts`):** `extractProductUrl` pulls the first `http(s)` URL out of mobile share-sheet text (`Check this out: https://dl.flipkart.com/s/...`), strips zero-width characters and trailing punctuation, and restores a missing scheme for bare store domains. `resolveSupportedProductUrl` canonicalises direct store URLs, follows app-link / shortener hosts (`dl.flipkart.com`, `fkrt.it`, `fkrt.co`, `amzn.in`, `amzn.to`, `a.co`, `amzn.eu`, `amzn.asia`, `myntr.it`, `ajiio.in`, `*.onelink.me` incl. `flipkart`/`myntra`/`ajioapps`/`amazon`, `*.app.link`, plus common shorteners like `bit.ly`) through ≤5 validated hops, and resolves destinations carried in query parameters (`deep_link_value`) or HTML/JS landing pages (meta refresh, canonical/`og:url`, `location.href`, inline JSON) when no 3xx redirect is returned. `POST /api/products` and `TrackForm` both accept pasted share text, not only strict URLs.
- **Daily scan pipeline with atomic claims:** `GET /api/cron/scan` (requires `CRON_SECRET` via query/header/Bearer) selects active due products owned by a real non-guest user, bounded to `CRON_SCAN_LIMIT` (default 10, max 50) and a ~45s wall-clock budget. Each product is claimed with an atomic `findOneAndUpdate` (`scanLockUntil`, 5-minute TTL — stale locks self-expire) before fetching, then the lock is released on success or failure. Manual rescans use the same claim, so cron and manual runs cannot double-scan. Failures keep the last valid price, record `lastError`/`lastAttemptAt`/`failureCount`, and retry at the effective cadence.
- **Scan quotas and cooldowns:** watchlist creation is bounded by `MAX_PRODUCTS_PER_USER` (default 20, cap 100) per viewer; manual rescans of the same product respect `SCAN_COOLDOWN_MS` (default 10 minutes, 0 disables) enforced before the scan lock is claimed.
- **Honest cadence:** `lib/schedule.ts` is the single source of truth — daily cron (`CRON_SCHEDULE`), 24h `CRON_CADENCE_HOURS`, effective cadence `max(scanEveryHours, 24)`, and the **dispatcher due-slot policy** (`nextDueSlot`) so the next scan is due from the cron slot boundary the attempt happened in — a scan finishing just after midnight is due at the very next daily run instead of drifting to ~48h. Vercel Hobby only permits daily cron, so the UI and defaults never advertise 6h.
- **Deal insight + MRP reference only (`2.2.10`):** `lib/price-insights.ts` computes the P75 usual price, real-drop threshold, confidence (building/emerging/established) and lowest-90d from genuine observations only; retailer-stated MRP is shown as reference only (`mrpSuspicious` flag for MRP >2.5× observed median or ≥80% off on a stable observed price); the scanner rejects single-scan jumps ≥80% (`scan_outlier`) and records drop/rise `price_events` for the product timeline. Products support manual cross-store compare links (`lib/compare.ts`, scanned honestly, cron-refreshed) and opt-in revocable read-only public share pages (`/share/[token]` + generated OG card, `noindex`); the app is an installable PWA with VAPID-gated browser push (signed-in accounts only; honest "not configured" state until keys are set). `/api/health` reports feature configuration and collection counts.
- **Genuine history only:** price statistics, charts and buy advice use only real observations (`direct`/`proxy` - `OBSERVED_SOURCES` in `lib/analytics.ts`). The former synthetic 6-point backfill (`mrp-baseline`/`historical`) was removed in `2.0.2`; new products start with one real scan and an honest "Gathering baseline" state, and `scripts/migrate-synthetic-history.mjs` removes legacy synthetic rows (dry-run → backup → delete/restore).
- **Price alerts (target + automatic low-price) with best-effort email:** `lib/alerts.ts` creates an event only on a genuine `direct`/`proxy` observation crossing a target (`shouldCreateAlertEvent`) or entering the automatic low-price zone, guarded by the product's `targetPriceReached` / `autoLowAlertReached` transition state plus a unique `{productId,target,observedAt}` index. Crossing events are **persisted before** state advances; a failed insert holds state back and retries next scan. `lib/deal-alerts.ts` defines the low-price math: normal tracked price = 75th percentile of genuine observations from the last 90 days once ≥5 observations span ≥7 days, else highest observed genuine price; low zone = current ≤ `floor(baseline × (1 − drop%))` (default 20%, `ALERT_LOW_DROP_PERCENT` 5–80); re-arms once price ≥ `ceil(baseline × (1 − (drop − 5)%))`. `lib/email.ts` sends Resend HTTP API emails when `RESEND_API_KEY` is configured (best-effort, 10s timeout, outcome recorded on the event); `lib/preferences.ts` stores the account email + `emailAlertsEnabled` toggle (default on; guests none; synced on home, claim, settings, alerts, product and write routes). Products with a target price set (active or paused) suppress the automatic rule so pausing silences all alerts. Events are listed on the watchlist (`AlertsPanel`), on `/alerts`, can be marked read/dismissed, show `Emailed`/`Email failed`, and cascade-delete with the product. `PATCH /api/preferences` toggles emails in `/settings`.
- **Observability + readiness:** `lib/log.ts` emits one-line JSON events (`scan_ok`, `scan_failed`, `cron_scan_summary`) with store, source, attempts, counts, duration and schedule — never URLs, tokens, emails or user ids. `GET /api/health` performs a MongoDB `ping` with a 3s timeout and returns 200 (`db:"up"`) or 503 (`db:"down"`) with `cache-control: no-store` and no secrets.
- **Write-endpoint rate limiting:** `lib/rate-limit.ts` is a zero-dependency in-memory fixed-window limiter keyed by caller IP (`x-forwarded-for` first hop, else `x-real-ip`). `POST /api/products` and `POST /api/claim` share a `track` bucket; `POST /api/products/[id]/scan` has its own `rescan` bucket. Over-limit requests get `429` with `Retry-After`, `X-RateLimit-Limit`, `X-RateLimit-Remaining` and `X-RateLimit-Reset` (default 20 requests / 60s, env-tunable via `RATE_LIMIT_MAX` / `RATE_LIMIT_WINDOW_MS`). Scope is honest: counters are best-effort per serverless instance (no shared store), while the per-viewer quota and rescan cooldown are the durable MongoDB-enforced limits.

---

## 4. Feature inventory (technical depth for bullet generation)

1. **Paste-to-track** — `POST /api/products {url}` accepts a clean product URL or pasted share-sheet text (first `http(s)` link is extracted; bare store domains get `https://`); resolves short/app links (`amzn.in/amzn.to/a.co/amzn.eu/amzn.asia`, `dl.flipkart.com/fkrt.it/fkrt.co`, `myntr.it`, `ajiio.in`, `*.onelink.me`, `*.app.link`, common shorteners) including query-embedded destinations and HTML/JS redirect pages, follows ≤5 redirects with per-hop validation, normalises (strips tracking params, canonicalises), asserts a safe public host via DNS checks, enforces the per-viewer product quota (`MAX_PRODUCTS_PER_USER`, default 20), then upserts by `{userId,normalizedUrl}`.
2. **4 dedicated + 1 generic adapters** — Amazon India, Flipkart, Myntra, AJIO regex paths plus schema.org/OG/generic fallback for the wider web; URL normalisation preserves `affid/asin/pid/sku/tag`.
3. **Price stats** — highest+date, lowest+date, most-common + %, change count, avg change frequency, current/stock/source; `calculatePriceStats` in `lib/analytics.ts`; mixed currencies are never averaged (latest observed currency wins). History endpoints serve the **latest** 1,000 samples with full-range count/extrema computed separately (`lib/history.ts`).
4. **Buy advice** — verdict `BUY NOW / FAIR PRICE / WAIT` with deal score /100, SVG gauge, headline + reason, trend (📉/📈/⚖️) + **range position** (observed-range position, not a percentile) + savings chips; thresholds ≥75 buy, ≥48 fair; a **minimum-evidence gate** (≥10 observations across ≥14 days) returns a "Building history" state instead of confident claims; single-sample `Gathering Baseline` state.
5. **Interactive SVG chart** — 720×300, **timestamp-scaled x-axis** (`lib/chart-scale.ts`), downsampled to 220 points (preserves first/last/min/max), MRP dashed line, live vs proxy dots, crosshair + keyboard (arrows/Home/End/Escape) inspection, ARIA summary, legend + snapshot count; wrapped by `ProductChart` with client-side 7D/30D/ALL range tabs that filter loaded snapshots without remounting the chart.
6. **Price alerts (target + automatic low-price) with email reminders** — `PATCH /api/products/:id`, number input + −5%/−10%/−15%/Lowest presets, progress bar, on/paused state, `🎯 Target Price Reached!` state, product-page automatic low-price baseline/threshold explainer, idempotent alert history on the watchlist and `/alerts` (read/dismiss, bulk mark-read, links to products, `Emailed`/`Email failed` status, cascade delete). Automatic emails fire when a genuine scan is ≥20% below the normal tracked price (P75 of ≥5 observations over ≥7 days, else highest observed), one per episode with 5-point hysteresis, and target emails fire once per crossing; `RESEND_API_KEY` enables Resend delivery, the `/settings` toggle turns emails off (in-app history remains).
7. **Manual rescan + reset** — `POST /api/products/:id/scan` claims the scan lock (409 when busy); `DELETE /api/products/:id/samples` confirms → clears samples + last-price metadata → next scan rebuilds genuine history.
8. **Guest-to-account migration (explicit, idempotent)** — private browser watchlist; the move to the Google account is an explicit `POST /api/claim` operation triggered once by the auth flows' `claim-pending` cookie, with atomic per-product claims, duplicate-merge by `normalizedUrl` (samples re-pointed, guest docs deleted), and honest inline status (saved count or failure + retry) — reads never mutate data; a failed watchlist load shows an honest service notice instead of a silently empty list.
10. **Google sign-in UX** — `G Sign in` pill, popup + blocked-popup redirect fallback, `details` account menu (avatar/name/email + server-action sign-out), `Sign-in setup` disabled state when creds missing.
11. **Dark/light theme** — `data-theme` + `localStorage pricetracked-theme`, FOUC-prevent inline script, `role=switch` toggle, per-scheme `themeColor`, reduced-motion support.
12. **Content + legal + settings** — `/how-it-works`, `/privacy`, `/terms`, standalone `/alerts`, `/settings` (appearance light/dark/system picker, account sign-out panel, email-reminder toggle + exact low-price rule explainer), iPhone-style `BackButton`, `SiteFooter` (Stores + Legal + `abufolio.vercel.app` credit), `not-found` page.
13. **Scraper-proxy support with fallback chain** — `SCRAPER_PROXY_ENDPOINT/TOKEN/URL_PARAM/TOKEN_PARAM/AUTH_HEADER` (query- or header-token styles) plus up to five `SCRAPER_PROXY_FALLBACK_<n>_*` providers tried in order when a provider fails (error, quota/blocked response, or no readable price); per-provider params inherit the primary values when unset, and provider options (e.g. country/render flags) live in the endpoint query string; manual redirects and same-origin validation. Retailers (Amazon India, Flipkart, Myntra, AJIO) block cloud/datacenter IPs including Vercel, so a configured proxy is the reliability path for production scans (ScraperAPI configured on the production deployment); scan errors say so explicitly instead of blaming the URL.
14. **Security** — per-user `{userId,normalizedUrl}` uniqueness, `viewer.userId`-scoped detail/update/rescan/delete queries (`notFound`/404 on cross-user), `CRON_SECRET` gate, SSRF/redirect/DNS safeguards, response-type/size limits, per-IP fixed-window rate limiting on public write endpoints (`429` + `Retry-After`), `sanitizeErrorMessage` (masks secrets, preserves bot/proxy/captcha hints, 200-char cap).
15. **Scheduler reliability** — atomic scan claim + stale-lock recovery, bounded batch/time budget, failure backoff with last-price preservation, distinct last-success vs last-attempt UI state.
16. **Tests + CI** — 24 Vitest suites (229 tests) with `fetch`/DNS/MongoDB mocked plus Playwright browser smoke tests (`tests/e2e/smoke.spec.ts`), a zero-dependency `scripts/smoke.mjs` live HTTP check (read-only or `--track` round trip), and GitHub Actions running lint → typecheck → test → build → Playwright smoke.
17. **Observability** — structured scan/cron JSON logs and a real readiness endpoint that pings MongoDB.
18. **Accessibility** — skip link, visible focus rings, 44px nav/control targets, keyboard-operable chart, labelled live regions, `aria-invalid`/`aria-describedby` form-error association, `prefers-reduced-motion` handling, WCAG-AA light/dark muted text.
19. **Watchlist management** — URL-driven search/store/status filters, latest/title/target sorting, 20-per-page pagination (`WatchlistTable` + `lib/watchlist.ts`), rescan/pause/remove row actions, chart range tabs, and standalone `/alerts` + `/settings` pages layered onto the original warm/teal landing + product design without changing its look.

---

## 5. Quality & testing

- **Unit tests (Vitest):** `bun run test` / `bun run test:watch`, configured in `vitest.config.mts` (node environment, `@` alias): analytics, schedule, stores/short-links + share-text extraction, URL guard, scanner parsing, scanner fetch, scanner identity, scanner scheduler, target-alert decision, alert lifecycle, alert durability, automatic low-price alerts, low-price math, alert emails, history, chart-scale, guest claim, claim route, auth state, auth Google route, route ownership, error sanitisation, rate limiting and watchlist queries. `fetch`, `node:dns/promises` and `@/lib/db` are mocked — no test touches the network, DNS or a real database.
- **Browser smoke tests (Playwright):** `playwright.config.ts` starts the dev server with placeholder env values and runs 7 Chromium tests in `tests/e2e/smoke.spec.ts` — landing-page render (hero heading, main navigation, paste-a-link form), theme switch persistence, `/how-it-works` navigation, standalone `/alerts` and `/settings` pages, legal pages, real HTTP 404 for an invalid product id, and 404 for an unknown route. Set `E2E_BASE_URL=https://pricetracked.vercel.app` to run the same tests against production.
- **Live HTTP smoke check:** `scripts/smoke.mjs` (`bun run smoke`) checks readiness, public pages, real 404s and — with `--track` — a full guest tracking round trip (POST product URL → stored observation → product page → cleanup DELETE).
- **Gates wired in CI:** `bun run lint` (ESLint `next/core-web-vitals`), `bun run typecheck` (`tsc --noEmit`, strict, ES2017, `@/*` alias), `bun run test`, `bun run build` (`next build`), then `bunx playwright install --with-deps chromium` + `bun run test:e2e`. All scripts run via Bun (repo rule 5); CI and Vercel install frozen from `bun.lock` (`bun install --frozen-lockfile`); `package-lock.json` removed in `2.1.1`. `.github/workflows/ci.yml` runs with placeholder env values and no real services; browser smoke tests stay on signed-out pages.
- **Docs in-repo:** `README.md` (badges, screenshots, setup, architecture, testing, deployment, provenance, alerts, rate limiting, observability, API, data model), `PROJECT-INFO.md`, `AGENTS.md`, `COMMIT-HISTORY.md`, `LICENSE` (MIT), `.env.example`.

---

## 6. Scale metrics (quantifiables)

- **120+** git-tracked files; **~13,500 lines** across TS/TSX/CSS files (largest `lib/scanner.ts`, `app/globals.css`, `lib/stores.ts`, `components/PriceChart.tsx`).
- **17 API route files / 26 exported method handlers** (+ NextAuth GET/POST) — including `POST /api/claim`, `GET/PATCH /api/preferences`, compare/share/push routes and `GET /api/email/unsubscribe`; `GET /api/products` supports queryable watchlist filters (`q/store/status/sort/page/limit`). Public write POSTs are per-IP rate limited in memory (default 20 req / 60s).
- **24 components** (server + client split: `TrackForm`, `WatchlistTable`, `ProductChart`, `ChartRangeTabs`, `SettingsPanel`, `PriceChart`, `AlertsPanel`, `ClaimWatchlist`, `BuyAdviceCard`, `TargetPriceAlert`, `RescanButton`, `ResetHistoryButton`, `ProductImage`, `AuthButton`, `AccountMenu`, `ThemeToggle`, `BackButton`, `GoogleSignInPill`, `SiteFooter`, `Icons`, `CompareLinks`, `SharePanel`, `PushSettings`, `ServiceWorkerRegister`), **26 lib modules** (incl. `lib/watchlist.ts`, `lib/rate-limit.ts`, `lib/deal-alerts.ts`, `lib/email.ts`, `lib/preferences.ts`, `lib/price-insights.ts`, `lib/price-events.ts`, `lib/compare.ts`, `lib/share.ts`, `lib/push.ts`, `lib/email-tokens.ts`), **9 app pages** (`/`, `/products/[id]`, `/how-it-works`, `/privacy`, `/terms`, `/alerts`, `/settings`, `/share/[token]`, `/auth/google/callback`) plus `layout`, `not-found`, `manifest`, `sw.js` and `opengraph-image` routes.
- **Test suite:** Vitest unit suites + 7 Playwright Chromium smoke tests + live HTTP smoke script (`scripts/smoke.mjs`).
- **7 collections** (`products`: unique `{userId,normalizedUrl}`, `{active,nextScanAt}`, `{userId,updatedAt}`, unique sparse `{shareToken}`; `price_samples`: `{productId,capturedAt}`, `{productId,price}`; `alert_events`: `{userId,observedAt}`, unique `{productId,target,observedAt}`; `price_events`: `{productId,observedAt}`; `compare_links`: `{productId,userId}`, unique `{productId,normalizedUrl}`; `push_subscriptions`: unique `{userId,endpoint}`; `user_preferences`: unique `{userId}`).
- **4 dedicated stores + 1 generic**; **3 demo chips** (iPhone 16, WH-1000XM5, Pegasus).
- Up to **1,000 observed samples** (`direct`/`proxy`) loaded per detail page, last **12** shown in "Recent scans"; chart downsamples to **220** points.
- Cron bounds: **10** products per run by default (**50** max) within a **45s** budget; **5-minute** stale-lock TTL; **20** tracked products per user by default (**100** max); **10-minute** rescan cooldown.
- **89 commits** on `main`.

---

## 7. Engineering practices worth mentioning

- Scanner/UI/analytics separation — `lib/scanner.ts` replaceable without touching watchlist or stats.
- Per-user isolation — unique compound index + scoped queries, fail-closed 404 on cross-user access across read/update/rescan/delete.
- Secret hygiene — `CRON_SECRET` gate with non-prod bypass only when unset; error sanitiser masks DB/auth secrets; logs exclude user data and URLs.
- SSRF + redirect safety — protocol/credential checks, private IPv4/IPv6 blocklist, DNS resolution requiring public addresses, ≤5 re-validated redirect hops, proxy same-origin enforcement.
- Reliability — atomic scan claim with stale-lock recovery, dispatcher due-slot scheduling, bounded batch/time budget, scan quotas/cooldowns, retry/backoff, last valid price preserved, distinct last-success vs last-attempt state; the guest→account move is an explicit idempotent operation (atomic per-product claims) with visible status and retry.
- Evidence over estimates — genuine observations only (`direct`/`proxy`), identity-bound parsing with fail-closed ambiguity, offer-scoped availability, explicit "Gathering baseline" state, range-position (not percentile) advice with a minimum-evidence gate, no synthetic history, honest "Illustrative chart" label and retailer-MRP caveat.
- Testability — pure helpers (`parseProductHtml`, `looksBlocked`, `isRetryableFetchError`, `buildDueProductFilter`, `shouldCreateAlertEvent`) and mocked I/O keep the unit suite deterministic.
- Degradation by design — proxy fallback, blocked-page detection, service-unavailable watchlist notice, `Sign-in setup` state instead of a broken avatar.
- Single-query discipline — detail loads product + up to 1,000 samples in two scoped reads; dashboard lists 50 with ISO-serialised dates.
- Keyboard + ARIA — pointer + keyboard chart inspection, live regions, labelled controls, 44px targets, associated form errors.
- Trunk-based Git workflow; AI-assisted development governed by in-repo agent rules (`AGENTS.md`).

---

## 8. ATS / keyword tags

price tracker, ecommerce analytics, Next.js 15, App Router, React 19, TypeScript, server components, client components, REST API, MongoDB, NoSQL, Auth.js, NextAuth, Google OAuth, OAuth PKCE, JWT sessions, Vercel Functions, Vercel Cron, web scraping, HTML parsing, JSON-LD, Open Graph, rate limiting, SSRF protection, DNS rebinding protection, distributed scan locks, idempotent claim operations, structured logging, health checks, Vitest, GitHub Actions, CI/CD, data visualisation, SVG charts, time-axis scaling, responsive design, dark mode, accessibility (ARIA, WCAG), SEO, Open Graph images, zod validation, ESLint, Git/GitHub.

---

## 9. Ready-made examples (regenerate freely — facts only)

**Resume bullets:**
- Built an ecommerce price tracker (Next.js 15 App Router, React 19, TypeScript, MongoDB driver) for Amazon India, Flipkart, Myntra and AJIO plus a generic JSON-LD/OG fallback, with short-link resolution, DNS-aware SSRF-safe normalisation and identity-bound parsing that matches structured-data candidates to the requested product and fails closed on ambiguity.
- Designed a scraper→upsert pipeline (Chrome UA, 18s×3 attempts, proxy fallback, store-specific + generic parsing, MRP/currency/offer-scoped availability extraction) with per-user `{userId,normalizedUrl}` uniqueness, per-user quotas, rescan cooldowns, and daily Vercel Cron rescans bounded to 10 products per run (max 50) inside a 45s budget on a dispatcher due-slot schedule.
- Added atomic scan claiming with a 5-minute stale-lock TTL, bounded batch/time budgets, retry/backoff, failure counters and last-valid-price preservation so cron and manual rescans cannot double-scan, plus an explicit idempotent guest→account watchlist claim with visible status and retry.
- Implemented Google OAuth via Auth.js (standard handler + fast popup code-exchange flow) with server-bound single-use state and S256 PKCE, guest UUID watchlists that merge into accounts on sign-in, plus idempotent target-price and automatic low-price alerts (75th-percentile baseline, 20% low threshold, hysteresis re-arm) with best-effort email reminders and manual rescan/history-reset actions.
- Created a hand-rolled SVG price chart (timestamp-scaled x-axis, 220-point downsampling, MRP overlay, crosshair + keyboard inspection) with highest/lowest/mode/change-frequency stats and a coverage-qualified BUY/FAIR/WAIT verdict with deal score.
- Shipped a themed responsive app (custom CSS design system, dark/light with FOUC guard, 6 pages, SEO/OG images) on Vercel; gated by ESLint, `tsc --noEmit`, a 24-suite Vitest unit suite (229 tests), Playwright Chromium smoke tests and a GitHub Actions pipeline, with per-IP write rate limiting, structured scan/cron logs and a MongoDB readiness endpoint.

**Resume project paragraph (3 lines):** Ecommerce price tracker built with Next.js 15, React 19 and MongoDB, deployed on Vercel with daily cron rescans. Features dedicated Amazon/Flipkart/Myntra/AJIO adapters plus generic fallback, Google sign-in with guest-to-account watchlist migration, and an interactive SVG history chart with buy advice, target alerts and automatic low-price email reminders. Ships as a themed responsive app with 17 API routes, manual cross-store compare links, revocable read-only share pages, installable PWA + VAPID-gated browser push, per-user isolation, atomic scan locks and strict TypeScript + ESLint + Vitest gates.

**Portfolio card (title + ~30 words + stack):** PriceTracked — paste any product link to track its price over time, see highs/lows/trends with a buy verdict, set target alerts, and let daily scans keep history fresh. Guest mode included. `Next.js · React · MongoDB · Auth.js · Vercel`

**Tone/length guide for the AI:** Frame impact as user capability + the hardest engineering problem solved (no business KPIs). Resume = 3–5 dense bullets or one 3-line paragraph, lead with verbs and numbers, keywords from §8; portfolio = friendly paragraph + feature list + stack chips, mention the 4-store adapters, the guest-claim flow, and the hand-rolled chart; real-user/business metrics do not exist - never invent them. PWA install + browser push are implemented (`app/manifest.ts`, `public/sw.js`, VAPID-gated push in `lib/push.ts`/`components/PushSettings.tsx`); push stays unconfigured until VAPID env vars are set on the deployment, so say that rather than claiming push delivery is live. Email reminders are best-effort via Resend and require `RESEND_API_KEY` on the deployment; say that rather than claiming guaranteed delivery. Browser coverage is Playwright smoke tests (signed-out pages and real 404s); live price tracking is verified separately by `scripts/smoke.mjs --track`.
