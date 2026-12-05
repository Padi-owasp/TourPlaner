# S2.3 Import Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Status:** in progress

**Goal:** A header menu entry **Import tour** opens the browser's file dialog; a readable `.TourPlaner` file replaces the current tour (after asking *Export first / Replace / Cancel* if the tour is not empty), unreadable and too-new files are rejected with a message.

**Architecture:** Frontend only. `planFormat` tells *why* it rejects a document; the plan store gets a `load` operation whose notification is marked as a load, so pins do not centre on each imported waypoint; the map navigator gets `showTour`. A small dialog component asks questions and shows messages; a DOM-free `importTour` function runs the flow (parse → reject or ask → export/replace); a hidden file input delivers the file text. `main.ts` wires it to the menu.

**Tech Stack:** unchanged (TypeScript, Vite, Vitest/jsdom; Playwright for Java for browser tests). No new dependency.

**Spec:** `docs/superpowers/specs/2026-12-05-s2.3-import-design.md`; story S2.3 in `docs/epics/E2-save-and-load.md`.

## Global Constraints

- Branch `feature/s2.3-import` (exists). Never commit to `main`.
- Order: choose the file first, then ask. Cancelling the file dialog does nothing. Unreadable or too-new files are rejected right away, without the question.
- Question only if the current tour holds at least one waypoint. Text: `Replace the current tour with the imported one?` Buttons, in this order: `Export first`, `Replace`, `Cancel`. Escape or a click on the backdrop = `Cancel`.
- *Export first* downloads exactly what **Export tour** downloads (same file name and content), then imports.
- Messages (button `OK`; Escape or backdrop click = OK):
  - unreadable: `This file can't be read as a tour.`
  - too new: `This tour was saved by a newer version of TourPlaner.`
- A document whose waypoints share an id is unreadable. An empty tour in the file is valid.
- After an import the tour is stored in the browser (existing subscription) and the map shows the whole tour; for an empty tour the start view `INITIAL_VIEW` (Switzerland).
- Browser storage keeps treating unreadable and too-new data as "no plan" (start empty, no message).
- Menu entry text: `Import tour`, directly below `Export tour`; file input `accept=".TourPlaner"` (`TOUR_FILE_EXTENSION`). Accepted risk: mobile file pickers may not offer files with this unknown extension; revisit if it happens.
- TSDoc on all non-private members; comments only for complicated code. Mark each step `[x]` right after completing it.

## Review Focus

1. **Pins centring on every imported waypoint** found by search, leaving "Back to previous view" pointing at a meaningless intermediate view. Loads notify with cause `'load'`; pins do not centre then. Test in Task 2.
2. **Choosing the same file twice in a row** (e.g. after Cancel) must still import — the input's value is reset after each choice so `change` fires again. Test in Task 4.
3. **Escape while the dialog is open** must answer the dialog only once and must not reach a hidden dialog later; a second `ask` while one is open is not expected (menu is behind the backdrop). Test in Task 4.
4. **Duplicate waypoint ids** in a file (hand-edited or corrupted) would break the store's id-based edits — rejected as unreadable. Test in Task 1.
5. **Too-new vs. unreadable**: a newer version with an otherwise broken plan still reports "newer version" (version is checked first), so riders know to update instead of thinking the file is lost. Test in Task 1.

---

### Task 1: Tell why a document cannot be read

**Files:**
- Modify: `frontend/src/plan/planFormat.ts`
- Test: `frontend/test/plan/planFormat.test.ts`

**Interfaces:**
- Produces: `type PlanReading = { kind: 'plan'; plan: Plan } | { kind: 'unreadable' } | { kind: 'too-new' }`; `readPlan(text: string): PlanReading`. `parsePlan(text): Plan | undefined` stays (used by `planStorage`) and returns the plan of `readPlan` or `undefined`.

- [x] **Step 1: Write the failing tests** (`describe('readPlan')`, reuse the fixtures of the file):
  - "reads a plan": `readPlan(serializePlan(plan))` → `{ kind: 'plan', plan }`.
  - "reports text that is not a plan as unreadable": `'{'`, `stored({ stops: 'x' })`, `JSON.stringify({ plan: { stops: [] } })` (no version), `stored({ stops: [] }, 0)` → each `{ kind: 'unreadable' }`.
  - "reports a newer version as too new": `stored({ stops: [] }, 2)` → `{ kind: 'too-new' }`; `stored('broken', 2)` → `{ kind: 'too-new' }`; `stored({ stops: [] }, 2.5)` → `{ kind: 'unreadable' }`.
  - "reports waypoints sharing an id as unreadable": start `zurich`, stop `{ ...thun, id: zurich.id }` → `unreadable`; two stops with the same id → `unreadable`.
  - Existing `parsePlan` tests stay; add to them: duplicate ids → `undefined`.
- [x] **Step 2: Run** `npm test -- planFormat` in `frontend/` → fails.
- [x] **Step 3: Implement** `readPlan` (version check first: integer > `PLAN_FORMAT_VERSION` → `too-new`; integer ≥ 1 and ≤ current → continue; else `unreadable`), the id uniqueness check, and `parsePlan` on top of it.
- [x] **Step 4: Run** `npm test` in `frontend/` → all pass.
- [x] **Step 5: Commit** `feat: tell why a plan document cannot be read` (include this plan file).

### Task 2: Load a whole plan into the store

**Files:**
- Modify: `frontend/src/plan/planStore.ts`, `frontend/src/map/waypointPins.ts`
- Test: `frontend/test/plan/planStore.test.ts`, `frontend/test/map/waypointPins.test.ts`

**Interfaces:**
- Produces: `type ChangeCause = 'edit' | 'load'`; `PlanStore.load(plan: Plan): void` (replaces the whole plan; notifies with `'load'`, nobody if it is the same object); `PlanStore.subscribe(listener: (plan: Plan, cause: ChangeCause) => void): () => void` — all existing operations notify with `'edit'`. Existing listeners taking only `plan` stay valid.

- [x] **Step 1: Write the failing tests.**
  - planStore "loads a whole plan and tells it is a load": store with start Bern; `load({ start: zurich, stops: [thun] })` → `plan()` equals it; listener called once with `(that plan, 'load')`.
  - planStore "tells edits as edits": `setEnd` → listener called with `(plan, 'edit')`.
  - waypointPins "draws the pins of a loaded plan without centring": store with a pin; `load` of a plan with two `nameSource: 'search'` waypoints → old pin removed, two pins added, `centerOn` not called.
  - waypointPins "does not centre when a loaded waypoint has the id of a shown one": shown search waypoint; `load` of a plan whose waypoint has the same id but a new `place` object (as after re-importing an exported file) → `centerOn` not called.
  - Update the existing planStore test "notifies subscribers once per change" to `toHaveBeenLastCalledWith(store.plan(), 'edit')`.
- [x] **Step 2: Run** `npm test -- planStore waypointPins` → fails.
- [x] **Step 3: Implement** `load` and the cause in `publish`; in `waypointPins` subscribe with `(plan, cause) => draw(plan, cause === 'edit')` and skip the `isNewlySearched` centring in `update` for loads (pass the flag through). Update the TSDoc of `syncWaypointPins`: waypoints of a loaded plan leave the map where it is.
- [x] **Step 4: Run** `npm test` → all pass.
- [x] **Step 5: Commit** `feat: load a whole plan into the store`.

### Task 3: Map shows a loaded tour

**Files:**
- Modify: `frontend/src/map/mapNavigator.ts`
- Test: `frontend/test/map/mapNavigator.test.ts`

**Interfaces:**
- Consumes: `INITIAL_VIEW` (`mapConfig.ts`).
- Produces: `MapNavigator.showTour(positions: Position[]): void` — remembers the current view, then fits the positions like `zoomToTour`, or eases to `INITIAL_VIEW` without positions.

- [x] **Step 1: Write the failing tests:** "shows a tour by fitting it" (`fitBounds` called with the bounds of two positions, `canGoBack()` true); "shows the start view for an empty tour" (`easeTo` called with `INITIAL_VIEW`, `canGoBack()` true).
- [x] **Step 2: Run** `npm test -- mapNavigator` → fails.
- [x] **Step 3: Implement** `showTour`.
- [x] **Step 4: Run** `npm test` → all pass.
- [x] **Step 5: Commit** `feat: map navigator shows a loaded tour`.

### Task 4: Dialog and file opener

**Files:**
- Create: `frontend/src/ui/choiceDialog.ts`, `frontend/src/ui/fileOpener.ts`
- Modify: `frontend/src/style.css` (button row of the dialog)
- Test: `frontend/test/ui/choiceDialog.test.ts`, `frontend/test/ui/fileOpener.test.ts`

**Interfaces:**
- Produces:
  - `type Choice<T extends string> = { label: string; value: T }`;
  - `createChoiceDialog(): { element: HTMLElement; ask<T extends string>(message: string, choices: Choice<T>[], dismissal: T): Promise<T> }` — shows the message and one button per choice (in order), focuses the button of `dismissal`; a button click, Escape (→ `dismissal`) or a click on the backdrop itself (→ `dismissal`) hides it, returns the focus to where it was and resolves. Uses the existing `.dialog-backdrop`/`.dialog` classes, `role="dialog"`, `aria-modal="true"`, `aria-label` = the message. One `keydown` listener on `document`, registered at creation (as in `aboutDialog`), acting only while shown.
  - `createFileOpener(accept: string, onText: (text: string) => void): { element: HTMLInputElement; open(): void }` — a hidden `<input type="file">`; `open()` clicks it; on `change` reads the chosen file's text (a failed read hands over `''`, so the rider gets the unreadable message), resets the input's value in any case, then calls `onText`. No file chosen → nothing.

- [x] **Step 1: Write the failing tests.**
  - choiceDialog: "is hidden until asked"; "shows the message and the choices in order"; "resolves with the chosen value and hides"; "focuses the dismissal button and gives the focus back afterwards"; "resolves with the dismissal on Escape"; "resolves with the dismissal on a click on the backdrop, not on a click inside the dialog"; "ignores Escape while hidden" (after answering, a later Escape does not throw or show anything).
  - fileOpener: "accepts only the given files" (`accept === '.TourPlaner'`, `type === 'file'`, hidden); "opens the browser's file dialog" (spy on `click`); "hands over the text of the chosen file" (set `files` via `Object.defineProperty` with a `new File(['{"x":1}'], 'a.TourPlaner')`, dispatch `change`, await → `onText('{"x":1}')`); "lets the same file be chosen again" (after the change, `value === ''`); "hands over empty text for a file that cannot be read" (a `File` whose `text` is stubbed to reject → `onText('')`, value reset).
- [x] **Step 2: Run** `npm test -- choiceDialog fileOpener` → fails.
- [x] **Step 3: Implement** both modules and the CSS for the button row.
- [x] **Step 4: Run** `npm test` → all pass.
- [x] **Step 5: Commit** `feat: choice dialog and file opener`.

### Task 5: Import flow

**Files:**
- Create: `frontend/src/plan/tourImport.ts`
- Test: `frontend/test/plan/tourImport.test.ts`

**Interfaces:**
- Consumes: `readPlan` (Task 1), `waypointsInOrder`.
- Produces:
  - `UNREADABLE_MESSAGE = "This file can't be read as a tour."`, `TOO_NEW_MESSAGE = 'This tour was saved by a newer version of TourPlaner.'`;
  - `type ReplaceAnswer = 'export' | 'replace' | 'cancel'`;
  - `type ImportSteps = { current(): Plan; confirmReplace(): Promise<ReplaceAnswer>; reject(message: string): Promise<void>; exportCurrent(): void; replace(plan: Plan): void }`;
  - `importTour(text: string, steps: ImportSteps): Promise<void>`.

- [ ] **Step 1: Write the failing tests** (steps as `vi.fn`s):
  - "imports into an empty tour without asking": `replace` called with the plan, `confirmReplace` not.
  - "replaces a non-empty tour when the rider agrees": answer `'replace'` → `replace` called, `exportCurrent` not.
  - "exports the current tour first when asked to": answer `'export'` → `exportCurrent` called before `replace` (check call order via `mock.invocationCallOrder`).
  - "keeps the tour when the rider cancels": answer `'cancel'` → neither `replace` nor `exportCurrent`.
  - "rejects an unreadable file without asking": `'{'` → `reject(UNREADABLE_MESSAGE)`, no `confirmReplace`, no `replace`.
  - "rejects a too-new file without asking": version 2 → `reject(TOO_NEW_MESSAGE)`.
  - "imports an empty tour from the file": `serializePlan({ stops: [] })` into a non-empty tour, answer `'replace'` → `replace({ stops: [] })`.
- [ ] **Step 2: Run** `npm test -- tourImport` → fails.
- [ ] **Step 3: Implement** `importTour`.
- [ ] **Step 4: Run** `npm test` → all pass.
- [ ] **Step 5: Commit** `feat: import flow`.

### Task 6: Import tour in the menu

**Files:**
- Modify: `frontend/src/ui/header.ts`, `frontend/src/main.ts`
- Test: `frontend/test/ui/header.test.ts`

**Interfaces:**
- Consumes: everything above; `exportFileName`, `downloadText`, `serializePlan`.
- Produces: `HeaderActions` gains `onImport: () => void` (TSDoc), menu order `['Export tour', 'Import tour', 'About TourPlaner']`.

- [ ] **Step 1: Change the tests:** menu texts in the new order; "calls onImport and closes the menu when Import is chosen" (only `onImport` called, menu hidden, focus on the Menu button).
- [ ] **Step 2: Run** `npm test -- header` → fails.
- [ ] **Step 3: Implement** the menu entry; update the TSDoc of `renderHeader`.
- [ ] **Step 4: Wire `main.ts`:** extract `exportTour = () => downloadText(exportFileName(store.plan(), new Date()), serializePlan(store.plan()), 'application/json')` (used by the menu and by `exportCurrent`); create the dialog and the file opener (`TOUR_FILE_EXTENSION`), append both elements to `document.body`; `onImport: () => opener.open()`; `onText` → `importTour(text, { current: store.plan, confirmReplace: () => dialog.ask('Replace the current tour with the imported one?', [{ label: 'Export first', value: 'export' }, { label: 'Replace', value: 'replace' }, { label: 'Cancel', value: 'cancel' }], 'cancel'), reject: (message) => dialog.ask(message, [{ label: 'OK', value: 'ok' }], 'ok').then(() => undefined), exportCurrent: exportTour, replace: (plan) => { store.load(plan); mapNavigator.showTour(waypointsInOrder(plan).map((w) => w.position)); } })`. Keep the current order in `main.ts`: the closure uses `mapNavigator` only after a file is chosen, when it exists.
- [ ] **Step 5: Run** `npm test` and `npm run build` in `frontend/` → pass.
- [ ] **Step 6: Commit** `feat: import tour from the menu`.

### Task 7: Browser test, handbook and documentation

**Files:**
- Create: `backend/src/integration-test/java/ch/tourplaner/ImportIT.java`
- Modify: `backend/src/integration-test/java/ch/tourplaner/handbook/HandbookScreenshots.java`, `docs/handbook/03-saving-and-loading.md`, `docs/handbook/01-getting-started.md`, `docs/handbook/02-waypoints.md` (About section mentions the menu entries), `docs/architecture.md`, `docs/epics/E2-save-and-load.md`, this plan; glossary only if a new term appears.

**Interfaces:**
- Consumes: set-up as in `ExportIT` (`MapPage.newContextWithFakeTiles`, `FakeNominatim`, `choosePlace`). Files are written to a JUnit `@TempDir` and handed over with `page.waitForFileChooser(() -> clickMenu("Import tour")).setFiles(path)`.

- [ ] **Step 1: Write the browser tests** (`ImportIT`; a helper writes a tour file `{"version":1,"plan":{"start":…,"stops":[],"destination":…}}` with start Zürich and destination Bern — ids `t-1`, `t-2`, `name` filled, `"nameSource":"search"`, no `place`, positions as in `FakeNominatim`):
  - `importsIntoEmptyTour`: no question; Start field shows `Zürich`, Destination `Bern`; two pins; "Back to previous view" is enabled (the map moved to the tour); after `page.reload()` still `Zürich`/`Bern`.
  - `replacesTourAfterAsking`: choose start Thun first; import → dialog with `Export first`, `Replace`, `Cancel`; click `Replace` → Start `Zürich`.
  - `exportsFirstWhenAsked`: start Thun; import; click `Export first` inside `page.waitForDownload` → download name starts with `Thun_`; Start then `Zürich`.
  - `keepsTourWhenCancelled`: start Thun; import; `Cancel` → Start still `Thun`, dialog hidden.
  - `rejectsUnreadableFile`: start Thun; import a file with text `not a tour` → message `This file can't be read as a tour.`; `OK` → Start still `Thun`.
  - `rejectsTooNewFile`: version 2 → message `This tour was saved by a newer version of TourPlaner.`; Start still `Thun`.
- [ ] **Step 2: Handbook picture** `saving-import-question`: start Thun, import the Zürich–Bern file, capture with the question open.
- [ ] **Step 3: Run** `./gradlew build` in `backend/` → all tests pass; then `./gradlew handbookScreenshots` → `saving-import-question.png` written, `saving-export-menu.png` regenerated (menu now has three entries).
- [ ] **Step 4: Documentation.**
  - `03-saving-and-loading.md`: section **Import a tour**: menu → **Import tour** → choose the `.TourPlaner` file; if a tour is open, the question and its three answers; the two messages and that the current tour stays; the picture. Update the export picture's caption if needed.
  - Chapter 1 menu paragraph and chapter 2 About section: the menu also holds **Import tour**.
  - `docs/architecture.md` (frontend data flow): a load notifies as a load and pins do not centre on it; after an import the navigator shows the whole tour; the import flow reads the file, rejects or asks, then replaces.
  - Epic S2.3: `Status: done`.
- [ ] **Step 5: Mark this plan `Status: finished`.**
- [ ] **Step 6: Commit** `feat: S2.3 browser test and documentation`.
