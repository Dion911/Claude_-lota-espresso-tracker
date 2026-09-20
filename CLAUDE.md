# Project: Lota Espresso Tracker

A mobile-first PWA for tracking espresso shots — barista-grade logging (dose,
yield, time, grind, taste) plus a bean inventory. Part of the Lota Kopi brand.

## Stack

Deliberately **not** the Next.js/Firebase default — this is a local-first,
zero-dependency PWA. Keep it that way unless there's a strong reason to change.

| Layer | Choice |
|---|---|
| Markup / logic | Plain HTML + vanilla JS (`app.js`, ES5-ish, `'use strict'`) |
| Styling | Hand-written CSS with custom-property design tokens (`styles.css`) |
| Persistence | `localStorage` (keys: `lota_shots`, `lota_beans`) |
| Offline | Service Worker (`sw.js`), cache-first |
| PWA | `manifest.json` (standalone, portrait) |
| Fonts | Google Fonts — DM Sans (display) + DM Mono (numeric) |
| Build | None. Static files served as-is. |
| Deploy | GitHub Pages style — note the `/Claude_-lota-espresso-tracker/` base path in `manifest.json` + `sw.js` |

**No framework, no bundler, no npm dependencies.** Do not introduce React,
Tailwind, or a build step without asking Dion first.

## Data Model

### Shot (`lota_shots` — array, newest first via `unshift`)
```
id          string   generateId() — base36 timestamp + random
bean        string   free text (defaults to "Unknown Bean")
type        string   "Arabica" | "Robusta" | ...
roast       string   "Light" | "Medium" | "Dark"
method      string   brew method, default "Espresso"
machine     string   optional
grinder     string   optional
grind       number   1–100 stepper value
dose        number    grams in (nullable)
yield       number    ml out (nullable)
yieldG      number    grams out (nullable)
time        number    seconds (nullable)
rating      string   "great" | "good" | "okay" | "off" | "bad"
notes       string
timestamp   string   ISO date
```

### Bean (`lota_beans` — array, newest first)
```
id          string
name        string   required
roaster     string
origin      string
type        string   default "Arabica"
roast       string   default "Medium"
bagWeight   number    grams (nullable)
remaining   number    grams (defaults to bagWeight)
purchasedAt string   YYYY-MM-DD (nullable)
notes       string
active      boolean  false = "Finished"
```

## Architecture Notes

- **Single-page, screen-swap navigation.** All screens live in `index.html`
  as `.screen` divs; `goTo(id)` / `goBack()` toggle the `.active` class and
  maintain a `screenHistory` stack. Screens: `onboarding`, `home`,
  `new-shot`, `detail`, `weekly`, `history`, `beans`, `bean-form`.
- **Render-on-enter.** `goTo` calls the matching `render*()` function when a
  screen becomes active — no reactive framework, state is module-level `let`s.
- **Derived intelligence** (no ML, just heuristics): `getBestRecipe(bean)`
  = highest-rated shot for that bean; `isDialledIn(bean)` = last 3 shots all
  good/great; live brew-ratio hints; weekly insight strings.
- **Timer** is an animated SVG analog clock (`initAnalogClock`,
  `updateWallClock`, second-hand rotates 6°/s); result copies into the
  manual time field on stop.
- **Escaping:** user strings run through `escapeHTML()` before going into
  `innerHTML`. Keep doing this for any new user-rendered field.

## Current Status

**Built & working:**
- Full shot logging (create / edit / delete / repeat-last), live ratio
- Bean inventory with best-recipe + dialled-in surfacing, bean quick-picker
- Home (today stats, streak, recents), Weekly (chart + insights),
  History (search + date grouping), Detail
- Offline PWA, demo data seeding on first run

**Not yet built / known gaps:**
- No data export/import — a browser cache clear wipes all history (fragility risk)
- Bean `remaining` weight is not auto-decremented when a shot is saved
- No trends/analytics beyond the weekly bar chart
- No settings screen (units, clear-data, theme)

## Key Decisions

- **Local-first over cloud.** Instant load, offline, zero backend cost —
  the right call for a personal barista tool. (Trade-off: no multi-device sync.)
- **No framework.** Keeps the app tiny, hackable, and dependency-free.
- **Heuristics over config.** "Best recipe" and "dialled in" are computed
  from shot history rather than manually set.

## Active Task

_2026-09-20 — Added this CLAUDE.md for session continuity. Next candidates
(from the gaps above): data export/import for safety, or auto-decrement bean
weight on shot save. Awaiting Dion's direction._

## Conventions for future sessions

- Read this file first (dev-workflow Mode 2).
- Match the existing vanilla style — no new deps, no build step.
- `escapeHTML()` all user input rendered via `innerHTML`.
- If you change cached asset filenames, bump `CACHE_NAME` in `sw.js`.
- Update the **Active Task** + **Current Status** sections at session end.
