# Architecture

TourPlaner is one application: a Quarkus backend serves a TypeScript map frontend. The backend is stateless; the plan lives only in the browser and in a downloadable plan file.

## Modules

- `frontend/` — map UI (MapLibre GL). Owns the plan, editing, saving and loading. The plan is kept in the browser storage after every change, in the same versioned plan format that the plan file uses.
- `backend/` — REST API that wraps external services. Contains no plan state.

The frontend is built into the backend, so one process serves everything.

## Backend packages

```mermaid
flowchart LR
    api["place.api<br/>REST resource"] --> domain["place.domain<br/>Place, PlaceSearch, Geocoder"]
    nominatim["place.nominatim<br/>adapter"] --> domain
    info["info<br/>app name and version"]
```

Dependencies point towards the domain. The domain knows neither HTTP nor Quarkus; the external service is reached through the `Geocoder` interface, which tests replace with a fake.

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

## Frontend data flow

Data flows one way. A small plan store holds the waypoints: start, stops and destination, each with a name and where the name came from (search, lookup or rider). A map-editing module turns map clicks, pin drags and lookups into plan changes; a lookup result never overwrites a name the rider typed. The rules for the order of the waypoints also live in the plan: the sidebar only reports that a waypoint was dragged to a new place, and the plan decides the new roles (the first waypoint is the start, the last the destination; removing an end lets the neighbouring stop take its place). Components, the pins and the map never change each other directly: they send changes to the store and redraw from its state when notified. Automatic map movements go through one map navigator: the pins ask it to centre on a newly chosen place, and the tour view control (the map buttons "Zoom to whole tour" and "Back to previous view") asks it to fit the tour or go back. The navigator tells the control whether there is a view to go back to.

Importing a tour file reads it in the plan format, rejects unreadable or too-new files with a message, asks before replacing a tour that has waypoints, and then loads the whole plan into the store. The store tells its listeners that this change is a load, so the pins are redrawn without centring on any place; the navigator then shows the whole imported tour. Starting a new tour shares the asking and replacing with the import and loads an empty plan the same way; for an empty plan the navigator eases to the start view.

```mermaid
flowchart LR
    UI[Sidebar components] -->|changes| Store[Plan store]
    Store -->|notifies| UI
    Store -->|notifies| Pins[Map pins]
    Store -->|notifies| TV[Tour view control]
    Map -->|clicks, drags| Edit[Map editing]
    Edit -->|changes| Store
    Edit -->|looks up names| API[Backend API]
    Pins -->|centre on place| Nav[Map navigator]
    TV -->|zoom to tour, back| Nav
    Nav -->|can go back| TV
    Nav -->|moves| Map[Map]
    Store -->|notifies| Storage[Plan storage]
```

At start-up the plan storage reads the kept plan before anything is drawn: the store starts with it, the map opens on the whole tour, and the pins are drawn without moving the map. Unreadable kept data, or data of a newer format version, is ignored and only replaced by the next change. Waypoint ids combine the time the page was loaded with a counter, so ids made now never clash with kept ones.

Checkpoint at epic E4: if redrawing by hand becomes unwieldy, the rendering layer moves to Preact; the store and the plan stay unchanged.
