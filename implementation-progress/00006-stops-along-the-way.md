# S1.3 Stops Along the Way Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Status:** finished

**Goal:** The rider reorders all set waypoints by dragging a handle in the sidebar (roles follow the order), and removing the start or destination promotes the first or last stop. Round trips are documented, not built.

**Architecture:** Frontend only. Two pure plan functions (move, remove with promotion) in a new `plan/waypointOrder.ts`; the store exposes them. Each search field shows a drag handle while it holds a waypoint; a new `ui/waypointReorder.ts` turns native HTML drag and drop on the list into one `store.move` call. Pins and fields redraw from the store as before (one-way data flow).

**Tech Stack:** unchanged (TypeScript, Vite, Vitest/jsdom, MapLibre; Playwright for Java for browser tests). No new dependency.

**Spec:** `docs/superpowers/specs/2026-11-29-s1.3-stops-along-the-way-design.md`; story S1.3 in `docs/epics/E1-waypoints.md`.

## Global Constraints

- Branch `feature/s1.3-stops-along-the-way` (exists). Never commit to `main`.
- Order rule: the set waypoints in tour order are reordered as one list. If the plan has a start, the first of the list is the start; if it has a destination, the last is the destination; all others are stops in list order. Empty ends stay empty. The number of set waypoints per role does not change through a move.
- Removal rule (`remove(id)`): removing the start makes the first stop the start; removing the destination makes the last stop the destination; with no stops the end becomes empty. Removing a stop is unchanged.
- Moved and promoted waypoints keep their object identity (id, position, name, name source, place unchanged); only role and number change.
- A move to the waypoint's own place changes nothing and notifies nobody.
- The map does not move on a move or a promotion.
- Handle: shown only while the field holds a waypoint (empty fields and the empty stop field have none); a `<span>` with class `place-search__handle`, `draggable="true"`, text `⠿` (`aria-hidden` on the glyph), `title` and `aria-label` `Drag to reorder`, `data-waypoint-id` = id of the shown waypoint; placed in the fieldset directly before `.place-search__row` (left of the input, outside its border). Its CSS needs an own `.place-search__handle[hidden] { display: none }` if it gets a `display` rule.
- Drag uses native HTML drag and drop; `dragstart` sets `dataTransfer.setData('text/plain', id)` and `effectAllowed = 'move'` (tolerate a missing `dataTransfer`). A drop line (`.waypoint-panel__drop-line`) shows the target gap while dragging and disappears on drop or drag end. It lives in the panel, **not** in the field list (`arrange()` removes every list child it did not ask for); the panel gets `position: relative`. No `instanceof DragEvent` (jsdom has none); `dataTransfer` accessed with optional chaining.
- No keyboard alternative, no touch support. Pin dragging on the map keeps its S1.2 meaning.
- Javadoc/TSDoc on all non-private members; comments only for complicated code. Mark each step `[x]` right after completing it.

## Review Focus

1. **Drop where the waypoint already is** (gap just above or below itself) → plan unchanged, no notification, no redraw flicker. Test: `waypointOrder` "returns the same plan for a move to its own place" and `planStore` "notifies nobody for a move to its own place" (Task 1).
2. **A rider-named or pending waypoint is reordered** → keeps its name; a lookup answer that arrives after the move still applies. Tests: `waypointOrder` "keeps the moved waypoints unchanged" (Task 1); `mapEditing` "applies the looked-up name after a reorder" (Task 1).
3. **Removing the start while only the destination is set** (and vice versa) → the other end stays where it is, nothing is promoted. Test: `waypointOrder` "leaves the other end alone when no stop is there" (Task 1).
4. **Starting a drag while an empty "+ Add stop" field is open** → the empty field closes and the drop still lands correctly. Test: `WaypointOrderIT.dragWhileEmptyStopFieldIsOpen` (Task 2).
5. **Dropping above an empty start / below an empty destination** → impossible: the gap is computed only among fields with a visible handle, so the waypoint lands as the first/last stop. Test: `waypointReorder` "only counts fields that hold a waypoint" (Task 3) and `WaypointOrderIT.emptyDestinationStaysEmpty` (Task 2).

---

### Task 1: Order rules in the plan

**Files:**
- Create: `frontend/src/plan/waypointOrder.ts`
- Modify: `frontend/src/plan/planStore.ts`
- Test: create `frontend/test/plan/waypointOrder.test.ts`; extend `frontend/test/plan/{planStore,mapEditing}.test.ts`, `frontend/test/map/waypointPins.test.ts`

**Interfaces:**
- Produces:
  - `moveWaypoint(plan: Plan, id: string, gap: number): Plan` — `gap` counts in `waypointsInOrder(plan)`: the waypoint goes in front of the waypoint at index `gap`, `gap === length` means last. Unknown id, `gap === from` or `gap === from + 1` → the same `plan` object. Roles redistributed per the order rule.
  - `withoutWaypoint(plan: Plan, id: string): Plan` — removal rule; unknown id → same `plan` object.
  - `PlanStore.move(id: string, gap: number): void` — publishes only if the result is a different object.
  - `PlanStore.remove(id)` — now uses `withoutWaypoint` (doc comment updated to the promotion rule).

- [x] **Step 1: Failing tests** — `waypointOrder`, with Zürich (start), Thun, Spiez (stops), Bern (destination):
  - `moveWaypoint(plan, spiez.id, 0)` → start Spiez, stops [Zürich, Thun], destination Bern.
  - `moveWaypoint(plan, zurich.id, 4)` → start Thun, stops [Spiez, Bern], destination Zürich.
  - only start + destination, `moveWaypoint(plan, bern.id, 0)` → start Bern, destination Zürich (tour reversed).
  - no destination, stops [Thun]: `moveWaypoint(plan, zurich.id, 2)` → start Thun, stops [Zürich], no `destination` key.
  - no start, stops [Thun], destination Bern: `moveWaypoint(plan, bern.id, 0)` → no `start` key, stops [Bern], destination Thun.
  - "returns the same plan for a move to its own place": gaps `from` and `from + 1`, and an unknown id → `toBe(plan)`.
  - "keeps the moved waypoints unchanged": every waypoint after the move is `toBe` the one before (a rider-named one included).
  - `withoutWaypoint`: start removed → start Thun, stops [Spiez]; destination removed → destination Spiez, stops [Thun]; stop removed → stops [Spiez]; "leaves the other end alone when no stop is there": start + destination only, remove start → `{ stops: [], destination: bern }`.
  - `planStore`: `move` publishes the reordered plan once; "notifies nobody for a move to its own place"; `remove` of the start promotes the first stop.
  - `mapEditing` (regression guard, passes once `move` exists): "applies the looked-up name after a reorder" — `placeAt('stop', p)` with start + destination set, `store.move(stopId, 0)` before the lookup resolves → the waypoint (now start) gets `near Spiez`.
  - `waypointPins`: "redraws pins as their new kinds after a reorder" — plan start Zürich, stop Thun, destination Bern; move the stop to the top → its pin `setKind({ kind: 'start' })`, old start `setKind({ kind: 'stop', number: 1 })`, no `setPosition`, no `centerOn`.
- [x] **Step 2: Run** `cd frontend && npm test` → new tests FAIL.
- [x] **Step 3: Implement** `waypointOrder.ts` and the store changes.
- [x] **Step 4: Run** `npm test` → PASS; `npm run build` → OK.
- [x] **Step 5: Commit** "Add waypoint order rules".

### Task 2: Browser test for reordering (written first, fails)

**Files:**
- Create: `backend/src/integration-test/java/ch/tourplaner/WaypointOrderIT.java` (setup like `MapEditingIT`: `@WithTestResource(FakeNominatim.class)`, `MapPage.newContextWithFakeTiles`, `map.choosePlace`; no sleeps)

Waypoints by search: Start `Zürich`, Destination `Bern`, stops via `+ Add stop` → `Thun` (Stop 1). Handles are found as `group(label).locator(".place-search__handle")`; drops use `Locator.dragTo(target, new Locator.DragToOptions().setTargetPosition(x, 2))` onto the top edge of the target field (group) — or `setTargetPosition(x, height - 2)` for its bottom edge.

- [x] **Step 1: Write tests**:
  - `dragStopToTop`: drag Thun's handle to the top edge of the `Start` group → `Start` shows `Thun`, `Stop 1` shows `Zürich`, `Destination` shows `Bern`; `.waypoint-pin--stop` has text `1`; `.waypoint-pin--start`, `--stop`, `--destination` each count 1.
  - `dragStartToBottom`: drag Zürich's handle to the bottom edge of `Destination` → `Start` `Thun`, `Stop 1` `Bern`, `Destination` `Zürich`.
  - `emptyDestinationStaysEmpty`: only Start `Zürich` and Stop 1 `Thun` set; `Destination` group has no visible handle; drag Zürich to the bottom edge of `Destination` → `Start` `Thun`, `Stop 1` `Zürich`, `Destination` empty.
  - `removingStartPromotesFirstStop`: click `Remove` in the `Start` group → `Start` shows `Thun`, no field `Stop 1`, `.waypoint-pin--stop` count 0.
  - `dragWhileEmptyStopFieldIsOpen`: click the last `+ Add stop` (opens empty `Stop 2`), then drag Thun to the top edge of `Start` → `Start` `Thun`, `Stop 1` `Zürich`, no field `Stop 2`.
  - `dragWhileEmptyStopFieldIsOpenAbove`: click the first `+ Add stop` (opens an empty `Stop 1` above Thun, which moves down), then drag Thun to the top edge of `Start` → `Start` `Thun`, `Stop 1` `Zürich`, no field `Stop 2`.
- [x] **Step 2: Run** `cd backend && ./gradlew quarkusIntTest --tests '*WaypointOrderIT'` → drag tests FAIL on the missing handle; `removingStartPromotesFirstStop` passes already (Task 1). Record the failures. The build stays red until Task 3.
- [x] **Step 3: Commit** "Add browser test for reordering waypoints".

### Task 3: Drag handle and reordering in the sidebar

**Files:**
- Create: `frontend/src/ui/waypointReorder.ts`
- Modify: `frontend/src/ui/placeSearchField.ts` (handle), `frontend/src/ui/waypointPanel.ts` (wiring), `frontend/src/style.css`
- Test: create `frontend/test/ui/waypointReorder.test.ts`; extend `frontend/test/ui/{placeSearchField,waypointPanel}.test.ts`

**Interfaces:**
- Consumes: `PlanStore.move(id, gap)` (Task 1).
- Produces:
  - `dropGap(rows: readonly { top: number; bottom: number }[], y: number): number` — the gap in front of the first row whose vertical middle lies below `y`; `rows.length` if none.
  - `enableWaypointReorder(list: HTMLElement, line: HTMLElement, onMove: (id: string, gap: number) => void): void` — rows are the `fieldset`s in `list` that contain a `.place-search__handle` without `hidden`, in DOM order; listens on `list` for `dragstart` (from a handle: remember its `data-waypoint-id`, set the data transfer), `dragover` (`preventDefault`, show `line` at the gap from `dropGap(rects, event.clientY)`), `drop` (`preventDefault`; recompute the gap from the drop's own `clientY`; hide the line and forget the id **before** calling `onMove(id, gap)`, because the redraw may detach the dragged field so its `dragend` never reaches `list`), `dragend` (hide the line, forget the id — covers cancelled drags). Events not started from a handle are ignored.
  - `line` is created by the panel as a sibling of `list` (absolutely positioned at the gap's y within the panel); colour from the palette.
- [x] **Step 1: Failing tests** —
  - `dropGap`: rows `[0–40], [50–90], [100–140]`: y 10 → 0, y 30 → 1, y 95 → 2, y 200 → 3, no rows → 0.
  - `waypointReorder` (plain `Event`s with `clientY` defined on them; `getBoundingClientRect` stubbed per fieldset): drag from the third row's handle, `dragover` and `drop` at y 10 → `onMove('wp-c', 0)`; drop line visible during `dragover`; "drop hides the line without a later `dragend`"; `dragstart` + `dragover` + `dragend` (cancelled) → line hidden, no `onMove`; "only counts fields that hold a waypoint" (a fieldset with a hidden handle in the middle is skipped in the gap count); `dragover` without a prior handle `dragstart` does nothing.
  - `placeSearchField`: handle hidden while empty, visible with `data-waypoint-id` of the shown waypoint once set, updated when the slot's waypoint changes; `title` and `aria-label` are `Drag to reorder`.
  - `waypointPanel`: with start, two stops, destination → four visible handles in tour order; empty destination has a hidden handle; the empty stop field has a hidden handle.
- [x] **Step 2: Run** `cd frontend && npm test` → FAIL.
- [x] **Step 3: Implement**; panel creates the line, calls `enableWaypointReorder(list, line, store.move)`; CSS: handle `cursor: grab`, muted colour, its `[hidden]` rule, drop line, panel `position: relative`.
- [x] **Step 4: Run** `npm test` → PASS; `npm run build`; `cd backend && ./gradlew build` → BUILD SUCCESSFUL with `WaypointOrderIT` 6/6, `MapEditingIT`, `WaypointsIT` green; run `WaypointOrderIT` a second time.
- [x] **Step 5: Commit** "Reorder waypoints by dragging".

### Task 4: Handbook and documentation

**Files:**
- Modify: `backend/src/integration-test/java/ch/tourplaner/handbook/HandbookScreenshots.java`, `docs/handbook/02-waypoints.md`, `docs/architecture.md`, `docs/glossary.md`, `docs/epics/E1-waypoints.md`, this plan

- [x] **Step 1: Screenshot scenario** (replaces the spec's "list after reordering" picture: the round trip shows the rider more; the reordered list looks like any list) `waypointsRoundTrip`: Start `Bern`, Destination `Bern`, stops `Thun` and `Biel` (known to the fake Nominatim) via `+ Add stop`, zoom to whole tour → `waypoints-round-trip`.
- [x] **Step 2: Run** `./gradlew handbookScreenshots` → BUILD SUCCESSFUL; inspect the pictures (existing ones now show handles). The pictures showed the handle below its input: a fieldset places absolute children below its legend; fixed (`top: 0`), guarded by `WaypointOrderIT.handleIsLevelWithItsInput`.
- [x] **Step 3: Handbook** chapter 2 — "Changing the order" (drag the ⠿ handle; top = start, bottom = destination; empty start/destination fields stay); removal promotes the first/last stop; "Round trips": choose the same place as start and destination and set stops in between (with the new picture). Rider language only.
- [x] **Step 4: Architecture** — frontend data flow: reorder and removal rules live in the plan; the sidebar only reports a move.
- [x] **Step 5: Glossary** — "Waypoint": replace "In a round trip the destination is the start." by "A round trip uses the same place as start and destination." Add "Round trip" only if the sentence is not enough (keep it short).
- [x] **Step 6: Epic** — S1.3 `Status: done`; criteria: waypoint list (S1.2), reorder by drag (start and destination included), removing an end promotes the neighbouring stop, round trip by choosing the same place as start and destination (no own function).
- [x] **Step 7: Final check** `cd backend && ./gradlew build` → BUILD SUCCESSFUL; set **Status:** finished.
- [x] **Step 8: Commit** "Document reordering waypoints and round trips".
