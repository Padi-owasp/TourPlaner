# 4. Defining legs

A **leg** is the part of your tour between two waypoints that follow each other, for example from the start to the first stop. You define a leg by choosing **sections** of official cycle routes for it: the stretches of signposted routes you want to ride.

## Start defining a leg

As soon as two waypoints that follow each other are set, **Define leg** appears between them in the waypoint list.

![The waypoint list with Define leg between Zürich and Bern](images/legs-define-button.png)

*Define leg between the start Zürich and the destination Bern.*

Click **Define leg**. A bar at the top of the map shows which leg you are defining, for example *Define leg Zürich → Bern*. Clicks on the map now pick routes instead of setting waypoints.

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

- **Apply** adds the section to the leg. It stays on the map in the color of its route level: violet for international, red for national, olive for regional and grey for local routes, and it appears in the leg's list of sections in the waypoint list. You can then pick the next route for the same leg.
- **Cancel** or **Escape** drops the section you are marking; the leg's applied sections stay.
- **Done**, or **Escape** when no section is being marked, ends defining the leg.

Clicking another route while marking a section drops the unapplied section and picks the new route instead. **Apply** is not possible while both handles sit on the same spot.

Applied sections are part of your tour: they are saved in the browser and in the tour file, and they are shown again when you open TourPlaner or import the tour.

## See, reorder and remove sections

A leg can follow several routes one after the other. Below **Define leg**, the waypoint list shows how many sections the leg has, for example *▸ 2 sections*. Click it to show the sections in the order you ride them, each with a dot in the color of its route level; click it again to hide them. The lists are hidden when you open TourPlaner, and a leg's list opens by itself when it gets new sections, for example when you apply one or add a stop.

![The leg Zürich → Bern with its list of sections open and the Aare-Route highlighted on the map](images/legs-section-list.png)

*Pointing at the Aare-Route in the list highlights it on the map.*

- Point at a section in the list to highlight it on the map.
- Drag a section by its handle **⠿** to change the order. The order of the list is the order you ride the sections.
- Click **✎** next to a section to adjust its start and end (see below).
- Click **×** next to a section to remove it from the leg. When the last section is removed, the list disappears.

## Adjust a section

Click **✎** next to a section in the list to change where it starts or ends. The section opens on the map with its two handles at its current start and end, and the bar at the top of the map shows *Edit section* with the route's name.

![The Aare-Route opened again with its two handles, the end moved a little towards Zürich](images/legs-section-edit.png)

*The section's end handle is dragged a little; Apply keeps the new end.*

- Drag a handle along the route to move the start or end, also past where the section ends now.
- **Apply** keeps the change; the section stays at its place in the list.
- **Cancel** or **Escape** leaves the section as it was.
- Afterwards, if you were defining a leg, you go on defining the leg of the adjusted section; otherwise the bar closes.
- Clicking another route on the map instead picks that route as a new section and leaves the edited one unchanged.

## Sections meet by themselves

You do not have to place the handles exactly where two routes meet. Whenever you change a leg, TourPlaner connects its sections for you:

- Where the routes of two sections in a row cross or touch close to where the first ends and the second starts (within about 200 m), both sections are extended or shortened to meet there.
- The first section is extended or shortened to reach the leg's start if its route passes close by, and the last section likewise to reach the leg's end.

Click **✎** to see a section's new ends. Your waypoints never move, and a section you are adjusting is connected only when you are finished. Where routes do not come close enough, a gap stays between the sections. In an opened tour the sections stay as they were saved until you change it.

## Gaps are filled for you

TourPlaner joins your tour into one continuous line. Wherever no section leads on, TourPlaner looks for a quiet way for bikes: between two sections, from the start of a leg to its first section, and from the last section to the end of the leg. A leg without sections is filled as a whole. You do not have to do anything; whenever you change the tour, the ways that no longer fit are replaced.

![The leg Zürich → Bern with the Aare-Route as section and a quiet way leading to it](images/legs-filled-gaps.png)

*The Aare-Route is the section, in the color of its level. The thinner dark blue line is the way from Zürich to it; at Bern the section reaches the destination by itself.*

- A **thin dark blue line** is such a way. It is not a signposted route, so you will not find signs for it everywhere.
- A **dashed straight line** is a gap without a way: it is still being looked for, or none was found. Do not take it for a way you can ride.

Finding a way can take a moment, and several gaps are filled one after the other. If something does not work, a message appears above the waypoint list:

- *Some gaps could not be routed.* No answer came at the moment. Click **Try again**, now or later.
- *Some gaps have no way for bikes. Add a stop or a section there.* There is no way to be found, for example because a waypoint lies far from any road. Move the waypoint, add a stop, or choose a section that leads across.

The ways are saved with your tour. When you open it again you see the same ways as before.

## See how long the tour is

As soon as two waypoints are set, you see how far you will ride; the picture above shows both places:

- Beside **Define leg** stands the distance of that leg.
- Below the waypoint list, a summary shows the **Total** of the tour, and how much of it follows **Official routes** and **Calculated ways**, in kilometres and percent.

While a gap has no way, it counts with its straight line. The way you will ride there is longer, so the leg shows **≥** in front of its distance, the total says **at least**, and the summary shows the missing part as **Not routed yet**.

The numbers follow every change of the tour. While you mark or adjust a section they stay as they are until you click **Apply**. Climbs are not included.

## When waypoints change

Your sections follow the changes you make to the waypoints:

- Moving a waypoint, by dragging its pin or by choosing another place in its field, keeps the sections of its legs.
- Adding a stop inside a leg splits its sections between the two new legs. The section that passes the stop is cut at its point nearest to the stop. Put a leg's sections in riding order before adding a stop to it.
- Removing a stop joins the sections of its two legs again; pieces of the same route that touch merge into one section.
- Removing the start or destination removes the sections of its leg.
- Turning the tour around or swapping two neighbouring waypoints keeps the sections, reversed.
- Other moves that separate a leg's two waypoints remove its sections.

## When the tour cannot be kept in the browser

A tour with many long sections may become too large to be saved in the browser. TourPlaner then shows *This tour is too large to keep in the browser. Export it to keep your changes.* Export the tour as a file (see [Saving and loading a tour](03-saving-and-loading.md)) so you do not lose your changes. The message disappears as soon as the tour can be saved in the browser again.
