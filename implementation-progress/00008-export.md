# S2.2 Export Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Status:** finished

**Goal:** A header menu entry **Export tour** downloads the current tour as `<start>-<destination>_<YYYY-MM-DD>.TourPlaner`, containing the plan format from S2.1.

**Architecture:** Frontend only. A pure function builds the file name from the plan and a date; a small UI helper downloads text as a file (Blob + object URL + `<a download>`); the header menu gets a second entry; `main.ts` wires them with `serializePlan`.

**Tech Stack:** unchanged (TypeScript, Vite, Vitest/jsdom; Playwright for Java for browser tests). No new dependency.

**Spec:** `docs/superpowers/specs/2026-12-05-s2.2-export-design.md`; story S2.2 in `docs/epics/E2-save-and-load.md`.

## Global Constraints

- Branch `feature/s2.2-export` (exists). Never commit to `main`.
- Export is always possible, also with an empty tour.
- File content: `serializePlan(plan)` from `frontend/src/plan/planFormat.ts`, unchanged. MIME type `application/json`.
- File name: `<start>-<destination>_<YYYY-MM-DD>.TourPlaner`; only one end set → `<that end>_<date>.TourPlaner`; none → `tour_<date>.TourPlaner`. Date in local time.
- An end whose name lookup is still running (`nameSource: 'pending'`) is named by its coordinates, `nameFor(null, position)` — as `parsePlan` does when the file is read back.
- Name cleaning, in this order: drop a leading `near ` (after leading whitespace); remove the characters `/ \ : * ? " < > |` and control characters (U+0000–U+001F, U+007F); trim; a name empty after cleaning counts as not set. Accents and umlauts stay.
- Menu entry text: `Export tour`, above `About TourPlaner`.
- TSDoc on all non-private members; comments only for complicated code. Mark each step `[x]` right after completing it.

## Review Focus

1. **Date just before midnight** is the local day, not the UTC day. Test in Task 1: "uses the local date".
2. **A name that is only `near ` or only forbidden characters** must not produce `-Bern_…` or `_2026-…`. Test in Task 1: "treats a name that is empty after cleaning as not set".
3. **A name lookup still running at export** must not put `Looking up name…` into the file name. Test in Task 1: "names an end whose lookup is still running by its coordinates".
4. **Object URL leak / download not starting in Firefox or Safari** — the anchor is attached to the document for the click and removed afterwards; the URL is revoked 40 s after the click (browsers may read the file only after the click, e.g. while asking where to save it). Test in Task 2.
5. **Menu keyboard focus** — after Export, the focus is back on the Menu button (as for About). Test in Task 3.

---

### Task 1: Export file name

**Files:**
- Create: `frontend/src/plan/exportFile.ts`
- Test: `frontend/test/plan/exportFile.test.ts`

**Interfaces:**
- Consumes: `Plan` (`plan.ts`), `nameFor` (`waypoint.ts`).
- Produces: `TOUR_FILE_EXTENSION = '.TourPlaner'`; `exportFileName(plan: Plan, date: Date): string`.

- [x] **Step 1: Write the failing tests** (`describe('exportFileName')`; first line of the file `process.env.TZ = 'Pacific/Kiritimati'` (UTC+14), so a UTC-based date fails every case — the devcontainer runs in UTC; date `new Date(2026, 11, 5, 10, 0)`, waypoints built like in `planFormat.test.ts`):
  - "names the file after start, destination and date": Zürich → Bern → `'Zürich-Bern_2026-12-05.TourPlaner'`.
  - "names the file after the start only": `'Zürich_2026-12-05.TourPlaner'`.
  - "names the file after the destination only": `'Bern_2026-12-05.TourPlaner'`.
  - "falls back to tour for an empty tour": `{ stops: [] }` → `'tour_2026-12-05.TourPlaner'`.
  - "ignores the stops": start Zürich, stop Thun, destination Bern → `'Zürich-Bern_2026-12-05.TourPlaner'`.
  - "drops near from looked-up names": start `near Thun` → `'Thun_2026-12-05.TourPlaner'`; start `' near Thun '` → same.
  - "removes characters not allowed in file names": start `'A/B\\C:D*E?F"G<H>I|J'` plus `\u0007` and `\u007f` → `'ABCDEFGHIJ_2026-12-05.TourPlaner'`.
  - "keeps coordinate names readable": start `'46.6863, 7.6617'` → `'46.6863, 7.6617_2026-12-05.TourPlaner'`.
  - "treats a name that is empty after cleaning as not set": start `'near '`, destination `'?*'` → `'tour_2026-12-05.TourPlaner'`; start `'Zürich'`, destination `'|'` → `'Zürich_2026-12-05.TourPlaner'`; start `'| Bern'` → `'Bern_2026-12-05.TourPlaner'`.
  - "uses the local date": `new Date(2026, 11, 5, 23, 59)` → ends with `_2026-12-05.TourPlaner`; `new Date(2027, 0, 9, 0, 1)` → `_2027-01-09.TourPlaner` (zero padding).
  - "names an end whose lookup is still running by its coordinates": pending start at `{ latitude: 46.6863, longitude: 7.6617 }` (name `PENDING_NAME`), destination Bern → `'46.6863, 7.6617-Bern_2026-12-05.TourPlaner'`.
- [x] **Step 2: Run** `npm test -- exportFile` in `frontend/` → fails (module missing).
- [x] **Step 3: Implement** `exportFile.ts`: a private `fileNamePart(waypoint: Waypoint): string` (pending → coordinates, then the cleaning in the order of the Global Constraints), then join the non-empty cleaned end names with `-`, fall back to `tour`, append `_` + local `YYYY-MM-DD` + extension.
- [x] **Step 4: Run** `npm test` in `frontend/` → all pass.
- [x] **Step 5: Commit** `feat: export file name` (include this plan file).

### Task 2: Download helper

**Files:**
- Create: `frontend/src/ui/download.ts`
- Test: `frontend/test/ui/download.test.ts`

**Interfaces:**
- Produces: `downloadText(fileName: string, text: string, type: string): void`.

- [x] **Step 1: Write the failing tests.** jsdom lacks `URL.createObjectURL`/`revokeObjectURL`: stub both with `vi.fn` (`createObjectURL` returns `'blob:test'`); `vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { … })` — a `function`, not an arrow, recording `this.download`, `this.href`, `this.isConnected` at click time, and mocked so jsdom does not try to navigate. `vi.useFakeTimers()`.
  - "downloads the text under the file name": after `downloadText('a.TourPlaner', '{"x":1}', 'application/json')` → click called once with `download === 'a.TourPlaner'`, `href === 'blob:test'`, `isConnected === true`; the Blob passed to `createObjectURL` has `type 'application/json'` and text `'{"x":1}'` (`await blob.text()`).
  - "cleans up after the download": no `a` left in `document.body`; `revokeObjectURL` not called yet; after `vi.runAllTimers()` called once with `'blob:test'`.
- [x] **Step 2: Run** `npm test -- download` → fails.
- [x] **Step 3: Implement** `downloadText`: Blob, object URL, hidden anchor appended to `document.body`, click, remove, revoke after 40 s.
- [x] **Step 4: Run** `npm test` → all pass.
- [x] **Step 5: Commit** `feat: download helper`.

### Task 3: Export tour in the menu

**Files:**
- Modify: `frontend/src/ui/header.ts`, `frontend/src/main.ts`
- Test: `frontend/test/ui/header.test.ts`

**Interfaces:**
- Consumes: `exportFileName`, `TOUR_FILE_EXTENSION` (Task 1), `downloadText` (Task 2), `serializePlan`.
- Produces: `type HeaderActions = { onExport: () => void; onAbout: () => void }` (TSDoc on the type and both fields); `renderHeader(actions: HeaderActions): HTMLElement`.

- [x] **Step 1: Change the tests.** Create the header with `{ onExport, onAbout }`; select items by name with a test helper `menuItemNamed(text)` instead of the single `[role="menuitem"]`.
  - "keeps the menu hidden until…": the menu items' texts are `['Export tour', 'About TourPlaner']`, in this order.
  - "calls onExport and closes the menu when Export is chosen": `onExport` called once, `onAbout` not, menu hidden.
  - "moves the focus back to the Menu button before calling onExport" (like the About test).
  - Existing About tests stay, adapted to the new selector.
- [x] **Step 2: Run** `npm test -- header` → fails.
- [x] **Step 3: Implement** in `header.ts`: a private `menuItem(text, action)` used for both entries (close, focus Menu button, call action); update the TSDoc.
- [x] **Step 4: Wire `main.ts`:** `renderHeader({ onExport: () => downloadText(exportFileName(store.plan(), new Date()), serializePlan(store.plan()), 'application/json'), onAbout: () => void about.open() })`. Optionally move the storage/store lines above the header for readability (not required: `store` is only read when Export is clicked).
- [x] **Step 5: Run** `npm test` and `npm run build` in `frontend/` → pass.
- [x] **Step 6: Commit** `feat: export tour from the menu`.

### Task 4: Browser test, handbook and documentation

**Files:**
- Create: `backend/src/integration-test/java/ch/tourplaner/ExportIT.java`, `docs/handbook/03-saving-and-loading.md`
- Modify: `backend/src/integration-test/java/ch/tourplaner/handbook/HandbookScreenshots.java`, `docs/handbook/README.md`, `docs/handbook/01-getting-started.md`, `docs/handbook/02-waypoints.md`, `docs/glossary.md`, `docs/epics/E2-save-and-load.md`, this plan

**Interfaces:**
- Consumes: `MapPage` helpers (`newContextWithFakeTiles`, `choosePlace`), `FakeNominatim`; set-up as in `PlanStorageIT`.

- [x] **Step 1: Write the browser tests** (`ExportIT`; open the menu with the `Menu` button, click the menu item `Export tour` inside `page.waitForDownload(...)`; downloads are accepted by default, no context option needed):
  - `exportsTourAsFile`: start Zürich, destination Bern → `download.suggestedFilename()` equals `"Zürich-Bern_" + LocalDate.now() + ".TourPlaner"`; the file content (`Files.readString(download.path())`) read with RestAssured's `io.restassured.path.json.JsonPath.from(text)` (on the classpath, used by `InfoIT`; Jackson 2 `ObjectMapper` is not) has `version` 1, `plan.start.name` `"Zürich"`, `plan.destination.name` `"Bern"`.
  - `exportsEmptyTour`: no waypoints → file name `"tour_" + LocalDate.now() + ".TourPlaner"`, content has `version` 1 and an empty `plan.stops`.
  - (Compare dates with `LocalDate.now()` taken right before the click; the browser and the test share the machine's time zone.)
- [x] **Step 2: Handbook picture** `saving-export-menu`: new `@Test` in `HandbookScreenshots` — start Zürich, destination Bern, open the menu, capture.
- [x] **Step 3: Run** `./gradlew build` in `backend/` → all tests pass; then `./gradlew handbookScreenshots` → `docs/handbook/images/saving-export-menu.png` written.
- [x] **Step 4: Documentation.**
  - New chapter `03-saving-and-loading.md`: the automatic saving paragraph (moved from chapter 1, which links to chapter 3 instead) and a section **Export a tour**: menu → **Export tour**; the file lands where the browser puts downloads; name pattern with an example; the picture.
  - `README.md`: link chapter 3. Chapter 1 and the "About TourPlaner" section in chapter 2: the menu now also holds **Export tour**.
  - Glossary "Tour file": mention the `.TourPlaner` ending.
  - Epic S2.2: `Status: done`.
- [x] **Step 5: Mark this plan `Status: finished`.**
- [x] **Step 6: Commit** `feat: S2.2 browser test and documentation`.

## Outcome

- Final review: no critical findings. One finding fixed: the download URL was revoked right after the click, which can break the download in browsers that read the file later (e.g. Firefox asking where to save). It is now revoked after 40 s.
- Deferred minors: the 23:59 case of "uses the local date" does not itself catch a UTC date in UTC+14 (the other cases do); `near ` is also dropped from names the rider typed, while the spec mentions map lookups; very long names (Nominatim's full address as fallback) can exceed file name limits.
