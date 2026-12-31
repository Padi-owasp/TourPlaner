# S4.1 Sections Meet Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Status:** finished

**Goal:** After every change of a leg by the rider, consecutive sections whose routes cross or touch near their ends are extended or shortened to meet, and the first and last section to touch the leg's waypoints; the adjusted sections are stored.

**Architecture:** Frontend only, plan format unchanged. A pure function `fitLeg` (route/sectionFit.ts) computes the adjusted sections of one leg from its sections, their loaded routes and the two waypoint positions, reusing the route network of the section editor. A leg fitting service (route/legFitting.ts) subscribes to the plan store, finds the legs an edit changed, loads their routes through a browser-side route cache, and writes the result back with a new store method `setSections`. Writing is idempotent: fitting a fitted leg returns the same array, so the store does not notify again.

**Tech Stack:** TypeScript, Vitest/jsdom, `@turf/*` (already used); Playwright for Java in integration tests.

**Spec:** `docs/superpowers/specs/2026-12-23-s4.1-sections-meet-design.md`; story S4.1 in `docs/epics/E4-tour-building.md`.

## Global Constraints

- Branch `feat/s4.1-sections-meet` (exists, created from `docs/e4-stories`). Never commit to `main`.
- Values: `REACH_M = 200` (how far an end may move, straight-line from the current end), `TOUCH_M = CONNECT_TOLERANCE_M` (20, from `routeNetwork.ts`), `MIN_MOVE_M = 1` (an end moving less stays where it is), minimum section length 1 m (as `MIN_SECTION_M` in the section editor; a fit giving less keeps the section unchanged).
- Only neighbours in a leg's list are joined. Waypoints are never moved.
- A section's line after a fit is the shortest way along its route between the new ends (route network `path`), points rounded to 5 decimals exactly like `SectionEditor.section()`.
- Identity: `fitLeg` returns the same array if no section changes; unchanged sections keep their object identity. `setSections` with the same array notifies nobody.
- Fitting runs only after changes with cause `edit`; a `load` only becomes the new baseline.
- A leg whose section is being replaced in the leg mode (`state.replacing` set for that leg) is skipped and remembered; it is fitted when the leg mode no longer replaces a section of it.
- A failed route load leaves the leg unchanged, no hint, no unhandled rejection.
- A leg counts as changed if its leg object differs from the previous plan's or the position of its `from` or `to` waypoint differs (a name-only change is no change).
- A result is written only if the plan still holds the same leg object and the same two waypoint positions as when its fit started, and the leg is not busy at that moment (busy → remembered for `retry`).
- Termination: an end that already touches (within `TOUCH_M`) its partner or waypoint stays; candidates are anchored at the route's vertices, independent of the current end. Together with `MIN_MOVE_M` this makes `fitLeg(fitLeg(x)) === fitLeg(x)`.
- No new dependencies. TSDoc on all non-private members; comments only for complicated code. Mark each step `[x]` right after completing it.

## Review Focus

1. **Two routes sharing the same street for a long stretch** (closer than 20 m all along): one meeting place; the sections meet near their current ends, deterministically. Test in Task 2 (`meets on parallel routes near the current ends`).
2. **A section already meeting its neighbour**: nothing changes, no notification, no endless loop of fits. Tests in Task 2 (`returns the same sections when they already meet`) and Task 3 (`writes once and stops`).
3. **Rider opens ✎ on a leg while its fit is loading, or drags a pin while ✎ is open**: the edit is not dropped by the fit; after the edit the leg is fitted. Tests in Task 3 (`does not write into a leg opened for editing meanwhile`, `fits a skipped leg when the edit ends`).
4. **A second change while routes are still loading**: the older result is discarded, the newer one wins. Test in Task 3 (`discards a result for a leg that changed meanwhile`).
5. **A route with separate pieces** (gaps in the OSM relation): an end never jumps to another piece of the route. Test in Task 2 (`stays on the section's piece of the route`).

---

### Task 1: Store sets a leg's sections; route cache

**Files:**
- Modify: `frontend/src/plan/legs.ts`, `frontend/src/plan/planStore.ts`, `frontend/src/main.ts`
- Create: `frontend/src/route/routeCache.ts`
- Test: `frontend/test/plan/legs.test.ts`, `frontend/test/plan/planStore.sections.test.ts`, `frontend/test/route/routeCache.test.ts`

**Interfaces:**
- Produces:
  - `legs.ts`: `withSections(plan: Plan, from: string, to: string, sections: readonly Section[]): Plan` — same plan if there is no such leg or `sections` is the leg's current array; other legs keep identity.
  - `PlanStore.setSections(from: string, to: string, sections: readonly Section[]): void` — notifies once as `edit`; same array or unknown leg notifies nobody. Must not be used with an empty list (TSDoc says so; an emptied leg would be dropped by `keepNeighbourLegs`).
  - `routeCache.ts`: `cachedRoutes(load: (id: string) => Promise<RouteData>): (id: string) => Promise<RouteData>` — one load per id while it succeeds; concurrent callers get the same pending promise; a load is forgotten only after it has rejected, so the next call loads again.
  - `main.ts`: one `const routes = cachedRoutes(loadRoute)` used by the leg mode's `loadRoute` (and by the fitting in Task 3).

- [x] **Step 0:** Commit the design doc and this plan on the branch.
- [x] **Step 1: Write the failing tests**
  - `legs.test.ts` `sets the sections of a leg` (other legs `toBe` originals); `returns the same plan for an unknown leg or the same sections`.
  - `planStore.sections.test.ts` `sets the sections of a leg and notifies once as an edit`; `ignores setting the same sections or an unknown leg`.
  - `routeCache.test.ts` `loads a route once`; `shares a pending load` (two calls before resolving → `load` called once, same result); `loads again after a failure` (first call rejects, second resolves, `load` called twice); `loads different routes separately`.
- [x] **Step 2: Run** `npm test` in `frontend/` → the new tests fail.
- [x] **Step 3: Implement**; `withSections` gets a small sibling of the private `withLegSections` helper (that one needs a `SectionRef` with an index), sharing the leg lookup.
- [x] **Step 4: Run** `npm test` → passes.
- [x] **Step 5: Commit** `feat: set a leg's sections and cache loaded routes`.

### Task 2: Fit a leg's sections

**Files:**
- Create: `frontend/src/route/sectionFit.ts`, `frontend/src/route/routeSection.ts`
- Modify: `frontend/src/route/sectionEditor.ts` (uses `sectionOn`)
- Test: `frontend/test/route/sectionFit.test.ts`, `frontend/test/route/routeSection.test.ts`, `frontend/test/route/sectionEditor.test.ts` (must still pass unchanged)

**Interfaces:**
- Consumes: `createRouteNetwork`, `CONNECT_TOLERANCE_M`, `RoutePoint` (routeNetwork.ts); `metres`, `onSegment` (segmentGrid.ts); test helpers `at`, `position`, `metres` in `frontend/test/route/geometry.ts`.
- Produces:
  - `routeSection.ts`: `export function sectionOn(route: RouteData, line: readonly LngLat[]): Section` — route fields plus the line rounded to 5 decimals; `SectionEditor.section()` uses it (so `sectionFit` does not depend on the editor).
  - `sectionFit.ts`:
    ```ts
    /** Straight-line distance in metres an end may move to meet a neighbour or a waypoint. */
    export const REACH_M = 200;
    /**
     * Returns the leg's sections with consecutive sections meeting where their routes cross or touch near
     * their ends, and the first and last section touching the leg's waypoints `from` and `to`. Sections
     * whose route is missing from `routes` stay as they are. Returns the same array if nothing changes.
     */
    export function fitLeg(
      sections: readonly Section[],
      routes: ReadonlyMap<string, RouteData>,
      from: Position,
      to: Position,
    ): readonly Section[];
    ```
  - Algorithm (each end moves by exactly one rule, so the order does not matter):
    - Per section: network of its route; its piece = the part of its snapped first point. Lines of the piece: for each line with at least 2 points, `partOf({ line: l, segment: 0, fraction: 0, at: line[0] })` equals the piece.
    - Candidates of an end `E`: the end's own snapped point plus points along the piece's lines at fixed 5 m steps from each segment's first vertex (anchored at the vertices, not at `E`), within `REACH_M` of `E`; only segments coming within `REACH_M` of `E` are sampled.
    - Between section `i` end and section `i+1` start: if the two ends are already within `TOUCH_M`, both stay. Otherwise take the candidate pairs `(p, q)` with `metres(p, q) <= TOUCH_M`; group them into meeting places (runs of pairs that are neighbours along both routes, i.e. consecutive samples). In each place choose the pair with the smallest `metres(p, q)`, ties broken by the smaller movement. Among places the one with the smallest movement `metres(p, endI) + metres(q, startI1)` wins; remaining ties: smaller `metres(p, endI)`, then earlier along route `i`. None → both ends stay.
    - First section start / last section end: stays if already within `TOUCH_M` of the waypoint; else the candidate nearest to the waypoint if within `TOUCH_M` (tie: nearer to the current end); none → stays.
    - New ends moving less than `MIN_MOVE_M` stay. No turning around, with `d(x, y)` = length of `network.path(x, y)` and 1 m tolerance: a move of an end from `old` to `new` is rejected if the section's other (old) end lies on the way between them, `d(old, new) ≈ d(old, other) + d(other, new)`; if both ends move and the new start lies beyond the new end, `d(oldStart, newStart) > d(oldStart, newEnd)`, both moves are rejected. A rejected move keeps that end; its partner still moves.
    - A section with a moved end gets `sectionOn(route, network.path(snap(start, piece), snap(end, piece)))`; a line shorter than 1 m (summed segment length) keeps the section unchanged, its partner still moves.

- [x] **Step 1: Write the failing tests** (`sectionFit.test.ts`; route A: line `at(0,0)`–`at(1000,0)`; route B: line `at(600,-500)`–`at(600,500)`; points compared with a tolerance of 5 m via `metres`)
  - `meets where the routes cross`: a = A 100→500, b = B (600,100)→(600,500), waypoints far off (y = 1000) → a ends near `at(600,0)`, b starts near `at(600,0)`, a's start and b's end unchanged (not at the least-movement pair ~(586,0)/(600,14)).
  - `shortens a section running past the crossing`: a = A 100→700 → a ends near `at(600,0)`.
  - `leaves sections apart that do not meet within reach`: a = A 100→300 → result `toBe` the input array.
  - `meets on parallel routes near the current ends`: route C: `at(400,15)`–`at(1000,15)`; a = A 100→500, b = C 600→900 → `metres(a.end, b.start) <= 20`, a's end x between 400 and 600 (not near 1000); fitting the same input twice gives equal lines (deterministic).
  - `meets sections of the same route`: a = A 100→500, b = A 650→900 → a ends and b starts at the same point (±1 m) between 500 and 650; overlap a = A 100→700, b = A 500→900 → a keeps its end 700, b starts at 700 (±1 m).
  - `fits a single section to both waypoints`: from = `position(50,10)`, to = `position(950,-10)`, a = A 100→900 → starts near `at(50,0)`, ends near `at(950,0)`.
  - `never turns a section around`: a = A 400→450 (50 m), b on route B' `at(300,-500)`–`at(300,500)` from (300,100)→(300,500) (crossing 100 m behind a's start) → a keeps running eastwards: `a.line[0]` x < `a.line.at(-1)` x; a's end unchanged.
  - `touches the start waypoint`: from = `position(50,10)`, a = A 100→500 → a starts near `at(50,0)`; from = `position(50,40)` → a's start unchanged. Same for the last section's end and `to`.
  - `returns the same sections when they already meet`: fitting the result of `meets where the routes cross` again returns that array (`toBe`).
  - `joins only neighbours`: three sections where the 1st and 3rd cross and the 2nd is far from both → result `toBe` input.
  - `keeps sections without a loaded route`: b's route missing from the map → result `toBe` input.
  - `stays on the section's piece of the route`: route D with two lines `at(0,0)`–`at(500,0)` and `at(520,300)`–`at(520,-300)` (not connected, > 20 m apart); a on D's first line 100→450, b = B (600,100)→(600,500) → a is never moved onto D's second line (a's end y = 0 ± 5 m).
  - `keeps unchanged sections as they are`: with three sections where only 1 and 2 meet, section 3 `toBe` the original.
- [x] **Step 2: Run** `npm test` → the new tests fail.
- [x] **Step 3: Implement** `sectionOn` (move from the editor; `routeSection.test.ts` `rounds the line and copies the route fields`, `leaves out a missing ref`) and `fitLeg`. Keep `sectionFit.ts` below about 150 lines; private helpers for candidates, pair search and waypoint search.
- [x] **Step 4: Run** `npm test` and `npx tsc --noEmit` → pass.
- [x] **Step 5: Commit** `feat: fit the sections of a leg to their neighbours and waypoints`.

### Task 3: Fit legs after every edit

**Files:**
- Create: `frontend/src/route/legFitting.ts`
- Modify: `frontend/src/main.ts`
- Test: `frontend/test/route/legFitting.test.ts`

**Interfaces:**
- Consumes: `fitLeg` (Task 2), `PlanStore.setSections` and `cachedRoutes` (Task 1), `LegMode.state()` / `subscribe` (existing).
- Produces:
  ```ts
  /** What the leg fitting needs from outside. */
  export type LegFittingSteps = Readonly<{
    /** Loads a route with its way. */
    loadRoute(id: string): Promise<RouteData>;
    /** Whether a section of the leg is open for editing, so the leg must not change now. */
    busy(from: string, to: string): boolean;
  }>;
  /** Fits legs after the rider changed them. */
  export interface LegFitting {
    /** Fits the legs skipped while they were busy and no longer are. */
    retry(): void;
  }
  /** Starts fitting the legs of the store after every edit. */
  export function startLegFitting(store: PlanStore, steps: LegFittingSteps): LegFitting;
  ```
  - Changed legs and the write condition per Global Constraints.
  - Per changed leg: busy → remember it; else load all its routes (distinct ids), then, if the plan still holds the same leg object and waypoint positions and the leg is not busy now, `store.setSections(from, to, fitLeg(...))` (no call if `fitLeg` returned the leg's own array); busy now → remember it.
  - `retry()` works on the current plan: drops remembered legs that no longer exist, fits those no longer busy. Note: `LegMode.apply()` of a replacement switches state before it calls `replaceSection`, so `retry` first fits the old sections; that result is discarded because the leg object changes, and the `replaceSection` notification starts the real fit. Every way out of an edit goes through a leg mode state change, so retrying on each is enough.
  - `main.ts`: `const fitting = startLegFitting(store, { loadRoute: routes, busy: (from, to) => { const s = legMode.state(); return (s.kind === 'loading' || s.kind === 'editing') && !!s.replacing && s.from === from && s.to === to; } });` and `legMode.subscribe(() => fitting.retry());`.

- [x] **Step 1: Write the failing tests** (real `createPlanStore`, fake `loadRoute` returning routes A and B from Task 2's tests, `await` a flush of promises after each change)
  - `fits a leg after a section is added`: add a (A 100→500) and b (B (600,100)→(600,500)) → the stored a ends near `at(600,0)`.
  - `fits the legs of a moved waypoint`: one section A 100→500, start waypoint moved to `position(50,10)` via `store.update` → the section starts near `at(50,0)`.
  - `does not fit a loaded plan`: `store.load(plan with a and b)` → plan unchanged, `loadRoute` not called.
  - `writes once and stops`: count notifications after adding b → exactly two (the add and the fit). Uses the uncached fake, so the re-fit after the write loads again: `loadRoute` calls per route id at most twice.
  - `does not write into a leg opened for editing meanwhile`: deferred `loadRoute`; add b; `busy` becomes true before resolving → no `setSections`; `busy` false, `retry()` → fitted.
  - `ignores a name-only change`: `store.update(id, { name: 'x' })` → `loadRoute` not called.
  - `discards a result for a leg that changed meanwhile`: deferred `loadRoute`; add b, then remove a before resolving → after resolving, the leg holds exactly `[b]` (possibly fitted by its own run), never the stale fit of a.
  - `skips a busy leg`: `busy` returns true → no `setSections`; then `busy` returns false and `retry()` → fitted.
  - `fits a skipped leg when the edit ends`: busy, `store.update` a waypoint, not fitted; busy false, `retry()` → fitted.
  - `leaves a leg as it is when a route cannot be loaded`: `loadRoute` rejects → plan unchanged, no unhandled rejection (vitest fails on those).
- [x] **Step 2: Run** `npm test` → the new tests fail.
- [x] **Step 3: Implement**; wire it in `main.ts`.
- [x] **Step 4: Run** `npm test` and `npm run build` in `frontend/` → pass.
- [x] **Step 5: Commit** `feat: fit legs after every edit`.

### Task 4: Browser tests

**Files:**
- Modify: `backend/src/integration-test/java/ch/tourplaner/DefineLegIT.java`

**Interfaces:**
- Consumes: the page as built in Tasks 1–3; helpers `editAareRoute(id)`, `button(label)`, `handles()`, `centre(...)`, `MapPage.tip(...)`, the drag in `dragsAHandleAlongTheRoute`.

- [x] **Step 1: Run** `./gradlew build` in `backend/` first. Tests that may break:
  - `dragsAHandleAlongTheRoute`, `adjustsAnAppliedSection`: the end may be pulled back to the pin if the route passes within 20 m of it and the drag stays within 200 m; if so, drag further (more than 200 m at the test zoom) so they still test what their names say.
  - `addingAndRemovingAStopOnTheRouteRestoresTheLeg` (and other tests reading `legsJson()` after a change): the fit runs asynchronously after the change; wait until the stored legs stop changing (poll `legsJson()` until two reads ~200 ms apart are equal) before reading `before`/`after`. Add that wait as a helper `settledLegsJson()`.
- [x] **Step 2: Write the test** `sectionsOfTheSameRouteMeet`: `editAareRoute(9130)`; drag the end handle towards the start pin so the section ends roughly in the middle; Apply; click the route again (still in the leg mode) and drag the *start* handle towards the destination so that it starts 50–150 m after the first section's end (check the distance from the stored plan, adjust the pixel distance to the map scale); Apply → wait until the stored plan's `legs[0].sections[0].line.at(-1)` and `legs[0].sections[1].line[0]` are less than 20 m apart (compute the distance in the page with the haversine formula or by comparing degrees at Swiss latitudes: 20 m ≈ 0.00018° latitude, 0.00026° longitude).
- [x] **Step 3: Run** `./gradlew build` in `backend/` → all tests pass (a failure is a bug in Tasks 1–3, fixed there with a unit test first).
- [x] **Step 4: Commit** `test: sections meet in the browser`.

### Task 5: Handbook and documentation

**Files:**
- Modify: `docs/handbook/04-defining-legs.md`, `docs/architecture.md`, `docs/epics/E4-tour-building.md`; screenshots in `docs/handbook/images` (regenerated)

- [x] **Step 1:** Handbook chapter 4: a short section "Sections meet by themselves" after "Adjust a section": where two sections in a row cross or touch close to their ends, both are extended or shortened to meet; the first and last section reach the leg's start and end if their route passes close by; ✎ then shows the new ends; anything left apart stays a gap. No picture needed.
- [x] **Step 2:** `architecture.md` "Defining legs": one paragraph: after every edit, a leg fitting loads the routes of the changed legs (cached in the browser) and lets neighbouring sections meet and the outer sections reach the waypoints, using the route network; it writes the result back to the plan store; a loaded tour stays as saved and a leg being edited waits until the edit ends. Add `Store -->|changed legs| Fitting[Leg fitting]` and `Fitting -->|fitted sections| Store` to the mermaid diagram.
- [x] **Step 3:** E4: S4.1 `Status: done`. Glossary: check **Section** and **Gap** still match (no change expected).
- [x] **Step 4:** Run `./gradlew handbookScreenshots` in `backend/`; look at the leg pictures (sections may now start at the pins) and that they still show what the text says.
- [x] **Step 5:** Run `./gradlew build` in `backend/` → passes. Set this plan's **Status** to `finished`.
- [x] **Step 6: Commit** `docs: S4.1 handbook and documentation`.

---

## Changes against the plan

- Two neighbours move only if both can: the partner of a rejected move stays too, as the spec asks ("where nothing meets, the sections stay unchanged").
- An end moves only along its section's line, so it never jumps to a parallel strand or the other side of a ring. This replaces the plan's turning-around checks.
- `fitLeg` moves the ends in up to 5 rounds, since one move can free another; the leg fitting ignores its own write.
- Points at most 18 m apart are chosen to meet, so that they still touch (20 m) after rounding.
- A section more than 20 m off its loaded route stays as it is.
- The section list keeps the focus on `✎` or `×` when a fit rebuilds it.
- The browser test stores a section with a 100 m gap and turns the tour around; such a gap cannot be dragged at the zoom of the whole tour.
- Snapped points lie on the straight line of a segment instead of the great circle, which differ by many metres on very long segments; two Turf packages are no longer needed.
