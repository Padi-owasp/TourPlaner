# S3.4 Adjust a Section Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Status:** finished

**Goal:** An edit button on each entry of a leg's section list reopens that section in the section editor (route reloaded, handles at its ends); Apply replaces it in place, Cancel/Escape keeps it.

**Architecture:** Frontend only, plan format unchanged. The plan store gets `replaceSection`. The leg mode gets `edit(ref)`: it loads the section's route like a route click and opens the existing section editor; its `loading`/`editing` states carry an optional `replacing` record (index, original section, where to return). The leg mode bar and route layers read `replacing` for title and for hiding the original section. The section list gets an edit button, wired through `LegActions.edit` to the leg mode in `main.ts`.

**Tech Stack:** TypeScript, MapLibre GL, Vitest/jsdom; Playwright for Java in integration tests.

**Spec:** `docs/superpowers/specs/2026-12-06-s3.4-adjust-a-section-design.md`; story S3.4 in `docs/epics/E3-define-leg.md`.

## Global Constraints

- Branch `feature/s3.4-adjust-a-section` (exists, created from `feature/s3.3-sections-follow-waypoint-changes`, which is not merged yet). Never commit to `main`.
- Texts, exactly: edit button text `✎`, accessible name and title `Edit <ref> <name>` (just `Edit <name>` without ref); bar title `Edit section <ref> <name>` (just `Edit section <name>`); bar detail `Loading <name>…` while loading, `Drag the handles to change the start and end.` while editing; hint on failure `Routes are unavailable right now.` (existing).
- While a section is being replaced (states `loading` and `editing` with `replacing`), the original section is drawn neither as applied section nor as highlight; `data-sections` counts drawn sections, so it is one less meanwhile.
- Return state of a replacement (`back`): `state.replacing?.back ?? (state.kind === 'off' ? 'off' : 'picking')` at the time `edit` is called, so a second ✎ during an edit keeps the first edit's return. After Apply, Cancel or Escape — in `loading` as well as `editing` — the mode goes to `picking` for the leg (`back === 'picking'`) or `off`.
- A failed load of a replacement goes back to exactly the state before `edit` was called (remembered like `before` in `click`), with the hint `Routes are unavailable right now.` and no screen position.
- `showMapHint(container, text, at?)`: without `at` the hint is placed at the container's centre (`clientWidth / 2`, `clientHeight / 2`); `LegModeSteps.hint(text, at?)` passes it through; `main.ts` stays as it is.
- `edit` captures its load number after its `switchTo` and ignores its load's result (success and failure) if another click, load or edit came since, like `click` does.
- Inside `click`, `settled()` of a `loading` state with `replacing` is the replacement's return state (not `picking`).
- Bar during a replacement: title per Texts; `loading` → only Cancel; `editing` → Apply and Cancel; Done always hidden.
- Route layers hide the replaced section by object identity (`section !== state.replacing.section`), not by index.
- After Apply of a replacement, if the focus was inside the leg's list, the rebuilt list focuses the ✎ of the entry at the same index.
- A replacement is dropped (back to its return state, plan untouched) as soon as the plan no longer holds the original section object at its index in its leg. The store subscription checks the leg first (gone → `off`), then this.
- `ui/` must never import from `map/` or `route/` types beyond what it does today; the panel only knows `LegActions`.
- No new dependencies. TSDoc on all non-private members; comments only for complicated code. Mark each step `[x]` right after completing it.

## Review Focus

1. **Edit, then remove or reorder that leg's sections in the list while editing**: the edit ends, nothing is replaced at the wrong index. Test in Task 2 (`drops the edit when the section changes`).
2. **Edit while another leg is being defined with an unapplied section**: that section is dropped, the edited leg's mode starts. Test in Task 2 (`edit on another leg drops the unapplied section`).
3. **Route service down when ✎ is clicked**: hint, nothing changes, mode back to where it was. Test in Task 2 (`goes back when the route cannot be loaded`).
4. **A second ✎ while the first edit is still loading**: the second wins, the first load is ignored, the return state is the first edit's. Test in Task 2 (`a second edit while the first is loading wins`).
5. **Apply without moving a handle**: the section is replaced by an equal one, its place stays, one notification. Test in Task 1 (`replaces a section and notifies once`) and Task 2 (`apply replaces the section and ends when started off`).

---

### Task 1: Replace a section in the plan

**Files:**
- Modify: `frontend/src/plan/legs.ts`, `frontend/src/plan/planStore.ts`
- Test: `frontend/test/plan/legs.test.ts`, `frontend/test/plan/planStore.sections.test.ts`

**Interfaces:**
- Produces:
  - `legs.ts`: `withReplacedSection(plan: Plan, ref: SectionRef, section: Section): Plan` — same plan for an unknown ref; otherwise the leg with the section at `index` replaced, other legs and sections keep their identity. Extract the leg lookup and index guard shared with `withoutSection` and `withMovedSection` into one private helper.
  - `PlanStore.replaceSection(ref: SectionRef, section: Section): void` — notifies once as an edit; unknown ref notifies nobody.

- [x] **Step 0:** Commit the design doc and this plan on the branch.
- [x] **Step 1: Write the failing tests**
  - `legs.test.ts` `replaces only the section at the index` (`[x, y, z]`, replace index 1 by `w` → `[x, w, z]`, items 0 and 2 `toBe` the originals); `returns the same plan for an unknown section ref` (index 5; unknown `from`).
  - `planStore.sections.test.ts` `replaces a section and notifies once`; `ignores replacing an unknown section without notifying`.
- [x] **Step 2: Run** `npm test` in `frontend/` → the new tests fail.
- [x] **Step 3: Implement.**
- [x] **Step 4: Run** `npm test` → passes.
- [x] **Step 5: Commit** `feat: replace a section of a leg`.

### Task 2: Edit an applied section in the leg mode

**Files:**
- Modify: `frontend/src/route/legMode.ts`, `frontend/src/map/mapHint.ts`
- Test: `frontend/test/route/legMode.test.ts`, `frontend/test/map/mapHint.test.ts`

**Interfaces:**
- Consumes: `PlanStore.replaceSection` (Task 1); existing `createSectionEditor(route, from: Position, to: Position)`; test helpers in `frontend/test/route/geometry.ts`.
- Produces:
  ```ts
  /** The applied section being replaced by the edit, and the state to return to afterwards. */
  export type Replacing = Readonly<{ index: number; section: Section; back: 'picking' | 'off' }>;
  // LegModeState: the 'loading' and 'editing' variants gain `replacing?: Replacing`.
  // LegModeSteps.hint becomes hint(text: string, at?: ScreenPosition): void.
  // LegMode gains:
  /** Opens the section the ref points to for editing: loads its route and places the handles at its ends. */
  edit(ref: SectionRef): void;
  ```
  - `edit` of an unknown ref does nothing. Otherwise: remember `before = state`, compute `back` (Global Constraints), `switchTo` `loading` with the section's leg, `name` = section name and `replacing`, capture the load number, call `steps.loadRoute(section.routeId)`; if still the latest: `editing` with an editor at the section's first and last point (as `Position`) and the same `replacing`; on failure (still latest): `steps.hint(UNAVAILABLE)` and `switchTo(before)`.
  - `apply` with `replacing`: switch to the return state, then `store.replaceSection({ from, to, index }, editor.section())`. `cancel` and `escape` check `replacing` before `kind`: with it, switch to the return state (also while loading).
  - Small private helpers keep `legMode.ts` short: generalise `editor(...)` to take two `Position`s; `backState(leg, replacing)` used by apply, cancel, escape, the subscription and `settled`.
  - `mapHint.ts`: `showMapHint(container, text, at?)` per Global Constraints.

- [x] **Step 1: Write the failing tests**
  - `opens the section with the handles at its ends`: section applied from x=200 to x=600 on the test line (0..1000), mode off; `edit(ref)` → `loading` with `replacing.back === 'off'`, `loadRoute` called with the section's `routeId`; after it resolves → `editing`, `editor.start().at` within 1 m of `section.line[0]` and `editor.end().at` within 1 m of its last point (points are rounded to 5 decimals, so no exact equality).
  - `moves the handles beyond the section's ends`: same section, edit, `moveEnd(position(950, 0))` → end near x=950; `moveStart(position(50, 0))` → start near x=50.
  - `apply replaces the section and ends when started off`: edit, `moveEnd`, `apply()` → leg still has one section, the new line at index 0; `state().kind === 'off'`.
  - `apply returns to picking when started on`: `start(from, to)`, edit, apply → `picking`.
  - `cancel and escape keep the section`: edit → `cancel()` → `store.plan()` `toBe` the plan before; same for `escape()`; return state as above.
  - `escape while the edit is loading returns and ignores the load`: deferred `loadRoute`; `start`, `edit`, `escape()` → `picking`; resolve the load → still `picking`.
  - `a second edit while the first is loading wins`: from off, edit index 0 (deferred), edit index 1 → state `loading` for index 1 with `back === 'off'`; resolving the first load changes nothing; resolving the second → `editing` index 1.
  - `a second edit while editing keeps the first edit's return state`: from off, edit index 0 to `editing`, edit index 1 → `replacing.back === 'off'`.
  - `a click on a route while editing picks a new section`: edit, then a route click → `editing` without `replacing`; `apply()` → the leg has two sections.
  - `drops the edit when the section changes`: two sections, edit index 1 from off, `store.removeSection({…, index: 0})` → `off`, a later `apply()` adds nothing; the same started from picking → `picking`.
  - `drops the edit when a waypoint change cuts the section`: edit, then `store.addStop` into the leg → `off` (leg gone).
  - `edit drops an unapplied section`: editing a new route on leg A→B, `edit` a section of leg B→C → edit of B→C; leg A→B unchanged; same with an unapplied section on the section's own leg.
  - `goes back when the route cannot be loaded`: from `editing` an unapplied section on another leg, `edit` with `loadRoute` rejecting → `hint` called with exactly `('Routes are unavailable right now.')` (one argument), state `toBe` the state before.
  - `ignores an edit of an unknown section`.
  - `mapHint.test.ts` `shows a hint without position in the middle`: container 400×300 → hint `left` `200px`, `top` `150px`.
- [x] **Step 2: Run** `npm test` → the new tests fail.
- [x] **Step 3: Implement**; update the TSDoc of `apply`, `cancel`, `escape` for replacements.
- [x] **Step 4: Run** `npm test` and `npx tsc --noEmit` → pass.
- [x] **Step 5: Commit** `feat: edit an applied section in the leg mode`.

### Task 3: Show the edit in the bar and on the map

**Files:**
- Modify: `frontend/src/ui/legModeBar.ts`, `frontend/src/map/routeLayers.ts`
- Test: `frontend/test/ui/legModeBar.test.ts`, `frontend/test/map/routeLayers.test.ts`

**Interfaces:**
- Consumes: `Replacing` on `LegModeState` (Task 2).
- Produces: bar title, detail and buttons per Global Constraints while `replacing` is set; `routeFeatures` leaves the replaced section (by identity) out of `sections` and `highlight` while the state carries `replacing` (small private helper; keep `routeLayers.ts` around its current size).

- [x] **Step 1: Write the failing tests**
  - `legModeBar.test.ts` (it drives a real `createLegMode`; lift its `store` out of `beforeEach`, add a section and call `mode.edit`): `names the edited section` — while loading: title `Edit section 8 Aare-Route`, detail `Loading Aare-Route…` (the section's `name`, like the existing loading text), only Cancel shown; while editing: detail `Drag the handles to change the start and end.`, Apply and Cancel shown, Done hidden; a section without ref → `Edit section Jura-Route`.
  - `routeLayers.test.ts` `hides the section being replaced`: two legs, the second section of one leg being replaced (state `editing` with `replacing.section` = that object) → `sections.features` has all others; with `highlighted` pointing at it → `highlight.features` empty; same for `loading` with `replacing`.
- [x] **Step 2: Run** `npm test` → the new tests fail.
- [x] **Step 3: Implement.**
- [x] **Step 4: Run** `npm test` → passes.
- [x] **Step 5: Commit** `feat: show the section edit in the bar and on the map`.

### Task 4: Edit button in the section list

**Files:**
- Modify: `frontend/src/ui/legSections.ts`, `frontend/src/ui/legLists.ts`, `frontend/src/main.ts`, `frontend/src/style.css` (`.leg-sections__edit`, styled like `.leg-sections__remove`)
- Test: `frontend/test/ui/legSections.test.ts`, `frontend/test/ui/waypointPanel.test.ts`

**Interfaces:**
- Consumes: `LegMode.edit` (Task 2).
- Produces:
  - `createLegSections(actions: LegSectionActions)` replaces the three positional callbacks:
    ```ts
    /** What a leg's section list reports, each with the index of the section. */
    export type LegSectionActions = Readonly<{
      remove(index: number): void;
      highlight(index: number | undefined): void;
      move(index: number, gap: number): void;
      edit(index: number): void;
    }>;
    ```
    Each entry gets `button.leg-sections__edit` (`✎`, `title`/`aria-label` `Edit <label>`) placed before the remove button. When `show` rebuilds the entries while the focus is inside the list, it focuses the ✎ of the entry at the index that had the focus (or the toggle if that entry is gone).
  - `LegActions` gains `edit(ref: SectionRef): void`; `createLegLists` maps `edit(index)` to `actions.edit({ from, to, index })`.
  - `main.ts`: `edit: (ref) => legMode.edit(ref)`.

- [x] **Step 1: Write the failing tests** (update the `createLegSections` call in `legSections.test.ts` to the actions object, and the `LegActions` fakes in `waypointPanel.test.ts` (~lines 42-44 and 125) with an `edit` spy — `npm run build` type-checks tests; update the TSDoc of `createLegSections` and `LegActions`):
  - `legSections.test.ts` `names the edit button after the section` (`Edit 8 Aare-Route`, `Edit Jura-Route`, text `✎`, before the remove button); `reports the edited section` (click entry 1's edit → `edit(1)`); `keeps the focus on the edited entry after a rebuild` (focus entry 1's ✎, `show(newArray)` with the same count → entry 1's new ✎ has focus).
  - `waypointPanel.test.ts` `tells the section to edit`: click `Edit 8 Aare-Route` → `legs.edit` called with `{ from: zurich.id, to: bern.id, index: 0 }`.
- [x] **Step 2: Run** `npm test` → the new tests fail.
- [x] **Step 3: Implement.**
- [x] **Step 4: Run** `npm test` and `npm run build` in `frontend/` → both pass.
- [x] **Step 5: Commit** `feat: edit button in the section list`.

### Task 5: Browser tests

**Files:**
- Modify: `backend/src/integration-test/java/ch/tourplaner/DefineLegIT.java`

**Interfaces:**
- Consumes: the page as built in Tasks 1–4; helpers `editAareRoute(id)`, `button(label)` (leg mode bar), `bar()`, `handles()`, `detailsRequests()`, the drag in `dragsAHandleAlongTheRoute`.

- [x] **Step 1: Write the tests**
  - `adjustsAnAppliedSection`: `editAareRoute(9120)`, Apply, Done; remember the stored section line's last point; click `Edit 8 Aare-Route` (exact) → `bar()` contains `Edit section 8 Aare-Route`, `handles()` has count 2, `#map` `data-sections="0"` and `data-highlighted="0"`; drag `Section end` 100 px towards the start pin (as in `dragsAHandleAlongTheRoute`); Apply → bar hidden, `data-sections="1"`, the stored section's last point differs from the remembered one, still one section in the leg.
  - `cancelKeepsTheSection`: `editAareRoute(9121)`, Apply, Done; remember `legsJson()`; click `Edit 8 Aare-Route`, wait for the handles, press Escape → bar hidden, `data-sections="1"`, `legsJson()` unchanged.
  - Notes: the backend caches loaded routes, so do not assert `detailsRequests()` growth on edit. The failure path is covered by unit tests only (the cache makes it impractical in the browser). "Beyond the ends" is covered by the unit test; dragging the end towards the start only shortens the section here.
- [x] **Step 2: Run** `./gradlew build` in `backend/` → all tests pass (a failure is a bug in Tasks 1–4, fixed there with a unit test first).
- [x] **Step 3: Commit** `test: adjust a section in the browser`.

### Task 6: Handbook and documentation

**Files:**
- Modify: `backend/src/integration-test/java/ch/tourplaner/handbook/HandbookScreenshots.java`, `docs/handbook/04-defining-legs.md`, `docs/architecture.md`, `docs/epics/E3-define-leg.md`, `docs/glossary.md` (only if a term is missing)
- Create: `docs/handbook/images/legs-section-edit.png` (generated)

- [x] **Step 1:** Add `legsSectionEdit()` to `HandbookScreenshots`: like `legsSectionList` up to Done, then click the entry's `Edit 8 Aare-Route`, wait for the bar text `Edit section 8 Aare-Route` and the two handles, drag the end handle a little towards the start (so the picture differs from `legs-section-handles.png`), `waitUntilNetworkQuiet()`, `capture("legs-section-edit")`.
- [x] **Step 2:** Handbook chapter 4: new section "Adjust a section" after "See, reorder and remove sections": **✎** opens the section with its two handles; drag them along the route, also past the current ends; **Apply** keeps the change at the same place in the list, **Cancel** or **Escape** leaves the section as it was; afterwards you are back where you were. Add the bullet `Click ✎ next to a section to adjust its start and end.` to the list in "See, reorder and remove sections". Screenshot with caption.
- [x] **Step 3:** `architecture.md` "Defining legs": one sentence: the leg mode can also open an applied section from the panel; it reloads the route and replaces the section on Apply. Add `Panel -->|edit section| Mode` to the mermaid diagram (merge with the existing `define leg` arrow).
- [x] **Step 4:** E3: S3.4 `Status: done`.
- [x] **Step 5:** Run `./gradlew handbookScreenshots` in `backend/` → `legs-section-edit.png` is written; look at it: handles visible, bar shows `Edit section 8 Aare-Route`.
- [x] **Step 6:** Run `./gradlew build` in `backend/` → passes. Set this plan's **Status** to `finished`.
- [x] **Step 7: Commit** `docs: S3.4 handbook and documentation`.
