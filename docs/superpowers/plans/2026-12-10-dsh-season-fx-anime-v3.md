# dsh-season-fx v3 (Anime Four-Season Ambient Plugin) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rewrite `dsh-season-fx` into a refined, Google Antigravity-inspired anime-aesthetic 4-season ambient overlay plugin for DSH (Web & Electron) with edge + composer-anchored vignettes, automatic light/dark theming, and a built-in floating control capsule.

**Architecture:** Split the zero-build browser engine into 4 focused IIFE modules sharing `window.__DSH_SEASON_FX__`: `art.js` (dual-theme palettes + synchronous SVG `Path2D` HiDPI offscreen sprite bank), `dom.js` (shadow-DOM-aware `LayoutAnchor` with sidebar/collision detection, `ThemeDetector`, and inline-styled `ControlPill`), `scenes.js` (4 seasonal simulation & renderers), and `season-fx.js` (main canvas loop, crossfade, mouse wind field, `window.SeasonFX` API). The Node host plugin `lib/index.js` concatenates these 4 files live on `/dsh-season/season-fx.js` requests so edits apply on `Ctrl+F5` with zero build step.

**Tech Stack:** Vanilla JavaScript (ES2019-safe browser IIFE), HTML5 Canvas 2D + `Path2D`, Node.js >= 18 ESM (`dsh-season-fx/lib/index.js`), built-in `node:test` for unit/integration tests, headless Chrome for live visual screenshot verification.

**Spec:** `docs/superpowers/specs/2026-12-10-dsh-season-fx-anime-v3-design.md`

## Global Constraints

- Zero runtime npm dependencies and zero build/transpile step.
- Must work offline under strict CSP: no `data:`/`blob:` image URLs, no external network assets, no injected `<style>` tags.
- Preserve host contract: `dsh-season-fx/lib/index.js` serves `/dsh-season/season-fx.js`, injects via `tapIndex` (Web) and `webserver/index-inject` (Desktop), and auto-mounts `window.SeasonFX.mount({ season: 'auto' })`.
- All visual overlay layers must have `pointer-events: none`; only `ControlPill` accepts pointer interaction.
- Canvas DPR capped at `2`; respect `prefers-reduced-motion: reduce` and pause cleanly on `document.hidden`.
- Persist user season/visibility preferences in `localStorage['dsh-season-fx:v3']`.
- Support both `light` and `dark` host themes automatically with vivid-yet-soft anime readability (no invisible white-on-white particles).

## Review Focus

1. **Strict CSP safety:** Zero `data:`/`blob:` image loads and zero `<style>` DOM injections anywhere in `art.js` or `dom.js` (pinned in Task 1 & Task 2 tests).
2. **Missing composer / non-chat view:** When no `textarea`/`[contenteditable]`/`.composer` exists, `LayoutAnchor.measure()` returns `composer: null` with a valid viewport `stage`, and all 4 scenes update/render with zero thrown errors (pinned in Task 2 & Task 3 tests).
3. **Shadow DOM composer + sidebar + bottom-right widget collision:** Open `shadowRoot` composer inside a chat pane next to a sidebar with a fixed bottom-right widget sets `stage.left > 0` and `bottomRightOccupied: true` so scenes relocate bottom-right vignettes automatically (pinned in Task 2 & Task 3 tests).
4. **Tab backgrounding `dt` spike & `prefers-reduced-motion: reduce`:** Clamping `dt <= 0.05` prevents particle/creature teleportation; reduced-motion mode suppresses rapid rain/gusts/swoops while keeping calm ambient scenery (pinned in Task 3 & Task 4 tests).
5. **Lifecycle idempotency & leak prevention:** Repeated `mount()`, rapid `setSeason()` / `setTheme()`, and `unmount()` leave zero duplicate canvases/pills, zero dangling RAF callbacks, and zero unremoved listeners (pinned in Task 4 & Task 5 tests).

---

## File Map

- Create: `dsh-season-fx/lib/art.js` — Dual-theme seasonal palettes (`light`/`dark`) and synchronous `Path2D` HiDPI `SpriteBank`.
- Create: `dsh-season-fx/lib/dom.js` — `LayoutAnchor` (Shadow DOM + sidebar + bottom-right collision), `ThemeDetector`, and inline-styled `ControlPill`.
- Create: `dsh-season-fx/lib/scenes.js` — Four-season anime scene state machines & layered renderers (`spring`, `summer`, `autumn`, `winter`).
- Modify: `dsh-season-fx/lib/season-fx.js` — Core canvas engine, crossfade, mouse wind interaction, visibility/reduced-motion handling, `window.SeasonFX` API (`__v: 3.0`).
- Modify: `dsh-season-fx/lib/index.js` — Live-concatenate `[art.js, dom.js, scenes.js, season-fx.js]` + `AUTOMOUNT` on `/dsh-season/season-fx.js`.
- Modify: `dsh-season-fx/package.json` — Add new `lib/*.js` files to `"files"` and bump version to `2.0.0`.
- Modify: `README.md` — Update architecture, features, and preview URL parameters for v3.
- Modify: `index.html` — Add Light/Dark theme toggle, weather trigger test buttons (`阵雨` / `阵风`), and load the 4 engine scripts.
- Create: `test/helpers/mock-dom.mjs` — Lightweight deterministic DOM + Canvas 2D + `Path2D` stub for `node:test`.
- Create: `test/season-fx.test.mjs` — Comprehensive `node:test` suite covering all 5 modules and all 5 Review Focus failure modes.
- Update: `output/preview-spring.png`, `output/preview-summer.png`, `output/preview-autumn.png`, `output/preview-winter.png` — Fresh Chrome screenshots visually inspected before completion.

---

### Task 1: Anime Vector Art Library & Dual-Theme SpriteBank

**Files:**
- Create: `test/helpers/mock-dom.mjs`
- Create: `test/season-fx.test.mjs`
- Create: `dsh-season-fx/lib/art.js`

**Interfaces:**
- Consumes: `window` global (`document.createElement('canvas')`, `Path2D`)
- Produces on `window.__DSH_SEASON_FX__.art`:
  - `PALETTES`: `{ light: { spring, summer, autumn, winter }, dark: { spring, summer, autumn, winter } }`
  - `SPRITE_KEYS`: readonly array of all canonical sprite keys:
    `['petal1','petal2','leafSpring','flowerBlossom','branchSpring','bushSpring','butterflyBlue','butterflyPink','swallowGlide','swallowBeat','lotusLeaf','lotusBud','frogIdle','frogBlink','frogCrouch','frogJump','dragonfly','ginkgo','maple','birch','gooseUp','gooseDown','snowCrystal1','snowCrystal2','snowCrystal3','frostCorner','snowmanBody','snowmanScarf']`
  - `createSpriteBank(theme: 'light' | 'dark', dpr: number) -> { theme, dpr, get(key: string) -> { canvas, w, h, ax, ay }, rebuild(theme, dpr) }`

- [ ] **Step 1: Write `test/helpers/mock-dom.mjs` and failing art tests in `test/season-fx.test.mjs`**

Create `test/helpers/mock-dom.mjs` providing a minimal mock `window`, `document` (tracking created `<canvas>` / `<div>` / `<button>` / `<style>` elements, `body`, `documentElement`, `hidden`, `addEventListener`/`removeEventListener`), `Path2D` constructor (recording path strings), 2D canvas context spy (recording gradients, fills, strokes, `drawImage`, transforms), `localStorage`, `matchMedia`, `requestAnimationFrame`/`cancelAnimationFrame`, and `getComputedStyle`.

In `test/season-fx.test.mjs`, add tests for `art.js`:
- `PALETTES` defines both `light` and `dark` for all 4 seasons (`spring`, `summer`, `autumn`, `winter`) with distinct non-white light-mode foreground colors for winter snowflakes (`snowCore` not `#ffffff`).
- `createSpriteBank('light', 2)` synchronously renders and caches every key in `SPRITE_KEYS` with positive dimensions (`w > 0`, `h > 0`), invokes `Path2D` drawing without ever instantiating `Image` or touching `data:image/svg+xml` / `blob:` URLs (Review Focus #1).
- `bank.get(key)` returns the same cached object on repeated calls and rebuilds cleanly when `bank.rebuild('dark', 2)` is called.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/season-fx.test.mjs`
Expected: FAIL (`dsh-season-fx/lib/art.js` does not exist / cannot be loaded).

- [ ] **Step 3: Implement `dsh-season-fx/lib/art.js`**

Implement an IIFE attaching `window.__DSH_SEASON_FX__.art` with:
- Curated anime watercolor `PALETTES.light` and `PALETTES.dark` for each season (soft edge tints, rim glows, petal/leaf/snow gradients, delicate outline ink colors so light mode stays crisp & dreamy and dark mode glows softly).
- Hand-crafted SVG path data (`Path2D`) + multi-stop radial/linear gradient painters for all sprites in `SPRITE_KEYS`, including:
  - Spring: notched cherry petals (`petal1`, `petal2`), veined fresh green leaf (`leafSpring`), layered 5-petal sakura bloom with golden stamens (`flowerBlossom`), weeping corner cherry branch with foliage & blossoms (`branchSpring`), bottom corner layered flower/leaf bush (`bushSpring`), veined pastel butterfly wings (`butterflyBlue`, `butterflyPink` drawn as single-wing pair templates or full symmetrical sprites with wing-flap helper), sleek indigo-white forked-tail swallows in glide and beat poses (`swallowGlide`, `swallowBeat`).
  - Summer: veined lotus pad with water highlight (`lotusLeaf`), pink lotus bud (`lotusBud`), expressive anime tree frog with large highlight eyes, rosy cheeks & belly in 4 poses (`frogIdle`, `frogBlink`, `frogCrouch`, `frogJump`), translucent-wing anime dragonfly (`dragonfly`).
  - Autumn: golden fan-shaped veined ginkgo (`ginkgo`), warm crimson/amber 5-lobed maple (`maple`), ochre birch leaf (`birch`), shaded migrating goose in up/down wing poses (`gooseUp`, `gooseDown`).
  - Winter: 3 distinct intricate 6-pointed ice-crystal snowflakes (`snowCrystal1`, `snowCrystal2`, `snowCrystal3` — icy-periwinkle inner facet + white highlight in light mode, luminous frosted white-cyan in dark mode), delicate crystalline corner frost filigree (`frostCorner`), shaded two-tier anime snowman body with knit beanie, dot eyes, blush, carrot nose & twig arms (`snowmanBody`), and fluttering knit red scarf tail (`snowmanScarf`).
- Synchronous `createSpriteBank(theme, dpr)` using `dpr = Math.min(Math.max(dpr || 1, 1), 2)` with lazy-per-key caching and full cache reset on `rebuild(theme, dpr)`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test test/season-fx.test.mjs`
Expected: PASS for all Task 1 assertions.

- [ ] **Step 5: Commit**

```powershell
git add test/helpers/mock-dom.mjs test/season-fx.test.mjs dsh-season-fx/lib/art.js
git commit -m "feat(v3): add anime Path2D sprite bank and dual-theme palettes"
```

---

### Task 2: Layout Anchor, Theme Detector & Inline-Styled Control Pill

**Files:**
- Create: `dsh-season-fx/lib/dom.js`
- Modify: `test/season-fx.test.mjs`

**Interfaces:**
- Consumes: `window`, `document`, `localStorage`, `getComputedStyle`, `MutationObserver`, `ResizeObserver`, `matchMedia`
- Produces on `window.__DSH_SEASON_FX__.dom`:
  - `STORAGE_KEY = 'dsh-season-fx:v3'`
  - `loadPrefs() -> { season?: string, enabled?: boolean }`
  - `savePrefs(prefs: { season?: string, enabled?: boolean }) -> void`
  - `detectTheme(stageEl?: Element | null) -> 'light' | 'dark'`
  - `createLayoutAnchor(onChange: (layout) => void) -> { measure() -> LayoutInfo, start(), stop() }`
    where `LayoutInfo = { width, height, stage: { left, top, right, bottom, width, height }, composer: { left, top, right, bottom, width, height, radius } | null, bottomRightOccupied: boolean }`
  - `createThemeDetector(getStageEl, onChange: (theme: 'light' | 'dark') => void) -> { getTheme(), start(), stop() }`
  - `createControlPill(opts: { season, enabled, theme, position?: 'top-right' | 'bottom-right', onSeason, onToggle }) -> { el, update({ season, enabled, theme }), destroy() }`

- [ ] **Step 1: Add failing `dom.js` tests to `test/season-fx.test.mjs`**

Test all of the following:
- **Missing composer fallback (Review Focus #2):** Empty document returns `composer: null`, `stage: { left: 0, top: 0, right: W, bottom: H, width: W, height: H }`, `bottomRightOccupied: false`.
- **Shadow DOM + Sidebar + Bottom-Right collision (Review Focus #3):** Document with a 260px left sidebar, a right-hand chat pane (`left: 260, width: 1020`) containing an open `shadowRoot` with a `.composer` textarea box near the bottom, plus a `position: fixed` widget in the bottom-right corner (`dsh-whale-widget`) -> `measure()` finds `composer` inside the shadow root, narrows `stage.left` to `260`, and sets `bottomRightOccupied: true`.
- **ThemeDetector:** Detects `'dark'` when stage container (even if `body` is transparent) has computed `backgroundColor: 'rgb(24, 26, 32)'`, detects `'light'` for `'rgb(245, 246, 248)'`, respects `data-theme="dark"` and `.dark` class, falls back to `prefers-color-scheme`.
- **ControlPill CSP safety & persistence (Review Focus #1):** Creating `ControlPill` injects ZERO `<style>` elements into `document`, defaults to `top: 14px; right: 16px`, applies all styling inline, responds to clicks for `'auto' | 'spring' | 'summer' | 'autumn' | 'winter'` and hide/show toggle, and `savePrefs`/`loadPrefs` round-trip cleanly under `localStorage['dsh-season-fx:v3']`.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/season-fx.test.mjs`
Expected: FAIL (`dsh-season-fx/lib/dom.js` does not exist).

- [ ] **Step 3: Implement `dsh-season-fx/lib/dom.js`**

Implement `window.__DSH_SEASON_FX__.dom` with:
- Recursive DOM + open `shadowRoot` finder for visible composer candidates (`[data-dsh-composer]`, `.composer`, or lower-half visible `textarea` / `[contenteditable="true"]` width `>= 240px` and `<= 0.96 * W`), walking up to the nearest rounded/bordered card container (`borderRadius >= 8` or non-transparent border/background within reasonable height `44..340px`).
- `stageRect` inference: walk up from composer container to find the chat main pane (element whose height >= `0.65 * H` and width >= `Math.max(composer.width, 0.4 * W)` and width < `0.95 * W`, e.g. when a sidebar exists); otherwise full viewport.
- Fixed-widget collision probe: scan top-level direct children of `document.body` (excluding our own `[data-dsf-ui]` / `.dsf-canvas`) for visible `position: fixed` elements intersecting the bottom-right `[stage.right - 150, stage.bottom - 150, stage.right, stage.bottom]` zone.
- `ThemeDetector`: samples `stageEl` upward to `body` and `documentElement` for explicit `data-theme`/`.dark`/`.light` and relative luminance (`0.2126*R + 0.7152*G + 0.0722*B < 0.45` -> `'dark'`), with `MutationObserver` + `matchMedia` listener.
- `ControlPill`: pure JS inline-styled frosted-glass floating pill (`data-dsf-ui="1"`, `z-index: 9999`, default `top: 14px; right: 16px`), collapsed to a single translucent season badge (`opacity: 0.42`) at rest and smoothly expanding on hover/focus/click to show `自动`, `春`, `夏`, `秋`, `冬`, and `隐藏/开启`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test test/season-fx.test.mjs`
Expected: PASS for all Task 1 + Task 2 tests.

- [ ] **Step 5: Commit**

```powershell
git add dsh-season-fx/lib/dom.js test/season-fx.test.mjs
git commit -m "feat(v3): add shadow-DOM layout anchor, theme detector, and inline-styled pill"
```

---

### Task 3: Four-Season Anime Ecosystems (`dsh-season-fx/lib/scenes.js`)

**Files:**
- Create: `dsh-season-fx/lib/scenes.js`
- Modify: `test/season-fx.test.mjs`

**Interfaces:**
- Consumes: `window.__DSH_SEASON_FX__.art` (`PALETTES`, `SpriteBank`) and engine `state`:
  `{ width, height, layout: LayoutInfo, theme: 'light' | 'dark', bank: SpriteBank, reducedMotion: boolean, mouse: { x, y, vx, vy, active }, time: number }`
- Produces on `window.__DSH_SEASON_FX__.scenes`:
  - `SEASONS = ['spring', 'summer', 'autumn', 'winter']`
  - `createScene(season: 'spring' | 'summer' | 'autumn' | 'winter') -> SceneInstance`
    where `SceneInstance` has:
    - `init(state) -> void`
    - `resize(state) -> void`
    - `update(dt: number, state) -> void`
    - `renderBack(ctx, state) -> void`
    - `renderFront(ctx, state) -> void`
    - `triggerEvent?(name: string) -> void` (supports `'rain'` in summer and `'gust'` in autumn for preview/testing)
    - `getDebugState() -> object` (exposes weather phase, creature counts, settled count, frost level for tests)

- [ ] **Step 1: Add failing `scenes.js` tests to `test/season-fx.test.mjs`**

Test all of the following:
- All 4 scenes (`spring`, `summer`, `autumn`, `winter`) initialize, update across 120 simulated frames (`dt = 0.016`), and execute `renderBack` + `renderFront` cleanly BOTH with a valid `composer` rect AND with `composer: null` (Review Focus #2), and with `bottomRightOccupied: true` (Review Focus #3 — verifying winter snowman & summer lotus shift away from occupied bottom-right).
- **Spring:** Maintains sakura petals + green leaves + dandelion fluff + 2–3 butterflies + swallow scheduler; butterflies flap wings and react to nearby mouse velocity without `NaN` positions.
- **Summer:** Starts in `'clear'` or cycles through `clear -> shower_in -> rain -> shower_out -> clear` over simulated time; `triggerEvent('rain')` enters rain immediately and produces rain streaks + composer/bottom impact ripples; frog cycles through idle/blink/crouch/leap states; fireflies glow and brighten after rain.
- **Autumn:** `triggerEvent('gust')` smoothly ramps `gust` above `0.7` and spawns wind ribbons; ginkgo/maple/birch leaves tumble with 3D squash; leaves settle on `composer.top` (capped `<= 10`) and get swept airborne again when a gust triggers; V-formation geese (5–7 birds) glide across upper third.
- **Winter:** Snowflakes span 3 depth planes (far dust, mid crystal sprites, near puffs); `frostLevel` builds smoothly toward `1.0` on `composer.top`; snowman sways gently and periodically triggers snow-shake; `reducedMotion: true` suppresses rapid rain/gusts/swallow swoops while keeping calm ambient rendering (Review Focus #4).

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/season-fx.test.mjs`
Expected: FAIL (`dsh-season-fx/lib/scenes.js` does not exist).

- [ ] **Step 3: Implement `dsh-season-fx/lib/scenes.js`**

Implement all 4 anime scenes cleanly on `window.__DSH_SEASON_FX__.scenes`:
- Shared helpers: gentle edge vignette + directional ambient glow wash (keeping center text area clear), composer-top anchor coordinate mapper (with bottom-edge fallback when `composer === null`), bottom-corner placement resolver (automatically shifting/mirroring when `layout.bottomRightOccupied === true`), mouse air-current impulse helper (radius 95px).
- **Spring scene (`createSpringScene`)**:
  - Back: warm corner sunlight rays + soft pastel edge mist + swaying top-left/top-right cherry/leaf branches anchored to `stage` corners + bottom corner lush flower/leaf bushes + swooping swallow pair across upper third every 10–16s (alternating wing-beat and glide).
  - Front: 3-depth tumbling sakura petals & tender green leaves (sinusoidal drift + 3D pitch/roll squash) + 2–3 settled petals resting briefly on `composer.top` + 2–3 pastel butterflies orbiting flower clusters with independent left/right wing flap + floating dandelion seeds & soft sun motes.
- **Summer scene (`createSummerScene`)**:
  - Weather state machine (`clear` 20–28s -> `shower_in` 3.5s -> `rain` 14–20s -> `shower_out` 4s -> `clear`), with `triggerEvent('rain')`.
  - Back: cool mint/sky edge mist (intensifies subtly during showers) + bottom-corner veined lotus pads & pink lotus bud (gentle rain-drop bobbing) + composer top-edge glistening water droplets during rain.
  - Front: angled translucent anime rain streaks with bright highlight cores (scaled by `rainIntensity`) + impact splashes & expanding water ripples on `composer.top` and `stage.bottom` + expressive anime frog (blinks, throat-breathes, crouches, leaps in parabolic arcs between lotus pad and bottom/composer edge with landing ripple) + warm golden fireflies (Lissajous drift, stronger after rain & in dark mode) + occasional hovering translucent dragonfly during clear spells.
- **Autumn scene (`createAutumnScene`)**:
  - Gust state machine (base breeze + periodic smooth gusts every 9–15s, with `triggerEvent('gust')`).
  - Back: warm golden-hour amber rim wash + subtle curved semi-transparent anime wind ribbons during gusts + V-formation migrating geese (5–7 shaded birds with staggered wing phases) gliding across upper sky every 13–20s + subtle corner fallen-leaf cluster.
  - Front: 3-depth veined ginkgo, crimson/amber maple & birch leaves tumbling with 3D `scaleX`/`scaleY` squash, surging sideways with gusts; up to 8 leaves temporarily settling along `composer.top` (or bottom edge) and lifting back into flight when a gust sweeps across.
- **Winter scene (`createWinterScene`)**:
  - Back: cool frost-blue radial/edge breath mist + Antigravity-inspired frosted ice rim, crystalline corner frost filigree, and softly accumulated snow ridge along `composer.top` (or lower corners when no composer) with occasional tiny sparkle glints + bottom-corner anime snowman (gently swaying body, fluttering red knit scarf tail, occasional head snow-shake releasing tiny snow puffs) + upper-corner 4-point anime star glints.
  - Front: 3-depth snowfall (distant soft snow dust, mid-ground rotating 6-pointed crystalline snowflake sprites across 3 crystal designs, near-ground soft bokeh snow puffs) with gentle breeze drift & mouse swirl.

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test test/season-fx.test.mjs`
Expected: PASS for all Task 1–3 tests.

- [ ] **Step 5: Commit**

```powershell
git add dsh-season-fx/lib/scenes.js test/season-fx.test.mjs
git commit -m "feat(v3): implement four-season anime scenes and weather state machines"
```

---

### Task 4: Core Engine Orchestrator & Public `window.SeasonFX` API

**Files:**
- Modify: `dsh-season-fx/lib/season-fx.js`
- Modify: `test/season-fx.test.mjs`

**Interfaces:**
- Consumes: `window.__DSH_SEASON_FX__.art`, `window.__DSH_SEASON_FX__.dom`, `window.__DSH_SEASON_FX__.scenes`
- Produces on `window.SeasonFX`:
  - `__v: 3.0`
  - `mount(opts?: { season?: 'auto'|'spring'|'summer'|'autumn'|'winter', theme?: 'auto'|'light'|'dark', controls?: boolean, pillPosition?: 'top-right'|'bottom-right', persist?: boolean }) -> instance`
  - `setSeason(s: 'auto'|'spring'|'summer'|'autumn'|'winter') -> void`
  - `setEnabled(b: boolean) -> void`
  - `setTheme(t: 'auto'|'light'|'dark') -> void`
  - `triggerEvent(name: string) -> void`
  - `getState() -> { season, resolvedSeason, theme, resolvedTheme, enabled, reducedMotion, layout }`
  - `unmount() -> void`
  - `get instance()`

- [ ] **Step 1: Add failing `season-fx.js` lifecycle & edge-case tests to `test/season-fx.test.mjs`**

Test all of the following:
- `SeasonFX.mount({ season: 'auto' })` creates exactly 1 `fixed` canvas (`pointerEvents: 'none'`, `zIndex: '9998'`) and 1 `ControlPill` (unless `controls: false`), starts RAF, and resolves `'auto'` by current month (Dec/Jan/Feb -> `winter`, Mar–May -> `spring`, Jun–Aug -> `summer`, Sep–Nov -> `autumn`).
- **Tab backgrounding & `dt` clamp (Review Focus #4):** Firing a frame callback with `now = prev + 300000` clamps `dt` to `<= 0.05` so no particle/creature explodes; setting `document.hidden = true` and dispatching `visibilitychange` cancels RAF, and returning to `hidden = false` resumes cleanly.
- **Lifecycle idempotency & leak prevention (Review Focus #5):** Calling `mount()` twice leaves only 1 canvas and 1 pill; calling `setSeason('autumn')` then `setTheme('dark')` rebuilds sprite bank without errors; calling `unmount()` removes canvas + pill, cancels RAF, stops observers, and removes window/document listeners.
- `setEnabled(false)` hides canvas cleanly and stops RAF; `setEnabled(true)` restores it; preference changes persist to `localStorage['dsh-season-fx:v3']` when `persist !== false`.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/season-fx.test.mjs`
Expected: FAIL (`window.SeasonFX.__v` is still `2.1` and lacks v3 APIs).

- [ ] **Step 3: Rewrite `dsh-season-fx/lib/season-fx.js`**

Implement `window.SeasonFX` v3.0 orchestrating `art`, `dom`, and `scenes`:
- Restores persisted user preferences (`season`, `enabled`) when `opts.persist !== false` and `opts.season` is `'auto'`/omitted (explicit non-auto `opts.season` from preview URL overrides initial season without clobbering saved prefs when `persist: false`).
- Manages smooth 0.45s crossfade transition between outgoing and incoming scenes on `setSeason()`.
- Clamps `dt = Math.min(0.05, Math.max(0, (now - last) / 1000))`.
- Tracks passive `window` `mousemove` (decaying velocity vector) and `mouseleave`, respects `prefers-reduced-motion` dynamically via `matchMedia`, pauses on `document.hidden`, and rebuilds `SpriteBank` on theme or DPR changes.

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test test/season-fx.test.mjs`
Expected: PASS for all Task 1–4 tests.

- [ ] **Step 5: Commit**

```powershell
git add dsh-season-fx/lib/season-fx.js test/season-fx.test.mjs
git commit -m "feat(v3): rewrite SeasonFX orchestrator with crossfade, theme sync, and lifecycle cleanup"
```

---

### Task 5: Host Plugin Concatenation, Package Manifest & Docs

**Files:**
- Modify: `dsh-season-fx/lib/index.js`
- Modify: `dsh-season-fx/package.json`
- Modify: `README.md`
- Modify: `test/season-fx.test.mjs`

**Interfaces:**
- Consumes: `dsh-season-fx/lib/{art,dom,scenes,season-fx}.js`
- Produces: ESM default export `{ name: 'dsh-season-fx', apply(root) }` in `dsh-season-fx/lib/index.js` serving concatenated v3 bundle at `/dsh-season/season-fx.js` with `AUTOMOUNT`.

- [ ] **Step 1: Add failing host plugin tests to `test/season-fx.test.mjs`**

Import `dsh-season-fx/lib/index.js` with a mock `root` (`on`, `effect`, `inject`) and mock `webServer` (`register`, `tapIndex`):
- Calling the registered `/dsh-season/season-fx.js` route returns HTTP `200`, `Content-Type: application/javascript; charset=utf-8`, `Cache-Control: no-store`, and a valid JS payload containing all 4 modules (`__DSH_SEASON_FX__`, `SpriteBank`, `ControlPill`, `createScene`, `window.SeasonFX`) plus `AUTOMOUNT` — and executing that concatenated payload inside our mock `window` cleanly mounts `SeasonFX` (`__v === 3`).
- `tapIndex` injects `<script defer src="/dsh-season/season-fx.js"></script>` before `</body>` idempotently (calling twice does not duplicate).
- `webserver/index-inject` pushes the desktop boot script idempotently.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/season-fx.test.mjs`
Expected: FAIL (`index.js` only reads `season-fx.js`, missing `art.js`, `dom.js`, `scenes.js`).

- [ ] **Step 3: Update `dsh-season-fx/lib/index.js`, `dsh-season-fx/package.json`, and `README.md`**

- In `dsh-season-fx/lib/index.js`: update `ENGINE_PARTS = ['art.js', 'dom.js', 'scenes.js', 'season-fx.js']` and have `loadEngine()` read and join them with `;\n` + `AUTOMOUNT` on each request (preserving live `Ctrl+F5` refresh and graceful fallback warning).
- In `dsh-season-fx/package.json`: bump `"version": "2.0.0"`, update `"files"` to include `lib/art.js`, `lib/dom.js`, `lib/scenes.js`, `lib/season-fx.js`, `lib/index.js`, `cordis.patch.yml`, `README.md`.
- In `README.md`: update v3 overview, 4-season table, module file list, and preview URL parameters (`?season=...&theme=light|dark&bare=1`).

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test test/season-fx.test.mjs`
Expected: PASS for all Task 1–5 tests.

- [ ] **Step 5: Commit**

```powershell
git add dsh-season-fx/lib/index.js dsh-season-fx/package.json README.md test/season-fx.test.mjs
git commit -m "feat(v3): serve concatenated v3 bundle from DSH host plugin and update manifest"
```

---

### Task 6: Dual-Theme Preview Page & Live Browser Visual Verification

**Files:**
- Modify: `index.html`
- Update: `output/preview-spring.png`, `output/preview-summer.png`, `output/preview-autumn.png`, `output/preview-winter.png`

**Interfaces:**
- Consumes: `./dsh-season-fx/lib/{art,dom,scenes,season-fx}.js`
- Produces: Interactive preview page supporting `?season=spring|summer|autumn|winter|auto`, `&theme=light|dark`, `&bare=1`, `&event=rain|gust`, plus updated preview PNGs.

- [ ] **Step 1: Update `index.html`**

Upgrade `index.html` to:
- Load `./dsh-season-fx/lib/art.js`, `dom.js`, `scenes.js`, `season-fx.js` in order.
- Support both Light Mode and Dark Mode chat UI styling (`.dark` class on `body` with realistic dark chat canvas & frosted composer card) toggled via top-left preview toolbar or `?theme=dark`.
- Include a real `<textarea>` / `.composer` container with `data-dsh-composer` so `LayoutAnchor` snaps frost, snow mounds, rain splashes, and fallen leaves directly to the composer top edge.
- Add preview buttons for `春 / 夏 / 秋 / 冬 / 自动`, `浅色 / 深色`, and instant trigger buttons (`触发阵雨` / `触发阵风`) so every seasonal event can be tested immediately. When `?bare=1` is set, hide preview toolbar and mount with `{ controls: false, persist: false }`. When `?event=rain` or `?event=gust` is set, call `SeasonFX.triggerEvent(...)` right after mount.

- [ ] **Step 2: Run live browser visual capture across all 4 seasons (light & dark) and inspect screenshots**

Start a short-lived local static HTTP server (inside a single sandboxed command per Windows sandbox rules) and capture screenshots with headless Chrome (`C:\Program Files\Google\Chrome\Application\chrome.exe --headless=new --window-size=1440,900 --virtual-time-budget=4500 --screenshot=...`) for:
- `output/preview-spring.png` (`?season=spring&theme=light&bare=1`)
- `output/preview-summer.png` (`?season=summer&theme=light&bare=1&event=rain`)
- `output/preview-autumn.png` (`?season=autumn&theme=light&bare=1&event=gust`)
- `output/preview-winter.png` (`?season=winter&theme=light&bare=1`)
- Plus temporary dark-mode check screenshots in scratch (`preview-winter-dark.png`, `preview-spring-dark.png`, `preview-summer-dark.png`, `preview-autumn-dark.png`) to verify dark mode aesthetics and built-in `ControlPill` appearance.

Inspect EVERY generated screenshot using `read_file`! Verify:
- Anime aesthetic quality (crisp layered petals, green leaves, flower clusters, butterflies, swallows; summer rain streaks, composer ripples, lotus & cute frog, fireflies; autumn veined ginkgo/maple leaves, wind ribbons, V-formation geese; winter Antigravity frost & snow edge on composer, crisp snowflakes, cute red-scarf snowman).
- Center chat text remains crisp and unobstructed.
- Both light and dark themes look vivid, harmonious, and free of harsh artifacts.
- If any visual flaw is spotted, polish `art.js` / `scenes.js`, re-run `node --test`, and re-capture until all 4 seasons look genuinely beautiful.

- [ ] **Step 3: Run full test suite & syntax check**

Run: `node --test test/season-fx.test.mjs`
Expected: All tests PASS with 0 failures.

- [ ] **Step 4: Commit**

```powershell
git add index.html output/preview-spring.png output/preview-summer.png output/preview-autumn.png output/preview-winter.png
git commit -m "feat(v3): upgrade dual-theme preview page and refresh four-season screenshots"
```
