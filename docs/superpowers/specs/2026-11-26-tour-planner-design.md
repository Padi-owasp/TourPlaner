# TourPlaner – Design

## Intent

A personal tool to plan multi-day bicycle tours across Europe along official, signposted cycle routes (EuroVelo, national and regional networks). Switzerland is often, but not always, the start or destination. The single user is the author; the tool is not hosted or shared. The source code is public on GitHub.

The value lies in combining what is otherwise done by hand: finding which official routes lie between start and destination, stitching them into one tour, closing the gaps with bike-friendly paths, cutting the tour into daily stages and finding a place to sleep at the end of each stage.

## Goals

- Enter a start, optional intermediate points and a destination (place name or map click). A round trip is a tour whose destination equals its start, shaped by intermediate points.
- See the official cycle routes along each leg (the part between two consecutive points), ranked international → national → regional.
- Select routes; the tool joins them in a sensible order into one continuous tour and fills gaps with bike-optimized routing.
- Split the tour into daily stages by target distance or target riding duration; adjust stage ends manually.
- Per stage end: see accommodation candidates, open a Booking.com search for that area, pin chosen accommodations to the map, optionally add a pinned accommodation to the tour.
- Keep the plan in the browser between visits, save it as a file and load it again to continue.

## Non-goals

- User accounts, multi-user use, sharing, server-side storage.
- Fully automatic route selection (the user picks the routes on the map).
- Booking integration beyond opening a search (no prices, availability or reservations in the app).
- Turn-by-turn navigation or a mobile app.
- Routes outside Europe.
- Hosting on a publicly reachable server.

## Anti-goals

- The tool silently routes along roads instead of official cycle routes where an official route exists.
- A plan is lost because the browser was closed or the backend restarted.
- The backend abuses free public services (OpenStreetMap, BRouter) through uncontrolled request volume.

## Constraints

- No state on the server. The plan lives entirely in the client; the backend only computes.
- Free, keyless data sources wherever possible (OpenStreetMap ecosystem).
- Public services have usage policies (Nominatim: max. 1 request/s and an identifying User-Agent; Waymarked Trails: an identifying User-Agent; Overpass and BRouter: fair use). The backend must respect them.
- Booking.com offers no public API; only search links are possible.
- Runs on the author's machine or in a GitHub Codespace only. The Codespaces port stays private (the default), so no own authentication is needed.
- Project rules from `.claude/CLAUDE.md` apply: TDD, unit tests in `test`, integration tests in `integration-test`, small documented iterations, no commits to `main`.

## Approaches

| Approach | Trade-off |
|---|---|
| **A. JVM backend + TypeScript web frontend** (chosen) | Complex geometry logic (joining, gap detection, stage splitting) is easy to unit-test on the server; the backend can control request volume to public services. Requires running a backend. |
| B. Browser-only TypeScript app | Least to run, but all logic and all calls to public services sit in the browser, which is harder to test and to throttle. |
| C. Python (FastAPI) backend + TypeScript frontend | Like A, with strong geo libraries; no advantage over A for this author. |

Chosen: **A**, with client-side storage taken from B, so the backend is stateless.

Backend framework: **Quarkus** (chosen over Spring Boot as lighter, over Javalin for built-in dependency injection and test support).

Route discovery: **the user picks routes on the map** (chosen over fully automatic, which needs many heuristics to choose between overlapping routes, and over suggesting candidates per leg, which needs costly corridor searches and still leaves the choice to the user). The cycle route overlay already shows every route; a click selects one, and two handles mark the section used.

## Architecture

```mermaid
flowchart LR
    subgraph Browser
        UI[Map UI<br/>TypeScript + MapLibre GL]
        Store[(Browser storage<br/>+ plan file)]
        UI <--> Store
    end
    subgraph Backend[Quarkus backend – stateless]
        API[REST API]
        Domain[Domain logic<br/>joining, gaps, stages]
        Adapters[Adapters to external services]
        API --> Domain --> Adapters
    end
    UI <-->|JSON| API
    Adapters --> Nominatim[Nominatim<br/>geocoding]
    Adapters --> Overpass[Overpass API<br/>accommodations]
    Adapters --> WMT[Waymarked Trails<br/>route lookup and lines]
    Adapters --> BRouter[BRouter<br/>bike routing]
    UI --> Tiles[OpenFreeMap tiles<br/>+ Waymarked Trails cycling overlay]
    UI --> Booking[Booking.com search link]
```

- **Frontend**: TypeScript, Vite, MapLibre GL. Owns the plan, renders it, handles all editing, saves and loads.
- **Backend**: Quarkus (Java 25, Gradle). Exposes calculation endpoints; each request carries all input it needs. Domain logic is framework-free (clean architecture: domain does not depend on Quarkus or HTTP clients); external services are reached through adapter interfaces so they can be replaced by fakes in tests.
- **To run it** the backend serves the built frontend, so one process runs the whole tool, locally or in a Codespace. The Quinoa extension builds the frontend into the backend; in development Quarkus forwards UI requests to the Vite dev server.
- An in-memory cache in the backend for external responses is allowed (it is not plan state) and helps respect usage policies.

The current structure of the implemented system is described in [architecture](../../architecture.md).

## User flow

The tool opens with a map of Switzerland showing the base map and the cycle route overlay.

1. **Waypoints**: the user enters start, destination and optional intermediate points in order (type a place, geocoded via the backend, or click on the map). Consecutive waypoints form a *leg*.
2. **Pick routes**: for a leg the user clicks an official route on the map (the overlay shows them all); where several routes meet, a menu ordered international → national → regional → local lets the user choose. The route is loaded once with its lines.
3. **Mark sections**: two handles on the picked route, placed nearest to the leg's waypoints and dragged along the route, mark the section used; the section is the shortest way along the route between them. Applied sections are kept per leg in order, shown in the color of their route level and listed per leg in the waypoint panel, where they can be highlighted and removed.
4. **Build tour**: per leg, the backend loads each route's geometry, cuts each route to the section actually used (from the point nearest the previous element to the point nearest the next element), and connects consecutive parts, starting and ending at the leg's waypoints. Where the gap between two parts exceeds a threshold, BRouter computes a bike-optimized connection (profile `trekking`). The tour shows which segments are official route and which are gap fill.
5. **Stages**: the user enters a target per day: distance (km) or riding duration (h) with an average speed. The tool proposes stage ends; the user can drag a stage end along the track. Optional tour start date gives each stage a date; rest days after a stage shift the following dates. A stop can be marked as overnight stop, which always ends a stage.
6. **Accommodation**: for each stage end the map shows nearby accommodations from OpenStreetMap (hotel, guest house, hostel, campsite) and a link that opens a Booking.com search for that location (with dates if known). The user keeps a shortlist of candidate accommodations per stage end (from OSM or by clicking the map and entering a name/link/note). Candidates sit beside the tour; their detour is not counted. One candidate can be marked as the selected overnight accommodation: it then becomes an overnight stop of the tour and the affected legs are rebuilt; deselecting restores the original tour.
7. **Save / load**: every change is kept in browser storage automatically. "Save" downloads the plan as a JSON file; "Open" loads such a file and replaces the current plan.

## The plan

The plan is a single versioned JSON document owned by the client, containing:

- the waypoints in order (start, intermediate points, destination)
- per leg, the chosen sections in order (route id, ref, name, level and the section's line)
- the computed tour as ordered segments (geometry, kind: official route or gap fill, source route)
- stage settings (mode, target, average speed, start date) and stage ends (position along the tour)
- overnight flags on stops and rest days per stage
- candidate accommodations per stage end (name, position, optional link, note) and which one is selected

The file format carries a `version` field so older files can be migrated when the format evolves.

## External services

| Purpose | Service | Notes |
|---|---|---|
| Geocoding | Nominatim (OSM) | ≤ 1 req/s, identifying User-Agent |
| Accommodations | Overpass API | fair use |
| Route lookup and route lines | Waymarked Trails API (routes in an area, details per relation) | identifying User-Agent, throttled, route lines cached |
| Gap routing | BRouter (public brouter.de first; own Docker instance if limits bite) | profile `trekking` |
| Base map | OpenFreeMap vector tiles, Positron style | free, no key |
| Cycle route overlay | Waymarked Trails cycling tiles | shows all official routes visually |
| Booking | Booking.com search URL | link only |

## Epics and stories

The work is split into epics and stories in [`docs/epics/`](../../epics/), implemented in the order of their numbers (E0 → E6). The stories are the reference for detailed behavior.

## Left to the builder

- Exact REST endpoint shapes and DTOs.
- Thresholds (corridor margin, gap distance that triggers routing) — start with sensible values and make them configurable.
- Which geometry library to use in the backend (e.g. JTS) and in the frontend (e.g. Turf).
- Frontend structure and state management (keep it light; no heavy framework required).
- How integration tests fake external services (e.g. WireMock) and how frontend tests are split into unit and integration.
