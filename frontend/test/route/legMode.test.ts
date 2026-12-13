import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { createPlanStore, type PlanStore } from '../../src/plan/planStore';
import { pendingWaypoint, type Waypoint } from '../../src/plan/waypoint';
import { createLegMode, type LegMode, type LegModeSteps } from '../../src/route/legMode';
import { RoutesUnavailableError, type RouteData, type RouteSummary } from '../../src/route/routeData';
import type { Section } from '../../src/plan/section';
import { at, metres, position } from './geometry';

const box = { west: 7.9, south: 46.9, east: 8.1, north: 47.1 };
const point = { x: 120, y: 80 };

const summary = (id: string, name: string): RouteSummary => ({ id, name, level: 'national' });
const aare = summary('relation/2938', 'Aare Route');
const rhone = summary('relation/9001', 'Rhone Route');
const data = (route: RouteSummary): RouteData => ({ ...route, lines: [[at(0, 0), at(500, 0), at(1000, 0)]] });

/** A promise with its resolve and reject at hand. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('legMode', () => {
  let store: PlanStore;
  let from: Waypoint;
  let to: Waypoint;
  let steps: { [K in keyof LegModeSteps]: Mock<LegModeSteps[K]> };
  let mode: LegMode;

  beforeEach(() => {
    store = createPlanStore();
    from = pendingWaypoint(position(100, 0));
    to = pendingWaypoint(position(900, 0));
    store.setEnd('start', from);
    store.setEnd('destination', to);
    steps = {
      routesAt: vi.fn(async () => [aare]),
      loadRoute: vi.fn(async (id: string) => data(id === rhone.id ? rhone : aare)),
      chooseRoute: vi.fn(async () => undefined),
      hint: vi.fn(),
    };
    mode = createLegMode(store, steps);
    mode.start(from.id, to.id);
  });

  const editedRoute = () => {
    const state = mode.state();
    return state.kind === 'editing' ? state.editor.section().routeId : undefined;
  };

  it('starts picking for the leg', () => {
    expect(mode.state()).toEqual({ kind: 'picking', from: from.id, to: to.id });
  });

  it('is off until started', () => {
    expect(createLegMode(store, steps).state()).toEqual({ kind: 'off' });
  });

  it('tells subscribers about state changes', () => {
    const listener = vi.fn();
    mode.subscribe(listener);

    mode.done();

    expect(listener).toHaveBeenCalledWith({ kind: 'off' });
  });

  it('hints when no route is there', async () => {
    steps.routesAt.mockResolvedValue([]);

    await mode.click(box, point);

    expect(steps.routesAt).toHaveBeenCalledWith(box);
    expect(steps.hint).toHaveBeenCalledWith('No route here', point);
    expect(mode.state().kind).toBe('picking');
  });

  it('loads a single route and edits it', async () => {
    const load = deferred<RouteData>();
    steps.loadRoute.mockReturnValue(load.promise);

    const click = mode.click(box, point);
    await vi.waitFor(() => expect(mode.state()).toEqual({ kind: 'loading', from: from.id, to: to.id, name: 'Aare Route' }));
    load.resolve(data(aare));
    await click;

    expect(steps.loadRoute).toHaveBeenCalledWith('relation/2938');
    expect(mode.state().kind).toBe('editing');
    expect(editedRoute()).toBe('relation/2938');
  });

  it('places the handles near the leg\'s waypoints', async () => {
    await mode.click(box, point);

    const state = mode.state();
    if (state.kind !== 'editing') throw new Error('not editing');
    expect(state.editor.start().at[0]).toBeCloseTo(at(100, 0)[0], 5);
    expect(state.editor.end().at[0]).toBeCloseTo(at(900, 0)[0], 5);
  });

  it('asks which route when several are there', async () => {
    steps.routesAt.mockResolvedValue([aare, rhone]);
    steps.chooseRoute.mockResolvedValue(rhone);

    await mode.click(box, point);

    expect(steps.chooseRoute).toHaveBeenCalledWith([aare, rhone], point);
    expect(editedRoute()).toBe('relation/9001');
  });

  it('keeps the state when the choice is dismissed', async () => {
    steps.routesAt.mockResolvedValue([aare, rhone]);

    await mode.click(box, point);

    expect(steps.loadRoute).not.toHaveBeenCalled();
    expect(mode.state().kind).toBe('picking');
  });

  it('hints when routes are unavailable', async () => {
    steps.routesAt.mockRejectedValue(new RoutesUnavailableError());

    await mode.click(box, point);

    expect(steps.hint).toHaveBeenCalledWith('Routes are unavailable right now.', point);
    expect(mode.state().kind).toBe('picking');
  });

  it('goes back to the edit when the route cannot be loaded', async () => {
    await mode.click(box, point);
    steps.routesAt.mockResolvedValue([rhone]);
    steps.loadRoute.mockRejectedValue(new RoutesUnavailableError());

    await mode.click(box, point);

    expect(steps.hint).toHaveBeenCalledWith('Routes are unavailable right now.', point);
    expect(editedRoute()).toBe('relation/2938');
  });

  it('keeps only the last picked route', async () => {
    const first = deferred<RouteData>();
    const second = deferred<RouteData>();
    steps.loadRoute.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    steps.routesAt.mockResolvedValueOnce([aare]).mockResolvedValueOnce([rhone]);

    const firstClick = mode.click(box, point);
    await vi.waitFor(() => expect(steps.loadRoute).toHaveBeenCalledTimes(1));
    const secondClick = mode.click(box, point);
    await vi.waitFor(() => expect(steps.loadRoute).toHaveBeenCalledTimes(2));
    second.resolve(data(rhone));
    await secondClick;
    first.resolve(data(aare));
    await firstClick;

    expect(editedRoute()).toBe('relation/9001');
  });

  it('ends the loading when the route fails after a click on no route', async () => {
    const load = deferred<RouteData>();
    steps.loadRoute.mockReturnValue(load.promise);
    const click = mode.click(box, point);
    await vi.waitFor(() => expect(mode.state().kind).toBe('loading'));
    steps.routesAt.mockResolvedValue([]);
    await mode.click(box, point);

    load.reject(new RoutesUnavailableError());
    await click;

    expect(steps.hint).toHaveBeenCalledWith('Routes are unavailable right now.', point);
    expect(mode.state()).toEqual({ kind: 'picking', from: from.id, to: to.id });
  });

  it.each([
    ['no line', []],
    ['only lines of one point', [[at(0, 0)], []]],
  ])('treats a route with %s as unavailable', async (_case, lines) => {
    await mode.click(box, point);
    steps.loadRoute.mockResolvedValue({ ...rhone, lines });

    await mode.click(box, point);

    expect(steps.hint).toHaveBeenCalledWith('Routes are unavailable right now.', point);
    expect(editedRoute()).toBe('relation/2938');
  });

  it('handles an unexpected failure like unavailable routes', async () => {
    steps.loadRoute.mockRejectedValue(new Error('boom'));

    await expect(mode.click(box, point)).resolves.toBeUndefined();

    expect(steps.hint).toHaveBeenCalledWith('Routes are unavailable right now.', point);
    expect(mode.state()).toEqual({ kind: 'picking', from: from.id, to: to.id });
  });

  it('ends when its leg disappears while loading', async () => {
    const load = deferred<RouteData>();
    steps.loadRoute.mockReturnValue(load.promise);
    const click = mode.click(box, point);
    await vi.waitFor(() => expect(mode.state().kind).toBe('loading'));

    store.addStop(0, pendingWaypoint(position(500, 0)));
    load.resolve(data(aare));
    await click;

    expect(mode.state()).toEqual({ kind: 'off' });
    expect(steps.hint).not.toHaveBeenCalled();
  });

  it('ignores a load that finishes after the mode ended', async () => {
    const load = deferred<RouteData>();
    steps.loadRoute.mockReturnValue(load.promise);

    const click = mode.click(box, point);
    await vi.waitFor(() => expect(mode.state().kind).toBe('loading'));
    mode.done();
    load.resolve(data(aare));
    await click;

    expect(mode.state()).toEqual({ kind: 'off' });
  });

  it('ignores clicks while off', async () => {
    mode.done();

    await mode.click(box, point);

    expect(steps.routesAt).not.toHaveBeenCalled();
  });

  it('apply adds the section and picks again', async () => {
    await mode.click(box, point);
    const state = mode.state();
    if (state.kind !== 'editing') throw new Error('not editing');
    const section = state.editor.section();

    mode.apply();

    expect(store.plan().legs).toEqual([{ from: from.id, to: to.id, sections: [section] }]);
    expect(mode.state()).toEqual({ kind: 'picking', from: from.id, to: to.id });
  });

  it('stays on when a section of its leg is removed', async () => {
    await mode.click(box, point);
    mode.apply();
    await mode.click(box, point);

    store.removeSection({ from: from.id, to: to.id, index: 0 });

    expect(store.plan().legs).toBeUndefined();
    expect(mode.state().kind).toBe('editing');
  });

  it('cancel drops the edit and picks again', async () => {
    await mode.click(box, point);

    mode.cancel();

    expect(store.plan().legs).toBeUndefined();
    expect(mode.state()).toEqual({ kind: 'picking', from: from.id, to: to.id });
  });

  it('escape cancels the edit, then ends the mode', async () => {
    await mode.click(box, point);

    mode.escape();
    expect(mode.state().kind).toBe('picking');
    mode.escape();
    expect(mode.state()).toEqual({ kind: 'off' });
  });

  it('escape while loading ends the mode', async () => {
    steps.loadRoute.mockReturnValue(new Promise(() => {}));
    void mode.click(box, point);
    await vi.waitFor(() => expect(mode.state().kind).toBe('loading'));

    mode.escape();

    expect(mode.state()).toEqual({ kind: 'off' });
  });

  it('a click on another route replaces the unapplied section', async () => {
    await mode.click(box, point);
    steps.routesAt.mockResolvedValue([rhone]);

    await mode.click(box, point);

    expect(editedRoute()).toBe('relation/9001');
    expect(store.plan().legs).toBeUndefined();
  });

  it('a click on no route keeps the edit', async () => {
    await mode.click(box, point);
    steps.routesAt.mockResolvedValue([]);

    await mode.click(box, point);

    expect(steps.hint).toHaveBeenCalledWith('No route here', point);
    expect(editedRoute()).toBe('relation/2938');
  });

  it('ends when its leg disappears', async () => {
    await mode.click(box, point);

    store.addStop(0, pendingWaypoint(position(500, 0)));

    expect(mode.state()).toEqual({ kind: 'off' });
  });

  const addSections = (...legs: [Waypoint, Waypoint][]) =>
    legs.forEach(([a, b]) =>
      store.addSection(a.id, b.id, { routeId: 'relation/1', name: 'Aare', level: 'national', line: [at(0, 0), at(1000, 0)] }),
    );
  const endsAndAddsNothing = () => {
    expect(mode.state().kind).toBe('off');
    const before = store.plan();
    mode.apply();
    expect(store.plan()).toBe(before);
  };

  it('ends when its leg is joined', async () => {
    const thun = pendingWaypoint(position(500, 0));
    store.addStop(0, thun);
    addSections([from, thun], [thun, to]);
    mode.start(from.id, thun.id);
    await mode.click(box, point);

    store.remove(thun.id);

    endsAndAddsNothing();
  });

  it('ends when its leg is reversed', async () => {
    addSections([from, to]);
    await mode.click(box, point);

    store.move(from.id, 2);

    endsAndAddsNothing();
  });

  it('ends when the tour is turned around', async () => {
    addSections([from, to]);
    await mode.click(box, point);

    store.turnAround();

    endsAndAddsNothing();
  });

  it('stays on when the plan changes elsewhere', async () => {
    await mode.click(box, point);

    store.update(to.id, { name: 'Bern' });

    expect(mode.state().kind).toBe('editing');
  });

  it('start on another leg drops the unapplied section', async () => {
    const stop = pendingWaypoint(position(1500, 0));
    store.setEnd('destination', stop);
    store.addStop(0, to);
    mode.start(from.id, to.id);
    await mode.click(box, point);

    mode.start(to.id, stop.id);

    expect(mode.state()).toEqual({ kind: 'picking', from: to.id, to: stop.id });
    expect(store.plan().legs).toBeUndefined();
  });

  describe('edit', () => {
    const applied = (x1: number, x2: number, name = 'Aare Route'): Section => ({
      routeId: aare.id,
      name,
      level: 'national',
      line: [at(x1, 0), at((x1 + x2) / 2, 0), at(x2, 0)],
    });
    let first: Section;
    let second: Section;
    const ref = (index: number) => ({ from: from.id, to: to.id, index });
    const editor = () => {
      const state = mode.state();
      if (state.kind !== 'editing') throw new Error(`not editing but ${state.kind}`);
      return state.editor;
    };

    beforeEach(() => {
      first = applied(200, 600);
      second = applied(600, 800, 'Second Route');
      store.addSection(from.id, to.id, first);
      store.addSection(from.id, to.id, second);
      mode.done();
    });

    it('opens the section with the handles at its ends', async () => {
      const load = deferred<RouteData>();
      steps.loadRoute.mockReturnValue(load.promise);

      mode.edit(ref(0));

      const state = mode.state();
      expect(state.kind).toBe('loading');
      expect(state.kind === 'loading' && state.replacing).toEqual({ index: 0, section: first, back: 'off' });
      expect(steps.loadRoute).toHaveBeenCalledWith(aare.id);
      load.resolve(data(aare));
      await vi.waitFor(() => expect(mode.state().kind).toBe('editing'));
      expect(metres(editor().start().at, first.line[0])).toBeLessThan(1);
      expect(metres(editor().end().at, first.line.at(-1)!)).toBeLessThan(1);
    });

    it('moves the handles beyond the section\'s ends', async () => {
      mode.edit(ref(0));
      await vi.waitFor(() => expect(mode.state().kind).toBe('editing'));

      editor().moveEnd(position(950, 0));
      editor().moveStart(position(50, 0));

      expect(metres(editor().end().at, at(950, 0))).toBeLessThan(1);
      expect(metres(editor().start().at, at(50, 0))).toBeLessThan(1);
    });

    it('apply replaces the section and ends when started off', async () => {
      mode.edit(ref(0));
      await vi.waitFor(() => expect(mode.state().kind).toBe('editing'));
      editor().moveEnd(position(950, 0));

      mode.apply();

      const sections = store.plan().legs![0].sections;
      expect(sections).toHaveLength(2);
      expect(metres(sections[0].line.at(-1)!, at(950, 0))).toBeLessThan(1);
      expect(sections[1]).toBe(second);
      expect(mode.state().kind).toBe('off');
    });

    it('apply returns to picking when started on', async () => {
      mode.start(from.id, to.id);
      mode.edit(ref(0));
      await vi.waitFor(() => expect(mode.state().kind).toBe('editing'));

      mode.apply();

      expect(mode.state()).toEqual({ kind: 'picking', from: from.id, to: to.id });
    });

    it('cancel and escape keep the section', async () => {
      const before = store.plan();
      mode.edit(ref(0));
      await vi.waitFor(() => expect(mode.state().kind).toBe('editing'));
      mode.cancel();
      expect(mode.state().kind).toBe('off');

      mode.start(from.id, to.id);
      mode.edit(ref(0));
      await vi.waitFor(() => expect(mode.state().kind).toBe('editing'));
      mode.escape();

      expect(mode.state()).toEqual({ kind: 'picking', from: from.id, to: to.id });
      expect(store.plan()).toBe(before);
    });

    it('escape while the edit is loading returns and ignores the load', async () => {
      const load = deferred<RouteData>();
      steps.loadRoute.mockReturnValue(load.promise);
      mode.start(from.id, to.id);
      mode.edit(ref(0));

      mode.escape();
      load.resolve(data(aare));
      await load.promise;
      await Promise.resolve();

      expect(mode.state()).toEqual({ kind: 'picking', from: from.id, to: to.id });
    });

    it('a second edit while the first is loading wins', async () => {
      const firstLoad = deferred<RouteData>();
      const secondLoad = deferred<RouteData>();
      steps.loadRoute.mockReturnValueOnce(firstLoad.promise).mockReturnValueOnce(secondLoad.promise);
      mode.edit(ref(0));

      mode.edit(ref(1));
      firstLoad.resolve(data(aare));
      await firstLoad.promise;
      await Promise.resolve();

      const loading = mode.state();
      expect(loading.kind === 'loading' && loading.replacing).toEqual({ index: 1, section: second, back: 'off' });
      secondLoad.resolve(data(aare));
      await vi.waitFor(() => expect(mode.state().kind).toBe('editing'));
      const editing = mode.state();
      expect(editing.kind === 'editing' && editing.replacing?.index).toBe(1);
    });

    it('a second edit while editing keeps the first edit\'s return state', async () => {
      mode.edit(ref(0));
      await vi.waitFor(() => expect(mode.state().kind).toBe('editing'));

      mode.edit(ref(1));

      const state = mode.state();
      expect(state.kind === 'loading' && state.replacing?.back).toBe('off');
    });

    it('a click on a route while editing picks a new section', async () => {
      mode.edit(ref(0));
      await vi.waitFor(() => expect(mode.state().kind).toBe('editing'));

      await mode.click(box, point);

      const state = mode.state();
      expect(state.kind === 'editing' && state.replacing).toBeUndefined();
      mode.apply();
      expect(store.plan().legs![0].sections).toHaveLength(3);
    });

    it('drops the edit when the section changes', async () => {
      mode.edit(ref(1));
      await vi.waitFor(() => expect(mode.state().kind).toBe('editing'));

      store.removeSection(ref(0));

      expect(mode.state().kind).toBe('off');
      const plan = store.plan();
      mode.apply();
      expect(store.plan()).toBe(plan);

      store.addSection(from.id, to.id, first);
      mode.start(from.id, to.id);
      mode.edit(ref(1));
      await vi.waitFor(() => expect(mode.state().kind).toBe('editing'));
      store.moveSection(ref(1), 0);
      expect(mode.state()).toEqual({ kind: 'picking', from: from.id, to: to.id });
    });

    it('drops the edit when a waypoint change cuts the section', async () => {
      mode.edit(ref(0));
      await vi.waitFor(() => expect(mode.state().kind).toBe('editing'));

      store.addStop(0, pendingWaypoint(position(400, 0)));

      expect(mode.state().kind).toBe('off');
    });

    it('edit drops an unapplied section', async () => {
      const stop = pendingWaypoint(position(1500, 0));
      store.setEnd('destination', stop);
      store.addStop(0, to);
      store.addSection(from.id, to.id, first);
      store.addSection(from.id, to.id, second);
      store.addSection(to.id, stop.id, applied(950, 1000));
      mode.start(from.id, to.id);
      await mode.click(box, point);

      mode.edit({ from: to.id, to: stop.id, index: 0 });

      const state = mode.state();
      expect(state.kind === 'loading' && [state.from, state.to]).toEqual([to.id, stop.id]);
      expect(state.kind === 'loading' && state.replacing?.back).toBe('picking');
      await vi.waitFor(() => expect(mode.state().kind).toBe('editing'));
      mode.cancel();
      expect(store.plan().legs!.find((leg) => leg.from === from.id)!.sections).toEqual([first, second]);
    });

    it('edit drops an unapplied section of its own leg', async () => {
      mode.start(from.id, to.id);
      await mode.click(box, point);

      mode.edit(ref(0));
      await vi.waitFor(() => expect(mode.state().kind).toBe('editing'));
      mode.apply();

      expect(store.plan().legs![0].sections).toHaveLength(2);
    });

    it('goes back when the route cannot be loaded', async () => {
      const stop = pendingWaypoint(position(1500, 0));
      const other = applied(950, 1000);
      store.setEnd('destination', stop);
      store.addStop(0, to);
      store.addSection(from.id, to.id, first);
      store.addSection(to.id, stop.id, other);
      mode.start(from.id, to.id);
      await mode.click(box, point);
      const before = mode.state();
      steps.loadRoute.mockRejectedValue(new RoutesUnavailableError());

      mode.edit({ from: to.id, to: stop.id, index: 0 });

      await vi.waitFor(() => expect(steps.hint).toHaveBeenCalledWith('Routes are unavailable right now.'));
      expect(steps.hint.mock.lastCall).toHaveLength(1);
      expect(mode.state()).toBe(before);
      expect(before.kind).toBe('editing');
      expect(store.plan().legs!.find((leg) => leg.from === to.id)!.sections).toEqual([other]);
    });

    it('settles a pending route load when the edit cannot be loaded', async () => {
      const load = deferred<RouteData>();
      steps.loadRoute.mockReturnValueOnce(load.promise).mockRejectedValueOnce(new RoutesUnavailableError());
      mode.start(from.id, to.id);
      void mode.click(box, point);
      await vi.waitFor(() => expect(mode.state().kind).toBe('loading'));

      mode.edit(ref(0));

      await vi.waitFor(() => expect(steps.hint).toHaveBeenCalledWith('Routes are unavailable right now.'));
      expect(mode.state()).toEqual({ kind: 'picking', from: from.id, to: to.id });
    });

    it('settles a pending edit when a second edit cannot be loaded', async () => {
      const load = deferred<RouteData>();
      steps.loadRoute.mockReturnValueOnce(load.promise).mockRejectedValueOnce(new RoutesUnavailableError());
      mode.edit(ref(0));

      mode.edit(ref(1));

      await vi.waitFor(() => expect(steps.hint).toHaveBeenCalled());
      expect(mode.state().kind).toBe('off');
    });

    it('apply does not replace a section that changed meanwhile', async () => {
      mode.edit(ref(0));
      await vi.waitFor(() => expect(mode.state().kind).toBe('editing'));
      const load = deferred<RouteData>();
      steps.loadRoute.mockReturnValueOnce(load.promise);
      const click = mode.click(box, point);
      await vi.waitFor(() => expect(mode.state().kind).toBe('loading'));
      store.removeSection(ref(0));
      load.reject(new RoutesUnavailableError());
      await click;
      const plan = store.plan();

      mode.apply();

      expect(store.plan()).toBe(plan);
      expect(mode.state().kind).toBe('off');
    });

    it('ignores an edit of an unknown section', () => {
      mode.edit(ref(5));

      expect(mode.state().kind).toBe('off');
      expect(steps.loadRoute).not.toHaveBeenCalled();
    });
  });
});
