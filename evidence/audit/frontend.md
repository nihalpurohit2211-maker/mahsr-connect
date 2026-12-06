# Frontend audit — MAHSR Connect (branch `midnight-session-1`)

Read-only map of the **current** client. Repo root: `C:\Users\Intel\Desktop\projects\MAHSR-connect-main\repo`.
No source files were modified. All line numbers are from the working tree at audit time.

Quick facts:

- Framework: React 18 + TypeScript, Vite (`client/vite.config.mjs`), no router library, no UI kit, no CSS framework, no icon library.
- Client TS/TSX: 35 files; CSS: **12 files / 9,154 lines**.
- Routes: **19** path patterns, all eagerly imported and hand-matched.
- Shell: sticky **top navbar** + centered `main` (1280 px) + optional mobile drawer + 3-tab mobile bottom bar.
- **No left rail exists** (no sidebar/rail/pin/collapse/hover-expand code anywhere in `client/src`).

---

## 1. Route map — `client/src/App.tsx`

`ROUTES` at **App.tsx:31-51**; matcher `matchRoute` at **26-29** (`:param` → regex); `resolve` at **53-63**; unknown paths silently fall back to `Home` (**62**) — there is no 404 route.

| Path pattern | Component | File | LOC | Notes |
|---|---|---|---|---|
| `/` | Home | pages/Home.tsx | 64 | Marketing landing (hero, story, gallery, CTA) |
| `/search` | Search | pages/Search.tsx | 742 | Full-bleed, form + corridor card + date rail |
| `/plan` | HelpMePlan | pages/HelpMePlan.tsx | 324 | Prompt + chips, `journey-planning.css` |
| `/results` | Results | pages/Results.tsx | 530 | Comparison list + selected route map |
| `/seat` | SeatSelection | pages/SeatSelection.tsx | 674 | Coach + seat map, `booking.css` |
| `/review` | Review | pages/Review.tsx | 776 | Passenger/fare review, `booking.css` |
| `/ticket/:id` | Ticket | pages/Ticket.tsx | 390 | QR pass, heavy inline styles |
| `/trip` `/trip/:id` | MyTrip | pages/MyTrip.tsx | 707 | Live trip, `travel.css`; 39 inline styles |
| `/station/:id` | StationBoarding | pages/StationBoarding.tsx | 604 | Station map/floor plan, `travel.css` |
| `/onboard/:id` | Onboard | pages/Onboard.tsx | 453 | Live telemetry, `travel.css` |
| `/arrival/:id` | Arrival | pages/Arrival.tsx | 276 | Exit/pickup, `travel.css` |
| `/guide` | Guide | pages/Guide.tsx | 1169 | Voice/chat guide, `guided.css` |
| `/login` | Login | pages/Login.tsx | 119 | Demo Google profiles, `booking.css` |
| `/dashboard` | Dashboard | pages/Dashboard.tsx | 244 | Stats/badges/notifications |
| `/history` | History | pages/History.tsx | 215 | Filtered journey list |
| `/settings` | Settings | pages/Settings.tsx | 17 | Thin wrapper around `SettingsPanel` |
| `/notifications` | Notifications | pages/Notifications.tsx | 119 | Full notification list |
| `/support` | Support | pages/Support.tsx | 365 | Complaint draft + preview, `support.css` |

Router mechanics (no dependency):

- `history.pushState` + `popstate` listener, `navigate` **140-150**; scroll to top on navigate.
- Focus moves to the first `h1` (or `main`) on every route change — **197-211**; `main` is `tabIndex=-1` **274**.
- Booking progress `<ol>` only on `/results|/seat|/review|/ticket` — **278-299**; step labels via `t()`.
- Page transition wrapper `.page-transition` keyed by pathname+search — **300-302**.
- Global `Cmd/Ctrl+K` → `/search` + focus `#search-from` — **167-176**.
- Full-demo autoplay via `?demo=full` — **178-195**.
- `pageSummary()` hardcoded English strings for TTS — **65-112**.

Gaps in routing: no scroll restoration on back, no 404, no route-level code splitting, no per-route document title update (title stays "MAHSR Connect"), no breadcrumb.

---

## 2. Layout and navigation

### 2.1 Shell (`index.css:212-229`, `passenger-ui.css:6-40`)

- `.shell` = column flex, min-height 100vh.
- `.header` sticky, min-height 74 px after `navbar.css` overrides; 3 px brand-colour top border (`passenger-ui.css:9`).
- `main` max-width **1280 px**, padding `24px clamp(16px,4vw,48px) 48px` (`index.css:298-305`). Search is full-bleed via `.main-full-bleed` (`passenger-ui.css:181-185`, applied App.tsx:275).
- Skip link `#main-content` (App.tsx:255-257; CSS `index.css:183-198`).

### 2.2 Desktop navbar — `components/Navbar.tsx`

Structure:

- Brand lockup (SVG swoosh + gradient wordmark + tagline "Boisar · Surat · Ahmedabad") — **63-86**.
- Primary links: Home, Find a train, Help me plan (**21-33**), plus My trip (`tripHref`) and "My account" → `/dashboard` — **108-129**. Active matching is manual per item.
- Voice-guide button with inline SVG — **131-151**.
- Right cluster — **154-217**: `DemoControls` (simulation drawer), notifications bell + `NotificationsPanel`, `ThemeToggle`, `A11yControls` (step-free only), `UserAvatarMenu`, language `<select>`, burger.
- Mobile menu — **219-263**: conditional block (no portal, no focus trap, no Escape handler, no backdrop), links duplicated as hardcoded English array plus two `btn-outline` tools.

Navbar visual treatment: **glassmorphism** `rgba(255,255,255,.86)` + `backdrop-filter: blur(18px) saturate(1.2)` (`navbar.css:6-16`), brand glow blob (`27-41`), gradient-clipped brand text (`56-64`), **pill nav links** `border-radius:999px` (`81-88`), active underline dot (`102-112`), animated speaking state (`114-118`).

### 2.3 Mobile navigation

- Burger drawer only, breakpoint `max-width: 720px` (`passenger-ui.css:558-591`); desktop hides links at `max-width: 1120px` (`507-511`).
- Bottom bar rendered unconditionally in `App.tsx:305-352`, but CSS `display:none` above 1120 px (`index.css:294-296`; shown in `passenger-ui.css:512-545`). Three items: Find train, Help me plan, **"Account"** (hardcoded, untranslated; the other two use `t()`).
- Mobile bar targets content but no ticket shortcut despite `design.md` asking for one.
- Drawer animation `.animate-slide-down`; no scroll lock, no `aria-modal`, no focus containment.

### 2.4 Left rail status (explicit)

- **No left rail, sidebar, icon rail, hover-expand, pin, collapsed state, or rail keyboard mnemonics exist.**
- Searches for `rail|sidebar|drawer` only hit `.demo-drawer`, the date-slider "rail" (`.date-track-rail*`), and SVG map rail strokes.
- Navigation is 100 % top-nav on desktop; adding a rail means new shell layout + responsive rewrite, not a tweak.

---

## 3. Design tokens and CSS architecture

### 3.1 Tokens — `client/src/index.css:2-45`

- Brand: `--brand-blue #1955bb`, `--brand-blue-dark #163f8b`, `--brand-blue-soft #e9f0ff`, `--brand-amber #f7b53b`, `--brand-navy #10233f`.
- Aliases: `--teal`, `--teal-dark`, `--teal-soft`, `--blue`, `--amber` all point at brand blue/amber. **Legacy teal naming survives** even though the palette is blue.
- Surfaces: `--bg #f1f4f8`, `--panel #fff`, borders `#d7e0eb/#adbed1/#e3eaf2`, muted text `#455b75`.
- Radius: `--radius 16px`, `--radius-sm 10px`; touch `44px`; focus `3px solid`.
- Shadow: `0 2px 6px rgba(19,39,68,.07)` / `lg 0 16px 48px …`.
- Type: `--font: 'Inter', system-ui, -apple-system, 'Segoe UI', Roboto, …`; base 16 px; **Inter is never loaded** (no `@font-face`, no font `<link>` in `index.html`) — renders as system UI on most machines.
- Font scaling classes `html.font-large` / `html.font-xl` multiply base size (47-77).

### 3.2 CSS files and import order

Imported once in `main.tsx:5-11`, then per-page CSS imported by the pages themselves.

| File | Lines | Imported by | Role |
|---|---:|---|---|
| `index.css` | ~2,700 | `main.tsx` | Tokens, reset, shell, header/nav, buttons, forms, cards, seat map, status, maps, alerts, demo drawer, responsive, date selector, dark theme |
| `passenger-ui.css` | 611 | `main.tsx` | Header/nav refinements, booking progress, search layout, corridor card, mobile bottom nav |
| `styles/navbar.css` | 708 | `main.tsx` | Glass navbar, notifications, avatar, settings surfaces, dark overrides |
| `styles/hero.css` | 896 | `main.tsx` | Home hero/story/features/gallery/CTA + dark |
| `styles/dashboard.css` | 1,508 | `main.tsx` | Dashboard, account pages, history, settings, badges, dark |
| `styles/livemap.css` | 242 | `main.tsx` | Leaflet live map |
| `styles/animations.css` | 148 | `main.tsx` | Keyframes, page transition, reveal |
| `pages/booking.css` | 1,005 | SeatSelection, Review, Login | Booking shell/seat/ticket panels |
| `pages/travel.css` | 473 | MyTrip, StationBoarding, Onboard, Arrival | Signage-style travel panels |
| `pages/guided.css` | 426 | Guide | Guide/chat layout |
| `pages/journey-planning.css` | 631 | Search (via Results/HelpMePlan) | Search/results layout |
| `pages/support.css` | 194 | Support | Support form/preview |

Structure problems:

- **Global, unscoped selectors** in page files (`.card`, `.panel`, `.btn` overrides), so cascade depends on import order.
- Overlapping ownership: search styles live in both `passenger-ui.css` and `journey-planning.css`; header styles in `index.css`, `passenger-ui.css`, `navbar.css`; account/settings in `dashboard.css`.
- **12 hardcoded legacy teal shadows** remain in `index.css` (`rgba(0,102,95,…)` at 522, 1752, 1757, 1763, 1875, 1912, 1924) — the old `#00665F` palette leaking through.
- Large one-off inline style blocks in pages (see §7) instead of utilities/variants.
- No CSS modules, no tokens for spacing scale beyond `--space-unit`, no dark-mode token coverage for `booking.css`, `travel.css`, `guided.css`, `journey-planning.css` (0 `data-theme='dark'` selectors in those files).

### 3.3 Dark theme

- Single `html[data-theme='dark']` token block — `index.css:2310-2339` (bg `#0d1b2a`, panel `#14213d`, muted `#9db4d6`, teal remapped to `#4ecdc4`).
- Component overrides: `index.css` 118 selectors, `dashboard.css` 17, `navbar.css` 17, `hero.css` 9, `support.css` 3, `livemap.css` 3. **Zero** in booking/travel/guided/journey-planning — those pages keep white surfaces or rely on inherited tokens only.
- Pre-paint theme bootstrap in `client/index.html:9-24` (`mahsr_theme` localStorage, `system` via `prefers-color-scheme`).
- Theme modes: light / dark / system (`utils/theme.ts`); navbar toggle cycles; Settings selects all three.

### 3.4 Reduced motion

- Two mechanisms: OS `@media (prefers-reduced-motion: reduce)` (28 occurrences, incl. `index.css:2261,2301,2642`, `animations.css:130`, `hero.css:989`, `navbar.css:791`) and a user class `html.reduce-motion` toggled from `AppContext.tsx:355-368`.
- Page-level JS also branches on `matchMedia` (`Search.tsx:275`, `useOnboarding.ts:60`).
- Gap: `html.reduce-motion` rules are selective (`.reveal`, `.animate-*`, some pulsing); several `hero.css`/`dashboard.css` animations only honour the OS media query, so a user who enables "Reduce motion" in Settings on a machine without the OS setting may still get motion (e.g. hero float, gauge sweeps).

---

## 4. Shared state — `client/src/context/AppContext.tsx` (719 lines)

`AppCtx` surface at **214-248**; provider **252+**; `useApp()` **773**.

State and actions:

- `scenario`, `ready`, `sessionId` (localStorage/sessionStorage key `mahsr_session_id`, **160-172**).
- Trip: `activeTripId` (persisted per user via `utils/account.ts`), `trip`, `tripEvents`, `refreshTrip`, `refreshEvents`, polling/live clock `clock`/`setClock`.
- Demo simulation: `demoState`, `demoActions` (advance event, reset, arrive), `DEMO_SEQUENCE` **25-76** (7 events, 08:00→11:05), persisted `mahsr_demo_state`.
- Voice: `speak`, `stopSpeaking`, `speaking`, `ttsSupported`, `lastSpoken` (SpeechSynthesis, **394-…**).
- i18n: `lang`, `setLang` (sessionStorage `mahsr_lang`), `t()`.
- User: `user` (`DemoUser` google-demo), `signInDemoGoogle`, `signOut` (**264-291**), localStorage `mahsr_demo_user`.
- A11y: `a11y {fontScale, stepFree, reducedMotion}` (localStorage `mahsr_a11y`), `cycleFontScale`, `toggleStepFree`, `setStepFreeGlobal`, `setReducedMotion` (**352-392**).
- Theme: `themeMode`, `resolvedTheme`, `setThemeMode`, `cycleTheme` (**309-350**).

Context is a single monolithic provider (scenario bootstrap, trip polling, TTS, theme, auth, a11y, demo, i18n). Any design change that touches app chrome risks touching this file; it is the main serialization point alongside `App.tsx` and `Navbar.tsx`.

Supporting hooks: `useLocalStorage`, `useNotifications` (derives notifications from trip events + persisted read set + cross-tab event), `useOnboarding`, `useReveal`, `useDictation`.

Utilities: `utils/theme.ts` (emoji icons ☀️/🌙/🖥️), `utils/engagement.ts` (badges + emoji icon map), `utils/history.ts`, `utils/account.ts`, `utils/sampleJourney.ts`, `utils/pickup.ts`, `utils/ticketPdf.ts`.

---

## 5. Data layer

- `services/api.ts` (95 lines): thin typed `fetch` wrapper, `ApiError`, `toSearchParams`; endpoints health/scenario/stations/search/seats/hold/book/trip/verifyTicket/events/demoEvent/resetDemo/guide/releaseExpiredHolds (**61-98**). Re-exports all types.
- `types/api.ts` (419 lines): `StationCode`, `RailType`, `SearchMode`, `SortPreference`, `StationInfo`, `ServiceStop`, `RailService`, first/last-mile options, `SeatLayout`, `ClassInfo`, `Scenario` (largely `any` for `access/stationMap/events/arrival`), plus booking/trip/event/guide contracts.
- Types are good but loosely cover the big nested scenario blobs; pages cast to `any` in places (`Search.tsx:247`, `Results` area).

---

## 6. i18n — `client/src/i18n/translations.ts` (382 lines)

- Languages: `en | hi | mr | gu`, labels at **3-8**, TTS voices `en-IN/hi-IN/mr-IN/gu-IN`.
- **Exactly 78 keys per language** (312 strings), covering nav, booking progress/steps, search fields, results, trip/station/onboard/arrival, voice labels.
- `translate()` supports `{var}` interpolation.
- Coverage is partial and inconsistent: `t()` is used only in `Search` (24×), `Results` (19×), `MyTrip` (8×), `StationBoarding` (7×), `Arrival` (6×), `Onboard` (5×). Dashboard, History, Support, Settings, Guide, Login, Ticket, Home, Notifications, Navbar link labels, mobile menu, and most buttons/copy are hardcoded English.
- Language selector is a native `<select>` in the navbar (Navbar.tsx:193-204), not a premium language control; changing language does not translate most of the product.

---

## 7. Page-by-page visual quality (current state)

Legend for AI-slop signals: **P** = pill/999px buttons, **G** = gradients, **GL** = glass/blur, **E** = emoji icons, **H** = oversized display heading, **M** = marketing copy/metrics.

### Home — `pages/Home.tsx` 64 LOC (+ `components/Hero|BrandStory|FeatureHighlights|JourneyGallery|PhotoCredits`, `styles/hero.css` 896)
**Weakest fit for a premium railway utility.** 78 px display heading "The corridor, connected." with gradient-clipped span (`hero.css:60-74`) **H G**; blurred radial glow blobs (`22-35`) **G**; floating glass-ish "Live journey / Platform 2 / ₹1,284" cards (`Hero.tsx:61-81`, `hero.css:213-230` backdrop-filter) **GL**; emoji station icon (`Hero.tsx:69`) **E**; marketing stat row ("508 km", "61 bookable days", "~2h") **M**; full storytelling sections (BrandStory, FeatureHighlights with 6 emoji feature cards `FeatureHighlights.tsx:5-35`, photo gallery, final CTA banner "Your seat is already on the way."). This reads like a startup landing page, not a rail operations product.

### Search — `pages/Search.tsx` 742 LOC
Functionally the strongest entry point: form-first grid (`.search-wrap` 2-col), corridor image with caption, custom 61-day date rail/slider, preferences accordion, inline plain-language planner. Slop signals: tour button with ✦ (`Search.tsx:297-299`), several 999 px badges (`338-359` inline styles), pill month buttons, custom slider maybe over-engineered. 31 inline styles. Full-bleed layout is deliberate.

### Results — 530 LOC
Dense comparison cards with selectable rows, fare/door-total/effort facts, excluded-options `<details>`, selected-route `RouteMap`, door-to-door timeline. Visually busy but domain-appropriate; mostly rectangular cards. Chips/`journey-service-type` pills; "Selected ✓" chip.

### Seat / Review / Ticket — 674 / 776 / 390 LOC (`booking.css` 1,005)
- Seat: coach side elevation + 2+2 seat grid + summary aside. Custom, relatively credible; check `.booking-choice`, `.booking-seat` styling. Some pill chips.
- Review: panels/sections/actions, payment detail; consistent.
- Ticket: QR pass with `.chip` status, many inline styles (26), hardcoded colours `#b7dfdd/#d9a441` (Ticket.tsx:182-243) that bypass dark theme; "Rail pass · Demo booking" framing is honest but not premium.

### Travel suite — MyTrip 707, StationBoarding 604, Onboard 453, Arrival 276 (`travel.css` 473)
Signage metaphor (`.travel-sign`, context/route/readout), live platform/zone/coach, SVG station map, timeline. Best domain-specific visuals in the app, but **39 / 16 / 10 / 10 inline styles** respectively and no dark-theme file — they will fight a redesign. Heavy emoji in arrival/pickup actions is limited, mostly inline SVG.

### Guide — 1,169 LOC (`guided.css` 426)
Step rail + chat panel + chips, provider badge, progress dots (`.guided-progress`), pill chips (`guided.css:35,80`). Large and chat-bot flavoured ("assistant rules", "LLM assisted") — risks feeling like a chatbot demo rather than a railway concierge; very tall page on desktop.

### Dashboard — 244 LOC (`dashboard.css` 1,508)
Gamified account desk: gradient-ish stat cards with emoji 🎫🏅📍 (`Dashboard.tsx:83-105`), earned badges, "Next up" panel, quick actions with emoji 🔎🗣️⚙️♿ (`225-247`). **E M G** — the most "AI-slop dashboard" screen. Account pages are otherwise consistent panels.

### History / Notifications / Settings / Support
- History: filtered journey cards, empty states with emoji 🧳🔎.
- Notifications: emoji type icons 🔄🚉📍♿🧭💡 (`Notifications.tsx:6-12`) in a clean list.
- Settings: only a wrapper; real surface is `SettingsModal` (305 lines) with custom switches and theme cards (emoji in `utils/theme.ts`).
- Support: form + live email draft preview, custom category grid, sensible and product-like; 3 dark overrides only.

### Login — 119 LOC
Three demo Google profiles + custom name/email form, `booking-login-art` photo. Claims "Continue with Google (Demo)" — visually and semantically risky in a premium demo (looks like a fake OAuth wall).

### Global chrome slop inventory
- Emoji used as functional icons in at least 12 files (Hero, FeatureHighlights, Dashboard, Notifications, NotificationsPanel, History, UserAvatarMenu, BadgeCollection, EmptyState callers, utils/engagement, utils/theme).
- 999 px radii across `navbar.css` (7), `dashboard.css` (13), `hero.css` (4), `index.css` (9), `booking.css`, `guided.css`, `livemap.css`.
- Gradients across every major stylesheet (68 matches), including gradient text, gradient buttons, gradient progress bars.
- Glassmorphism: navbar (`navbar.css:10-12`), hero cards (`hero.css:229-230`), live map pill (`livemap.css:172`), dashboard overlay (`dashboard.css:1354-1355`).
- Inline SVG is hand-rolled per control; `assets/icons.svg` exists (24 px outline sprite) but is **never referenced** (`grep` for `icons.svg` → 0 hits).

---

## 8. Reusable components (actual inventory)

| Component | Used by | Notes |
|---|---|---|
| `Navbar.tsx` | App | Monolithic; nav + tools + drawer |
| `SettingsModal.tsx` | App (modal) + Settings page (`SettingsPanel`) | Exports prefs types/defaults; no generic Modal primitive |
| `NotificationsPanel.tsx` | Navbar | Popover with Escape handling |
| `UserAvatarMenu.tsx` | Navbar | Dropdown, emoji menu icons |
| `ThemeToggle.tsx` | Navbar | Inline SVG sun/moon |
| `A11yControls.tsx` | Navbar | Step-free toggle only |
| `DemoControls.tsx` | Navbar | 300-line simulation drawer (clock, events, reset) — always visible to passengers |
| `RouteMap.tsx` | Results, MyTrip, StationBoarding, Onboard, Arrival | 621 lines; SVG corridor + Leaflet live map |
| `Alerts.tsx` | MyTrip etc. | 154 lines, `aria-live` |
| `CoachPicker.tsx` | Seat flow | Seat/coach picker |
| `EmptyState.tsx` | Dashboard, History | Takes **emoji string** icon prop |
| `BadgeCollection.tsx` | Dashboard | Emoji badges |
| `OnboardingCoach.tsx` | Search only | Tour card; focus moves but no trap |
| `Hero`, `BrandStory`, `FeatureHighlights`, `JourneyGallery`, `PhotoCredits` | Home | Marketing sections |
| `A11yControls`, `ThemeToggle` | shared | Tiny |

**Missing primitives** that force duplication: no `Button`, `Card/Panel`, `Field/Input`, `Badge/Chip`, `PageHeader`, `SectionHeading`, `Tabs/Segmented`, `Modal/Drawer`, `Icon` (sprite-backed), `Stepper`, `Table`, or `Skeleton`. Pages hand-roll these with local class names and inline styles (`App.tsx` booking progress is bespoke; Search has its own badge markup; Guide has its own progress list).

---

## 9. `client/index.html` (30 lines)

- No font `<link>` / `@font-face` (Inter referenced only in the CSS stack).
- No favicon, `apple-touch-icon`, `manifest`, or `mask-icon`.
- No icon library; brand SVG is inlined in `Navbar.tsx:75-81`.
- Inline pre-paint theme script reads `mahsr_theme`, sets `data-theme` + `color-scheme` (**9-24**).
- Meta: description and `theme-color #1955bb` only; `<title>MAHSR Connect</title>` never changes per route.
- `lang="en"` static until `App.tsx:152-154` sets `document.documentElement.lang`.

---

## 10. Accessibility / motion observations

Strengths: skip link, focus moved to `h1`/`main` on navigation, visible 3 px focus rings, 44 px touch minimums, `aria-current="page"` on nav and mobile tabs, `aria-live` in 12 components (Alerts, RouteMap, SeatSelection, Support, Guide, DemoControls, …), seat buttons carry accessible names per `design.md`, dialogs restore focus in Settings/Notifications, reduced-motion media queries throughout.

Gaps relevant to a premium rebuild:

- Mobile drawer has no focus trap/Escape/backdrop; it is a plain conditional `<div>`.
- Popover (`NotificationsPanel`) and avatar menu are non-modal but not always closed on outside-click/route change consistently.
- `DemoControls` exposes simulation internals in the primary chrome (unlabelled as demo in the header itself).
- Theme toggle label says "Switch to dark/light mode" but cycles through system too.
- Mobile bottom-nav "Account" is untranslated and goes to `/dashboard`, not an account sheet.
- No global live region announcing route changes; relies on focus.
- Some icon buttons rely on `title` + `aria-label` (good), but emoji icons remain in accessible-name-free decorative wrappers in places.

---

## 11. Top gaps vs a premium railway product

1. **No persistent desktop navigation rail.** A premium rail product expects a calm left rail with icon+label destinations, hover-expand, pin/collapse and keyboard access. Today everything is a crowded top glass bar, and 5+ utility widgets compete with the 5 nav links.
2. **Home is a startup landing page, not a passenger console.** 78 px gradient headline, blurred glows, floating glass stat cards, emoji, marketing metrics, story/gallery/CTA sections. It delays the actual job (find/board a train) and signals "demo", not "operator-grade".
3. **Inconsistent icon system.** Functional controls mix hand-rolled inline SVG, emoji, and an unused `assets/icons.svg` sprite. Emoji in Dashboard/Notifications/Hero/features reads informal and varies per OS.
4. **No component primitives / design-system layer.** 9,154 lines of global CSS across 12 overlapping files, 100+ inline styles in travel/ticket/search, duplicate header and search rules — every screen is bespoke, so quality and dark mode drift.
5. **Pill + gradient + glass default aesthetic.** 999 px radii, gradient text/buttons/progress, and backdrop blur are applied broadly rather than as purposeful accents; premium railway products favour rectangular, information-dense, signage-like surfaces.
6. **Dark mode is partial.** 118 overrides in `index.css` but zero in `booking.css`, `travel.css`, `guided.css`, `journey-planning.css`; ticket uses hardcoded pastel borders. Theme switching visibly degrades the core booking/travel flow.
7. **Navigation/IA mismatches the product.** "My account" → dashboard mixes account, gamified badges, support and notifications; Login looks like a fake Google OAuth; Demo controls sit in the global header; no ticket shortcut in the mobile tab bar; no 404.
8. **Typography and iconography are unowned.** Inter is declared but never loaded; brand wordmark is gradient-clipped; headings range from 17 px to 78 px with no modular scale; nav labels are hardcoded English while the rest of the app advertises four languages (only 78 keys translated, and only 6 of 19 pages use `t()`).

Secondary but material: no skeleton loaders (plain "Loading…" cards), demo/sample framing is loud ("Simulated", "Demo booking") where it should be a quiet provenance badge, no document titles/breadcrumbs, and no motion audit tying every animation to the user's reduced-motion preference.

---

## 12. Shared files needing serial integration

These are cross-cutting; parallel workers cannot edit them concurrently without conflicts:

1. `client/src/App.tsx` — shell, routes, skip link, booking progress, mobile bottom bar.
2. `client/src/components/Navbar.tsx` — all desktop/mobile chrome; replaced/extended by any left rail.
3. `client/src/context/AppContext.tsx` — theme, a11y, language, TTS, demo, user state consumed everywhere.
4. `client/src/index.css` — tokens, reset, buttons/cards/forms, dark theme, responsive shell.
5. `client/src/passenger-ui.css` — header, booking progress, search layout, mobile nav.
6. `client/src/styles/navbar.css` — navbar/notifications/avatar/settings surfaces + dark overrides.
7. `client/src/styles/animations.css` — page transition and reveal classes used on Home/Search.
8. `client/src/main.tsx` — global CSS import order (cascade depends on it).
9. `client/src/i18n/translations.ts` — key additions/rekeys (all four languages, currently 78 each).
10. Shared components used by 2+ pages: `EmptyState.tsx`, `SettingsModal.tsx` (+`SettingsPanel`), `ThemeToggle.tsx`, `A11yControls.tsx`, `NotificationsPanel.tsx`, `UserAvatarMenu.tsx`, `DemoControls.tsx`, `RouteMap.tsx`, `Alerts.tsx`, `CoachPicker.tsx`.

Page CSS that can be owned in parallel but must respect new tokens/primitives: `pages/booking.css`, `pages/travel.css`, `pages/guided.css`, `pages/journey-planning.css`, `pages/support.css`, `styles/hero.css`, `styles/dashboard.css`, `styles/livemap.css`.

---

## 13. Evidence used

- `client/src/App.tsx`, `main.tsx`, `index.html`, `context/AppContext.tsx`, `services/api.ts`, `types/api.ts`, `i18n/translations.ts`.
- All 19 page entry files, all 16 component files, `hooks/*`, `utils/theme.ts`, `utils/engagement.ts`.
- `index.css` (tokens, shell, buttons, forms, responsive, dark), `passenger-ui.css`, `styles/*.css`, `pages/*.css`.
- `package.json`, `client/vite.config.mjs`, `design.md`, `GOAL.md`, `NEXT.md`, `handoff.md`, `ui-reference/index.html` + `layout.css` (teal/cream reference, superseded by blue tokens).
- Existing screenshots under `evidence/screenshots/` (final-home/search/review/ticket/trip/station/onboard at 1440/390/320) corroborate the landing-page home and dense booking/travel screens.
