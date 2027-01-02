# pricetracked Commit Log

This document tracks every commit following the `2.0.x` versioning schema:

- Sequence: `2.0.1`, `2.0.2`, ..., `2.0.9`, `2.0.10` ➔ `2.1.0`, `2.1.1`, ..., `2.1.10` ➔ `2.2.0`, etc. The third number never exceeds `.10`.
- Format: `<version> - <short sentence>` (no Co-authored-by or "Generated with" trailers).
- **One version number per agent response / request batch** — not per issue, not per commit: a single owner request (even if it fixes many issues) consumes exactly ONE version number, multiple commits inside one response all take that same number (fold follow-up fixes into it — never burn a second number), and only a genuinely new owner request (a new response turn) advances the number.
- Every bump logs an entry under `## Commit History` (newest first) with date, summary and bulleted changes, updates the `📌 Next version` line (`.10` → minor+1.0), and syncs the repo's existing version surfaces (`package.json`, `public/sw.js`, `COMMIT-HISTORY.md`, and `PROJECT-INFO.md` when the owner asks to update it).

> ### 📌 Next version — **keep this line current, every commit**
> - **`main` → `2.4.3`** (head is `2.4.2` - see below)

---

## Commit History

### 2.4.2 - polish accessibility, typography and motion audit fixes

- **Date**: 2027-01-02
- **Summary**: polished UI audit findings across desktop and mobile without changing the visual direction: raised sub-12px labels, enlarged touch targets, removed thick side-tab borders and gradient text, replaced bounce easing, and harmonised busy-state copy with ellipses.
- **Changes**:
  - `app/globals.css`: raised sub-12px labels and captions to 12px (keeping compact tab badges at 11px), removed gradient clipped hero text in favour of solid accent, replaced thick side borders on toasts and advice cards with tinted full borders, removed the bounce easing token and its uses, shortened dialog entrance motion, and improved mobile tap targets for header/footer brands, footer links, More menu links and settings subnav; kept 6-slot tab labels unclipped at 320px and adjusted theme footer columns; added empty-label handling for the unavailable sign-in pill.
  - `components/AuthButton.tsx`, `components/GoogleSignInPill.tsx`, `components/TrackForm.tsx`: added accessible labels for collapsed/unavailable sign-in states and converted busy labels to ellipses.
  - `package.json` + `public/sw.js`: version synced to `2.4.2`.
- **Verification**: local Playwright checks on Chrome across desktop (1440px) and mobile (320/360/390px) plus dark theme confirmed zero horizontal overflow, no clipped tab labels, 44px footer targets, focus rings and quote/quick-add dialog behaviour; `impeccable detect app components` returned no findings; GitHub Actions CI checked after push.

### 2.4.1 - fix button and layout alignment across desktop and mobile

- **Date**: 2027-01-02
- **Summary**: aligned buttons, gutters, cards, footer columns and navigation controls across desktop and mobile after browser inspection, including the mobile Add tab, header actions, settings panels and how-it-works header.
- **Changes**:
  - `app/globals.css`: unified mobile shell gutters at 12px for header, tabbar, footer and dialogs; normalized header control heights (38px desktop, 36px compact, 40px mobile) and fixed the ≤380px auth pill keeping its status dot visible; aligned the mobile Add tab with the tab grid (matching icon/label alignment, 64px tabbar, uniform label sizing); aligned the how-it-works header to the content column on desktop and centered both at ≤1024px; fixed mobile footer to three aligned columns with the PriceTracked wordmark kept visible; inset the settings subnav edge and stretched paired settings cards to equal heights; matched dialog and toast gutters to the shell.
  - `components/MobileTabBar.tsx`: sized the Add plus icon to fit the 28px accent circle without misaligning neighboring tab icons.
  - `package.json` + `public/sw.js`: version synced to `2.4.1`.
- **Verification**: local Playwright checks on Chrome across desktop (1440px) and mobile (390px) plus 320/360/430/768/1024 widths confirmed aligned boxes, uniform control/tab heights, zero horizontal overflow, and matching dialog gutters; GitHub Actions CI checked after push.

### 2.4.0 - fix FedCM Google credential parsing so mobile sign-in completes

- **Date**: 2027-01-01
- **Summary**: fixed mobile Google sign-in showing the native account prompt but never signing in because Google returns the FedCM credential as a JSON envelope containing `id_token` rather than a bare JWT, causing server verification to reject it.
- **Changes**:
  - `components/GoogleSignInPill.tsx`: normalize FedCM/One Tap credentials, extracting `id_token`/`credential`/`token` from a JSON envelope before posting to `/api/auth/google`.
  - `app/api/auth/google/route.ts`: added server-side credential normalization for both raw JWTs and Google's JSON envelope before `verifyIdToken`, preserving signature/audience/nonce checks and NextAuth session cookie minting.
  - `package.json` + `public/sw.js`: version synced to `2.4.0`.
- **Verification**: GitHub Actions CI runs on push; checked after pushing to `origin/main`.


### 2.3.10 - same-site sign-out, native FedCM Google sign-in and in-bar mobile Add

- **Date**: 2027-01-01
- **Summary**: fixed Google sign-out redirecting to the retired `price-trail` deployment, replaced the popup Google sign-in with the browser-native FedCM/One Tap prompt flow, and integrated the mobile Add action back into the tab bar as a styled tab slot.
- **Changes**:
  - `app/actions/account.ts` + `components/AuthButton.tsx`: server sign-out now clears the session with `signOut({ redirect: false })` and does an explicit same-origin `redirect("/")` so stale `AUTH_URL`/`NEXTAUTH_URL` env values can never bounce users off-site; account-menu and settings sign-out buttons clear Google auto-select first via `GoogleSignOutButton`.
  - `components/GoogleSignInPill.tsx` + `app/api/auth/google/route.ts` + `app/auth/google/callback/page.tsx` + `types/google-identity.d.ts`: native `navigator.credentials.get` FedCM active-mode sign-in (mobile bottom sheet, desktop built-in browser prompt) using a single-use server state/nonce, with Google Identity Services One Tap fallback and same-tab OAuth only as a last resort; `/api/auth/google` verifies FedCM ID-token credentials directly and mints the same NextAuth JWT session cookie and guest-claim signal. Removed the popup `window.open`/postMessage path.
  - `components/MobileTabBar.tsx` + `app/globals.css`: Add is now a regular 6th grid slot on non-home pages with an accent circular plus icon and label, replacing the floating absolute button; updated mobile tabbar sizing, forced-colors styling and removed the floating-only hide rules.
  - `package.json` + `public/sw.js`: version synced to `2.3.10`.
- **Verification**: GitHub Actions CI runs on push; checked after pushing to `origin/main`.


### 2.3.9 - fix mobile header logo, centered Add tabbar and graph overflow

- **Date**: 2027-01-01
- **Summary**: fixed mobile/desktop regressions reported after `2.3.8`: header logo now renders on mobile, the non-home Add action is centered without shifting Alerts or the other tabs, the home observed-history illustration no longer overflows the viewport, and header-only quick-add sizing no longer shrinks shared CTA buttons.
- **Changes**:
  - `app/globals.css`: fixed the mobile header selector to `.brand > span:not(.logo-mark)` so the logo mark stays visible; reset `figure` margins and constrained `.history-illustration` so the observed-history graph stays inside its card and screen width; scoped compact/mobile `.quick-add-button` icon-only rules to `.site-header` so shared CTA triggers keep their labels; kept the mobile tabbar at 5 columns and positioned `.tab-add` as a centered floating button above the bar, hidden on non-home header to avoid duplication and hidden while the product mobile action bar is visible; added mobile bottom clearance for the floating Add and toast.
  - `components/MobileTabBar.tsx`: removed the extra tabbar-with-add layout class so Add no longer occupies a sixth grid column that shifted Alerts.
  - `package.json` + `public/sw.js`: version synced to `2.3.9`.
- **Verification**: GitHub Actions CI runs on push; checked after pushing to `origin/main`.

### 2.3.8 - consolidate UI/UX audit fixes and refine price-history presentation

- **Date**: 2027-01-01
- **Summary**: applied consolidated desktop/mobile UI/UX audit fixes across shell, overlays, primary/secondary pages, chart presentation and styles, while keeping daily-cron and observed-only guardrails.
- **Changes**:
  - `components/QuickAddSheet.tsx` + `components/AppHeader.tsx`: single shared quick-add dialog/trigger mounted once; `openQuickAdd()` event helper, single paste/`?add=1` listener, autofocus reset; header uses one responsive Add trigger (icon-only on mobile).
  - `components/NavLinks.tsx`, `components/BackButton.tsx`, `components/MobileTabBar.tsx`: Home active on product pages; same-origin referrer check for Back; tabbar active states, dynamic columns, outside-click/Escape dismissal for More menu.
  - `app/watchlist/page.tsx`, `components/WatchlistTable.tsx`: removed duplicate quick-add mount; onboarding/guest empty states; row-menu outside-click/Escape; mobile card grid areas; plain `MRP ₹X` pill with inflated-MRP flag; stale status dot.
  - `components/AlertsPanel.tsx`, `components/TargetPriceAlert.tsx`: unread badge refresh after mutations; deduped header copy; alert skeleton layout; deduped target presets and fixed progress aria text.
  - `components/CompareLinks.tsx`, `components/ProductHistoryTabs.tsx`, `components/SharePanel.tsx`: fixed main-card comparison/lowest logic, removed duplicate reference copy, show-all history control, relative-until-ready share URL.
  - `components/PriceChart.tsx`, `components/ProductChart.tsx`: responsive ResizeObserver viewBox, readable mobile ticks/labels, MRP excluded from axis when far above observed range, staggered reference labels, unique panel IDs, fewer disclaimer labels.
  - `app/(home)/page.tsx`, `app/how-it-works/page.tsx`, `app/products/[id]/page.tsx`, `app/share/[token]/page.tsx`, `app/terms/page.tsx`, `app/share/[token]/opengraph-image.tsx`, `components/BuyAdviceCard.tsx`: fixed home title duplication/Cast to Add trigger, TOC width fix, breadcrumb/sign-in CTA, cleaner truthful MRP-as-context copy.
  - `app/error.tsx`, `app/offline/page.tsx`, `app/settings/page.tsx`, `components/SettingsPanel.tsx`, `components/PushSettings.tsx`, `components/GoogleSignInPill.tsx`: consistent error/offline chrome, guest Account sign-in CTA, removed duplicate install icon, mobile-accessible sign-in label.
  - `app/globals.css`: `.how-layout` column order, compact 900–1120px header rules, mobile Add icon-only, product-page bottom clearance selector (`main.shell.product-page`), mobile card areas, toast/dialog mobile offsets, tab-more z-index, settings scroll margins, chart container styling, focus/tap targets and ≤380 overflow fixes.
  - `package.json` + `public/sw.js`: version synced to `2.3.8`.
- **Verification**: GitHub Actions CI run `53164405745` green (lint, typecheck, unit tests, build, browser smoke tests).

### 2.3.7 - align commit log layout with strict schema and sync version metadata

- **Date**: 2026-12-29
- **Summary**: moved the `## Commit History` heading above all entries (newest first) to match the abot/cover-letter projects, and synced the repo's existing version surfaces.
- **Changes**:
  - `COMMIT-HISTORY.md`: `## Commit History` heading now sits directly under the next-version block; added this entry and set next version to `2.3.8`.
  - `package.json`: version `2.3.7`.
  - `public/sw.js`: service worker cache version synced to `v2.3.7`.
  - `AGENTS.md`: documented the strict schema — patch cap `.10` rollover, `<version> - <short description>`, no trailers, entries under `## Commit History`, and syncing the existing version surfaces (PROJECT-INFO.md updated only when owner requests).
- **Verification**: docs/metadata only; CI runs on push.

### 2.3.6 - fix mobile Add button overlap and paste input double box

- **Date**: 2026-12-29
- **Why**: on mobile the floating Add button overlapped the Alerts tab, and the tracker paste field rendered as two nested boxes because the global `input[type="text"]` rule overrode `.search-input`.
- **Changes**:
  - `app/globals.css`: `.input-wrap .search-input` now removes its own border, radius, background and focus box-shadow so the icon, input and Paste button sit in one outer field; kept 16px/44px mobile sizing.
  - `app/globals.css`: mobile Add is now an in-bar 42px circular button in a 6-column tabbar when present (Home, Watchlist, Add, Alerts, Settings, More) instead of overlapping Alerts; top-level grid remains 5 columns on Home with no Add.
  - `package.json` version `2.3.6`.
- **Verification**: pending CI after push.

### 2.2.16 - dedicated paste-link Home, /watchlist route, nav fixes and scanner hardening

- **Date**: 2026-12-29
- **Why**: owner asked for `/` to be a dedicated paste-link Home (not the watchlist), a separate `/watchlist` page, revised bottom navigation (Home, Watchlist, Alerts, Settings, More; Add hidden on Home and shown elsewhere), GBD-200 price/parser fixes, and text alignment/placement/overlay cleanup.
- **Changes**:
  - `app/(home)/page.tsx` + `app/(home)/loading.tsx`: `/` is now a dedicated paste-link Home for signed-in and signed-out visitors (hero with tracker form, honest-by-design showcase, trust cards, steps, CTA); removed the duplicate sample-history `<details>` from the landing (TrackForm owns it); signed-in users get an "Open your watchlist" link.
  - `app/watchlist/page.tsx` + `app/watchlist/loading.tsx` (new): owns the Watchlist workspace (KPIs, alerts strip, onboarding, WatchlistTable) plus an honest signed-out empty state pointing back to Home/quick-add.
  - `components/NavLinks.tsx`: desktop nav now includes Home (`/`) and Watchlist (`/watchlist`).
  - `components/MobileTabBar.tsx`: fixed 5-item layout Home, Watchlist, Alerts, Settings, More; Add is hidden on Home and floats centered above the bar on other pages; added `home` icon.
  - Internal links updated: footer Watchlist, alerts/not-found/error/product "Back to watchlist" and product BackButton fallback, how-it-works "Open watchlist".
  - `app/globals.css`: footer aligned to the `.shell` inset on desktop/mobile; mobile tab Add is a centered floating button (no longer pushed into content on Home); footer/content width consistency.
  - `lib/scanner.ts`: Flipkart identity binding uses the `pid` query SKU when present (matching JSON-LD `sku`), and Flipkart MRP parsing recognises modern strikethrough price markup. Note: live Flipkart HTML still reports ₹12,994 for GBD-200-9DR (MRP ₹12,995) — the ~₹11k search snippet was not the server/geo-rendered page price.
  - Tests: scanner parsing/identity regression tests for Flipkart pid identity + strikethrough MRP (GBD-200 fixture); Playwright smoke updated for Home/Watchlist nav, conditional Add visibility and `/watchlist`.
  - `package.json` version `2.2.16`.
- **Verification**: pending owner-requested local/CI run after push.

### 2.2.15 - fix CI lint failure and add mandatory CI check rule

- **Date**: 2026-12-27
- **Why**: `2.2.14` CI failed at lint (blocking the production deploy so the new UI never went live); owner asked to fix the CI issue and always check CI after meaningful pushes.
- **Changes**:
  - `app/offline/page.tsx`: replaced raw `<a href="/">` with `next/link` `<Link href="/">` (fixes `@next/next/no-html-link-for-pages` lint error).
  - `components/AlertsPanel.tsx`: capture `deleteTimers.current` inside the mount effect before cleanup, removing the `react-hooks/exhaustive-deps` warning.
  - `lib/chart-scale.ts` + `components/PriceChart.tsx`: `timeScaleX` now accepts separate `endPadding` (defaulting to `padding`) so the chart's 66px left / 20px right padding typechecks while preserving existing 3-argument behavior.
  - `lib/store-shared.ts` + `lib/stores.ts`: export `EMBEDDED_URL_PATTERNS` for the short-link resolver.
  - `lib/watchlist.ts`: renamed duplicated `products` variable in `queryWatchlist` (`productsWithSparklines`) so the query compiles.
  - `tests/ownership.test.ts`: pass a `Request` to `ALERTS_GET(request("/api/alerts"))` after the GET handler gained a request parameter.
  - `tests/tokens.test.ts`: strip CSS comments and regex-parse custom properties, and composite translucent dark-theme soft backgrounds over `--bg` before computing contrast.
  - `app/(home)/page.tsx` + `app/(home)/loading.tsx`: moved the home page into a route group so its skeleton boundary no longer wraps product/share routes; removed `app/products/[id]/loading.tsx` and moved the product skeleton into a post-validation `<Suspense>` boundary so `notFound()` returns a real 404 instead of a streamed 200.
  - `tests/e2e/smoke.spec.ts`: scope home tracker assertions to the visible home main shell; wait for streamed content before theme/quick-add interactions; theme test verifies System→Light→Dark via `data-theme-pref`; use a pattern-invalid share token to avoid a database dependency.
  - `AGENTS.md`: added execution rule 6 — always check GitHub Actions CI after pushing a major/meaningful change, inspect failed logs, fix, and re-check until green before reporting completion.
  - `package.json` version `2.2.15`.
- **Verification**: local `bun run lint` clean, `bun run typecheck` clean, `bun run test` (282 tests) green after token test fix, `bun run build` succeeded, and `bun run test:e2e` passed all 13 smoke checks (run locally with `PLAYWRIGHT_CHANNEL=chrome`); GitHub Actions CI checked for the pushed commit until green.

### 2.2.14 - implement full UI/UX upgrade (Warm Liquid Glass)

- **Date**: 2026-12-27
- **Why**: owner asked to implement the full approved `UI-UX-UPGRADE-PLAN.md` (Phases 0–7) while preserving the warm cream + teal identity in a 2026 "Warm Liquid Glass" style, keeping free-tier/Hobby/observed-only guardrails and all existing features.
- **Design system & shell**:
  - `app/globals.css`: complete new semantic-token stylesheet (light/dark AA-safe pairs incl. `--on-accent`, radii/spacing/motion/z-index tokens, glass materials with solid fallbacks, fluid type, reduced-motion/reduced-transparency/contrast/forced-colors/print support).
  - `app/layout.tsx`: Geist + Fraunces only, title template, root metadata/viewport, inline pre-paint theme/glass script, skip link, `AppearanceBoot`, `ToastProvider` wrapping `ServiceWorkerRegister`.
  - New primitives/shell: `AppHeader` (sticky glass header + `NavLinks` active pills + unread badge + `QuickAddSheet` + `AuthButton` + `ThemeToggle`), `MobileTabBar` (floating tabs + center quick-add), `SiteFooter`, `Toast` live-region provider, `ConfirmDialog`, `SegmentedControl`, `Sparkline`, `Skeleton`, `ProductImage`, `BackButton`, `AppearanceBoot`, `lib/theme.ts` single theme/glass store.
  - Every page shell uses shared header/footer siblings around `<main id="main-content">`; loading/error/offline routes added (`app/loading.tsx`, route `loading.tsx` files, `app/error.tsx`, `app/global-error.tsx`, `app/offline/page.tsx`).
- **Pages & features**:
  - Home: signed-out landing redesigned (compact hero, tracker card, abstract observed-history visual with no realistic numbers, read-only sample-shape preview, trust band, no fake chart, JSON-LD `WebApplication`); workspace dashboard with KPI strip, compact alert strip, card/table watchlist with sparklines, next-check ETA, optimistic undo, skeletons and empty/onboarding states; formatter/store helpers shared (`lib/format.ts`, `lib/store-shared.ts`).
  - Product detail: decision-first layout with merged advice/insight, sticky `MobileActionBar`, rewritten keyboard-accessible SVG `PriceChart` (range tabs, crosshair/tooltip, data-list alternative, downsampling via `lib/chart-utils.ts`), `ProductHistoryTabs` (recent scans / price-change timeline), `TargetPriceAlert`, compare/share panels, danger zone; signed-out visitors get an honest sign-in prompt instead of a generic 404.
  - Alerts: `/alerts` inbox redesign + API support for filter/page/limit, unread count, read/unread toggle and dismiss; nav unread badge data.
  - Settings: sectioned `/settings` with sticky sub-nav, theme + glass controls, notifications/PWA/push honest states, account sign-out server action, `AccountDataPanel` with JSON export + confirm-guarded account deletion; `lib/account.ts`, `app/actions/account.ts`, `app/api/account/export/route.ts`, `app/api/account/route.ts`.
  - Share: restyled read-only page with full-range observed summary + display-window parity with owner page (`tests/share-samples.test.ts`), header/footer landmarks, refreshed share + root OG images.
  - How it works / legal / 404: rewritten how-it-works (TOC, 6 sections, alert rules, FAQ, JSON-LD), updated privacy/terms (push, share, local theme/glass storage, data export/delete), branded 404 with quick links.
  - Backend honesty fixes: `lib/schedule.ts` 3-hour stale grace + round-robin due ordering + default cron batch 20; `lib/watchlist.ts` trims DTO, adds filters/status/sparkline/real-drop summary; share rotate helper; `next-auth/react` removed from settings.
- **PWA/SEO/tests/docs**:
  - Manifest v2 (`id`, `display_override`, shortcuts, categories, lang), service worker v2 (cache-first static assets, SWR icons/manifest/fonts, network-only HTML/API/auth, offline fallback, waiting-worker update toast), `vercel.json` cache/security headers, `app/sitemap.ts`, `app/robots.ts`, callback route noindex.
  - Tests updated/added: schedule default 20, watchlist `realDrops`, `chart-utils`, token contrast, theme store, alert filters, share-sample parity; Playwright smoke extended (skip link, quick-add sheet, settings theme/glass, mobile tab bar, offline, share 404); `scripts/smoke.mjs` checks manifest/SW/offline/robots/sitemap/API auth.
  - Docs refreshed: `README.md`, `PROJECT-INFO.md`, `OWNER-DECISIONS.md` (§5 UI/UX decisions); `package.json` version `2.2.14`.
- **Verification**: local gates/tests/screenshots not run this turn per repo rule 2 — available on owner request; pushing triggers CI and the production deployment.

### 2.2.13 - add detailed UI/UX upgrade plan

- **Date**: 2026-12-26
- **Why**: owner asked for a thorough, research-backed, elongated plan to upgrade the entire PriceTracked UI/UX into a modern 2026 interactive design language (transparent/liquid glass-inspired, subtle animation, PC + mobile) using audits from parallel sub-agents.
- **Changes**:
  - `UI-UX-UPGRADE-PLAN.md` (new): full plan covering audit synthesis (UI/UX flows, accessibility WCAG 2.2 AA, motion/performance, CSS/design system, mobile/PWA, content/trust/SEO), benchmark + OS design-language research (Liquid Glass iOS 26/27, Material 3 Expressive, One UI, ColorOS), "Warm Liquid Glass" design direction, complete design-token spec, IA/navigation shell, page-by-page blueprints, component catalog, motion system, responsive/mobile/PWA plan, accessibility acceptance criteria, performance budgets, content/SEO plan, backend implications, 8-phase roadmap (Phase 0–7), QA/test plan, risks and owner decisions.
  - `package.json` version `2.2.13`.
- **Verification**: plan/documentation only; no app code changed and no local gates run this turn per repo rule 2.

### 2.2.12 - fix production build failure and configure PriceTracked Vercel env

- **Date**: 2026-12-26
- **Why**: Vercel production builds failed with a TypeScript error in `components/PushSettings.tsx` (`Uint8Array<ArrayBufferLike>` not assignable to `BufferSource`), and the `pricetracked` Vercel project had no environment variables configured.
- **Changes**:
  - `components/PushSettings.tsx`: `urlBase64ToUint8Array` now returns `Uint8Array<ArrayBuffer>` backed by an explicit `ArrayBuffer`, fixing the `applicationServerKey` type error that failed `next build`.
  - `lib/push.ts`: switched from the `web-push` default import to named `sendNotification`/`setVapidDetails` imports, removing the webpack "does not contain a default export" warning.
  - Vercel Production env on project `pricetracked`: added recovered `MONGODB_URI`, `MONGODB_DB`, `CRON_SECRET`, `AUTH_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` (from the pre-existing local `.env.local`), plus `ALERT_EMAIL_TO`, fresh `NEXT_PUBLIC_VAPID_PUBLIC_KEY`/`VAPID_PRIVATE_KEY`/`VAPID_SUBJECT`. Still missing on `pricetracked` (not recoverable from local files — owner must copy from the old `price-trail` project or re-enter): `RESEND_API_KEY`, `SCRAPER_PROXY_ENDPOINT`, `SCRAPER_PROXY_TOKEN`/fallback proxy vars.
  - `package.json` version `2.2.12`.
- **Verification**: `bun run typecheck` clean locally; pushing triggers Vercel builds/deploys on both connected projects and CI.

### 2.2.11 - handle active flag in product PATCH for pause/resume

- **Date**: 2026-12-26
- **Why**: `WatchlistTable` pause/resume sends `PATCH /api/products/:id { active: boolean }`, but the route ignored `active` so pausing/resuming did nothing.
- **Changes**:
  - `app/api/products/[id]/route.ts`: PATCH accepts boolean `active` and persists it on the product (`$set.active`), so WatchlistTable pause/resume now actually pauses/resumes scheduled scanning and alerts.
  - `tests/ownership.test.ts`: added a PATCH test asserting `{ active: false }` updates the product.
  - Vercel Production env (`price-trail`): added `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` (secret) and `VAPID_SUBJECT` (`mailto:basith5432@gmail.com`) via Vercel CLI so browser push is configured on the next production deploy.
  - `package.json` version `2.2.11`.
- **Verification**: local gates not run this turn per repo rule 2 - pushing triggers CI and the production deployment (which applies the new VAPID env vars).

### 2.2.10 - remove home suggested drops, add MRP reference + brainstorm improvements

- **Date**: 2026-12-20
- **Why**: owner asked to remove the suggested price-drop products from the homepage and work through the owner-approved brainstorm improvements easy-to-hard (MRP reference-only, manual compare links, PWA + push, public read-only share links, deal insights, timeline, watchlist sorts, observability).
- **Removed / trust explainer**:
  - Removed the homepage MRP-based "Current discounts vs MRP" tape entirely: deleted `components/RecentDrops.tsx`, `lib/recent-drops.ts`, `app/api/recent-drops/route.ts` and `tests/recent-drops.test.ts`; removed its import/usage from `app/page.tsx` and all `.hero-tape`/`.tape-*`/`@keyframes tapePulse` CSS from `app/globals.css`.
  - `scripts/smoke.mjs`: replaced the recent-drops feed check with a 404 check confirming the endpoint is gone; removed its mention from the default-check comment.
  - `app/how-it-works/page.tsx`: added a "Real history, not inflated MRP." section (`#price-math`) with three panels - only genuine direct/proxy observations are used; the normal-price baseline math (P75 of 90 days once ≥5 observations span ≥7 days, else highest observed; 20% low-price rule; 10-observation/14-day advice gate); and why retailer MRP can be inflated and never counts as a real drop.
  - `app/products/[id]/page.tsx` + `app/globals.css`: added a trust note under the buy-advice card linking to `/how-it-works#price-math`.
- **MRP reference only + outlier guard**:
  - `lib/analytics.ts` + `lib/types.ts`: removed `savings` and MRP input from the buy-advice score / potential savings; MRP is returned as reference only.
  - `lib/price-insights.ts` (new): `computePriceInsight` / `loadPriceInsights` (P75 usual price, real-drop threshold, confidence building/emerging/established, lowest-90d), `assessMrp` (flags MRP >2.5× observed median or ≥80% off on a stable observed price), `isPriceOutlier` (rejects single-scan jumps ≥80%).
  - `lib/scanner.ts`: outlier guard rejects ≥80% single-scan jumps (`scan_outlier` log, last valid price kept); MRP assessment stored as `mrpSuspicious`/`mrpObservedAt`; records drop/rise price events.
  - `lib/email.ts`: alert email shows "Retailer-stated MRP … (reference only, not a real-drop claim)" with no `% off MRP` claims, plus a signed one-click unsubscribe link (`lib/email-tokens.ts`, `GET /api/email/unsubscribe`).
  - Product page, watchlist and chart now label MRP as retailer-stated reference only, flag suspicious MRPs, remove the `% off` chip and hover savings, and show a deal-insight panel.
- **New features**:
  - `lib/price-events.ts` + product page "Price changes" timeline of genuine observed drop/rise events.
  - Watchlist sorts `drop` (real drop vs usual) and `lowest` (lowest in 90 days) with real-drop/lowest badges, backed by `loadPriceInsights` in `lib/watchlist.ts`.
  - Manual cross-store compare links: `lib/compare.ts`, `GET/POST /api/products/[id]/compare`, `PATCH` refresh via `POST {refresh:true}`, `DELETE /api/products/[id]/compare/[compareId]`, `components/CompareLinks.tsx` side-by-side UI, compare cleanup on product delete, and cron refresh of due compare links (`refreshDueCompareLinks`).
  - Public read-only share links: `lib/share.ts` (opt-in random `shareToken`, revoke), `POST/DELETE /api/products/[id]/share`, `components/SharePanel.tsx`, public `/share/[token]` page with observed history + generated OG card (`app/share/[token]/opengraph-image.tsx`), `noindex`, no account/alerts/edit data.
  - PWA + browser push: `app/manifest.ts`, generated PNG icons (`public/icons/*`), `public/sw.js`, `components/ServiceWorkerRegister.tsx` in root layout, `components/PushSettings.tsx` on Settings, `GET/POST/DELETE /api/push/subscribe`, `lib/push.ts` using `web-push` with VAPID env check (honest "not configured" state), push sent best-effort alongside alert emails (`lib/scanner.ts`). Added `web-push` + `@types/web-push`.
  - Observability: `GET /api/health` now reports `features` (email/push configured or unconfigured) and collection counts alongside DB readiness.
  - `lib/db.ts`: indexes for `shareToken`, `price_events`, `compare_links`, `push_subscriptions`.
  - `app/api/products/[id]/route.ts`: product delete also removes compare links and price events.
- **Tests / docs**: updated `tests/alert-email.test.ts`, `tests/auto-low-alerts.test.ts`, `tests/analytics.test.ts`; added `tests/price-insights.test.ts` and `tests/share-tokens.test.ts`. Updated `.env.example` (VAPID, `EMAIL_TOKEN_SECRET`), `OWNER-DECISIONS.md`, `README.md`, `PROJECT-INFO.md`; `package.json` version `2.2.10`.
- **Verification**: local gates not run this turn per repo rule 2 - pushing triggers CI and the production deployment.

### 2.2.9 - home hero shows only real live MRP discounts or hides

- **Date**: 2026-12-20
- **Why**: owner clarified the earlier request was about the homepage “Current discounts vs MRP” heading and its 3 product suggestions (iPhone, Nike Pegasus, etc.) — they must use real current discounts against retailer MRP, or be removed if that cannot be shown honestly. Previously the tape picked the first 3 products with any readable price, even when 2 of 3 had no MRP/discount (e.g. Galaxy S25 FE and Levi's 501 showed no discount under the MRP heading).
- **Changes**:
  - `lib/recent-drops.ts`: `toDropItem()` now returns a chip only when the live scan exposes a real MRP above the current price; it computes the percentage from those live values instead of using `snapshot.discountPercent`, includes `mrp` + `discountPercent`, and returns `null` otherwise. `scanDrops()` scans up to 3 batches (9 candidates) until 3 genuinely discounted products are found; if none qualify the API returns `items: []` and the homepage tape is hidden entirely.
  - `components/RecentDrops.tsx`: each chip now displays the live price, struck-through `MRP ₹…` and `X% off MRP`; empty results render nothing (heading and suggestions removed).
  - `app/globals.css`: `.tape-mrp` struck-through muted style matching the receipt-tape design.
  - `tests/recent-drops.test.ts` (new, 4 tests): real MRP discount math, discount computed from live price/MRP, and omission for missing/equal/lower MRP.
  - `package.json`: version `2.2.9`.
- **Verification**: local gates not run this turn per repo rule 2 — pushing triggers CI and the production deployment.

### 2.2.8 - use real MRP discounts in alert emails, omit when unavailable

- **Date**: 2026-12-20
- **Why**: owner asked to either use the real current discount against retailer MRP in the alert email, or remove the discount if it cannot be shown honestly. The previous email badge showed the computed drop below the tracked baseline ("X% below normal"), which is a low-price rule signal, not a retailer MRP discount.
- **Changes**:
  - `lib/email.ts`: `buildAlertEmail()` accepts optional `mrp`; the highlighted price card and description now show `X% off MRP` only when the genuine scan exposed an MRP above the observed price. The details table adds a real `MRP discount` row (`₹MRP (X% off)`), and the plain-text body adds `MRP: … (X% off)`. When no MRP is available (or `mrp <= observedPrice`), all discount vs MRP content is omitted rather than estimated. The existing low-price explanation remains based on the tracked baseline.
  - `lib/scanner.ts`: passes the genuine scan's `snapshot.mrp` into both target and automatic low-price alert emails.
  - `tests/alert-email.test.ts` + `tests/auto-low-alerts.test.ts`: assert real MRP discount rendering, omission without MRP, and scanner-to-email MRP passing (25 suites / 233 tests).
  - `package.json`: version `2.2.8`.
- **Verification**: local gates not run this turn per repo rule 2 — pushing triggers CI and the production deployment.

### 2.2.7 - fix signed-in pages crashing with a server-side exception

- **Date**: 2026-12-20
- **Why**: owner reported "Application error: a server-side exception has occurred" (Digest `2296375411`) when signing in and using the site. Vercel runtime logs pinned it to `/` and `/settings`: `Error: Event handlers cannot be passed to Client Component props. {className: ..., onKeyDown: function onKeyDown, ...}`.
- **Root cause**: `components/AuthButton.tsx` is an async Server Component, and its signed-in branch rendered `<details className="account-menu" onKeyDown={...}>` directly. Anonymous pages rendered the sign-in pill client component and worked; every signed-in page crashed while serializing the RSC payload.
- **Changes**:
  - `components/AccountMenu.tsx` (new): small Client Component wrapper around the account `<details>` dropdown that owns the Escape-key `onKeyDown` handler.
  - `components/AuthButton.tsx`: signed-in branch now wraps the summary and server-action sign-out form in `<AccountMenu>` instead of passing an event handler from the Server Component.
  - `lib/email.ts`: redesigned alert email HTML in the site's warm/teal theme — product image when available (safe http(s) URLs only), product title, linked store name, prominent alerted price and drop, Highest price vs Alerted price comparison strip, Noticed date/time, Store / Normal tracked price / Low-price threshold (or target) details, primary "View price history" button and secondary "Open on {store}" button, plus rule explanation and settings link; plain-text body updated with store link, highest tracked price and observed time. New optional inputs `imageUrl` and `highestPrice`; unsafe/protocol-unsafe image URLs are omitted.
  - `lib/scanner.ts`: passes the scan's `imageUrl` and the highest genuine observed price (prior genuine observations + current scan) into both target and automatic low-price alert emails.
  - `tests/alert-email.test.ts` + `tests/auto-low-alerts.test.ts`: assert product image, linked store, highest price, notice time, unsafe image handling and scanner-to-email data passing (total 25 suites / 232 tests).
  - `package.json`: version `2.2.7`; `COMMIT-HISTORY.md`: entry updated.
- **Verification**: local gates not run this turn per repo rule 2 — pushing triggers CI (`lint`, `typecheck`, `test`, `build`, Playwright smoke) and the production deployment. The sign-in hotfix was pushed first as `b9fae74` to restore signed-in pages immediately; the email redesign follows under the same `2.2.7` version.

### 2.2.6 - add automatic low-price email alerts

- **Date**: 2026-12-20
- **Why**: owner asked for automatic email reminders when a tracked product drops to a genuinely low price (e.g. Casio GBD-200 around ₹12–13k normal → ~₹10k or lower) together with a clear mathematical definition of "low enough to email".
- **Changes**:
  - `lib/deal-alerts.ts` (new): exact low-price math over genuine `direct`/`proxy` observations from the last 90 days — normal tracked price = 75th percentile once ≥5 observations span ≥7 days, else the highest observed genuine price; low zone = current price ≤ `floor(baseline × (1 − drop%))` with default `drop = 20%`; re-arm once price ≥ `ceil(baseline × (1 − (drop − 5)%))` (5-point hysteresis); `ALERT_LOW_DROP_PERCENT` clamped 5–80 (invalid/empty → 20). One email per low-price episode.
  - `lib/preferences.ts` (new) + `lib/db.ts`: per-account `user_preferences` document storing the Google account email and `emailAlertsEnabled` toggle (default on; guests none), unique `{userId}` index; `ensureUserEmail()` syncs the email best-effort from session on home, claim, track/update, settings, alerts and product views (cron scans have no session).
  - `lib/email.ts` (new): Resend HTTP API delivery (`RESEND_API_KEY`, optional `ALERT_EMAIL_FROM`, `ALERT_EMAIL_TO`, `APP_BASE_URL`), plain-text + HTML email builder for target and automatic low-price alerts, 10s timeout, outcome (`sent`/`failed`/`disabled`/`unconfigured`/`no_recipient`) logged without addresses; `isEmailConfigured()` for honest UI state.
  - `lib/scanner.ts`: automatic low-price evaluation only for signed-in non-guest products with **no target price set** (any target, active or paused, suppresses auto-low so pausing silences all alerts and the two rules never double-email); event persisted before hysteresis advances (failed insert retries next scan); re-arms on recovery; emails sent best-effort after persistence with outcome stored on the event.
  - `lib/alerts.ts` + `lib/types.ts`: `recordAlertEvent()` returns `{recorded, eventId}`, `updateAlertEmailStatus()`, extended `alert_events` with `kind` (`target`/`auto_low`), `baseline`, `dropPercent`, `emailStatus`, `emailedAt`; `AlertEventView` exposes them; DB unique index kept for existing callers.
  - `app/api/preferences/route.ts` (new): `GET` email-alert preferences + `PATCH { emailAlertsEnabled }` for signed-in accounts.
  - `app/api/products/route.ts`, `app/api/products/[id]/route.ts`, `app/api/claim/route.ts`, `app/page.tsx`: sync account email; clearing a target unsets `autoLowAlertReached` so automatic low-price alerts resume fresh.
  - `app/settings/page.tsx` + `components/SettingsPanel.tsx`: email reminders panel with account email, on/off toggle, exact math explanation, and honest "delivery not configured" state when `RESEND_API_KEY` is absent.
  - `app/products/[id]/page.tsx` + `components/TargetPriceAlert.tsx`: product-page automatic baseline/threshold explainer, target-set/paused copy, honest email delivery/configuration status.
  - `components/AlertsPanel.tsx`, `app/alerts/page.tsx`, `app/api/alerts/route.ts`, `app/privacy/page.tsx`, `lib/guest.ts`: show auto-low vs target events with baseline/drop/threshold, `Emailed`/`Email failed` status, updated empty/copy/privacy wording.
  - `app/globals.css`: `.settings-wide`, `.email-rule`, `.target-auto-note` styles matching the restored warm/teal UI.
  - Tests (new, 25): `tests/deal-alerts.test.ts` (12 — percentile, P75/max fallback, 90-day window, thresholds, hysteresis, env clamp), `tests/alert-email.test.ts` (7 — email bodies/escaping, unconfigured, recipient/enable/override/error paths), `tests/auto-low-alerts.test.ts` (6 — scanner trigger, hysteresis, re-arm, target-set suppression active+paused, target event path, guest exclusion). Total now 24 suites / 229 tests.
  - Docs: `README.md`, `OWNER-DECISIONS.md` §4 revised, `PROJECT-INFO.md`, `.env.example` — documented exact low-price math, Resend free-tier setup, API/preferences/data model, version and reconciled counts (`2.2.6`, 115 tracked files, 13 API route files / 20 handlers, 21 lib modules, 4 collections / 8 indexes).
  - `package.json`: version `2.2.6`.
- **Verification**: local gates not run this turn per repo rule 2 — push triggers CI (`lint`, `typecheck`, `test`, `build`, Playwright smoke) and the Vercel deploy. First CI run on `4bd7e9d` passed Lint + Typecheck and failed one unit assertion (`tests/alert-email.test.ts` expected a different target-email subject wording than `buildAlertEmail` produces); fixed in a follow-up commit under the same `2.2.6` version. **Owner action needed for live email delivery**: create a free Resend API key and configure `RESEND_API_KEY` (plus optional `ALERT_EMAIL_FROM` / `ALERT_EMAIL_TO` / `APP_BASE_URL`) on Vercel project `price-trail`; without it alerts stay in-app and events record `unconfigured`.

### 2.2.5 - scraper proxy fallback chain

- **Date**: 2026-12-19
- **Why**: owner asked whether scans are certain to keep working now that ScraperAPI is configured, and whether another free provider API can be added as a fallback.
- **Changes**:
  - `lib/scanner.ts`: `getProxyConfigs()` builds an ordered provider chain from the primary `SCRAPER_PROXY_*` settings plus up to five fallbacks via `SCRAPER_PROXY_FALLBACK_<n>_*` (`ENDPOINT`, `TOKEN`, `URL_PARAM`, `TOKEN_PARAM`, `AUTH_HEADER`). Fallbacks inherit unset `URL_PARAM`/`TOKEN_PARAM`/`AUTH_HEADER` values from the primary, then the existing defaults (`url`/`token`). Malformed or non-http(s) endpoints are skipped. `fetchProductSnapshot()` tries the direct fetch first, then each provider in order; a provider that errors, is blocked/quota-limited, or returns no readable price falls through to the next one. The proxy fetch now receives its provider config explicitly instead of re-reading env, so per-provider URL params/tokens/headers are isolated.
  - `tests/scanner-fetch.test.ts`: added 2 tests — primary provider 403 falls through to fallback (with distinct token params asserted on each request), and all configured providers failing produces the honest proxy error after trying each (21 suites / 204 tests).
  - `lib/scanner.ts`: `buildProxyHeaders()` now tolerates a missing proxy config (direct-mode fetches pass no provider) after the first CI run caught a regression where direct fetches threw before calling `fetch`.
  - `README.md`, `.env.example`, `PROJECT-INFO.md`: documented the fallback chain (`SCRAPER_PROXY_FALLBACK_<n>_*`), included ScrapingBee/Scrapingdog examples, and noted that production currently uses ScraperAPI as the primary provider.
- **Verification**: local gates not run this turn per repo rule 2 — push triggers CI (`lint`, `typecheck`, `test`, `build`, Playwright smoke). First CI run on this version failed 3 unit-test suites because `buildProxyHeaders(undefined)` threw in direct mode; fixed in a follow-up commit under the same `2.2.5` version and re-pushed. Prior configuration turn verified production end-to-end after adding ScraperAPI env vars (`SCRAPER_PROXY_ENDPOINT=https://api.scraperapi.com/?country_code=in`, `SCRAPER_PROXY_TOKEN`, `SCRAPER_PROXY_URL_PARAM=url`, `SCRAPER_PROXY_TOKEN_PARAM=api_key`) to Vercel `price-trail` and redeploying: `POST /api/products` returned 200 with real prices for Amazon India (iPhone 16), Flipkart (Galaxy S25 FE, ₹64,999), Flipkart share-sheet text, Myntra (Adidas Advantage 2.0) and AJIO (Men's Linen Blend Pants, ₹1,600).

### 2.2.4 - fix mobile share-link tracking and honest cloud-block errors

- **Date**: 2026-12-19
- **Why**: owner pasted a Flipkart link copied from the mobile app to track and saw an error ("this kinda happened in the beginning of this app dev now it happens again"), and asked to check every ecommerce store with the same issue and solve it plus remaining items.
- **Root cause (verified live)**: the production `price-trail` Vercel project (serving `pricetracked.vercel.app`) has no `SCRAPER_PROXY_ENDPOINT` configured, and Amazon India, Flipkart, Myntra and AJIO all block the Vercel (`bom1`) egress IP — `POST https://pricetracked.vercel.app/api/products` returned 400 for all four demo links; local residential-IP scans succeeded (including the resolved `dl.flipkart.com/s/...` short link), confirming the block is datacenter IP, not link parsing. Keyless readers/public proxies tested (Jina Reader, allorigins, codetabs, corsproxy) are also blocked/unavailable, so a real render-proxy key (free tier) is required for production scans.
- **Changes**:
  - `lib/stores.ts`: new `extractProductUrl()` pulls the first `http(s)` link out of mobile share-sheet text, strips zero-width characters/trailing punctuation, and restores `https://` for bare store domains. Expanded short/app-link hosts: Amazon (`amzn.in`, `amzn.to`, `a.co`, `amzn.eu`, `amzn.asia`, `amazon.onelink.me`, `amazon.app.link`), Flipkart (`dl.flipkart.com`, `dl.dl.flipkart.com`, `fkrt.it`, `fkrt.co`, `flipkart.onelink.me`, `flipkart.app.link`), Myntra (`myntr.it`, `myntra.onelink.me`, `myntra.app.link`), AJIO (`ajiio.in`, `ajioapps.onelink.me`, `ajio.onelink.me`, `ajio.app.link`), plus brand-agnostic `*.onelink.me`, `*.app.link` and common shorteners. `detectStore()` no longer treats app-link hosts as generic products; `resolveSupportedProductUrl()` / `followKnownShortLink()` resolve destinations embedded in query params (`deep_link_value`) or HTML/JS landing pages (meta refresh, canonical/`og:url`, `location.href`, inline JSON) when there is no 3xx redirect, with a 64 KB body cap.
  - `app/api/products/route.ts`: accepts pasted share text (extracts the URL server-side) and returns a clear 400 when no link is present.
  - `components/TrackForm.tsx`: input is now `type="text"` (with `inputMode="url"`) so browser `type="url"` validation no longer rejects share-sheet text; extracts the link on paste/submit and from the Paste button.
  - `lib/scanner.ts`: `fetchProductSnapshot()` records a readable-price failure when the page has no price and passes whether a proxy was configured to `buildUserFacingScanError()`. With no proxy the error now says "<Store> blocked the scan from this server. Configure SCRAPER_PROXY_ENDPOINT for reliable scans."; with a proxy it says the scan failed even through the proxy. Removed the misleading "Paste the final product URL" advice (that URL also fails from Vercel) and the per-store TLS boilerplate.
  - `tests/stores.test.ts`: added 8 tests — app-link/shortener host detection + brand-agnostic hosts, share-text extraction, bare-domain schemes, share-sheet Flipkart short link resolution, `onelink.me` redirect resolution, query-embedded app link (no fetch), and HTML meta-refresh landing page resolution (21 suites / 202 tests).
  - `README.md`, `PROJECT-INFO.md`: documented mobile share-link support, cloud-IP blocking and the proxy requirement; reconciled counts/version to `2.2.4`. `D:\abufolio\PROJECT-INFO.md` PriceTracked section synced to the restored UI + `2.2.4` (stale Direction A redesign notes and `2.2.1` metrics replaced).
- **Verification**: local gates not run this turn per repo rule 2 — push triggers CI (`lint`, `typecheck`, `test`, `build`, Playwright smoke). Live production investigation this turn: `POST /api/products` for Amazon/Flipkart/Myntra/AJIO demo links returned 400 (store blocks), Vercel env list showed no `SCRAPER_PROXY_*` vars, runtime logs showed `scan_failed` for each store. **Owner action needed for production scans**: add a free-tier scraper/render proxy env (`SCRAPER_PROXY_ENDPOINT` + token vars) to the Vercel `price-trail` project and redeploy.

### 2.2.3 - reintegrate console functionality into the restored classic UI with polish

- **Date**: 2026-12-18
- **Why**: owner asked to keep the original warm/teal landing + product UI from `2.2.2` but restore the useful research-console functionality and polish it with features/design changes — without changing the reverted UI.
- **Changes**:
  - `components/WatchlistTable.tsx` (new): classic product-card list enhanced with URL-driven search / store / status filters, latest/title/target sorting, 20-per-page pagination, status + target badges, and row actions — rescan (`POST /api/products/:id/scan`, 429/409 handled), pause/resume (`PATCH {active}`), and remove (confirm + `DELETE`); guest sync banner and empty/no-match states preserved.
  - `app/page.tsx`: home now loads the watchlist through `lib/watchlist.ts` (`queryWatchlist` + `watchlistSummary`) with `searchParams`, keeps the hero chart + green paste-a-link tracker card untouched, adds `Alerts` / `Settings` to the top nav, and drops the now-unused `ProductList` component (`components/ProductList.tsx` removed; `ProductList` replaced by `WatchlistTable`).
  - `app/alerts/page.tsx` (new): standalone in-app alerts history page (signed-out prompt, empty state, `AlertsPanel` with mark-read / dismiss / bulk mark-read) in the classic shell.
  - `app/settings/page.tsx` + `components/SettingsPanel.tsx` (new): standalone appearance (light / dark / system theme picker persisted to `localStorage`, synced with the topbar toggle and inline FOUC script) + Google account summary/sign-out panel.
  - `components/ProductChart.tsx` + `components/ChartRangeTabs.tsx` (new): client-side 7D / 30D / ALL history-range tabs wrapping `PriceChart` on `app/products/[id]/page.tsx` without remounting the chart.
  - `app/how-it-works/page.tsx`, `app/privacy/page.tsx`, `app/terms/page.tsx`: added `Alerts` / `Settings` nav links; `app/layout.tsx` theme bootstrap now normalises saved `light`/`dark` and falls back to the system preference.
  - `app/globals.css`: appended a 2.2.3 polish block (228 lines) — nav underline/logo motion, hero gradient/em text, card hover transitions, filter/row-action/range-tab/settings/theme-picker styles, chart/product polish, responsive rules for the new controls.
  - `tests/e2e/smoke.spec.ts` + `scripts/smoke.mjs`: added `/alerts` and `/settings` coverage; README and `PROJECT-INFO.md` reconciled to `2.2.3` (20 components, 8 app pages, 108 tracked files, 90 TS/TSX/CSS files, 7 Playwright tests, MIT license, 85 commits).
- **Verification**: not run this turn per repo rule 2 (gates only on explicit request) — push triggers CI (`lint`, `typecheck`, `test`, `build`, Playwright smoke) and the Vercel deploy. Preceding `2.2.2` was verified live before this batch: CI success and production serving the restored old UI with real 404 for `/products/not-an-id`.

### 2.2.2 - restore original landing and product UI

- **Date**: 2026-12-17
- **Why**: owner asked to change the UI back to their old design — the home page with the green price-history chart visual and paste-a-link tracker card ("graph thing green card to paste the link") instead of the 2.2.0 research-console workspace.
- **Changes**:
  - Restored the pre-redesign UI from `83f08f2` for `app/page.tsx`, `app/globals.css` (771 lines, light/dark tokens, hero chart + tracker card, watchlist list), `app/products/[id]/page.tsx` (original hero, `PriceChart`, stats grid, recent scans), `app/how-it-works/page.tsx`, `app/privacy/page.tsx` and `app/terms/page.tsx`.
  - Removed redesign-only routes and components: `app/alerts/`, `app/settings/`, `components/AddProductBar.tsx`, `AlertsList.tsx`, `Badge.tsx`, `ChartRangeTabs.tsx`, `EmptyState.tsx`, `Notice.tsx`, `ProductChart.tsx`, `SettingsPanel.tsx`, `SiteHeader.tsx`, `StatusPill.tsx`, `SummaryCounts.tsx`, `WatchlistTable.tsx` (alerts remain inline on the home watchlist via `AlertsPanel`; theme toggle stays in the topbar).
  - Ported the `2.2.1` soft-404 fix onto the restored product page: request-cached `loadTrackedProduct()` shared by `generateMetadata` and the page, with `app/products/[id]/loading.tsx` staying removed so bad/foreign product ids return a real HTTP 404.
  - Kept all `2.2.1` backend work: rate limiting, MIT license, API watchlist query filters + `lib/watchlist.ts` + `tests/watchlist-query.test.ts`, smoke script and Playwright setup.
  - `tests/e2e/smoke.spec.ts` and `scripts/smoke.mjs` updated to the restored UI (hero heading, `Product URL` field, `Track price` button, `/how-it-works` nav; `/alerts` and `/settings` checks removed).
  - `README.md` and `PROJECT-INFO.md` reconciled to `2.2.2` (17 components, 103 tracked files, 6 app pages, restored UI description); stale `docs/home.png` screenshot removed.
- **Verification**: not run this turn per repo rule 2 (gates only on explicit request) — push triggers CI (`lint`, `typecheck`, `test`, `build`, Playwright smoke) and the Vercel deploy.

### 2.2.1 - portfolio readiness: MIT license, rate limiting, real 404s, smoke tests

- **Date**: 2026-12-17
- **Why**: owner asked for a resume/portfolio completeness audit, then "fix all of it and make sure the site is working properly to track the prices" — close the presentation gaps (license, README visuals/badges, package metadata, stale project facts) and the code gaps found in the audit (no write-endpoint rate limiting, streamed soft-404 product pages, no browser/live smoke coverage), then verify live tracking end to end.
- **Changes**:
  - `LICENSE` (new): MIT, © 2026 Basith AbuSyed (abustark); `package.json` now declares version `2.2.1`, description, repository, homepage, license and `@playwright/test`.
  - `lib/rate-limit.ts` (new): zero-dependency in-memory fixed-window limiter keyed by caller IP (`x-forwarded-for` first hop, else `x-real-ip`), env-tunable via `RATE_LIMIT_MAX` (default 20, cap 1000) / `RATE_LIMIT_WINDOW_MS` (default 60s, 1s..1h), with `Retry-After` and `X-RateLimit-*` headers. Wired into `POST /api/products` and `POST /api/claim` (shared `track` bucket) and `POST /api/products/[id]/scan` (`rescan` bucket). Scope documented honestly: per-instance best-effort, not a distributed quota; the durable limits stay the MongoDB-enforced quota/cooldown.
  - `app/products/[id]/page.tsx`: new request-cached `loadTrackedProduct()` shared by `generateMetadata` and the page. Invalid, signed-out or non-owned product ids now resolve before streaming, so the route returns a real HTTP 404 instead of a 200 loading shell (soft-404 fix).
  - `app/products/[id]/loading.tsx` removed: its segment Suspense boundary streamed a 200 shell before `notFound()` could set the status; without it the same cached lookup now returns 404 for bad/foreign ids.
  - **Tests** (new): `tests/rate-limit.test.ts` (10) — config defaults/clamps, client-IP extraction, window allow/block/reset, bucket/key isolation, 429 body + headers. `tests/claim-route.test.ts` updated for the request-aware POST and limiter reset.
  - `playwright.config.ts` + `tests/e2e/smoke.spec.ts` (new): 6 Chromium smoke tests — workspace render, theme persistence, `/how-it-works`, `/alerts` and `/settings`, legal pages, real 404 for a bad product id and unknown route. Optional `E2E_BASE_URL` runs them against production; `PLAYWRIGHT_CHANNEL=chrome` reuses a system browser locally.
  - `scripts/smoke.mjs` (new): zero-dependency live HTTP check (`bun run smoke`) for readiness, public pages, real 404s, recent-drops and — with `--track` — a full guest tracking round trip (track → stored observation → product page → cleanup delete).
  - `.github/workflows/ci.yml`: after build, installs Playwright Chromium and runs `bun run test:e2e`.
  - `README.md`: CI/live/Next.js/license badges, home workspace screenshot (`docs/home.png`), stack + architecture (mermaid) refresh, testing section (21 suites/194 tests, Playwright, smoke script), new Rate Limiting section, license section, env var list completed.
  - `PROJECT-INFO.md`: reconciled to `2.2.1` — 21 suites / 194 tests, 81 commits, 18 lib modules, 29 components, MIT license, Playwright + smoke coverage, rate-limiting architecture and updated resume bullets/caveats.
  - `.env.example`: documented `MAX_PRODUCTS_PER_USER`, `SCAN_COOLDOWN_MS`, `RATE_LIMIT_MAX`, `RATE_LIMIT_WINDOW_MS`.
  - `AGENTS.md`: rule 4 no longer requires mirroring commits onto an Arena branch (owner: stop Arena-branch work); push to `origin/main` only.
- **Verification (this batch)**: `bun run test` **21 files / 194 tests passed**; `bun run typecheck` clean; `bun run lint` clean; `bun run build` succeeded; live smoke `bun run smoke -- --base https://pricetracked.vercel.app --track` passed a real guest scan (`amazon`, `INR 75900`), stored observed sample read-back, rendered product page and cleanup delete against production; production rate limiter returned 429 + `Retry-After` on the 21st write request. That smoke run's invalid-product check returned 200 on the deployed 2.2.0 build (the soft-404 fixed in the follow-up below).
- **Intentionally not changed**: email/push alerts (still in-app only), PWA installability, synthetic history (never reintroduced), portfolio repo internals (kept the `price-trail` slug so the scheduled preview workflow keeps working).

### 2.2.1 (follow-up) - drop Arena branch mirroring; fix soft-404 and smoke selectors

- **Date**: 2026-12-17
- **Why**: owner instructed to stop Arena-branch work; CI Playwright smoke surfaced ambiguous "How it works" links and the product page still streaming HTTP 200 because `loading.tsx` flushed headers before `notFound()`.
- **Changes**: `AGENTS.md` rule 4 now requires pushing only to `origin/main`; removed `app/products/[id]/loading.tsx` so bad/cross-user product ids return a genuine 404; scoped Playwright nav assertions to the main navigation landmark and mentioned the removed loading file in `PROJECT-INFO.md`.
- **Verification (follow-up)**: `bun run lint` clean, `bun run typecheck` clean, `bun run test` 21 files / 194 tests passed, `bun run build` compiled and generated all 14 static pages; CI Playwright + production 404 re-checked after deploy.

### 2.2.0 - phase 4: research console UI redesign (tokens, workspace, product, alerts, settings)

- **Date**: 2026-11-25
- **Why**: owner requested a redesign ("redesign is needed"); the UI redesign plan (`04-UI-REDESIGN-PLAN.md`) was accepted and executed under Direction A "Research console" (UI-2 → UI-6). Portfolio project with no established visitor base, so a full lightweight redesign was welcome as the last implementation priority. UI skills were temp-installed from `vercel-labs/agent-skills` + `su-ron/find-skills` (not part of the repo) and applied.
- **Changes**:
  - `app/globals.css`: fully rewritten design system (Direction A) — tokens, surfaces, panels, tables, status dots/pills, buttons; ~354 old class names replaced (components rewritten, not just restyled).
  - **Reusable primitives** (new, presentational/server-safe): `components/Badge.tsx`, `components/Notice.tsx` (role `alert` for errors), `components/EmptyState.tsx`, `components/StatusPill.tsx` (label carries meaning — colour is never the only signal).
  - `components/SiteHeader.tsx` (new): shared topbar (Watchlist / Alerts / How it works, `aria-current="page"`, alerts `nav-badge` when unread); replaces the three duplicated inline headers on the homepage, product, how-it-works, alerts, settings, privacy and terms pages.
  - `lib/watchlist.ts` (new): shared query layer — `productStatus()` (paused → error → stale → fresh from the effective scan cadence), `queryWatchlist()` (regex-escaped search across title/url/normalizedUrl, store + status filters, `latest`/`title`/`target` sorts, bounded pagination, distinct stores), `watchlistSummary()` (tracking / targets reached / needs attention).
  - `app/api/products/route.ts`: GET now parses `q/store/status/sort/page/limit` and delegates to `queryWatchlist` (POST unchanged: quota check, scan, guest cookie).
  - `components/AddProductBar.tsx` (new, client): track-a-product form with quota/scan error reporting and spinner state.
  - `components/SummaryCounts.tsx` (new): three-card summary row (Tracking / Targets reached / Needs attention).
  - `components/WatchlistTable.tsx` (new, client): URL-search-param-driven filters with server-rendered first page and client refetch; row actions rescan (`POST /api/products/:id/scan`, 429/409 handled), pause/resume (`PATCH {active}`), delete (confirm + `DELETE`); `en-IN` price formatting and relative scan times.
  - `app/page.tsx`: rewritten as the workspace — SiteHeader + ClaimWatchlist, AddProductBar, SummaryCounts (signed-in only), service-notice on load failure, guest sign-in banner, empty state, WatchlistTable, and a "What you get" panel when logged out.
  - `components/Icons.tsx`: added `search/refresh/trash/user/tag` variants.
  - `components/ProductChart.tsx` + `components/ChartRangeTabs.tsx` (new, client): history chart with client-side 7D/30D/ALL range window (filters loaded snapshots by age without remounting the chart).
  - `app/products/[id]/page.tsx`: migrated to the shared `SiteHeader` + `.detail-grid` layout; hero gets a `StatusPill`; chart uses the new range-tabbed `ProductChart`.
  - `app/alerts/page.tsx` (new): alert screen with in-app-only alerts — sign-in prompt when logged out, empty state, and `components/AlertsList.tsx` (client: mark-read / mark-all-read / dismiss via `PATCH`/`DELETE /api/alerts`).
  - `app/settings/page.tsx` (new) + `components/SettingsPanel.tsx` (new, client): theme picker (light/dark/system, persisted client-side) and account panel with sign-out.
  - `app/how-it-works/page.tsx`: expanded engineering page — steps, "What you get" (real numbers: 6 insights, 1,000 snapshots, 4 adapters), feature cards, data & privacy notes, stack summary; all on the shared header.
  - `app/privacy/page.tsx`, `app/terms/page.tsx`: migrated to the shared `SiteHeader`.
  - **Tests** (new): `tests/watchlist-query.test.ts` (12) — `productStatus` precedence, search + regex escaping, store/status filters, title/latest/target sorting, pagination bounds, and summary counting via a filter-aware fake collection.
- **Gate results (this batch)**: `bun run test` **20 files / 184 tests passed**, `bun run typecheck` clean, `bun run lint` clean. Dev server verified: `/`, `/alerts`, `/settings`, `/how-it-works`, `/privacy`, `/terms` and `/products/[id]` all return `200`; workspace, alerts, settings and engineering content render; invalid product id renders the not-found page (only the sandbox's known Google-Fonts egress warnings).
- **Intentionally deferred**: email/push delivery (in-app alerts only, per owner), variant comparison, demo example page.

### 2.0.0 - adopt versioned commits + universal COMMIT-HISTORY.md log

- **Date**: 2026-10-17
- **Why**: owner directive — every repo carries the same recognizable commit-log file name (`COMMIT-HISTORY.md`, repo root); numbering starts at `2.0.0` (history before this commit is unversioned).
- **Changes**:
  - `AGENTS.md`: "Commit Naming & Versioning (strict)" section — `2.0.x` schema with `.10` roll-over, one version per agent response / request batch, commits logged in `COMMIT-HISTORY.md`.
  - `COMMIT-HISTORY.md`: created at the repo root (same universal name in every project).

### 2.0.1 - rename project to PriceTracked

- **Date**: 2026-11-06
- **Why**: owner directive — rename the project from PriceTrail to PriceTracked everywhere, matching the live domain `pricetracked.vercel.app`.
- **Changes**:
  - GitHub repo renamed `abustark/price-trail` → `abustark/pricetracked` via `gh repo rename`.
  - Display brand `PriceTrail` → `PriceTracked` in header/footer, page titles, SEO/OG metadata, `opengraph-image`, `README.md`, `PROJECT-INFO.md`, `AUDIT.md`, `ANTIGRAVITY_EXECUTION_PROMPT.md`.
  - Slug `price-trail` → `pricetracked` in `package.json`, `package-lock.json`, `COMMIT-HISTORY.md` title, repo URLs and live URL (`https://price-trail-ruddy.vercel.app` → `https://pricetracked.vercel.app`).
  - Identifiers `pricetrail-*` cookies/storage keys → `pricetracked-*` (`pricetracked-guest-id`, `pricetracked-theme`, `pricetracked-google-auth`, `pricetracked-google-signin`, `pricetracked-drops`, dev secret fallback), `PRICETRAIL_` → `PRICETRACKED_`.
  - Paths and branch `D:\projects\price-trail` → `D:\projects\pricetracked`, `arena/01a030cf-price-trail` → `arena/01a030cf-pricetracked` in `AGENTS.md`.
  - Local folder lives at `D:\projects\pricetracked` (fresh clone of the renamed repo; old `price-trail` folder locked by OS and needs manual deletion).
  - `price_tracker` MongoDB database name in `.env.example`, `lib/db.ts` default and `README.md` left unchanged — it is a data identifier, not the project brand; renaming it would need a DB migration.
  - `abufolio.vercel.app` portfolio credit left unchanged — it is the owner's separate portfolio site.

### 2.0.2 - genuine price history only (P0 provenance fix)

- **Date**: 2026-11-06
- **Why**: completion-guide Priority 0 — synthetic baseline values (six invented `historical`/`mrp-baseline` points from `generateHistoricalBaseline()`) were influencing all statistics, chart timeline and BUY/WAIT advice. Price history must reflect real observations only.
- **Changes**:
  - `lib/scanner.ts`: removed `queueHistoricalBackfill` import and first-track backfill queue call — a new product now starts with exactly one genuine `direct`/`proxy` observation.
  - `lib/analytics.ts`: added `OBSERVED_SOURCES` (`direct`/`proxy`), `isObservedSample`, `selectObservedSamples` (filters synthetic rows before every stat; mixed-currency samples reduced to the latest observed currency); `calculatePriceStats` + `generateBuyAdvice` operate on observed samples only, including sample count and percentile/score.
  - `lib/history.ts` deleted (generator, FIFO queue and backfill logic — no dormant code left).
  - `lib/types.ts`: dropped `historyBackfilled`/`historyBackfilledAt` from `ProductDocument` and the unused `historicalPrices` field from `ScanResult`.
  - `app/products/[id]/page.tsx` + `app/api/products/[id]/route.ts`: sample queries now fetch `source ∈ {direct, proxy}` only; "Recent scans" labels simplified to Live/Proxy scan (no more Historical/MRP baseline rows).
  - `components/PriceChart.tsx`: removed synthetic dot styling, "Historical" legend entry and mrp-baseline tag — chart timeline, legend, snapshot count and ARIA summary show observed samples only.
  - `scripts/migrate-synthetic-history.mjs`: new idempotent migration — dry-run by default (counts by source), `--execute` writes a JSON backup then deletes only records with source `historical`/`mrp-baseline` (+ sane price/date checks) and unsets retired `historyBackfilled` flags on affected products; `--restore=<file>` re-inserts a backup; `direct`/`proxy` samples are never touched.
  - `README.md`: new "Price History Provenance" section (migration run/rollback steps) and an explicit **Vercel Hobby daily-cron-only scheduler constraint** note (owner decision: Option B — stay honest at 24h until Pro).
  - `AGENTS.md`: new "Scheduler & Vercel Hobby Constraint" section for AI agents (daily cron only, never advertise 6h on Hobby, never reintroduce synthetic history).
  - `PROJECT-INFO.md`: removed all backfill/synthesis claims; documents genuine-history-only behaviour.
- **Intentionally deferred to next batches**: scheduler cadence/scan-lock/retry work (P1 → `2.0.3`), in-app target alert events (P2 → `2.0.4`), tests/observability/a11y (P3+P4 → `2.0.5`).

### 2.0.3 - honest scan cadence, atomic scan locks, fetch hardening (P1)

- **Date**: 2026-11-06
- **Why**: completion-guide Priority 1 — the UI advertised a 6-hour cadence the daily Hobby cron cannot deliver, due-product processing had no atomic claim (overlapping cron/manual scans possible), and server-side fetching lacked redirect/content-type/size/DNS safeguards.
- **Changes**:
  - `lib/schedule.ts` (new): single source of truth — `CRON_SCHEDULE "0 0 * * *"`, `CRON_CADENCE_HOURS 24`, `DEFAULT_SCAN_EVERY_HOURS 24`, `SCAN_LOCK_TTL_MINUTES 5`, `INTER_PRODUCT_DELAY_MS 500`, `getCronScanLimit()` (env `CRON_SCAN_LIMIT`, default 10, max 50), `getCronTimeBudgetMs()` (env `CRON_TIME_BUDGET_MS`, default 45s), `getEffectiveScanEveryHours()` (effective cadence = max(product setting, cron cadence)).
  - `lib/scanner.ts`: default `scanEveryHours` 6 → 24; `nextScanAt` now uses the effective cadence; new `claimProductScan()` (atomic `findOneAndUpdate` on due+unlocked condition, sets `scanLockUntil`/`scanStartedAt`/`lastAttemptAt`) and `releaseScanLock()` (lock released on success and failure; failure keeps last valid price, sets `lastError`, bumps `failureCount`, schedules next attempt at effective cadence); `scanDueProducts()` rewritten — bounded batch, ~45s time budget, sequential processing with 500ms inter-product delay, per-product `{id, ok, skipped: locked|time-budget, error}` outcomes; stale locks self-expire after the 5-minute TTL.
  - `app/api/cron/scan/route.ts`: returns `{scanned, ok, failed, skipped, durationMs, schedule, results}`; batch limit comes from `lib/schedule.ts`.
  - `app/api/products/[id]/scan/route.ts`: manual rescan now atomically claims the product first (409 "A scan is already in progress…" when locked) and releases the lock on success/failure — cron and manual scans can no longer race.
  - `lib/stores.ts`: `assertWebProtocol` + `assertNoUrlCredentials` (rejects `user:pass@host` URLs) enforced on product URLs and every short-link hop; `isSafePublicHostname` hardened — private/loopback/link-local/CGNAT/benchmark/documentation/multicast/reserved IPv4 ranges, all numeric IPv4 encodings (decimal `2130706433`, hex `0x7f…`, octal `0177…`), IPv6 literals (loopback, `::ffff:` mapped, fe80::/10, fc00::/7, ff00::/8, 2001:db8, 6to4, Teredo; only global unicast passes), fail-closed on malformed numeric hosts; short-link resolver no longer auto-follows (`redirect: "manual"` everywhere, ≤5 hops, every hop re-validated).
  - `lib/url-guard.ts` (new, server-only): `assertSafeFetchTarget()` — protocol/credentials/public-hostname checks plus `node:dns` resolution requiring every resolved address to be public (DNS-rebinding hardening; TOCTOU limitation documented).
  - `lib/scanner.ts` fetch path: proxy mode now uses `redirect: "manual"` with same-origin validation (`assertProxyTarget`, `followProxyRedirect`) instead of `redirect: "follow"`; `assertHtmlResponse` rejects binary/non-HTML content types before parsing; `readBodyWithCap` caps response bodies at 2 MB (streamed, aborts past cap); retry backoff 350ms×n → 1s/2s (max 3 attempts preserved); misconfigured non-web proxy endpoints are ignored safely.
  - `app/products/[id]/page.tsx`: cadence chip shows the effective cadence (`Every 24h`), new "Scanned {date}" chip, and the error block now distinguishes last attempted (date + error) from last successful scan with an explicit stale-data explanation.
  - `.env.example` + `README.md`: `CRON_SCAN_LIMIT` documented; cron safety (locks, batch, budget, stale-lock expiry, failure handling) described.
- **Intentionally deferred to next batches**: in-app target alert events (P2 → `2.0.4`), tests/observability/a11y (P3+P4 → `2.0.5`).

### 2.0.4 - complete in-app target alerts (P2)

- **Date**: 2026-11-07
- **Why**: completion-guide Priority 2 — the target-price feature stored a target and drew a "reached" state, but had no real enabled/paused state, no alert events, no history surface, and no read/dismiss lifecycle. Keep it strictly in-app: no email or push claims.
- **Changes**:
  - `lib/guest.ts` (new) + `lib/viewer.ts`: shared `isGuestId()` (UUID guest cookie) used by the viewer cookie check and alert creation, so guest ids never get alert events; account ids (Google `sub`) are unaffected.
  - `lib/types.ts`: new `AlertEventDocument` (`productId`, `userId`, `target`, `observedPrice`, `currency`, `observedAt`, `readAt`, `createdAt`) and serialized `AlertEventView`.
  - `lib/alerts.ts` (new): `createAlertEvent` (skips guests, duplicate-key no-op), `loadAlertEvents` (latest 20 with product title/store labels), `markAlertsRead` (one or all, user-scoped), `dismissAlert` (user-scoped delete), `deleteAlertEventsForProduct` (cascade).
  - `lib/scanner.ts`: crossing detection in `scanAndSaveProduct` — event only when a genuine successful observation moves `targetPriceReached` false → true, the alert is enabled, and a target exists; transition state prevents duplicate events on later below-target scans. Exported `releaseScanLock` (was missing the keyword while the manual-scan route imported it).
  - `lib/db.ts`: `alert_events` indexes — `{userId, observedAt:-1}` for the watchlist and unique `{productId, target, observedAt}` for idempotency.
  - `app/api/alerts/route.ts` (new): `GET` list, `PATCH` mark one/all read (`{id}` or `{all:true}`), `DELETE ?id=` dismiss; all user-scoped and signed-in only.
  - `app/api/products/[id]/route.ts`: deleting a product now deletes its alert events; target edits keep setting `targetPriceReached` from the last genuine price (already-below-target copy is shown, no fabricated crossing event).
  - `components/TargetPriceAlert.tsx`: "Alert on / Paused" status pill, Pause/Resume button wired to `targetAlertEnabled`, dashed paused banner explaining tracking continues, and reached-box copy stating alerts are in-app only with a link to the alert history.
  - `components/AlertsPanel.tsx` (new, client): accessible region (`role="region"`, labelled heading, `aria-live` error), unread count, "Mark all read", per-event link to the product page, Mark read and Dismiss actions, and an empty state.
  - `app/page.tsx`: signed-in users' latest alerts loaded server-side (try/catch → `[]`) and rendered on the watchlist before the product list.
  - `app/globals.css`: styles for alert state pill, paused banner, reached note, alerts panel/list/actions with a small-screen layout — existing layout and themes untouched.
  - `README.md`: new "Target Price Alerts" section (in-app only, crossing rules, paused behaviour, cascade delete), alerts API endpoints, and data-model notes.
  - `PROJECT-INFO.md` + `app/privacy/page.tsx`: feature inventory and stored-data copy mention the in-app alert history (no email/push).
- **Intentionally deferred to next batches**: tests/observability/a11y (P3+P4 → `2.0.5`).

### 2.0.5 - unit tests, CI, observability and accessibility polish (P3+P4)

- **Date**: 2026-11-07
- **Why**: completion-guide Priority 3 (automated tests + observability) and Priority 4 (a11y/UX polish) — the reliability work from P0–P2 had no regression suite, no operational signal beyond UI errors, and two real accessibility gaps (form errors not associated with their inputs, silent watchlist load failure).
- **Changes**:
  - `vitest.config.mts` (new) + `package.json`: **Vitest** with a node environment, `tests/**/*.test.ts` include and the `@` alias; `npm test` (`vitest run`) and `npm run test:watch` scripts. No test touches the network, DNS or MongoDB — `fetch`, `node:dns/promises` and `@/lib/db` are mocked.
  - `tests/fixtures.ts` (new): deterministic price-sample factory plus JSON-LD/HTML fixture builders.
  - `tests/analytics.test.ts`: empty/one-sample baselines, repeated price, rise, fall, tied common price, mixed-currency rejection, legacy synthetic exclusion, MRP savings.
  - `tests/stores.test.ts` + `tests/url-guard.test.ts`: store detection, short links, private/loopback/link-local/CGNAT/reserved IPv4 + private IPv6 rejection, protocol/credential checks, URL normalisation, DNS-rebinding guard (public/private/no-record/DNS-failure).
  - `tests/scanner-parsing.test.ts`: JSON-LD, Open Graph, Amazon/Flipkart/Myntra/AJIO adapters, generic fallback, missing/malformed price, currency normalisation, stock state.
  - `tests/scanner-fetch.test.ts`: direct success, retryable failure then success, 5xx retry cap, non-retryable failure, bot-check page, non-HTML response, 2 MB body cap, safe same-store redirect, 5-hop limit, cross-store redirect refusal, proxy fallback.
  - `tests/schedule.test.ts` + `tests/scanner-schedule.test.ts`: effective cadence, batch/time-budget clamping, due-product filter, atomic claim (lock TTL + stale-lock recovery condition), lock release on success/failure, failure backoff at the effective cadence, last price preserved, duplicate-claim skip.
  - `tests/target-alerts.test.ts` + `tests/alerts-lifecycle.test.ts`: crossing transition truth table, guest exclusion, insert/duplicate/error handling, alert views with product metadata, mark-read, dismiss, cascade delete.
  - `tests/ownership.test.ts` + `tests/errors.test.ts`: product/scan/alert routes return 400/401/404 for malformed ids, signed-out viewers and non-owned products; PATCH rejects malformed bodies; error sanitisation hides DB/env details and caps length.
  - `lib/log.ts` (new): single-line JSON `logEvent()` for `scan_ok`, `scan_failed` and `cron_scan_summary` (store, source, attempts, counts, duration, schedule) — never URLs, tokens, emails or user ids.
  - `lib/scanner.ts`: `ScanResult.attempts` operational signal threaded through `fetchHtml`; logs on scan success/failure; exported testable helpers `parseProductHtml`, `looksBlocked`, `isRetryableFetchError`, `buildDueProductFilter`; crossing decision extracted to pure `shouldCreateAlertEvent()` in `lib/alerts.ts`.
  - `app/api/health/route.ts` (new): `GET` readiness — MongoDB `ping` with a 3s timeout, `200 {status:"ok",db:"up"}` or `503 {status:"degraded",db:"down"}`, `cache-control: no-store`, no secrets or error details.
  - `app/api/cron/scan/route.ts`: emits `cron_scan_summary` with counts and duration.
  - `components/TrackForm.tsx` + `components/TargetPriceAlert.tsx`: errors are now programmatically associated with their inputs via `aria-invalid` + `aria-describedby` (stable status ids).
  - `app/page.tsx` + `app/globals.css`: watchlist load failures show an honest `service-notice` ("your saved products are safe") instead of silently rendering an empty list; `loadProducts` returns `{products, failed}`.
  - `.github/workflows/ci.yml` (new): `npm ci` → lint → typecheck → `npm test` → build on push/PR (CI-only placeholder env, no real services).
  - `README.md`: new "Testing" and "Observability" sections, `/api/health` endpoint; `PROJECT-INFO.md`: test framework/CI facts. Test execution was intentionally deferred until the owner approves running gates.

### 2.0.6 - reconcile documentation with the shipped 2.0.x behaviour

- **Date**: 2026-11-07
- **Why**: owner request — the docs still described pre-P1/P3 behaviour (≤20 products per cron run, 6h defaults, "no test framework"), which contradicted the code after `2.0.2`–`2.0.5`.
- **Changes**:
  - `PROJECT-INFO.md`: full reconciliation against the current source — 68 commits, 100 tracked files, ~6,895 TS/TSX/CSS lines, 16 components, 13 lib modules, 6 pages, 10 API paths / 16 handlers, 3 collections / 7 indexes, 11 Vitest suites + GitHub Actions; architecture now documents the daily 24h cadence, bounded cron batch (default 10 / max 50, 45s budget), atomic scan claims + 5-minute stale-lock TTL, in-app alerts, structured logs, `/api/health`, DNS-aware SSRF guards and the a11y/error states. Resume examples corrected (`≤20 per run` → 10/50 bound) and no longer claim gates have passed.
  - `README.md`: tech stack lists React 19/TypeScript, Auth.js, Vitest and GitHub Actions; optional `CRON_SCAN_LIMIT`/`CRON_TIME_BUDGET_MS`/proxy env tuning documented; API section now covers track (POST), list, detail, PATCH/DELETE product, manual rescan, history reset (`DELETE /api/products/:id/samples`), recent drops and `/api/health`; "create or rescan" wording corrected.
  - `.env.example`: added `CRON_TIME_BUDGET_MS` alongside `CRON_SCAN_LIMIT`.
  - `AUDIT.md`: added a re-verification status block — point-in-time report; light `--muted` is now `#5d574a` (≈6.5:1, AA pass), nav/theme controls already 44px, errors already sanitised; the two genuine gaps (form-error association, watchlist load failure) were fixed in `2.0.5`; legacy typography/benchmark details may be stale.
  - No runtime code changed in this commit; tests were still not executed (owner approval pending).

### 2.0.7 - remove unused AI/dev scaffolding

- **Date**: 2026-11-07
- **Why**: owner request — the historical Arena brief was no longer needed, and the remaining AI/dev scratch material did not belong in the product repo.
- **Changes**:
  - Deleted `ANTIGRAVITY_EXECUTION_PROMPT.md` (historical Arena brief, superseded by `AGENTS.md` + `README.md`/`PROJECT-INFO.md`).
  - Deleted `.playwright-cli/` (3 one-off page snapshots from 2026-09-12), `PASTE- sandbox browser/` (4-file external visual-check kit) and `bug and fixes summary/` (3-file paste-in protocol/template) — 11 tracked files total, none referenced by app code, tests or CI.
  - `PROJECT-INFO.md`: counts updated to 89 tracked files and 69 commits; QA line now lists only `artifacts/*.png`, docs line drops `ANTIGRAVITY_EXECUTION_PROMPT.md`.
  - Kept intentionally: `AUDIT.md` (point-in-time audit with status block), `artifacts/*.png` (screenshots required by repo rule 4), `start-ai.bat` (local launcher).
  - No runtime code, tests or config changed.

### 2.0.8 - remove audit, screenshots and launcher

- **Date**: 2026-11-07
- **Why**: owner request — drop the previously retained `AUDIT.md`, `artifacts/` and `start-ai.bat`; confirm that visual UI checking still works without `PASTE- sandbox browser/` before finalising the cleanup.
- **Changes**:
  - Verified playwright/visual skills exist independently of the deleted paste kit: `C:\Users\abu\.claude\skills\playwright-cli\SKILL.md` ("Automate browser interactions, test web pages and work with Playwright tests"), `browser-testing-with-devtools/SKILL.md` and `webapp-testing/SKILL.md` are all present on disk, and `playwright-cli` + `browser` are available in this session. The deleted `PASTE- sandbox browser/` was a separate ABot-specific paste kit (`@sparticuz/chromium` + `puppeteer-core`, hard-coded `node server.js` on `:3000`, ABot selectors) — it was never a `SKILL.md` and is not needed for UI visual checks; it stays deleted.
  - Deleted `AUDIT.md`, all 6 files in `artifacts/` and `start-ai.bat` — 8 tracked files total, none referenced by app code, tests or CI (remaining `*.md` references are historical `COMMIT-HISTORY.md` entries only).
  - `PROJECT-INFO.md`: reconciled to `2.0.8` — 81 tracked files, 70 commits; Visual QA artifacts line and `AUDIT.md` docs reference removed. Note: repo rule 4 still requires any future screenshots to be saved under `artifacts/` (the folder will be recreated on demand).
  - No runtime code, tests or config changed.

### 2.0.9 - drop screenshot rule, run all test gates green

- **Date**: 2026-11-07
- **Why**: owner request — delete the `artifacts/` screenshot rule from `AGENTS.md` (screenshots are for the agent to view and verify, then delete — the owner doesn't need them saved), then run all test gates, which had never been executed since `2.0.5`.
- **Changes**:
  - `AGENTS.md`: rule 4 (save every screenshot under `artifacts/`) deleted; Commit-and-push is now rule 4, Order-of-Operations reference updated.
  - Gate fixes (all caught only because gates finally ran — none of these had ever been exercised):
    - `tests/stores.test.ts`: added missing `describe("URL normalisation")` opener — the file shipped in `2.0.5` with a syntax error (orphan `});`).
    - `lib/types.ts`: `scanLockUntil?: Date` widened to `Date | null` — `claimProductScan`'s `$or` filter explicitly matches null locks.
    - `lib/analytics.ts`: `isObservedSample` is now generic (`<T extends PriceSampleDocument>(sample: T): sample is T & { source: ObservedSource }`) so `filter()` narrows driver `WithId<T>` arrays too.
    - `app/products/[id]/page.tsx`: chart input filtered through `isObservedSample` (runtime-identical — the query already restricts to observed sources — and now type-correct).
    - `lib/stores.ts`: `isSafePublicHostname` reordered — dotted-quad IPv4 literals (e.g. `8.8.8.8`) now reach `isSafePublicIpv4` instead of being rejected by the pure-numeric check first (the classifier was dead code for decimal quads); single-integer hex (`0x7f000001`) now fails closed per the function's own doc comment. This fixes the DNS-accept path for hosts resolving to public IPs.
  - Gate results (first full run): `tsc --noEmit` clean, Vitest **11 files / 113 tests passed**, ESLint clean, `next build` compiled with 12 static pages. Local `node_modules` had stripped type declarations (`mongodb`, `@auth/core`); restored with `npm ci` (same lockfile, no dependency changes, 12 audit findings untouched).
  - `PROJECT-INFO.md`: reconciled to `2.0.9` — 71 commits.

### 2.0.10 - adopt Bun over npm

- **Date**: 2026-11-07
- **Why**: owner request — use Bun instead of npm from now on, recorded as a repo rule.
- **Changes**:
  - `AGENTS.md`: new Execution Rule 5 — dependencies via `bun install`, scripts via `bun run <script>`, one-offs via `bun x`/`bunx`; `npm`/`npm run`/`npm ci`/`npx` banned for this repo. Rule is runner-only: `package.json` scripts unchanged, CI workflow intentionally untouched (still npm) pending owner direction.
  - Verified Bun is available locally (`bun 1.4.4` at `C:\Users\abu\.bun\bin\bun.exe`). No gates re-run in this batch (not requested); next gate run will use `bun run`.
  - `PROJECT-INFO.md`: reconciled to `2.0.10` — 72 commits.
  - No code, tests or config changed.

### 2.1.0 - docs and CI switch to Bun

- **Date**: 2026-11-07
- **Why**: owner approval — finish the `2.0.10` Bun adoption in user-facing docs and CI (previously only the agent rule existed; commands still said npm).
- **Changes**:
  - `.github/workflows/ci.yml`: `actions/setup-node` → `oven-sh/setup-bun@v2`; `npm ci` → `bun install`; all four gates now run via `bun run` (scripts themselves unchanged). Note: no `bun.lock` is committed yet, so CI installs from `package-lock.json`; adding `bun.lock` + a frozen install is a possible follow-up, not done here.
  - `README.md`: Local Setup (`bun install`, `bun run dev`) and Testing (`bun run test` / `bun run test:watch`, CI wording) now show Bun commands.
  - `PROJECT-INFO.md`: stack Lint/Tests/CI rows, feature 16, and §5 gated commands switched to `bun install` / `bun run …`; noted all scripts run via Bun; reconciled to `2.1.0` — 73 commits. `package.json` scripts and `vercel.json` untouched (Vercel still builds via its default npm path — deployment switch not requested).
  - No app code, tests or configs changed; gates not re-run in this batch (not requested — next run uses `bun run` per rule 5).

### 2.1.1 - finish Bun migration and run gates via Bun

- **Date**: 2026-11-07
- **Why**: owner request — complete the npm→Bun migration (`bun.lock` + frozen CI + Vercel build), then run all test gates via `bun run`.
- **Changes**:
  - `bun.lock` (new) + `package-lock.json` (deleted): full lockfile migration; `bun install` (1.4.4) migrated from the old lockfile in ~97s. Tracked-file count unchanged (81): one added, one removed.
  - `.github/workflows/ci.yml`: install step is now `bun install --frozen-lockfile` (deterministic from `bun.lock`).
  - `vercel.json`: added `"installCommand": "bun install --frozen-lockfile"` and `"buildCommand": "bun run build"` so production builds run under Bun instead of Vercel's auto-detected npm path. Cron and header settings untouched.
  - `README.md` / `PROJECT-INFO.md`: CI wording now shows the frozen install; §5 notes the `bun.lock` migration and the removal of `package-lock.json`; PROJECT-INFO reconciled to `2.1.1` — 74 commits.
  - Gate results via Bun (CI order): `bun run lint` clean, `bun run typecheck` clean, `bun run test` **11 files / 113 tests passed**, `bun run build` compiled with 12 static pages in 27s (vs 2.5 min under npm).
  - No app code or tests changed.

### 2.1.2 - add dedicated fetch-timeout test

- **Date**: 2026-11-07
- **Why**: owner request — close the last micro-gap from the completion-guide audit: the P3 scanner table's "timeout" case had no dedicated test (the 18s abort flowed through the generic retryable path, untested by name).
- **Changes**:
  - `tests/scanner-fetch.test.ts`: new case "aborts a hung request at the fetch timeout and retries to the attempt cap" — mocks a fetch that only rejects when the abort signal fires, drives the clock with `vi.useFakeTimers()`/`runAllTimersAsync()`, and asserts the wrapped "Could not read this product price…" error plus exactly 3 fetch calls (18s abort × 3 attempts). No 18s real-time wait.
  - Gate results: `bun run test` **11 files / 114 tests passed**, `bun run typecheck` clean, `bun run lint` clean. (Build not re-run — no app code changed.)
  - `PROJECT-INFO.md`: reconciled to `2.1.2` — 75 commits.



### 2.1.3 - Phase 1 correctness/security patch (audit findings)

- **Date**: 2026-11-25
- **Why**: owner request — implement Phase 1 of the final implementation plan (`02-FINAL-IMPLEMENTATION-PLAN.md`) against the reviewed baseline `e49a2bb`: correctness, security and truthful tracking behaviour, before any schema migration or visual redesign.
- **Changes**:
  - `lib/schedule.ts`: **dispatcher due-slot policy** — `startOfDispatchSlot()` / `nextDueSlot()` schedule the next scan from the cron slot boundary the attempt happened in, fixing the P0 bug where "completion + 24h" could skip the next daily selection (~48h freshness); also `getMaxProductsPerUser()` (default 20, cap 100) and `getScanCooldownMs()` (default 10 min, 0 disables).
  - `lib/scanner.ts`: uses `nextDueSlot` on the create and failure paths; **identity-bound parsing** — `selectJsonLdProduct()` matches JSON-LD candidates (SKU/GTIN/identifier/URL) against the requested product identity (`extractRequestedIdentity()`), fails closed on ambiguous multi-candidate pages, and records `extractionMethod` + `identityVerified`; **offer-scoped availability** — `availability` (`in_stock`/`out_of_stock`/`unknown`) read from the selected offer only, replacing whole-page text inference; samples now store `availability`; new `scanClaimed()` (shared claim → scan → release), `requestProductScan()` (cooldown + claim for every scan trigger) and `scanCooldownRemainingMs()`; cron loop refactored onto `scanClaimed`; alert crossings now persist the event **before** advancing `targetPriceReached` (failed inserts retry on the next scan instead of losing the alert).
  - `lib/types.ts`: `Availability` type; `ScanResult`/`PriceSampleDocument` carry `availability`; `ScanResult` carries `extractionMethod`/`identityVerified`; `BuyAdvice.percentile` renamed to `rangePosition` (a range position, not a percentile) plus `limitedHistory`; `PriceStats.fullRange` for full-history aggregates.
  - `lib/history.ts` (new): `getLatestSamples()` (latest 1,000, chronological — fixes the oldest-first truncation that excluded the newest data) and `getFullRangeSummary()` (count + extrema over the full observed history).
  - `lib/chart-scale.ts` (new): `timeScaleX()` — timestamp-scaled chart x-axis; `components/PriceChart.tsx` uses it so equal distance = equal elapsed time and gaps stay visible.
  - `lib/auth-state.ts` (new): server-signed, single-use, 10-minute-window sign-in state tokens (HMAC + replay defence); `app/api/auth/google/start/route.ts` (new) issues them; `app/api/auth/google/route.ts` now **requires and verifies** the state before exchanging the code and forwards the PKCE `code_verifier`; `components/GoogleSignInPill.tsx` fetches the server state, generates an S256 PKCE challenge/verifier and sends state + verifier with the code; `app/auth/google/callback/page.tsx` fallback sends `state` too.
  - `lib/alerts.ts`: `createAlertEvent()` now returns whether the crossing was durably recorded (`true` = inserted / duplicate / not applicable, `false` = real insert failure) so callers can hold the reached state back and retry.
  - `lib/analytics.ts`: minimum-evidence gate for buy advice (≥10 observations across ≥14 days) — sparse/short histories return a "Building history" state instead of confident claims; range-position naming.
  - `app/api/products/route.ts`: POST enforces the per-viewer product quota and routes creation through `requestProductScan`; `app/api/products/[id]/scan/route.ts`: manual rescans enforce the cooldown (429) and use `scanClaimed`; `app/api/products/[id]/route.ts` + `app/products/[id]/page.tsx`: latest-window samples + full-range aggregates; stats grid shows full-range extrema/count.
  - `components/BuyAdviceCard.tsx`: range-position wording, "Building history" limited-history state; `app/page.tsx` + `app/globals.css`: hero chart labelled **Illustrative chart — decorative, not tracked data**; `components/RecentDrops.tsx`: tape relabelled **Current discounts vs MRP**; typical-price stat note clarified.
  - **Tests** (114 → 153, all passing): new `tests/scanner-identity.test.ts` (identity binding, fail-closed ambiguity, offer-scoped availability), `tests/history.test.ts` (latest-window >1,000 regression, full-range aggregates), `tests/chart-scale.test.ts` (timestamp proportionality/gaps), `tests/auth-state.test.ts` + `tests/auth-google-route.test.ts` (issue/verify, tamper/expiry/replay, route rejects unbound codes, PKCE forwarding), `tests/alert-durability.test.ts` (reached state held back on insert failure, retry succeeds); extended `tests/schedule.test.ts` (due-slot policy, quotas, cooldown) and `tests/scanner-schedule.test.ts` (midnight-edge and mid-day due scheduling, scan policy); updated obsolete whole-page-stock and two-point "all-time low" tests to the new honest behaviour.
  - `README.md`: due-slot policy, quotas/cooldowns, popup OAuth transaction binding, alert durability, parsing/history/honest-labels sections; test-coverage line updated.
- **Gate results (this batch)**: `bun run test` **17 files / 153 tests passed**, `bun run typecheck` clean, `bun run lint` clean. `bun run build` compiles but fails **only** at the build-time Google Fonts fetch because this sandbox blocks `fonts.googleapis.com` egress — an environment limitation, not a code defect (the dev server renders the homepage 200 with fallback fonts and `/api/health` correctly reports `db: down` without a configured `MONGODB_URI`).
- **Intentionally deferred to next batches**: shared catalog/history migration, watchlists rework, durable queue/worker/outbox, UI redesign (Phase 2+ per the plan). No production writes, deploys, migrations or paid services were performed.

### 2.1.4 - record owner decisions and revised phase scope

- **Date**: 2026-11-25
- **Why**: owner answered the Phase 0 decision questions (mode, data source, budget, notification channel); record them durably so later phases and future chats don't re-ask.
- **Changes**:
  - New `OWNER-DECISIONS.md` (repo root) — the four decisions with their implications:
    1. **Mode**: personal use + small recruiter sign-in cohort, not a mainstream app → shared catalog/migration de-scoped; no public-pilot infrastructure.
    2. **Data source**: direct retailer scraping + the existing scraper proxy → no PriceHistoryApp import or licensing (plan Phase 5 licensing dropped).
    3. **Budget**: free only → Vercel Hobby (daily cron) + MongoDB Atlas free tier; no paid services.
    4. **Notification channel**: in-app/site only → no notification outbox/email/push (plan Phase 3 delivery dropped).
  - Includes a revised phase outlook table mapping each plan phase to its post-decision shape.
  - `COMMIT-HISTORY.md` next-version line advanced.
- **Gate results**: documentation only — no code changed; the `2.1.3` suite (17 files / 153 tests), typecheck and lint remain green.
- **Next small phase** (pending owner go-ahead): Phase 2-revised — small correctness items with no migration, starting with the idempotent guest claim + visible status (P1: guest claim mutates DB during reads, failures return zero) and a `PROJECT-INFO.md` reconciliation to `2.1.3`.

### 2.1.5 - phase 2-revised: explicit idempotent guest claim + project-info reconciliation

- **Date**: 2026-11-25
- **Why**: owner approved Phase 2-revised after the Phase 0 decisions (`OWNER-DECISIONS.md`): small correctness items, no migration. Primary target is the P1 finding "guest claim mutates DB during reads; failures return zero"; also reconciling `PROJECT-INFO.md` (resume/portfolio fact sheet) to the current code.
- **Changes**:
  - `lib/viewer.ts`: **`getViewer()` is now a pure read** — no database mutation. Exposes `claim: ClaimStatus` (read from the `claim-status` cookie) and `claimPending: boolean` (from the `claim-pending` cookie). `claimGuestProducts()` rewritten as an **explicit, idempotent operation**: atomic per-product `findOneAndUpdate` claims (guest-scoped filter — concurrent or repeated runs cannot double-move), duplicate-URL merges (samples re-pointed, guest doc deleted), duplicate-key claim treated as a merge, and **failures reported** in a structured `ClaimResult` (`{ status, claimed, merged, error }`) instead of being silently swallowed.
  - `app/api/claim/route.ts` (new): `POST /api/claim` — the only place the claim runs. Requires a signed-in session, runs the claim, sets the `claim-status` cookie (`saved:<count>` / `failed`), and sanitizes failure messages.
  - Auth flows signal the transition: `app/api/auth/google/route.ts` (popup exchange) and `app/api/auth/[...nextauth]/route.ts` (wrapped Auth.js handlers) set the short-lived `claim-pending` cookie when a session is established with a guest cookie present and no claim recorded yet.
  - `components/ClaimWatchlist.tsx` (new): client component on the homepage — fires `POST /api/claim` once when pending, shows inline "Moving…" / "Saved N products…" / honest failure with a retry button; initialized from the server-provided claim status so a reload after a failed claim still offers retry.
  - `app/page.tsx`: replaced the old inline `claimedCount` notice with `<ClaimWatchlist pending claim />`; `app/globals.css`: failure-notice + retry-button styles.
  - **Tests** (new, 16): `tests/guest-claim.test.ts` (12 — move/merge/idempotency/concurrent-skip/duplicate-key/failure visibility/no-mutation-on-reads/claim-status cookie reading) and `tests/claim-route.test.ts` (4 — 401 unauthenticated, no-guest no-op, saved status cookie, sanitized failure + failed cookie); `tests/auth-google-route.test.ts` extended with claim-pending signal cases (guest cookie present / absent / claim already completed).
  - `PROJECT-INFO.md`: fully reconciled to `2.1.5` — scanner 1,123 lines, 19 suites / 172 tests, 12 API routes / 17 handlers, 17 components, 16 lib modules, 92 files / ~9,984 lines, 30 commits on `main` (per GitHub), due-slot scheduling, quotas/cooldowns, identity-bound parsing, offer-scoped availability, timestamp chart axis, range-position advice + minimum-evidence gate, explicit idempotent guest claim, PKCE, updated resume/portfolio examples and keywords.
  - `README.md`: documents the guest→account claim flow, `POST /api/claim`, and the extended test coverage.
- **Gate results (this batch)**: `bun run test` **19 files / 172 tests passed**, `bun run typecheck` clean, `bun run lint` clean. Dev server verified: homepage renders `200` with the `ClaimWatchlist` component, `POST /api/claim` compiles and correctly returns `401 {status:"none"}` for unauthenticated callers (no compile errors; only the sandbox's known Google-Fonts fallback warnings).
- **Intentionally deferred**: shared catalog/migrations (de-scoped by the owner's personal/cohort decision), notification outbox (in-app alerts only), durable queue/worker (free-tier constraint), UI redesign.
