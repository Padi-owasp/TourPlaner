import { describe, expect, it, vi } from 'vitest';
import { createPlanStore, type Place } from '../../src/plan/planStore';

const bern: Place = { name: 'Bern', type: 'city', area: 'Bern, Switzerland', latitude: 46.95, longitude: 7.45 };

describe('planStore', () => {
  it('starts empty', () => {
    expect(createPlanStore().plan()).toEqual({});
  });

  it('notifies subscribers when a waypoint is set', () => {
    const store = createPlanStore();
    const listener = vi.fn();
    store.subscribe(listener);
    store.setWaypoint('start', bern);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith({ start: bern });
  });

  it('notifies subscribers when a waypoint is cleared', () => {
    const store = createPlanStore();
    store.setWaypoint('start', bern);
    const listener = vi.fn();
    store.subscribe(listener);
    store.clearWaypoint('start');
    expect(listener).toHaveBeenCalledWith({});
    expect('start' in listener.mock.calls[0][0]).toBe(false);
  });

  it('stops notifying after unsubscribe', () => {
    const store = createPlanStore();
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);
    unsubscribe();
    store.setWaypoint('start', bern);
    expect(listener).not.toHaveBeenCalled();
  });

  it('returns a new plan object per change', () => {
    const store = createPlanStore();
    const before = store.plan();
    store.setWaypoint('destination', bern);
    expect(before).toEqual({});
    expect(store.plan()).toEqual({ destination: bern });
    expect(store.plan()).not.toBe(before);
  });
});
