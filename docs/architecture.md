# Architecture

TourPlaner is one application: a Quarkus backend serves a TypeScript map frontend. The backend is stateless; the plan lives only in the browser and in a downloadable plan file.

## Modules

- `frontend/` — map UI (MapLibre GL). Owns the plan, editing, saving and loading. The plan is kept in the browser storage after every change, in the same versioned plan format that the plan file uses. Format version 2 adds the legs with their sections, version 3 the calculated ways that fill the gaps; older files are read as tours without them.
- `backend/` — REST API that wraps external services. Contains no plan state.

The frontend is built into the backend, so one process serves everything.

## Backend packages

```mermaid
flowchart LR
    api["place.api<br/>REST resource"] --> domain["place.domain<br/>Place, PlaceSearch, Geocoder"]
    pconfig["place.config<br/>wiring"] --> domain
    nominatim["place.nominatim<br/>adapter"] --> domain
    rapi["route.api<br/>REST resource"] --> rdomain["route.domain<br/>Route, RouteFinder, RouteCatalog"]
    rconfig["route.config<br/>wiring"] --> rdomain
    waymarked["route.waymarked<br/>adapter"] --> rdomain
    wapi["waycalc.api<br/>REST resource"] --> wdomain["waycalc.domain<br/>WayCalculator, BikeRouter"]
    wconfig["waycalc.config<br/>wiring, choice of the engine"] --> wdomain
    brouter["waycalc.brouter<br/>adapter"] --> wdomain
    nominatim --> throttle["throttle<br/>request throttle"]
    waymarked --> throttle
    brouter --> throttle
    domain --> geo["geo<br/>coordinates, lines"]
    waymarked --> geo
    wdomain --> geo
    info["info<br/>app name and version"]
```

Dependencies point towards the domain. The domains know neither HTTP nor Quarkus; the external services are reached through the `Geocoder`, `RouteCatalog` and `BikeRouter` interfaces, which tests replace with fakes. The adapters space their calls with the request throttle. `geo` holds what all features need to know about positions and lines, such as distances, projection and simplifying, and depends on nothing else in the application.

## Place search

```mermaid
sequenceDiagram
    participant UI as Frontend
    participant API as place.api
    participant S as PlaceSearch
    participant N as Nominatim adapter
    UI->>API: GET /api/places?q=Bern
    API->>S: find("Bern")
    S->>N: Geocoder.search("bern")
    N-->>S: places (cached, throttled)
    S-->>API: up to 5 places
    API-->>UI: JSON list (empty = not found)
```

`PlaceSearch` normalises the query (trimmed, lower case, inner spaces collapsed) before asking the geocoder, so equal queries share one cache entry. A blank query is rejected, and a failing external service is reported as "unavailable".

Besides searching by name, the frontend asks for the place near a position (`GET /api/places/reverse`) to name points set or moved on the map. The same domain, cache and throttle serve both; a position with no place nearby is reported as not found.

## Respecting the geocoding service's usage policy

- At most one request per second.
- Requests carry an identifying label (application name and version).
- Answers are cached per normalised query, and per position rounded to about 100 m for reverse lookups.
- Searches are limited to Europe.

## Route lookup

```mermaid
sequenceDiagram
    participant UI as Frontend
    participant API as route.api
    participant F as RouteFinder
    participant W as Waymarked Trails adapter
    UI->>API: GET /api/routes?west=…&south=…&east=…&north=…
    API->>F: routes in the box
    F->>W: RouteCatalog.within(box)
    W-->>F: routes (throttled)
    F-->>API: ordered by level, ref, name
    API-->>UI: id, ref, name, level
    UI->>API: GET /api/routes/relation/2938
    API->>F: route(id)
    F->>W: RouteCatalog.route(id)
    W-->>F: route with lines (cached, throttled)
    API-->>UI: route with its lines (404 = unknown)
```

A map click asks for the routes in a small box around the clicked point. Picking one loads the route once with its way as lines. The adapter joins the route's ways into as few lines as possible, simplifies them (about 10 m) and converts them from Web Mercator to longitude/latitude. Loaded routes are cached while the application runs; a failing service is reported as "unavailable" (503). Answers to the browser are compressed.

## Way calculation

```mermaid
sequenceDiagram
    participant UI as Frontend
    participant API as waycalc.api
    participant C as WayCalculator
    participant B as BRouter adapter
    UI->>API: GET /api/route-calc?fromLat=…&fromLon=…&toLat=…&toLon=…
    API->>C: way(from, to)
    C->>B: BikeRouter.route(from, to)
    B-->>C: path, no path or too far (cached, throttled)
    C-->>API: path simplified and attached to both points
    API-->>UI: result and line (503 = unavailable right now)
```

The backend calculates a quiet way for bikes between two points; that such a way fills a gap of a tour is known only to the frontend. `BikeRouter` promises a quiet way without saying how: rules and settings of a routing service stay in its adapter and in the application's configuration. The setting `tourplaner.routing.engine` names the adapter to use, so another service or a router inside the application can take over by adding one package; shared contract tests describe what each adapter must do.

BRouter was chosen because it prefers signposted routes and quiet roads most strongly. Its public server drops requests while it is busy; the backend then reports the way as unavailable, and the frontend asks again a few times, as long as the way is still needed. Calls are at least a second apart and answers are kept for a day.

Routing services move a point to the nearest road, however far away that is. A way starting or ending more than 500 m from the requested point therefore counts as no path; otherwise a stretch across a lake would look rideable.

## Frontend data flow

Data flows one way. A small plan store holds the waypoints: start, stops and destination, each with a name and where the name came from (search, lookup or rider). A map-editing module turns map clicks, pin drags and lookups into plan changes; a lookup result never overwrites a name the rider typed. The rules for the order of the waypoints also live in the plan: the sidebar only reports that a waypoint was dragged to a new place, and the plan decides the new roles (the first waypoint is the start, the last the destination; removing an end lets the neighbouring stop take its place). Components, the pins and the map never change each other directly: they send changes to the store and redraw from its state when notified. Automatic map movements go through one map navigator: the pins ask it to centre on a newly chosen place, and the tour view control (the map buttons "Zoom to whole tour" and "Back to previous view") asks it to fit the tour or go back. The navigator tells the control whether there is a view to go back to.

Importing a tour file reads it in the plan format, rejects unreadable or too-new files with a message, asks before replacing a tour that has waypoints, and then loads the whole plan into the store. The store tells its listeners that this change is a load, so the pins are redrawn without centring on any place; the navigator then shows the whole imported tour. Starting a new tour shares the asking and replacing with the import and loads an empty plan the same way; for an empty plan the navigator eases to the start view.

```mermaid
flowchart LR
    UI[Sidebar components] -->|changes| Store[Plan store]
    Store -->|notifies| UI
    Store -->|notifies| Pins[Map pins]
    Store -->|notifies| TV[Tour view control]
    Store -->|notifies| Sum[Tour summary]
    Map -->|clicks, drags| Edit[Map editing]
    Edit -->|changes| Store
    Edit -->|looks up names| API[Backend API]
    Pins -->|centre on place| Nav[Map navigator]
    TV -->|zoom to tour, back| Nav
    Nav -->|can go back| TV
    Nav -->|moves| Map[Map]
    Store -->|notifies| Storage[Plan storage]
```

### Defining legs

The plan also holds the legs that have sections: each leg names its two waypoints and lists the sections chosen for it (route id, ref, name, level and the section's line). A leg's sections stay when one of its waypoints moves. Adding a stop splits them at the route point nearest to the stop, removing a stop joins them again (touching pieces of one route merge), and swapping neighbours or turning the tour around keeps them reversed; any other change that separates a leg's two waypoints drops them.

A leg mode controller decides what a map click means while a leg is defined: it asks the backend for the routes at the click, lets the rider choose among several, loads the chosen route and hands it to a section editor; the latest click wins. The section editor joins the route's lines into a route network (line ends within about 20 m count as connected) and keeps the two handles on it: dragging snaps a handle to the nearest point of the route, and the section is the shortest way along the network between the handles. Everything that follows the pointer runs in the browser. Route layers on the map draw the applied sections in the color of their route level, a highlighted section, the edited route and section, the calculated ways, and gaps without a way as dashed straight lines; they redraw from the store and the leg mode.

The waypoint panel lists each leg's sections below its Define leg button, collapsible per leg. Removing or reordering entries goes through the plan store, as does the button that turns the tour around; pointing at an entry tells the route layers which section to highlight. The edit button of an entry asks the leg mode to open that section again: the leg mode reloads its route, puts the handles at the section's ends and, on Apply, replaces the section at its place in the leg.

After every edit, a leg fitting lets the sections of the changed legs meet: it loads their routes (kept in the browser once loaded), extends or shortens neighbouring sections along their route networks to where the routes cross or touch near their ends, lets the first and last section reach the leg's waypoints likewise, and writes the result back to the plan store. Ends that already touch stay. An end only moves along its section's line, never past the other end or onto another strand of the route; if one of two neighbours cannot move to a meeting place, both stay. A loaded tour stays as saved, a leg with a section open for editing waits until the edit ends, and a leg with a route that cannot be loaded stays as it is.

The distances of the legs (in the waypoint panel) and of the tour (in the tour summary) are measured in the browser from the lines of the plan: sections, calculated ways, and straight lines for gaps without a way, which are marked as "at least". They are measured again on every change and never saved, so they cannot contradict the lines.

The gap filling closes what is left between waypoints and sections. A gap is a stretch longer than about 20 m; shorter ones are drawn as a straight line. After every change of the plan, also after loading a tour, it takes the first gap without a fill, asks the backend for a way and writes it to the plan, then looks at the plan again. So there is never more than one request at a time, and unaffected legs keep their ways. A failed request is repeated with growing pauses before the gap counts as unavailable. If a change of the tour removes the gap being asked for, the request is abandoned and the next gap follows at once. A leg still being fitted or edited waits. A fill belongs to a gap by its two ends and its direction, because one-way streets can make the way back a different one. Gaps that got no answer or have no path are remembered while the tour is open, not in the plan.

```mermaid
flowchart LR
    Panel[Waypoint panel] -->|define leg, edit section| Mode[Leg mode]
    Map -->|clicks| Mode
    Mode -->|routes, route| API[Backend API]
    Mode -->|edits| Editor[Section editor]
    Handles[Section handles] -->|drags| Editor
    Mode -->|apply, replace| Store[Plan store]
    Store -->|leg gone| Mode
    Store -->|notifies| Layers[Route layers]
    Store -->|changed legs| Fitting[Leg fitting]
    Fitting -->|fitted sections| Store
    Store -->|gaps| Filling[Gap filling]
    Fitting -->|fit ended| Filling
    Mode -->|edit ended| Filling
    Filling -->|way between two points| API
    Filling -->|fills| Store
    Filling -->|problems| Notice[Gap notice]
    Mode -->|edit ended| Fitting
    Mode -->|notifies| Layers
    Mode -->|notifies| Bar[Leg mode bar]
    Panel -->|remove, reorder, turn around| Store
    Panel -->|highlight| Layers
```

If the browser refuses to keep the plan (for example because it is too large), a notice asks the rider to export the tour; it disappears with the next successful save.

At start-up the plan storage reads the kept plan before anything is drawn: the store starts with it, the map opens on the whole tour, and the pins are drawn without moving the map. Unreadable kept data, or data of a newer format version, is ignored and only replaced by the next change. Waypoint ids combine the time the page was loaded with a counter, so ids made now never clash with kept ones.

Checkpoint at epic E4: if redrawing by hand becomes unwieldy, the rendering layer moves to Preact; the store and the plan stay unchanged.
