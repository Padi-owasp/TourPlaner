# E2 Save & Load

Keep the tour safe and continue later.

## S2.1 Automatic browser storage

Status: done

As a rider I want every change kept automatically so that closing the browser never loses my tour.

- State is stored after each change
- Reopening the tool restores the tour

## S2.2 Export

Status: open

As a rider I want to save my tour as a file so that I can keep it, back it up or move it to another device.

- Export/Save downloads the tour as a file named after start, destination and date

## S2.3 Import

Status: open

As a rider I want to load a tour file so that I can continue where I left off.

- Import/Load replaces the stored tour with the file
- Asks first if the current tour isn't empty (Export first / Replace / Cancel)
- Unreadable or too-new files are rejected with a message; the current tour stays

## S2.4 New tour

Status: open

As a rider I want to start a new tour so that I can plan the next trip from scratch.

- New Tour clears the stored tour
- Asks first if the current tour isn't empty (Export first / Replace / Cancel)
