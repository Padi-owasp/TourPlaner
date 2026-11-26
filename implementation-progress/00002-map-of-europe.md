# S0.2 Map of Europe Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Status:** in progress

**Goal:** The tool opens with a map centered on Switzerland (OpenFreeMap Positron) showing the Waymarked Trails cycling route overlay, with pan, zoom and visible attribution.

**Architecture:** The frontend creates a MapLibre GL map in the `#map` container from S0.1. Map settings (style URL, start view, overlay source and layer) live in one config module; a small factory builds the map and adds the overlay once the style is loaded. A browser-level integration test (Playwright for Java, headless Chromium) runs against the packaged app with the external tile servers faked.

**Tech Stack:** maplibre-gl 6.19.0; Playwright for Java 1.65.1 (`com.microsoft.playwright:playwright`); existing Quarkus/Quinoa/Vitest setup.

**Spec:** `docs/superpowers/specs/2026-11-26-tour-planner-design.md`; story S0.2 in `docs/epics/E0-foundation.md`.

## Global Constraints

- Base style: `https://tiles.openfreemap.org/styles/positron`.
- Overlay tiles: `https://tile.waymarkedtrails.org/cycling/{z}/{x}/{y}.png`, raster, tile size 256, attribution `Cycling routes: <a href="https://cycling.waymarkedtrails.org">Waymarked Trails</a> (CC BY-SA)`.
- Start view: center `[8.23, 46.82]` (lon, lat — Switzerland), zoom `7`.
- MapLibre v6 is ESM-only and loads its worker relative to the module; with Vite the worker URL must be set explicitly (`setWorkerUrl` with `maplibre-gl/dist/maplibre-gl-worker.mjs?url`).
- A raster source with tileSize 256 is requested one zoom level above the map zoom: at map zoom 7 the overlay tiles are `/cycling/8/…`.
- `createMap` has no unit test: MapLibre needs WebGL, which jsdom lacks; it is covered by the browser integration test.
- Tests never call the real tile servers; integration tests fake them via Playwright request routing.
- Unit tests `frontend/test/`, integration tests `backend/src/integration-test/java`. Javadoc/TSDoc on all exported/non-private members.
- Branch `feature/s0.2-map-of-europe` from `main`; no commits to `main`.

## Review Focus

1. **Map worker not found in the bundled app** (Vite does not emit MapLibre's worker by itself; the map never loads) → explicit worker URL; the browser test runs against the packaged jar (Task 3).
2. **Map container with zero height** (classic MapLibre pitfall: map exists but is invisible) → test asserts the canvas is visible and at least 300 px high (Task 3).
3. **Missing attribution** (OSM/OpenFreeMap and Waymarked Trails licences require it) → test asserts both appear (Task 3).
4. **Overlay hidden or never added** (added before the style loaded) → test observes overlay tile requests (Task 3).
5. **Fresh Codespace lacks the browser for Playwright** → devcontainer installs Chromium with its system libraries (Task 3).
(Type errors in test files are addressed in Task 1.)

---

### Task 1: S0.1 cleanups

**Files:** `backend/settings.gradle.kts`, `backend/build.gradle.kts`, `frontend/tsconfig.json`, `implementation-progress/00001-project-skeleton.md`

- [x] **Step 1: Branch** `git checkout main && git pull && git checkout -b feature/s0.2-map-of-europe`; commit this plan with Task 1.
- [x] **Step 2: Type-check tests** — `frontend/tsconfig.json` `include: ["src", "test"]`. Verify: add a deliberate type error to `test/appShell.test.ts`, `npm run build` → FAIL; revert → PASS.
- [x] **Step 3: Gradle deprecations** — `settings.gradle.kts`: replace `by settings` delegates with `providers.gradleProperty("…").get()`. Remove `mavenLocal()` from both `settings.gradle.kts` and `build.gradle.kts`. Verify: `./gradlew build --warning-mode all` → BUILD SUCCESSFUL and no deprecation warning pointing at our build scripts.
- [x] **Step 4: Plan 00001** — Tech Stack and Global Constraints say Gradle wrapper 9.9.0.
- [x] **Step 5: Commit** "Clean up build warnings and type-check frontend tests".

### Task 2: Map configuration

**Files:**
- Create: `frontend/src/map/mapConfig.ts`
- Test: `frontend/test/map/mapConfig.test.ts`

**Interfaces:**
- Produces:
  - `BASE_STYLE_URL: string`
  - `INITIAL_VIEW: { center: [number, number]; zoom: number }`
  - `CYCLING_OVERLAY_ID = 'cycling-routes'`
  - `cyclingOverlaySource(): RasterSourceSpecification`
  - `cyclingOverlayLayer(): RasterLayerSpecification` (id and source = `CYCLING_OVERLAY_ID`)

- [ ] **Step 1: Install** `maplibre-gl@6.19.0` (exact version).
- [ ] **Step 2: Write failing tests** `mapConfig.test.ts`:
  - `starts over Switzerland` — center lon in [5.9, 10.5], lat in [45.8, 47.8]; zoom `7`
  - `overlay source serves Waymarked Trails cycling tiles` — type `raster`, tiles `[…cycling/{z}/{x}/{y}.png]`, tileSize 256
  - `overlay source credits Waymarked Trails` — attribution contains `Waymarked Trails` and `https://cycling.waymarkedtrails.org`
  - `overlay layer draws the overlay source` — type `raster`, `source === CYCLING_OVERLAY_ID`
  (spec types via `import type { RasterSourceSpecification, RasterLayerSpecification } from 'maplibre-gl'`)
- [ ] **Step 3: Run** `npm test` → FAIL (module missing; then add exports with wrong/empty values to see assertion failures).
- [ ] **Step 4: Implement** `mapConfig.ts` with the Global Constraints values.
- [ ] **Step 5: Run** `npm test` → PASS. **Commit** "Add map configuration".

### Task 3: Map on the page

**Files:**
- Create: `frontend/src/map/createMap.ts`
- Modify: `frontend/src/main.ts`, `frontend/src/style.css`
- Modify: `backend/build.gradle.kts` (`integrationTestImplementation("com.microsoft.playwright:playwright:1.65.1")`; `integrationTest` source set also gets `resources.setSrcDirs(listOf("src/integration-test/resources"))`; `quarkusIntTest` gets environment `PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1`)
- Modify: `frontend/vite.config.ts` (`build.chunkSizeWarningLimit` 1500 — MapLibre alone is ~1 MB)
- Create: `backend/src/integration-test/java/ch/tourplaner/MapIT.java`
- Create: `backend/src/integration-test/resources/fake-tiles/style.json`, `overlay-tile.png` (1×1 transparent)
- Modify: `.devcontainer/devcontainer.json`

**Interfaces:**
- Consumes: Task 2 config exports; `#map` from `renderAppShell`.
- Produces: `createMap(container: HTMLElement): Map` (named imports from `maplibre-gl`, no default export; module sets the worker URL once) — style `BASE_STYLE_URL`, `INITIAL_VIEW`, `NavigationControl` (zoom buttons, no compass), metric `ScaleControl`, attribution not collapsed; on `load` adds `cyclingOverlaySource()` and `cyclingOverlayLayer()`. `main.ts`: `renderAppShell(app)` then `createMap(app.querySelector<HTMLElement>('#map')!)`. CSS: page fills the viewport, `#map` takes all space below the title; import `maplibre-gl/dist/maplibre-gl.css`.

- [ ] **Step 1: Browser prerequisites** — `npx -y playwright@1.65.1 install --with-deps chromium` (no `sudo` prefix; it elevates itself). Same command as `postCreateCommand` in `.devcontainer/devcontainer.json`. The npx Playwright version must match the Java version. (System libraries already present in this Codespace.)
- [ ] **Step 2: Write failing test** `MapIT` (`@QuarkusIntegrationTest`, `@TestHTTPResource("/") URL index`). Per test: Chromium headless, viewport 1280×800; one shared browser (`@BeforeAll`), new context per test; route `https://tiles.openfreemap.org/**` → `fake-tiles/style.json` (minimal v8 style: one `background` layer, one empty `geojson` source `base` with attribution `© OpenFreeMap © OpenStreetMap contributors` **and** a `fill` layer on it — attribution of unused sources is not shown; no sprite/glyphs) and `https://tile.waymarkedtrails.org/**` → `overlay-tile.png`. Waiting uses `page.waitForRequest(predicate, action)` / `page.waitForCondition` and `PlaywrightAssertions.assertThat(…)` (Playwright Java is single-threaded; no sleeps). Tests:
  - `showsTheMap` — `.maplibregl-canvas` visible, bounding box height ≥ 300
  - `startsOverSwitzerland` — overlay tile `/cycling/8/133/90.png` is requested
  - `creditsBaseMapAndCyclingRoutes` — `.maplibregl-ctrl-attrib` text contains `OpenStreetMap` and `Waymarked Trails`
  - `zoomButtonLoadsMoreDetailedTiles` — click `.maplibregl-ctrl-zoom-in` → an overlay request matching `/cycling/9/` occurs
  - `draggingPansTheMap` — mouse drag 768 px to the left → an overlay request at tile zoom 8 with x ≥ 137 occurs
- [ ] **Step 3: Run** `cd backend && ./gradlew quarkusIntTest` → `MapIT` FAILS (no canvas); `HealthIT`, `FrontendServedIT` pass.
- [ ] **Step 4: Implement** `createMap.ts` (including worker URL), wire it in `main.ts`, add CSS and the chunk size limit.
- [ ] **Step 5: Run** `./gradlew build` → BUILD SUCCESSFUL; `build/test-results/quarkusIntTest/` shows `MapIT` 5/5 passed.
- [ ] **Step 6: Manual check** — `./gradlew quarkusDev`, open port 8080: Switzerland with grey Positron map, cycle routes visible, zoom/pan work, attribution shown.
- [ ] **Step 7: Commit** "Show map of Europe with cycling route overlay".

### Task 4: Documentation and story status

**Files:** `docs/superpowers/specs/2026-11-26-tour-planner-design.md`, `.claude/CLAUDE.md`, `docs/epics/E0-foundation.md`, this plan

- [ ] **Step 1: Design doc** — external services table: base map "OpenFreeMap Positron style"; add start view Switzerland to the user flow intro.
- [ ] **Step 2: CLAUDE.md** — tests line: browser integration tests use Playwright for Java with external services faked; devcontainer installs browser libraries.
- [ ] **Step 3: Documentation check** — handbook: the map chapter with picture is delivered by S0.3 (screenshot capture); glossary: add "Base map" and "Cycle route overlay". Record here.
- [ ] **Step 4: Story status** — S0.2 `done`; plan status `finished`.
- [ ] **Step 5: Run** `cd backend && ./gradlew build` → BUILD SUCCESSFUL. **Commit** "Document map; mark S0.2 done".
