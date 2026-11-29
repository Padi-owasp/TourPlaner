# E1 Waypoints

Define where the tour starts, ends and passes through.

## S1.1 Start and destination by name

Status: done

As a rider I want to type a place name for start and destination so that I don't have to search the map.

- Typing shows matching places across Europe
- Choosing one sets a marker and centers the map
- Unknown names show a clear message

## S1.2 Points on the map

Status: done

As a rider I want to set and move points directly on the map so that I can pick spots that have no name.

- Click opens a menu: Set as start / Add as stop / Set as destination
- A new stop goes into the leg it is closest to
- Markers can be dragged to a new position

## S1.3 Stops along the way

Status: done

As a rider I want to add, reorder and remove stops so that the tour passes the places I want to see.

- Waypoint list: start, stops, destination (with adding and removing from S1.2)
- Reorder by drag, start and destination included: the top waypoint is the start, the bottom one the destination; empty start or destination fields stay in place
- Removing the start or destination lets the first or last stop take its place
- A round trip is planned by choosing the same place as start and destination; there is no separate function for it
