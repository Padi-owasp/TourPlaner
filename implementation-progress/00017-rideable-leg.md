# S4.2 Rideable Leg Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Status:** finished

**Goal:** Every leg is one continuous line: gaps between waypoints and sections are filled by bike routing, drawn differently from official routes, and saved in the tour.

**Architecture:** The backend gets a feature `waycalc` that calculates a quiet way between two points through a replaceable `BikeRouter`; the first adapter uses the public BRouter server. The browser finds the gaps of the plan, asks for one way at a time once the sections have been made to meet, and stores the lines in the plan (format version 3). A refactoring without behaviour change comes first (Tasks 1 and 2).

**Tech Stack:** Java 25, Quarkus REST and REST client, quarkus-cache, JTS (already used); TypeScript, Vitest/jsdom, MapLibre GL; WireMock and Playwright for Java in integration tests. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-31-s4.2-rideable-leg-design.md`; story S4.2 in `docs/epics/E4-tour-building.md`.

## Global Constraints

- Branch `feat/s4.2-rideable-leg` (exists, created from `main` after S4.1 was merged). Never commit to `main`.
- A gap is a distance of more than `TOUCH_M` (20 m, `meetingPoint.ts`). Shorter distances above 0 are joined by a straight line.
- Gap ends are rounded to 5 decimals; a fill belongs to the gap whose rounded ends equal its first and last point, in that direction.
- BRouter: `GET /brouter?lonlats=<lon>,<lat>|<lon>,<lat>&profile=trekking&alternativeidx=0&format=geojson`, base URL `https://brouter.de`, the User-Agent of the other clients. At least 1 s between calls, 4 attempts, waiting 2, 4 and 8 s between them, connect timeout 3 s, read timeout 15 s. Cache: 500 entries, 1 day; failures are not cached.
- `tourplaner.routing.engine=brouter` selects the adapter. No term of a routing service appears outside its adapter package and `application.properties`.
- Lines are simplified with 10 m tolerance (Web Mercator metres, as for routes) and rounded to 5 decimals.
- A way starting or ending more than 500 m from the requested point is no path.
- The browser asks for one gap at a time.
- No test calls a public service, except `handbookScreenshots`.
- Copy: `Some gaps could not be routed.` with button `Try again`; `Some gaps have no way for bikes. Add a stop or a section there.`
- TSDoc/Javadoc on all non-private members; comments only for complicated code. Mark each step `[x]` right after completing it.

## Review Focus

1. **The rider types a place while a fill arrives:** text and focus stay. Test in Task 8 (`typingSurvivesAnArrivingFill`).
2. **A point far from any road** (lake, sea, mountain): BRouter silently moves it to a road; the gap must stay dashed instead of showing a made-up straight stretch. Test in Task 3 (`aWayFarFromTheRequestedPointIsNoPath`).
3. **A round trip without stops, or two waypoints at the same place:** no gap, no request, no notice. Test in Task 5 (`has no gap between waypoints at the same place`).
4. **The rider changes the tour while requests run:** late answers are dropped and the queue goes on with the current gaps. Tests in Task 6 (`drops the answer for a gap that is gone`, `goes on with the gaps of a tour loaded meanwhile`).
5. **The tour is turned around:** one-way streets make the way back different, so gaps are routed again instead of reversed. Test in Task 5 (`does not use a fill in the other direction`).

---

### Task 1: Package `geo` and wiring in `config` (refactoring)

**Files** (below `backend/src/{main,test}/java/ch/tourplaner/`):
- Create: `geo/package-info.java`, `geo/DegreesText.java`, `place/config/package-info.java`, `route/config/package-info.java`
- Move: `place/domain/Coordinates` → `geo`; `route/waymarked/WebMercator` → `geo` (class and methods become public); `place/api/PlaceSearchProducer` → `place/config`; `route/api/RouteFinderProducer` → `route/config`
- Modify: `place/domain/PlaceSearch.java`, imports of the moved classes
- Test: `geo/CoordinatesTest`, `geo/DegreesTextTest`, `geo/WebMercatorTest` (moved), `place/domain/PlaceSearchTest`

**Interfaces:**
- Produces:
  - `geo.Coordinates(double latitude, double longitude)`: throws `IllegalArgumentException` if out of range or NaN; `double distanceTo(Coordinates other)` in metres (haversine, earth radius 6 371 008.8 m). `parse` and `rounded` are gone.
  - `geo.DegreesText.parse(String text, String name)`: `double`; the existing `parseDegrees` with `IllegalArgumentException`, same messages.
  - `PlaceSearch.at(String, String)` is unchanged for callers: it parses, rounds to 3 decimals itself (private) and turns `IllegalArgumentException` into `InvalidPlaceQueryException`.

- [x] **Step 1:** Run `./gradlew test` in `backend/` → green baseline.
- [x] **Step 2: Write the failing tests.** Move the existing assertions to their new places: range tests to `CoordinatesTest` (now `IllegalArgumentException`), parse tests to `DegreesTextTest`. New: `CoordinatesTest.measuresTheDistance` (47.3769/8.5417 to 46.9480/7.4474 is 95 km ± 1 km); `PlaceSearchTest.roundsThePositionToThreeDecimals` and `rejectsAnInvalidPosition` (null, `"abc"`, latitude `"91"` → `InvalidPlaceQueryException`), unless it already covers them.
- [x] **Step 3:** Move and change the classes. `route.domain.BoundingBox` keeps its own parsing, which accepts other number forms.
- [x] **Step 4:** Run `./gradlew test quarkusIntTest --tests '*Place*' --tests '*RoutesIT'` → passes; the integration tests are unchanged.
- [x] **Step 5: Commit** `refactor: move coordinates to geo and wiring to config packages`.

### Task 2: Split `WaymarkedRouteMapper` (refactoring)

The mapper does three jobs. Afterwards each has one place:

| Job | Class |
|---|---|
| Read the ways from the JSON tree | `route.waymarked.WaymarkedWayReader` (new) |
| Join ways into few lines | `geo.LineJoiner` (new) |
| Simplify, convert to degrees, round | `geo.LineSimplifier` (new) |
| Ids, names, levels; put the route together | `WaymarkedRouteMapper` (what remains) |

**Files:**
- Create: `route/waymarked/WaymarkedWayReader.java`, `geo/LineJoiner.java`, `geo/LineSimplifier.java`
- Modify: `route/waymarked/WaymarkedRouteMapper.java`
- Test: `route/waymarked/WaymarkedWayReaderTest`, `geo/LineJoinerTest`, `geo/LineSimplifierTest`; `WaymarkedRouteMapperTest` stays unchanged and green

**Interfaces:**
- Produces:
  - `WaymarkedWayReader.ways(JsonNode routeTree)`: `List<LineString>` in Web Mercator metres (package-private; the code of `collectWays` and `coordinates`, same exceptions).
  - `LineJoiner.join(List<LineString> lines)`: `List<LineString>`, cut at junctions, joined at shared ends; empty for an empty list. Keeps the comment explaining the noding.
  - `LineSimplifier.simplify(LineString mercator, double toleranceMetres)`: `List<Coordinates>` rounded to 5 decimals.
  - `LineSimplifier.simplify(List<Coordinates> line, double toleranceMetres)`: `List<Coordinates>`, the same for a line in degrees (at least 2 points).
- The mapper turns `Coordinates` into `Route`'s `[longitude, latitude]` arrays and still wraps unexpected `RuntimeException`s in `RouteServiceUnavailableException`.

- [x] **Step 1: Write the failing tests:** `LineJoinerTest`: `joinsLinesSharingEnds` (2 lines → 1), `cutsALineWhereAnotherStarts` (T junction → 3 lines), `joinsNothingFromNothing`. `LineSimplifierTest`: `dropsPointsWithinTheTolerance`, `keepsPointsBeyondTheTolerance`, `keepsBothEnds`, `roundsToFiveDecimals`. `WaymarkedWayReaderTest`: `readsTheWaysOfAllParts`, `skipsWaysWithFewerThanTwoPoints`, `rejectsAWayWithoutCoordinates`, `rejectsANonFinitePoint`.
- [x] **Step 2:** Run `./gradlew test` → the new tests fail.
- [x] **Step 3:** Move the code; the mapper keeps no JTS operation and no geometry constant.
- [x] **Step 4:** Run `./gradlew test quarkusIntTest --tests '*RoutesIT'` → passes, `WaymarkedRouteMapperTest` without a change.
- [x] **Step 5: Commit** `refactor: separate reading, joining and simplifying of route lines`.

### Task 3: Calculate a way (domain and BRouter adapter)

**Files:**
- Create: `waycalc/domain/{BikeRouter,RoutingResult,BikeRouterUnavailableException,WayCalculator,package-info}.java`, `waycalc/brouter/{BRouterClient,BRouterBikeRouter,BRouterMapper,package-info}.java`
- Modify: `backend/src/main/resources/application.properties`
- Test: `waycalc/domain/WayCalculatorTest`, `waycalc/BikeRouterContract` (abstract), `waycalc/brouter/{BRouterBikeRouterTest,BRouterMapperTest}`, fixture `backend/src/test/resources/brouter/way-small.json`

**Interfaces:**
- Consumes: `geo.*` (Tasks 1, 2), `RequestThrottle` and its `Sleeper`.
- Produces:
  - `BikeRouter` and `RoutingResult` exactly as in the spec, public.
  - `WayCalculator(BikeRouter router, double toleranceMetres)` with `RoutingResult way(Coordinates from, Coordinates to)`: passes `NoPath` and `TooFar` on; a `Path` whose first or last point is more than 500 m from `from` or `to` becomes `NoPath`; otherwise the simplified line, with `from` and `to` added as first and last point where they differ.
  - `BRouterBikeRouter implements BikeRouter`: `@ApplicationScoped @Identifier("brouter")` (`io.smallrye.common.annotation`), `@CacheResult(cacheName = "ways")`. A second constructor takes client, throttle, `Sleeper`, attempts and first delay for tests. The throttle is held per attempt, not while waiting between attempts.
  - `BRouterMapper.path(JsonNode answer)`: `RoutingResult.Path`; the points are `[lon, lat, elevation]`, elevation is ignored; an answer without a LineString of at least 2 finite points throws `BikeRouterUnavailableException`.
- Error answers are plain text with status 400. Permanent → `NoPath`: the text contains `not mapped in existing datafile`, `island detected`, `no track found`, or matches `datafile .* not found`. Everything else (such as `operation killed by thread-priority-watchdog`), other statuses and timeouts are temporary: try again, then throw.
- BRouter has no answer meaning "too far", so this adapter never returns `TooFar`.

- [x] **Step 1: Write the failing tests**
  - `WayCalculatorTest` (fake router as a lambda): `attachesTheWayToBothEnds`; `addsNoPointWhereTheWayAlreadyStarts`; `simplifiesTheWay`; `aWayFarFromTheRequestedPointIsNoPath` (first point 600 m away; also for the last); `passesOnThatThereIsNoWay` (`NoPath`, `TooFar`).
  - `BikeRouterContract`, for every adapter, with abstract methods to create a router whose service answers a way, a permanent and a temporary failure: `answersAWayFromStartToEnd`; `answersNoPathForAPermanentFailure`; `throwsUnavailableForATemporaryFailure`.
  - `BRouterBikeRouterTest extends BikeRouterContract` (fake `BRouterClient`): `triesAgainWhenTheServerIsBusy` (busy twice, then a way → `Path`, 3 calls, waits 2 s and 4 s); `givesUpAfterFourAttempts`; `doesNotTryAgainWithoutAPath` (1 call); `asksInLongitudeLatitudeOrder` (`lonlats` is `7.4474,46.948|7.5,46.93`, independent of the default locale).
  - `BRouterMapperTest`: `readsTheLine`, `rejectsAnAnswerWithoutLine`, and a parameterized test of the permanent and temporary error texts above.
- [x] **Step 2:** Run `./gradlew test` → the new tests fail.
- [x] **Step 3:** Implement, with the values of the Global Constraints in `application.properties` (`quarkus.rest-client.brouter.*`, `quarkus.cache.caffeine."ways".*`, `tourplaner.routing.brouter.{profile,attempts,first-retry-delay}`).
- [x] **Step 4:** Run `./gradlew test` → passes.
- [x] **Step 5: Commit** `feat: calculate a way between two points with BRouter`.

### Task 4: REST endpoint and choice of the engine

**Files:**
- Create: `waycalc/api/{WayCalcResource,WayJson,WayCalcErrorMappers,package-info}.java`, `waycalc/config/{WayCalculatorProducer,package-info}.java`
- Create (integration-test): `FakeBRouter.java`, `InjectFakeBRouter.java` (modelled on `FakeWaymarkedTrails`), `waycalc/WayCalcIT.java`
- Test: `waycalc/config/WayCalculatorProducerTest`

**Interfaces:**
- Consumes: `WayCalculator`, `BikeRouter` (Task 3), `DegreesText` (Task 1).
- Produces:
  - `GET /api/route-calc?fromLat=&fromLon=&toLat=&toLon=` → 200 `{"result":"path","line":[[lon,lat],…]}`, `{"result":"no-path"}` or `{"result":"too-far"}` (no `line`); 400 for missing or invalid coordinates (mapped in the resource, so no global mapper for `IllegalArgumentException`); 503 for `BikeRouterUnavailableException`.
  - `WayCalculatorProducer`: picks the bean by `@Identifier` from an `@Any Instance<BikeRouter>`; package-private `static BikeRouter choose(String engine, Function<String, Optional<BikeRouter>> byName)` throws `IllegalStateException("Unknown routing engine: <engine>")`.
  - `FakeBRouter`: by default answers a straight line between the requested points (WireMock response transformer, one middle point); `busy()` and `noPath()` stubs with the texts from Task 3; `slow(Duration)` for the browser tests. Sets the client's URL and `tourplaner.routing.brouter.first-retry-delay` to 10 ms.

- [x] **Step 1: Write the failing tests**
  - `WayCalculatorProducerTest`: `choosesTheEngineByName`, `rejectsAnUnknownEngine`.
  - `WayCalcIT` (own coordinates per test, because of the cache): `answersTheWay` (line starts and ends exactly at the given points; the request has `profile=trekking`, `format=geojson` and a User-Agent `TourPlaner/.*`); `answersNoPath`; `busyServerIsUnavailable` (503 after 4 requests); `sameWayIsAskedOnce` (two calls, 1 request); `anUnavailableAnswerIsNotKept`; `invalidCoordinatesAreRejected` (missing, `abc`, latitude 91 → 400, no request).
- [x] **Step 2:** Run `./gradlew test quarkusIntTest --tests '*WayCalc*'` → the new tests fail.
- [x] **Step 3:** Implement.
- [x] **Step 4:** Run the same command → passes.
- [x] **Step 5: Commit** `feat: offer way calculation to the frontend`.

### Task 5: Gaps and fills in the plan

**Files** (below `frontend/`):
- Create: `src/route/gaps.ts`
- Modify: `src/plan/plan.ts`, `src/plan/planStore.ts`, `src/plan/planFormat.ts`
- Test: `test/route/gaps.test.ts`, `test/plan/planStore.sections.test.ts`, `test/plan/planFormat.test.ts`; `backend/src/integration-test/java/ch/tourplaner/{ExportIT,ImportIT}.java`

**Interfaces:**
- Produces:
  - `plan.ts`: `type GapFill = readonly LngLat[]`; `Plan` gets `fills?: readonly GapFill[]` (absent while there are none).
  - `PlanStore.setFills(fills: readonly GapFill[]): void`: notifies as `edit`; the same array notifies nobody; an empty list removes the field.
  - `gaps.ts`:
    ```ts
    /** A stretch of the leg between two waypoints that no section covers. */
    export type Gap = Readonly<{ from: string; to: string; start: LngLat; end: LngLat }>;
    /** Identifies a gap by its ends and direction. */
    export function gapKey(line: readonly LngLat[]): string;
    /** The gaps of all legs in tour order, longer than TOUCH_M. */
    export function gapsOf(plan: Plan): Gap[];
    /** The fill stored for the gap, if any. */
    export function fillOf(plan: Plan, gap: Gap): GapFill | undefined;
    /** Straight lines over the distances of more than 0 and up to TOUCH_M. */
    export function joinsOf(plan: Plan): LngLat[][];
    ```
    `from` and `to` are waypoint ids; `start` and `end` are rounded to 5 decimals.
  - Format version 3 writes `fills`; versions 1 and 2 are read without fills. A fill that is not a list of at least 2 points makes the file unreadable, like an invalid section.

- [x] **Step 1: Write the failing tests**
  - `gaps.test.ts` (helpers of `geometry.ts`): `is one gap from waypoint to waypoint without sections`; `finds the gaps before, between and after sections`; `has no gap where sections meet within 20 m` (15 m apart → no gap, one join); `has no gap between waypoints at the same place`; `has no gap with fewer than two waypoints`; `finds the fill of a gap`; `does not use a fill in the other direction`.
  - `planStore.sections.test.ts`: `sets the fills and notifies once`; `keeps the fills through every other change` (update, addStop, move, remove, turnAround, addSection, removeSection).
  - `planFormat.test.ts`: `reads back fills`; `writes the format version` → 3; `reads version 2 without fills`; `rejects an invalid fill`.
- [x] **Step 2:** Run `npm test` in `frontend/` → the new tests fail.
- [x] **Step 3:** Implement. In the integration tests: `ExportIT` expects version 3, the too-new file of `ImportIT` gets version 4.
- [x] **Step 4:** Run `npm test` and `npx tsc --noEmit` → pass.
- [x] **Step 5: Commit** `feat: keep gap fills in the plan`.

### Task 6: Fill the gaps

**Files** (below `frontend/`):
- Create: `src/route/gapFilling.ts`, `src/ui/gapNotice.ts`
- Modify: `src/api/backendApi.ts`, `src/route/legFitting.ts`, `src/main.ts`, `src/style.css`
- Test: `test/route/gapFilling.test.ts`, `test/ui/gapNotice.test.ts`, `test/route/legFitting.test.ts`, `test/api/backendApi.test.ts`

**Interfaces:**
- Consumes: Task 4's endpoint, Task 5's `gaps.ts` and `setFills`.
- Produces:
  - `backendApi.ts`: `calculateWay(start: LngLat, end: LngLat, fetchFn = fetch): Promise<WayAnswer>` with `type WayAnswer = { result: 'path'; line: LngLat[] } | { result: 'no-path' } | { result: 'too-far' }` (declared in `gapFilling.ts`); rejects on any other answer.
  - `LegFitting` gets `pending(from: string, to: string): boolean` (a fit of the leg is running, from the edit until its result is written or dropped) and `subscribe(listener: () => void): void` (a fit has ended, whatever its outcome).
  - `gapFilling.ts`:
    ```ts
    export type GapFillingSteps = Readonly<{
      calculate(start: LngLat, end: LngLat): Promise<WayAnswer>;
      /** Whether the leg is still changing, so its gaps must wait. */
      waits(from: string, to: string): boolean;
    }>;
    export type GapProblems = Readonly<{ unavailable: number; unroutable: number }>;
    export interface GapFilling {
      /** Looks for gaps to fill, e.g. after a leg stopped waiting. */
      check(): void;
      /** Asks again for the gaps that were unavailable. */
      retry(): void;
      problems(): GapProblems;
      subscribe(listener: () => void): void;
    }
    export function startGapFilling(store: PlanStore, steps: GapFillingSteps): GapFilling;
    ```
  - Behaviour: one loop at a time takes the first gap of the *current* plan that has no fill, no recorded problem and does not wait. A path is written with `setFills`: the fills of the current gaps plus the new one, so outdated fills disappear. A rejection records `unavailable`, `no-path` and `too-far` record `unroutable`, then the loop goes on. Problems of gaps no longer in the plan are forgotten; a `load` forgets all. Runs at start-up and after every plan change, also after a load.
  - `gapNotice.ts`: `createGapNotice(onRetry: () => void): { element: HTMLElement; show(problems: GapProblems): void }`, styled like the storage notice, `role="status"`; each sentence only if its count is above 0, the button only with `unavailable`.
  - `main.ts`: `waits` is the fitting's `busy` condition (extracted to one function) or `legFitting.pending`; `legMode` and `legFitting` changes call `check()`; the notice stands below the storage notice.

- [x] **Step 1: Write the failing tests**
  - `gapFilling.test.ts` (real store, controllable `calculate`): `fills the gap of a leg without sections`; `fills the gaps of a loaded tour`; `asks only for gaps without a fill`; `asks for one gap at a time`; `asks only for the changed leg` (moving the destination of a tour with a stop requests 1 gap); `waits for a leg that is still changing`; `drops the answer for a gap that is gone`; `goes on with the gaps of a tour loaded meanwhile`; `counts an unavailable gap and goes on`; `asks again on retry, only for unavailable gaps`; `does not ask again for a gap without a path`; `forgets the problem when the gap changes`; `removes outdated fills when it writes`.
  - `legFitting.test.ts`: `is pending until the fit is written`; `tells when a fit ends, also after a failed load`.
  - `gapNotice.test.ts`: `is hidden without problems`; `offers to try again`; `suggests a stop or a section`; `shows both sentences`.
  - `backendApi.test.ts`: `asks for a way` (URL and result), `reads that there is no path`, `rejects when unavailable or malformed`.
- [x] **Step 2:** Run `npm test` → the new tests fail.
- [x] **Step 3:** Implement and wire.
- [x] **Step 4:** Run `npm test` and `npm run build` → pass.
- [x] **Step 5: Commit** `feat: fill the gaps of a tour by bike routing`.

### Task 7: Draw the joined line

**Files:**
- Modify: `frontend/src/map/routeLayers.ts`
- Test: `frontend/test/map/routeLayers.test.ts`

**Interfaces:**
- Consumes: `gapsOf`, `fillOf`, `joinsOf` (Task 5).
- Produces: `RouteFeatures` gets `fills` (fills of current gaps and the joins) and `gaps` (straight lines of gaps without a fill) and loses `leg`, with its source and layer. Layers, both below the sections: `gap-fills` `#1f3b57`, width 3, on a white casing of width 5; `gaps` `#1f3b57`, width 2, dash `[2, 2]`. The map container also gets `data-fills` (filled gaps, without joins) and `data-gaps`.

- [x] **Step 1: Write the failing tests:** `draws a filled gap as a fill`; `draws a gap without a fill as a straight line`; `draws a short distance as a join`; `draws no outdated fill`; `writes the numbers of fills and gaps to the map container`. Remove the tests of the straight leg line.
- [x] **Step 2:** Run `npm test` → they fail.
- [x] **Step 3:** Implement.
- [x] **Step 4:** Run `npm test` and `npm run build` → pass.
- [x] **Step 5: Commit** `feat: draw each leg as one line`.

### Task 8: Browser tests

**Files:**
- Create: `backend/src/integration-test/java/ch/tourplaner/RideableLegIT.java`
- Modify: `MapPage.java` and every browser test that sets two waypoints

**Interfaces:**
- Consumes: `FakeBRouter` (Task 4), `data-fills` and `data-gaps` (Task 7).

- [x] **Step 1:** Keep the other browser tests off the public server: `MapPage.newContextWithFakeTiles` answers `**/api/route-calc**` with `{"result":"no-path"}`; `MapPage.newContextWithRouting` leaves the endpoint alone. `HandbookScreenshots` has a context of its own and uses the live service.
- [x] **Step 2: Write the tests** in `RideableLegIT` (with `FakeBRouter`, `newContextWithRouting`): `joinsALegWithoutSections` (Zürich–Bern → `data-fills="1"`, `data-gaps="0"`, the stored fill starts and ends at the waypoints); `fillsTheGapsAroundASection`; `rebuildsOnlyTheChangedLeg` (with a stop, moving the destination → exactly 1 more request); `anOpenedTourKeepsItsFills` (reload → no request); `busyServerShowsTheNoticeAndTryAgainFills`; `noPathSuggestsAStop`; `typingSurvivesAnArrivingFill` (slow answer; type into a new stop field; after the fill arrived, text and focus are unchanged).
- [x] **Step 3:** Run `./gradlew build` in `backend/` → all tests pass; a failure is a bug in Tasks 1–7 and fixed there, with a unit test first.
- [x] **Step 4: Commit** `test: rideable legs in the browser`.

### Task 9: Handbook and documentation

**Files:**
- Modify: `docs/handbook/04-defining-legs.md`, `docs/handbook/02-waypoints.md` (where a picture now shows a line), `docs/architecture.md`, `docs/glossary.md`, `docs/epics/E4-tour-building.md`, `.claude/CLAUDE.md` (only if a listed fact changed), `HandbookScreenshots.java`, `docs/handbook/images`

- [x] **Step 1:** Handbook chapter 4, new section "Gaps are filled for you": the thin dark blue line is a quiet way between your sections, a dashed line has no way yet; **Try again**; adding a stop or a section where there is no way; opening a tour shows the saved ways. Correct the sentence about the dashed line between the waypoints. Rider's view only, no names of services.
- [x] **Step 2:** `HandbookScreenshots`: new `legsFilledGaps` → `legs-filled-gaps.png`; pictures with two or more waypoints wait for `data-gaps="0"` (up to 2 minutes; the public server is often busy).
- [x] **Step 3:** `architecture.md`: package diagram with `geo`, `waycalc` and `config`; a section "Way calculation" (replaceable engine, spacing, retries, cache); in the frontend part, gap filling after leg fitting, and format version 3.
- [x] **Step 4:** Glossary: new **Calculated way** ("A quiet way for bikes between two points, calculated because no chosen route covers it. Not an official route."); **Gap** and **Segment** refer to it. E4: S4.2 `Status: done`.
- [x] **Step 5:** Run `./gradlew handbookScreenshots` and look at every changed picture. If the public server stays busy, say so and keep the old pictures instead of publishing dashed ones.
- [x] **Step 6:** Run `./gradlew build` → passes. Set **Status** to `finished`.
- [x] **Step 7: Commit** `docs: S4.2 handbook and documentation`.

---

## Changes against the plan

- The browser, not the BRouter adapter, repeats failed requests (same 4 attempts, pauses of 2, 4 and 8 s), and abandons the request when its gap is gone. With the loop in the backend, a changed tour waited up to about 75 s for the retries of an outdated gap. The adapter asks once per request.
- `BRouterMapper` and `BRouterClient` work on the answer as text, since errors come as plain text.
- `calculateWay` moves points on a copy of the world map onto the real world and back.
- An answer that misses the ends of its gap counts as unavailable, so it is not asked for endlessly.
