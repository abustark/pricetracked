# Owner Decisions — PriceTracked (Phase 0 record)

> Recorded **2026-11-25** from the owner's answers to the Phase 0 decision
> questions. These decisions scope every phase after Phase 1. **Revisit if the
> audience, budget or data-source policy changes.**

## 1. Operating mode — personal use + small recruiter cohort, not mainstream

**Decision:** The app is for the owner only for now, with Google sign-in access
given to a small group of recruiters. It is **not** a mainstream public app.

**Implications:**
- No public-pilot infrastructure: no multi-tenant scale-out, no public-scale
  abuse/rate-limiting, no public job queue or worker fleet.
- Access control is the existing Google OAuth sign-in; the owner controls who
  can sign in through the OAuth client/account credentials.
- The plan's **shared product catalog / multi-user history migration**
  (originally Phase 2) is **de-scoped** — not justified at this scale. Private
  per-user watchlists (already implemented) remain the model.
- Decision is marked **"for now"**: revisit if the user base grows beyond a
  small cohort.

## 2. Data source — direct retailer scraping + existing scraper proxy

**Decision:** Direct retailer fetching and the scraper/render proxy the site
has used so far are the permitted sources.

**Implications:**
- **No PriceHistoryApp data import and no historical-data licensing**; the
  plan's licensing work (Phase 5) is dropped. Never bulk-import that data
  without a written licence.
- Store terms still apply: keep reasonable scan cadence, no access-control
  bypass. The existing `SCRAPER_PROXY_*` render fallback stays the reliability
  path for anti-bot-blocked pages.

## 3. Budget — free only

**Decision:** No paid services; stay on the free tier everywhere.

**Implications:**
- Vercel Hobby (daily cron only) and MongoDB Atlas free tier remain the
  deployment targets.
- No paid queue, notification or provider services. Any future durable-job
  work must be free-tier compatible or it is deferred.

## 4. Notification channel — in-app + best-effort email (revised 2026-12-20)

**Decision (original, 2026-11-25):** Alerts are in-app/site only. No email, no push.
**Decision (revised, 2026-12-20):** Owner asked for email reminders when a tracked
product drops to a genuinely low price (about 20–30% below its normal/OG price).
Alerts stay in-app and are **also emailed** through a free-tier provider
(Resend HTTP API) to the signed-in Google account email. No push notifications.

**Implications:**
- In-app alert events remain the durable record and are persisted before any
  state advances or email is attempted; email is an additional reminder.
- Recipient = Google account `email` stored at sign-in/home, watchlist claim,
  track/PATCH, settings, alerts and product view because cron scans have no
  user session. Guests never receive alerts or email.
- Delivery is best-effort and requires `RESEND_API_KEY` (optional
  `ALERT_EMAIL_FROM`, `ALERT_EMAIL_TO`, `APP_BASE_URL`). Unconfigured or failed
  delivery never breaks a scan and is recorded on the alert event honestly.
- **Automatic low-price rule (exact math):** from genuine `direct`/`proxy`
  observations in the last 90 days, baseline = 75th percentile once there are
  ≥5 observations spanning ≥7 days, otherwise the highest genuine observed
  price. Low zone = current price ≤ `floor(baseline × (1 − drop%))`, default
  `drop = 20%` (`ALERT_LOW_DROP_PERCENT` tunes 5–80%). One email per low-price
  episode; the alert re-arms once the price is ≥ `ceil(baseline × (1 − (drop −
  5)%))` (15% below normal by default), so a price sitting low never spams.
- Products with a target price set (active or paused) follow the user's target
  rule instead, so the two rules never double-email the same drop and pausing
  silences every alert. Clearing the target re-enables automatic low-price
  emails. A target crossing emails once per crossing too.
- PriceHistoryApp data importing remains forbidden (§2).

## 5. UI/UX upgrade decisions (recorded 2026-12-27, `2.2.14`)

- **Design direction:** keep the warm cream + teal identity and evolve it into the 2026 "Warm Liquid Glass" language (glass chrome with frosted solid content surfaces; reduced-transparency/solid fallbacks). Use plain "Liquid Glass" naming only — no OS version names.
- **Signed-out hero:** abstract observed-history visual with no realistic currency numbers; replace example product chips with a read-only sample-shape preview (not real products or live prices).
- **Stale/cron honesty:** add a 3-hour stale grace so normal daily gaps (~24–27h) are not flagged, and order due products round-robin so every active product is scanned within cadence on Vercel Hobby daily cron.
- **Account data:** full data export (JSON: watchlist, genuine observations, alerts, compare links, preferences) and guarded account deletion in Settings, with matching Privacy copy.
- **Execution order:** implement phases easy → hard as planned; no feature removals; all guardrails preserved (free tier only, genuine `direct`/`proxy` observations only, MRP reference only, no synthetic history, no homepage suggested-drops feed, no fake ratings/stats/env-var names in UI).
- **Verification:** local gates/screenshots/servers run only when the owner explicitly asks.

## Revised phase outlook

| Plan phase | Originally | After these decisions |
|---|---|---|
| Phase 2 | Shared catalog + full DB migration | Replaced by small correctness items (e.g. idempotent guest claim + visible status) — **no migration** |
| Phase 3 | Durable queue/worker/outbox + one delivery channel | In-app events + best-effort free-tier email (`2.2.6`); no queue/worker |
| Phase 4 | UX integration + limited rollout | UI redesign (portfolio priority); rollout tooling not needed |
| Phase 5 | Additional stores + historical licensing | Additional stores one at a time; **licensing dropped** |

## Brainstorm additions — 2026-12-20 (`2.2.10`)

Owner reviewed the brainstorm list easy → hard and decided:

- **MRP display:** show retailer-stated MRP as reference only; remove all
  `% off MRP` savings claims; flag suspicious MRPs (>2.5× observed median or
  ≥80% off while our observed price is stable). Real drops are measured only
  against our own observed history.
- **Homepage suggested price drops (MRP tape):** removed entirely; no public
  showcase pool or suggested-deals pipeline.
- **Category pages:** skipped for now.
- **Manual cross-store compare links:** owner can paste the same product's link
  from another store onto a tracked product; each link is scanned honestly and
  shown side by side. No automatic identity matching.
- **PWA install + browser push:** build manifest, service worker and push
  subscribe/unsubscribe UI (signed-in accounts only). Owner adds VAPID env vars
  in Vercel; until then the UI shows an honest "not configured" state. This
  supersedes the earlier "No push notifications" line for browser push only —
  alert emails remain Resend-only.
- **Weekly digest:** skipped.
- **Public read-only share links:** opt-in random token per product; public page
  shows title, observed price history and a generated OG deal card with no
  account info, alerts or edit access; owner can revoke. Public share pages are
  `noindex`.
- **Price-change timeline + watchlist sorts + observability:** observed
  drop/rise timeline on the product page, real-drop / lowest-in-90-days sorting
  and badges on the watchlist, and feature/count metrics on `/api/health`.

