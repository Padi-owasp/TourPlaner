# E4 Tour building

Join the chosen routes into one rideable tour.

## S4.1 Join selected routes

Status: open

As a rider I want my chosen routes joined into one line so that I see the tour I will actually ride.

- Selecting a suggested route adds it to the leg
- Only the used part of each route is kept, joined from the leg's start to its end
- A leg without selected routes is routed entirely by bike routing
- Changed waypoints rebuild the affected legs

## S4.2 Fill gaps

Status: open

As a rider I want gaps closed with bike-friendly paths so that the tour is continuous.

- Gaps between routes are filled by bike routing
- Gaps are found 
    - automatically if there does not exist a selected connecting official route
    - can be draw between two points on a selected official route in which case a route is calculated between these points.
- Official route and gap segments look different

## S4.3 Modify route

As a rider I want to change how a leg is routed.

- Select the route of a leg using the mouse, click change routing
- allows selecting new/different official routes or drwaing a gap that should be calculated
- recalculates the leg based on the new selection

## S4.4 Reorder and remove routes

Status: open

As a rider I want to change the order of selected routes or drop one so that I can try alternatives.

- Reorder or remove; the leg is rebuilt

## S4.5 Tour summary

Status: open

As a rider I want to see distances so that I can judge the tour.

- Distance per leg and total
- Share of the tour on official routes and "bridged" gaps.
