import { beforeEach, describe, expect, it } from 'vitest';
import type { FeatureCollection } from 'geojson';
import { routeFeatures, syncRouteLayers, type RouteLayerMap } from '../../src/map/routeLayers';
import { createPlanStore, type Plan, type PlanStore } from '../../src/plan/planStore';
import type { Section } from '../../src/plan/section';
import { pendingWaypoint, type Waypoint } from '../../src/plan/waypoint';
import { createLegMode, type LegMode, type LegModeState } from '../../src/route/legMode';
import type { RouteData } from '../../src/route/routeData';
import { createSectionEditor } from '../../src/route/sectionEditor';
import { at, position } from '../route/geometry';

const zurich: Waypoint = { ...pendingWaypoint(position(0, 0)), name: 'Zürich' };
const bern: Waypoint = { ...pendingWaypoint(position(1000, 0)), name: 'Bern' };
const route: RouteData = {
  id: 'relation/2938',
  ref: '8',
  name: 'Aare-Route',
  level: 'national',
  lines: [[at(0, 10), at(500, 10), at(1000, 10)]],
};
const section: Section = { routeId: route.id, name: route.name, level: 'regional', line: [at(0, 0), at(100, 0)] };
const plan: Plan = { start: zurich, destination: bern, stops: [], legs: [{ from: zurich.id, to: bern.id, sections: [section, section] }] };

describe('routeFeatures', () => {
  const editing: LegModeState = {
    kind: 'editing',
    from: zurich.id,
    to: bern.id,
    editor: createSectionEditor(route, zurich.position, bern.position),
  };

  it('draws one feature per applied section with its level', () => {
    const { sections } = routeFeatures(plan, { kind: 'off' });

    expect(sections.features).toHaveLength(2);
    expect(sections.features[0].properties).toEqual({ level: 'regional' });
    expect(sections.features[0].geometry).toEqual({ type: 'LineString', coordinates: [[...at(0, 0)], [...at(100, 0)]] });
  });

  it('draws the highlighted section', () => {
    const { highlight } = routeFeatures(plan, { kind: 'off' }, { from: zurich.id, to: bern.id, index: 1 });

    expect(highlight.features).toHaveLength(1);
    expect(highlight.features[0].properties).toEqual({ level: 'regional' });
  });

  it('draws no highlight for a ref that points nowhere', () => {
    expect(routeFeatures(plan, { kind: 'off' }, { from: zurich.id, to: bern.id, index: 7 }).highlight.features).toEqual([]);
    expect(routeFeatures(plan, { kind: 'off' }).highlight.features).toEqual([]);
  });

  it('draws no sections for a plan without legs', () => {
    expect(routeFeatures({ stops: [] }, { kind: 'off' }).sections.features).toEqual([]);
  });

  it('hides the section being replaced', () => {
    const kept: Section = { ...section, line: [at(200, 0), at(300, 0)] };
    const replaced: Section = { ...section, line: [at(400, 0), at(500, 0)] };
    const other: Section = { ...section, line: [at(600, 0), at(700, 0)] };
    const thun: Waypoint = { ...pendingWaypoint(position(2000, 0)), name: 'Thun' };
    const twoLegs: Plan = {
      start: zurich,
      stops: [bern],
      destination: thun,
      legs: [
        { from: zurich.id, to: bern.id, sections: [kept, replaced] },
        { from: bern.id, to: thun.id, sections: [other, replaced] },
      ],
    };
    const replacing = { index: 1, section: replaced, back: 'off' as const };
    const ref = { from: zurich.id, to: bern.id, index: 1 };
    const lines = (features: ReturnType<typeof routeFeatures>['sections']) => features.features.map((f) => f.geometry.coordinates);

    for (const state of [
      { ...editing, replacing },
      { kind: 'loading', from: zurich.id, to: bern.id, name: 'Aare-Route', replacing } satisfies LegModeState,
    ]) {
      const drawn = routeFeatures(twoLegs, state, ref);
      expect(lines(drawn.sections)).toEqual([kept, other, replaced].map((s) => s.line.map((p) => [...p])));
      expect(drawn.highlight.features).toEqual([]);
    }
  });

  it('draws the route and the section only while editing', () => {
    const picking = routeFeatures(plan, { kind: 'picking', from: zurich.id, to: bern.id });
    const edited = routeFeatures(plan, editing);

    expect(picking.route.features).toEqual([]);
    expect(picking.section.features).toEqual([]);
    expect(edited.route.features).toHaveLength(1);
    expect(edited.route.features[0].properties).toEqual({ level: 'national' });
    expect(edited.section.features).toHaveLength(1);
    expect(edited.section.features[0].geometry).toMatchObject({ type: 'LineString' });
  });

  it('draws the leg as a straight line while the mode is on', () => {
    const straight = [
      [zurich.position.longitude, zurich.position.latitude],
      [bern.position.longitude, bern.position.latitude],
    ];

    expect(routeFeatures(plan, { kind: 'off' }).leg.features).toEqual([]);
    expect(routeFeatures(plan, { kind: 'picking', from: zurich.id, to: bern.id }).leg.features[0].geometry).toEqual({
      type: 'LineString',
      coordinates: straight,
    });
    expect(routeFeatures(plan, editing).leg.features).toHaveLength(1);
  });
});

describe('syncRouteLayers', () => {
  let store: PlanStore;
  let mode: LegMode;
  let data: Map<string, FeatureCollection>;
  let layers: string[];
  let loaded: boolean;
  let onLoad: (() => void) | undefined;
  let container: HTMLElement;

  const fakeMap = (): RouteLayerMap =>
    ({
      addSource: (id: string, source: { data: FeatureCollection }) => void data.set(id, source.data),
      addLayer: (layer: { id: string }) => void layers.push(layer.id),
      getSource: (id: string) => ({ setData: (next: FeatureCollection) => void data.set(id, next) }),
      on: (_type: string, listener: () => void) => void (onLoad = listener),
      isStyleLoaded: () => loaded,
      getContainer: () => container,
    }) as unknown as RouteLayerMap;

  beforeEach(() => {
    store = createPlanStore({ start: zurich, destination: bern, stops: [] });
    mode = createLegMode(store, {
      routesAt: async () => [route],
      loadRoute: async () => route,
      chooseRoute: async () => undefined,
      hint: () => {},
    });
    data = new Map();
    layers = [];
    loaded = true;
    onLoad = undefined;
    container = document.createElement('div');
  });

  it('adds the sources and layers once the map is loaded', () => {
    loaded = false;
    syncRouteLayers(fakeMap(), store, mode);
    expect(layers).toEqual([]);

    onLoad!();

    expect([...data.keys()].sort()).toEqual(['route-edited', 'route-highlight', 'route-leg', 'route-section', 'route-sections']);
    const sections = layers.indexOf('route-sections');
    expect(layers.slice(sections, sections + 4)).toEqual(['route-sections', 'route-highlight-casing', 'route-highlight', 'route-edited']);
  });

  it('redraws the sections when the plan changes', () => {
    syncRouteLayers(fakeMap(), store, mode);
    expect(container.dataset.sections).toBe('0');

    store.addSection(zurich.id, bern.id, section);

    expect(data.get('route-sections')!.features).toHaveLength(1);
    expect(container.dataset.sections).toBe('1');
  });

  it('highlights and ends the highlight', () => {
    store.addSection(zurich.id, bern.id, section);
    const routeLayers = syncRouteLayers(fakeMap(), store, mode);

    routeLayers.highlight({ from: zurich.id, to: bern.id, index: 0 });
    expect(data.get('route-highlight')!.features).toHaveLength(1);
    expect(container.dataset.highlighted).toBe('1');

    routeLayers.highlight(undefined);
    expect(data.get('route-highlight')!.features).toHaveLength(0);
    expect(container.dataset.highlighted).toBe('0');
  });

  it('clears a highlight whose section is gone', () => {
    store.addSection(zurich.id, bern.id, section);
    const routeLayers = syncRouteLayers(fakeMap(), store, mode);
    routeLayers.highlight({ from: zurich.id, to: bern.id, index: 0 });

    store.removeSection({ from: zurich.id, to: bern.id, index: 0 });
    expect(container.dataset.highlighted).toBe('0');

    store.addSection(zurich.id, bern.id, section);
    expect(container.dataset.highlighted).toBe('0');
  });

  it('redraws the leg when the mode changes', () => {
    syncRouteLayers(fakeMap(), store, mode);

    mode.start(zurich.id, bern.id);

    expect(data.get('route-leg')!.features).toHaveLength(1);
  });

  it('redraws the section on refresh', async () => {
    const layers = syncRouteLayers(fakeMap(), store, mode);
    mode.start(zurich.id, bern.id);
    await mode.click({ west: 0, south: 0, east: 1, north: 1 }, { x: 0, y: 0 });
    const state = mode.state();
    if (state.kind !== 'editing') throw new Error('not editing');
    const before = data.get('route-section')!;

    state.editor.moveEnd(position(500, 0));
    layers.refresh();

    expect(data.get('route-section')).not.toEqual(before);
  });
});
