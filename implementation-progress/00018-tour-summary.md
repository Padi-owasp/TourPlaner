# S4.3 Tour Summary Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Status:** in progress

**Goal:** The rider sees the distance of each leg, the total, and the shares of official routes, calculated ways and stretches not routed yet.

**Architecture:** A pure function measures the lines of the plan in the browser. The waypoint panel shows the leg distances, a new summary below it the totals; both redraw when the plan changes. The backend and the plan format stay as they are.

**Tech Stack:** TypeScript, Vitest/jsdom, Turf distance (already used through `metres`); Playwright for Java and WireMock in integration tests. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-31-s4.3-tour-summary-design.md`; story S4.3 in `docs/epics/E4-tour-building.md`.

## Global Constraints

- Branch `feat/s4.3-tour-summary` (exists, from `main`). Never commit to `main`.
- A gap without a way counts with its straight line. Stretches of up to `TOUCH_M` (20 m) count as official route.
- Whole kilometres; one decimal below 10 km. Percentages are whole and add up to 100.
- Texts, exact: `Total`, `Official routes`, `Calculated ways`, `Not routed yet`, `at least 173 km`, `≥ 31 km`, `128 km · 74 %`.
- "Calculated ways" and "Not routed yet" appear only with a distance above 0; "Official routes" always.
- Nothing about distances is saved.
- Browser integration tests run in one process. No test calls a public service, except `handbookScreenshots`.

## Review Focus

- A way arrives while the keyboard focus is on "Define leg" or a search field: the focus stays (Task 3).
- A distance just below a rounding limit, such as 9.96 km: "10 km", not "10.0 km" (Task 2).
- Start and destination at the same place without a stop: "0 km" and no percentages, never "NaN %" (Task 2).
- A leg of more than 1000 km without a way: "≥ 1334 km" stays inside the panel, on one line with "Define leg" (Task 4).
- An empty stop field is open in a leg: the row shows no distance, the summary stays (Task 3).

---

### Task 1: Measure the tour

**Files:**
- Create: `frontend/src/route/tourDistance.ts`
- Modify: `frontend/src/route/gaps.ts` (export `stretchesOf`)
- Test: `frontend/test/route/tourDistance.test.ts`

**Interfaces:**
- Consumes: `stretchesOf(plan): Gap[]`, `fillOf(plan, gap)`, `sectionsOf`, `waypointsInOrder`, `metres`, `TOUCH_M`.
- Produces:
  ```ts
  /** Metres ridden on each kind of line. */
  export type Distance = Readonly<{ official: number; calculated: number; unrouted: number }>;
  export type LegDistance = Distance & Readonly<{ from: string; to: string }>;
  /** Legs in tour order; empty with fewer than two waypoints. */
  export function legDistances(plan: Plan): LegDistance[];
  export function sumOf(distances: readonly Distance[]): Distance;
  export function lengthOf(distance: Distance): number;
  ```

- [x] **Step 1:** Write the failing tests, with `at`, `position` and `length` of `test/route/geometry.ts` (values rounded to metres):
  - `measures a leg without sections as unrouted`: waypoints 1000 m apart → `{ official: 0, calculated: 0, unrouted: 1000 }`
  - `measures a filled gap along its way`: a fill with a detour → `calculated` equals `length(fill)`, `unrouted` 0
  - `adds up sections, ways and open gaps`: waypoints at 0 and 2000 m, sections 100–500 and 700–1800, a straight fill for 0–100 → `{ official: 1500, calculated: 100, unrouted: 400 }`
  - `counts a stretch of up to 20 m as official`: sections 0–500 and 515–2000 → `{ official: 2000, calculated: 0, unrouted: 0 }`
  - `gives one entry per leg in tour order`: one stop → the ids of both legs in `from`/`to`; `sumOf` of both equals the sum per kind
  - `has no legs with fewer than two waypoints` → `[]`; `sumOf([])` is all 0
- [x] **Step 2:** Run `npx vitest run test/route/tourDistance.test.ts` in `frontend/` → FAIL, module missing.
- [x] **Step 3:** Implement the functions with the signatures above.
- [x] **Step 4:** Run `npx vitest run test/route` → PASS.
- [x] **Step 5: Commit** `feat: measure the legs of a tour`.

### Task 2: Summary below the waypoints

**Files:**
- Create: `frontend/src/ui/distanceText.ts`, `frontend/src/ui/tourSummary.ts`
- Modify: `frontend/src/main.ts`, `frontend/src/style.css`
- Test: `frontend/test/ui/distanceText.test.ts`, `frontend/test/ui/tourSummary.test.ts`

**Interfaces:**
- Consumes: Task 1.
- Produces:
  ```ts
  export function kilometres(metres: number): string;              // "142 km"
  export function percentages(values: readonly number[]): number[]; // whole, sum 100; all 0 if the sum is 0
  /** Hidden with fewer than two waypoints. */
  export function createTourSummary(): { element: HTMLElement; show(plan: Plan): void };
  ```

- [x] **Step 1:** Write the failing tests.
  - `kilometres`: `0` → `0 km`; `40` → `0 km`; `4_240` → `4.2 km`; `9_940` → `9.9 km`; `9_960` → `10 km`; `142_400` → `142 km`; `1_334_000` → `1334 km`
  - `percentages`: `[1, 1, 1]` → `[34, 33, 33]`; `[128, 14, 31]` → `[74, 8, 18]`; `[5, 0, 0]` → `[100, 0, 0]`; `[0, 0, 0]` → `[0, 0, 0]`
  - `tourSummary` (real plans, rows read as term and value): `is hidden with fewer than two waypoints`; `shows total and shares`; `says at least while a gap has no way` (`Total` starts with `at least`, row `Not routed yet` present); `leaves out kinds the tour does not have` (official only → rows `Total` and `Official routes`, value ends with `100 %`); `shows official routes with 0 km` (`0 km · 0 %`); `shows no percentages for a tour without length` (same place twice → `Total` `0 km`, `Official routes` `0 km`)
- [x] **Step 2:** Run `npx vitest run test/ui/distanceText.test.ts test/ui/tourSummary.test.ts` → FAIL, modules missing.
- [x] **Step 3:** Implement. `percentages` rounds down and gives the missing points to the largest remainders, the first one on a tie. The summary is a `section` with class `tour-summary` and `aria-label` "Tour summary" holding a `dl`; it is not a live region, so that arriving ways are not read out.
- [x] **Step 4:** In `main.ts` append it after the waypoint panel, show the plan once and on every change of the store. Style: values right-aligned, a thin line above, text size as the section lists.
- [x] **Step 5:** Run `npm test` and `npx tsc --noEmit` → PASS.
- [x] **Step 6: Commit** `feat: show the distance and shares of the tour`.

### Task 3: Distance of each leg

**Files:**
- Modify: `frontend/src/ui/waypointPanel.ts` (`gapBefore`, `createGap`), `frontend/src/style.css`
- Test: `frontend/test/ui/waypointPanel.test.ts`

**Interfaces:**
- Consumes: `legDistances`, `lengthOf`, `kilometres`.
- Produces: `.leg-distance` in the row `.waypoint-panel__gap` between two set waypoints, after "Define leg".

- [x] **Step 1:** Write the failing tests (`describe('renderWaypointPanel leg distance')`):
  - `shows the distance between two set waypoints`: with a fill, the row shows `kilometres` of its length and has no tooltip
  - `marks a leg with an open gap`: visible text `≥ 95 km` style, tooltip and accessible name `at least 95 km`
  - `updates when a way arrives`: `store.setFills` → the `≥` is gone
  - `shows no distance next to an empty stop field`
  - `keeps the focus on Define leg when a way arrives`: focus the button, `store.setFills` → `document.activeElement` is still the button. (Each redraw appends the button again, which takes the focus out of it.)
- [x] **Step 2:** Run `npx vitest run test/ui/waypointPanel.test.ts` → the new tests FAIL.
- [x] **Step 3:** Implement. Measure the plan once per redraw. Place the row's children with the existing `arrange`, so nodes in place are not moved. The visible text is `aria-hidden`; a visually hidden text carries "at least …" (new utility class `visually-hidden`).
- [x] **Step 4:** Style: `margin-left: auto`, `white-space: nowrap`, text size of `.add-stop`, normal weight.
- [x] **Step 5:** Run `npm test` and `npx tsc --noEmit` → PASS.
- [x] **Step 6: Commit** `feat: show the distance of each leg`.

### Task 4: In the browser

**Files:**
- Create: `backend/src/integration-test/java/ch/tourplaner/TourSummaryIT.java`

**Interfaces:**
- Consumes: `MapPage.newContextWithRouting`, `MapPage.choosePlace`, `FakeNominatim`, `FakeBRouter` (`reset`, `busy`, `noPath`), set up as in `RideableLegIT`.

Each test chooses a tour, then moves its waypoints in `localStorage` onto the meridian 8.0° E and reloads, so that lengths are known (0.1° of latitude = 11.12 km). Each test uses latitudes of its own, because the application keeps calculated ways.

- [x] **Step 1:** Write the tests:
  - `showsDistancesAndShares`: waypoints at 47.0 and 47.3, a section 47.1–47.2 → leg `33 km`, `Total` `33 km`, `Official routes` `11 km · 33 %`, `Calculated ways` `22 km · 67 %`, no `Not routed yet`; the same after another reload
  - `saysAtLeastUntilTheWayIsFound`: BRouter busy, waypoints at 46.0 and 46.3 → leg `≥ 33 km`, `Total` `at least 33 km`, `Not routed yet` `33 km · 100 %`; after `FakeBRouter.reset` the leg becomes `33 km` and `Not routed yet` disappears (wait up to 40 s, the page pauses up to 8 s between attempts)
  - `aLongLegFitsIntoItsRow`: `noPath`, waypoints at 40.0 and 52.0 → `≥ 1334 km`; its box ends within the panel and overlaps vertically with "Define leg"
- [x] **Step 2:** Run `./gradlew quarkusIntTest --tests '*TourSummaryIT' -Dquarkus.quinoa.run-tests=false` in `backend/` → PASS; a failure is a bug in Tasks 1–3 and fixed there, with a unit test first.
- [x] **Step 3: Commit** `test: tour summary in the browser`.

### Task 5: Handbook and documentation

**Files:**
- Modify: `docs/handbook/04-defining-legs.md`, `docs/handbook/02-waypoints.md`, `docs/handbook/images/*.png`, `docs/architecture.md`, `docs/glossary.md`, `docs/epics/E4-tour-building.md`, this plan

- [x] **Step 1:** Handbook chapter 4, new section "See how long the tour is" after "Gaps are filled for you": the distance beside **Define leg**, the summary below the list, what "≥" and "at least" mean, that climbs are not included. It refers to the picture of the filled gaps, which shows both. Chapter 2, "Choosing a start and a destination": one sentence that the distance appears, with a link.
- [x] **Step 2:** `architecture.md`, "Frontend data flow": distances are measured from the plan's lines on every change and never saved; the diagram gets the summary. Glossary: **Tour summary** ("Distance of the whole tour and its shares of official routes and calculated ways."). E4: S4.3 `Status: done`.
- [ ] **Step 3:** Run `./gradlew handbookScreenshots` and look at every changed picture.
- [ ] **Step 4:** Run `./gradlew build` in `backend/` → passes. Set **Status** to `finished`.
- [ ] **Step 5: Commit** `docs: S4.3 handbook and documentation`.
