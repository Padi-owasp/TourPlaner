import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPlanStore, type Plan, type PlanStore } from '../../src/plan/planStore';
import type { LngLat, Section } from '../../src/plan/section';
import { pendingWaypoint } from '../../src/plan/waypoint';
import { startLegFitting, type LegFitting } from '../../src/route/legFitting';
import type { RouteData } from '../../src/route/routeData';
import { sectionOn } from '../../src/route/routeSection';
import { at, metres, position } from './geometry';

const route = (id: string, ...line: LngLat[]): RouteData => ({ id, name: id, level: 'national', lines: [line] });
const routeA = route('A', at(0, 0), at(1000, 0));
const routeB = route('B', at(600, -500), at(600, 500));
const a = sectionOn(routeA, [at(100, 0), at(500, 0)]);
const b = sectionOn(routeB, [at(600, 100), at(600, 500)]);
const crossing = at(600, 0);

const start = pendingWaypoint(position(500, 1000));
const destination = pendingWaypoint(position(500, 2000));
const planWith = (...sections: Section[]): Plan => ({
  start,
  stops: [],
  destination,
  legs: [{ from: start.id, to: destination.id, sections }],
});
const settle = (): Promise<void> => new Promise((done) => setTimeout(done));

describe('legFitting', () => {
  let store: PlanStore;
  let fitting: LegFitting;
  let busy: boolean;
  /** Lets the pending route loads finish; loads wait only while `held`. */
  let release: () => void;
  let held: boolean;
  const loadRoute = vi.fn<(id: string) => Promise<RouteData>>();

  const sections = (): readonly Section[] => store.plan().legs?.[0].sections ?? [];
  const add = (section: Section): void => store.addSection(start.id, destination.id, section);
  const endOf = (section: Section): LngLat => section.line.at(-1)!;
  const expectFitted = (): void => {
    expect(metres(endOf(sections()[0]), crossing)).toBeLessThan(5);
    expect(metres(sections()[1].line[0], crossing)).toBeLessThan(5);
  };

  beforeEach(() => {
    const waiting: (() => void)[] = [];
    held = false;
    busy = false;
    release = () => waiting.splice(0).forEach((resolve) => resolve());
    loadRoute.mockReset().mockImplementation(async (id) => {
      if (held) await new Promise<void>((resolve) => waiting.push(resolve));
      return id === 'A' ? routeA : routeB;
    });
    store = createPlanStore(planWith(a));
    fitting = startLegFitting(store, { loadRoute, busy: () => busy });
  });

  it('fits a leg after a section is added', async () => {
    add(b);
    await settle();

    expectFitted();
  });

  it('fits the legs of a moved waypoint', async () => {
    store.update(start.id, { position: position(50, 10) });
    await settle();

    expect(metres(sections()[0].line[0], at(50, 0))).toBeLessThan(5);
  });

  it('does not fit a loaded plan', async () => {
    const plan = planWith(a, b);

    store.load(plan);
    await settle();

    expect(store.plan()).toBe(plan);
    expect(loadRoute).not.toHaveBeenCalled();
  });

  it('writes once and stops', async () => {
    const listener = vi.fn();
    store.subscribe(listener);

    add(b);
    await settle();
    await settle();

    expect(listener).toHaveBeenCalledTimes(2);
    expect(loadRoute).toHaveBeenCalledTimes(2);
  });

  it('fits again on the next edit after a write', async () => {
    add(b);
    await settle();

    store.replaceSection({ from: start.id, to: destination.id, index: 0 }, a);
    await settle();

    expectFitted();
  });

  it('ignores a name-only change', async () => {
    store.update(start.id, { name: 'x' });
    await settle();

    expect(loadRoute).not.toHaveBeenCalled();
  });

  it('does not write into a leg opened for editing meanwhile', async () => {
    held = true;
    add(b);
    busy = true;
    release();
    await settle();
    expect(sections()).toEqual([a, b]);

    held = false;
    busy = false;
    fitting.retry();
    await settle();

    expectFitted();
  });

  it('discards a result for a leg that changed meanwhile', async () => {
    held = true;
    add(b);
    store.removeSection({ from: start.id, to: destination.id, index: 0 });
    release();
    await settle();

    expect(sections()).toEqual([b]);
  });

  it('discards a result when a waypoint moved meanwhile', async () => {
    held = true;
    store.update(start.id, { position: position(50, 10) });
    store.update(start.id, { position: position(150, 10) });
    release();
    await settle();

    expect(metres(sections()[0].line[0], at(150, 0))).toBeLessThan(5);
  });

  it('skips a busy leg until its edit ends', async () => {
    busy = true;
    add(b);
    fitting.retry();
    await settle();
    expect(sections()).toEqual([a, b]);

    busy = false;
    fitting.retry();
    await settle();

    expectFitted();
  });

  it('fits a skipped leg when the edit ends', async () => {
    busy = true;
    store.update(start.id, { position: position(50, 10) });
    await settle();
    expect(sections()).toEqual([a]);

    busy = false;
    fitting.retry();
    await settle();

    expect(metres(sections()[0].line[0], at(50, 0))).toBeLessThan(5);
  });

  it('forgets a skipped leg when another tour is loaded', async () => {
    busy = true;
    add(b);
    store.load(planWith(a, b));

    busy = false;
    fitting.retry();
    await settle();

    expect(sections()).toEqual([a, b]);
  });

  it('leaves a leg as it is when a route cannot be loaded', async () => {
    loadRoute.mockRejectedValue(new Error('offline'));

    add(b);
    await settle();

    expect(sections()).toEqual([a, b]);
  });

  it('is pending until the fit is written', async () => {
    const seen: boolean[] = [];
    store.subscribe(() => seen.push(fitting.pending(start.id, destination.id)));

    add(b);
    await settle();

    expect(seen).toEqual([true, true]);
    expect(fitting.pending(start.id, destination.id)).toBe(false);
    expect(fitting.pending(destination.id, start.id)).toBe(false);
  });

  it('stays pending while a newer fit of the leg runs', async () => {
    held = true;
    add(b);
    release();
    held = true;
    store.update(start.id, { position: position(50, 10) });
    await settle();
    expect(fitting.pending(start.id, destination.id)).toBe(true);

    release();
    await settle();

    expect(fitting.pending(start.id, destination.id)).toBe(false);
  });

  it('tells when a fit ends, also after a failed load', async () => {
    const states: boolean[] = [];
    fitting.subscribe(() => states.push(fitting.pending(start.id, destination.id)));
    loadRoute.mockRejectedValue(new Error('offline'));

    add(b);
    await settle();

    expect(states).toEqual([false]);
  });
});
