# S2.4 New Tour Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Status:** finished

**Goal:** A header menu entry **New tour** clears the tour (after asking *Export first / Replace / Cancel* if the tour is not empty) and moves the map to the start view.

**Architecture:** Frontend only. The "ask, maybe export, then replace" part of `importTour` becomes its own function `replaceTour(plan, steps)`; import uses it for the file's plan, New tour uses it for an empty plan. The existing `replace` step in `main.ts` (`store.load` + `mapNavigator.showTour`) already eases to the start view for an empty plan.

**Tech Stack:** unchanged (TypeScript, Vite, Vitest/jsdom; Playwright for Java for browser tests). No new dependency.

**Spec:** `docs/superpowers/specs/2026-12-05-s2.4-new-tour-design.md`; story S2.4 in `docs/epics/E2-save-and-load.md`.

## Global Constraints

- Branch `feature/s2.4-new-tour` (exists). Never commit to `main`.
- Question only if the current tour holds at least one waypoint. Text: `Replace the current tour with a new one?` Buttons, in this order: `Export first`, `Replace`, `Cancel`. Escape or a click on the backdrop = `Cancel`.
- *Export first* downloads exactly what **Export tour** downloads, then clears.
- After clearing — and for an already empty tour — the empty tour is stored and the map eases to `INITIAL_VIEW` (Switzerland).
- Menu order: `New tour`, `Export tour`, `Import tour`, `About TourPlaner`.
- Import behaviour stays exactly as it is (all `tourImport` and `ImportIT` tests keep passing unchanged).
- TSDoc on all non-private members; comments only for complicated code. Mark each step `[x]` right after completing it.

## Review Focus

1. **Already empty tour**: no question, but the map still eases to the start view and "Back to previous view" becomes enabled. `load({ stops: [] })` is a new object, so it notifies; test in Task 1 (`replace` called without asking) and Task 3 (browser).
2. **Escape / backdrop click** on the New tour question must keep the tour — same dialog as import, `dismissal` = `'cancel'`. Browser test in Task 3 (`keepsTourWhenCancelled` via Escape); the backdrop click is covered by the existing `choiceDialog` tests.
3. **Reload after New tour** must show the empty tour, not the old one (storage kept on `load`). Browser test in Task 3.
4. **Export first** must download the tour *before* it is cleared (file named after the old start). Order test in Task 1, download name in Task 3.
5. **Import after New tour** still works without a question (tour is empty). Covered by existing `importTour` tests; no new test.

---

### Task 1: Replace the tour after asking

**Files:**
- Create: `frontend/src/plan/tourReplacement.ts`
- Modify: `frontend/src/plan/tourImport.ts`
- Test: `frontend/test/plan/tourReplacement.test.ts` (existing `frontend/test/plan/tourImport.test.ts` stays unchanged)

**Interfaces:**
- Produces (in `tourReplacement.ts`):
  - imports `Plan` and `waypointsInOrder` from `./plan` (as `tourImport.ts` does), not from `./planStore`;
  - `type ReplaceAnswer = 'export' | 'replace' | 'cancel'` (moved from `tourImport.ts`, re-exported there so existing imports keep working);
  - `type ReplaceSteps = { current(): Plan; confirmReplace(): Promise<ReplaceAnswer>; exportCurrent(): void; replace(plan: Plan): void }`;
  - `replaceTour(plan: Plan, steps: ReplaceSteps): Promise<void>` — asks only if `current()` holds a waypoint; `'cancel'` → nothing; `'export'` → `exportCurrent()` then `replace(plan)`; `'replace'` → `replace(plan)`.
- `tourImport.ts`: `ImportSteps = ReplaceSteps & { reject(message: string): Promise<void> }` — TSDoc on the alias and on `reject` kept; `importTour` calls `replaceTour(reading.plan, steps)` after reading.

- [x] **Step 1: Write the failing tests** (`describe('replaceTour')`, steps as `vi.fn`s like in `tourImport.test.ts`, `next: Plan = { stops: [] }`):
  - "replaces an empty tour without asking": current `{ stops: [] }` → `replace` called with `next`, `confirmReplace` not.
  - "replaces a non-empty tour when the rider agrees": current start Thun, answer `'replace'` → `replace(next)`, `exportCurrent` not.
  - "exports the current tour first when asked to": answer `'export'` → `exportCurrent.mock.invocationCallOrder[0] < replace.mock.invocationCallOrder[0]`.
  - "keeps the tour when the rider cancels": answer `'cancel'` → neither `replace` nor `exportCurrent`.
- [x] **Step 2: Run** `npm test -- tourReplacement` in `frontend/` → fails (module missing).
- [x] **Step 3: Implement** `tourReplacement.ts` and switch `importTour` to it.
- [x] **Step 4: Run** `npm test` in `frontend/` → all pass (including unchanged `tourImport` tests).
- [x] **Step 5: Commit** `refactor: replace the tour after asking, shared by import` (include this plan file).

### Task 2: New tour in the menu

**Files:**
- Modify: `frontend/src/ui/header.ts`, `frontend/src/main.ts`
- Test: `frontend/test/ui/header.test.ts`

**Interfaces:**
- Consumes: `replaceTour`, `ReplaceSteps` (Task 1).
- Produces: `HeaderActions` gains `onNewTour: () => void` (TSDoc: called when the rider chooses "New tour"); menu order `['New tour', 'Export tour', 'Import tour', 'About TourPlaner']`.

- [x] **Step 1: Change the tests:** menu texts in the new order; "calls onNewTour and closes the menu when New tour is chosen" (only `onNewTour` called, menu hidden, focus on the Menu button). Add `onNewTour: vi.fn()` wherever the tests build `HeaderActions`.
- [x] **Step 2: Run** `npm test -- header` → fails.
- [x] **Step 3: Implement** the menu entry; update the TSDoc of `renderHeader` (lists the four entries).
- [x] **Step 4: Wire `main.ts`:** extract a helper `askReplace(message: string): Promise<ReplaceAnswer>` that calls `dialog.ask(message, [Export first/export, Replace/replace, Cancel/cancel], 'cancel')`; import uses `askReplace('Replace the current tour with the imported one?')`; `onNewTour: () => void replaceTour({ stops: [] }, { current: store.plan, confirmReplace: () => askReplace('Replace the current tour with a new one?'), exportCurrent: exportTour, replace: showImported })`. Rename `showImported` to `showLoaded` (it now serves both).
- [x] **Step 5: Run** `npm test` and `npm run build` in `frontend/` → pass.
- [x] **Step 6: Commit** `feat: new tour from the menu`.

### Task 3: Browser test, handbook and documentation

**Files:**
- Create: `backend/src/integration-test/java/ch/tourplaner/NewTourIT.java`
- Modify: `backend/src/integration-test/java/ch/tourplaner/handbook/HandbookScreenshots.java`, `docs/handbook/03-saving-and-loading.md`, `docs/handbook/01-getting-started.md`, `docs/architecture.md`, `docs/epics/E2-save-and-load.md`, this plan; glossary only if a new term appears.

**Interfaces:**
- Consumes: set-up as in `ImportIT`, including `@WithTestResource(FakeNominatim.class)` (`MapPage.newContextWithFakeTiles`, `FakeNominatim`, `map.choosePlace`, `map.field`, `dialog()` and `button()` helpers). Menu helper `newTour()` = click `Menu`, then menu item `New tour`.

- [x] **Step 1: Write the browser tests** (`NewTourIT`):
  - `startsWithoutAskingWhenEmpty`: `newTour()` → menu hidden, `dialog()` (the `.dialog-buttons` filter of `ImportIT`) hidden, Start empty. (The map reset is not observable here: the tour view buttons only show for two or more waypoints; it is covered by the `replaceTour` and `mapNavigator.showTour` unit tests.)
  - `clearsTourAfterAsking`: start Thun, destination Bern; `newTour()` → dialog text `Replace the current tour with a new one?`, buttons `Export first`, `Replace`, `Cancel`; click `Replace` → Start and Destination fields empty, `.waypoint-pin` count 0, dialog hidden; after `page.reload()` Start still empty.
  - `exportsFirstWhenAsked`: start Thun; `newTour()`; click `Export first` inside `page.waitForDownload` → name starts with `Thun_`; Start then empty.
  - `keepsTourWhenCancelled`: start Thun; `newTour()`; press `Escape` → dialog hidden, Start still `Thun`.
- [x] **Step 2: Handbook picture** `saving-new-tour-question`: tour Zürich–Bern open (`showWholeTour`), `Menu` → `New tour`, wait for `Export first`, capture.
- [x] **Step 3: Run** `./gradlew build` in `backend/` → all tests pass; then `./gradlew handbookScreenshots` → `saving-new-tour-question.png` written, `saving-export-menu.png` regenerated (menu now has four entries).
- [x] **Step 4: Documentation.**
  - `03-saving-and-loading.md`: section **Start a new tour** (after *Import a tour*): menu → **New tour**; the map returns to Switzerland; if the tour has waypoints, the question and its three answers; the picture. Update the export picture's caption if it names the menu entries.
  - Chapter 1 menu paragraph: the menu also holds **New tour**, which starts an empty tour.
  - Chapter 2 (`02-waypoints.md`, About section) needs no change: it only names **About TourPlaner**, not the list of menu entries.
  - `docs/architecture.md`: the paragraph on importing — asking and replacing is shared with New tour, which loads an empty plan the same way; for an empty plan the navigator eases to the start view.
  - Epic S2.4: `Status: done`.
- [x] **Step 5: Mark this plan `Status: finished`.**
- [x] **Step 6: Commit** `feat: S2.4 browser test and documentation`.
