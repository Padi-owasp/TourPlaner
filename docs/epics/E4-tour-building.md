# E4 Tour building

Join the legs' waypoints and sections into one rideable tour.

## S4.1 Sections meet

Status: open

As a rider I want neighbouring sections to connect by themselves so that I do not have to place handles precisely.

- Consecutive sections whose routes cross or touch (closer than about 20 m) within about 200 m of their ends are extended or shortened along their routes to meet there
- The first and last section is likewise extended or shortened to touch its waypoint
- This happens whenever the leg changes; the handles show the real ends

## S4.2 Rideable leg

Status: open

As a rider I want each leg joined into one continuous line so that I see the tour I will actually ride.

- The leg runs from its start waypoint through its sections in list order to its end waypoint; every remaining gap is filled by bike routing, a leg without sections entirely
- Official route and gap fill look different; the straight leg line is replaced by the joined line
- Changing waypoints or sections rebuilds only the affected legs

## S4.3 Tour summary

Status: open

As a rider I want to see distances so that I can judge the tour.

- Distance per leg and total
- Share of the tour on official routes and on gap fill
