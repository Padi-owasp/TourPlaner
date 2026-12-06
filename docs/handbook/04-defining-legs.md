# 4. Defining legs

A **leg** is the part of your tour between two waypoints that follow each other, for example from the start to the first stop. You define a leg by choosing **sections** of official cycle routes for it: the stretches of signposted routes you want to ride.

## Start defining a leg

As soon as two waypoints that follow each other are set, **Define leg** appears between them in the waypoint list.

![The waypoint list with Define leg between Zürich and Bern](images/legs-define-button.png)

*Define leg between the start Zürich and the destination Bern.*

Click **Define leg**. A bar at the top of the map shows which leg you are defining, for example *Define leg Zürich → Bern*, and a dashed line connects the two waypoints. Clicks on the map now pick routes instead of setting waypoints.

## Pick a route

Click a cycle route on the map, close to its line.

- If only one route runs there, it is picked right away.
- If several routes share the spot, a menu lists them, the most widely known first (international, national, regional, then local routes). Click the one you want, or press **Escape** to close the menu.
- If no route is there, *No route here* appears briefly; click closer to a route line.
- If routes cannot be looked up at the moment, *Routes are unavailable right now.* appears; try again a little later.

![A menu listing the routes along the Aare near Solothurn](images/legs-route-choice.png)

*Several routes meet near Solothurn: the menu lets you choose one.*

While the route is loading, the bar says *Loading …* with its name.

## Mark the section

The picked route is drawn on the map. Two round handles mark the section you are about to add: the white one where it starts, the dark one where it ends. They are placed at the points of the route nearest to the leg's two waypoints, and the section between them is drawn strongly in the color of the route.

![The Aare-Route picked for the leg Zürich → Bern, with its two handles](images/legs-section-handles.png)

*The Aare-Route picked for the leg from Zürich to Bern. The handles sit where the route comes closest to Zürich and to Bern.*

Drag a handle to change the section. A handle always stays on the route, and the section always follows the route along the shortest way between the handles. If a route has gaps, the end handle stays on the same stretch as the start handle.

## Apply, cancel or finish

- **Apply** adds the section to the leg. It stays on the map in the color of its route level: violet for international, red for national, olive for regional and grey for local routes. You can then pick the next route for the same leg.
- **Cancel** or **Escape** drops the section you are marking; the leg's applied sections stay.
- **Done**, or **Escape** when no section is being marked, ends defining the leg.

Clicking another route while marking a section drops the unapplied section and picks the new route instead. **Apply** is not possible while both handles sit on the same spot.

Applied sections are part of your tour: they are saved in the browser and in the tour file, and they are shown again when you open TourPlaner or import the tour.

## When sections are removed

Moving a waypoint, by dragging its pin or by choosing another place in its field, keeps the sections of its legs. The sections of a leg are removed when its two waypoints no longer follow each other, for example when you add a stop between them, remove one of them or change the order of the waypoints.

## When the tour cannot be kept in the browser

A tour with many long sections may become too large to be saved in the browser. TourPlaner then shows *This tour is too large to keep in the browser. Export it to keep your changes.* Export the tour as a file (see [Saving and loading a tour](03-saving-and-loading.md)) so you do not lose your changes. The message disappears as soon as the tour can be saved in the browser again.
