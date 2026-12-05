import { beforeEach, describe, expect, it, vi } from 'vitest';
import { syncWaypointPins, type AddPin } from '../../src/map/waypointPins';
import type { MapNavigator } from '../../src/map/mapNavigator';
import type { Place } from '../../src/plan/place';
import { createPlanStore, type PlanStore } from '../../src/plan/planStore';
import { pendingWaypoint, waypointFromPlace, type PinKind, type Position, type Waypoint } from '../../src/plan/waypoint';

const place = (name: string, latitude: number, longitude: number): Place => ({
  name,
  type: 'City',
  area: 'Switzerland',
  latitude,
  longitude,
});

const label = (kind: PinKind): string => (kind.kind === 'stop' ? `stop ${kind.number}` : kind.kind);
const at = ({ latitude, longitude }: Position): string => `${latitude},${longitude}`;

describe('syncWaypointPins', () => {
  let store: PlanStore;
  let navigator: { centerOn: ReturnType<typeof vi.fn> };
  let events: string[];
  let zurich: Waypoint;
  let bern: Waypoint;
  let thun: Waypoint;
  let addPin: AddPin;

  beforeEach(() => {
    store = createPlanStore();
    navigator = { centerOn: vi.fn() };
    events = [];
    zurich = waypointFromPlace(place('Zürich', 47.37, 8.54));
    bern = waypointFromPlace(place('Bern', 46.95, 7.45));
    thun = waypointFromPlace(place('Thun', 46.76, 7.63));
    addPin = (waypoint, kind) => {
      events.push(`add ${label(kind)} ${waypoint.name}`);
      let shownKind = kind;
      return {
        setPosition: (position) => void events.push(`move ${label(shownKind)} to ${at(position)}`),
        setKind: (next) => {
          events.push(`${label(shownKind)} becomes ${label(next)}`);
          shownKind = next;
        },
        remove: () => void events.push(`remove ${label(shownKind)}`),
      };
    };
    syncWaypointPins(store, navigator as unknown as MapNavigator, addPin);
  });

  it('draws the pins of the initial plan without centring', () => {
    const restored = createPlanStore({ start: zurich, stops: [thun], destination: bern });

    syncWaypointPins(restored, navigator as unknown as MapNavigator, addPin);

    expect(events).toEqual(['add start Zürich', 'add stop 1 Thun', 'add destination Bern']);
    expect(navigator.centerOn).not.toHaveBeenCalled();
  });

  it('adds a start pin and centres the map on it', () => {
    store.setEnd('start', zurich);

    expect(events).toEqual(['add start Zürich']);
    expect(navigator.centerOn).toHaveBeenCalledWith(zurich.position);
  });

  it('removes the old pin before adding the new one when the start is replaced', () => {
    store.setEnd('start', zurich);
    store.setEnd('start', bern);

    expect(events).toEqual(['add start Zürich', 'remove start', 'add start Bern']);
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

    expect(events).toEqual(['add start Zürich', 'remove start']);
    expect(navigator.centerOn).not.toHaveBeenCalled();
  });

  it('redraws pins as their new kinds after a reorder', () => {
    store.setEnd('start', zurich);
    store.addStop(0, thun);
    store.setEnd('destination', bern);
    events.length = 0;
    navigator.centerOn.mockClear();

    store.move(thun.id, 0);

    expect(events).toEqual(['start becomes stop 1', 'stop 1 becomes start']);
    expect(navigator.centerOn).not.toHaveBeenCalled();
  });

  it('leaves the start pin alone when the destination is set', () => {
    store.setEnd('start', zurich);

    store.setEnd('destination', bern);

    expect(events).toEqual(['add start Zürich', 'add destination Bern']);
    expect(navigator.centerOn).toHaveBeenLastCalledWith(bern.position);
  });

  it('numbers stop pins by their order and renumbers them when a stop is put in front', () => {
    store.setEnd('start', zurich);
    store.addStop(0, bern);
    events.length = 0;

    store.addStop(0, thun);

    expect(events).toEqual(['stop 1 becomes stop 2', 'add stop 1 Thun']);
  });

  it('renumbers the stop pins after a stop is removed', () => {
    store.addStop(0, thun);
    store.addStop(1, bern);
    events.length = 0;

    store.remove(thun.id);

    expect(events).toEqual(['remove stop 1', 'stop 2 becomes stop 1']);
  });

  it('moves the pin and centres on a replaced waypoint found by search', () => {
    store.addStop(0, thun);
    navigator.centerOn.mockClear();

    store.replace(thun.id, bern);

    expect(events).toEqual(['add stop 1 Thun', `move stop 1 to ${at(bern.position)}`]);
    expect(navigator.centerOn).toHaveBeenCalledWith(bern.position);
  });

  it('does not centre on a waypoint set on the map', () => {
    store.addStop(0, pendingWaypoint({ latitude: 46.69, longitude: 7.68 }));

    expect(events).toEqual(['add stop 1 Looking up name…']);
    expect(navigator.centerOn).not.toHaveBeenCalled();
  });

  it('does not centre when the name of a waypoint set on the map is looked up', () => {
    const waypoint = pendingWaypoint({ latitude: 46.69, longitude: 7.68 });
    store.setEnd('destination', waypoint);

    store.update(waypoint.id, { name: 'near Spiez', nameSource: 'lookup' });

    expect(events).toEqual(['add destination Looking up name…']);
    expect(navigator.centerOn).not.toHaveBeenCalled();
  });

  it('only moves the pin, without centring, when a waypoint found by search is moved', () => {
    store.setEnd('start', zurich);
    navigator.centerOn.mockClear();

    store.update(zurich.id, { position: { latitude: 47.4, longitude: 8.5 } });

    expect(events).toEqual(['add start Zürich', 'move start to 47.4,8.5']);
    expect(navigator.centerOn).not.toHaveBeenCalled();
  });

  it('leaves the pin alone when a waypoint is renamed', () => {
    store.setEnd('start', zurich);

    store.update(zurich.id, { name: 'Home', nameSource: 'rider' });

    expect(events).toEqual(['add start Zürich']);
  });

  it('draws the pins of a loaded plan without centring', () => {
    store.setEnd('start', thun);
    navigator.centerOn.mockClear();

    store.load({ start: zurich, stops: [], destination: bern });

    expect(events).toEqual(['add start Thun', 'remove start', 'add start Zürich', 'add destination Bern']);
    expect(navigator.centerOn).not.toHaveBeenCalled();
  });

  it('does not centre when a loaded waypoint has the id of a shown one', () => {
    store.setEnd('start', zurich);
    navigator.centerOn.mockClear();

    store.load({ start: { ...zurich, place: { ...zurich.place! } }, stops: [] });

    expect(navigator.centerOn).not.toHaveBeenCalled();
  });
});
