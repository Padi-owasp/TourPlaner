import { beforeEach, describe, expect, it } from 'vitest';
import { createMapEditing, type MapEditing } from '../../src/plan/mapEditing';
import type { Place } from '../../src/plan/place';
import { createPlanStore, findWaypoint, type PlanStore } from '../../src/plan/planStore';
import { waypointFromPlace, type Position } from '../../src/plan/waypoint';

const spiez: Place = { name: 'Spiez', type: 'town', area: 'Bern', latitude: 46.68, longitude: 7.66 };
const here: Position = { latitude: 46.6863, longitude: 7.6617 };
const there: Position = { latitude: 46.9, longitude: 7.4 };

type Lookup = { position: Position; resolve: (p: Place | null) => void; reject: (e: unknown) => void };

describe('mapEditing', () => {
  let store: PlanStore;
  let editing: MapEditing;
  let lookups: Lookup[];

  beforeEach(() => {
    store = createPlanStore();
    lookups = [];
    editing = createMapEditing(
      store,
      (position) => new Promise((resolve, reject) => lookups.push({ position, resolve, reject })),
    );
  });

  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
  const onlyStop = () => store.plan().stops[0]!;

  it('inserts a pending stop and names it after the answer', async () => {
    editing.placeAt('stop', here);
    expect(onlyStop()).toMatchObject({ position: here, name: 'Looking up name…', nameSource: 'pending' });
    lookups[0]!.resolve(spiez);
    await settle();
    expect(onlyStop()).toMatchObject({ name: 'near Spiez', nameSource: 'lookup' });
  });

  it('inserts the stop at the computed index', () => {
    store.setEnd('start', waypointFromPlace({ ...spiez, latitude: 0, longitude: 0 }));
    store.setEnd('destination', waypointFromPlace({ ...spiez, latitude: 0, longitude: 3 }));
    editing.placeAt('stop', { latitude: 0, longitude: 1 });
    editing.placeAt('stop', { latitude: 0, longitude: 0.5 });
    expect(store.plan().stops.map((s) => s.position.longitude)).toEqual([0.5, 1]);
  });

  it('uses the coordinates when nothing is found', async () => {
    editing.placeAt('stop', here);
    lookups[0]!.resolve(null);
    await settle();
    expect(onlyStop()).toMatchObject({ name: '46.6863, 7.6617', nameSource: 'lookup' });
  });

  it('uses the coordinates when the lookup fails', async () => {
    editing.placeAt('stop', here);
    lookups[0]!.reject(new Error('down'));
    await settle();
    expect(onlyStop()).toMatchObject({ name: '46.6863, 7.6617', nameSource: 'lookup' });
  });

  it('replaces an existing start with a new waypoint', () => {
    store.setEnd('start', waypointFromPlace(spiez));
    const oldId = store.plan().start!.id;
    editing.placeAt('start', here);
    expect(store.plan().start).toMatchObject({ position: here, nameSource: 'pending' });
    expect(store.plan().start!.id).not.toBe(oldId);
  });

  it('sets the destination', () => {
    editing.placeAt('destination', here);
    expect(store.plan().destination).toMatchObject({ position: here, nameSource: 'pending' });
  });

  it('moves a searched waypoint, drops its place and looks the name up again', async () => {
    const stop = waypointFromPlace(spiez);
    store.addStop(0, stop);
    editing.move(stop.id, there);
    expect(onlyStop()).toMatchObject({ position: there, name: 'Looking up name…', nameSource: 'pending' });
    expect(onlyStop().place).toBeUndefined();
    lookups[0]!.resolve({ ...spiez, name: 'Bern' });
    await settle();
    expect(onlyStop()).toMatchObject({ name: 'near Bern', nameSource: 'lookup' });
  });

  it('moves a rider-named waypoint without touching its name or looking up', () => {
    const stop = { ...waypointFromPlace(spiez), name: 'Camp', nameSource: 'rider' as const };
    store.addStop(0, stop);
    editing.move(stop.id, there);
    expect(onlyStop()).toMatchObject({ position: there, name: 'Camp', nameSource: 'rider' });
    expect(lookups).toHaveLength(0);
  });

  it('ignores the answer for an old position', async () => {
    editing.placeAt('stop', here);
    const id = onlyStop().id;
    editing.move(id, there);
    lookups[0]!.resolve(spiez);
    await settle();
    expect(onlyStop().nameSource).toBe('pending');
    lookups[1]!.resolve({ ...spiez, name: 'Bern' });
    await settle();
    expect(onlyStop().name).toBe('near Bern');
  });

  it('keeps a rider name given while looking up', async () => {
    editing.placeAt('stop', here);
    store.update(onlyStop().id, { name: 'My camp', nameSource: 'rider' });
    lookups[0]!.resolve(spiez);
    await settle();
    expect(onlyStop()).toMatchObject({ name: 'My camp', nameSource: 'rider' });
  });

  it('ignores the answer for a removed waypoint', async () => {
    editing.placeAt('stop', here);
    const id = onlyStop().id;
    store.remove(id);
    lookups[0]!.resolve(spiez);
    await settle();
    expect(findWaypoint(store.plan(), id)).toBeUndefined();
    expect(store.plan().stops).toHaveLength(0);
  });

  it('ignores a failed lookup for a moved waypoint', async () => {
    editing.placeAt('stop', here);
    editing.move(onlyStop().id, there);
    lookups[0]!.reject(new Error('down'));
    await settle();
    expect(onlyStop()).toMatchObject({ name: 'Looking up name…', nameSource: 'pending' });
  });

  it('applies the looked-up name after a reorder', async () => {
    store.setEnd('start', waypointFromPlace({ ...spiez, latitude: 0, longitude: 0 }));
    store.setEnd('destination', waypointFromPlace({ ...spiez, latitude: 0, longitude: 3 }));
    editing.placeAt('stop', here);
    const id = onlyStop().id;

    store.move(id, 0);
    lookups[0]!.resolve(spiez);
    await settle();

    expect(store.plan().start).toMatchObject({ id, name: 'near Spiez', nameSource: 'lookup' });
  });
});
