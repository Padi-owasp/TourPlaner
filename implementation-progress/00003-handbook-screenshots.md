# S0.3 Handbook Screenshots Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Status:** in progress

**Goal:** One command (`./gradlew handbookScreenshots`) starts the packaged app, takes the handbook pictures in a headless browser with the live map, and writes them to `docs/handbook/images`; the first handbook chapter "Getting started" uses the map picture.

**Architecture:** Screenshot scenarios are JUnit tests tagged `handbook` in the integration-test source set (`@QuarkusIntegrationTest` + Playwright for Java). A dedicated Gradle `Test` task runs only that tag against the packaged jar; `quarkusIntTest` (and therefore `./gradlew build`) excludes it, so the normal build stays offline and never touches `docs/`. Map tiles are loaded live so pictures look like the product; the tool's own example data (from later stories) is fixed.

**Tech Stack:** existing Quarkus 4.0.1 / Gradle 9.9.0 / Playwright for Java 1.65.1 setup.

**Spec:** `docs/superpowers/specs/2026-11-26-tour-planner-design.md`; story S0.3 in `docs/epics/E0-foundation.md`.

## Global Constraints

- Command: `cd backend && ./gradlew handbookScreenshots`. Output: `docs/handbook/images/<name>.png`, 1280×800 viewport.
- Tag name `handbook`. The images directory reaches the tests as system property `handbook.imagesDir` (`file("../docs/handbook/images").path` in `build.gradle.kts`).
- `quarkusIntTest` excludes tag `handbook`; `handbookScreenshots` includes only it, depends on `quarkusBuild`, is never up-to-date, sets `PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1`. (Verified by spike: a custom `Test` task with `quarkusIntTest`'s `testClassesDirs`/`classpath` runs `@QuarkusIntegrationTest` against the packaged jar.)
- Screenshots wait for the first overlay tile response, then until no request has been open for 1 s (open requests counted via page events, `page.waitForCondition`). Playwright's `NETWORKIDLE` is not used: it fires once per navigation and can be reached in the pause before the overlay tiles load. No sleeps, no test hooks in production code.
- No unit tests in this story: nothing here runs outside a browser against the packaged app.
- Javadoc on the test class, `@Test` methods and package-private members (as in `MapIT`).
- Handbook text is for riders: no technical details. English.
- Branch `feature/s0.3-handbook-screenshots` from `main`.

## Review Focus

1. **Normal build accidentally takes screenshots** (needs internet, rewrites docs) → `./gradlew build` must not run `handbook`-tagged tests and must leave `docs/handbook/images` unchanged (Task 1).
2. **Picture taken before the map has loaded** (grey or half-drawn image) → wait for a live overlay tile response and until no request has been open for 1 s; three consecutive runs give pixel-identical pictures (Task 2).
3. **Tile server unreachable while regenerating** → the run fails with a clear timeout (explicit timeout on the first-tile wait). Partial base-map failures can still produce a half-drawn picture; the by-eye check in Task 2 covers that (Task 2).
4. **Stale image passes as new** (file from an earlier run already committed) → `capture` checks the freshly taken bytes before writing them to `handbook.imagesDir` (Task 2).
5. **Handbook describes route colours incorrectly** → colours taken from the Waymarked Trails legend, checked against the picture (Task 3).

---

### Task 1: Screenshot command

**Files:**
- Modify: `backend/build.gradle.kts`
- Create: `backend/src/integration-test/java/ch/tourplaner/handbook/HandbookScreenshots.java` (skeleton)

**Interfaces:**
- Produces: Gradle task `handbookScreenshots` (group `documentation`); `quarkusIntTest` excludes tag `handbook`; system property `handbook.imagesDir`.

- [x] **Step 1: Branch** `git checkout main && git pull && git checkout -b feature/s0.3-handbook-screenshots`; commit this plan with Task 1.
- [x] **Step 2: Write failing check** — `HandbookScreenshots` (`@QuarkusIntegrationTest`, `@Tag("handbook")`) with one test `imagesDirectoryIsConfigured`: `System.getProperty("handbook.imagesDir")` is not null and is an existing directory. Run `./gradlew quarkusIntTest` → FAIL: the handbook test runs in the normal build and the property is missing (exactly Review Focus 1).
- [x] **Step 3: Implement** in `build.gradle.kts`:
  ```kotlin
  val quarkusIntTest = tasks.named<Test>("quarkusIntTest") {
      environment("PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD", "1")
      useJUnitPlatform { excludeTags("handbook") }
  }
  tasks.register<Test>("handbookScreenshots") {
      group = "documentation"
      description = "Regenerates the handbook screenshots (needs internet)."
      testClassesDirs = quarkusIntTest.get().testClassesDirs
      classpath = quarkusIntTest.get().classpath
      useJUnitPlatform { includeTags("handbook") }
      dependsOn("quarkusBuild")
      outputs.upToDateWhen { false }
      environment("PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD", "1")
      systemProperty("handbook.imagesDir", file("../docs/handbook/images").path)
  }
  ```
  (merge with the existing `quarkusIntTest` block).
- [x] **Step 4: Run** `./gradlew quarkusIntTest` → PASS without `HandbookScreenshots`; `./gradlew handbookScreenshots` → PASS, `build/test-results/handbookScreenshots/` contains `HandbookScreenshots`.
- [x] **Step 5: Verify exclusion** — `./gradlew build` → BUILD SUCCESSFUL; `build/test-results/quarkusIntTest/` has `HealthIT`, `FrontendServedIT`, `MapIT` and no `HandbookScreenshots`; `git status docs/` clean.
- [x] **Step 6: Commit** "Add handbook screenshot command".

### Task 2: Map screenshot

**Files:**
- Modify: `backend/src/integration-test/java/ch/tourplaner/handbook/HandbookScreenshots.java`
- Create: `docs/handbook/images/getting-started-map.png` (generated)

**Interfaces:**
- Produces: `HandbookScreenshots.gettingStartedMap()` writing `getting-started-map.png`; private helper `capture(String name)`: `byte[] png = page.screenshot()`, assert it decodes (`ImageIO.read(new ByteArrayInputStream(png))`) to 1280×800, then `Files.write(<imagesDir>/<name>.png, png)`. Later stories add one test method per picture.

- [x] **Step 1: Write failing test** `gettingStartedMap`: shared headless Chromium (`@BeforeAll`), context viewport 1280×800; `page.waitForResponse(r -> r.url().contains("tile.waymarkedtrails.org/cycling/") && r.status() == 200, new Page.WaitForResponseOptions().setTimeout(20_000), () -> page.navigate(index))`; `page.waitForLoadState(LoadState.NETWORKIDLE)` (the first tile alone is not enough — verified); `capture("getting-started-map")`. Start with `capture` returning without taking a screenshot but asserting on `null` bytes → FAIL. Replace the Task 1 placeholder test (the directory check moves into `capture`).
- [x] **Step 2: Implement** `capture` as specified.
- [x] **Step 3: Run** `./gradlew handbookScreenshots` → PASS; open `docs/handbook/images/getting-started-map.png` and check by eye: Switzerland, grey base map, coloured cycle routes, controls and attribution visible.
- [x] **Step 4: Verify failure path** — temporarily block the overlay host in the test (`context.route("https://tile.waymarkedtrails.org/**", Route::abort)`) → run FAILS with a timeout; revert.
- [x] **Step 5: Commit** "Capture map screenshot for the handbook" (including the PNG).
- [x] **Step 6: Reliable wait** — `NETWORKIDLE` returned before all overlay tiles had loaded (missing tiles in the picture); replaced by counting open requests until 1 s of quiet. Verified: three consecutive runs pixel-identical.

### Task 3: Handbook chapter "Getting started"

**Files:**
- Create: `docs/handbook/01-getting-started.md`
- Modify: `docs/handbook/README.md` (chapter 1 becomes a link)

- [x] **Step 1: Look up** the route colours in the Waymarked Trails cycling legend (source: Waymarked Trails route style `maps/styles/inc/route_styles.inc` — international red, national blue, regional orange, local purple) and compare with the picture.
- [x] **Step 2: Write the chapter** (short, rider's view): what TourPlaner does; opening it in the browser; the map — base map, cycle route overlay and what the colours mean, labels like "EV6"; moving and zooming (drag, mouse wheel, + / − buttons, scale bar); the credit line. Picture `images/getting-started-map.png` with a one-line caption.
- [x] **Step 3: README** — chapter list item 1 links to `01-getting-started.md`.
- [x] **Step 4: Commit** "Add handbook chapter Getting started".

### Task 4: Documentation and story status

**Files:** `docs/epics/E0-foundation.md`, `.claude/CLAUDE.md`, `README.md`, this plan

- [ ] **Step 1: Story text** — S0.3 first criterion becomes: "One command starts the app and writes screenshots to `docs/handbook/images`; the map is loaded live, the tool's own example data is fixed". Status `done`.
- [ ] **Step 2: CLAUDE.md** — Build & Run: `./gradlew handbookScreenshots` (needs internet; regenerates handbook pictures; excluded from `build`). Amend the existing Definition of Done line to "…screenshots are regenerated with `./gradlew handbookScreenshots`". Browser-test line: handbook scenarios live in `backend/src/integration-test/java/ch/tourplaner/handbook`, tagged `handbook`, one method per picture, load live map tiles and run only via `handbookScreenshots`.
- [ ] **Step 3: README** — add the command to the table.
- [ ] **Step 4: Documentation check** — glossary: no new terms; design doc: no change; no unit tests (see Global Constraints). Record here. Plan status `finished`.
- [ ] **Step 5: Run** `./gradlew build` → BUILD SUCCESSFUL and `git status docs/handbook/images` clean. **Commit** "Document screenshot command; mark S0.3 done".
