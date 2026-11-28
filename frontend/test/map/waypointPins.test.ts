import { beforeEach, describe, expect, it, vi } from 'vitest';
import { syncWaypointPins } from '../../src/map/waypointPins';
import type { MapNavigator } from '../../src/map/mapNavigator';
import { createPlanStore, type Place, type PlanStore, type WaypointRole } from '../../src/plan/planStore';

const zurich: Place = { name: 'Zürich', type: 'City', area: 'Switzerland', latitude: 47.37, longitude: 8.54 };
const bern: Place = { name: 'Bern', type: 'City', area: 'Switzerland', latitude: 46.95, longitude: 7.45 };

type Pin = { role: WaypointRole; place: Place; remove: ReturnType<typeof vi.fn<() => void>> };

describe('syncWaypointPins', () => {
  let store: PlanStore;
  let navigator: { centerOn: ReturnType<typeof vi.fn> };
  let pins: Pin[];
  let events: string[];

  beforeEach(() => {
    store = createPlanStore();
    navigator = { centerOn: vi.fn() };
    pins = [];
    events = [];
    syncWaypointPins(store, navigator as unknown as MapNavigator, (role, place) => {
      events.push(`add ${role} ${place.name}`);
      const pin: Pin = { role, place, remove: vi.fn<() => void>(() => void events.push(`remove ${role} ${place.name}`)) };
      pins.push(pin);
      return pin;
    });
  });

  it('adds a start pin and centres the map on it', () => {
    store.setWaypoint('start', zurich);

    expect(events).toEqual(['add start Zürich']);
    expect(navigator.centerOn).toHaveBeenCalledWith(zurich);
  });

  it('removes the old pin before adding the new one when the start is replaced', () => {
    store.setWaypoint('start', zurich);
    store.setWaypoint('start', bern);

    expect(events).toEqual(['add start Zürich', 'remove start Zürich', 'add start Bern']);
    expect(navigator.centerOn).toHaveBeenLastCalledWith(bern);
  });

  it('leaves the pin alone when the same place is set again', () => {
    store.setWaypoint('start', zurich);
    store.setWaypoint('start', zurich);

    expect(events).toEqual(['add start Zürich']);
    expect(navigator.centerOn).toHaveBeenCalledTimes(1);
  });

  it('removes the pin without centring when the place is cleared', () => {
    store.setWaypoint('start', zurich);
    navigator.centerOn.mockClear();

    store.clearWaypoint('start');

    expect(events).toEqual(['add start Zürich', 'remove start Zürich']);
    expect(navigator.centerOn).not.toHaveBeenCalled();
  });

  it('leaves the start pin alone when the destination is set', () => {
    store.setWaypoint('start', zurich);

    store.setWaypoint('destination', bern);

    expect(events).toEqual(['add start Zürich', 'add destination Bern']);
    expect(pins[0].remove).not.toHaveBeenCalled();
    expect(navigator.centerOn).toHaveBeenLastCalledWith(bern);
  });
});
