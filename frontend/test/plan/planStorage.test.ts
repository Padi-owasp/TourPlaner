import { beforeEach, describe, expect, it } from 'vitest';
import type { Plan } from '../../src/plan/plan';
import { parsePlan, serializePlan } from '../../src/plan/planFormat';
import { PLAN_STORAGE_KEY, createPlanStorage } from '../../src/plan/planStorage';
import { createPlanStore } from '../../src/plan/planStore';
import type { Waypoint } from '../../src/plan/waypoint';

const bern: Waypoint = { id: 'a-1', position: { latitude: 46.95, longitude: 7.45 }, name: 'Bern', nameSource: 'search' };
const thun: Waypoint = { id: 'a-2', position: { latitude: 46.76, longitude: 7.63 }, name: 'Thun', nameSource: 'lookup' };

describe('planStorage', () => {
  const storage = createPlanStorage(() => localStorage);
  const storedPlan = (): Plan | undefined => parsePlan(localStorage.getItem(PLAN_STORAGE_KEY) ?? '');

  beforeEach(() => localStorage.clear());

  it('loads nothing when nothing is stored', () => {
    expect(storage.load()).toBeUndefined();
  });

  it('loads the stored plan', () => {
    const plan: Plan = { start: bern, stops: [thun] };
    localStorage.setItem(PLAN_STORAGE_KEY, serializePlan(plan));

    expect(storage.load()).toEqual(plan);
  });

  it('loads nothing from unreadable data', () => {
    localStorage.setItem(PLAN_STORAGE_KEY, '{');

    expect(storage.load()).toBeUndefined();
  });

  it('stores the plan after every change', () => {
    const store = createPlanStore();
    storage.keep(store);

    store.setEnd('start', bern);
    expect(storedPlan()).toEqual({ start: bern, stops: [] });

    store.addStop(0, thun);
    expect(storedPlan()).toEqual({ start: bern, stops: [thun] });
  });

  it('leaves unreadable stored data untouched until the first change', () => {
    localStorage.setItem(PLAN_STORAGE_KEY, '{');
    const store = createPlanStore(storage.load());
    storage.keep(store);

    expect(localStorage.getItem(PLAN_STORAGE_KEY)).toBe('{');

    store.setEnd('start', bern);
    expect(storedPlan()).toEqual({ start: bern, stops: [] });
  });

  it('works without storage when access throws', () => {
    const blocked = createPlanStorage(() => {
      throw new Error('blocked');
    });
    const store = createPlanStore(blocked.load());

    blocked.keep(store);

    expect(store.plan()).toEqual({ stops: [] });
    expect(() => store.setEnd('start', bern)).not.toThrow();
  });

  it('keeps working when writing fails', () => {
    const full = {
      getItem: () => null,
      setItem: () => {
        throw new Error('quota exceeded');
      },
    } as unknown as Storage;
    const store = createPlanStore();
    createPlanStorage(() => full).keep(store);

    expect(() => store.setEnd('start', bern)).not.toThrow();
    expect(store.plan().start).toBe(bern);
  });

  it('reports a failed keep', () => {
    const full = {
      getItem: () => null,
      setItem: () => {
        throw new Error('quota exceeded');
      },
    } as unknown as Storage;
    const store = createPlanStore();
    const kept: boolean[] = [];
    createPlanStorage(() => full).keep(store, (result) => kept.push(result));

    store.setEnd('start', bern);

    expect(kept).toEqual([false]);
  });

  it('reports a successful keep', () => {
    const store = createPlanStore();
    const kept: boolean[] = [];
    storage.keep(store, (result) => kept.push(result));

    store.setEnd('start', bern);

    expect(kept).toEqual([true]);
  });
});
