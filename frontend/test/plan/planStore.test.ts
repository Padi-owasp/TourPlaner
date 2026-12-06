import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Place } from '../../src/plan/place';
import { createPlanStore, findWaypoint, waypointsInOrder, type PlanStore } from '../../src/plan/planStore';
import type { Section } from '../../src/plan/section';
import { pendingWaypoint, waypointFromPlace, type Waypoint } from '../../src/plan/waypoint';

const place = (name: string, latitude: number, longitude: number): Place => ({
  name,
  type: 'City',
  area: 'Switzerland',
  latitude,
  longitude,
});

describe('planStore', () => {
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

  const ids = () => waypointsInOrder(store.plan()).map((waypoint) => waypoint.id);

  it('starts with no ends and no stops', () => {
    expect(createPlanStore().plan()).toEqual({ stops: [] });
  });

  it('starts with the given plan', () => {
    const initial = { start: zurich, stops: [bern] };

    expect(createPlanStore(initial).plan()).toBe(initial);
  });

  it('sets the start and the destination', () => {
    store.setEnd('start', zurich);
    store.setEnd('destination', bern);

    expect(store.plan()).toEqual({ start: zurich, stops: [], destination: bern });
  });

  it('replaces an end with a newly set waypoint', () => {
    store.setEnd('start', zurich);
    store.setEnd('start', bern);

    expect(store.plan().start).toBe(bern);
  });

  it('adds stops at the front, in between and at the end', () => {
    store.addStop(0, thun);
    store.addStop(1, spiez);
    store.addStop(1, bern);
    store.addStop(0, zurich);

    expect(store.plan().stops).toEqual([zurich, thun, bern, spiez]);
  });

  it('lists the waypoints in tour order', () => {
    store.setEnd('destination', bern);
    store.addStop(0, thun);
    store.addStop(1, spiez);
    store.setEnd('start', zurich);

    expect(ids()).toEqual([zurich.id, thun.id, spiez.id, bern.id]);
  });

  it('lists only the waypoints that are set', () => {
    store.addStop(0, thun);

    expect(waypointsInOrder(store.plan())).toEqual([thun]);
  });

  it('finds a waypoint by id in any slot', () => {
    store.setEnd('start', zurich);
    store.addStop(0, thun);
    store.setEnd('destination', bern);

    expect(findWaypoint(store.plan(), zurich.id)).toBe(zurich);
    expect(findWaypoint(store.plan(), thun.id)).toBe(thun);
    expect(findWaypoint(store.plan(), bern.id)).toBe(bern);
    expect(findWaypoint(store.plan(), 'wp-unknown')).toBeUndefined();
  });

  it('replaces a stop in its slot and keeps the old id', () => {
    store.addStop(0, thun);
    store.addStop(1, spiez);

    store.replace(thun.id, bern);

    expect(store.plan().stops).toEqual([{ ...bern, id: thun.id }, spiez]);
    expect(store.plan().stops[1]).toBe(spiez);
  });

  it('replaces an end in its slot and keeps the old id', () => {
    store.setEnd('destination', zurich);

    store.replace(zurich.id, bern);

    expect(store.plan().destination).toEqual({ ...bern, id: zurich.id });
    expect(store.plan().start).toBeUndefined();
  });

  it('updates only the given fields', () => {
    store.addStop(0, thun);

    store.update(thun.id, { name: 'My café', nameSource: 'rider' });

    expect(store.plan().stops[0]).toEqual({ ...thun, name: 'My café', nameSource: 'rider' });
  });

  it('ignores fields given as undefined', () => {
    store.setEnd('start', zurich);

    store.update(zurich.id, { position: undefined, name: undefined });

    expect(store.plan().start).toEqual(zurich);
    expect(store.plan().start!.place).toBe(zurich.place);
  });

  it('drops the search details when the position changes', () => {
    store.setEnd('start', zurich);

    store.update(zurich.id, { position: { latitude: 47.4, longitude: 8.5 } });

    const moved = store.plan().start!;
    expect(moved).toEqual({
      id: zurich.id,
      position: { latitude: 47.4, longitude: 8.5 },
      name: 'Zürich',
      nameSource: 'search',
    });
    expect('place' in moved).toBe(false);
  });

  it('keeps the search details when only the name changes', () => {
    store.setEnd('start', zurich);

    store.update(zurich.id, { name: 'Home' });

    expect(store.plan().start!.place).toBe(zurich.place);
  });

  it.each(['start', 'stop', 'destination'])('removes the %s', (slot) => {
    store.setEnd('start', zurich);
    store.addStop(0, thun);
    store.setEnd('destination', bern);
    const removed = { start: zurich, stop: thun, destination: bern }[slot]!;

    store.remove(removed.id);

    expect(ids()).toEqual([zurich.id, thun.id, bern.id].filter((id) => id !== removed.id));
  });

  it('keeps the identity of untouched waypoints', () => {
    store.setEnd('start', zurich);
    store.addStop(0, thun);
    store.addStop(1, spiez);
    store.setEnd('destination', bern);

    store.update(thun.id, { name: 'Lake Thun' });
    expect(store.plan().stops[1]).toBe(spiez);
    store.replace(spiez.id, pendingWaypoint({ latitude: 46.7, longitude: 7.7 }));

    const plan = store.plan();
    expect(plan.start).toBe(zurich);
    expect(plan.destination).toBe(bern);
    expect(plan.stops[0]).not.toBe(thun);
  });

  it('notifies subscribers once per change with the new plan', () => {
    const listener = vi.fn();
    store.subscribe(listener);

    store.setEnd('start', zurich);
    store.addStop(0, thun);
    store.replace(thun.id, spiez);
    store.update(zurich.id, { name: 'Home' });
    store.remove(zurich.id);

    expect(listener).toHaveBeenCalledTimes(5);
    expect(listener).toHaveBeenLastCalledWith(store.plan(), 'edit');
  });

  it('ignores changes of unknown waypoints without notifying', () => {
    const listener = vi.fn();
    store.subscribe(listener);

    store.replace('wp-unknown', zurich);
    store.update('wp-unknown', { name: 'Home' });
    store.remove('wp-unknown');

    expect(listener).not.toHaveBeenCalled();
    expect(store.plan()).toEqual({ stops: [] });
  });

  it('moves a waypoint and notifies once', () => {
    const listener = vi.fn();
    store.setEnd('start', zurich);
    store.addStop(0, thun);
    store.setEnd('destination', bern);
    store.subscribe(listener);

    store.move(thun.id, 0);

    expect(ids()).toEqual([thun.id, zurich.id, bern.id]);
    expect(store.plan().start).toBe(thun);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('notifies nobody for a move to its own place', () => {
    const listener = vi.fn();
    store.setEnd('start', zurich);
    store.addStop(0, thun);
    store.subscribe(listener);

    store.move(thun.id, 1);
    store.move(thun.id, 2);

    expect(listener).not.toHaveBeenCalled();
  });

  it('makes the first stop the start when the start is removed', () => {
    store.setEnd('start', zurich);
    store.addStop(0, thun);
    store.addStop(1, spiez);

    store.remove(zurich.id);

    expect(store.plan()).toEqual({ start: thun, stops: [spiez] });
  });

  it('stops notifying after unsubscribe', () => {
    const listener = vi.fn();
    store.subscribe(listener)();

    store.setEnd('start', zurich);

    expect(listener).not.toHaveBeenCalled();
  });

  it('returns a new plan object per change', () => {
    const before = store.plan();

    store.setEnd('destination', bern);

    expect(before).toEqual({ stops: [] });
    expect(store.plan()).not.toBe(before);
  });

  it('loads a whole plan and tells it is a load', () => {
    store.setEnd('start', bern);
    const listener = vi.fn();
    store.subscribe(listener);
    const loaded = { start: zurich, stops: [thun] };

    store.load(loaded);

    expect(store.plan()).toBe(loaded);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith(loaded, 'load');
  });

  it('tells edits as edits', () => {
    const listener = vi.fn();
    store.subscribe(listener);

    store.setEnd('start', zurich);

    expect(listener).toHaveBeenCalledWith(store.plan(), 'edit');
  });

  describe('sections', () => {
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

    it('removes sections when a stop is added in the leg', () => {
      store.addSection(zurich.id, bern.id, section);

      store.addStop(0, thun);

      expect(store.plan().legs).toBeUndefined();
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

    it('removes sections when the waypoints are reordered', () => {
      store.addSection(zurich.id, bern.id, section);

      store.move(zurich.id, 2);

      expect(store.plan().legs).toBeUndefined();
    });
  });
});
