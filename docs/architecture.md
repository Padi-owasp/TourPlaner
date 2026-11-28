# Architecture

TourPlaner is one application: a Quarkus backend serves a TypeScript map frontend. The backend is stateless; the plan lives only in the browser and in a downloadable plan file.

## Modules

- `frontend/` — map UI (MapLibre GL). Owns the plan, editing, saving and loading.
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
    API->>S: search("Bern")
    S->>N: geocode("Bern")
    N-->>S: places (cached, throttled)
    S-->>API: up to 5 places
    API-->>UI: JSON list (empty = not found)
```

A blank query is rejected, and a failing external service is reported as "unavailable".

## Respecting the geocoding service's usage policy

- At most one request per second.
- Requests carry an identifying label (application name and version).
- Answers are cached per normalised query.
- Searches are limited to Europe.

## Frontend data flow

Data flows one way. A small plan store holds the waypoints. Components, the pins and the map never change each other directly: they send changes to the store and redraw from its state when notified. Automatic map movements go through one map navigator.

```mermaid
flowchart LR
    UI[Sidebar components] -->|changes| Store[Plan store]
    Store -->|notifies| UI
    Store -->|notifies| Pins[Map pins]
    Store -->|notifies| Nav[Map navigator]
```

Checkpoint at epic E4: if redrawing by hand becomes unwieldy, the rendering layer moves to Preact; the store and the plan stay unchanged.
