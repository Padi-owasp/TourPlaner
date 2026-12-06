# S3.2 Several Sections per Leg Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Status:** in progress

**Goal:** The waypoint panel lists each leg's sections in order under the leg's buttons, collapsible per leg; hovering or focusing an entry highlights its section on the map, and `×` removes it.

**Architecture:** Frontend only, plan format unchanged. The plan store gets `removeSection`; a section is addressed by a `SectionRef` (leg ends + index). A new UI component `legSections` renders one leg's toggle row and list; the waypoint panel places one per leg with sections below the leg's gap. The route layers get a highlight source drawn above the applied sections; `main.ts` wires the panel's highlight callback to it.

**Tech Stack:** TypeScript, MapLibre GL, Vitest/jsdom; Playwright for Java in integration tests.

**Spec:** `docs/superpowers/specs/2026-12-06-s3.2-several-sections-per-leg-design.md`; story S3.2 in `docs/epics/E3-define-leg.md`.

## Global Constraints

- Branch `feature/s3.2-several-sections-per-leg`, created from `feature/s3.1-pick-route-section` (S3.1 is not merged yet). Never commit to `main`.
- Texts, exactly: `1 section`, `<n> sections` (n ≥ 2), entry label `<ref> <name>` (just `<name>` without ref), remove button text `×` with accessible name `Remove <ref> <name>`. Toggle arrows `▸` (collapsed) / `▾` (expanded), hidden from assistive technology; the toggle carries `aria-expanded`.
- Lists start collapsed on first render and after a plan load (`ChangeCause` `'load'`); a list expands by itself only when its leg's number of sections grows through an `'edit'` (every `show` remembers the count, also without expanding). Expanded state is never stored.
- While the empty stop field stands between a leg's two waypoints, that leg's list is not shown; it keeps its expanded state and comes back when the field closes.
- No highlight outlives its entry: dropping a leg's list, rebuilding its entries or removing an entry ends the highlight, and a highlight whose section no longer exists is cleared on redraw.
- `LEVEL_COLORS` moves to `frontend/src/plan/section.ts` (next to `ROUTE_LEVELS`) so both `map/` and `ui/` use it: `map/` already imports from `ui/` (icons), so `ui/` must never import from `map/`.
- Highlight: drawn above the applied sections, below the edited route; white casing width 12, line width 8 in the level color. The map container's `data-highlighted` attribute holds the number of highlighted features (`0` or `1`), like `data-sections`.
- No new dependencies. TSDoc on all non-private members; comments only for complicated code. Mark each step `[x]` right after completing it.

## Review Focus

1. **The highlighted section is removed** (pointer still over the place where its entry was): the highlight ends; a `mouseleave` never fires for a removed element. Test in Task 3 (`ends the highlight when an entry is removed`).
2. **A tour is imported or the page reloaded** while lists were expanded: all lists are collapsed and nothing auto-expands, although the legs "appeared". Test in Task 4 (`starts collapsed after a load`).
3. **The same route applied twice to a leg**: removing one entry removes only that one (by index, not by route id). Test in Task 1 (`removes only the section at the index`).
4. **A section is removed while its leg is being defined** (also the last one): the leg mode stays on and an edited section stays. Test in Task 1 (`leg mode stays on when a section of its leg is removed`).
5. **A leg disappears** (stop added in it) while its list is expanded or an entry is hovered, and later gets sections again: the old list is gone, no stale highlight comes back; the new one expands on Apply. Tests in Task 2 (`clears a highlight whose section is gone`) and Task 4 (`drops the list of a disappeared leg`).
6. **An unrelated edit** (name looked up, pin dragged) after a reload or while an entry's `×` has focus: no list expands, the focus and hover stay. Tests in Task 3 (`keeps entries for the same sections`) and Task 4 (`stays collapsed on later edits after a load`).

---

### Task 1: Remove a section from the plan

**Files:**
- Modify: `frontend/src/plan/plan.ts`, `frontend/src/plan/legs.ts`, `frontend/src/plan/planStore.ts`
- Test: `frontend/test/plan/legs.test.ts`, `frontend/test/plan/planStore.test.ts`, `frontend/test/route/legMode.test.ts`

**Interfaces:**
- Produces:
  - `plan.ts`: `export type SectionRef = Readonly<{ from: string; to: string; index: number }>` — the section at `index` of the leg from `from` to `to`. Re-exported from `planStore.ts` next to `Leg`.
  - `legs.ts`: `withoutSection(plan: Plan, ref: SectionRef): Plan` — same plan object if the leg or index does not exist; otherwise the leg without that section (an emptied leg is then dropped by `keepNeighbourLegs`).
  - `PlanStore.removeSection(ref: SectionRef): void` — notifies once as an edit; unknown leg or index notifies nobody.

- [x] **Step 0:** `git switch -c feature/s3.2-several-sections-per-leg` (from `feature/s3.1-pick-route-section`).
- [x] **Step 1: Write the failing tests**
  - `legs.test.ts` `removes only the section at the index`: leg with `[a, a2, b]` where `a2` equals `a` by value → `withoutSection(plan, { from, to, index: 1 })` leaves sections `[a, b]` (check with `toBe` that item 0 is the original `a`).
  - `legs.test.ts` `returns the same plan for an unknown section`: index 5, and unknown `from` → `toBe(plan)`.
  - `planStore.test.ts` (in `describe('sections')`): `removes a section and notifies once`; `removes the leg with its last section` (`store.plan().legs` is `undefined`); `ignores an unknown section without notifying`.
  - `legMode.test.ts` `stays on when a section of its leg is removed`: start the mode, apply one section, start editing a second route, `store.removeSection({ from, to, index: 0 })` → `state().kind` is still `'editing'`. (Passes as soon as `removeSection` exists, since the mode only checks waypoint order; it guards against a regression.)
- [x] **Step 2: Run** `npm test` in `frontend/` → the new tests fail (`withoutSection` / `removeSection` missing).
- [x] **Step 3: Implement** `SectionRef`, `withoutSection`, `removeSection` (via `publish`, which already applies `keepNeighbourLegs`).
- [x] **Step 4: Run** `npm test` → passes.
- [x] **Step 5: Commit** `feat: remove a section from a leg` (include the design doc and this plan file).

### Task 2: Highlighted section on the map

**Files:**
- Modify: `frontend/src/map/routeLayers.ts`, `frontend/src/plan/section.ts` (`LEVEL_COLORS` moves here; `routeLayers.ts` imports it, its `LEVEL_COLORS` test moves to `frontend/test/plan/section.test.ts`)
- Test: `frontend/test/map/routeLayers.test.ts`

**Interfaces:**
- Consumes: `SectionRef` (Task 1).
- Produces:
  - `RouteFeatures` gains `highlight: FeatureCollection<LineString>`.
  - `routeFeatures(plan: Plan, state: LegModeState, highlighted?: SectionRef): RouteFeatures` — `highlight` holds the referenced section's line with its `level`, or nothing if the ref is absent or points nowhere.
  - `syncRouteLayers(...)` returns `{ refresh(): void; highlight(ref: SectionRef | undefined): void }`; `highlight` stores the ref and redraws; a redraw whose stored ref resolves to no section clears the ref, so it cannot come back when a section is later applied at that place. New source `route-highlight`, layers `route-highlight-casing` and `route-highlight` inserted right after `route-sections`. Sets `data-highlighted` on the map container on every redraw.

- [x] **Step 1: Write the failing tests**
  - `routeFeatures` `draws the highlighted section`: `routeFeatures(plan, OFF, { from: zurich.id, to: bern.id, index: 1 }).highlight.features` has one feature with properties `{ level: 'regional' }`.
  - `routeFeatures` `draws no highlight for a ref that points nowhere`: index 7 and no ref → empty.
  - `syncRouteLayers` `highlights and ends the highlight`: store with one section; `layers.highlight({..., index: 0})` → `data.get('route-highlight')!.features` length 1, `container.dataset.highlighted === '1'`; `layers.highlight(undefined)` → 0 and `'0'`.
  - `syncRouteLayers` `clears a highlight whose section is gone`: highlight index 0, then `store.removeSection(...)` → `container.dataset.highlighted === '0'`; then `store.addSection(...)` again → still `'0'`.
  - Update `adds the sources and layers once the map is loaded` to expect `route-highlight` among the sources and the layer ids in order `..., 'route-sections', 'route-highlight-casing', 'route-highlight', 'route-edited', ...`.
- [x] **Step 2: Run** `npm test` → the new tests fail.
- [x] **Step 3: Implement.**
- [x] **Step 4: Run** `npm test` → passes.
- [x] **Step 5: Commit** `feat: highlight a section on the map`.

### Task 3: Section list of one leg

**Files:**
- Create: `frontend/src/ui/legSections.ts`
- Modify: `frontend/src/style.css` (`.leg-sections`, `__toggle`, `__list`, `__entry`, `__dot`, `__remove`; the toggle styled like `.add-stop`)
- Test: `frontend/test/ui/legSections.test.ts`

**Interfaces:**
- Consumes: `Section`, `LEVEL_COLORS` from `plan/section.ts` (Task 2).
- Produces:
  ```ts
  /** One leg's toggle row and list of sections. */
  export type LegSections = {
    element: HTMLElement;
    /**
     * Shows the sections; with `expandIfGrown` the list expands when there are more than shown before.
     * The count is remembered on every call. Entries are rebuilt only when the array is another object.
     */
    show(sections: readonly Section[], expandIfGrown: boolean): void;
  };
  export function createLegSections(
    onRemove: (index: number) => void,
    onHighlight: (index: number | undefined) => void,
  ): LegSections;
  ```
  Starts collapsed with a remembered count of 0. Structure: `div.leg-sections` > `button.leg-sections__toggle[aria-expanded]` + `ol.leg-sections__list[hidden]` > `li.leg-sections__entry` (dot `span.leg-sections__dot` with `style.backgroundColor` = level color, label text, `button.leg-sections__remove`). `mouseenter`/`focusin` on an entry → `onHighlight(index)`; `mouseleave`/`focusout` (focus not moving within the entry) → `onHighlight(undefined)`. Rebuilding entries calls `onHighlight(undefined)` first. `×` → `onHighlight(undefined)`, then focus to the toggle, then `onRemove(index)` (the panel may remove the whole element synchronously; Task 4 then moves the focus on).

- [x] **Step 1: Write the failing tests**
  - `names the number of sections`: 1 → toggle text (without `aria-hidden` parts) `1 section`; 2 → `2 sections`.
  - `starts collapsed and toggles`: list `hidden`, `aria-expanded="false"`, arrow `▸`; click → visible, `"true"`, `▾`; click → hidden again.
  - `lists the sections in order`: labels `8 Aare-Route`, `Jura-Route` (no ref); dot `style.backgroundColor` equals that of a test element given `LEVEL_COLORS[level]` (both normalized by jsdom).
  - `expands when sections grow`: `show([a], true)` → expanded; collapse; `show([a], true)` → stays collapsed; `show([a, b], true)` → expanded; `show([a, b, c], false)` on a collapsed list → stays collapsed; then `show([a, b, c], true)` (same count) → stays collapsed.
  - `highlights on hover and focus`: `mouseenter` entry 1 → `onHighlight(1)`; `mouseleave` → `onHighlight(undefined)`; focus the remove button of entry 0 → `onHighlight(0)`.
  - `keeps entries for the same sections`: focus a remove button, `show(sameArray, true)` → the same button element still has focus and `onHighlight` was not called with `undefined`; `show(newArray, true)` → entries rebuilt and `onHighlight(undefined)` called.
  - `ends the highlight when an entry is removed`: click `Remove 8 Aare-Route` → `onHighlight` last called with `undefined` before `onRemove(0)`; focus is on the toggle.
- [x] **Step 2: Run** `npm test` → the new tests fail.
- [x] **Step 3: Implement** the component and its styles.
- [x] **Step 4: Run** `npm test` → passes.
- [x] **Step 5: Commit** `feat: section list of a leg`.

### Task 4: Section lists in the waypoint panel

**Files:**
- Modify: `frontend/src/ui/waypointPanel.ts`, `frontend/src/main.ts`
- Test: `frontend/test/ui/waypointPanel.test.ts`

**Interfaces:**
- Consumes: Tasks 1–3.
- Produces:
  - `export type LegActions = { define(from: string, to: string): void; highlight(ref: SectionRef | undefined): void }` in `waypointPanel.ts`.
  - `renderWaypointPanel(store, search, legs?: LegActions)` — replaces the `onDefineLeg` parameter; Define leg calls `legs.define`. For each pair of neighbouring set waypoints whose leg has sections, a `LegSections` (kept in a `Map` keyed by `` `${from}>${to}` ``, dropped when the leg has no sections any more) is placed directly after that leg's gap; `onRemove(i)` → `store.removeSection({ from, to, index: i })`, `onHighlight(i)` → `legs.highlight(i === undefined ? undefined : { from, to, index: i })`. Change detection: `redraw(expand = false)`; `store.subscribe((_, cause) => redraw(cause === 'edit'))`; the first render and the empty-stop redraws (`openEmptyStop`, `closeEmptyStop`) use the default `false`. A list is shown only while its leg's two waypoint rows are directly neighbours in the drawn rows (not while the empty stop field stands between them); its `LegSections` is kept, not dropped, while hidden. When a `LegSections` is dropped, the panel calls `legs.highlight(undefined)`. After removing a leg's last section, focus moves to that leg's `Define leg` button. Keep the leg wiring in a small helper (e.g. `legSectionsFor(from, to, plan, expand)`) so `waypointPanel.ts` stays short.
  - `main.ts`: `renderWaypointPanel(store, search, { define: (from, to) => legMode.start(from, to), highlight: (ref) => routeLayers.highlight(ref) })` — `routeLayers` is created after the panel today, the arrow `(ref) => routeLayers.highlight(ref)` still works since it runs only after start-up; keep the append order.

- [x] **Step 1: Write the failing tests** (update the existing `Define leg` tests to pass `{ define: onDefineLeg, highlight }`):
  - `lists the sections of a leg below its buttons`: Zürich → Bern with two sections → one `.leg-sections` right after the gap holding `Define leg`, toggle text `2 sections`.
  - `has no list for a leg without sections`.
  - `expands the list when a section is applied`: `store.addSection(...)` → list visible.
  - `starts collapsed after a load`: `store.load(planWithSections)` → list hidden; also a panel rendered on a store that already holds sections → hidden.
  - `stays collapsed on later edits after a load`: after the load, `store.update(zurich.id, { name: 'Zurich' })` → list still hidden.
  - `hides the list while an empty stop field is open`: expanded list, click `+ Add stop` of that leg → no visible `.leg-sections`; press Escape / blur the field → list back, still expanded.
  - `moves the focus to Define leg after the last section is removed`.
  - `removes a section with ×`: click `Remove 8 Aare-Route` → `store.plan()` leg has one section left; removing the last → no `.leg-sections`.
  - `tells the highlighted section`: `mouseenter` on entry 1 → `highlight` called with `{ from: zurich.id, to: bern.id, index: 1 }`.
  - `drops the list of a disappeared leg`: expanded list with entry hovered, `store.addStop(0, thun)` → no `.leg-sections` and `highlight` last called with `undefined`; `addSection` on Zürich → Thun → its list is expanded.
- [x] **Step 2: Run** `npm test` → the new tests fail.
- [x] **Step 3: Implement** in the panel and wire `main.ts`.
- [x] **Step 4: Run** `npm test` and `npm run build` in `frontend/` → both pass.
- [x] **Step 5: Commit** `feat: section lists in the waypoint panel`.

### Task 5: Browser tests

**Files:**
- Modify: `backend/src/integration-test/java/ch/tourplaner/DefineLegIT.java`

**Interfaces:**
- Consumes: the page as built in Tasks 1–4; existing helpers `editAareRoute(id)`, `button(label)`, `map.storedPlan()`.

- [x] **Step 1: Write the tests** (helper `Locator sectionsToggle()` = `page.locator(".leg-sections__toggle")`):
  - `listsAppliedSectionsCollapsible`: `editAareRoute(9108)`, Apply → toggle has text `1 section`, `aria-expanded="true"`, list contains `8 Aare-Route`; click toggle → list hidden; `page.reload()` → toggle visible, list hidden.
  - `hoverHighlightsTheSection`: `editAareRoute(9109)`, Apply, Done → hover the entry → `#map` has `data-highlighted="1"`; move the mouse to the map title area (outside the panel) → `"0"`.
  - `removesSections`: `editAareRoute(9110)`, Apply, `editAareRoute(9110)`, Apply → toggle `2 sections`, `#map` `data-sections="2"`; click the first `Remove 8 Aare-Route` → `1 section`, `data-sections="1"`; click it again → no toggle, stored plan contains no `"legs"`.
- [x] **Step 2: Run** `./gradlew build` in `backend/` → all tests pass (the browser tests run against the already implemented page; a failure here is a bug in Tasks 1–4, fixed there with a unit test first).
- [x] **Step 3: Commit** `test: section lists in the browser`.

### Task 6: Handbook and documentation

**Files:**
- Modify: `backend/src/integration-test/java/ch/tourplaner/handbook/HandbookScreenshots.java`, `docs/handbook/04-defining-legs.md`, `docs/architecture.md`, `docs/epics/E3-define-leg.md`, `docs/epics/E4-tour-building.md`, `docs/glossary.md` (only if a term is missing), `docs/superpowers/specs/2026-11-26-tour-planner-design.md` (only if its user flow mentions managing sections differently)
- Create: `docs/handbook/images/legs-section-list.png` (generated)

- [ ] **Step 1:** Add `legsSectionList()` to `HandbookScreenshots`: like `legsSectionHandles`, then Apply, Done, hover the first entry, `waitUntilNetworkQuiet()`, `capture("legs-section-list")`.
- [ ] **Step 2:** Handbook chapter 4: new section "See and remove sections" after "Apply, cancel or finish": the row under Define leg with the number of sections, expanding/collapsing (collapsed after opening TourPlaner, expanded when you apply), pointing at an entry highlights the section, `×` removes it at once; screenshot with caption. Adjust the Apply bullet to mention the list.
- [ ] **Step 3:** `architecture.md` "Defining legs": one sentence on the section lists in the panel (remove via the store, highlight via the route layers); add `Panel -->|remove| Store` and `Panel -->|highlight| Layers` to the mermaid diagram.
- [ ] **Step 4:** E3: S3.2 `Status: done`. E4: S4.4 renamed "Reorder routes", criterion "Reorder; the leg is rebuilt" (removing is in S3.2).
- [ ] **Step 5:** Run `./gradlew handbookScreenshots` in `backend/` → `legs-section-list.png` is written; look at it to check the list is expanded and the section highlighted.
- [ ] **Step 6:** Run `./gradlew build` in `backend/` → passes. Set this plan's **Status** to `finished`.
- [ ] **Step 7: Commit** `docs: S3.2 handbook and documentation`.
