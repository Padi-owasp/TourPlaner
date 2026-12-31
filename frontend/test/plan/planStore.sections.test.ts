import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Place } from '../../src/plan/place';
import { createPlanStore, waypointsInOrder, type Leg, type PlanStore } from '../../src/plan/planStore';
import type { Section } from '../../src/plan/section';
import { pendingWaypoint, waypointFromPlace, type Waypoint } from '../../src/plan/waypoint';
import { at, position } from '../route/geometry';

const place = (name: string, latitude: number, longitude: number): Place => ({
  name,
  type: 'City',
  area: 'Switzerland',
  latitude,
  longitude,
});

describe('planStore sections', () => {
  let store: PlanStore;
  let zurich: Waypoint;
  let bern: Waypoint;
  let thun: Waypoint;
  let spiez: Waypoint;

  beforeEach(() => {
    store = createPlanStore();
    zurich = waypointFromPlace(place('Zürich', 47.37, 8.54));
    bern = waypointFromPlace(place('Bern', 46.95, 7.45));
    thun = waypointFromPlace(place('Thun', 46.76, 7.63));
    spiez = waypointFromPlace(place('Spiez', 46.69, 7.68));
  });

  const section: Section = {
    routeId: 'relation/1',
    name: 'Aare Route',
    level: 'national',
    line: [
      [8, 47],
      [7, 46],
    ],
  };
  const sectionsOf = (from: string, to: string) =>
    store.plan().legs?.find((leg) => leg.from === from && leg.to === to)?.sections;

  beforeEach(() => {
    store.setEnd('start', zurich);
    store.setEnd('destination', bern);
  });

  it('adds a section to a leg', () => {
    store.addSection(zurich.id, bern.id, section);

    expect(sectionsOf(zurich.id, bern.id)).toEqual([section]);
  });

  it('ignores a section for waypoints that are not neighbours', () => {
    store.addStop(0, thun);
    const listener = vi.fn();
    store.subscribe(listener);

    store.addSection(zurich.id, bern.id, section);

    expect(store.plan().legs).toBeUndefined();
    expect(listener).not.toHaveBeenCalled();
  });

  it('keeps sections when a waypoint is moved on the map', () => {
    store.addSection(zurich.id, bern.id, section);

    store.update(bern.id, { position: { latitude: 46, longitude: 7 } });

    expect(sectionsOf(zurich.id, bern.id)).toEqual([section]);
  });

  it('keeps sections when an end gets another place', () => {
    store.addSection(zurich.id, bern.id, section);

    store.replace(bern.id, spiez);

    expect(sectionsOf(zurich.id, bern.id)).toEqual([section]);
  });

  it('removes a section and notifies once', () => {
    const other: Section = { ...section, routeId: 'relation/2' };
    store.addSection(zurich.id, bern.id, section);
    store.addSection(zurich.id, bern.id, other);
    const listener = vi.fn();
    store.subscribe(listener);

    store.removeSection({ from: zurich.id, to: bern.id, index: 0 });

    expect(sectionsOf(zurich.id, bern.id)).toEqual([other]);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith(store.plan(), 'edit');
  });

  it('removes the leg with its last section', () => {
    store.addSection(zurich.id, bern.id, section);

    store.removeSection({ from: zurich.id, to: bern.id, index: 0 });

    expect(store.plan().legs).toBeUndefined();
  });

  it('ignores an unknown section without notifying', () => {
    store.addSection(zurich.id, bern.id, section);
    const listener = vi.fn();
    store.subscribe(listener);

    store.removeSection({ from: zurich.id, to: bern.id, index: 1 });
    store.removeSection({ from: bern.id, to: zurich.id, index: 0 });

    expect(listener).not.toHaveBeenCalled();
  });

  it('replaces a section and notifies once', () => {
    const other: Section = { ...section, routeId: 'relation/2' };
    store.addSection(zurich.id, bern.id, section);
    const listener = vi.fn();
    store.subscribe(listener);

    store.replaceSection({ from: zurich.id, to: bern.id, index: 0 }, other);

    expect(sectionsOf(zurich.id, bern.id)).toEqual([other]);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith(store.plan(), 'edit');
  });

  it('ignores replacing an unknown section without notifying', () => {
    store.addSection(zurich.id, bern.id, section);
    const listener = vi.fn();
    store.subscribe(listener);

    store.replaceSection({ from: zurich.id, to: bern.id, index: 1 }, section);
    store.replaceSection({ from: bern.id, to: zurich.id, index: 0 }, section);

    expect(listener).not.toHaveBeenCalled();
  });

  it('sets the sections of a leg and notifies once as an edit', () => {
    const other: Section = { ...section, routeId: 'relation/2' };
    store.addSection(zurich.id, bern.id, section);
    const listener = vi.fn();
    store.subscribe(listener);

    store.setSections(zurich.id, bern.id, [other, section]);

    expect(sectionsOf(zurich.id, bern.id)).toEqual([other, section]);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith(store.plan(), 'edit');
  });

  it('ignores setting the same sections or an unknown leg', () => {
    store.addSection(zurich.id, bern.id, section);
    const listener = vi.fn();
    store.subscribe(listener);

    store.setSections(zurich.id, bern.id, sectionsOf(zurich.id, bern.id)!);
    store.setSections(bern.id, zurich.id, [section]);

    expect(listener).not.toHaveBeenCalled();
  });

  describe('fills', () => {
    const fills = [[at(0, 0), at(1000, 0)]];

    it('sets the fills and notifies once', () => {
      const listener = vi.fn();
      store.subscribe(listener);

      store.setFills(fills);
      store.setFills(fills);

      expect(store.plan().fills).toBe(fills);
      expect(listener).toHaveBeenCalledTimes(1);
      expect(listener).toHaveBeenCalledWith(store.plan(), 'edit');
    });

    it('holds no fills after setting an empty list', () => {
      store.setFills(fills);

      store.setFills([]);

      expect(store.plan()).not.toHaveProperty('fills');
    });

    it('notifies nobody when there are no fills to remove', () => {
      const listener = vi.fn();
      store.subscribe(listener);

      store.setFills([]);

      expect(listener).not.toHaveBeenCalled();
    });

    it('keeps the fills through every other change', () => {
      store.setFills(fills);
      const changes: (() => void)[] = [
        () => store.addSection(zurich.id, bern.id, section),
        () => store.removeSection({ from: zurich.id, to: bern.id, index: 0 }),
        () => store.addStop(0, thun),
        () => store.update(thun.id, { position: position(5, 5) }),
        () => store.move(thun.id, 0),
        () => store.turnAround(),
        () => store.remove(thun.id),
        () => store.setEnd('destination', spiez),
      ];

      for (const change of changes) {
        const before = store.plan();
        change();
        expect(store.plan()).not.toBe(before);
        expect(store.plan().fills).toBe(fills);
      }
    });
  });
});

const along = (routeId: string, from: number, to: number): Section => ({
  routeId,
  name: routeId,
  level: 'national',
  line: [at(from, 0), at((from + to) / 2, 0), at(to, 0)],
});
const reversed = (section: Section): Section => ({ ...section, line: [...section.line].reverse() });
const legOf = (from: Waypoint, to: Waypoint, ...sections: Section[]): Leg => ({
  from: from.id,
  to: to.id,
  sections,
});

describe('planStore sections along waypoint changes', () => {
  let store: PlanStore;
  const a = pendingWaypoint(position(0, 0));
  const b = pendingWaypoint(position(1000, 0));
  const c = pendingWaypoint(position(2000, 0));
  const first = along('relation/1', 0, 400);
  const second = along('relation/2', 600, 2000);

  beforeEach(() => {
    store = createPlanStore();
  });

  it('splits the sections when a stop is added in the leg', () => {
    store.load({ start: a, stops: [], destination: c, legs: [legOf(a, c, first, second)] });
    const stop = pendingWaypoint(position(500, 0));

    store.addStop(0, stop);

    expect(store.plan().legs).toEqual([legOf(a, stop, first), legOf(stop, c, second)]);
  });

  it('restores the leg when an added stop is removed', () => {
    const whole = along('relation/3', 0, 1000);
    const rest = along('relation/4', 1000, 2000);
    store.load({ start: a, stops: [b], destination: c, legs: [legOf(a, b, whole), legOf(b, c, rest)] });
    const original = store.plan().legs;
    const stop = pendingWaypoint(position(500, 0));
    store.addStop(0, stop);
    expect(store.plan().legs).toHaveLength(3);

    store.remove(stop.id);

    expect(store.plan().legs).toEqual(original);
  });

  it('drops the leg of a removed end', () => {
    store.load({ start: a, stops: [b], destination: c, legs: [legOf(a, b, first), legOf(b, c, second)] });

    store.remove(a.id);

    expect(store.plan().legs).toEqual([legOf(b, c, second)]);
  });

  it('reverses the leg when neighbours swap', () => {
    store.load({ start: a, stops: [], destination: c, legs: [legOf(a, c, first)] });

    store.move(a.id, 2);

    expect(store.plan().legs).toEqual([legOf(c, a, reversed(first))]);
  });

  it('removes sections when a waypoint moves elsewhere', () => {
    store.load({ start: a, stops: [b], destination: c, legs: [legOf(a, b, first)] });

    store.move(a.id, 3);

    expect(store.plan().legs).toBeUndefined();
  });

  it('turns the tour around with its legs', () => {
    store.load({ start: a, stops: [b], destination: c, legs: [legOf(a, b, first), legOf(b, c, second)] });
    const listener = vi.fn();
    store.subscribe(listener);

    store.turnAround();

    expect(waypointsInOrder(store.plan()).map((w) => w.id)).toEqual([c.id, b.id, a.id]);
    expect(store.plan().legs).toEqual([legOf(b, a, reversed(first)), legOf(c, b, reversed(second))]);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('turns a round trip around', () => {
    const home = pendingWaypoint(position(0, 0));
    store.load({ start: a, stops: [b], destination: home, legs: [legOf(a, b, first), legOf(b, home, second)] });

    store.turnAround();

    expect(store.plan().legs).toEqual([legOf(b, a, reversed(first)), legOf(home, b, reversed(second))]);
  });

  it('ignores turning around with one waypoint without notifying', () => {
    store.setEnd('start', a);
    const listener = vi.fn();
    store.subscribe(listener);

    store.turnAround();

    expect(listener).not.toHaveBeenCalled();
  });

  it('moves a section and notifies once', () => {
    store.load({ start: a, stops: [], destination: c, legs: [legOf(a, c, first, second)] });
    const listener = vi.fn();
    store.subscribe(listener);

    store.moveSection({ from: a.id, to: c.id, index: 0 }, 2);

    expect(store.plan().legs).toEqual([legOf(a, c, second, first)]);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('ignores a move to its own place without notifying', () => {
    store.load({ start: a, stops: [], destination: c, legs: [legOf(a, c, first, second)] });
    const listener = vi.fn();
    store.subscribe(listener);

    store.moveSection({ from: a.id, to: c.id, index: 0 }, 0);

    expect(listener).not.toHaveBeenCalled();
  });
});
