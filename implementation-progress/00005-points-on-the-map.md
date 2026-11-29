# S1.2 Points on the Map Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Status:** finished

**Goal:** The rider sets start, stops and destination by clicking the map (with a looked-up "near …" name), drags pins to move them, adds stops by name via "+ Add stop", and renames waypoints. Stops show as numbered green pins and in the sidebar.

**Architecture:** Backend: the place search domain gains a reverse lookup (`PlaceSearch.at`, `Geocoder.reverse`) served by Nominatim `/reverse` behind `GET /api/places/reverse`, sharing the throttle with the search. Frontend: the plan becomes `start? / stops[] / destination?` of `Waypoint`s with stable ids and a name source. A framework-free "map editing" module turns map clicks and drags into plan changes plus name lookups. Pins, the tour view control and the sidebar redraw from the plan (one-way data flow, unchanged).

**Tech Stack:** unchanged from S1.1 (Quarkus 4.0.1, Jackson 3, REST client, quarkus-cache, WireMock 3.13.1; TypeScript, Vite, Vitest/jsdom 31, MapLibre 6.19.0; Playwright for Java 1.65.1).

**Spec:** `docs/superpowers/specs/2026-11-28-s1.2-points-on-the-map-design.md` (incl. "Decided rules"); story S1.2 in `docs/epics/E1-waypoints.md`. Mockup: `docs/superpowers/specs/assets/s1.2/stops.html`.

## Global Constraints

- Branch `feature/s1.2-points-on-the-map` (exists). Never commit to `main`.
- Endpoint `GET /api/places/reverse?lat=<deg>&lon=<deg>` → 200 one place `{"name","type","area","latitude","longitude"}`; 404 when nothing is near; 400 for missing, non-numeric or out-of-range coordinates (lat −90..90, lon −180..180); 503 when Nominatim fails. Parameters are taken as `String` and parsed in the domain (Quarkus answers 404, not 400, for unparseable `Double` query params).
- Nominatim reverse request: `GET {base}/reverse?lat=…&lon=…&format=jsonv2&zoom=13&addressdetails=1&accept-language=en`. Nothing found = answer `{"error":"Unable to geocode"}` (status 200).
- Reverse lookups use the **same** `RequestThrottle` instance as the search (one per second for the whole backend). Cache name `reverse-places`, max 1000 entries, expire after 1 day; key = `Coordinates` rounded to 3 decimals (~100 m) with `BigDecimal.valueOf(double)` and `HALF_UP`.
- Waypoint name texts (exact): looked up → `near ‹place name›`; nothing found or lookup unavailable → `‹lat›, ‹lon›` with 4 decimals (e.g. `46.6863, 7.6617`); while pending → `Looking up name…`.
- Name sources: `search`, `lookup`, `rider`, `pending`. A lookup result — the name **or** the coordinate fallback — applies only if the waypoint still exists, is at the requested position and its source is not `rider`.
- Changing a waypoint's position drops its search details (`place`).
- Stop insertion: with start and destination, the leg with least added haversine distance (ties → earlier leg); otherwise appended after the existing stops.
- Waypoint ids come from a module counter (`wp-1`, `wp-2`, …), not `crypto.randomUUID` (needs a secure context).
- UI copy (exact): menu entries `Set as start`, `Add as stop`, `Set as destination`; link `+ Add stop`; stop labels `Stop 1`, `Stop 2`, … by position (an open empty stop field counts); button tooltip/aria-label `Rename`.
- Map menu: opens on a map click that is not on a pin; while open, Escape, a choice, map movement or a pointer press outside the menu (`pointerdown`, capture phase) closes it — a map click while it is open only closes it. The menu element lives in `map.getContainer()`, not the canvas container.
- Pin colours from the palette: start `--lake-blue`, stop `--forest-green` with white number, destination `--sunset-orange`. The sidebar label shows the same small pin instead of the dot.
- The map never moves on map click, menu choice or drag. It centres (zoom 11) only on a place chosen by search (start, stop or destination).
- Tour view buttons are visible with ≥ 2 set waypoints of any roles; "Zoom to whole tour" fits all waypoints (existing padding and max zoom 11).
- Browser selector contract (existing ones stay valid): inputs via exact label (`Start`, `Stop 1`, `Destination`); map menu `role="menu"` with `role="menuitem"` entries named as above; `+ Add stop` is a `<button>`; pins `.waypoint-pin--start`, `.waypoint-pin--stop`, `.waypoint-pin--destination`, the stop pin's text is its number; the rename button's accessible name is `Rename`. Label texts are checked by accessible name (the pin SVG is `aria-hidden`).
- One-way data flow: components change the plan only through the store or the map-editing module, and redraw from the store. Components that can be removed (stop fields) release their listeners and subscriptions.
- `Place` moves to `frontend/src/plan/place.ts`; `PinKind` lives in `frontend/src/plan/waypoint.ts` (no `ui → map` dependency).
- Tests read the version from `tourplaner.version`; unit tests don't touch the file system; every IT that asserts on fake-Nominatim requests uses coordinates/queries no other test uses, and resets the request log in `@BeforeEach`.
- Javadoc/TSDoc on all non-private members; comments only for complicated code. Mark each step `[x]` right after completing it.

## Review Focus

1. **Rider drags the same pin twice before the first name arrives** → only the answer for the final position is applied. Test: `mapEditing` "ignores the answer for an old position" (Task 5).
2. **A name arrives while the rider is typing in that field (rename or new search)** → the typed text stays. Tests: `placeSearchField` "answer during rename keeps the edited text" (Task 8), `mapEditing` "keeps a rider name given while looking up" (Task 5).
3. **Waypoint removed while its lookup is pending, or the lookup fails** → nothing applied, no error. Tests: `mapEditing` "ignores the answer for a removed waypoint", "ignores a failed lookup for a moved waypoint" (Task 5).
4. **The click that opens the map menu, a click on a pin, or the end of a drag closes/opens the menu wrongly** → menu stays open after opening; pins never open it. Tests: `mapClickMenu` "a click that opens the menu does not close it" (Task 7); `MapEditingIT.draggingAPinRenamesIt` asserts no menu after the drop (Task 6).
5. **Malformed coordinates** (`lat=abc`, `lat=95`, missing `lon`) → 400, never 404/500. Test: `PlaceReverseIT.invalidCoordinatesAreRejected` (Task 2).

---

### Task 1: Reverse lookup in the place domain

**Files:**
- Modify: `backend/src/main/java/ch/tourplaner/place/domain/{Geocoder,PlaceSearch}.java`
- Create: `backend/src/main/java/ch/tourplaner/place/domain/Coordinates.java`
- Test: `backend/src/test/java/ch/tourplaner/place/domain/PlaceSearchTest.java` (extend), `.../CoordinatesTest.java`

**Interfaces:**
- Produces:
  - `record Coordinates(double latitude, double longitude)` — constructor throws `InvalidPlaceQueryException` outside lat −90..90 / lon −180..180 or for NaN; `static Coordinates parse(String latitude, String longitude)` (null/blank/non-numeric → `InvalidPlaceQueryException`); `Coordinates rounded()` (3 decimals, `BigDecimal.valueOf`, `HALF_UP`).
  - `Geocoder`: add `Optional<Place> reverse(Coordinates rounded)` (throws `GeocoderUnavailableException`).
  - `PlaceSearch`: add `Optional<Place> at(String latitude, String longitude)` — `Coordinates.parse(...).rounded()` to `geocoder.reverse`.

- [x] **Step 1: Failing tests** — `CoordinatesTest`: `roundsToThreeDecimals` (46.68634, 7.66175 → 46.686, 7.662; 7.6615 → 7.662); `rejectsOutOfRange` (95, 0), (0, −181), (NaN, 0); `parseRejectsMissingOrNonNumeric` (null, "", "abc"). `PlaceSearchTest`: `atPassesRoundedCoordinates`; `atRejectsInvalidInputWithoutLookup`; `atReturnsEmptyWhenNothingNear`.
- [x] **Step 2: Run** `./gradlew test --tests '*PlaceSearchTest' --tests '*CoordinatesTest'` → FAIL.
- [x] **Step 3: Implement**; existing `Geocoder` lambdas in tests become small fake classes.
- [x] **Step 4: Run** → PASS.
- [x] **Step 5: Commit** "Add reverse lookup to place search domain".

### Task 2: Reverse lookup endpoint with Nominatim

**Files:**
- Modify: `backend/src/main/java/ch/tourplaner/place/nominatim/{NominatimClient,NominatimGeocoder,NominatimResult,NominatimPlaceMapper}.java`, `backend/src/main/java/ch/tourplaner/place/api/PlaceResource.java`, `backend/src/main/resources/application.properties`
- Modify (IT): `backend/src/integration-test/java/ch/tourplaner/FakeNominatim.java`; resources `backend/src/integration-test/resources/fake-nominatim/{reverse-spiez,reverse-thun,reverse-none}.json`
- Test: `backend/src/test/java/ch/tourplaner/place/nominatim/{NominatimGeocoderTest,NominatimPlaceMapperTest}.java` (extend); create `backend/src/integration-test/java/ch/tourplaner/place/PlaceReverseIT.java`

**Interfaces:**
- Consumes: Task 1.
- Produces:
  - `NominatimClient.reverse(@RestQuery double lat, @RestQuery double lon, @RestQuery String format, @RestQuery int zoom, @RestQuery int addressdetails, @RestQuery("accept-language") String acceptLanguage): NominatimResult`; `NominatimResult` gains `String error`.
  - `NominatimGeocoder.reverse` — `@CacheResult(cacheName = "reverse-places")`, same `throttle.run(...)`; `error` present → `Optional.empty()`; failures → `GeocoderUnavailableException` (as search).
  - `PlaceResource`: `@GET @Path("/reverse") RestResponse<Place> reverse(@QueryParam("lat") String lat, @QueryParam("lon") String lon)` → 200 / 404.
  - `FakeNominatim` `/reverse` stubs (match `lat`/`lon` query values exactly as the backend sends them — check the rendering, e.g. `46.7` not `46.700`): **catch-all (low priority) → `reverse-spiez.json`** (name `Spiez`); `46.758`/`7.628` → `reverse-thun.json` (name `Thun`); `46.9`/`7.1` → `reverse-none.json` (`{"error":"Unable to geocode"}`); `lat=1.234` → 500.

- [x] **Step 1: Failing unit tests** — geocoder: `reverseSendsPolicyParameters` (jsonv2, zoom 13, addressdetails 1, en, the given coordinates); `reverseMapsErrorAnswerToEmpty`; `reverseFailureIsUnavailable`; `reverseSharesTheThrottleWithSearch` (search then reverse on a fake clock → second call sleeps). Mapper: maps a reverse answer (name, type, area, lat, lon).
- [x] **Step 2: Failing ITs** `PlaceReverseIT` (`@WithTestResource(FakeNominatim.class)`, request log reset in `@BeforeEach`; each request-asserting test has its own coordinates): `findsNearestPlace` (`46.758,7.628` → 200, name `Thun`); `sendsPolicyConformRequest` (`46.111,7.222` → fake got `/reverse` with those values, `format=jsonv2`, `zoom=13`, `addressdetails=1`, `accept-language=en`, User-Agent as in `PlaceSearchIT`); `nothingNearGives404` (`46.9,7.1`); `invalidCoordinatesAreRejected` (`lat=abc&lon=7`, `lat=95&lon=7`, `lat=46` → 400; fake got nothing); `unavailableGives503` (`lat=1.234&lon=1`); `cachesByRoundedCoordinates` (`46.22201,7.33299` then `46.22199,7.33301` → fake got 1 request); `searchAndReverseShareTheThrottle` (search `q=throttle-check` then reverse at `46.333,7.444` → request times ≥ 1000 ms apart).
- [x] **Step 3: Run** `./gradlew test --tests '*Nominatim*'` and `./gradlew quarkusIntTest --tests '*PlaceReverseIT'` → FAIL.
- [x] **Step 4: Implement** (cache properties as in Global Constraints).
- [x] **Step 5: Run** → PASS; `./gradlew build` → BUILD SUCCESSFUL (incl. `PlaceSearchIT`, `WaypointsIT`).
- [x] **Step 6: Commit** "Add reverse place lookup endpoint".

### Task 3: Plan with stops (model, pins, tour view)

Refactor; S1.1 behaviour must stay green.

**Files:**
- Create: `frontend/src/plan/waypoint.ts`, `frontend/src/plan/place.ts`
- Modify: `frontend/src/plan/planStore.ts`, `frontend/src/api/backendApi.ts` (import `Place`), `frontend/src/map/{waypointPins,tourViewControl,mapNavigator}.ts`, `frontend/src/ui/{placeSearchField,waypointPanel}.ts` (minimal adaptation to the new store API only), `frontend/src/main.ts`
- Test: `frontend/test/plan/{waypoint,planStore}.test.ts`; adapt `frontend/test/map/{waypointPins,tourViewControl,mapNavigator}.test.ts` and whatever store calls the UI tests make

**Interfaces:**
- Produces:
  - `place.ts`: `type Place = { name; type; area; latitude; longitude }` (moved, unchanged).
  - `waypoint.ts`: `type Position = { latitude: number; longitude: number }`; `type NameSource = 'search' | 'lookup' | 'rider' | 'pending'`; `type Waypoint = Readonly<{ id: string; position: Position; name: string; nameSource: NameSource; place?: Place }>`; `type PinKind = { kind: 'start' } | { kind: 'stop'; number: number } | { kind: 'destination' }`; `newId(): string` (counter); `waypointFromPlace(place): Waypoint` (source `search`); `pendingWaypoint(position): Waypoint` (name `Looking up name…`).
  - `planStore.ts`: `type EndRole = 'start' | 'destination'`; `type Plan = Readonly<{ start?: Waypoint; stops: readonly Waypoint[]; destination?: Waypoint }>`; `PlanStore` with `plan()`, `setEnd(role, waypoint)`, `addStop(index, waypoint)`, `replace(id, waypoint)` (keeps the slot **and the old id**), `update(id, change: Partial<Pick<Waypoint, 'position' | 'name' | 'nameSource'>>)` (a position change drops `place`), `remove(id)`, `subscribe(listener)`; `waypointsInOrder(plan)`, `findWaypoint(plan, id)`. Untouched waypoints keep object identity.
  - `MapNavigator.centerOn(position: Position)`, `zoomToTour(positions: Position[])`.
  - `syncWaypointPins(store, navigator, addPin)` keyed by waypoint id; `AddPin = (waypoint: Waypoint, kind: PinKind) => Pin`; centres on a waypoint that is new or replaced and has source `search`.
  - `TourViewControl`: visible with `waypointsInOrder(plan).length >= 2`; zooms over all positions.

- [x] **Step 1: Failing tests** — store: starts `{ stops: [] }`; `setEnd`; `addStop(0|1|end)`; `replace` keeps slot and id; `update` changes only the given fields and drops `place` on position change; `remove` for start/stop/destination; untouched waypoints keep identity; one notification per change. `waypointsInOrder` order. Pins/control/navigator tests adapted (control visible with start + one stop; pins centre only on `search` waypoints).
- [x] **Step 2: Run** `cd frontend && npm test` → FAIL.
- [x] **Step 3: Implement.**
- [x] **Step 4: Run** → PASS; `npm run build`; `cd backend && ./gradlew quarkusIntTest --tests '*WaypointsIT'` → 4/4.
- [x] **Step 5: Commit** "Hold stops in the plan".

### Task 4: Search fields work on waypoint slots

**Files:**
- Modify: `frontend/src/ui/{placeSearchField,waypointPanel}.ts`
- Test: `frontend/test/ui/{placeSearchField,waypointPanel}.test.ts`

**Interfaces:**
- Consumes: Task 3.
- Produces:
  - `type WaypointSlot = { key: string; label: string; pin: PinKind; current(plan: Plan): Waypoint | undefined; choose(place: Place): void; clear(): void }`.
  - `createPlaceSearchField(slot: WaypointSlot, store: PlanStore, search): { element: HTMLElement; dispose(): void }` — `dispose` removes the document listener and the store subscription. Input id `place-search-<key>`; start/destination keep keys `start`/`destination`.
  - `renderWaypointPanel(store, search)` builds start/destination slots (`choose` → `setEnd(role, waypointFromPlace(place))`).
  - The input is not redrawn from the store while it has focus and its text differs from the shown name.
- [x] **Step 1: Failing tests** — existing field behaviour via slots (all S1.1 cases still pass); `dispose` stops redraws and outside-click handling; "store change while the rider types keeps the typed text".
- [x] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS; `npm run build`; `WaypointsIT` 4/4.
- [x] **Step 5: Commit** "Let search fields edit waypoint slots".

### Task 5: Stop insertion and name lookup

**Files:**
- Create: `frontend/src/plan/stopInsertion.ts`, `frontend/src/plan/mapEditing.ts`
- Modify: `frontend/src/api/backendApi.ts`
- Test: `frontend/test/plan/{stopInsertion,mapEditing}.test.ts`, `frontend/test/api/backendApi.test.ts` (extend)

**Interfaces:**
- Consumes: Task 3.
- Produces:
  - `reversePlace(position: Position, fetchFn = fetch): Promise<Place | null>` — `/api/places/reverse?lat=…&lon=…`; 404 → `null`; other non-2xx, network or non-object body → `PlaceSearchUnavailableError`.
  - `stopInsertionIndex(plan: Plan, position: Position): number` (rule in Global Constraints).
  - `nameFor(place: Place | null, position: Position): string`.
  - `createMapEditing(store, reverse: (p: Position) => Promise<Place | null>): MapEditing` with `placeAt(kind: 'start' | 'stop' | 'destination', position)` (new pending waypoint: `setEnd` replaces an end with a new id; stop via `addStop(stopInsertionIndex(...))`) and `move(id, position)` (`rider` → position only; otherwise position + pending). Each starts a lookup; result (name or coordinate fallback) applied per the rule in Global Constraints.

- [x] **Step 1: Failing tests** — insertion: between start and destination → 0; three legs, point near leg 2 → 1; tie → earlier; only start → stops.length; only destination → stops.length; neither, with 2 stops → 2. `nameFor` both forms. API: URL, 404 → null, 503 → error. mapEditing: `placeAt('stop')` inserts pending at the computed index; answer → `near Spiez`, source `lookup`; null → coordinates; rejection → coordinates; `placeAt('start')` replaces an existing start; `move` of a `search` waypoint → pending, then looked-up name; `move` of a `rider` waypoint → name kept, no lookup; "ignores the answer for an old position"; "keeps a rider name given while looking up"; "ignores the answer for a removed waypoint"; "ignores a failed lookup for a moved waypoint".
- [x] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS; `npm run build`.
- [x] **Step 5: Commit** "Add stop insertion and name lookup".

### Task 6: Browser test for points on the map (written first, fails)

**Files:**
- Create: `backend/src/integration-test/java/ch/tourplaner/MapEditingIT.java` (`@WithTestResource(FakeNominatim.class)`; setup and settle-waiting like `WaypointsIT`; no sleeps)

Setup for map clicks: set Start `Zürich` and Destination `Bern` by search, click `Zoom to whole tour`, wait until both pins are settled, then click the pixel midway between the two pin tips (inside the map). The fake answers `Spiez` for any unstubbed reverse point.

- [x] **Step 1: Write tests**:
  - `clickAddsStopWithLookedUpName`: midpoint click → menu with the three entries → `Add as stop` → `.waypoint-pin--stop` with text `1` visible; field `Stop 1` shows `near Spiez`; start pin position unchanged (±1 px).
  - `escapeClosesMenu`: click → menu visible → Escape → no menu, no stop pin.
  - `draggingAPinRenamesIt`: drag the destination pin (press at its bounding-box centre, move by (−60, 0) with `steps(10)`, release) → Destination field changes from `Bern` to `near Spiez`; no menu visible.
  - `renamedPinKeepsItsName`: `Rename` on Destination, type `Hotel Bären`, Enter → field shows it; drag the pin → field still `Hotel Bären`.
  - `addStopBySearch`: only Destination `Bern` set; click `+ Add stop` → field `Stop 1` focused → type `Zürich`, Enter, choose the option → `.waypoint-pin--stop` visible and `Stop 1` shows `Zürich`.
- [x] **Step 2: Run** `./gradlew quarkusIntTest --tests '*MapEditingIT'` → all FAIL on missing UI; record failures. The full build stays red until Task 8.
- [x] **Step 3: Commit** "Add browser test for points on the map".

### Task 7: Map menu, draggable numbered pins, wiring

**Files:**
- Create: `frontend/src/map/mapClickMenu.ts`
- Modify: `frontend/src/map/waypointPins.ts`, `frontend/src/ui/icons.ts`, `frontend/src/main.ts`, `frontend/src/style.css`
- Test: `frontend/test/map/{mapClickMenu,waypointPins}.test.ts`, `frontend/test/ui/icons.test.ts`

**Interfaces:**
- Consumes: Tasks 3, 5.
- Produces:
  - `createMapClickMenu(container: HTMLElement, onChoose: (kind: 'start' | 'stop' | 'destination', position: Position) => void): { element: HTMLElement; open(point: { x: number; y: number }, position: Position): void; close(): void; isOpen(): boolean }` — behaviour per Global Constraints; a cross marks the point; kept inside the container near edges.
  - `pinSvg(label?: string)` — optional white centred label.
  - `Pin = { setPosition(p: Position): void; setKind(k: PinKind): void; remove(): void }`; pins renumbered on stop list changes.
  - `main.ts`: `map.on('click')` → if menu open: close; else open (unless the target is inside a pin); `map.on('movestart')` → close; `addPin` builds a `Marker` (`draggable: true`, `anchor: 'bottom'`, classes `waypoint-pin waypoint-pin--<kind>`, element `click` stops propagation); `dragend` → `mapEditing.move(id, lngLat)`. Menu appended to `map.getContainer()`.
- [x] **Step 1: Failing tests** — menu: open shows three items; choosing calls `onChoose` with the position and closes; Escape closes; pointerdown outside closes; "a click that opens the menu does not close it" (dispatch the opening click bubbling to `document`); pins: stop pins numbered by order and renumbered after removal; moved waypoint → `setPosition` only; no centring for `pending`/`lookup`; icons: `pinSvg('2')` contains the number.
- [x] **Step 2: Run** → FAIL. **Step 3: Implement**; CSS stop pin `color: var(--forest-green)`.
- [x] **Step 4: Run** → PASS; `npm run build`; `MapEditingIT` `clickAddsStopWithLookedUpName`, `escapeClosesMenu`, `draggingAPinRenamesIt` → PASS. Note: `clickAddsStopWithLookedUpName` still waits for Task 8 (it asserts the `Stop 1` sidebar field), so it stays red until then; the rest of the step passes.
- [x] **Step 5: Commit** "Set and move waypoints on the map".

### Task 8: Stops in the sidebar, "+ Add stop", rename

**Files:**
- Modify: `frontend/src/ui/waypointPanel.ts`, `frontend/src/ui/placeSearchField.ts`, `frontend/src/ui/icons.ts` (`RENAME_SVG` pencil), `frontend/src/style.css`
- Create (if `placeSearchField.ts` would exceed ~220 lines): `frontend/src/ui/renameMode.ts`
- Test: `frontend/test/ui/{waypointPanel,placeSearchField}.test.ts`

**Interfaces:**
- Consumes: Tasks 4, 7 (`pinSvg(label)`).
- Produces:
  - Panel: Start, `Stop n` per stop, Destination, a `+ Add stop` button between every two neighbouring fields. Fields kept per slot key across redraws (stop slot key = waypoint id; `replace` keeps the id, so a stop field keeps focus after a search choice); dropped slots are `dispose`d. One UI-only empty stop field at a time: `+ Add stop` opens it at that position (numbering includes it), focused; choosing a place → `store.addStop(index, waypointFromPlace(place))`; focus leaving without a choice removes it (also when text was typed); a second `+ Add stop` replaces it. Stop slots: `choose` → `replace(id, waypointFromPlace(place))`, `clear` → `remove(id)`.
  - Label shows the small pin (`pinSvg(number?)`) instead of the dot.
  - Field shows `Looking up name…` while pending.
  - Rename: `Rename` button (pencil) shown when a waypoint is set; switches the input to name editing (class `place-search--renaming`, text selected); Enter → `store.update(id, { name, nameSource: 'rider' })` (blank → cancel); Escape or leaving → cancel; no search while renaming; the input is not redrawn during rename.
- [x] **Step 1: Failing tests** — panel: with two stops shows Start, Stop 1, Stop 2, Destination (by accessible name) and three `+ Add stop` buttons; empty Start/Destination still get one link; `+ Add stop` opens a focused empty field at the position and renumbers later stops; choosing adds the stop at that index; leaving it (empty or with text) removes it; a second `+ Add stop` replaces the first; stop field keeps focus after choosing; removed stop fields are disposed. Field: pending shows `Looking up name…`; rename saves on Enter (source `rider`), cancels on Escape/blur/blank; Enter during rename does not search; "answer during rename keeps the edited text"; Remove on a stop removes that stop.
- [x] **Step 2: Run** → FAIL. **Step 3: Implement.**
- [x] **Step 4: Run** → PASS; `npm run build`; `cd backend && ./gradlew build` → BUILD SUCCESSFUL, `MapEditingIT` 5/5, `WaypointsIT` 4/4; run `MapEditingIT` a second time.
- [x] **Step 5: Commit** "Show and edit stops in the sidebar".

### Task 9: Handbook and documentation

**Files:**
- Modify: `backend/src/integration-test/java/ch/tourplaner/handbook/HandbookScreenshots.java`, `docs/handbook/02-waypoints.md`, `docs/architecture.md`, `docs/glossary.md`, `docs/epics/E1-waypoints.md`, this plan

- [x] **Step 1: Screenshot scenarios** — `waypointsMapMenu` (Zürich and Bern set, zoomed to the tour, menu open between), `waypointsWithStops` (one stop by click, one by "+ Add stop"; sidebar and pins visible).
- [x] **Step 2: Run** `./gradlew handbookScreenshots` → BUILD SUCCESSFUL; inspect the pictures.
- [x] **Step 3: Handbook** — chapter 2 gains setting points on the map, dragging pins, stops and "+ Add stop", renaming. Rider language only.
- [x] **Step 4: Architecture** — reverse lookup in the place search flow; plan with stops and the map-editing module in the frontend data flow.
- [x] **Step 5: Glossary** — check "Waypoint"/"Pin" cover stops and numbered stop pins; adjust briefly.
- [x] **Step 6: Epic** — S1.2 `Status: done`; S1.3 acceptance criteria: the waypoint list and one-click removal now exist (S1.2); S1.3 keeps reorder by drag and round trip.
- [x] **Step 7: Final check** `./gradlew build` → BUILD SUCCESSFUL; set **Status:** finished.
- [x] **Step 8: Commit** "Document points on the map".
