import { beforeEach, describe, expect, it } from 'vitest';
import type { Place } from '../../src/plan/place';
import { waypointsInOrder, type Plan } from '../../src/plan/planStore';
import { waypointFromPlace, type Waypoint } from '../../src/plan/waypoint';
import { moveWaypoint, reversedTour, withoutWaypoint } from '../../src/plan/waypointOrder';

const place = (name: string, latitude: number, longitude: number): Place => ({
  name,
  type: 'City',
  area: 'Switzerland',
  latitude,
  longitude,
});

describe('waypointOrder', () => {
  let zurich: Waypoint;
  let thun: Waypoint;
  let spiez: Waypoint;
  let bern: Waypoint;
  let plan: Plan;

  beforeEach(() => {
    zurich = waypointFromPlace(place('Zürich', 47.37, 8.54));
    thun = waypointFromPlace(place('Thun', 46.76, 7.63));
    spiez = waypointFromPlace(place('Spiez', 46.69, 7.68));
    bern = { ...waypointFromPlace(place('Bern', 46.95, 7.45)), name: 'Hotel Bären', nameSource: 'rider' };
    plan = { start: zurich, stops: [thun, spiez], destination: bern };
  });

  describe('moveWaypoint', () => {
    it('makes a stop moved to the top the start', () => {
      expect(moveWaypoint(plan, spiez.id, 0)).toEqual({ start: spiez, stops: [zurich, thun], destination: bern });
    });

    it('makes the start moved to the bottom the destination', () => {
      expect(moveWaypoint(plan, zurich.id, 4)).toEqual({ start: thun, stops: [spiez, bern], destination: zurich });
    });

    it('reverses a tour of start and destination', () => {
      expect(moveWaypoint({ start: zurich, stops: [], destination: bern }, bern.id, 0)).toEqual({
        start: bern,
        stops: [],
        destination: zurich,
      });
    });

    it('keeps an empty destination empty', () => {
      const moved = moveWaypoint({ start: zurich, stops: [thun] }, zurich.id, 2);

      expect(moved).toEqual({ start: thun, stops: [zurich] });
      expect('destination' in moved).toBe(false);
    });

    it('keeps an empty start empty', () => {
      const moved = moveWaypoint({ stops: [thun], destination: bern }, bern.id, 0);

      expect(moved).toEqual({ stops: [bern], destination: thun });
      expect('start' in moved).toBe(false);
    });

    it('returns the same plan for a move to its own place', () => {
      expect(moveWaypoint(plan, thun.id, 1)).toBe(plan);
      expect(moveWaypoint(plan, thun.id, 2)).toBe(plan);
      expect(moveWaypoint(plan, 'wp-unknown', 0)).toBe(plan);
    });

    it('keeps the moved waypoints unchanged', () => {
      const moved = waypointsInOrder(moveWaypoint(plan, bern.id, 1));

      expect(moved).toHaveLength(4);
      [zurich, bern, thun, spiez].forEach((waypoint, index) => expect(moved[index]).toBe(waypoint));
    });
  });

  describe('withoutWaypoint', () => {
    it('makes the first stop the start when the start is removed', () => {
      expect(withoutWaypoint(plan, zurich.id)).toEqual({ start: thun, stops: [spiez], destination: bern });
    });

    it('makes the last stop the destination when the destination is removed', () => {
      expect(withoutWaypoint(plan, bern.id)).toEqual({ start: zurich, stops: [thun], destination: spiez });
    });

    it('removes a stop', () => {
      expect(withoutWaypoint(plan, thun.id)).toEqual({ start: zurich, stops: [spiez], destination: bern });
    });

    it('leaves the other end alone when no stop is there', () => {
      const removed = withoutWaypoint({ start: zurich, stops: [], destination: bern }, zurich.id);

      expect(removed).toEqual({ stops: [], destination: bern });
      expect('start' in removed).toBe(false);
    });

    it('returns the same plan for an unknown waypoint', () => {
      expect(withoutWaypoint(plan, 'wp-unknown')).toBe(plan);
    });
  });
});

describe('reversedTour', () => {
  const wp = (id: string): Waypoint => ({ id, position: { latitude: 47, longitude: 8 }, name: id, nameSource: 'rider' });
  const [a, b, c, d] = ['a', 'b', 'c', 'd'].map(wp) as [Waypoint, Waypoint, Waypoint, Waypoint];

  it('turns the tour around', () => {
    expect(reversedTour({ start: a, stops: [b, c], destination: d })).toEqual({ start: d, stops: [c, b], destination: a });
  });

  it('turns a tour without destination around', () => {
    const turned = reversedTour({ start: a, stops: [b, c] });

    expect(turned).toEqual({ start: c, stops: [b, a] });
    expect('destination' in turned).toBe(false);
  });

  it('turns a tour without start around', () => {
    const turned = reversedTour({ stops: [b, c], destination: d });

    expect(turned).toEqual({ stops: [d, c], destination: b });
    expect('start' in turned).toBe(false);
  });

  it('returns the same plan with fewer than two waypoints', () => {
    const plan: Plan = { start: a, stops: [] };

    expect(reversedTour(plan)).toBe(plan);
    expect(reversedTour({ stops: [] })).toEqual({ stops: [] });
  });
});
