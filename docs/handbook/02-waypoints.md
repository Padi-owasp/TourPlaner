# 2. Waypoints

Waypoints are the places your tour passes. You set the **start**, the **destination** and any number of **stops** in between.

## Choosing a start and a destination

The panel on the left has a field for the **Start** (blue pin) and one for the **Destination** (orange pin).

1. Click into a field and type the name of a place, for example *Bern*.
2. Press **Enter** or click the magnifier. A list of matching places appears below the field, each with its kind and country.
3. Click the place you mean.

![Start set to Zürich, "Bern" searched for the destination](images/waypoints-search.png)

*Zürich is the start and has a blue pin on the map. "Bern" was typed into the destination field and the matching place is offered in the list.*

As soon as two points are set, a line shows the way between them (see [Defining legs](04-defining-legs.md)). The distance appears in the panel (see [See how long the tour is](04-defining-legs.md#see-how-long-the-tour-is)). When you choose a place, a pin appears on the map and the map centres on it. The start pin is blue, the destination pin is orange and stops are green with their number.

You can type any place across Europe. Adding the country helps when several places share a name.

## Setting points on the map

You can also pick a spot that has no name.

1. Click the map. A small menu opens at that spot.
2. Choose **Set as start**, **Add as stop** or **Set as destination**.

![Map menu after a click between Zürich and Bern](images/waypoints-map-menu.png)

*A click between the start and the destination offers the three choices.*

The menu closes when you press **Escape**, click the map again or move the map. The map itself stays where it is. A point set this way is named after a place close by, for example *near Willisau*. If no place is found, it shows its coordinates.

## Dragging pins

Drag any pin to move that point. It is renamed after a place close by, unless you gave it your own name (see below).

## Stops

A stop is a place you want to pass between start and destination. Stops are green pins numbered in the order of the tour.

- A stop added by a map click goes between the two points where it adds the least detour.
- Click **+ Add stop** between two fields to add a stop right there. An empty field opens; search for a place as usual. If you leave an empty stop field without choosing a place, it disappears again.

![Tour with two stops](images/waypoints-with-stops.png)

*Two stops between Zürich and Bern: Willisau set with a map click, Thun found by search.*

## Changing the order

The order of the fields is the order of the tour. Drag a point by its handle **⠿** on the left of its field and drop it where it should go; a blue line shows where it will land.

- The point at the top is the start, the one at the bottom the destination, all others are stops, numbered anew. The pins change colour and number accordingly.
- A point keeps its name when it moves, also a name you gave it yourself.
- An empty start or destination field stays where it is. A point dropped next to it becomes the first or last stop.

Swapping two neighbouring points keeps the sections of the leg between them, reversed. Other moves that separate the two points of a leg remove its sections (see [Defining legs](04-defining-legs.md)).

### Turning the tour around

Click **Turn tour around** below the fields (shown with at least two points). The order of all points is reversed: the start becomes the destination and the other way round. The sections of the legs are kept and ride in the opposite direction.

## Round trips

For a tour that ends where it starts, choose the same place as start and destination and add the stops you want to pass in between.

![Round trip from Bern via Thun and Biel/Bienne back to Bern](images/waypoints-round-trip.png)

*Bern is start and destination; Thun and Biel/Bienne are the stops. The orange destination pin covers the blue start pin.*

## Naming a point yourself

Click the pencil (**Rename**) in a field and type your own name, for example *Hotel Bären*. Press **Enter** to keep the name or **Escape** to cancel; clicking elsewhere also cancels. Your name is kept when you move the pin.

## When something goes wrong

A short message appears under the field:

- **No place found for '…'. Check the spelling or try a nearby town.** Nothing matches what you typed.
- **Place search is not available right now. Please try again in a moment.** The search cannot be reached at the moment.

## Changing or removing a place

- To change a place, type a new name in the field and choose from the list. If you leave the field without choosing, it shows the place you had chosen before.
- To remove a place, click the **✕** in its field. Its pin disappears from the map. A stop's field disappears with it.
- If you remove the start, the first stop becomes the start. If you remove the destination, the last stop becomes the destination.

## Seeing the whole tour

When at least two points are set, two buttons appear below the zoom buttons in the top right corner of the map:

- **Zoom to whole tour** fits the map so that all pins are visible.
- **Back to previous view** returns the map to where it was before. It is greyed out until there is a view to go back to.

![Start and destination set, map showing the whole tour](images/waypoints-start-and-destination.png)

*Zürich (blue pin, top right) and Bern (orange pin, bottom left) after **Zoom to whole tour**.*

## About TourPlaner

Click the menu button (the three lines) at the top left and choose **About TourPlaner** to see which version you are running.
