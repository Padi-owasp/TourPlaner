# S3.1 Pick a Route Section Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Status:** finished

**Goal:** Between two set waypoints, **Define leg** lets the rider click an official cycle route on the map, mark a section of it with two handles that slide along the route, and **Apply** it; sections are kept per leg in the plan, in browser storage and in the tour file.

**Architecture:** The backend gets a `route` slice like `place`: `route.domain` (route types, a `RouteCatalog` port, `RouteFinder`), `route.waymarked` (adapter to the Waymarked Trails API: mapping, way joining and simplifying with JTS, Web Mercator → WGS84, cache) and `route.api` (`/api/routes`). The frontend loads a route once as lines and does snapping and the shortest way between the handles locally (Turf + a small Dijkstra over a route network). A leg mode controller decides what a map click means; the plan gains sections per leg, format version 2.

**Tech Stack:** Quarkus REST + REST client, Caffeine cache, JTS `org.locationtech.jts:jts-core:1.20.0` (new); TypeScript, MapLibre GL, `@turf/nearest-point-on-line`, `@turf/distance`, `@turf/helpers` `7.5.1` (new); Vitest/jsdom; WireMock and Playwright for Java in integration tests.

**Spec:** `docs/superpowers/specs/2026-12-05-s3.1-pick-route-section-design.md`; story S3.1 in `docs/epics/E3-define-leg.md`.

## Global Constraints

- Branch `feature/s3.1-pick-route-section` (exists). Never commit to `main`.
- Waymarked Trails base URL `https://cycling.waymarkedtrails.org/api/v1`, endpoints `GET /list/by_area?bbox=<west>,<south>,<east>,<north>&limit=<n>` (bbox in Web Mercator EPSG:3857 metres) and `GET /details/relation/{id}`. Same identifying User-Agent as Nominatim. Only results with `"type":"relation"` are used.
- Route id format everywhere (API, plan): `relation/<osm id>`, e.g. `relation/2938`.
- Route levels: `international`, `national`, `regional`, `local` (from WMT groups `INT`, `NAT`, `REG`, `LOC`; any other group → `local`). Order in lists: international → national → regional → local, then by ref, then by name.
- Lines sent to the browser and stored in the plan: `[longitude, latitude]` pairs rounded to 5 decimals.
- Config with defaults: `tourplaner.routes.simplify-tolerance=10` (metres, Web Mercator), frontend constants `CONNECT_TOLERANCE_M = 20`, `CLICK_TOLERANCE_PX = 8`.
- Texts, exactly: `Define leg`, `Define leg <from> → <to>`, `Click a route on the map.`, `Loading <name>…`, `No route here`, `Routes are unavailable right now.`, `Apply`, `Cancel`, `Done`, `This tour is too large to keep in the browser. Export it to keep your changes.` Menu entries show `<ref> <name>` (just `<name>` without ref).
- Plan format version 2; version 1 documents read as a tour without sections.
- Changing a waypoint's place keeps the sections of its legs — by dragging the pin and also by choosing another place in its field (an end field then keeps the waypoint's id, as a stop field already does). Sections go only when the two waypoints are no longer neighbours.
- Responses to the browser are compressed (`quarkus.http.enable-compression=true`); the Waymarked Trails client asks for gzip.
- A route without a name is named after its ref, without both after its id.
- No cycles between frontend folders: `api/` imports only from `plan/` and `route/routeData.ts`; `route/` never imports from `api/`.
- Colors per level clearly distinct from the pins (blue `start`, green `stop`, orange `destination`); international `#7b2cbf` (violet), national `#c1121f` (red), regional `#8d6e00` (olive), local `#6c757d` (grey); each drawn with a white casing.
- TSDoc/Javadoc on all non-private members; comments only for complicated code. Mark each step `[x]` right after completing it.

## Review Focus

1. **Route with gaps** (disconnected parts): the end handle stays on the start handle's part, at the point of that part nearest to the second waypoint; Apply never stores a line that jumps across a gap. Test in Task 6 (`restricts the end to the start's part`).
2. **Handles crossed** (end dragged before start along the route): the section is still the way between them, running from the start handle to the end handle. Test in Task 6 (`returns the way from start to end also when the end lies before the start`).
3. **The leg disappears while the mode is on** (a stop is added in it, or a waypoint removed): the mode ends, an unapplied section is dropped, sections of that leg are removed. Tests in Task 4 (store) and Task 7 (`ends when its leg disappears`).
4. **Clicks while loading** a route: a second click while `Loading …` is shown must not end with two routes or the wrong one; the last picked route wins. Test in Task 7 (`keeps only the last picked route`).
5. **Waypoint replaced by search** (start, stop or destination field gets another place): the sections of its legs stay, as when the pin is dragged. Test in Task 4 (`keeps sections when an end gets another place`) and Task 8a (`an end keeps its id when another place is chosen`).

---

### Task 1: Route domain (backend)

**Files:**
- Create in `backend/src/main/java/ch/tourplaner/route/domain/`: `RouteLevel.java`, `RouteSummary.java`, `Route.java`, `BoundingBox.java`, `RouteCatalog.java`, `RouteFinder.java`, `InvalidRouteQueryException.java`, `RouteServiceUnavailableException.java`, `package-info.java`
- Test: `backend/src/test/java/ch/tourplaner/route/domain/RouteFinderTest.java`, `BoundingBoxTest.java`

**Interfaces:**
- Produces:
  - `enum RouteLevel { INTERNATIONAL, NATIONAL, REGIONAL, LOCAL }`, with `String key()` returning the lower-case name; the API (Task 3) writes `key()`.
  - `record RouteSummary(String id, String ref, String name, RouteLevel level)` — `ref` may be null.
  - `record Route(String id, String ref, String name, RouteLevel level, List<List<double[]>> lines)` — each line a list of `[lon, lat]` (tests compare coordinates, not records).
  - `record BoundingBox(double west, double south, double east, double north)` — compact constructor rejects NaN, longitudes outside −180..180, latitudes outside −90..90, `west >= east` or `south >= north` with `InvalidRouteQueryException`; `static BoundingBox parse(String west, String south, String east, String north)` (blank / non-numeric → `InvalidRouteQueryException`).
  - `interface RouteCatalog { List<RouteSummary> within(BoundingBox box); Optional<Route> route(long relationId); }` — both may throw `RouteServiceUnavailableException`.
  - `class RouteFinder(RouteCatalog catalog)`: `List<RouteSummary> at(BoundingBox box)` sorted by level, ref (nulls last), name; `Optional<Route> route(String id)` — `id` must match `relation/\d+` else `InvalidRouteQueryException`.

- [x] **Step 1: Write the failing tests** (catalog as a lambda-backed fake):
  - `sortsByLevelThenRefThenName`: catalog returns `[REG "74", INT "EV6", NAT "8", INT "EV15"]` → ids in order EV15, EV6, 8, 74 (ref order is plain string order).
  - `routeIdMustBeARelation`: `route("way/12")`, `route("relation/abc")`, `route(null)` → `InvalidRouteQueryException`; `route("relation/2938")` asks the catalog for `2938`.
  - `BoundingBoxTest`: valid box parses; `west >= east`, latitude 91, `"x"`, blank → `InvalidRouteQueryException`.
- [x] **Step 2: Run** `./gradlew test --tests 'ch.tourplaner.route.*'` in `backend/` → fails (classes missing).
- [x] **Step 3: Implement** the domain types.
- [x] **Step 4: Run** the same command → passes.
- [x] **Step 5: Commit** `feat: route domain` (include this plan file).

### Task 2: Waymarked Trails adapter (backend)

**Files:**
- Move: `place/nominatim/RequestThrottle.java` → `backend/src/main/java/ch/tourplaner/throttle/RequestThrottle.java` (public; new `package-info.java`), test moves along to `backend/src/test/java/ch/tourplaner/throttle/RequestThrottleTest.java`
- Modify: `NominatimGeocoder.java` (uses the moved throttle), `backend/build.gradle.kts` (JTS), `application.properties`
- Create in `backend/src/main/java/ch/tourplaner/route/waymarked/`: `WaymarkedClient.java`, `WaymarkedList.java` (records for the list answer), `WebMercator.java`, `WaymarkedRouteMapper.java`, `WaymarkedRouteCatalog.java`, `package-info.java`
- Test: `backend/src/test/java/ch/tourplaner/route/waymarked/WebMercatorTest.java`, `WaymarkedRouteMapperTest.java`, `WaymarkedRouteCatalogTest.java`; fixture `backend/src/test/resources/waymarked/details-small.json`

**Interfaces:**
- Consumes: Task 1 types.
- Produces:
  - `RequestThrottle(Duration interval, LongSupplier nanoClock, Sleeper sleeper, Function<InterruptedException, RuntimeException> onInterrupt)` with `static RequestThrottle every(Duration interval, Function<InterruptedException, RuntimeException> onInterrupt)`; Nominatim uses `every(Duration.ofSeconds(1), e -> new GeocoderUnavailableException(...))`. Behaviour otherwise unchanged (existing tests keep passing).
  - `WebMercator.toLonLat(double x, double y): double[]`, `WebMercator.fromLonLat(double lon, double lat): double[]`.
  - `WaymarkedRouteMapper.summaries(WaymarkedList list): List<RouteSummary>` (relations only, group → level), `WaymarkedRouteMapper.route(long relationId, JsonNode details, double toleranceMetres): Route` — collects the `geometry.coordinates` of every node with `"route_type":"base"` anywhere in `details.route` (main lines, `split` forward/backward, `appendices`), nodes the lines so junctions in the middle of a way become line ends (JTS `UnaryUnionOp`), merges lines sharing end points (JTS `LineMerger`), simplifies each (JTS `DouglasPeuckerSimplifier`, tolerance in Mercator metres), converts to lon/lat rounded to 5 decimals.
  - `WaymarkedRouteCatalog implements RouteCatalog` (`@ApplicationScoped`): `within` converts the box to Mercator and calls `list/by_area` with `limit=50`, not cached; `route` is `@CacheResult(cacheName = "routes")`; calls spaced by a `RequestThrottle` of 250 ms; the details call returns `JsonNode`; a 404 from details → `Optional.empty()` (checked before the general translation); other `ProcessingException`, `WebApplicationException` and unexpected JSON → `RouteServiceUnavailableException`; the client sends `Accept-Encoding: gzip`.
  - Config: `quarkus.rest-client.waymarked.url=https://cycling.waymarkedtrails.org/api/v1`, connect-timeout 3000, read-timeout 15000, same `user-agent` as nominatim, gzip enabled for the client (`quarkus.rest-client.enable-compression=true` or an `Accept-Encoding` header); `quarkus.http.enable-compression=true`; `quarkus.cache.caffeine."routes".maximum-size=50`, `expire-after-write=P1D`; `tourplaner.routes.simplify-tolerance=10`.

- [x] **Step 1: Move the throttle** (generic interrupt exception), run `./gradlew test` → all existing tests pass. Commit `refactor: shared request throttle`.
- [x] **Step 2: Create the fixture** `details-small.json`: the shape of a real `details/relation` answer (keys as in a live answer: `route.main[].main[].ways[]` with `route_type` `route`/`linear`/`base`, plus one `split` with `forward`/`backward` and one `appendices` entry), five base ways in Mercator near Bern, tags trimmed to one entry each.
- [x] **Step 3: Write the failing tests:**
  - `WebMercatorTest`: `toLonLat(0,0)` = `[0,0]`; `fromLonLat(7.4474, 46.948)` and back within 1e-9; `toLonLat(829000, 5933000)` ≈ `[7.447, 46.944]` within 1e-3.
  - `WaymarkedRouteMapperTest`:
    - `mapsGroupsToLevels`: list with `INT`, `NAT`, `REG`, `LOC`, `XYZ` and one `"type":"wayset"` → five summaries (XYZ → `LOCAL`), wayset dropped, ids `relation/<id>`.
    - `joinsWaysSharingEnds`: two base ways `A→B` and `B→C` → one line `A→B→C`.
    - `keepsSplitsAndAppendices`: fixture → lines cover all five ways' end points (each end point within 1 m of some line vertex).
    - `simplifiesWithinTolerance`: a straight way with 100 points 1 m off the line → 2 points at tolerance 10.
    - `roundsToFiveDecimals`.
    - `keepsAJunctionInTheMiddleOfAWay`: a branch way starting at a middle vertex of a long main way → after mapping, the branch's first point lies on (within 1 m of) a vertex of the main line, also at tolerance 10.
    - `namesARouteWithoutNameAfterItsRef` (and after its id without ref).
  - `WaymarkedRouteCatalogTest` (client as a hand-written fake): `boxIsSentInMercator` (bbox string of the call equals `fromLonLat` of the corners, comma-separated, `west,south,east,north`); `failureBecomesUnavailable`; `notFoundBecomesEmpty`.
- [x] **Step 4: Run** `./gradlew test --tests 'ch.tourplaner.route.*'` → fails.
- [x] **Step 5: Implement** client, mapper and catalog; add JTS to `build.gradle.kts`; add the config.
- [x] **Step 6: Run** `./gradlew test` → passes.
- [x] **Step 7: Commit** `feat: Waymarked Trails route catalog`.

### Task 3: Route REST endpoint (backend)

**Files:**
- Create in `backend/src/main/java/ch/tourplaner/route/api/`: `RouteResource.java`, `RouteFinderProducer.java`, `RouteErrorMappers.java`, `RouteJson.java` (response records), `package-info.java`
- Create: `backend/src/integration-test/java/ch/tourplaner/FakeWaymarkedTrails.java`, `InjectFakeWaymarkedTrails.java`, resources `backend/src/integration-test/resources/fake-waymarked/list-zurich-bern.json`, `list-two.json`, `details-zurich-bern.json`
- Test: `backend/src/integration-test/java/ch/tourplaner/route/RoutesIT.java`

**Interfaces:**
- Consumes: `RouteFinder` (Task 1), `WaymarkedRouteCatalog` (Task 2).
- Produces:
  - `GET /api/routes?west=&south=&east=&north=` → `200 [{ "id", "ref", "name", "level" }]`, level lower case; 400 for an invalid box; 503 when the service is unavailable.
  - `GET /api/routes/relation/{osmId}` → `200 { "id", "ref", "name", "level", "lines": [[[lon,lat],…],…] }`; 404 unknown; 400 non-numeric id; 503 unavailable.
  - `FakeWaymarkedTrails` (WireMock, like `FakeNominatim`): default stubs `list/by_area` → `{"results":[]}`, `details/relation/*` → 404; injectable via `@InjectFakeWaymarkedTrails` so a test can add stubs; `static void reset(WireMockServer server)` calls `resetAll()` and adds the defaults again — every test class calls it in `@BeforeEach`. The route cache lives as long as the app: each test that loads a route uses its own relation id (fixtures are served for any id under test, e.g. `detailsAnswer(9003, "details-zurich-bern.json")`); helper statics `listAnswer(String file)` and `detailsAnswer(long id, String file)` returning `MappingBuilder`s. `details-zurich-bern.json`: one route `relation/9001`, ways in Mercator from about 3 km east of the fake Nominatim Zürich (47.3744, 8.5410) via (7.9, 47.35) to about 3 km west of the fake Bern (46.9485, 7.4522) — so handles never cover the pins — plus a second disconnected part 5 km north of Bern (for the gap case). `list-two.json`: `relation/9001` `NAT` ref `8` name `Aare-Route` and `relation/9002` `INT` ref `EV6` name `EuroVelo 6`.

- [x] **Step 1: Write the failing integration tests** (`@QuarkusIntegrationTest`, `@WithTestResource(FakeWaymarkedTrails.class)`):
  - `listsRoutesInTheBox`: stub list `list-two.json` → `[0].id == "relation/9002"`, `[0].level == "international"`, `[1].ref == "8"`; the request to the fake has a Mercator `bbox` and `User-Agent` starting with `TourPlaner/`.
  - `invalidBoxIsRejected`: `west=8&east=7` → 400.
  - `serviceFailureIs503`: list stub answering 500 → 503.
  - `loadsRouteLines`: details for 9001 → 200, `lines.size() == 2`, first point of a line within 1e-4 of Zürich or Bern.
  - `unknownRouteIs404`, `nonNumericIdIs400`.
  - `routeIsCached`: load `relation/9004` (used by no other test) twice → after `reset`, the fake saw exactly one details request.
- [x] **Step 2: Run** `./gradlew build` → the new tests fail.
- [x] **Step 3: Implement** resource, producer, mappers.
- [x] **Step 4: Run** `./gradlew build` → passes.
- [x] **Step 5: Commit** `feat: route endpoint`.

### Task 4: Sections in the plan (frontend)

**Files:**
- Create: `frontend/src/plan/section.ts`, `frontend/src/plan/legs.ts`
- Modify: `frontend/src/plan/plan.ts`, `frontend/src/plan/planStore.ts`, `frontend/src/plan/planFormat.ts`
- Test: `frontend/test/plan/legs.test.ts`, `frontend/test/plan/planStore.test.ts`, `frontend/test/plan/planFormat.test.ts`

**Interfaces:**
- Produces:
  - `section.ts`: `type RouteLevel = 'international' | 'national' | 'regional' | 'local'`; `const ROUTE_LEVELS: readonly RouteLevel[]` (in list order); `type LngLat = readonly [number, number]`; `type Section = Readonly<{ routeId: string; ref?: string; name: string; level: RouteLevel; line: readonly LngLat[] }>`.
  - `plan.ts`: `type Leg = Readonly<{ from: string; to: string; sections: readonly Section[] }>` (waypoint ids, tour order); `Plan` gains `legs?: readonly Leg[]` (absent = none); `sectionsOf(plan, from, to): readonly Section[]`.
  - `legs.ts`: `keepNeighbourLegs(plan: Plan): Plan` — drops legs whose `from` is not directly followed by `to` in `waypointsInOrder(plan)` and legs without sections; returns the same object if nothing is dropped. `withSection(plan, from, to, section): Plan` appends.
  - `PlanStore` gains `addSection(from: string, to: string, section: Section): void` (ignored if `from`/`to` are not neighbours); every publish passes the next plan through `keepNeighbourLegs`. `replace` and `update` keep the id, so they keep the sections.
  - `planFormat.ts`: `PLAN_FORMAT_VERSION = 2`; `readPlan` reads `legs` (validated: ids strings, level known, `line` ≥ 2 finite pairs, `ref` optional string), returns it through `keepNeighbourLegs`; a version 1 document → no legs; invalid legs → `unreadable`.

- [x] **Step 1: Write the failing tests:**
  - `legs.test.ts`: `keeps legs of neighbours`; `drops a leg when a stop comes between its waypoints`; `drops a reversed leg` (S3.3 changes this later); `returns the same plan when nothing is dropped`.
  - `planStore.test.ts`: `adds a section to a leg`; `ignores a section for waypoints that are not neighbours`; `keeps sections when a waypoint is moved on the map` (`update(id, { position })`); `removes sections when a stop is added in the leg`; `keeps sections when an end gets another place` (`replace(endId, …)`); `removes sections when the waypoints are reordered` (`move`).
  - `planFormat.test.ts`: `reads back sections`; `reads a version 1 document without sections`; `writes version 2`; `drops legs whose waypoints are not neighbours`; `rejects a section with an unknown level as unreadable`. Existing tests that build documents with `stored(plan)` keep version 1 and still pass; the existing too-new test (`stored({ stops: [] }, 2)`) changes to version 3.
- [x] **Step 2: Run** `npm test` in `frontend/` → new tests fail.
- [x] **Step 3: Implement.**
- [x] **Step 4: Run** `npm test` → all pass.
- [x] **Step 5: Commit** `feat: sections per leg in the plan`.

### Task 5: Notice when the tour cannot be kept (frontend)

**Files:**
- Create: `frontend/src/ui/storageNotice.ts`
- Modify: `frontend/src/plan/planStorage.ts`, `frontend/src/main.ts`, `frontend/src/style.css`
- Test: `frontend/test/plan/planStorage.test.ts`, `frontend/test/ui/storageNotice.test.ts`

**Interfaces:**
- Produces: `PlanStorage.keep(store: PlanStore, onKept?: (kept: boolean) => void): void` — calls `onKept(false)` when `setItem` throws, `onKept(true)` otherwise. `createStorageNotice(): { element: HTMLElement; show(visible: boolean): void }` — `role="status"`, text `This tour is too large to keep in the browser. Export it to keep your changes.`, hidden by default.

- [x] **Step 1: Write the failing tests:** `reports a failed keep` (storage whose `setItem` throws → `onKept(false)`), `reports a successful keep`; notice `is hidden at first`, `shows and hides`, has the exact text.
- [x] **Step 2: Run** `npm test` → fails.
- [x] **Step 3: Implement**; in `main.ts` create the notice before `storage.keep` and pass `(kept) => notice.show(!kept)`; the notice appears with the first failed save after a change and goes with the next successful one.
- [x] **Step 4: Run** `npm test` → passes.
- [x] **Step 5: Commit** `feat: notice when the tour cannot be kept`.

### Task 6: Route network and section editor (frontend)

**Files:**
- Create: `frontend/src/route/routeData.ts`, `frontend/src/route/routeNetwork.ts`, `frontend/src/route/sectionEditor.ts`
- Modify: `frontend/package.json` (Turf packages)
- Test: `frontend/test/route/routeNetwork.test.ts`, `frontend/test/route/sectionEditor.test.ts`

**Interfaces:**
- Consumes: `LngLat`, `Section`, `RouteLevel` (Task 4); `Position` from `plan/waypoint`.
- Produces:
  - `routeNetwork.ts`: `type RoutePoint = Readonly<{ line: number; segment: number; fraction: number; at: LngLat }>`; `interface RouteNetwork { snap(to: Position, part?: number): RoutePoint; partOf(point: RoutePoint): number; path(from: RoutePoint, to: RoutePoint): LngLat[] }`; `createRouteNetwork(lines: readonly (readonly LngLat[])[], connectTolerance = CONNECT_TOLERANCE_M): RouteNetwork`.
    - Nodes are line vertices; a line end within `connectTolerance` metres of another line is joined to the nearest point of that line's *segment* (the segment is split there), so junctions survive simplification. Parts = connected components.
    - `snap` returns the nearest point on any line (Turf `nearestPointOnLine`), or only on lines of the given part.
    - `path` = shortest way (Dijkstra by metres, Turf `distance`) from `from` to `to`, starting and ending at exactly those points; same segment → the straight piece between them; different parts → throws.
  - `routeData.ts`: `type RouteSummary = Readonly<{ id: string; ref?: string; name: string; level: RouteLevel }>`; `type RouteData = RouteSummary & Readonly<{ lines: readonly (readonly LngLat[])[] }>`; `class RoutesUnavailableError extends Error`.
  - `sectionEditor.ts`: `createSectionEditor(route: RouteData, from: Position, to: Position): SectionEditor` with `start(): RoutePoint`, `end(): RoutePoint`, `moveStart(to: Position): void`, `moveEnd(to: Position): void`, `line(): LngLat[]`, `canApply(): boolean`, `section(): Section` (line rounded to 5 decimals).
    - Start at `snap(from)`; end at `snap(to, partOf(start))`. `moveEnd` snaps within the start's part; `moveStart` snaps anywhere and, if the part changes, moves the end to `snap(to, newPart)`. `canApply` is false when both handles are less than 1 m apart.

- [x] **Step 1: Write the failing tests** (small synthetic lines near 47°N, metres via Turf):
  - network: `snaps to the nearest line`; `connects line ends closer than 20 m`; `does not connect ends 30 m apart` (two parts); `connects an end to the middle of a segment` (T-junction, nearest vertex 200 m away); `finds the shortest way through a branch` (a loop with a short and a long side → path length ≈ short side); `returns the way from start to end also when the end lies before the start` (path starts at `from`); `path on one segment is the piece between the points`; `snap restricted to a part`.
  - editor: `places the handles nearest to the leg's waypoints`; `moves the end along the route only`; `restricts the end to the start's part` (Review Focus 1); `moving the start to another part moves the end onto it`; `cannot apply with both handles on one spot`; `section carries the route and the rounded line`.
- [x] **Step 2: Run** `npm test` → fails.
- [x] **Step 3: Install** `npm install @turf/nearest-point-on-line@7.5.1 @turf/distance@7.5.1 @turf/helpers@7.5.1` and implement.
- [x] **Step 4: Run** `npm test` → passes.
- [x] **Step 5: Commit** `feat: route network and section editor`.

### Task 7: Leg mode controller and route API client (frontend)

**Files:**
- Create: `frontend/src/route/legMode.ts`
- Modify: `frontend/src/api/backendApi.ts`
- Test: `frontend/test/route/legMode.test.ts`, `frontend/test/api/backendApi.test.ts`

**Interfaces:**
- Consumes: `SectionEditor`, `RouteData`, `RouteSummary`, `RoutesUnavailableError` (Task 6); `PlanStore.addSection` (Task 4).
- Produces:
  - `backendApi.ts` (imports the types from `route/routeData.ts`): `routesIn(box: { west: number; south: number; east: number; north: number }): Promise<RouteSummary[]>`; `loadRoute(id: string): Promise<RouteData>`; both reject with `RoutesUnavailableError` on a non-OK answer or network failure.
  - `legMode.ts`: `type LegModeState = { kind: 'off' } | { kind: 'picking'; from: string; to: string } | { kind: 'loading'; from: string; to: string; name: string } | { kind: 'editing'; from: string; to: string; editor: SectionEditor }`; `createLegMode(store: PlanStore, steps: LegModeSteps): LegMode` with `LegModeSteps = { routesAt(box): Promise<RouteSummary[]>; loadRoute(id): Promise<RouteData>; chooseRoute(routes: RouteSummary[], at: ScreenPoint): Promise<RouteSummary | undefined>; hint(text: string, at: ScreenPoint): void }` and `LegMode = { state(): LegModeState; start(from: string, to: string): void; click(box, at: ScreenPoint): Promise<void>; apply(): void; cancel(): void; escape(): void; done(): void; subscribe(listener: (state: LegModeState) => void): () => void }`.
    - `click` only acts in `picking`/`editing`: no routes → `hint('No route here')`, editing unchanged; one → load; several → `chooseRoute`, `undefined` keeps the state; rejected `RoutesUnavailableError` → `hint('Routes are unavailable right now.')`, back to the previous state (minus a load in progress). Each click gets a sequence number; a finished load whose number is not the latest is ignored (Review Focus 4).
    - `apply` → `store.addSection(from, to, editor.section())`, back to `picking`. `cancel` → `picking`. `escape` → `editing`: `picking`; `picking`/`loading`: `off`. `done` → `off`. `start` on another leg replaces the state.
    - Subscribes to the store: when `from` is no longer directly followed by `to`, → `off`.

- [x] **Step 1: Write the failing tests:** api — `routesIn` sends the four query parameters and returns the list; `loadRoute` fetches `/api/routes/relation/9001`; a 503 rejects with `RoutesUnavailableError`. legMode — `starts picking for the leg`; `hints when no route is there`; `loads a single route and edits it`; `asks which route when several are there`; `keeps the state when the choice is dismissed`; `hints when routes are unavailable`; `keeps only the last picked route` (two clicks, first load resolves last); `apply adds the section and picks again`; `escape cancels the edit, then ends the mode`; `a click on another route replaces the unapplied section`; `a click on no route keeps the edit`; `ends when its leg disappears` (stop added between the waypoints); `start on another leg drops the unapplied section`.
- [x] **Step 2: Run** `npm test` → fails.
- [x] **Step 3: Implement.**
- [x] **Step 4: Run** `npm test` → passes.
- [x] **Step 5: Commit** `feat: leg mode`.

### Task 8a: Define leg in the panel and the mode bar (frontend)

**Files:**
- Create: `frontend/src/ui/legModeBar.ts`
- Modify: `frontend/src/ui/waypointPanel.ts`, `frontend/src/style.css`
- Test: `frontend/test/ui/legModeBar.test.ts`, `frontend/test/ui/waypointPanel.test.ts`

**Interfaces:**
- Consumes: `LegMode`, `LegModeState` (Task 7).
- Produces:
  - `renderWaypointPanel(store, search, onDefineLeg?: (from: string, to: string) => void)`: each gap between two rows becomes one wrapper element (`.waypoint-panel__gap`) holding `+ Add stop` and, when both neighbouring waypoints are set and `onDefineLeg` is given, `Define leg` (the empty stop field counts as not set). `arrange` gets the wrappers instead of the bare buttons. The end slot's `choose` uses `store.replace(id, …)` when the end is already set (keeps the id, see Global Constraints), `setEnd` otherwise.
  - `createLegModeBar(mode: LegMode, nameOf: (id: string) => string): HTMLElement` — hidden when `off`; `Define leg <from> → <to>` and below `Click a route on the map.` / `Loading <name>…` / the route `<ref> <name>`; buttons `Done` (picking/loading) or `Apply` (disabled unless `canApply`) and `Cancel` (editing).

- [x] **Step 1: Write the failing tests:** panel — `offers Define leg between two set waypoints`, `no Define leg next to an empty stop field`, `calls onDefineLeg with both ids`, `an end keeps its id when another place is chosen`; existing panel tests keep passing (they pass no `onDefineLeg`). Bar — texts per state, `Apply disabled when the handles are on one spot`, buttons call `apply`/`cancel`/`done`.
- [x] **Step 2: Run** `npm test` → fails.
- [x] **Step 3: Implement.**
- [x] **Step 4: Run** `npm test` → passes.
- [x] **Step 5: Commit** `feat: define leg button and mode bar`.

### Task 8b: Routes, handles and wiring on the map (frontend)

**Files:**
- Create: `frontend/src/map/routeChoiceMenu.ts`, `frontend/src/map/routeLayers.ts`, `frontend/src/map/sectionHandles.ts`
- Modify: `frontend/src/main.ts`, `frontend/src/map/mapClickMenu.ts` (Escape calls `preventDefault`), `frontend/src/style.css`
- Test: `frontend/test/map/routeChoiceMenu.test.ts`, `frontend/test/map/routeLayers.test.ts`, `frontend/test/map/sectionHandles.test.ts`

**Interfaces:**
- Consumes: `LegMode`, `LegModeState` (Task 7), `SectionEditor` (Task 6), `ROUTE_LEVELS`, `Plan` (Task 4), the bar (Task 8a).
- Produces:
  - `createRouteChoiceMenu(container): { choose(routes, at): Promise<RouteSummary | undefined> }` — `role="menu"`, entries `<ref> <name>` in the given order, Escape (with `preventDefault`) or a press outside resolves `undefined`; arrow keys like `mapClickMenu`.
  - `routeLayers.ts`: `LEVEL_COLORS: Record<RouteLevel, string>` (Global Constraints); `routeFeatures(plan: Plan, state: LegModeState, editedLine?: LngLat[]): { sections: FeatureCollection; route: FeatureCollection; section: FeatureCollection; leg: FeatureCollection }`; `syncRouteLayers(map: RouteLayerMap, store, mode, editedLine: () => LngLat[] | undefined): { refresh(): void }` with `RouteLayerMap = Pick<Map, 'addSource' | 'addLayer' | 'getSource' | 'on' | 'isStyleLoaded' | 'getContainer'>` — sets the four GeoJSON sources on store and mode changes and on `refresh()`, and writes the number of drawn applied sections to the map container's `data-sections` attribute (for browser tests); layers: applied sections (cased, level color), edited route (pale), edited section (strong), leg (dashed).
  - `sectionHandles.ts`: `createSectionHandles(addMarker: (role: 'start' | 'end', at: LngLat, onDrag: (to: Position) => void, onDragEnd: (to: Position) => void) => HandleMarker, mode: LegMode, onSectionChange: () => void)` with `HandleMarker = { setAt(at: LngLat): void; remove(): void }`. Markers (class `section-handle`, `aria-label` `Section start` / `Section end`) exist only in `editing`. While dragging, at most once per animation frame: `editor.moveStart/moveEnd(to)`, marker set to the snapped point, `onSectionChange()` (the layers redraw, so the section follows the pointer). Drag end does the same once more.
  - `main.ts`: a map click whose target is inside `.waypoint-pin` or `.section-handle` is ignored; otherwise it goes to `legMode.click(box, point)` while the mode is not `off`, else to the waypoint menu; the box spans `CLICK_TOLERANCE_PX` around the click (`map.unproject`). A document `keydown` Escape calls `legMode.escape()` only when the mode is on, the event is not `defaultPrevented` and its target is not an input, menu or dialog. The hint is a short-lived element at the click (2 s).

- Implementation notes: `routeFeatures(plan, state)` takes the edited route and section from the editor (new `SectionEditor.route()`), so `syncRouteLayers(map, store, mode)` needs no line callback. `createSectionHandles` takes an optional `frame` scheduler (default `requestAnimationFrame`) so tests control the frames. Menu keys and placement shared by both menus live in `map/menuKeys.ts`; the click box is `map/clickBox.ts`, the hint `map/mapHint.ts`. The bar sits over the map (top centre).
- [x] **Step 1: Write the failing tests:** choice menu — order and text of entries, choosing resolves the route, Escape resolves `undefined` and is `defaultPrevented`; `routeFeatures` — one sections feature per applied section with its `level`, none for a plan without legs, `route`/`section` empty unless editing, `leg` a two-point line in picking and editing; `syncRouteLayers` (fake map) — updates the sources and `data-sections` when the store or the mode changes; handles — `shows two handles while editing`, `removes them outside editing`, `moves the section while dragging` (`onDrag` → `editor.end()` changed, `onSectionChange` called, marker at the snapped point).
- [x] **Step 2: Run** `npm test` → fails.
- [x] **Step 3: Implement**; wire `main.ts` (`MapLibre Marker` with `draggable: true` for the handles).
- [x] **Step 4: Run** `npm test` and `npm run build` → pass.
- [x] **Step 5: Commit** `feat: define legs on the map`.

### Task 9: Browser tests

**Files:**
- Create: `backend/src/integration-test/java/ch/tourplaner/DefineLegIT.java`, `backend/src/integration-test/java/ch/tourplaner/StorageNoticeIT.java`
- Modify: `MapPage.java` (helpers below)

**Interfaces:**
- Consumes: `FakeNominatim`, `FakeWaymarkedTrails` (Task 3) via `@WithTestResource` both; `MapPage`.
- Produces in `MapPage`: `defineLeg(int index)` clicks the n-th `Define leg` button; `storedPlan()` returns `localStorage['tourplaner.plan']` as text (`page.evaluate`).

`@BeforeEach` calls `FakeWaymarkedTrails.reset`. Every test starts with start Zürich, destination Bern, `Define leg`, and clicks an empty spot of the map (the fake list answers any box). Each test that loads a route uses its own relation id. Drags start from the handle locator's bounding box centre.

- [x] **Step 1: Write the tests:**
  - `picksTheOnlyRoute`: list stub with one route, details → bar shows `Define leg Zürich → Bern` and `8 Aare-Route`; two `.section-handle` markers visible; `Apply` → stored plan has one leg with the route id; bar back to `Click a route on the map.`; `Done` → bar hidden.
  - `choosesAmongSeveralRoutes`: `list-two.json` → menu items `EV6 EuroVelo 6`, `8 Aare-Route` in this order; choose `8 Aare-Route` → editing it; `Escape` closes nothing else: still editing (the menu is gone, handles shown).
  - `dragsAHandleAlongTheRoute`: drag `Section end` 100 px towards the start pin → `Apply` → stored line's last point differs from the fixture's end by more than 0.05°; the Bern pin did not move.
  - `clickOnAHandleIsNoPick`: editing, click `Section start` → the fake saw no further list request, still editing the same route.
  - `escapeCancelsAndEnds`: editing, `Escape` → handles gone, bar says `Click a route on the map.`; `Escape` → bar hidden, nothing stored.
  - `noRouteHere`: default list stub → `No route here` visible.
  - `routesUnavailable`: list stub 500 → `Routes are unavailable right now.` visible, bar still shown.
  - `pinsCanBeDraggedInTheMode`: while picking, drag the Bern pin 60 px → its field is renamed (as in `MapEditingIT`), the mode stays on.
  - `keepsSectionAfterReload`: apply, `page.reload()` → stored plan still has the section, the fake saw no new details request, and the map has drawn it (`page.evaluate` on the canvas is not possible: assert via a `data-sections` count attribute that `syncRouteLayers` sets on the map container).
  - `addingAStopRemovesTheSection`: apply, `map.addStop("Thun")` → stored plan has no legs.
  - `reorderingRemovesTheSection`: add stop Thun first, define leg Zürich → Thun, apply; drag Thun below Bern (handle `⠿`, as in `WaypointOrderIT`) → stored plan has no legs.
  - `StorageNoticeIT.showsNoticeWhenTheTourCannotBeKept`: `page.addInitScript` makes `Storage.prototype.setItem` throw; choose start Zürich → notice text visible.
- Notes: `FakeWaymarkedTrails` gained `listAareRoute(id)` and `listFailure()`; `ExportIT`/`ImportIT` now expect format version 2 (a version-3 file is the too-new one).
- [x] **Step 2: Run** `./gradlew build` in `backend/` → all pass (fix the code, not the tests, where they fail).
- [x] **Step 3: Commit** `test: define leg in the browser`.

### Task 10: Handbook and documentation

**Files:**
- Create: `docs/handbook/04-defining-legs.md`
- Modify: `backend/src/integration-test/java/ch/tourplaner/handbook/HandbookScreenshots.java`, `docs/handbook/README.md`, `docs/glossary.md`, `docs/architecture.md`, `docs/superpowers/specs/2026-11-26-tour-planner-design.md`, `docs/epics/E3-define-leg.md`, this plan

- [x] **Step 1: Handbook pictures** (live map and services): `legs-define-button` (panel Zürich–Bern with `Define leg`), `legs-section-handles` (Aare-Route picked near Bern, handles visible), `legs-route-choice` (menu where several routes meet, e.g. Basel: EV5/EV6/EV15). Run `./gradlew handbookScreenshots`.
- [x] **Step 2: Handbook chapter** `04-defining-legs.md`: what a leg is; `Define leg`; clicking a route and the choice menu; dragging the handles; Apply, Cancel, Done, Escape; sections disappear when a stop is added in the leg or waypoints are reordered (for now); the storage notice and what to do. Rider-relevant only (no sources, services or technical details). Link it from `README.md`.
- [x] **Step 3: Docs:** glossary — add **Section** (the part of a route chosen for a leg), remove **Suggested route**; architecture — `route` packages in the backend diagram, route lookup sequence (click → `/api/routes` → Waymarked Trails, cached route lines), frontend leg mode, route network and section editor, plan format 2 with sections per leg, the storage notice; overall design — user flow steps 2–3 (pick sections on the map instead of suggestions), route discovery decision, external services table (Waymarked Trails for route lookup and lines; Overpass no longer for route candidates); epic S3.1 `Status: done`.
- [x] **Step 4: Run** `./gradlew build` → passes.
- [x] **Step 5: Mark this plan `Status: finished`.**
- [x] **Step 6: Commit** `docs: S3.1 handbook and documentation`.
