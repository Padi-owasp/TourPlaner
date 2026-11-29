import { describe, expect, it } from 'vitest';
import type { Place } from '../../src/plan/place';
import { nameFor, newId, pendingWaypoint, waypointFromPlace } from '../../src/plan/waypoint';

const bern: Place = { name: 'Bern', type: 'City', area: 'Switzerland', latitude: 46.95, longitude: 7.45 };

describe('waypoint', () => {
  it('hands out distinct ids from a counter', () => {
    const first = newId();
    const second = newId();

    expect(first).toMatch(/^wp-\d+$/);
    expect(second).toMatch(/^wp-\d+$/);
    expect(Number(second.slice(3))).toBe(Number(first.slice(3)) + 1);
  });

  it('turns a searched place into a waypoint named after it', () => {
    const waypoint = waypointFromPlace(bern);

    expect(waypoint).toEqual({
      id: expect.stringMatching(/^wp-\d+$/),
      position: { latitude: 46.95, longitude: 7.45 },
      name: 'Bern',
      nameSource: 'search',
      place: bern,
    });
  });

  it('creates a pending waypoint whose name is still being looked up', () => {
    const waypoint = pendingWaypoint({ latitude: 46.6863, longitude: 7.6617 });

    expect(waypoint).toEqual({
      id: expect.stringMatching(/^wp-\d+$/),
      position: { latitude: 46.6863, longitude: 7.6617 },
      name: 'Looking up name…',
      nameSource: 'pending',
    });
    expect('place' in waypoint).toBe(false);
  });

  it('gives each waypoint its own id', () => {
    expect(waypointFromPlace(bern).id).not.toBe(waypointFromPlace(bern).id);
  });
});

describe('nameFor', () => {
  const position = { latitude: 46.68634, longitude: 7.66168 };

  it('names a looked-up place', () => {
    const place = { name: 'Spiez', type: 'town', area: 'Bern', latitude: 46.68, longitude: 7.66 };
    expect(nameFor(place, position)).toBe('near Spiez');
  });

  it('falls back to the coordinates with 4 decimals', () => {
    expect(nameFor(null, position)).toBe('46.6863, 7.6617');
  });

  it('keeps the sign of negative coordinates and shows no negative zero', () => {
    expect(nameFor(null, { latitude: -33.8688, longitude: -0.00001 })).toBe('-33.8688, 0.0000');
  });
});
