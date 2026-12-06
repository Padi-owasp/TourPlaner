import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPlanStore, type PlanStore } from '../../src/plan/planStore';
import { pendingWaypoint, type Waypoint } from '../../src/plan/waypoint';
import { createLegMode, type LegMode } from '../../src/route/legMode';
import type { RouteData, RouteSummary } from '../../src/route/routeData';
import { createLegModeBar, type LegModeBar } from '../../src/ui/legModeBar';
import { at, position } from '../route/geometry';

const box = { west: 7.9, south: 46.9, east: 8.1, north: 47.1 };
const point = { x: 1, y: 1 };
const aare: RouteSummary = { id: 'relation/2938', ref: '8', name: 'Aare-Route', level: 'national' };
const line = [at(0, 0), at(500, 0), at(1000, 0)];

describe('createLegModeBar', () => {
  let from: Waypoint;
  let to: Waypoint;
  let mode: LegMode;
  let bar: LegModeBar;
  let load: (route: RouteData) => void;
  let store: PlanStore;

  const text = () => bar.textContent;
  const button = (label: string) =>
    [...bar.querySelectorAll('button')].find((candidate) => candidate.textContent === label)!;
  const visible = (label: string) => !button(label).hidden;
  const pick = async (route: RouteSummary = aare, lines: RouteData['lines'] = [line]) => {
    mode.start(from.id, to.id);
    const clicked = mode.click(box, point);
    await vi.waitFor(() => expect(mode.state().kind).toBe('loading'));
    load({ ...route, lines });
    await clicked;
  };

  beforeEach(() => {
    store = createPlanStore();
    from = { ...pendingWaypoint(position(100, 0)), name: 'Zürich' };
    to = { ...pendingWaypoint(position(900, 0)), name: 'Bern' };
    store.setEnd('start', from);
    store.setEnd('destination', to);
    mode = createLegMode(store, {
      routesAt: async () => [aare],
      loadRoute: () => new Promise<RouteData>((resolve) => (load = resolve)),
      chooseRoute: async () => undefined,
      hint: () => {},
    });
    const names = new Map([from, to].map((waypoint) => [waypoint.id, waypoint.name]));
    bar = createLegModeBar(mode, (id) => names.get(id)!);
  });

  it('is hidden while the mode is off', () => {
    expect(bar.hidden).toBe(true);
  });

  it('asks for a route while picking', () => {
    mode.start(from.id, to.id);

    expect(bar.hidden).toBe(false);
    expect(text()).toContain('Define leg Zürich → Bern');
    expect(text()).toContain('Click a route on the map.');
    expect([visible('Done'), visible('Apply'), visible('Cancel')]).toEqual([true, false, false]);
  });

  it('names the route being loaded', async () => {
    mode.start(from.id, to.id);
    const clicked = mode.click(box, point);
    await vi.waitFor(() => expect(text()).toContain('Loading Aare-Route…'));
    expect(visible('Done')).toBe(true);
    load({ ...aare, lines: [line] });
    await clicked;
  });

  it('shows the route with its ref while editing, and Apply and Cancel', async () => {
    await pick();

    expect(text()).toContain('8 Aare-Route');
    expect([visible('Apply'), visible('Cancel'), visible('Done')]).toEqual([true, true, false]);
    expect(button('Apply').disabled).toBe(false);
  });

  it('shows just the name of a route without ref', async () => {
    await pick({ id: 'relation/1', name: 'Seeweg', level: 'local' });

    expect(bar.querySelector('.leg-mode-bar__detail')!.textContent).toBe('Seeweg');
  });

  it('disables Apply when the handles are on one spot', async () => {
    await pick(aare, [[at(0, 0), at(1, 0)]]);
    const state = mode.state();
    if (state.kind !== 'editing') throw new Error('not editing');
    state.editor.moveStart(position(500, 0));
    state.editor.moveEnd(position(500, 0));

    bar.refresh();

    expect(button('Apply').disabled).toBe(true);
  });

  it('calls apply, cancel and done of the mode', async () => {
    const apply = vi.spyOn(mode, 'apply');
    const cancel = vi.spyOn(mode, 'cancel');
    const done = vi.spyOn(mode, 'done');
    await pick();

    button('Cancel').click();
    expect(cancel).toHaveBeenCalledOnce();
    expect(text()).toContain('Click a route on the map.');
    button('Done').click();
    expect(done).toHaveBeenCalledOnce();
    expect(bar.hidden).toBe(true);
    await pick();
    button('Apply').click();
    expect(apply).toHaveBeenCalledOnce();
  });

  it('names the edited section', async () => {
    store.addSection(from.id, to.id, { routeId: aare.id, ref: '8', name: 'Aare-Route', level: 'national', line: [at(200, 0), at(600, 0)] });
    store.addSection(from.id, to.id, { routeId: aare.id, name: 'Jura-Route', level: 'national', line: [at(600, 0), at(800, 0)] });

    mode.edit({ from: from.id, to: to.id, index: 0 });

    expect(text()).toContain('Edit section 8 Aare-Route');
    expect(text()).toContain('Loading Aare-Route…');
    expect([visible('Done'), visible('Apply'), visible('Cancel')]).toEqual([false, false, true]);
    load({ ...aare, lines: [line] });
    await vi.waitFor(() => expect(mode.state().kind).toBe('editing'));
    expect(text()).toContain('Drag the handles to change the start and end.');
    expect([visible('Done'), visible('Apply'), visible('Cancel')]).toEqual([false, true, true]);

    mode.edit({ from: from.id, to: to.id, index: 1 });
    expect(text()).toContain('Edit section Jura-Route');
  });
});
