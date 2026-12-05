# 3. Saving and loading a tour

## Saved automatically

Your tour is saved automatically in this browser after every change; there is no save button. When you open TourPlaner again, your tour is back and the map shows all of it.

## Export a tour

To keep a tour, back it up or take it to another device, save it as a tour file:

1. Click the menu button (the three lines) at the top left.
2. Choose **Export tour**.

The browser saves the file like any other download, usually in your download folder. The file is named after the start, the destination and today's date, for example `Zürich-Bern_2026-12-05.TourPlaner`. Without a start or destination, the name contains only what is set; an empty tour is saved as `tour_2026-12-05.TourPlaner`.

![The menu with Export tour, above a tour from Zürich to Bern](images/saving-export-menu.png)

*The open menu: **Export tour** saves the tour from Zürich to Bern as a file.*

## Import a tour

To continue with a tour you saved as a file:

1. Click the menu button (the three lines) at the top left.
2. Choose **Import tour**.
3. Choose the `.TourPlaner` file.

The imported tour replaces the current one, and the map shows all of it. If your current tour already has waypoints, TourPlaner asks first:

- **Export first** saves the current tour as a file, then imports.
- **Replace** imports without saving the current tour.
- **Cancel** keeps the current tour.

![The question before replacing the tour from Zürich to Bern](images/saving-import-question.png)

*Importing a tour while the tour from Zürich to Bern is open.*

A file that is not a tour file, or is damaged, is not imported: TourPlaner says *This file can't be read as a tour.* A tour saved by a newer version of TourPlaner cannot be imported either: *This tour was saved by a newer version of TourPlaner.* In both cases your current tour stays as it is.

## Start a new tour

To plan the next trip from scratch:

1. Click the menu button (the three lines) at the top left.
2. Choose **New tour**.

The waypoints are cleared and the map goes back to Switzerland. If your current tour has waypoints, TourPlaner asks first:

- **Export first** saves the current tour as a file, then starts the new tour.
- **Replace** starts the new tour without saving the current one.
- **Cancel** keeps the current tour.

![The question before starting a new tour while the tour from Zürich to Bern is open](images/saving-new-tour-question.png)

*Starting a new tour while the tour from Zürich to Bern is open.*
