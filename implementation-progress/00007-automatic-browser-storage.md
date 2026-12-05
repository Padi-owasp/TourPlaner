# S2.1 Automatic Browser Storage Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Status:** finished

**Goal:** Every plan change is written to `localStorage`; reopening the tool restores the plan, draws its pins and fields, and shows the whole tour on the map.

**Architecture:** Frontend only. A pure plan format module turns a plan into versioned JSON and back. A small storage module reads it at start-up (before the UI is built) and writes it on every store change. The store is created with the loaded plan; the map starts on the tour's bounds; the pin sync draws the initial plan without moving the map.

**Tech Stack:** unchanged (TypeScript, Vite, Vitest/jsdom, MapLibre; Playwright for Java for browser tests). No new dependency.

**Spec:** `docs/superpowers/specs/2026-11-30-s2.1-automatic-browser-storage-design.md`; story S2.1 in `docs/epics/E2-save-and-load.md`.

## Global Constraints

- Branch `feature/s2.1-automatic-browser-storage` (exists). Never commit to `main`.
- Stored document: `{"version": 1, "plan": {"start"?: Waypoint, "stops": Waypoint[], "destination"?: Waypoint}}` under the `localStorage` key `tourplaner.plan`. Waypoints are stored with all their fields (`id`, `position`, `name`, `nameSource`, optional `place`). This is also the S2.2 file format.
- Unreadable (not JSON, wrong shape) or too-new (`version` > 1) stored data → start with an empty plan; the stored data stays untouched until the first plan change.
- A stored waypoint with `nameSource: 'pending'` is loaded with `name = nameFor(null, position)` and `nameSource: 'lookup'`. No new lookup.
- Waypoint ids are `<page stamp>-<counter>`: the stamp is `Date.now().toString(36)`, taken once when the module loads; the counter starts at 1 per page load.
- Reopening with waypoints: the map starts fitted to all waypoints (same padding and max zoom as "Zoom to whole tour"), without animation and without a remembered view ("Back to previous view" is shown but disabled, as the tour-view control always shows both buttons from two waypoints on). Empty plan: Europe as today.
- Only the plan is stored (no map view, menu or search text). No synchronisation between tabs.
- TSDoc on all non-private members; comments only for complicated code. Mark each step `[x]` right after completing it.

## Review Focus

1. **`localStorage` unavailable or throwing** (blocked site data, private mode, quota exceeded) → the tool works as before without storage; no exception escapes. Test in Task 3: "works without storage when access throws".
2. **Restored waypoints found by search must not centre the map** (the pin sync centres on newly shown `search` waypoints). Test in Task 4: "draws the pins of the initial plan without centring".
3. **Corrupt data is not overwritten at start-up** — nothing writes before the first change. Test in Task 3: "leaves unreadable stored data untouched until the first change".
4. **Partially valid documents** (a waypoint missing `position`, a `nameSource` outside the four values, `stops` not an array) are rejected as a whole, not half-loaded. Tests in Task 2.
5. **Restored ids keep working with editing** (rename, move, remove by id after reload). Covered by the browser test in Task 5 (remove a restored stop after reload).

---

### Task 1: Waypoint ids per page visit

**Files:**
- Modify: `frontend/src/plan/waypoint.ts` (`newId`, drop the counter)
- Test: `frontend/test/plan/waypoint.test.ts`

**Interfaces:**
- Produces: `newId(): string` — `<page stamp>-<counter>`.

- [x] **Step 1: Change the tests.** Replace "hands out distinct ids from a counter" with "hands out ids that share the page stamp and count up": two calls match `/^[0-9a-z]+-\d+$/`, have the same part before the `-`, and the counter of the second is the first's plus 1. Also "starts the ids of every page load with the time of that load" (module loaded twice under fake timers). In "turns a searched place into a waypoint…" and "creates a pending waypoint…", expect `id: expect.any(String)` instead of `/^wp-\d+$/`. (The literal ids `'wp-unknown'`, `'wp-a'` in other tests stay.)
- [x] **Step 2: Run** `npm test -- waypoint` in `frontend/` → the new test fails.
- [x] **Step 3: Implement** a module constant `PAGE_STAMP = Date.now().toString(36)` and `newId()` returning `${PAGE_STAMP}-${counter}`; update its TSDoc (unique, also across page loads).
- [x] **Step 4: Run** `npm test` in `frontend/` → all pass.
- [x] **Step 5: Commit** `feat: waypoint ids unique across page loads`.

### Task 2: Plan format

**Files:**
- Create: `frontend/src/plan/planFormat.ts`
- Test: `frontend/test/plan/planFormat.test.ts`

**Interfaces:**
- Produces:
  - `PLAN_FORMAT_VERSION = 1`
  - `serializePlan(plan: Plan): string` — JSON of `{ version: 1, plan }`.
  - `parsePlan(text: string): Plan | undefined` — the plan, or `undefined` for unreadable or too-new text.

- [x] **Step 1: Write the failing tests** (`describe('planFormat')`):
  - "reads back a serialized plan": a plan with start (from search, with `place`), two stops (one `nameSource: 'rider'`) and destination → `parsePlan(serializePlan(plan))` `toEqual` the plan.
  - "reads back an empty plan": `{ stops: [] }` round-trips; no `start`/`destination` keys in the result.
  - "writes the format version": `JSON.parse(serializePlan({ stops: [] })).version` is `1`.
  - "names a waypoint by its coordinates when its lookup was still running": a stored pending waypoint at `{ latitude: 46.6863, longitude: 7.6617 }` loads with `name: '46.6863, 7.6617'`, `nameSource: 'lookup'`, same id and position.
  - "rejects text that is not JSON": `parsePlan('{')` → `undefined`.
  - "rejects a newer format version": `version: 2` → `undefined`.
  - "rejects a document without version": `{ plan: { stops: [] } }` → `undefined`.
  - "rejects a plan whose stops are not a list": `stops: {}` → `undefined`.
  - "rejects a waypoint without position": → `undefined`.
  - "rejects an unknown name source": `nameSource: 'guess'` → `undefined`.
- [x] **Step 2: Run** `npm test -- planFormat` → fails (module missing).
  - "rejects a waypoint with an empty id or a position that is not a finite number": → `undefined`.
- [x] **Step 3: Implement** `planFormat.ts`. Validation rules: `version` is an integer from 1 to `PLAN_FORMAT_VERSION`; `id` and `name` are non-empty strings; `latitude`/`longitude` are finite numbers; `nameSource` is one of the four values; `stops` is an array. Validate by hand with small type guards (`isWaypoint`, `isPosition`; `place` optional, checked loosely as an object); no schema library. Pending waypoints are mapped with `nameFor(null, position)`. Build the result with `withEnds` so missing ends stay absent.
- [x] **Step 4: Run** `npm test` → all pass.
- [x] **Step 5: Commit** `feat: versioned plan format`.

### Task 3: Plan storage and store with an initial plan

**Files:**
- Create: `frontend/src/plan/planStorage.ts`
- Modify: `frontend/src/plan/planStore.ts` (`createPlanStore(initial?: Plan)`)
- Test: `frontend/test/plan/planStorage.test.ts`, `frontend/test/plan/planStore.test.ts`

**Interfaces:**
- Consumes: `serializePlan`, `parsePlan` (Task 2).
- Produces:
  - `createPlanStore(initial: Plan = { stops: [] }): PlanStore`
  - `PLAN_STORAGE_KEY = 'tourplaner.plan'`
  - `interface PlanStorage { load(): Plan | undefined; keep(store: PlanStore): void }` — `keep` writes the plan on every store change (not immediately).
  - `createPlanStorage(storage: () => Storage): PlanStorage` — the storage is fetched lazily because accessing `window.localStorage` can itself throw.

- [x] **Step 1: Write the failing tests.**
  - planStore: "starts with the given plan": `createPlanStore({ stops: [bern] }).plan().stops` is `[bern]`.
  - planStorage (use jsdom's `localStorage`, cleared in `beforeEach`):
    - "loads nothing when nothing is stored" → `undefined`.
    - "loads the stored plan": after `localStorage.setItem(PLAN_STORAGE_KEY, serializePlan(plan))` → `toEqual(plan)`.
    - "loads nothing from unreadable data" → `undefined`.
    - "stores the plan after every change": `keep(store)`, `store.setEnd('start', bern)` → stored text parses to a plan with start `bern`; then `store.addStop(0, thun)` → stops `[thun]`.
    - "leaves unreadable stored data untouched until the first change": stored `'{'`, `load()` and `keep(store)` → still `'{'`; after `store.setEnd(...)` it is replaced.
    - "works without storage when access throws": `createPlanStorage(() => { throw new Error() })` → `load()` is `undefined`, `keep(store)` and a later change do not throw; likewise a `Storage` whose `setItem` throws (quota).
- [x] **Step 2: Run** `npm test -- planStor` → fails.
- [x] **Step 3: Implement** `createPlanStore(initial)` and `planStorage.ts` (each storage access in its own try/catch).
- [x] **Step 4: Run** `npm test` → all pass.
- [x] **Step 5: Commit** `feat: keep the plan in browser storage`.

### Task 4: Start on the stored tour

**Files:**
- Modify: `frontend/src/map/mapNavigator.ts` (export the tour fit), `frontend/src/map/createMap.ts`, `frontend/src/map/waypointPins.ts`, `frontend/src/main.ts`
- Test: `frontend/test/map/mapNavigator.test.ts`, `frontend/test/map/waypointPins.test.ts`

**Interfaces:**
- Consumes: `createPlanStorage`, `createPlanStore(initial)` (Task 3).
- Produces:
  - `tourFit(positions: Position[]): { bounds: LngLatBoundsLike; fitBoundsOptions: FitBoundsOptions }` in `mapNavigator.ts` — bounds of the positions with `TOUR_PADDING` and `maxZoom: PLACE_ZOOM`; `zoomToTour` uses it.
  - `createMap(container: HTMLElement, tour: Position[] = []): MapLibreMap` — with positions it passes `tourFit(tour)` as the MapLibre `bounds`/`fitBoundsOptions` options instead of `INITIAL_VIEW`.

- [x] **Step 1: Write the failing tests.**
  - mapNavigator: "fits the tour with the margin and the place zoom as limit": `tourFit([zurich, bern])` → bounds `[[7.45, 46.95], [8.54, 47.37]]`, `fitBoundsOptions` `{ padding: { top: 90, right: 100, bottom: 60, left: 60 }, maxZoom: 11 }`. Existing `zoomToTour` tests stay green.
  - mapNavigator: "fits a single position at the place zoom": `tourFit([bern])` → bounds `[[7.45, 46.95], [7.45, 46.95]]`, `maxZoom: 11`.
  - waypointPins: "draws the pins of the initial plan without centring": store created with start (from search), one stop and destination → after `syncWaypointPins`, three pins of the right kinds (stop number 1) and the navigator's `centerOn` not called.
- [x] **Step 2: Run** `npm test -- mapNavigator waypointPins` → fail.
- [x] **Step 3: Implement** `tourFit`, `createMap(container, tour)` and the initial draw: pull the subscriber of `syncWaypointPins` into `draw(plan: Plan, centre: boolean)`, call it once with `store.plan()` and `centre = false`, then subscribe with `centre = true`; update its TSDoc (restored pins leave the map where it is).
- [x] **Step 4: Wire `main.ts`:** `const storage = createPlanStorage(() => window.localStorage)`; `const store = createPlanStore(storage.load())`; `storage.keep(store)`; `createMap(shell.map, waypointsInOrder(store.plan()).map((w) => w.position))`.
- [x] **Step 5: Run** `npm test` and `npm run build` in `frontend/` → pass.
- [x] **Step 6: Commit** `feat: reopen on the stored tour`.

### Task 5: Browser test and documentation

**Files:**
- Create: `backend/src/integration-test/java/ch/tourplaner/PlanStorageIT.java`
- Modify: `backend/src/integration-test/java/ch/tourplaner/MapPage.java`, `backend/src/integration-test/java/ch/tourplaner/WaypointOrderIT.java` (shared `addStop`), `docs/handbook/01-getting-started.md`, `docs/architecture.md`, `docs/glossary.md` (only if a new term is needed), `docs/epics/E2-save-and-load.md`, this plan

**Interfaces:**
- Consumes: `MapPage` helpers (`newContextWithFakeTiles`, `choosePlace`, `pickOption`, `awaitSettled`, `awaitCondition`, `tip`), the fake Nominatim used by `WaypointsIT`.
- Produces (moved into `MapPage`, used by `WaypointsIT`, `WaypointOrderIT` and `PlanStorageIT`): `addStop(String place)`, `field(String label)`, `addStopButtons()` from `WaypointOrderIT`; `insideMap(Locator pin)`, `assertClearOfMapControls(Locator pin, String name)`, `mapCentre()` from `WaypointsIT`.

- [x] **Step 1: Write the browser tests** (set-up as in `WaypointsIT`; each test gets a fresh context, hence empty storage). Move the helpers listed under "Produces" into `MapPage` first and switch the existing tests to them.
  - `reloadRestoresTourAndShowsIt`: choose start Zürich and destination Bern, add the stop Thun; `page.reload()`; the Start, Stop 1 and Destination fields show the names; one start, one stop (number 1) and one destination pin; all three pins inside the map and clear of the map controls; "Back to previous view" is disabled.
  - `restoredStopCanBeRemoved`: same tour, reload, remove the stop with its ✕; reload again → only start and destination remain.
  - `emptyPlanStartsOnEurope`: reload without waypoints → no pins, no "Zoom to whole tour" button.
- [x] **Step 2: Run** `./gradlew build` in `backend/` → all tests pass (they need Task 4; if a test fails, fix the code, not the test).
- [x] **Step 3: Documentation.**
  - Handbook chapter 1: a short paragraph "Your tour is saved automatically in this browser; reopening the tool shows it again." No screenshot.
  - `docs/architecture.md`: extend the `frontend/` line under "Modules" (which already says it owns saving and loading): the plan is kept in browser storage in the versioned plan format.
  - Epic S2.1: `Status: done`.
- [x] **Step 4: Mark this plan `Status: finished`.**
- [x] **Step 5: Commit** `feat: S2.1 browser test and documentation`.

## Outcome

- Final review: one important finding fixed (a stored latitude beyond ±90 would have stopped the map from opening; such documents are now rejected). Longitudes are not range-checked, as the map reports values beyond ±180 on its world copies.
- Deferred minors: duplicate ids in a stored document are accepted; unknown extra waypoint properties are kept; a malformed `place` object is accepted; rename/move after a reload are covered by unit tests only. All need tampered data today; revisit with the import in S2.3.
