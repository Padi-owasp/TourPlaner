# S3.3 Sections Follow Waypoint Changes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Status:** finished

**Goal:** Sections survive waypoint changes: adding a stop splits a leg's sections, removing a stop joins them, swapped neighbours and a new "Turn tour around" button keep legs reversed; and a leg's sections can be reordered by dragging.

**Architecture:** Frontend only, plan format unchanged. Pure functions cut and join section lists (`sectionCut.ts`) and reshape a plan's legs (`legChanges.ts`); the plan store applies them in `addStop`, `remove`, `move` and the new `turnAround` and `moveSection`, before `keepNeighbourLegs` drops what is left over. The waypoint reorder drag logic becomes a generic `enableDragReorder` used by the waypoint rows and by each leg's section list. The waypoint panel gets the "Turn tour around" button.

**Tech Stack:** TypeScript, MapLibre GL, Vitest/jsdom; Playwright for Java in integration tests.

**Spec:** `docs/superpowers/specs/2026-12-06-s3.3-sections-follow-waypoint-changes-design.md`; story S3.3 in `docs/epics/E3-define-leg.md`.

## Global Constraints

- Branch `feature/s3.3-sections-follow-waypoint-changes` (exists, created from `main`). Never commit to `main`.
- Texts, exactly: button `Turn tour around`; section drag handle with accessible name and title `Move <ref> <name>` (just `Move <name>` without ref), showing `⠿` like the waypoint handle.
- A cut is at a route point (vertex) of a section line, never between points. A part with fewer than two points is left out. Ties: the earlier section, then the earlier point, wins.
- Distance for "nearest point": flat projection around the stop (longitude scaled by `cos(latitude)`); no distance limit.
- Joining merges two neighbouring sections when `routeId` is equal and the first line's last point equals the second line's first point (exact coordinates); the merged line drops the duplicated point.
- A reversed leg: `from`/`to` swapped, section list reversed, every line reversed; all other section fields unchanged.
- Moving a waypoint keeps only legs whose waypoints become neighbours in the opposite order (reversed); other broken legs are dropped as before.
- Store operations notify once per change and nobody when nothing changes.
- New legs from a split or join take the place of the replaced leg in `plan.legs`, so add-then-remove gives back the same `legs` array content and order.
- Known limit (design, my call): two touching pieces of the same route applied separately are merged when a stop placed exactly at their seam is removed again.
- Turning around keeps the slot shape: set ends stay set, empty ends stay empty (a tour without destination gets the last stop as start and keeps an empty destination).
- Every drag handle (waypoint and section) has `tabIndex = -1` and carries `data-drag-key`; the panel's empty-stop-field protection (`focusout` check and `closeOnHandle`) uses the selector `[data-drag-key]`, so a press on any handle neither closes the field early nor shifts the list under the pointer.
- Buttons in the panel that may be pressed while the empty stop field is open (`Turn tour around`) keep the focus on `mousedown` (`preventDefault`), like `+ Add stop`.
- No new dependencies. TSDoc on all non-private members; comments only for complicated code. Mark each step `[x]` right after completing it.

## Review Focus

1. **Add a stop, then remove it again**: the leg is exactly the original (same sections, same lines, cut section merged back). Test in Task 3 (`restores the leg when an added stop is removed`).
2. **A stop added at the very start or end of a section** (nearest point is a line end): the section stays whole on one side, no one-point section appears. Test in Task 1 (`keeps a section whole when cut at its end`).
3. **The same route applied twice in a row, not touching** (a gap between them): joining must not merge them. Test in Task 1 (`does not merge pieces that do not touch`).
4. **Turn around a round trip** (start and destination at the same place, different ids) and a tour without destination: all legs kept, reversed; empty end stays empty. Tests in Task 2 (`turns a tour without destination around`) and Task 3 (`turns a round trip around`).
5. **The leg being defined is split, joined or reversed**: the leg mode ends, no section is applied to a leg that no longer exists. Test in Task 3 (`ends the leg mode when its leg is split`).

---

### Task 1: Cut and join section lists

**Files:**
- Create: `frontend/src/plan/sectionCut.ts`
- Test: `frontend/test/plan/sectionCut.test.ts`

**Interfaces:**
- Produces:
  ```ts
  /** The sections before and after a point that cuts a leg. */
  export type CutSections = Readonly<{ before: readonly Section[]; after: readonly Section[] }>;
  /** Cuts the sections at the route point nearest to `at` (see rules); empty input gives two empty lists. */
  export function cutSections(sections: readonly Section[], at: LngLat): CutSections;
  /** Appends `second` to `first`, merging touching pieces of the same route at the seam. */
  export function joinSections(first: readonly Section[], second: readonly Section[]): readonly Section[];
  /** The section running the other way: line reversed. */
  export function reversedSection(section: Section): Section;
  ```

- [x] **Step 1: Write the failing tests**
  - `cuts the nearest section at its nearest point`: sections `[s1, s2, s3]` (`s1`, `s3` on other routes along latitude 46, far from `at`), `s2.line` = `[[8,47],[8.1,47],[8.2,47]]`, `at` = `[8.1, 47.01]` → `before` = `[s1, {...s2, line: [[8,47],[8.1,47]]}]`, `after` = `[{...s2, line: [[8.1,47],[8.2,47]]}, s3]`.
  - `takes the earlier point on a tie`: one section with points `[8,47]`, `[8.2,47]`, `[8.4,47]`, `at` = `[8.1, 47]` (equally near the first two) → cut at `[8,47]`, i.e. section whole in `after`, `before` empty.
  - `keeps a section whole when cut at its end`: `at` nearest to `s2`'s last point → `before` ends with `s2` unchanged (`toBe`), `after` = `[s3]`; nearest its first point → `before` = `[s1]`, `after` starts with `s2`.
  - `prefers the earlier section on a tie`: `s1` ends and `s2` starts at the same point, `at` exactly there → `before` = `[s1]`, `after` = `[s2]`.
  - `cuts however far the point is`: `at` = `[8.1, 48]` (about 110 km north of `s2`'s middle point) → `s2` is cut there, `before`+`after` hold 4 sections.
  - `gives two empty lists without sections`.
  - `joins two lists in order`: `joinSections([a], [b])` → `[a, b]` for different routes.
  - `merges touching pieces of the same route`: join of the `before`/`after` from the first test → equals `[s1, s2, s3]` (`toEqual`).
  - `does not merge pieces that do not touch`: same `routeId`, first ends at `[8.1,47]`, second starts at `[8.2,47]` → two sections.
  - `merges touching pieces applied separately` (pins the known limit): same `routeId`, first ends where second starts → one section.
  - `reverses a section`: line reversed, other fields equal, input unchanged.
- [x] **Step 2: Run** `npm test` in `frontend/` → the new tests fail (module missing).
- [x] **Step 3: Implement** `sectionCut.ts`.
- [x] **Step 4: Run** `npm test` → passes.
- [x] **Step 5: Commit** `feat: cut and join section lists` (include the design doc and this plan file).

### Task 2: Reshape the legs of a plan

**Files:**
- Create: `frontend/src/plan/legChanges.ts`
- Modify: `frontend/src/plan/legs.ts` (`withMovedSection`), `frontend/src/plan/waypointOrder.ts` (`reversedTour`)
- Test: `frontend/test/plan/legChanges.test.ts`, `frontend/test/plan/legs.test.ts`, `frontend/test/plan/waypointOrder.test.ts`

**Interfaces:**
- Consumes: Task 1.
- Produces:
  - `legChanges.ts`:
    - `withSplitLeg(plan: Plan, stopId: string): Plan` — `plan` already holds the stop. If its neighbours in tour order `p` and `n` have a leg `p→n`, replaces it, at its place in `plan.legs`, by `p→stop` (`before`) and `stop→n` (`after`), cut at the stop's position converted to `[longitude, latitude]`. Empty legs are left for `keepNeighbourLegs` to drop. Same plan otherwise.
    - `withJoinedLeg(plan: Plan, id: string): Plan` — `plan` still holds the waypoint. If it has both neighbours `p` and `n` and at least one of `p→id`, `id→n` has sections, replaces those legs by one leg `p→n` with `joinSections(sectionsOf(p,id), sectionsOf(id,n))`, at the place of the first of them in `plan.legs`. Same plan otherwise.
    - `withReversedLegs(plan: Plan): Plan` — every leg whose `to` is directly followed by its `from` in tour order is replaced by its reverse. Same plan if there is none.
  - `legs.ts`: `withMovedSection(plan: Plan, ref: SectionRef, gap: number): Plan` — moves the section in front of the section at `gap` (`gap` = number of sections moves it to the end), same semantics as `moveWaypoint`; same plan for an unknown ref or a move to its own place.
  - `waypointOrder.ts`: `reversedTour(plan: Plan): Plan` — the set waypoints in reverse order distributed into the plan's slots (reuse `distributed`); same plan with fewer than two waypoints. Legs untouched.

- [x] **Step 1: Write the failing tests**
  - `legChanges.test.ts`: `splits the leg at an added stop` (a, b, c, d with stop b just added, legs `[a→c, c→d]`, `a→c` with the three sections of Task 1's first test, b at `[8.1, 47.01]` → legs `[a→b, b→c, c→d]` in this order with the cut lists); `keeps the leg order when joining` (legs `[a→b, b→c, c→d]`, join at b → `[a→c, c→d]`); `leaves a plan without that leg as it is` (`toBe`); `joins the legs of a removed stop` (`a→b` `[x]`, `b→c` `[y]` → added `a→c` `[x, y]`); `joins when only one leg has sections`; `does not join at an end` (id = start → `toBe`); `reverses legs of swapped neighbours` (order b, a; leg `a→b` `[x, y]` → leg `b→a` `[rev(y), rev(x)]`); `keeps other legs as they are` (`toBe` on the untouched leg object).
  - `legs.test.ts`: `moves a section in front of another` (`[x, y, z]`, move index 2 to gap 0 → `[z, x, y]`; index 0 to gap 3 → `[y, z, x]`); `returns the same plan for a move to its own place` (gap = index and gap = index + 1).
  - `waypointOrder.test.ts`: `turns the tour around` (start a, stops b, c, destination d → start d, stops c, b, destination a); `turns a tour without destination around` (start a, stops b, c → start c, stops b, a, no destination); `turns a tour without start around` (stops b, c, destination d → stops d, c, destination b, no start); `returns the same plan with fewer than two waypoints`.
- [x] **Step 2: Run** `npm test` → the new tests fail.
- [x] **Step 3: Implement.**
- [x] **Step 4: Run** `npm test` → passes.
- [x] **Step 5: Commit** `feat: split, join and reverse legs`.

### Task 3: Store operations

**Files:**
- Modify: `frontend/src/plan/planStore.ts`
- Test: `frontend/test/plan/planStore.test.ts`, `frontend/test/route/legMode.test.ts`

**Interfaces:**
- Consumes: Task 2.
- Produces on `PlanStore`:
  - `addStop` applies `withSplitLeg(next, waypoint.id)`; `remove` applies `withJoinedLeg(plan, id)` before `withoutWaypoint`; `move` applies `withReversedLegs` to the moved plan.
  - `turnAround(): void` — `withReversedLegs(reversedTour(plan))`; notifies nobody with fewer than two waypoints.
  - `moveSection(ref: SectionRef, gap: number): void` — via `withMovedSection`.

- [x] **Step 1: Write the failing tests** (in `describe('sections')`):
  - Replace `removes sections when a stop is added in the leg` by `splits the sections when a stop is added in the leg` (leg Zürich→Bern with two sections, stop between them → both new legs hold one each).
  - `restores the leg when an added stop is removed`: start, stop Thun, destination; legs Zürich→Thun (section cut in the middle by the new stop) and Thun→Bern (untouched); add the stop into the first leg, then `remove(stop.id)` → `store.plan().legs` `toEqual` the original legs (content and order).
  - `drops the leg of a removed end`: start a, stop b, destination c, legs a→b and b→c; `remove(a.id)` → only b→c left.
  - Replace `removes sections when the waypoints are reordered` by `reverses the leg when neighbours swap` (`move(zurich.id, 2)` → leg `bern→zurich`, line reversed) and `removes sections when a waypoint moves elsewhere` (with a stop Thun: Zürich→Thun leg, move Zürich to the end → `legs` undefined).
  - `turns the tour around with its legs`: stops and two legs → order reversed, both legs reversed, one notification.
  - `turns a round trip around`: start and destination at the same position, one stop, legs on both → all legs kept, reversed.
  - `ignores turning around with one waypoint without notifying`.
  - `moves a section and notifies once`; `ignores a move to its own place without notifying`.
  - `legMode.test.ts` (the split case is covered by `ends when its leg disappears`): `ends when its leg is joined` (Zürich, Thun, Bern, sections on both legs, mode on Zürich→Thun, `remove(thun.id)`), `ends when its leg is reversed` (mode on Zürich→Bern with a section, `move(zurich.id, 2)`) and `ends when the tour is turned around` (`turnAround()`); each: `state().kind === 'off'` and a following `apply()` adds nothing.
  - Split `describe('sections')` out of `planStore.test.ts` into `frontend/test/plan/planStore.sections.test.ts` when adding these tests (the file is already ~380 lines).
- [x] **Step 2: Run** `npm test` → the new tests fail.
- [x] **Step 3: Implement.**
- [x] **Step 4: Run** `npm test` → passes.
- [x] **Step 5: Commit** `feat: sections follow waypoint changes`.

### Task 4: Reorder sections by dragging

**Files:**
- Rename: `frontend/src/ui/waypointReorder.ts` → `frontend/src/ui/dragReorder.ts`, `frontend/test/ui/waypointReorder.test.ts` → `frontend/test/ui/dragReorder.test.ts`
- Create: `frontend/src/ui/legLists.ts` (the panel's leg-list helpers `legListFor` and `dropEmptyLegLists` move here, keeping `waypointPanel.ts` under 300 lines)
- Modify: `frontend/src/ui/placeSearchField.ts` (handle `dataset.dragKey` instead of `dataset.waypointId`), `frontend/src/ui/legSections.ts`, `frontend/src/ui/waypointPanel.ts`, `frontend/src/style.css` (`.leg-sections { position: relative }`, `.leg-sections__handle`, `.leg-sections__drop-line` positioned absolutely with `pointer-events: none`, like `.waypoint-panel__drop-line`)
- Test: `frontend/test/ui/dragReorder.test.ts`, `frontend/test/ui/legSections.test.ts`, `frontend/test/ui/waypointPanel.test.ts`, `frontend/test/ui/placeSearchField.test.ts`

**Interfaces:**
- Consumes: `PlanStore.moveSection` (Task 3).
- Produces:
  - `dragReorder.ts`: `dropGap` unchanged;
    ```ts
    /** CSS selectors of the drag handles and of the row each handle moves. */
    export type DragParts = Readonly<{ handle: string; row: string }>;
    /** Lets the rider reorder rows by their handle; a drop reports the handle's `data-drag-key` and the gap. */
    export function enableDragReorder(list: HTMLElement, line: HTMLElement, parts: DragParts, onMove: (key: string, gap: number) => void): void;
    ```
    Only visible handles count as rows (as today). Drags starting at a handle of other parts are ignored, so the section lists inside the waypoint list and the waypoint list do not react to each other's drags.
  - `createLegSections(onRemove, onHighlight, onMove: (index: number, gap: number) => void)`: each entry starts with `span.leg-sections__handle` (`draggable`, `tabIndex = -1`, `⠿`, `title`/`aria-label` `Move <label>`, `data-drag-key` = index); a `div.leg-sections__drop-line[hidden]` inside the element; `enableDragReorder(list, dropLine, { handle: '.leg-sections__handle', row: '.leg-sections__entry' }, (key, gap) => { highlight(undefined); onMove(Number(key), gap); })`.
  - Panel: `onMove` → `store.moveSection({ from, to, index }, gap)`; `HANDLE` becomes `[data-drag-key]` (see Global Constraints).

- [x] **Step 1: Write the failing tests**
  - Update existing tests for the new names: `placeSearchField.test.ts` (`dataset.dragKey`, lines ~99/103), `waypointPanel.test.ts` `shownIds` (~417), all `createLegSections` calls in `legSections.test.ts` (shared factory with a third callback).
  - `dragReorder.test.ts`: adapt the existing tests to `enableDragReorder` with the waypoint parts and `data-drag-key`; add `ignores drags of handles of other parts` (a section list nested in the waypoint list: a section drop does not call the waypoint `onMove` after bubbling; a waypoint drag over the section list is not taken by it, i.e. no `preventDefault` there, and still reaches the waypoint list).
  - `legSections.test.ts`: `names the drag handle after the section` (`Move 8 Aare-Route`, `Move Jura-Route`); `moves a dragged entry to the gap it is dropped in` (dispatch `dragstart` on entry 2's handle, `drop` with `clientY` above entry 0 (stub `getBoundingClientRect`) → `onMove(2, 0)` and `onHighlight` last called with `undefined`).
  - `waypointPanel.test.ts`: rewrite `drops the list of a disappeared leg` so the leg disappears by a move elsewhere (Zürich, Thun, Bern with a section on Zürich→Thun; move Zürich to the end), since adding a stop now splits; `keeps an open empty stop field when the focus moves to a section handle` (mirrors the existing waypoint-handle test); `reorders the sections of a leg` (drop entry 1 in gap 0 → the store's leg holds the sections swapped; the list stays expanded); `expands the lists of legs made by a split` (expanded list collapsed by the rider, then `addStop` into the leg → both new lists expanded).
- [x] **Step 2: Run** `npm test` → the new tests fail.
- [x] **Step 3: Implement** (rename with `git mv`; update imports in `waypointPanel.ts`).
- [x] **Step 4: Run** `npm test` → passes.
- [x] **Step 5: Commit** `feat: reorder the sections of a leg`.

### Task 5: Turn tour around button

**Files:**
- Modify: `frontend/src/ui/waypointPanel.ts`, `frontend/src/style.css` (`.turn-around`, styled like `.add-stop`)
- Test: `frontend/test/ui/waypointPanel.test.ts`

**Interfaces:**
- Consumes: `PlanStore.turnAround` (Task 3).
- Produces: `button.add-stop.turn-around` with text `Turn tour around`, appended after the field list in the panel; `hidden` while fewer than two waypoints are set (updated on every redraw); `mousedown` → `preventDefault`; click → `store.turnAround()`.

- [x] **Step 1: Write the failing tests**
  - `offers Turn tour around with two waypoints`: empty plan → button hidden; start set → hidden; destination set → visible; destination removed → hidden.
  - `turns the tour around`: Zürich → Thun → Bern, click → Start field shows Bern, Stop 1 Thun, Destination Zürich.
  - `keeps the focus when Turn tour around is pressed`: `mousedown` event on the button is `defaultPrevented`.
- [x] **Step 2: Run** `npm test` → the new tests fail.
- [x] **Step 3: Implement.**
- [x] **Step 4: Run** `npm test` and `npm run build` in `frontend/` → both pass.
- [x] **Step 5: Commit** `feat: turn the tour around`.

### Task 6: Browser tests

**Files:**
- Modify: `backend/src/integration-test/java/ch/tourplaner/DefineLegIT.java`

**Interfaces:**
- Consumes: the page as built in Tasks 1–5; helpers `editAareRoute(id)`, `button(label)` (leg mode bar only), `map.addStop(place)`, `map.storedPlan()`, `sectionsToggle()`, `sectionsList()`.
- Fake route `details-zurich-bern.json` has about five points: (8.58,47.48), (8.20,47.55), (7.90,47.46), (7.70,47.16), (7.41,46.99). Thun is nearest the last point, so a Thun stop keeps the section whole on Zürich→Thun.
- New helper `String legsJson()` = `page.evaluate("() => JSON.stringify(JSON.parse(localStorage.getItem('tourplaner.plan')).legs)")` (adapt to the stored format), and a panel button lookup via `page.getByRole(BUTTON, name, exact)`.

- [x] **Step 1: Write the tests**
  - Replace `addingAStopRemovesTheSection` by `addingAStopNearTheEndKeepsTheSection`: `editAareRoute(9106)`, Apply, Done; `map.addStop("Thun")` → `#map` has `data-sections="1"` and `legsJson()` holds one leg ending at the Thun stop.
  - `addingAndRemovingAStopOnTheRouteRestoresTheLeg`: `editAareRoute(9114)`, Apply, Done; remember `legsJson()`; add a stop through the map menu at the screen point of (7.70, 47.16) (the route's middle point; `stopInsertionIndex` puts it into the leg) → `data-sections="2"`; remove the stop with its field's exact-named `Remove` button (as `PlanStorageIT` does) → `data-sections="1"` and `legsJson()` equals the remembered value.
  - `turnsTheTourAroundWithItsSections`: `editAareRoute(9111)`, Apply, Done; click the panel button `Turn tour around` → Start field `Bern`, Destination field `Zürich`, `data-sections="1"`, stored plan contains `"legs"`.
  - `reordersSections`: `editAareRoute(9112)`, Apply, `editAareRoute(9113)`, Apply, Done → drag `getByLabel("Move 8 Aare-Route").nth(1)` onto the top half of `.first()` → in the stored plan `relation/9113` comes before `relation/9112`.
  - `reorderingRemovesTheSection` stays (moving a stop elsewhere still drops the leg).
- [x] **Step 2: Run** `./gradlew build` in `backend/` → all tests pass (a failure is a bug in Tasks 1–5, fixed there with a unit test first).
- [x] **Step 3: Commit** `test: sections follow waypoint changes in the browser`.

### Task 7: Handbook and documentation

**Files:**
- Modify: `docs/handbook/02-waypoints.md`, `docs/handbook/04-defining-legs.md`, `docs/architecture.md`, `docs/epics/E3-define-leg.md`, `docs/epics/E4-tour-building.md`, `docs/glossary.md` (only if a term is missing), `docs/superpowers/specs/2026-11-26-tour-planner-design.md` (only if its user flow contradicts)
- Regenerated: `docs/handbook/images/*.png`

- [x] **Step 1:** Handbook chapter 2 "Changing the order": replace "Dragging the start to the bottom … turns the tour around" by a paragraph on **Turn tour around** (reverses all waypoints; the legs' sections are kept, reversed); keep the drag rules correct: swapping two neighbours keeps their leg reversed, other moves that separate a leg's waypoints remove its sections.
- [x] **Step 2:** Handbook chapter 4: "See and remove sections" → "See, reorder and remove sections": drag a section by its handle **⠿** to change the order; the order is the order you ride them. Rewrite "When sections are removed" as "When waypoints change": adding a stop splits the sections (the section passing the stop is cut at its point nearest the stop), removing a stop joins them, turning the tour around or swapping two neighbouring waypoints keeps them reversed; other moves that separate a leg's waypoints remove its sections.
- [x] **Step 3:** `architecture.md` "Defining legs": replace the sentence on dropping sections with the split/join/reverse rules in one or two sentences; mention reordering in the panel paragraph; add `Panel -->|reorder, turn around| Store` to the mermaid diagram (merge with the existing remove arrow).
- [x] **Step 4:** E3: S3.3 gets the criterion "The sections of a leg can be reordered" and `Status: done`; also fix S3.1's last criterion if it now contradicts (moving keeps swapped neighbours' sections reversed). E4: remove S4.4 "Reorder routes" and renumber S4.5 to S4.4 (grep `docs/` for `S4.5` first).
- [x] **Step 5:** Run `./gradlew handbookScreenshots` in `backend/` → images are written; look at `legs-section-list.png` (handles visible) and check that a picture shows the waypoint panel with the `Turn tour around` button (e.g. `waypoints-with-stops.png`); if none frames it, adjust that scenario's framing.
- [x] **Step 6:** Run `./gradlew build` in `backend/` → passes. Set this plan's **Status** to `finished`.
- [x] **Step 7: Commit** `docs: S3.3 handbook and documentation`.
