# E3 Define leg

Build each leg from sections of official cycle routes picked directly on the map.

## S3.1 Pick a route section

Status: done

As a rider I want to pick a section of an official route on the map so that my leg follows signposted routes.

- 'Define leg' between two waypoints starts picking routes for that leg
- Clicking a route on the map selects it; where several routes share the spot, a menu lets me choose one
- Two handles on the route mark the section, placed at the route points nearest to the leg's waypoints; dragging moves them along the route
- 'Apply' adds the section to the leg, shown on the map in the color of its route level; Escape cancels
- Moving a waypoint keeps the sections of its legs; sections of a leg whose waypoints are no longer neighbours are removed, except that swapping neighbours keeps them reversed

## S3.2 Several sections per leg

Status: done

As a rider I want to see and manage all sections of a leg so that I can combine several routes.

- The leg lists its sections in order
- Hovering a list entry highlights the section on the map
- A section can be removed

## S3.3 Sections follow waypoint changes

Status: done

As a rider I want my sections kept when I change waypoints so that I do not lose my work.

- Adding a stop splits the leg's sections between the two new legs; a section passing the stop is cut at the route point nearest to it
- Removing a stop merges the sections of both legs in tour order
- Sections of a leg whose waypoints are no longer neighbours are removed; turning the tour around keeps them, reversed
- The sections of a leg can be reordered

## S3.4 Adjust a section

Status: done

As a rider I want to move the start and end of an applied section so that I can fine-tune a leg without picking the route again.

- An edit button on each entry of the leg's section list opens the section for editing; its two handles appear at its current start and end
- Dragging a handle moves it along the section's route, also beyond the current ends
- 'Apply' replaces the section in place (same position in the leg's list); Escape keeps it unchanged
