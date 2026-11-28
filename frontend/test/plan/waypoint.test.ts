import { describe, expect, it } from 'vitest';
import type { Place } from '../../src/plan/place';
import { newId, pendingWaypoint, waypointFromPlace } from '../../src/plan/waypoint';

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
