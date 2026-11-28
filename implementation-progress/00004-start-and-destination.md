# S1.1 Start and Destination by Name Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Status:** finished

**Goal:** The rider types a start and a destination by name in a left sidebar, picks a place from a dropdown and sees a pin with the map centred on it. Once both are set, the map offers "Zoom to whole tour" and "Back to previous view". The sidebar header carries a hamburger menu (About), the logo and the app name.

**Architecture:** Backend: a framework-free place search domain (`Place`, `Geocoder` port, `PlaceSearch`) and a Nominatim adapter (Quarkus REST client, cache, 1 req/s throttle) behind `GET /api/places`. `GET /api/info` gives name and version (the one source of truth for the About dialog and the User-Agent). Frontend: plain TypeScript components with **one-way data flow**. A plan store holds start/destination. Components send changes to the store and redraw from it. A map navigator owns all automatic map moves and remembers one previous view.

**Tech Stack:** Quarkus 4.0.1 (`quarkus-rest-jackson`, `quarkus-rest-client-jackson`, `quarkus-cache`), WireMock `org.wiremock:wiremock-standalone:3.13.1` (integration tests only), maplibre-gl 6.19.0, Vitest/jsdom 31, Playwright for Java 1.65.1.

**Spec:** `docs/superpowers/specs/2026-11-28-s1.1-start-and-destination-design.md` (mockup sources in `docs/superpowers/specs/assets/s1.1/`); story S1.1 in `docs/epics/E1-waypoints.md`.

## Global Constraints

- Branch `feature/s1.1-start-and-destination` (exists). Never commit to `main`.
- Endpoint `GET /api/places?q=<text>` → JSON array (max 5) of `{"name","type","area","latitude","longitude"}`; `[]` = not found; blank `q` → 400 without calling Nominatim; Nominatim error/timeout → 503.
- Endpoint `GET /api/info` → `{"name":"TourPlaner","version":"<quarkus.application.version>"}`.
- Nominatim request: `GET {base}/search?q=…&format=jsonv2&limit=5&addressdetails=1&accept-language=en&viewbox=-25,72,60,34&bounded=1`.
- User-Agent: `TourPlaner/${quarkus.application.version} (+https://github.com/Padi-owasp/TourPlaner)`. Prefer `quarkus.rest-client.nominatim.user-agent`; if 4.0.1 lacks it, use `@ClientHeaderParam(name = "User-Agent", value = "${tourplaner.nominatim.user-agent}")`. The IT decides.
- At most 1 Nominatim request per second for the whole backend, measured from the **end** of the previous request to the start of the next; callers wait in line (no rejection). Cache name `places`, max 1000 entries, expire after 1 day, keyed by normalized query (trimmed, lower case, inner whitespace collapsed). Failures are not cached.
- Rest client: `quarkus.rest-client.nominatim.url=https://nominatim.openstreetmap.org`, connect timeout 3000 ms, read timeout 5000 ms.
- Packages: `ch.tourplaner.place.domain` (no Quarkus/Jakarta imports), `ch.tourplaner.place.nominatim`, `ch.tourplaner.place.api`, `ch.tourplaner.info`. Dependencies point inward to `domain` only.
- **Integration tests and the cache:** the backend cache lives across all tests that share a launched app. Every test that asserts on requests received by the fake Nominatim uses a query no other test uses.
- Tests read the app version from system property `tourplaner.version` (set by Gradle from `project.version` for `quarkusIntTest` and `handbookScreenshots`), never a literal.
- The cache is configuration (`@CacheResult` + properties), so it has no unit test; `PlaceSearchIT.cachesNormalizedQueries` covers it.
- Unit tests do not touch the file system (test JSON as Java text blocks). Fake Nominatim answers live only in `backend/src/integration-test/resources/fake-nominatim/`.
- UI copy (exact):
  - not found: `No place found for '‹query›'. Check the spelling or try a nearby town.`
  - unavailable: `Place search is not available right now. Please try again in a moment.`
  - field labels `Start`, `Destination`; section title `Waypoints`; menu entry `About TourPlaner`; tooltips `Zoom to whole tour`, `Back to previous view`, `Remove`, `Search`, `Menu`.
- Palette (CSS custom properties in `style.css`): `--night-blue #1f3b57`, `--forest-green #2f6b3f`, `--lake-blue #2b6ca3`, `--sunset-orange #e07a2f`, `--paper #f6f4ee`. Start = lake blue, destination = sunset orange.
- Sidebar 300 px wide, always visible, left; map fills the rest. Centering after a choice uses zoom 11. Zoom to tour: `fitBounds` with padding top 90, right 100, bottom 60, left 60 px (room for the map controls at the top right), max zoom 11.
- One-way data flow: no component calls another component; they talk only through the plan store or the map navigator.
- No `<dialog>.showModal()` (jsdom 31 lacks it): dialogs are plain elements with `role="dialog"`.
- Unit tests `frontend/test/`, `backend/src/test/java`; integration tests `backend/src/integration-test/java`. Tests never call real Nominatim or tile servers (handbook: fake Nominatim, live tiles).
- Javadoc/TSDoc on all non-private classes, methods and fields. Comments only for complicated code.
- Mark each step `[x]` in this file right after completing it.

## Review Focus

1. **Rider searches start and destination quickly one after another** → second search waits for the throttle instead of failing. Test: `RequestThrottleTest.secondCallWaitsForIntervalAfterFirstEnded` (Task 3) and `PlaceSearchIT.requestsAreAtLeastOneSecondApart` (Task 6).
2. **Answer from an earlier search arrives after a newer one** (slow Nominatim, rider changed the text) → the dropdown shows only the latest search's results. Test: `placeSearchField` "ignores results of an outdated search" (Task 10).
3. **Place names with umlauts and special characters** (Zürich, Genève, "St. Gallen & Appenzell") → correctly URL-encoded and shown. Test: `PlaceSearchIT.encodesSpecialCharacters` (Task 6), `placeApi` encodes the query (Task 7).
4. **Rider leaves the field with half-typed text, or picks an option with the mouse** (mousedown blurs the input before click) → blur restores the chosen name, but a mouse choice still works. Tests: `placeSearchField` "restores the chosen name on blur" and "mouse choice survives blur" (Task 10), `WaypointsIT` clicks options with a real mouse (Task 9).
5. **Nominatim result without city/state** (mountain pass, lake) → `area` shows what exists, the option never shows a dangling "·" or "null". Tests: `NominatimPlaceMapperTest.areaSkipsMissingParts` (Task 4), `placeSearchField` "option without area has no separator" (Task 10).

---

### Task 1: S0.3 review fixes

**Files:**
- Modify: `backend/src/integration-test/java/ch/tourplaner/handbook/HandbookScreenshots.java`
- Modify: `implementation-progress/00003-handbook-screenshots.md:79`
- Modify: `docs/handbook/01-getting-started.md`
- Modify: `~/.claude/projects/-workspaces-TourPlaner/memory/deferred-small-fixes.md` (and its line in `MEMORY.md`)

- [x] **Step 1: Commit this plan** — `git add implementation-progress/00004-start-and-destination.md && git commit -m "Add S1.1 iteration plan"`.
- [x] **Step 2: Named timeouts** — replace `double SETTLE_TIMEOUT_MILLIS` and the inline `20_000` by `FIRST_TILE_TIMEOUT_MILLIS = 20_000` and `QUIET_TIMEOUT_MILLIS = 30_000` (both `double`).
- [x] **Step 3: Clear timeout messages** — track open requests as `Set<Request>` (replacing the counter). Catch `com.microsoft.playwright.TimeoutError` in both waits and throw `AssertionError` with the cause. First tile: `"No cycle route tile from tile.waymarkedtrails.org within " + seconds(FIRST_TILE_TIMEOUT_MILLIS) + " s. Is the machine offline?"`. Quiet wait: `"Map did not finish loading within " + seconds(QUIET_TIMEOUT_MILLIS) + " s; still open: " + <urls of open requests>`.
- [x] **Step 4: Plan 00003** — append ` (superseded by Step 6)` to Task 2 Step 1.
- [x] **Step 5: Colour table** — Red row example: "EuroVelo routes such as EV6 along the Rhine, or Via Claudia Augusta (VCA)". Check the other rows against the picture.
- [x] **Step 6: Verify** — `cd backend && ./gradlew handbookScreenshots` → BUILD SUCCESSFUL; picture visually unchanged.
- [x] **Step 7: Memory** (done by controller) — delete `deferred-small-fixes.md` and its line in `MEMORY.md` (all four items fixed).
- [x] **Step 8: Commit** "Fix S0.3 review findings".

### Task 2: Place search domain

**Files:**
- Create: `backend/src/main/java/ch/tourplaner/place/domain/{Place,Geocoder,PlaceSearch,InvalidPlaceQueryException,GeocoderUnavailableException,package-info}.java`
- Test: `backend/src/test/java/ch/tourplaner/place/domain/PlaceSearchTest.java`

**Interfaces:**
- Produces:
  - `record Place(String name, String type, String area, double latitude, double longitude)`
  - `interface Geocoder { List<Place> search(String normalizedQuery); }` (throws `GeocoderUnavailableException`)
  - `class PlaceSearch { PlaceSearch(Geocoder geocoder); List<Place> find(String query); static String normalize(String query); static final int MAX_RESULTS = 5; }`
  - `class InvalidPlaceQueryException extends RuntimeException`, `class GeocoderUnavailableException extends RuntimeException` (message + cause constructors)

- [x] **Step 1: Failing tests** in `PlaceSearchTest` with a lambda `Geocoder` that records its argument:
  - `normalizesQueryBeforeSearching`: `find("  Bern   Bümpliz ")` → geocoder received `"bern bümpliz"`.
  - `rejectsBlankQueryWithoutSearching`: `find("   ")` and `find(null)` throw `InvalidPlaceQueryException`; geocoder never called.
  - `returnsAtMostFiveResults`: geocoder returns 7 places → `find` returns the first 5.
  - `passesUnavailabilityOn`: geocoder throws `GeocoderUnavailableException` → `find` throws it.
- [x] **Step 2: Run** `./gradlew test --tests '*PlaceSearchTest'` → FAIL (compilation).
- [x] **Step 3: Implement** the types above. `normalize`: `strip()`, lower case with `Locale.ROOT`, `\s+` → single space.
- [x] **Step 4: Run** → PASS.
- [x] **Step 5: Commit** "Add place search domain".

### Task 3: Request throttle

**Files:**
- Create: `backend/src/main/java/ch/tourplaner/place/nominatim/RequestThrottle.java`
- Test: `backend/src/test/java/ch/tourplaner/place/nominatim/RequestThrottleTest.java`

**Interfaces:**
- Produces: `class RequestThrottle { RequestThrottle(Duration interval, LongSupplier nanoClock, Sleeper sleeper); <T> T run(Supplier<T> call); interface Sleeper { void sleepNanos(long nanos) throws InterruptedException; } static RequestThrottle oncePerSecond(); }`

- [x] **Step 1: Failing tests** with a fake clock (`AtomicLong`, ms resolution); the `Sleeper` advances the clock and records each sleep; the call can advance the clock to simulate its duration:
  - `firstCallDoesNotWait`: one `run` → no sleep, returns the call's result.
  - `secondCallWaitsForIntervalAfterFirstEnded`: first call runs 0→200 ms; second `run` at 500 ms → one sleep of 700 ms.
  - `noWaitAfterIntervalPassed`: second `run` at 1 300 ms after a call that ended at 200 ms → no sleep.
  - `failedCallStillCounts`: first call throws at 200 ms → exception passes through; second `run` at 500 ms sleeps 700 ms.
  - `interruptedWaitRestoresFlagAndFails`: sleeper throws `InterruptedException` → `run` throws `GeocoderUnavailableException`, `Thread.interrupted()` is true, call not made.
- [x] **Step 2: Run** → FAIL.
- [x] **Step 3: Implement** — `synchronized run`: wait = lastEnd + interval − now; sleep if > 0; run the call; in `finally` set lastEnd = now. `oncePerSecond()` uses `System::nanoTime` and `Thread.sleep(Duration.ofNanos(…))`.
- [x] **Step 4: Run** → PASS.
- [x] **Step 5: Commit** "Add request throttle for Nominatim".

### Task 4: Nominatim answer mapping

**Files:**
- Create: `backend/src/main/java/ch/tourplaner/place/nominatim/{NominatimResult,NominatimPlaceMapper}.java`
- Test: `backend/src/test/java/ch/tourplaner/place/nominatim/NominatimPlaceMapperTest.java` (JSON as text blocks, parsed with Jackson `ObjectMapper`)

**Interfaces:**
- Produces:
  - `record NominatimResult(String name, @JsonProperty("display_name") String displayName, String addresstype, String lat, String lon, Map<String,String> address)` with `@JsonIgnoreProperties(ignoreUnknown = true)`
  - `final class NominatimPlaceMapper { static Place toPlace(NominatimResult r); }`

- [x] **Step 1: Failing tests** (text block shaped like a real `jsonv2` + `addressdetails=1` answer for Bern):
  - `mapsCityToPlace`: → `Place("Bern", "City", "Switzerland", 46.9484742, 7.4521749)` (state "Bern" equals the name).
  - `typeIsCapitalizedAddressType`: `addresstype` `"village"` → `"Village"`; missing → `"Place"`.
  - `areaSkipsMissingParts`: address only `{country: Switzerland}` → `"Switzerland"`; no address → `""`.
  - `areaJoinsStateAndCountry`: state `"Lower Saxony"`, country `"Germany"` → `"Lower Saxony, Germany"`.
  - `nameFallsBackToFirstPartOfDisplayName`: `name` blank, `display_name` `"Col du Pillon, Ormont-Dessus, Vaud, Switzerland"` → name `"Col du Pillon"`.
- [x] **Step 2: Run** → FAIL.
- [x] **Step 3: Implement** — area = `state` (if present and ≠ name) + `country`, joined by `", "`.
- [x] **Step 4: Run** → PASS.
- [x] **Step 5: Commit** "Map Nominatim answers to places".

### Task 5: Info endpoint

**Files:**
- Modify: `backend/build.gradle.kts` (add `io.quarkus:quarkus-rest-jackson`; `systemProperty("tourplaner.version", project.version.toString())` on `quarkusIntTest` and `handbookScreenshots`)
- Create: `backend/src/main/java/ch/tourplaner/info/{AppInfo,InfoResource}.java`
- Test: `backend/src/integration-test/java/ch/tourplaner/info/InfoIT.java`

**Interfaces:**
- Produces: `GET /api/info` → `record AppInfo(String name, String version)`; version from `@ConfigProperty(name = "quarkus.application.version")`.

- [x] **Step 1: Failing IT** `InfoIT.reportsNameAndVersion`: `name == "TourPlaner"`, `version == System.getProperty("tourplaner.version")`.
- [x] **Step 2: Run** `./gradlew quarkusIntTest --tests '*InfoIT'` → FAIL.
- [x] **Step 3: Implement.**
- [x] **Step 4: Run** → PASS.
- [x] **Step 5: Commit** "Add info endpoint".

### Task 6: Place search endpoint with Nominatim

**Files:**
- Modify: `backend/build.gradle.kts` (add `io.quarkus:quarkus-rest-client-jackson`, `io.quarkus:quarkus-cache`, `integrationTestImplementation("org.wiremock:wiremock-standalone:3.13.1")`), `backend/src/main/resources/application.properties`
- Create: `backend/src/main/java/ch/tourplaner/place/nominatim/{NominatimClient,NominatimGeocoder}.java`, `backend/src/main/java/ch/tourplaner/place/api/{PlaceResource,PlaceSearchProducer,PlaceErrorMappers}.java`
- Test: `backend/src/test/java/ch/tourplaner/place/nominatim/NominatimGeocoderTest.java`
- Create (IT): `backend/src/integration-test/java/ch/tourplaner/{FakeNominatim,InjectFakeNominatim}.java`, `.../place/PlaceSearchIT.java`, resources `backend/src/integration-test/resources/fake-nominatim/{zurich,bern,sion,geneve,lausanne,thun,biel,empty}.json`

**Interfaces:**
- Consumes: Tasks 2–4.
- Produces:
  - `@RegisterRestClient(configKey = "nominatim") interface NominatimClient` — `@GET @Path("/search") List<NominatimResult> search(@RestQuery String q, @RestQuery String format, @RestQuery int limit, @RestQuery int addressdetails, @RestQuery("accept-language") String acceptLanguage, @RestQuery String viewbox, @RestQuery int bounded)`.
  - `@ApplicationScoped class NominatimGeocoder implements Geocoder` — `@Inject NominatimGeocoder(@RestClient NominatimClient client)` delegating to package-private `NominatimGeocoder(NominatimClient client, RequestThrottle throttle)`; `@CacheResult(cacheName = "places")` on `search`; calls the client inside `throttle.run(…)`; `ProcessingException`/`WebApplicationException` → `GeocoderUnavailableException`.
  - `PlaceSearchProducer` — `@Produces @Singleton PlaceSearch` from the `Geocoder` bean.
  - `PlaceErrorMappers` — `@ServerExceptionMapper`: `InvalidPlaceQueryException` → 400, `GeocoderUnavailableException` → 503 (also `CacheException` whose cause is `GeocoderUnavailableException`, if the IT shows wrapping).
  - `FakeNominatim implements QuarkusTestResourceLifecycleManager` — starts WireMock on a dynamic port; in `start()` registers all stubs: `q=zürich|bern|sion|genève|lausanne|thun|biel` → matching file, `q=broken` → 500, `q=slow` → 2 s delay, any other → `empty.json`; returns config `quarkus.rest-client.nominatim.url=<wiremock url>`, `quarkus.rest-client.nominatim.read-timeout=1000`; `inject(TestInjector)` injects the `WireMockServer` into fields annotated `@InjectFakeNominatim`. Test classes use `@WithTestResource(FakeNominatim.class)`.

- [x] **Step 1: Failing unit tests** `NominatimGeocoderTest` (fake `NominatimClient`, throttle with fake clock): maps results to places; sends `format=jsonv2`, `limit=5`, `addressdetails=1`, `acceptLanguage=en`, `viewbox=-25,72,60,34`, `bounded=1`; `ProcessingException` → `GeocoderUnavailableException`; `WebApplicationException` (500) → `GeocoderUnavailableException`; the call happens inside the throttle (fake throttle records).
- [x] **Step 2: Failing ITs** `PlaceSearchIT` (`@QuarkusIntegrationTest @WithTestResource(FakeNominatim.class)`, REST-assured; `@BeforeEach` resets the WireMock request log; each query used by one test only):
  - `findsPlaces`: `q=Bern` → 200, `[0].name == "Bern"`, `[0].area == "Switzerland"`, size ≤ 5.
  - `sendsPolicyConformRequest`: `q=Sion` → fake received `/search` with `format=jsonv2`, `limit=5`, `addressdetails=1`, `accept-language=en`, `viewbox=-25,72,60,34`, `bounded=1` and header `User-Agent` equal to `"TourPlaner/" + version + " (+https://github.com/Padi-owasp/TourPlaner)"`.
  - `unknownPlaceGivesEmptyList`: `q=Brnxq` → 200, `[]`.
  - `blankQueryIsRejected`: `q=%20` → 400; fake received nothing.
  - `cachesNormalizedQueries`: `q=Lausanne` then `q=%20lausanne%20` → fake received exactly 1 request.
  - `requestsAreAtLeastOneSecondApart`: `q=Thun` then `q=Biel` → logged request times ≥ 1 000 ms apart.
  - `encodesSpecialCharacters`: `q=Genève` → fake received `q=genève` (decoded), response `[0].name == "Genève"`.
  - `unavailableNominatimGives503`: `q=broken` → 503; `q=slow` → 503.
- [x] **Step 3: Run** `./gradlew test --tests '*NominatimGeocoderTest'` and `./gradlew quarkusIntTest --tests '*PlaceSearchIT'` → FAIL.
- [x] **Step 4: Implement** the production classes and properties (`quarkus.cache.caffeine."places".maximum-size=1000`, `quarkus.cache.caffeine."places".expire-after-write=P1D`, timeouts and URL from Global Constraints).
- [x] **Step 5: Run** → PASS; then `./gradlew build` → BUILD SUCCESSFUL.
- [x] **Step 6: Commit** "Add place search endpoint backed by Nominatim".

### Task 7: Plan store and API client

**Files:**
- Create: `frontend/src/plan/planStore.ts`, `frontend/src/api/backendApi.ts`
- Test: `frontend/test/plan/planStore.test.ts`, `frontend/test/api/backendApi.test.ts`

**Interfaces:**
- Produces:
  - `type Place = { name: string; type: string; area: string; latitude: number; longitude: number }`
  - `type WaypointRole = 'start' | 'destination'`; `type Plan = Readonly<Partial<Record<WaypointRole, Place>>>`
  - `interface PlanStore { plan(): Plan; setWaypoint(role: WaypointRole, place: Place): void; clearWaypoint(role: WaypointRole): void; subscribe(listener: (plan: Plan) => void): () => void }`; `createPlanStore(): PlanStore`
  - `searchPlaces(query: string, fetchFn: typeof fetch = fetch): Promise<Place[]>`; `class PlaceSearchUnavailableError extends Error`
  - `type AppInfo = { name: string; version: string }`; `fetchAppInfo(fetchFn: typeof fetch = fetch): Promise<AppInfo>`

- [x] **Step 1: Failing tests**:
  - store: starts empty; `setWaypoint('start', bern)` notifies subscribers with `{ start: bern }`; `clearWaypoint` notifies with `start` absent; unsubscribe stops notifications; `plan()` returns a new object per change (old snapshot unchanged).
  - api: calls `/api/places?q=St.%20Gallen%20%26%20Appenzell` for `"St. Gallen & Appenzell"`; returns parsed places; status 503, status 500, status 400, invalid JSON and fetch rejection → all reject with `PlaceSearchUnavailableError`; `fetchAppInfo` reads `/api/info`.
- [x] **Step 2: Run** `cd frontend && npm test` → FAIL.
- [x] **Step 3: Implement.**
- [x] **Step 4: Run** → PASS.
- [x] **Step 5: Commit** "Add plan store and backend API client".

### Task 8: Sidebar, header, menu and About

**Files:**
- Modify: `frontend/src/appShell.ts`, `frontend/src/style.css`, `frontend/src/main.ts`, `frontend/public/favicon.svg` (logo B, simplified)
- Create: `frontend/src/ui/icons.ts`, `frontend/src/ui/header.ts`, `frontend/src/ui/aboutDialog.ts`
- Modify: `backend/src/integration-test/java/ch/tourplaner/MapIT.java` (`showsTheMap`)
- Test: `frontend/test/appShell.test.ts` (rewrite), `frontend/test/ui/header.test.ts`, `frontend/test/ui/aboutDialog.test.ts`

**Interfaces:**
- Consumes: `fetchAppInfo`, `AppInfo`.
- Produces:
  - `icons.ts`: `LOGO_SVG`, `pinSvg(color: string): string`, `ZOOM_TO_TOUR_SVG`, `BACK_TO_VIEW_SVG`, `MENU_SVG` (logo and map icons copied from `docs/superpowers/specs/assets/s1.1/` — logo option B small version, zoom-icons B "tour" and C "back"; pin = the logo's pin path filled solid).
  - `renderAppShell(root: HTMLElement): { headerSlot: HTMLElement; sidebarContent: HTMLElement; map: HTMLElement }` — `<aside class="sidebar">` with an empty header slot and `.sidebar-content`, plus `<div id="map">`; no `h1`.
  - `renderHeader(onAbout: () => void): HTMLElement` — button `aria-label="Menu"` toggles a menu (`role="menu"`) with one item `About TourPlaner`; Escape or click outside closes it. `main.ts` puts it into `headerSlot`.
  - `createAboutDialog(loadInfo: () => Promise<AppInfo>): { element: HTMLElement; open(): Promise<void> }` — `role="dialog"`, shows "TourPlaner" and "Version ‹version›"; close button and Escape close it.

- [x] **Step 1: Failing tests**: shell has `aside.sidebar` with header slot and `.sidebar-content`, and `#map`; header shows logo (`svg`) and text `TourPlaner`; menu hidden → click Menu → `About TourPlaner` visible → click it → `onAbout` called and menu closes; Escape and click outside close the menu; About dialog shows name and version from `loadInfo` and closes with the button and Escape.
- [x] **Step 2: Run** → FAIL.
- [x] **Step 3: Implement**; CSS: palette variables, sidebar 300 px on `--paper`, `#app` as row flex, header white with bottom border.
- [x] **Step 4: Run** → PASS; `npm run build` → OK.
- [x] **Step 5: Adapt `MapIT.showsTheMap`** — Javadoc "The map fills the page beside the sidebar."; asserts map width ≥ 900 px and height ≥ 790 px. Run `./gradlew quarkusIntTest --tests '*MapIT'` → PASS.
- [x] **Step 6: Commit** "Add sidebar with header, menu and About dialog".

### Task 9: Browser test for waypoints (written first, fails)

**Files:**
- Create: `backend/src/integration-test/java/ch/tourplaner/WaypointsIT.java` (`@QuarkusIntegrationTest @WithTestResource(FakeNominatim.class)`; fake tiles and browser setup as in `MapIT`; real mouse clicks)

- [x] **Step 1: Write tests** (no sleeps; wait with `page.waitForCondition`/`waitForFunction` polling pin positions):
  - `choosingAPlaceSetsPinAndCentresMap`: type `Zürich` in Start, Enter → option `Zürich` visible → click → `.waypoint-pin--start` visible and, once settled, within ±40 px of the map's centre.
  - `unknownPlaceShowsMessage`: Destination `Brn`, Enter → text `No place found for 'Brn'.` visible.
  - `zoomToTourAndBack`: set Zürich, then Bern (wait until the Bern pin is centred) → buttons `Zoom to whole tour` / `Back to previous view` visible; record the Bern pin position; click Zoom → wait until both pins are inside the map's box; click Back → wait until the Bern pin is back at the recorded position (±5 px).
  - `aboutShowsVersion`: Menu → About TourPlaner → dialog contains `System.getProperty("tourplaner.version")`.
- [x] **Step 2: Run** `./gradlew quarkusIntTest --tests '*WaypointsIT'` → FAIL except `aboutShowsVersion` (no fields yet). Note in this step which tests fail.
- [x] **Step 3: Commit** "Add browser test for start and destination".

### Task 10: Place search field and waypoint panel

**Files:**
- Create: `frontend/src/ui/placeSearchField.ts`, `frontend/src/ui/waypointPanel.ts`
- Modify: `frontend/src/main.ts`, `frontend/src/style.css`
- Test: `frontend/test/ui/placeSearchField.test.ts`, `frontend/test/ui/waypointPanel.test.ts`

**Interfaces:**
- Consumes: `PlanStore`, `Place`, `WaypointRole`, `searchPlaces`, `PlaceSearchUnavailableError`, `icons.ts`.
- Produces:
  - `createPlaceSearchField(options: { role: WaypointRole; label: string; store: PlanStore; search: (q: string) => Promise<Place[]> }): HTMLElement` — label with coloured dot, `input`, buttons `Search` and `Remove` (✕, shown only when a place is set), dropdown `role="listbox"` with options `"<name>"` + `"<type> · <area>"` (just `"<type>"` when area is empty), message element `role="status"`.
  - `renderWaypointPanel(store: PlanStore, search: (q: string) => Promise<Place[]>): HTMLElement` — section titled `Waypoints` with Start and Destination fields.

- [x] **Step 1: Failing tests** for the field (fake `search` returning controllable promises):
  - Enter runs `search` with the input text; while pending, the field has `aria-busy="true"` and the Search button shows a spinner (CSS on `[aria-busy=true]`); the Search button does the same.
  - results appear as options; clicking one calls `store.setWaypoint(role, place)`, the input shows the place name, the dropdown closes.
  - mouse choice survives blur: dispatch `mousedown` → input `blur` → `click` on an option → place chosen (options call `preventDefault()` on `mousedown`).
  - option without area has no separator.
  - ArrowDown/ArrowUp move the active option (`aria-selected`), Enter chooses it, Escape closes the dropdown and leaves the store unchanged.
  - empty result → message `No place found for 'Brn'. Check the spelling or try a nearby town.`; store unchanged.
  - any rejection (`PlaceSearchUnavailableError` or other `Error`) → unavailable message; `aria-busy` cleared; store unchanged.
  - ignores results of an outdated search: search A pending, search B started, A resolves after B → only B's results shown.
  - restores the chosen name on blur: place set, user types "Bas", focus leaves → input shows the place name again; store unchanged.
  - Remove button and Enter on an empty input call `store.clearWaypoint(role)`; Enter on empty input does not call `search`.
  - redraws from the store: `store.setWaypoint` from outside updates the input text.
  - clicking outside closes the dropdown.
  - panel: title `Waypoints`, a `Start` and a `Destination` field.
- [x] **Step 2: Run** → FAIL.
- [x] **Step 3: Implement**; wire into `main.ts`: `createPlanStore()`, panel into `sidebarContent`.
- [x] **Step 4: Run** → PASS; `npm run build` → OK; `WaypointsIT.unknownPlaceShowsMessage` → PASS.
- [x] **Step 5: Commit** "Add start and destination search fields".

### Task 11: Pins, map navigator and tour view buttons

**Files:**
- Create: `frontend/src/map/mapNavigator.ts`, `frontend/src/map/waypointPins.ts`, `frontend/src/map/tourViewControl.ts`
- Modify: `frontend/src/main.ts`, `frontend/src/style.css`
- Test: `frontend/test/map/mapNavigator.test.ts`, `frontend/test/map/tourViewControl.test.ts`, `frontend/test/map/waypointPins.test.ts`

**Interfaces:**
- Consumes: `PlanStore`, `Place`, `WaypointRole`, `pinSvg`, `ZOOM_TO_TOUR_SVG`, `BACK_TO_VIEW_SVG`.
- Produces:
  - `type MapView = { center: [number, number]; zoom: number }`; `type NavigableMap = Pick<MapLibreMap, 'getCenter' | 'getZoom' | 'easeTo' | 'fitBounds'>`
  - `interface MapNavigator { centerOn(place: Place): void; zoomToTour(places: Place[]): void; back(): void; canGoBack(): boolean; onChange(listener: () => void): () => void }`; `createMapNavigator(map: NavigableMap): MapNavigator`
  - `syncWaypointPins(store: PlanStore, navigator: MapNavigator, addPin: (role: WaypointRole, place: Place) => { remove(): void }): void` — on each store change: for every role whose place changed, remove the old pin, add the new one and `navigator.centerOn(place)`; removed place → remove pin only. (`main.ts` passes an `addPin` that creates a MapLibre `Marker` with `element` from `pinSvg`, `anchor: 'bottom'`, class `waypoint-pin waypoint-pin--<role>`.)
  - `class TourViewControl implements IControl` — `constructor(store: PlanStore, navigator: MapNavigator)`; `onAdd`/`onRemove`; two buttons with `title`/`aria-label` `Zoom to whole tour` and `Back to previous view`; container hidden unless start and destination are set; Back `disabled` unless `navigator.canGoBack()`.

- [x] **Step 1: Failing tests** (fake `NavigableMap` recording calls):
  - navigator: `centerOn` remembers the current view and calls `easeTo({center:[lon,lat], zoom: 11})`; `zoomToTour([zurich, bern])` remembers and calls `fitBounds([[minLon,minLat],[maxLon,maxLat]], {padding: 60, maxZoom: 11})`; `back()` calls `easeTo` with the remembered view, then `canGoBack()` is false; only one view is kept (two moves, back → view before the second move); `onChange` fires when `canGoBack` changes.
  - pins: setting start adds a start pin and centres; replacing start removes the old pin first; clearing removes the pin without centring; setting destination does not touch the start pin.
  - control: hidden with only a start; visible with both; Zoom calls `zoomToTour` with both places; Back disabled initially, enabled after `onChange` with `canGoBack() == true`, click calls `back()`.
- [x] **Step 2: Run** → FAIL.
- [x] **Step 3: Implement**; `main.ts` adds `TourViewControl` at `top-right` below the zoom buttons. Pin CSS: 28×36 px, drop shadow.
- [x] **Step 4: Run** → PASS; `npm run build` → OK.
- [x] **Step 5: Run** `./gradlew build` → BUILD SUCCESSFUL, all of `WaypointsIT` passes.
- [x] **Step 6: Commit** "Show waypoint pins and tour view buttons".

### Task 12: Handbook and documentation

**Files:**
- Modify: `backend/src/integration-test/java/ch/tourplaner/handbook/HandbookScreenshots.java` (add `@WithTestResource(FakeNominatim.class)`; tiles stay live)
- Create: `docs/handbook/02-waypoints.md`, `docs/architecture.md`
- Modify: `docs/handbook/README.md`, `docs/handbook/01-getting-started.md`, `docs/glossary.md`, `docs/epics/E1-waypoints.md`, `docs/superpowers/specs/2026-11-26-tour-planner-design.md` (link to `docs/architecture.md`), this plan

- [x] **Step 1: Screenshot scenarios** — `waypointsSearch` (Start = Zürich chosen, "Bern" searched in Destination with dropdown open) and `waypointsStartAndDestination` (both set, after "Zoom to whole tour"). Each waits for live tiles to be quiet, as in `gettingStartedMap`.
- [x] **Step 2: Run** `./gradlew handbookScreenshots` → BUILD SUCCESSFUL; inspect the three pictures by eye (getting-started now shows the sidebar).
- [x] **Step 3: Handbook chapter 2 "Waypoints"** — choosing start and destination by name, picking from the list, what the message means, changing or removing a place (✕), the two map buttons, the About entry. Rider language only, no technical details. Link it in `README.md`; in chapter 1, mention the sidebar and the menu.
- [x] **Step 4: `docs/architecture.md`** — modules, backend packages and their dependency direction, the place search flow (mermaid), how Nominatim's usage policy is respected (1 req/s, identifying label, cache, Europe limit), and the frontend's one-way data flow rule with the E4 checkpoint. Short, no implementation details.
- [x] **Step 5: Glossary** — add "Pin: the marker showing a waypoint on the map (blue = start, orange = destination)". Check that the other terms still fit.
- [x] **Step 6: Story status** — S1.1 `Status: done`.
- [x] **Step 7: Final check** — `./gradlew build` → BUILD SUCCESSFUL; set this plan's **Status:** finished.
- [x] **Step 8: Commit** "Document start and destination".
