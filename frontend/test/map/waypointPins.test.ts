import { beforeEach, describe, expect, it, vi } from 'vitest';
import { syncWaypointPins } from '../../src/map/waypointPins';
import type { MapNavigator } from '../../src/map/mapNavigator';
import type { Place } from '../../src/plan/place';
import { createPlanStore, type PlanStore } from '../../src/plan/planStore';
import { pendingWaypoint, waypointFromPlace, type PinKind, type Waypoint } from '../../src/plan/waypoint';

const place = (name: string, latitude: number, longitude: number): Place => ({
  name,
  type: 'City',
  area: 'Switzerland',
  latitude,
  longitude,
});

type Pin = { waypoint: Waypoint; kind: PinKind; remove: ReturnType<typeof vi.fn<() => void>> };

const describePin = (waypoint: Waypoint, kind: PinKind): string =>
  `${kind.kind === 'stop' ? `stop ${kind.number}` : kind.kind} ${waypoint.name}`;

describe('syncWaypointPins', () => {
  let store: PlanStore;
  let navigator: { centerOn: ReturnType<typeof vi.fn> };
  let pins: Pin[];
  let events: string[];
  let zurich: Waypoint;
  let bern: Waypoint;
  let thun: Waypoint;

  beforeEach(() => {
    store = createPlanStore();
    navigator = { centerOn: vi.fn() };
    pins = [];
    events = [];
    zurich = waypointFromPlace(place('Zürich', 47.37, 8.54));
    bern = waypointFromPlace(place('Bern', 46.95, 7.45));
    thun = waypointFromPlace(place('Thun', 46.76, 7.63));
    syncWaypointPins(store, navigator as unknown as MapNavigator, (waypoint, kind) => {
      events.push(`add ${describePin(waypoint, kind)}`);
      const remove = vi.fn<() => void>(() => void events.push(`remove ${describePin(waypoint, kind)}`));
      const pin: Pin = { waypoint, kind, remove };
      pins.push(pin);
      return pin;
    });
  });

  it('adds a start pin and centres the map on it', () => {
    store.setEnd('start', zurich);

    expect(events).toEqual(['add start Zürich']);
    expect(navigator.centerOn).toHaveBeenCalledWith(zurich.position);
  });

  it('removes the old pin before adding the new one when the start is replaced', () => {
    store.setEnd('start', zurich);
    store.setEnd('start', bern);

    expect(events).toEqual(['add start Zürich', 'remove start Zürich', 'add start Bern']);
    expect(navigator.centerOn).toHaveBeenLastCalledWith(bern.position);
  });

  it('leaves the pin alone when the same waypoint is set again', () => {
    store.setEnd('start', zurich);
    store.setEnd('start', zurich);

    expect(events).toEqual(['add start Zürich']);
    expect(navigator.centerOn).toHaveBeenCalledTimes(1);
  });

  it('removes the pin without centring when the waypoint is removed', () => {
    store.setEnd('start', zurich);
    navigator.centerOn.mockClear();

    store.remove(zurich.id);

    expect(events).toEqual(['add start Zürich', 'remove start Zürich']);
    expect(navigator.centerOn).not.toHaveBeenCalled();
  });

  it('leaves the start pin alone when the destination is set', () => {
    store.setEnd('start', zurich);

    store.setEnd('destination', bern);

    expect(events).toEqual(['add start Zürich', 'add destination Bern']);
    expect(pins[0].remove).not.toHaveBeenCalled();
    expect(navigator.centerOn).toHaveBeenLastCalledWith(bern.position);
  });

  it('adds numbered stop pins and renumbers them when a stop is put in front', () => {
    store.setEnd('start', zurich);
    store.addStop(0, bern);
    events.length = 0;

    store.addStop(0, thun);

    expect(events).toEqual(['remove stop 1 Bern', 'add stop 1 Thun', 'add stop 2 Bern']);
  });

  it('centres on a replaced waypoint found by search', () => {
    store.addStop(0, thun);
    navigator.centerOn.mockClear();

    store.replace(thun.id, bern);

    expect(events).toEqual(['add stop 1 Thun', 'remove stop 1 Thun', 'add stop 1 Bern']);
    expect(navigator.centerOn).toHaveBeenCalledWith(bern.position);
  });

  it('does not centre on a waypoint set on the map', () => {
    store.addStop(0, pendingWaypoint({ latitude: 46.69, longitude: 7.68 }));

    expect(events).toEqual(['add stop 1 Looking up name…']);
    expect(navigator.centerOn).not.toHaveBeenCalled();
  });

  it('does not centre when a waypoint found by search is moved', () => {
    store.setEnd('start', zurich);
    navigator.centerOn.mockClear();

    store.update(zurich.id, { position: { latitude: 47.4, longitude: 8.5 } });

    expect(events).toEqual(['add start Zürich', 'remove start Zürich', 'add start Zürich']);
    expect(navigator.centerOn).not.toHaveBeenCalled();
  });

  it('redraws the pin without centring when a waypoint is moved or renamed', () => {
    store.setEnd('start', zurich);
    navigator.centerOn.mockClear();

    store.update(zurich.id, { name: 'Home', nameSource: 'rider' });
    store.update(zurich.id, { position: { latitude: 47.4, longitude: 8.5 } });

    expect(events).toEqual(['add start Zürich', 'remove start Zürich', 'add start Home', 'remove start Home', 'add start Home']);
    expect(pins.at(-1)!.waypoint.position).toEqual({ latitude: 47.4, longitude: 8.5 });
    expect(navigator.centerOn).not.toHaveBeenCalled();
  });
});
