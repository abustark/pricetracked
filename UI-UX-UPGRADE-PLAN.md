# PriceTracked — Full UI/UX Upgrade Plan (2026)

> **Status:** Proposal for owner approval — no UI code has been changed by this document.
> **Plan version:** prepared with `2.2.13` (audit + plan only).
> **Scope:** Every page, component, token, interaction, mobile/PWA layer, accessibility fix,
> performance fix, and trust/SEO touchpoint in the app. Preserves every existing feature and
> the "genuine observed history only" promise.
> **Inputs:** Repo inventory of all routes/components/API/lib modules; full UI/UX & IA audit;
> accessibility (WCAG 2.2 AA) audit; motion & performance audit; direct read of
> `app/globals.css`, `app/layout.tsx`, `app/privacy/page.tsx`, share OG image; plus the
> owner's brief (modern 2026 "transparent blur" design language inspired by Apple/Google/Samsung/OPPO,
> subtle animation, PC + mobile, flexible spaces, no mistakes).

---

## 0. How to read this plan

- **Sections 1–4** = why: guardrails, what the audits found, what comparable products and
  current OS design languages teach us.
- **Sections 5–7** = what: the design direction, the token/component system, navigation/IA.
- **Sections 8–14** = where: page-by-page blueprint, component catalog, motion, mobile/PWA,
  accessibility, performance, content/SEO.
- **Sections 15–18** = how and when: backend implications, phased roadmap with file-level tasks
  and acceptance criteria, test plan, risks/open decisions for the owner.

Every recommendation is tagged by priority:
- **P0** — blocks core use, breaks WCAG AA, or contradicts the trust promise.
- **P1** — significant confusion, waste, or gap that a premium product must not ship.
- **P2** — polish, consistency, maintainability.

---

## 1. Executive summary

PriceTracked's foundations are strong: a clean App Router architecture with server pages and
small client islands, a zero-dependency SVG chart, honest MRP handling, genuine direct/proxy
observations, and a warm/teal identity with real personality. The audits show the *product*
is ahead of its *interface*:

1. **The trust story is contradicted in the UI.** The home hero shows a fabricated price chart
   with realistic INR numbers; the chart legend labels proxy samples as "Live scan"; the share
   page computes stats from 500 samples while the owner page uses 1,000; "Reset history" sits
   as an equal-weight primary button beside "Scan now". A trust-first price tracker cannot
   afford any of these.
2. **Mobile is structurally incomplete.** The main navigation is `display:none` below 680px
   with no replacement; `viewportFit: cover` is set but no safe-area insets exist; controls and
   layout are cramped in ways that a bottom tab bar + sheets would solve.
3. **The interface is dated relative to what the owner wants.** It is a warm editorial layout
   with one glass card and a few scroll reveals — not a 2026 interactive system. The CSS is
   1,050 lines of append-only layers with duplicate selectors, undefined classes in use, and
   four preloaded font families.
4. **Accessibility has concrete AA failures.** Dark-mode primary buttons are `#fff` on
   `#4ad0bd` (1.90:1), light `--warm` text is 2.36:1, several badges fail 4.5:1, focus rings
   are removed on key inputs, the skip link doesn't skip chrome, headings jump levels, hover
   over the chart floods screen readers, and focus is lost after almost every async action.
5. **Performance has measurable waste.** Every keystroke in watchlist search triggers both an
   RSC server render and an API fetch (duplicated DB work); the chart re-renders up to 220
   circles per pointer move and uses an SVG blur filter; four fonts allocate ~190–270 KB;
   a full-viewport blur overlay runs at navigation; the service worker caches nothing.

**The recommended direction — "Warm Liquid Glass":** keep PriceTracked's warm cream + deep teal
identity and editorial Fraunces display type, but rebuild the surface system around adaptive
layered glass inspired by Apple's Liquid Glass (iOS 26/27), Material 3 Expressive's shape and
spring motion, One UI's calm rounded cards, and ColorOS's luminous layering. Glass is used for
*functional floating layers* (sticky nav, bottom tab bar, mobile sheets, popovers, sticky
product action bar, hero tracker, dialogs) and the background becomes a soft ambient mesh;
*content and data surfaces stay near-opaque frosted paper* so numbers, charts and small labels
keep AA contrast on every backdrop. Motion is subtle, purposeful, GPU-friendly, library-free
(CSS + WAAPI), and fully gated by `prefers-reduced-motion`, `prefers-reduced-transparency`,
`prefers-contrast`, and `forced-colors`.

**Proposed rollout:** 8 owner-approved phases (Phase 0 foundation/stabilization through Phase 7
perf/SEO/QA). Each phase is independently shippable, verifiable, and preserves all existing
routes and features.

---

## 2. Non-negotiable guardrails

These come from repo rules and prior owner decisions and apply to every phase:

1. **Genuine history only.** Never synthesize, generate, or imply price data. Any illustration
   must be clearly abstract or real, labelled observed data. `OBSERVED_SOURCES = direct | proxy`
   remains the only source of stats and charts.
2. **MRP is reference only.** Keep the retailer-stated MRP number, never label it a real
   discount or savings, always keep the suspicious-MRP flag, and never reintroduce `% off MRP`.
   Existing copy rules in `lib/price-insights.ts`, `lib/email.ts`, `lib/analytics.ts` stay intact.
3. **No homepage suggested-drops feed or showcase pool.** Removed in `2.2.10`; do not
   reintroduce via a redesign.
4. **Free tier only.** No paid services/libraries/assets. Vercel Hobby = daily cron only
   (`0 0 * * *`). UI copy must say scans are rechecked daily, never imply near-real-time.
5. **Honest states everywhere.** Email/push/guest/not-configured/failed states must say the
   truth; remove developer env-var names from user-facing copy but keep the honest status.
   Guests never receive email or push alerts.
6. **Alerts go to the owner-approved email** (`basith5432@gmail.com`, Resend default sender).
7. **Existing features remain:** watchlist filters/sorts/pagination, target alerts, auto-low
   alerts with hysteresis, compare links, share links + OG cards, PWA/push, health endpoint,
   email unsubscribe, cron scan.
8. **Accessibility is part of the design, not a later patch.** WCAG 2.2 AA acceptance criteria
   in §12 are gates for every phase.
9. **No test/build/lint/screenshot gates without explicit owner request.** This plan lists
   verification steps; they run only when the owner says so.
10. **One version number per owner request batch; commit + push significant changes; log in
    `COMMIT-HISTORY.md`.**

---

## 3. Audit inputs & what they told us

### 3.1 Current surface map (verified)

| Area | Files |
|---|---|
| Pages | `/` (`app/page.tsx`), `/products/[id]`, `/alerts`, `/settings`, `/share/[token]`, `/how-it-works`, `/privacy`, `/terms`, `/auth/google/callback`, 404 (`app/not-found.tsx`) |
| Client components (20) | `PriceChart`, `ProductChart`, `ChartRangeTabs`, `TrackForm`, `WatchlistTable`, `ProductImage`, `ThemeToggle`, `TargetPriceAlert`, `CompareLinks`, `AlertsPanel`, `SettingsPanel`, `PushSettings`, `SharePanel`, `ClaimWatchlist`, `GoogleSignInPill`, `AccountMenu`, `BackButton`, `RescanButton`, `ResetHistoryButton`, `ServiceWorkerRegister` |
| Server components (4) | `AuthButton`, `BuyAdviceCard`, `SiteFooter`, `Icons` |
| API routes (17) | products CRUD/scan/samples/share/compare, alerts, preferences, claim, push, cron, auth, unsubscribe, health |
| Libs | `scanner`, `watchlist`, `analytics`, `price-insights`, `deal-alerts`, `alerts`, `price-events`, `email`, `push`, `share`, `compare`, `history`, `schedule`, etc. |
| Styling | Single 1,050-line `app/globals.css`; no Tailwind config; no animation/chart/icon libraries |
| PWA | `app/manifest.ts`, `public/sw.js` (push + notification click only), `public/icons/*`, `ServiceWorkerRegister` |
| Tests | 26 Vitest files, 7 Playwright smoke tests, `scripts/smoke.mjs` |

### 3.2 Consolidated top findings (P0/P1/P2)

#### P0 — blocks use / breaks trust / fails AA
1. **No mobile navigation** — `.main-nav { display:none }` ≤680px, no replacement; Alerts/Settings
   unreachable from mobile header (`app/globals.css:676`).
2. **Fake hero price chart** — hardcoded SVG with ₹1,49,900 / ₹1,32,400 in `app/page.tsx:101-134`
   under tiny disclaimer, on a product whose whole promise is genuine observed data.
3. **Destructive Reset History as a primary button** beside Scan now
   (`app/products/[id]/page.tsx:231-234`, mobile 50/50 grid `globals.css:739`), native confirm only,
   wipes genuine observations.
4. **WCAG AA contrast failures** (details §12): dark primary button 1.90:1, light warm text
   2.36:1, deal pill 2.87/4.00:1, FAIR badge 4.23/2.49:1, success badges 3.96–4.34:1,
   light chart MRP line 2.11:1, hero gradient text tail 2.29:1.
5. **Focus indicators removed** on search input, target input, filter/select/compare/share inputs
   (`globals.css:222,391,847`), with only a ~1.17:1 halo replacement.
6. **Landmarks/skip link wrong** — topbar/footer inside `<main id="main-content">`; skip link jumps
   to top including chrome; `main` not focusable; back button precedes header in DOM.
7. **Search/filter double-fetch** — every keystroke triggers `router.replace` (RSC re-render of
   `force-dynamic` page with DB queries) *and* `/api/products` fetch; out-of-order responses
   possible; row actions also fire `fetchList()` + `router.refresh()`.
8. **Chart interaction hot path** — unthrottled pointermove re-renders up to 220 circles + SVG
   `feGaussianBlur` filter; `aria-live` on hover floods screen readers; chart buried under 6 blocks.

#### P1 — confusion, trust drift, waste
9. **Duplicate/conflicting price concepts** on product page: "Current price" twice, "Typical price
   (most common snapshot)" vs "Usual tracked price (P75)" vs multiple "lowest" definitions.
10. **Chart legend mislabels proxy samples as "Live scan"** (`PriceChart.tsx:304-306`).
11. **Share stats window mismatch** — share uses 500 samples, owner 1,000
    (`app/share/[token]/page.tsx:49` vs `lib/history.ts:7`).
12. **Signed-in home buries watchlist** under tall marketing hero (~110px margin) and an empty
    alerts panel.
13. **Stale false positives** — status flips to stale at exactly 24h with no grace, while default
    cron batch is 10 products vs 20-product quota (`lib/schedule.ts:27-29,84`; `lib/watchlist.ts:29-38`).
14. **Inconsistent headers** copy-pasted per page (different links, no active state, no nav on
    product page); subpage BackButton above brand header; product back link always loses origin.
15. **No loading/error boundaries or route skeletons** (`app/loading.tsx`, `error.tsx` absent;
    `.skeleton-card` CSS unused).
16. **Unconfigured/deployment copy leaks env var names** (`PushSettings.tsx:190-196`,
    `SettingsPanel.tsx:62,210-223`, `TargetPriceAlert.tsx:221`).
17. **Privacy policy omits push subscriptions and public share tokens/pages**.
18. **Alerts duplication/limits** — same panel on home (20) and `/alerts` (50), no “view all”,
    no unread badge, no filters/date grouping/load-more, no undo.
19. **Theme model inconsistent** — header 2-way switch loses "System", no `matchMedia` listener,
    Settings radiogroup has wrong pre-hydration state and no arrow-key behavior.
20. **Missing/undefined CSS classes in use** — `.button-primary`, `.button-ghost`
    (`TargetPriceAlert`), `.icon-button` (`CompareLinks`), `.danger-outline` (`SharePanel`),
    `.dot.pulse` (`BuyAdviceCard`, `TargetPriceAlert`) → unstyled controls/invisible dots.
21. **Hydration mismatches** — `SharePanel` absolute URL input; `WatchlistTable.relativeTime()`
    calls `Date.now()` during SSR render.
22. **Rescan/Reset error handling can hang** — unguarded `response.json()`, no `try/finally`.
23. **Fonts** — 4 preloaded families (Geist, Geist Mono, Fraunces, Playfair); Playfair used in
    two footer spots; est. 190–270 KB woff2.
24. **Mobile/PWA gaps** — no safe-area insets despite `viewportFit: cover`; manifest lacks
    shortcuts/screenshots/description-rich fields; SW caches nothing; no update/install UX beyond
    a basic prompt; PWA icon quality review needed.
25. **Focus loss after async actions** across alerts, compare, share, target save, remove, reset;
    conditional live regions; errors polite instead of alert.
26. **How-it-works omits daily cadence, target vs auto-low rules, push/compare/share**; has
    vanity stats ("URL to get started: 1", hardcoded 6/1,000/4).
27. **“Try example” chips silently create real tracked products** and consume quota.
28. **No next-scan ETA** despite `nextScanAt` existing on the product document.
29. **Orphan/unstyled controls & duplicate link tab stops** — watchlist thumb + title both link
    to the same product; product image `alt` duplicates adjacent heading.
30. **No data export/delete-account controls**; privacy defers deletion to GitHub.

#### P2 — polish / maintainability
31. CSS append-only with duplicate selectors, hardcoded chart/MRP colors, `transition: all`,
    width-animating progress bar, hero intro lasting ~2.3s, two infinite animations.
32. Emoji icons mixed with SVG icon set (BuyAdviceCard, WatchlistTable, TargetPriceAlert).
33. Sign-out implemented two ways (`AuthButton` server action vs `SettingsPanel` `next-auth/react`
    import that drags the client runtime into `/settings`).
34. Tiny 9.5–11px labels over translucent surfaces; many 30–42px controls below 44px touch best
    practice; links without persistent non-color affordance (`.text-link`, inline links, footer).
35. `next.config.ts` minimal; no `staleTimes`; product is 6/initial watchlist payload includes
    fields not rendered; up to 1,000 samples (~70 KB) serialized to render 220 points.
36. `sitemap`/`robots` absent; root has no JSON-LD; share OG card has no sparkline/history context;
    product pages are private (correctly not indexed).
37. `PROJECT-INFO.md` test counts stale (24/229 vs actual 26 files); `Playfair Display` tokens
    unused beyond footer; dead stagger selectors at `globals.css:604-608`.

### 3.3 CSS / design-system audit (direct read of `app/globals.css`)

- **Tokens:** warm paper light (`#f7f4ec`/`#fffdf7`, ink `#16130d`, teal `#0b6b5f`), dark teal
  (`#0c1414`/`#172523`, accent `#4ad0bd`). Radii 9/15/25px. Shadows 2 tokens.
- **Architecture:** one file, 7 append-only eras (base → Phase 4 → 2.2.3 → 2.2.10). Many
  long single-line rules; duplicates (`.grid`, `.main-nav`, `.product-card`/`.watchlist-card`,
  `.hero-*`); hardcoded `#3b82f6`, `rgb(245,158,11)`, `rgb(217,119,6)`, store-dot colors.
- **Responsive:** 900px and 680px breakpoints only. Mobile hides `.main-nav`; product actions
  become 2-col grid; chart 250px; watchlist cards reflow. No small-phone (≤360px) tuning, no
  landscape/short-viewport handling, no safe-area insets.
- **Glass/blur today:** `.hero-tracker-card` blur(16px) above the fold; `.page-transition`
  blur(12px) full viewport (missing `-webkit-` prefix); fixed grain layer `z-index:90`;
  `[data-reveal]` scroll-driven reveals; no transparency/contrast/forced-colors fallbacks;
  reduced-motion global kill switch exists (keep as safety net).

### 3.4 Mobile / PWA audit (from code read)

- `app/manifest.ts`: name/short_name/description/start_url/scope/display standalone/colors/
  icons (192, 512, maskable 512). **Missing:** `id`, `orientation`, `categories`, `shortcuts`
  (Alerts, Settings, Add), `screenshots` (install richness), `display_override`, `lang`.
- `public/sw.js` (2 KB): `install` skipWaiting, `activate` deletes caches, `push` display,
  `notificationclick` focus/open. **No fetch/cache strategy, no offline fallback page, no
  update notification.**
- `viewportFit: "cover"` set but zero `env(safe-area-inset-*)` usage.
- `app/theme_color` meta via viewport light/dark good; `appleWebApp` capable set.
- Install/push UI exists in `PushSettings` (honest states, good) but copy shows env var names
  and sits outside the settings grid rhythm.

### 3.5 Accessibility audit (summary — full criteria in §12)

- Strong starts to keep: skip link exists; global `:focus-visible` ring; 44px min on many
  header controls; `prefers-reduced-motion`; reduced-motion-gated scroll reveals; SVG icons
  aria-hidden; chart keyboard arrows/Home/End; form `aria-invalid`/errors on TrackForm;
  honored native `<details>` account menu basics.
- Failures/gaps listed in §3.2 #4–6, #19, #25, #29 and detailed by flow in §12.

### 3.6 Motion & performance audit (summary)

- Client islands are well-bounded; server pages stay server. Two bundle leaks: `next-auth/react`
  in `SettingsPanel`; `lib/stores.ts` (447 lines) pulled into client bundles.
- Chart: hand-rolled SVG 720×300, downsample 220; no library (keep). Issues: per-pointer-move
  state update, 220 circles always, SVG `feGaussianBlur`, per-render `Intl` construction,
  `Math.min(...spread)` over 1,000 points per render.
- Images: raw `<img>` hotlinked from retailer CDNs, no `srcSet`, 20 cards/page.
- Dynamic TTFB: sequential awaits (`ensureUserEmail` before watchlist queries on home).
- Budgets proposed in §13.

### 3.7 Content / trust / SEO snapshot

- Positive trust content: deal insight explains P75, real-drop threshold, 90-day window,
  confidence pill, MRP suspicion warning; how-it-works `#price-math` section; share OG card
  says “never retailer MRP”.
- Gaps: hero fake chart; repeated MRP warnings (3×) for suspicious products; conflicting
  "normal" definitions; How-it-works thin steps + missing alert/cadence docs; Privacy missing
  push/share data; no JSON-LD/sitemap/robots; root metadata minimal; "share page vs owner
  numbers" mismatch; product 404 conflates signed-out/not-owned/missing; no data export/delete
  controls; demo chips create real products.

---

## 4. Market & design-language research

### 4.1 Price-tracking and adjacent benchmarks

| Product / site | What to borrow | What to avoid |
|---|---|---|
| **Keepa** | Dense data trust: clear chart with min/max markers, rank/sales context, explicit "data observed" language. | Cluttered tables, dated visual chrome, wall-of-numbers first impression. |
| **CamelCamelCamel** | Simple "current / lowest / highest / average" summary; obvious alert creation (price watch). | Clunky forms, ad-heavy layout, weak mobile hierarchy, unclear MRP semantics. |
| **PriceHistory.app** | Clean single-product page focused around chart + price list; quick store switching. | Generic template feel; sparse insight copy. |
| **Honey / Capital One Shopping** | One-tap "watch this price" motion; friendly microcopy; price-drop badges with dates. | Dark-pattern urgency, coupon noise, hidden how-it-works, trust-eroding claims. |
| **Slickdeals** | Deal cards with clear timestamps and community context; strong mobile list scanning. | Deal-feed clutter; user cannot tell "historical low" from "today's promo". |
| **Google Shopping price insights** | Clear range visual ("typical range" band), compact insight chips, native Material motion. | Opaque data provenance; no long-term chart depth. |
| **Amazon/Flipkart product pages** | Sticky mobile buy bar; image gallery rhythm; store identity chips. | Fake discount theatre; urgency dark patterns; banner overload. |
| **TradingView / fintech chart UIs** | Chart as first-class hero: crosshair, range pills, baseline/target lines, keyboard access, crisp typography. | Density overload, tiny labels, too many indicators by default. |
| **Linear / Arc / Vercel** | Dark/light token discipline, glass-like floating chrome, subtle spring motion, command palette, keyboard-first, high-quality empty states. | Over-minimalism that hides data; marketing copy replacing utility. |
| **Apple (iOS 26/27, macOS 27)** | Liquid Glass floating controls, concentric radii, scroll-edge fades, spatial hierarchy, calm typography, Clear/Tinted glass user control. | Glass on content cards; low-contrast text over busy backdrops. |
| **Airbnb** | Search/filter chips, sticky action bar, optimistic UI, strong mobile sheets, trust-focused copy. | Heavy client bundles; overlong onboarding. |
| **Material 3 / Android 16 apps** | Expressive shape morphing, springy state feedback, dynamic color roles, edge-to-edge. | Random large shapes hurting information density. |

### 4.2 OS design-language synthesis (as of late 2026)

> Note on naming: the owner called it "iOS 28 style." As of December 2026 the public Apple
> releases are **iOS 26** (which introduced **Liquid Glass**) and **iOS 27** (a readability and
> personalization pass over Liquid Glass, adding a Clear–Tinted slider and more transparency
> controls). We implement the *Liquid Glass design principles* — not a literal OS clone — and
> let the user control glass intensity, matching Apple's own direction.

- **Apple — Liquid Glass (iOS 26 / 27):** a translucent material that refracts/reflects content
  behind it, reserved for a **functional layer** of controls and navigation floating above
  content; concentric corners; rounded floating toolbars; scroll-edge blur/fade under bars;
  tinted vs clear variants; spring-driven press feedback. Lessons: glass navigation chrome +
  solid content surfaces; user-adjustable transparency; readability over spectacle.
- **Google — Material 3 Expressive (Android 16):** bold shape library (pills, squircles,
  morphing containers), spring motion instead of linear easing, dynamic color roles, larger
  type scale, grouped toolbars. Notably **not defined by blur** — expressiveness comes from
  shape, color, and motion. Lessons: expressive state transitions (segmented control indicator
  pill sliding, button press morph, sheet spring) and clear tonal roles.
- **Samsung — One UI 8+:** generous corner radii, calm spacing, floating rounded panels, soft
  layered depth, large touch targets, minimal borders, bottom-anchored controls for one-handed
  use. Lessons: breathing room, bottom-first mobile ergonomics, soft depth without heavy blur.
- **OPPO — ColorOS 16:** luminous layered cards, fluid glass-like translucency on widgets and
  controls, gentle light/color gradients, smooth spring animations, strong system-level
  consistency. Lessons: ambient gradient backdrop + light-refracting card highlights +
  restrained highlights (1px inner light border, soft outer shadow).

### 4.3 Anti-patterns we will explicitly avoid

- Glass on every card, or glass over animated/busy gradients behind text (contrast roulette).
- Blurring the full viewport during navigation (costly and disorienting).
- Neon gradients, glowing borders, fake 3D, gimmicky cursor trails, constant parallax.
- Animating layout properties (`width`, `height`, `box-shadow`, `background-position`).
- Hiding information behind glass or motion; no hover-only controls on touch.
- Replacing data density with marketing whitespace on the utility screens.
- Dark-pattern urgency, countdowns, or any implication that MRP savings are real.

---

## 5. Design direction — "Warm Liquid Glass"

### 5.1 Concept

PriceTracked keeps its **warm paper + deep teal** soul — it should still feel like a calm
financial notebook, not a crypto dashboard. The upgrade layers three ideas:

1. **Ambient warm glass backdrop.** A very soft, slow static mesh of cream/teal/amber radial
   glows (pure CSS gradients, no animation by default) replaces the flat grid+grain overlay.
   In dark mode, deep forest-teal with faint teal/amber light pools. This gives glass something
   meaningful to refract without hurting text contrast.
2. **Floating glass chrome, frosted paper content.** Navigation bars, mobile tab bar, sheets,
   popovers, sticky product action bar, hero tracker card, and dialogs use layered translucent
   glass (blur + saturation + inner top highlight + soft shadow) with concentric radii.
   Content panels, watchlist cards, stat tiles, charts, forms, and tables use **high-opacity
   "frosted paper"** (`~94–98%` surface with a subtle 1px inner highlight) — they *feel* glassy
   and layered, but numbers remain AA-readable over any backdrop.
3. **Expressive micro-motion.** Spring-like easing on press/sheets/segmented controls, sliding
   active indicators (nav, tabs, filter chips), chart draw-in, list enter stagger (capped),
   and scroll-edge effects under sticky bars. Every animation is ≤420ms unless it is a
   one-shot chart draw (600ms), reduced-motion aware, and transform/opacity based.

### 5.2 Material hierarchy

| Layer | Token | Usage | Blur |
|---|---|---|---|
| Ambient background | `--bg` + `--ambient-*` | Page backdrop | none |
| Content surface (frosted paper) | `--surface` (~0.96 opacity), `--surface-solid` | Panels, cards, stat tiles, inputs, alert rows | none or 0px (tone/opacity only) |
| Elevated surface | `--surface-raised` | Popovers/dropdowns when not glass | none |
| Glass thin | `--glass-thin` | Inline chips, secondary floating pills | ≤8px, desktop only |
| Glass regular | `--glass-regular` | Sticky topbar, mobile tab bar, sticky action bar, hero tracker | 14–20px + saturate(140%) |
| Glass thick | `--glass-thick` | Sheets, dialogs, command palette/quick-add | 24px + saturate(160%) |
| Scrim | `--scrim` | Modal/sheet backdrops | blur only on fine pointer, ≤8px |
| Focus ring | `--focus-ring` | 2px outline + 2px offset | none |

**Glass rule:** a glass surface must always have (a) opaque fallback under
`prefers-reduced-transparency` or unsupported browsers, (b) sufficient fill alpha that body
text inside meets 4.5:1 against worst-case backdrop, or (c) only decorative/large text on glass.
Interactive glass controls use light text only if contrast is verified; otherwise solid ink on
a light glass fill.

**User glass control (Owner setting, defaults to "Standard"):** `Standard` / `Clear` / `Solid`
stored in `localStorage` alongside theme. Maps to a `data-glass` attribute on `<html>`;
`Solid` disables backdrop-filter globally. This directly mirrors iOS 27's Clear/Tinted slider
and guarantees low-end device performance.

### 5.3 Mood board words

Calm · precise · honest · tactile · warm-paper-meets-liquid-glass · editorial serif + modern
grotesk · restrained teal/amber accents · generous negative space on marketing pages, compact
clarity on data pages.

---

## 6. Design system specification

### 6.1 Color tokens

Restructure both themes with semantic tokens and **verified AA pairs**. Proposed values
(light/dark); every pair listed in §12 must pass before shipping a phase.

**Light (warm paper):**
- `--bg: #f7f4ec`, `--bg-alt: #f1ecdf`; ambient glows: teal `rgba(11,107,95,.10)`, amber
  `rgba(232,149,28,.10)`, violet `rgba(111,95,208,.06)`.
- `--surface-solid: #fffdf7`, `--surface: rgba(255,253,247,.94)`,
  `--surface-muted: #f4f0e4`, `--surface-raised: #fffefb`.
- `--ink: #16130d`, `--text: #16130d`, `--muted: #5d574a` (keep ≥6:1).
- `--line: #e6dfcf` (decorative dividers), `--line-strong: #b9ad92` (interactive borders ≥3:1
  against surface; adjust to pass 3:1 for inputs/controls).
- `--accent: #0b6b5f`, `--accent-strong: #07544a`, `--accent-soft: #dcf0ea`,
  `--accent-wash: #ecf6f2`, `--on-accent: #ffffff`.
- `--warm-strong: #9a5a00` (text-safe orange/brown, ≥4.5:1) replacing `--warm` for small text;
  `--warm: #d9820b` only for non-text accents/graphics; `--warm-soft: #fdf1dc`.
- `--success: #146c43` (text-safe), `--success-soft: #e2f3ea`; `--danger: #a93226`
  (text-safe), `--danger-soft: #f9e7e4`; `--violet: #5b4bb8`, `--info: #1d5fa8`
  (`--info-soft: #e3effb`) replacing hardcoded `#3b82f6`.
- `--focus-ring: #0b6b5f`.
- Glass vars: `--glass-regular: rgba(255,252,245,.72)`; `--glass-thin: rgba(255,252,245,.55)`;
  `--glass-thick: rgba(255,253,249,.86)`; glass border `rgba(255,255,255,.55)`; inner
  highlight `inset 0 1px 0 rgba(255,255,255,.7)`.

**Dark (deep forest teal):**
- `--bg: #0b1312`, `--bg-alt: #0f1c1a`; ambient glows teal `rgba(74,208,189,.12)`, amber
  `rgba(244,187,75,.07)`.
- `--surface-solid: #152421`, `--surface: rgba(19,32,29,.94)`, `--surface-muted: #11201d`,
  `--surface-raised: #1b2d29`.
- `--ink: #ecf7f3`, `--text: #ecf7f3`, `--muted: #a4b8b3`; `--line: #27403a`,
  `--line-strong: #3f5c55`.
- `--accent: #4ad0bd`, `--accent-strong: #7ee7d8`, **`--on-accent: #06211c`** (fixes 1.90:1
  buttons), `--accent-soft: rgba(74,208,189,.16)`, `--accent-wash: rgba(74,208,189,.08)`.
- `--warm: #f4bb4b`, `--warm-strong: #f4bb4b`; `--success: #74d7a1` with dark ink on solid
  success fills; `--danger: #ff9585` with dark ink on solid danger fills;
  `--info: #8bbcf5`.
- Glass: `--glass-regular: rgba(18,31,29,.68)`, `--glass-thinner`, `--glass-thick:
  rgba(17,30,27,.86)`; glass border `rgba(148,236,220,.18)`; inner highlight
  `inset 0 1px 0 rgba(215,255,247,.10)`.

**Tonal badge system:** replace mixed color-mix badges with explicit `*-soft` background +
`*-strong` text tokens so every pill pair is tested. Store dots keep brand colors (decorative,
paired with store text).

### 6.2 Typography

- **Keep:** `Geist` (UI/body, weights 400–800) and `Fraunces` (display headlines, optical
  sizing, weights 500–600).
- **Drop:** `Playfair_Display` (used only in footer brand/copyright → use Fraunces) and
  `Geist_Mono` (micro-labels → system `ui-monospace, SFMono-Regular, Menlo, Consolas` stack).
  Result: 2 preloaded families (~−90–150 KB woff2, 2 fewer preloads).
- **Type scale (fluid):** Display XL `clamp(40px, 6.2vw, 72px)` (hero), Display L
  `clamp(28px, 3.4vw, 40px)` (section), Title `clamp(22px, 2.6vw, 30px)` (product title),
  Heading `20px/1.25`, Subheading `16px/1.35`, Body `15px/1.6`, Body-sm `13.5px/1.55`,
  Label `12px/1.4` (500–700), Micro `11px/1.35` uppercase mono (use sparingly; no essential
  info below 12px; over glass min 12px).
- Tabular numerals (`font-variant-numeric: tabular-nums`) for all prices/percentages/dates.
- `text-wrap: balance` for headings, `pretty` for body paragraphs.

### 6.3 Shape, spacing, depth

- **Radii (concentric):** `--r-xs: 8px`, `--r-sm: 12px`, `--r-md: 18px` (cards/inputs),
  `--r-lg: 24px` (panels), `--r-xl: 32px` (hero/sheets), `--r-full: 999px` (pills/chips).
  Inner radius = outer radius − padding for nested elements.
- **Spacing scale:** 4/8/12/16/20/24/32/40/48/64/80. Page shells: desktop max 1200px with
  32px gutter; tablet 24px; mobile 16px + safe areas.
- **Elevation:** `--shadow-1` subtle card lift; `--shadow-2` floating glass; `--shadow-3`
  modal/sheet; `--shadow-glass` inner highlight + outer soft. Never animate box-shadow;
  hover lift via transform + pseudo-element opacity.
- **Borders:** 1px hairline on content cards; 1px light-refracting border on glass; focus
  ring separate.

### 6.4 Motion tokens

- `--dur-1: 120ms` (state color/opacity), `--dur-2: 180ms` (hover/press/chip), `--dur-3: 260ms`
  (popover, expand, toast), `--dur-4: 420ms` (sheet/dialog/hero entrance), `--dur-chart: 600ms`.
- `--ease-out: cubic-bezier(0.16, 1, 0.3, 1)` (default), `--ease-spring:
  cubic-bezier(0.34, 1.56, 0.64, 1)` (press release, sheet settle — small overshoot only),
  `--ease-in-out: cubic-bezier(0.65, 0, 0.35, 1)`.
- `--stagger: 35ms` (cap list stagger at 8 items = 280ms).
- Infinite animations allowed: spinners + at most one ambient status pulse per viewport.
- Under `prefers-reduced-motion: reduce`: tokens become `0ms`; keep global safety net;
  gating for reveals/draw-ins must result in final visible state.

### 6.5 Iconography

- Keep the inline SVG `<Icon>` set (`components/Icons.tsx`) as the single source; add missing
  icons (plus, bell, settings, watchlist/bookmark, share, external-link, more-horizontal,
  check, chevron-down, arrow-up-right, install, refresh, trash, pause, play, search, close).
- Remove emoji from `BuyAdviceCard`, `WatchlistTable`, `TargetPriceAlert` → SVG icons.
- Icon sizes 16/18/20/24; stroke 1.8; `aria-hidden` on decorative; icon-only buttons get
  `aria-label` and ≥40px hit area (44px on touch).

### 6.6 Z-index scale

`--z-base: 0`, `--z-sticky: 20` (topbar), `--z-tabbar: 30`, `--z-fab: 35`, `--z-popover: 40`,
`--z-sheet: 50`, `--z-dialog: 60`, `--z-toast: 70`, `--z-skip: 80`.
Remove fixed grain `z-index:90` layer (or fold into background at `z-index:-1` and disable on
mobile/coarse pointers).

### 6.7 Responsive breakpoints

- `--bp-xs: 360px` (small phones, reflow/reduced padding), `--bp-sm: 480px`, `--bp-md: 680px`
  (mobile → tablet, tab bar visibility boundary), `--bp-lg: 900px` (tablet → desktop),
  `--bp-xl: 1200px` (shell max). CSS uses `max-width` media queries as today but consolidated
  into these breakpoints. Support 200% zoom and 320px reflow without horizontal scroll.

### 6.8 Theme + appearance model

- Single client store/util (`lib/theme.ts` + `ThemeProvider`/hook) reading/writing
  `localStorage["pricetracked-theme"]` = `light | dark | system`.
- Inline head script resolves `system` via `matchMedia`, applies `data-theme`; listens to OS
  changes while `system` is active.
- Header control: compact segmented/theme button with menu (Light/Dark/System) or 3-state
  cycle; keeps stable accessible name; syncs across header, Settings, and tabs via `storage`
  event.
- Glass intensity setting (`pricetracked-glass` = `standard | clear | solid`) in Settings →
  Appearance, same store pattern; `data-glass` on `<html>`.

---

## 7. Information architecture & navigation

### 7.1 Shared app shell

Replace the six copy-pasted headers with:

- **`components/AppHeader.tsx`** (server or light client wrapper):
  - Left: brand (`LogoMark` + `PriceTracked`, home link).
  - Center (≥680px): nav pill group — **Watchlist** (`/`), **Alerts** (`/alerts` + unread count
    badge), **How it works** (`/how-it-works`), **Settings** (`/settings`) — with active pill
    indicator (glass pill background + `aria-current="page"`, sliding via layout/transform).
  - Right: **Quick add** button (opens track sheet / focuses track input), `AuthButton`,
    theme menu.
  - **Sticky floating glass bar** on desktop: `position: sticky; top: 12px;` as a rounded
    glass island inside the shell; on scroll, a subtle scroll-edge fade/blur appears beneath.
  - Mobile (<680px): compact glass top bar (brand + auth/theme/quick-add); navigation lives
    in the bottom tab bar.
- **`components/MobileTabBar.tsx`** (client, <680px):
  - Floating glass bottom bar with safe-area padding: **Watchlist**, **Alerts** (unread badge),
    center **＋ Add** (primary elevated circle → opens quick-add sheet), **Settings**; a “More”
    item (or long-press/menu) exposes How it works, Privacy, Terms.
  - 5 targets × ≥48px; active state with sliding indicator; `aria-current="page"`.
  - Hidden on auth callback/share? Share page uses minimal public header (no app tabs).
- **`components/QuickAddSheet.tsx`** (client):
  - Native `<dialog>`-based bottom sheet on mobile / centered glass dialog on desktop,
    containing the shared `TrackForm` (also still embedded in hero on signed-out home and
    empty state). Detects pasted product URLs globally (paste event when not in input) and
    offers to open the sheet prefilled.
- **Footer:** `SiteFooter` becomes sibling of `<main>` (contentinfo landmark); mobile footer
  can stay scrollable above the tab bar with bottom padding.
- **Back navigation:** `BackButton` moves inside the page header row (after brand or as a
  secondary row inside `<main>`); product back link respects origin (use `router.back()` when
  history exists / fallback `/`; label “Back” vs “Watchlist”).
- **Page layout contract:** `<AppHeader />`, `<main id="main-content" tabIndex={-1}>`,
  `<SiteFooter />` are siblings. No header/footer inside `<main>`.
- **Sub-nav for Settings** (sticky section pills: Appearance, Notifications, Account, Data).

### 7.2 Route map (unchanged URLs, upgraded roles)

| Route | New role |
|---|---|
| `/` | Logged-out: focused landing + tracker. Signed-in: watchlist workspace (dashboard). Query params preserved (`q/store/status/sort/page`). |
| `/products/[id]` | Decision-first product page: sticky summary bar, chart hero, insight, target, history tabs, compare, share, danger zone. |
| `/alerts` | Alert inbox: filters, date groups, mark read/dismiss with undo, load more. |
| `/settings` | Sectioned settings: Appearance (theme + glass), Notifications (email + push + rules diagram), Account, Data. |
| `/share/[token]` | Public read-only page with same history window/stats as owner, chart, confidence, CTA. |
| `/how-it-works` | Complete, honest guide: steps, cadence, alert math, MRP rules, compare/share/push, FAQ, CTA. |
| `/privacy`, `/terms` | Updated content incl. push + share data; same shell. |
| `/auth/google/callback` | Unchanged behavior (no visual shell needed). |
| 404 | Branded, search/quick links to Watchlist/How it works. |

Add route-level **`app/loading.tsx`**, **`app/products/[id]/loading.tsx`**,
**`app/alerts/loading.tsx`**, **`app/settings/loading.tsx`** skeletons and **`app/error.tsx`**,
**`app/global-error.tsx`** boundaries with retry actions and honest “your saved watchlist is
safe” copy.

### 7.3 Signed-out vs signed-in home logic

- Server page detects viewer + watchlist count:
  - **Signed out & empty:** compact landing hero (headline, one-line value prop, tracker card
    with glass treatment, 3 honest capability chips), below it: honest “how observed history
    looks” visual (abstract/schematic, no realistic currency claims) + trust strip + short
    “How it works” preview + CTA, footer.
  - **Signed in (any count):** workspace-first. Compact welcome row (“Your watchlist” + summary
    KPIs + Quick add), then watchlist panel. A condensed brand/marketing band may sit below
    the watchlist or be omitted; How-it-works link stays in nav. Empty signed-in state shows
    onboarding checklist (1 paste link → 2 first scan → 3 set target) with the track input
    focused/primary.
  - **Guest with items:** workspace + guest-sync banner (existing `ClaimWatchlist` styling
    upgraded to glass inline banner with retry).

---

## 8. Page-by-page blueprint

### 8.1 Home — signed-out landing

**Order:**
1. `AppHeader` (sticky glass).
2. **Hero (max ~70vh, not 110px bottom margin):** left copy block — kicker pill (“Observed
   price history · daily recheck”), H1 with one gradient-accent phrase, short subcopy,
   2–3 micro-trust chips (Genuine observations only · MRP shown as reference only · Daily
   recheck). Right — **glass tracker card** wrapping `TrackForm`:
   - Input with store-detection chip as URL is typed/pasted (Amazon/Flipkart/Myntra/AJIO/Other).
   - Paste button, primary “Track price” button with stable-width loading state.
   - Inline progress stepper after submit: “Reading page → Finding price → Saving first
     observation → Opening history” (no full-screen blur overlay).
   - Expectation line: “First snapshot in seconds · rechecked daily”.
   - Demo/example chips: replace live-scan chips with **read-only sample preview links** to a
     labelled sample page/section, or clearly labelled “See how a sample history looks” that
     does not consume the user’s quota. (Owner decision D3 in §18.)
3. **Honest history visual:** replace fake-price SVG with an abstract observed-history
   illustration (stylized chart with no currency labels/claims, animated draw once, labelled
   “Illustration — not real price data”) OR a real, public, labelled sample dataset page.
4. **Trust/explainer band:** 3 cards (Only genuine direct/proxy observations; MRP is reference
   only; Daily recheck with email/push alerts when configured) linking to `/how-it-works#price-math`.
5. **“How it works” 3-step preview** with corrected reveals and richer copy.
6. Short CTA band to `How it works` and footer.

Remove: fabricated hero chart with INR numbers, fixed grain overlay on mobile.

### 8.2 Home — workspace / watchlist (signed-in or guest with items)

**Order:**
1. `AppHeader` + mobile tab bar.
2. **Workspace header:** title row (“Watchlist” / greeting optional), filtered summary
   (“7 tracked · 2 real drops · 1 at target”), compact **Quick add** input/button, and a
   KPI strip (Tracked / Real drops / At target / Needs attention) with tabular numbers;
   collapse KPIs on mobile into 2×2 scrollable mini-tiles.
3. **Compact alerts strip** (only when unread > 0 or debug): “2 unread alerts · View all →”
   linking to `/alerts`; replaces full `AlertsPanel` on home.
4. **Watchlist panel (frosted paper, not heavy glass):**
   - **Toolbar:** search input (debounced 250ms, single data path, clear button), filter
     chips (All / On target / Real drop / Needs attention / Paused) + store select + sort
     select; active filter chips scrollable on mobile; result count live region; clear-filters
     action in empty state; focus input when clicking “Add a product”.
   - **Cards/rows:** thumbnail (single link with title — one tab stop), title, store chip,
     status pill, price block with tabular numerals, **sparkline** of observed samples
     (tiny inline SVG, no interaction, aria-hidden), deal/confidence pills, “next check ≈ Xh”
     from `nextScanAt`, primary click target. Row actions in a `⋯` overflow menu (Rescan,
     Pause/Resume, Share, Remove) with keyboard-accessible popover/menu; Rescan and Pause may
     remain quick icon buttons on desktop; undo toast on remove (optimistic with confirm via
     new `<dialog>`).
   - **Feedback:** row-scoped inline spinner/pending state; server 429 message surfaced
     (“Try again in N minutes”); `aria-busy` on list; no layout-shifting banners.
   - **Loading:** skeleton rows on first load and filter/pagination transitions; keep old
     results visible while fetching (opacity .6) to avoid flash.
   - **Pagination:** Prev/Next + page indicator, list fade-in, scroll list top into view.
   - **Empty states:** custom empty with primary action + example preview; filtered-empty
     with one-click Clear filters.
5. **Below-fold (signed-in):** compact trust row/footer; How it works link. No marketing wall.

### 8.3 Product detail (`/products/[id]`)

**New order (decision-first):**
1. `AppHeader` + mobile tab bar.
2. **Product hero (glass-accented frosted card):** breadcrumb/back (origin-aware), store chip,
   status pill (Live/Proxy/Needs attention), title (`h1`), product image (alt="" since title
   adjacent), current price large, retailer-stated MRP subdued with reference/flagged label
   (single occurrence + tooltip/inline link; drop duplicate warning banner or fold into one
   disclosure), observation source/date, “next check” ETA, primary actions: **Set target**
   (scroll/focus target), **Scan now**, **Open store** (external icon + SR “opens in new tab”).
   Remove Reset history from this row → Danger zone at bottom.
3. **Decision strip (merged from BuyAdviceCard + deal insight):** one glass-paper card with
   verdict pill (BUY NOW / FAIR PRICE / WAIT — text + icon, no pulsing dot), score gauge
   (draw-once), headline, reason, confidence pill (Building/Emerging/Established),
   real-drop vs usual P75, lowest-90d. A “How this is calculated” disclosure expands the
   detailed math (P75 baseline, ≥5 obs/7d gate, 20% threshold, evidence table). This removes
   competing “Typical price” vs “Usual” definitions: one normal-price model (P75) is primary;
   “most frequent snapshot” can live inside the calculation disclosure as secondary detail.
4. **Price history — the hero:** frosted panel with range tabs (7D / 30D / ALL as segmented
   pill control with sliding indicator), chart occupying full content width, then stat
   callouts in a single row/scroll strip: Current (only here), Usual price (P75), Observed low
   (90d/all per tab), Observed high. Remove duplicate Current stat card. Chart upgrades:
   - Fix legend: Direct scan (filled dot) vs Proxy scan (hollow dot/diamond) — real distinction
     in markers and legend; theme-aware MRP reference line (dashed, text-safe color, ≥3:1);
     add optional **target price line** and **usual (P75) baseline line**; annotate low/high
     points; y-axis ticks; x-axis date ticks; remove SVG `feGaussianBlur`; one-shot draw-in
     (`pathLength=1`, 600ms) only on mount; 160ms crossfade on range change; rAF-throttled
     hover with refs (no 220-circle re-render); tooltip/active bar not `aria-live` on hover;
     keyboard instructions via `aria-describedby`; accessible data list/table alternative
     below/inside disclosure. Empty-range state: show “No observations in this range — show
     ALL” action instead of generic empty.
5. **Target price alert card:** real heading (“Price alert”), compact layout:
   summary state pill (On/Paused), current vs target progress bar (`transform: scaleX`),
   presets and input with visible label (“Target price (₹)”), save button, pause/resume switch,
   short single-line auto-low explanation + link to `/how-it-works#alerts`; edit form expands
   with grid-row animation; status messages persistent until changed (no 3.5s auto-dismiss),
   focus managed to summary after save; progressbar with accessible name + `aria-valuetext`.
6. **History tabs:** Recent scans | Price changes timeline inside one panel with segmented
   tabs; direct/proxy labels, out-of-stock state; list semantics (`ul/li`).
7. **Compare prices:** manual compare links panel — cards with store heading, price, cheaper-by
   delta chip vs main product, last checked, remove icon button (styled, 40px), add-link form
   with validation (`aria-invalid`/`aria-describedby`), refresh-all with spinner and per-link
   pending states; store dot classes fixed for main product.
8. **Share panel:** create link → row with URL (hydration-safe: `useEffect` absolute URL or
   render path + copy computes absolute), Copy, native Web Share (when available), Open,
   Rotate link (new token), Revoke with confirm dialog; max-width-safe input; focus moves to
   URL/status after create; preview hint of OG card.
9. **Danger zone:** collapsed disclosure at bottom — “Reset price history” with explicit
   consequence copy (“Deletes N observations; confidence resets to Building; rescans”) in a
   `<dialog>` confirm; delete product is in watchlist menu.
10. Sticky mobile action bar (glass, bottom above tab bar): price + “Set target” + “Open store”;
    appears after hero scrolls out.

**Remove/replace:** ResetHistoryButton from hero; duplicate Current price stat; triple MRP
warning; emoji icons; undefined `.button-primary/.button-ghost` classes; blocking
`window.confirm`.

### 8.4 Alerts (`/alerts`)

- Inbox layout inside normal shell (not legal-page typography): `h1 Alerts` + summary row
  (unread count, mark all read), segmented filter pills (All / Unread / Target price /
  Auto-low) as URL params or client state, optional date grouping (Today / Earlier), each
  alert row as a structured item: product name, event type badge, observed price vs
  normal/threshold, store + scan date + delivery status (in-app/emailed/pushed) — no giant
  aria-label overriding content; unread dot + subtle tinted background; actions Mark
  read/Unread toggle, Dismiss with undo toast (optimistic remove + 5s undo), link to product.
  Load more/pagination (API support; raise cap). Persistent polite status + alert error
  regions; focus moves to next alert/heading after dismiss/mark.
- Home shows compact strip only; header/tab badge shows unread count.
- Guests: honest sign-in prompt with proper CTA button; not a dead end.

### 8.5 Settings (`/settings`)

- Sectioned page with sticky sub-nav pills (Appearance · Notifications · Account · Data):
  - **Appearance:** theme segmented control (Light/Dark/System — real radio semantics or
    APG radiogroup with arrow keys), **Glass intensity** (Standard/Clear/Solid) with live
    preview swatch, reduced-motion note (system-controlled). Syncs with header.
  - **Notifications:** Email alerts card with real switch (`role="switch"` stable accessible
    name), account email display, honest delivery status, “Turn off at any time” copy; Push
    card (PWA install button, push switch/status, permission states) with user-facing copy —
    no env var names; “How alert rules work” visual diagram: normal P75 → low zone 20% below →
    re-arm at 15% below → target overrides auto-low → one alert per episode; link to
    `/how-it-works#alerts`.
  - **Account:** signed-in identity, sign out via zero-JS server action form (drop
    `next-auth/react` client import).
  - **Data:** export watchlist + observed history (JSON/CSV download API or client export),
    clear watchlist/history guidance, delete account request flow (mailto/GitHub as available);
    align Privacy.
- All status/error regions persistent; errors `role="alert"`.

### 8.6 Share page (`/share/[token]`)

- Same `HISTORY_WINDOW_LIMIT` / shared query as owner stats (fix 500 vs 1000 mismatch — use
  shared loader with same limit or full-range aggregate) so numbers always match.
- Public minimal header (brand + “Track your own prices” CTA), read-only note, product hero
  (no price editing), chart with same upgraded `PriceChart` (legend fix, range tabs), stats,
  confidence pill, “How we measure this” link to `/how-it-works#price-math`, footer CTA.
- `noindex` stays; OG card upgraded: add sparkline of observed samples, observed low/high,
  confidence label, keep “never retailer MRP” line and flagged-MRP copy; same warm-liquid-glass
  visual style (generated via `next/og`).
- No owner/account info ever.

### 8.7 How it works (`/how-it-works`)

- Shared shell/header/footer; `h1`, sticky mini table of contents (desktop).
- Sections: (1) How it works in 3 real steps with expanded copy (paste → first snapshot →
  daily recheck + alerts); (2) What we track: direct/proxy observations, daily Hobby cadence
  honesty, what “Needs attention” means (with grace explanation); (3) Real history, not
  inflated MRP `#price-math` (keep + strengthen: MRP reference only, suspicious MRP rule,
  P75 baseline, min observations); (4) How alerts work `#alerts` (target override, auto-low
  20% drop, re-arm 15%, hysteresis, one alert per episode, email/push only when configured,
  guests never receive); (5) Compare links, share links, PWA/push; (6) FAQ with disclosure
  list; CTA band to track a product.
- Remove vanity stats ("URL to get started: 1" etc.) or replace with true live counts from
  health/DB if cheap (or drop).
- Fix dead scroll-reveal stagger selectors; add `data-reveal` only where intended.

### 8.8 Privacy, Terms, 404

- **Privacy:** add web-push subscription endpoints (stored only if user enables push), public
  share token/page data (product title, observed history, generated OG image; revocable),
  theme/glass localStorage preferences; align dates; link Settings → Data.
- **Terms:** update date, clarify informational price data, no payments, acceptable use.
- **404:** `AppHeader` + branded empty state with quick links (Watchlist, How it works,
  Settings) and a small search/paste prompt; keep “This trail went cold.” voice.

### 8.9 Loading, error, empty, onboarding states

- Skeletons: home list (3–5 rows), product page (hero, decision strip, chart block, stats),
  alerts rows, settings panels; shimmer via transform overlay pseudo-element gated by
  reduced-motion.
- Errors: `app/error.tsx` with retry; product not-found distinguishes signed-out prompt
  (“Sign in to see this watchlist item” when not signed in) vs true 404; scan errors shown in
  role=alert with safe copy; unhandled fetch in `RescanButton`/`ResetHistoryButton` wrapped in
  `try/finally` with safe JSON parsing.
- Onboarding: first-run checklist on empty workspace (Paste a link · First snapshot · Set a
  target); dismisses after first product; no modal tour.
- Toast/undo system (glass, bottom above tab bar, polite live region, no auto-dismiss under
  ~5s without pause; errors stay until dismissed).

---

## 9. Component-by-component upgrade catalog

| Component | Changes | Priority |
|---|---|---|
| `AppHeader` (new) | Sticky glass island, active nav pill + `aria-current`, unread badge, quick add, auth/theme integration, mobile compact mode | P0 |
| `MobileTabBar` (new) | Floating glass bottom nav: Watchlist/Alerts/＋Add/Settings/More; safe-area padding; active indicator | P0 |
| `QuickAddSheet` (new) | `<dialog>` bottom sheet/centered dialog containing TrackForm; global paste affordance | P1 |
| `TrackForm` | Store detection chip, inline stepper, stable-width loading button, expectation copy, safe example preview, no full-screen blur overlay, focus retained, persistent live status | P0/P1 |
| `WatchlistTable` | Single fetch path + debounce + AbortController, optimistic actions + row-scoped feedback, undo remove dialog, overflow menu, sparkline, next check ETA, skeleton rows, clear-filters action, `aria-busy`, no hydration `Date.now()` mismatch, reveal server 429 copy, DTO trim | P0/P1 |
| `PriceChart` | Legend direct/proxy fix, refs+rAF hover, drop SVG blur, target/usuals lines, y-ticks, theme MRP color, draw-in/crossfade, keyboard instructions, accessible data list, cached `Intl`, memoized min/max, range empty action, no hover aria-live | P0/P1 |
| `ProductChart`/`ChartRangeTabs` | Segmented pill control with sliding indicator, `aria-controls`, range change announcement, crossfade, preserve active index | P1 |
| `BuyAdviceCard` | Merge into decision strip, SVG icons instead of emoji, define pulse/verdict tokens, gauge draw-once, heading level configurable, "How calculated" disclosure | P1 |
| `TargetPriceAlert` | Real heading, compact layout, switch for pause/resume, visible label, progress `scaleX` + `aria-valuetext`, persistent status (remove 3.5s timeout), focus management, expand animation, no undefined button classes | P1 |
| `AlertsPanel` | Heading level prop (`h2` on /alerts, `h3` in compact), structured row content, unread toggle, dismiss undo, filters/load-more, proper link names, focus/announcements, styled actions | P1 |
| `CompareLinks` | Store dot fix, styled remove/icon buttons, savings delta chip, card headings, per-item pending, validation aria, confirm not needed for remove (undo toast) | P1 |
| `SharePanel` | Hydration-safe URL, native Web Share + Copy, Rotate link, Revoke confirm dialog, focus to URL/status, OG preview hint, styled danger button | P1 |
| `SettingsPanel` | Sectioned layout, real switches, APG radiogroup theme, glass intensity, server-action sign-out, rules diagram/link, remove env var copy | P1 |
| `PushSettings` | Real switch + honest states, install card motion, no env var names, persistent status, error role=alert, focus preserved | P1 |
| `RescanButton`/`ResetHistoryButton` | `try/finally`, safe JSON, error role=alert, stable-width label, reset moves to Danger zone + `<dialog>` confirm, success status | P0/P1 |
| `AccountMenu`/`AuthButton`/`GoogleSignInPill` | Glass popover animation, outside-click/Escape focus return, stable accessible names (`aria-haspopup`), `aria-current`, sign-in status announcements, single sign-out pattern | P1 |
| `ThemeToggle` | Segmented/cycle control synced with Settings store, stable accessible name, sun/moon morph animation, system mode preserved | P1 |
| `ThemeProvider`/`lib/theme.ts` (new) | Shared 3-state theme + glass setting, matchMedia listener, storage sync, inline script alignment | P0 |
| `ClaimWatchlist` | Glass inline banner, persistent live region, focus-preserving retry | P2 |
| `ProductImage` | alt handling (decorative when adjacent heading), `referrerPolicy`, lazy/eager budget, graceful fallback already exists | P1 |
| `SiteFooter` | Sibling of main (contentinfo), Fraunces brand, proper link underline affordance, new-tab hints, mobile spacing above tab bar | P0/P1 |
| `BackButton` | In-header placement, origin-aware back, 44px target | P1 |
| `Icons` | Add missing icons; keep decorative aria-hidden | P1 |
| `Toast`/`Dialog`/`Sheet` primitives (new) | Native `<dialog>` wrapper, scrim, focus trap built-in, reduced-transparency fallback, enter/exit animations | P1 |
| `Skeletons` (new) | Route loading UIs for home/product/alerts/settings | P1 |
| `Sparkline` (new) | Tiny observed-price sparkline for watchlist cards (aria-hidden, downsampled) | P2 |
| `Skeleton`/`ErrorState` (new) | Consistent UI primitives | P1 |

---

## 10. Motion & interaction system

- **Stack:** CSS transitions/keyframes + WAAPI only; no animation library. View Transitions
  API only as later progressive enhancement (1–2 shared elements: watchlist thumb → product
  hero; guarded by reduced motion; unsupported browsers navigate normally). No `next-auth/react`
  in settings; consider optional 2–3KB `@formkit/auto-animate` only if list exits become a
  chore (otherwise WAAPI).
- **Principles:** animate `transform`, `opacity`, `clip-path`, short `stroke-dashoffset`;
  never `width`/`height`/`top`/`box-shadow`/`background-position`. Hover shadows via
  pseudo-element opacity crossfade. One-shot entrances ≤420ms, hero intro settles ≤1.2s total;
  one-shot chart draw 600ms; stagger 35ms capped at 8.
- **Catalog:**
  - Buttons/chips: press `scale(.97)` + spring release; stable-width loading crossfade.
  - Header/nav: sticky bar gains glass/scroll-edge shadow after scroll (CSS scroll-driven or
    tiny passive listener); active pill slides via transform; tab bar indicator springs.
  - Sheets/dialogs: fade+scale(.96→1) from origin, `@starting-style` + allow-discrete where
    supported, fallback instant; scrim fade; background `inert`.
  - Lists: initial mount stagger (≤8 items); filter/pagination crossfade list (120ms);
    remove collapse via WAAPI height/opacity then commit; add/undo toast.
  - Chart: draw-in once, range crossfade, hover crosshair/ring via refs (no re-render),
    active point price/date fade (120ms), target/baseline line fade-in.
  - Segmented controls: sliding indicator pill (transform 220ms spring-ish).
  - Expand/collapse: grid-template-rows `0fr→1fr` + opacity for target edit, share row,
    compare form, FAQ disclosures.
  - Theme switch: sun/moon crossfade+rotate; optional View Transition circular reveal as
    enhancement.
  - Target progress: `transform: scaleX(.1..1)`; reached state crossfade; dot pulse defined.
  - Numbers: optional subtle count-up only on first load of KPI tiles (≤600ms, reduced-motion
    static).
  - Scroll reveals: keep zero-JS `animation-timeline: view()` gated by `@supports` +
    `prefers-reduced-motion: no-preference`; translate 12–16px (subtle); fix dead stagger
    selectors; only below-fold sections.
- **Accessibility fallbacks:** global reduced-motion kill switch remains; all reveals/entrances
  must resolve to visible final state without animation; no auto-playing motion >5s without
  pause; no flashing >3Hz; pointer hover never updates live regions.
- **Transparency/contrast fallbacks:** `prefers-reduced-transparency: reduce` and
  `@supports not (backdrop-filter)` → opaque surfaces + solid borders, no blur;
  `prefers-contrast: more` → stronger borders/muted=ink/no translucency;
  `forced-colors: active` → flatten glass, system-color borders/focus (`Highlight`), restore
  gradient text (`-webkit-text-fill-color: CanvasText`), chart strokes/labels in CanvasText
  with dash/label cues.

---

## 11. Responsive & mobile/PWA plan

### 11.1 Layout & ergonomics
- Safe areas: header `padding-top: env(safe-area-inset-top)`, shell bottom padding includes
  `env(safe-area-inset-bottom)` + tab bar height; tab bar bottom `max(12px,
  env(safe-area-inset-bottom))`; landscape left/right insets.
- Touch targets: min 44×44 for primary, 40×40 minimum for secondary icon buttons; sheet
  actions full-width; no hover-only controls; `title`-only info replaced by visible/disclosure
  or accessible tooltip.
- Typography/spacing: mobile scale, 16px minimum input font size (prevent iOS zoom), line
  lengths comfortable; no horizontal scroll at 320px; 200% zoom support.
- Bottom-first mobile: primary actions in sticky bottom bar (product), quick add in tab bar
  center, filters in horizontally scrollable chip row with edge fade.
- Sheets instead of desktop modals on mobile; native `<select>` or custom accessible listbox
  for filters; dialogs fit short viewports and scroll internally.
- iOS Safari quirks: `-webkit-backdrop-filter`, `100dvh`, `overscroll-behavior`, momentum
  scroll with contained panels, `-webkit-tap-highlight-color`, input zoom, `visualViewport`
  for sheets with keyboard; test iOS Safari + Android Chrome.

### 11.2 PWA upgrades
- `app/manifest.ts` add: `id: "/"`, `orientation: "portrait-primary"` (or any), `lang: "en-IN"`,
  `categories: ["shopping","finance","utilities"]`, `display_override:
  ["standalone","minimal-ui"]`, `shortcuts` (Add product → `/?add=1`, Alerts → `/alerts`,
  Settings → `/settings`), `screenshots` (wide + narrow, generated/static PNGs), keep icons +
  verify maskable safe zone.
- `public/sw.js` v2: keep push/notificationclick; add fetch strategy:
  - `/_next/static/*`: cache-first, immutable, versioned by build id (inject/version constant
    updated per release or use cache-first with hash filenames + cleanup).
  - icons/manifest/fonts: stale-while-revalidate.
  - HTML/RSC/`/api/*`: network-only (never cache personalized/dynamic data), optional offline
    fallback page for navigation failures (`/offline` static route) shown only when offline.
  - Update flow: on `waiting` SW, show subtle in-app “New version available — Refresh” toast
    (skipWaiting + reload on click, or auto after idle), don’t force reload mid-form.
  - `vercel.json` `Cache-Control: no-cache` for `/sw.js` and manifest.
- Install UX: “Install app” card in Settings › Notifications and subtle dismissible prompt
  after second visit (respect `appinstalled`, iOS Safari “Add to Home Screen” instructions
  since `beforeinstallprompt` doesn’t fire there).
- Push UX unchanged in honesty, upgraded in presentation: permission requested only on
  explicit switch toggle; states unsupported/denied/off/on/subscribed; test notification
  button when configured (if cheap endpoint) or clear copy.
- Offline: app shell static fallback only; never show stale personalized watchlist as live.

---

## 12. Accessibility plan (WCAG 2.2 AA acceptance criteria)

### 12.1 P0 gates
1. **Contrast:** all text ≥4.5:1 (large ≥3:1), UI component boundaries/icons/chart strokes ≥3:1
   in both themes and over worst-case composited glass. Fix specific failures: dark primary
   button/label (use `--on-accent` dark ink; 8.7:1), dark range-btn active, dark danger hover,
   light warm text → `--warm-strong`, deal pills, FAIR badge → `--info`, success/confidence
   badges, light chart MRP line, hero gradient text end. Add an automated token contrast test
   (Vitest) asserting every semantic foreground/background pair (including soft badges and
   glass worst-case composites).
2. **Focus:** restore visible focus on all inputs (`outline` or 2px ring + offset with ≥3:1
   against adjacent colors) — remove `outline:none/0` overrides on `.search-input`,
   `.target-input`, `.filter-input`, `.filter-select`; glass focus ring token; forced-colors
   `Highlight`.
3. **Landmarks & skip link:** every page = `header[banner]` sibling + `main#main-content
   tabIndex={-1}` (content only) + `footer[contentinfo]` sibling; skip link first tab stop,
   focuses/scrolls main content; back button after header in DOM; labelled navs with
   `aria-current="page"`.
4. **Glass fallbacks:** `prefers-reduced-transparency`, no-backdrop-filter support,
   `forced-colors: active` (opaque surfaces, system borders, gradient text restored, SVG
   chart legible), `prefers-contrast: more`.
5. **Reduced motion:** all CSS/JS motion (sheets, view transitions, chart draw, counters,
   scroll-edge, pulses) gated; reduced shows final state; no >5s motion without pause.

### 12.2 P1 gates
- Heading hierarchy strictly nested on every page (`h1→h2→h3`): fix `AlertsPanel` `h3` on
  `/alerts`, `BuyAdviceCard` `h3`, add headings to `TargetPriceAlert`, product stats, chart
  panel, share stats, compare cards.
- Persistent polite status + assertive alert regions per page/form; errors `role="alert"`;
  remove duplicate track-success announcements; remove auto-dismissing target status (keep
  until changed/dismissed); remove `aria-live` from chart hover; announce keyboard chart point
  changes once, range changes, filter result counts, pagination, unread changes.
- Focus management after every async control that disappears/changes: mark read / mark all /
  dismiss / compare remove / share create-revoke / target save / remove product / reset
  history → move focus to logical next target; never disable focused control without moving
  focus; `aria-busy` on updating regions.
- Forms: persistent labels (visible where practical; target input visible label incl. currency),
  `aria-describedby`/`aria-invalid` on compare input, progressbar name + `aria-valuetext`,
  email toggle stable name + `aria-pressed` or real switch, theme radiogroup APG roving
  tabindex/arrow keys + fieldset/legend, ThemeToggle stable name, no pre-hydration state
  flicker, sync with Settings + system changes.
- Links: persistent non-color affordance (underline) for inline links (`text-link`, legal,
  trust-note, alerts "Settings", footer links); `(opens in new tab)` cues for `target="_blank"`.
- Touch targets ≥24×24 min, 44×44 for primary/touch; style all undefined classes
  (`.icon-button`, `.button-ghost`, `.button-primary`, `.danger-outline`, `.dot`/`.pulse`).
- Track overlay becomes proper `<dialog>`/inline state with background `inert` and single
  announcement; account menu Escape returns focus, outside click closes, `aria-haspopup`.
- Semantics: single tab stop per product card link; decorative image `alt=""` next to title;
  emojis aria-hidden; lists/tables for samples/timeline; tooltips reachable by keyboard/touch.
- Mobile nav reachable by keyboard/SR; no navigation hidden without replacement.

### 12.3 P2 polish
- Lift smallest essential labels to ≥12px; 44px touch targets on action buttons; consistent
  hover/active/focus across `.alert-item-main`, footer links, custom controls; `prefers-contrast`;
  remove redundant role/aria-live pairs; focus-visible polyfill not needed; ensure toasts have
  accessible log and don't auto-dismiss without control.

---

## 13. Performance plan & budgets

### 13.1 Fixes by priority
**P0**
1. Search/filter single data path: 250–300ms debounce, `AbortController`/request id, either
   client fetch only or URL+`useTransition` only (recommend: keep URL as source of truth via
   `history.replaceState`/`useTransition` and fetch list client-side once; initial data from
   server), one refresh per mutation, no double fetch.
2. Chart hot path: rAF-throttled pointer, refs/CSS vars for crosshair/ring, render only active
   + latest circles (or static dot layer via memo), remove `feGaussianBlur`, cache `Intl`
   formatters module-scope across components/server pages, memoize aria-label min/max, drop
   hover `aria-live`.
3. Fonts: 2 families (Geist + Fraunces), drop Playfair + Geist Mono preload; system mono.
4. Blur/perf: remove full-viewport blur transition overlay; remove backdrop-filter on
   ≤900px/coarse pointers (or serve opaque fallback); `prefers-reduced-transparency`; grain
   layer removed on mobile/coarse; hero intro ≤1.2s.
5. Watchlist action refetch duplication removed; product image budget
   (`referrerPolicy="no-referrer"`, eager only first 1–2 cards; consider allow-listed image
   proxy only if needed/free).

**P1**
6. Bundle leaks: server-action sign-out in SettingsPanel; split `lib/stores.ts` into
   `lib/store-labels.ts`/`extract-url` client-safe module (keep server scanning logic separate).
7. Payload trim: server-side downsample / cap samples passed to chart (e.g., ≤300 points via
   min/max-preserving downsample) or send compact tuples; trim home `initialProducts` DTO;
   parallelize `ensureUserEmail` and watchlist queries.
8. Route `loading.tsx` skeletons + `error.tsx`; transform-based shimmer.
9. SW static-asset caching + offline fallback + `no-cache` for `/sw.js`; response caching for
   share OG where safe (dynamic token makes it per-token; fine).
10. `content-visibility: auto` + intrinsic size for below-fold panels/how-it-works sections
    (test with scroll reveals).
11. `next.config.ts`: `experimental.staleTimes: { dynamic: 30 }` (optional), verify no image
    optimization needed for hotlinked URLs.

**P2**
12. View Transitions shared element; theme circular reveal; bundle analyzer; dead CSS removal
    and `transition: all` cleanup.

### 13.2 Budgets (mobile p75)
| Metric | Budget |
|---|---|
| LCP / INP / CLS | ≤2.5s / ≤200ms / ≤0.08 |
| First-load route JS | ≤150 KB gzip incl. framework; chart island ≤10 KB |
| CSS | ≤20 KB gzip (~50 KB raw) — currently 74 KB raw |
| Fonts | ≤2 families/preloads, ≤120 KB woff2 total |
| Images | product thumb ≤20 KB; initial watchlist ≤150 KB |
| Long tasks | none >50ms during hydration/pointer scrub; hover ≤4ms/frame |
| Animations | micro ≤180ms, entrances ≤420ms, hero done ≤1.2s, chart draw 600ms, ≤1 infinite per viewport |
| Blur | 0 backdrop-filter on ≤900px/coarse; ≤1 desktop, radius ≤10px on chrome, never animated/full-viewport |
| RSC payload | product chart samples ≤30 KB; home list ≤25 KB |
| SW | repeat static assets cached; SW ≤15 KB; precache ≤20 entries |
| Dynamic TTFB | ≤2 sequential DB round trips before render |

---

## 14. Content, trust, SEO & metadata plan

### 14.1 Trust copy rules
- Replace “deployment”/env-var language with user-facing states: e.g. “Push notifications
  aren’t set up for this site yet.”; “Email alerts are paused by the site owner.”
- State daily cadence at the point of adding and on product/settings/how-it-works:
  “First snapshot right away · rechecked daily (once a day).”
- Single MRP treatment per page: subdued `Retailer-stated MRP ₹X` with `reference only` note
  and optional flagged tooltip → one expandable explanation. No `% off` anywhere.
- One “usual price” definition (P75) primary; label secondary mode clearly.
- “Stale” renamed/qualified: “Check delayed” with grace period explanation; fix underlying
  false positives (grace window + cron batch/round-robin — see §15).
- “Real drop” vs “price change” vocabulary consistent across watchlist, product, alerts,
  email, share, OG.
- Remove “Buy now” pressure tone if needed? Keep verdict words (owner-approved feature) but
  frame as guidance: “Good time to buy / Fair price / Worth waiting” with reason and confidence.

### 14.2 SEO / metadata
- Root metadata: title template (`%s · PriceTracked`), richer description, `keywords` not
  needed, `openGraph`/`twitter` images via root OG, canonical base.
- Per-page metadata for `/how-it-works`, `/privacy`, `/terms`, `/alerts`/`/settings`
  (noindex private), product pages private/noindex (owner-scoped), share page noindex (already).
- Add `app/sitemap.ts` (public marketing/legal/how-it-works only) and `app/robots.ts`
  (disallow `/api`, `/products`, `/alerts`, `/settings`, `/share`, allow public pages; point
  to sitemap).
- Add JSON-LD `WebApplication`/`Organization` on how-it-works/root (no fake ratings), not on
  private pages.
- Root OG image (`app/opengraph-image.tsx`) refreshed to new visual language.
- Ensure auth callback page has noindex.
- `PROJECT-INFO.md`/README screenshots/feature docs refreshed at the end of implementation
  (not part of code batches unless requested — note only).

---

## 15. Data / API / backend implications (small, non-visual)

These are required for UI honesty/functionality and should be included in the relevant phase:

1. **Unread alert count** available on every page for nav badge: lightweight query in
   viewer/session loader (cached per request) or `/api/alerts?count=unread`; ensure guest = 0.
2. **Alerts pagination/filtering**: `/api/alerts` supports `filter=all|unread|target|auto` and
   cursor/page; `/alerts` server page reads params; raise/keep caps honestly.
3. **Alert read/unread toggle**: PATCH allows marking unread (in addition to read).
4. **Share page history parity**: shared loader uses the same window/aggregates as owner page
   (or computes stats from full history) — fix 500 vs 1000.
5. **Critical-bearing fix (functional):** cron batch default 10 vs quota 20 + zero-grace stale:
   add stale grace period (e.g., 26–30h) and/or round-robin due-product ordering so all active
   products get scanned within cadence; document cadence honestly in UI. (Owner decision D4.)
6. **Next scan ETA**: expose `nextScanAt` in watchlist DTO and surface it.
7. **Watchlist DTO trim**: return only fields rendered by cards (or add `sparkline` samples —
   a small recent series may be fetched in the list query or a single batched endpoint; keep
   payload budget).
8. **Product PATCH** already supports `active`; ensure alert toggle etc. unchanged.
9. **Compare refresh** returns per-link results for pending states; no blocking.
10. **Share rotate**: POST share with `rotate=true` or DELETE+POST; keep token revocation.
11. **Data export**: optional API export (watchlist + samples JSON) and account deletion flow if
    owner approves scope; otherwise update Privacy guidance.
12. **Push test** optional endpoint/flag if owner wants “Send test notification”.
13. **Chart sample cap**: downsample server-side or keep full data but send compact arrays;
    range filtering can remain client-side over compact data within budget.
14. **`next-auth/react` removal** in settings: add server action for sign-out (or reuse
    `AuthButton` pattern).
15. **Theme/glass** are client-only localStorage; no DB change.

---

## 16. Phased implementation roadmap

Each phase is one owner-approved request batch (one version number), independently shippable,
with no feature removal. Tests/gates run only when the owner asks. Suggested sequencing:

### Phase 0 — Foundation, stabilization & trust bugs (P0)
**Goal:** make the existing UI correct and ready for the new system.
- New `app/globals.css` token foundation (semantic colors light/dark, radii, spacing, shadows,
  motion tokens, z-index, glass material vars, contrast-safe badge tokens, `--on-accent`) while
  preserving all existing class names/visual look during migration (add tokens first, cleanup
  later).
- Fix P0 bugs: remove fake hero chart (replace with abstract placeholder pending Phase 2),
  chart legend proxy/direct fix, share 500/1000 stats parity, move Reset History out of hero
  into Danger zone (simple first step), fix undefined CSS classes, hydration mismatches
  (`SharePanel`, `WatchlistTable` relativeTime), Rescan/Reset `try/finally`, theme system
  single store (inline script + header + settings sync + matchMedia), remove leaked env-var
  copy.
- Accessibility P0: landmarks/skip link (`AppHeader`/footer siblings refactor can begin here
  with minimal shared header), focus rings, contrast tokens, reduced-transparency/forced-colors
  fallbacks, heading skeleton.
- Perf P0 quick wins: fonts trim to Geist+Fraunces (drop Playfair/GeistMono), remove
  `.page-transition` blur overlay (replace with inline TrackForm status), debounce/single
  fetch path in `WatchlistTable`, chart rAF/refs/no-blur/cached Intl.
- Routes `loading.tsx`/`error.tsx` scaffolding.
- **Acceptance:** no AA contrast failures in token test; skip link/landmarks correct; search
  typing produces one request; chart hover performs no full re-render/live-region spam; share
  numbers equal owner numbers; no undefined class references; no env var names in UI; all
  existing tests updated and green when run.

### Phase 1 — Design system components & navigation shell
**Goal:** the new "Warm Liquid Glass" chrome on every page.
- New primitives: `GlassSurface` (as CSS classes/inline tokens), `Button` variants (fix
  undefined classes), `Switch`, `SegmentedControl`, `Dialog` (`<dialog>` wrapper), `Sheet`,
  `Toast`/live-region provider, `Skeleton`, `Tooltip/Disclosure`, `Sparkline`.
- `AppHeader` (sticky glass island, active pill, unread badge, quick add), `MobileTabBar`
  (floating glass, center add, safe areas), `BackButton` relocation, footer sibling of main.
- `ThemeProvider` + `lib/theme.ts` (theme + glass intensity) wired to header/settings/inline
  script; Appearance controls.
- Ambient background mesh + remove fixed grain layer (mobile), glass intensity attribute and
  fallbacks.
- Update every page shell to use shared header/footer, `aria-current`, landmarks, skip link;
  mobile nav reachable.
- Route loading/error/offline shells styled in new language.
- **Acceptance:** every page uses shared shell; mobile has working nav/tab bar with safe
  area; active nav states; 3-state theme + glass setting persist and sync; no page has
  header/footer inside main; reduced-transparency/solid modes show opaque surfaces.

### Phase 2 — Home & watchlist workspace
- Signed-out landing redesign (compact hero, glass tracker card, honest history visual,
  trust band, updated how-it-works preview) — remove fake chart fully.
- Signed-in/guest workspace dashboard: KPI strip, compact alerts strip, watchlist panel
  toolbar/filter chips/view-toggle, sparkline cards, overflow row menu, optimistic actions
  with undo, row-scoped feedback, skeletons, empty/onboarding states, clear filters, next
  scan ETA, single fetch path with debounce/cancel already in Phase 0 (refine UI).
- TrackForm upgrades: store-detection chip, inline stepper, stable-width loading, paste-anywhere
  → QuickAddSheet, example preview (per owner decision), expectation copy.
- Home alert compact strip + link to `/alerts`.
- **Acceptance:** mobile and desktop home flows pass keyboard/a11y checks; watchlist actions
  accessible/focused; filter/pagination announcements; no layout shift; KPI numbers honest;
  no fake-data visual.

### Phase 3 — Product detail page
- Decision-first layout: new `ProductHero` (sticky mobile action bar), merged decision strip
  (BuyAdviceCard + insight + confidence + calculation disclosure), chart hero with upgraded
  `PriceChart` (features from §8.3/§10) + stats strip, compact `TargetPriceAlert`, History tabs
  (Recent scans / Price changes), Compare, Share, Danger zone, origin-aware back, single MRP
  treatment, next-scan ETA.
- Backend hooks needed: `nextScanAt` DTO, chart sample cap/compact payload, share rotate
  endpoint, compare per-link refresh results.
- **Acceptance:** chart keyboard + data-list alternative; contrast passes for chart lines;
  target save focus/status; share URL hydration-safe + Web Share; reset guarded by dialog;
  no duplicated price concepts; share page parity already Phase 0 (UI refresh in Phase 3/5).

### Phase 4 — Alerts inbox & Settings
- `/alerts` inbox redesign + filters/date groups/unread toggle/undo dismiss/load more + API
  support + unread badge data on all pages.
- `/settings` sectioned with sticky sub-nav: Appearance (theme + glass), Notifications
  (switches, honest states, rules diagram, PWA install card, push copy cleanup), Account
  (server-action sign-out), Data (export/removal guidance per owner decision).
- **Acceptance:** heading hierarchy; persistent live regions; focus management; APG switch/
  radiogroup; no env var names; alerts pagination/filter works; unread badge updates after
  actions.

### Phase 5 — Share, OG, How it works, legal, 404, onboarding
- Share page restyle + stats parity verification + confidence/insight parity; OG card with
  sparkline/low/high/confidence in new visual style; root OG refresh.
- How-it-works rewrite (full sections, cadence, alert rules, features, FAQ, CTA, TOC, fix
  reveals, remove vanity stats).
- Privacy/Terms updates (push, share, theme/glass storage, data section alignment).
- 404 with shell + quick links; onboarding checklist; error/empty copy pass.
- **Acceptance:** content matches actual behavior; privacy mentions all stored data; no stale
  vanity claims; OG renders within `next/og` constraints; share page noindex preserved.

### Phase 6 — Mobile/PWA, motion polish & performance hardening
- Manifest v2 (id, shortcuts, screenshots, categories, display_override, lang).
- Service worker v2 (static caching, offline fallback, update toast, no personal data);
  `vercel.json` cache headers for sw/manifest.
- Install UX (Settings card + subtle second-visit prompt + iOS instructions).
- Motion implementation across components (sheets, segmented indicators, list stagger/exit,
  chart draw, reveals fix, theme morph, toast); verify reduced-motion/transparency/contrast/
  forced-colors on every page.
- Perf P1: bundle leaks (`lib/stores.ts` split, next-auth removal), payload trim, parallel
  awaits, `staleTimes`, content-visibility, `Intl` cache everywhere, image budgets, SW perf.
- **Acceptance:** budgets in §13.2 verified on throttled mobile (when owner requests testing);
  offline fallback; SW update flow; all animations have fallbacks.

### Phase 7 — QA, regression tests, documentation & final audit
- Add unit tests: token contrast pairs; share stats parity; theme store; chart helper
  (downsample/scale); watchlist filter persistence; alert filters; SW cache rules (where
  testable); reduced-motion class checks if feasible.
- Update Playwright smoke to cover mobile nav/tab bar, product page chart, alerts/settings,
  theme persistence, quick-add sheet, share page, 404, focus rings/keyboard smoke.
- Update `scripts/smoke.mjs` for new endpoints/manifest/sw.
- Visual QA matrix: 320/360/390/768/1024/1440 widths; light/dark; glass standard/clear/solid;
  reduced-motion/reduced-transparency/forced-colors; Safari iOS, Android Chrome, desktop
  Chrome/Firefox/Safari; 200% zoom.
- Final accessibility checklist run (§12), performance budget check, docs refresh
  (`README`, `PROJECT-INFO`, `OWNER-DECISIONS` if decisions recorded).
- **Acceptance:** full checklist signed off; no P0/P1 open; all gates green when run.

---

## 17. QA / test plan (run only on explicit owner request)

1. **Unit (Vitest):** token contrast pairs; `price-insights`/analytics unchanged; share stats
   parity test; theme/glass store; alert filter query; watchlist single-fetch state (mocked);
   chart downsample/format caching; SW script syntax/lint.
2. **Route smoke (Playwright):** shell present on all pages; mobile tab bar navigation;
   active states; theme persists and syncs; glass setting applies; quick-add sheet
   opens/closes/focus returns; product page target save/status; share create/copy/revoke;
   reset/dialog focus; 404; privacy/terms; share noindex.
3. **Accessibility checks:** axe or equivalent on all pages (when allowed), manual keyboard
   walkthrough of every flow, screen reader spot-check for live regions/focus, contrast audit
   script, reduced-motion/transparency/forced-colors emulation screenshots.
4. **Visual regression (manual screenshots or Playwright screenshots):** key pages at mobile/
   desktop in light/dark/glass modes.
5. **Performance:** Lighthouse mobile (throttled) for `/` and `/products/[id]`, bundle size
   check, no console/hydration errors, SW offline/update behavior.
6. **Backend regressions:** existing 26 test files stay green; add tests for new API params
   (alerts filters/pagination, share rotate, DTO trim) with mocked DB.

---

## 18. Risks & open decisions for the owner

### Risks & mitigations
- **Glass readability:** mitigated by glass only on chrome + frosted paper content surfaces +
  tested token pairs + solid fallback + user glass control.
- **Performance on low-end mobile:** no blur on coarse pointers/reduced transparency; limit
  one glass layer over content; no full-viewport blur; SW static cache; font trim; chart hot
  path rewrite; strict budgets.
- **Scope size:** 8 phases; each shippable; existing look preserved through Phase 0–1 while
  tokens/components land.
- **Regression risk in core logic:** visual work stays in components/CSS; backend changes
  limited to §15 with tests; no changes to genuine-history/MRP/alert math except the
  explicitly approved stale/cron fix.
- **App Router caching pitfalls:** dynamic pages stay dynamic; client filtering uses one
  fetch path; share/OG remain dynamic.
- **iOS Safari quirks:** prefix backdrop-filter, dvh, safe areas, input zoom, sheet keyboard
  handling; test matrix included.

### Owner decisions needed before implementation starts
1. **Glass palette/feel:** keep the **warm cream + teal** identity with "Warm Liquid Glass"
   (recommended), or go for a cooler/neutral frosted system closer to stock iOS/ColorOS?
2. **Hero visual on logged-out home:** (a) abstract illustration with no currency numbers
   (recommended, zero trust risk), or (b) a real public sample share page/demo dataset
   labelled "Sample", or (c) keep a chart-shaped visual only.
3. **Example chips in TrackForm:** (a) replace with read-only sample preview that does not
   create products (recommended), (b) keep creating real tracked products but label clearly,
   or (c) remove chips entirely.
4. **Stale/cron fix scope:** approve adding a scan grace period (~26–30h) and/or round-robin
   due-product ordering (needed so products 11–20 don't perpetually show "Needs attention")
   — code/behavior change beyond pure UI.
5. **Data controls scope:** (a) keep Privacy/GitHub-request deletion only and just document
   (recommended for scope), or (b) add export (JSON) now, or (c) add full delete-account flow
   (larger backend work).
6. **Phase order:** confirm Phase 0→7 order, or prioritize a specific phase (e.g., ship
   navigation + mobile shell before product page).
7. **"iOS 28" naming:** confirm the intent is the Liquid Glass/expressive-2026 direction
   described in §4.2 (iOS 26/27 as of Dec 2026), not a literal OS clone.

---

*Prepared from the audits of the current codebase (version 2.2.12) and research notes in §4.
No runtime, build, or test gates were run for this plan.*
