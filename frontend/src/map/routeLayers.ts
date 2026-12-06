import type { ExpressionSpecification, GeoJSONSource, LayerSpecification, Map as MapLibreMap } from 'maplibre-gl';
import type { Feature, FeatureCollection, LineString } from 'geojson';
import { sectionsOf } from '../plan/plan';
import { findWaypoint, type Leg, type Plan, type PlanStore, type SectionRef } from '../plan/planStore';
import { LEVEL_COLORS, ROUTE_LEVELS, type LngLat, type RouteLevel, type Section } from '../plan/section';
import type { LegMode, LegModeState } from '../route/legMode';

/**
 * What is drawn for routes: applied sections, the highlighted one, the edited route and its section,
 * and the leg being defined.
 */
export type RouteFeatures = Readonly<{
  sections: FeatureCollection<LineString>;
  highlight: FeatureCollection<LineString>;
  route: FeatureCollection<LineString>;
  section: FeatureCollection<LineString>;
  leg: FeatureCollection<LineString>;
}>;

/** The parts of a MapLibre map the route layers need. */
export type RouteLayerMap = Pick<MapLibreMap, 'addSource' | 'addLayer' | 'getSource' | 'on' | 'isStyleLoaded' | 'getContainer'>;

const SOURCES = { sections: 'route-sections', highlight: 'route-highlight', route: 'route-edited', section: 'route-section', leg: 'route-leg' } as const;

/** Returns what to draw for the plan's applied sections, the highlighted section and the leg mode's state. */
export function routeFeatures(plan: Plan, state: LegModeState, highlighted?: SectionRef): RouteFeatures {
  const sections = (plan.legs ?? []).flatMap((leg) =>
    leg.sections.filter((section) => !isReplaced(state, leg, section)).map((section) => line(section.line, section.level)),
  );
  const found = highlighted && highlightedSection(plan, highlighted);
  const drawnHighlight = found && !isReplaced(state, highlighted, found) ? found : undefined;
  const drawn = { sections: collection(sections), highlight: collection(drawnHighlight ? [line(drawnHighlight.line, drawnHighlight.level)] : []) };
  if (state.kind === 'off') {
    return { ...drawn, route: collection([]), section: collection([]), leg: collection([]) };
  }
  const ends = [findWaypoint(plan, state.from), findWaypoint(plan, state.to)];
  const leg = ends.every((end) => end !== undefined)
    ? [line(ends.map(({ position }) => [position.longitude, position.latitude] as const))]
    : [];
  if (state.kind !== 'editing') {
    return { ...drawn, route: collection([]), section: collection([]), leg: collection(leg) };
  }
  const { lines, level } = state.editor.route();
  return {
    ...drawn,
    route: collection(lines.filter((points) => points.length >= 2).map((points) => line(points, level))),
    section: collection([line(state.editor.line(), level)]),
    leg: collection(leg),
  };
}

/** Whether the section of the leg is the one the leg mode's edit replaces, so it is not drawn. */
function isReplaced(state: LegModeState, leg: Pick<Leg, 'from' | 'to'>, section: Section): boolean {
  if (state.kind !== 'loading' && state.kind !== 'editing') return false;
  return state.replacing?.section === section && leg.from === state.from && leg.to === state.to;
}

/** The section the ref points to, if the plan holds it. */
function highlightedSection(plan: Plan, { from, to, index }: SectionRef): Section | undefined {
  return sectionsOf(plan, from, to)[index];
}

/** Redraws the route layers, and highlights a section or ends the highlight. */
export type RouteLayers = {
  /** Draws the routes again, e.g. after a handle was dragged. */
  refresh(): void;
  /** Highlights the section the ref points to; `undefined` ends the highlight. */
  highlight(ref: SectionRef | undefined): void;
};

/**
 * Draws the routes on the map and keeps them in line with the plan and the leg mode. A highlight whose
 * section is gone is dropped. The numbers of drawn applied and highlighted sections are written to
 * the map container's `data-sections` and `data-highlighted` attributes.
 */
export function syncRouteLayers(map: RouteLayerMap, store: PlanStore, mode: LegMode): RouteLayers {
  let ready = false;
  let highlighted: SectionRef | undefined;
  const refresh = (): void => {
    if (highlighted && !highlightedSection(store.plan(), highlighted)) highlighted = undefined;
    if (!ready) return;
    const features = routeFeatures(store.plan(), mode.state(), highlighted);
    for (const key of Object.keys(SOURCES) as (keyof RouteFeatures)[]) {
      (map.getSource(SOURCES[key]) as GeoJSONSource).setData(features[key]);
    }
    map.getContainer().dataset.sections = String(features.sections.features.length);
    map.getContainer().dataset.highlighted = String(features.highlight.features.length);
  };
  const setUp = (): void => {
    for (const id of Object.values(SOURCES)) {
      map.addSource(id, { type: 'geojson', data: collection([]) });
    }
    layers().forEach((layer) => map.addLayer(layer));
    ready = true;
    refresh();
  };
  if (map.isStyleLoaded()) setUp();
  else map.on('load', setUp);
  store.subscribe(refresh);
  mode.subscribe(refresh);
  return {
    refresh,
    highlight: (ref) => {
      highlighted = ref;
      refresh();
    },
  };
}

/** The layers, bottom to top: applied sections, highlighted section, edited route, edited section, leg. */
function layers(): LayerSpecification[] {
  const [first, ...rest] = ROUTE_LEVELS;
  const levelColor: ExpressionSpecification = [
    'match',
    ['get', 'level'],
    first,
    LEVEL_COLORS[first],
    ...rest.flatMap((level) => [level, LEVEL_COLORS[level]]),
    LEVEL_COLORS.local,
  ];
  const rounded = { 'line-cap': 'round', 'line-join': 'round' } as const;
  return [
    { id: 'route-sections-casing', type: 'line', source: SOURCES.sections, layout: rounded, paint: { 'line-color': '#ffffff', 'line-width': 8 } },
    { id: 'route-sections', type: 'line', source: SOURCES.sections, layout: rounded, paint: { 'line-color': levelColor, 'line-width': 5 } },
    { id: 'route-highlight-casing', type: 'line', source: SOURCES.highlight, layout: rounded, paint: { 'line-color': '#ffffff', 'line-width': 12 } },
    { id: 'route-highlight', type: 'line', source: SOURCES.highlight, layout: rounded, paint: { 'line-color': levelColor, 'line-width': 8 } },
    { id: 'route-edited', type: 'line', source: SOURCES.route, layout: rounded, paint: { 'line-color': levelColor, 'line-width': 5, 'line-opacity': 0.35 } },
    { id: 'route-section-casing', type: 'line', source: SOURCES.section, layout: rounded, paint: { 'line-color': '#ffffff', 'line-width': 9 } },
    { id: 'route-section', type: 'line', source: SOURCES.section, layout: rounded, paint: { 'line-color': levelColor, 'line-width': 6 } },
    { id: 'route-leg', type: 'line', source: SOURCES.leg, paint: { 'line-color': '#1f3b57', 'line-width': 2, 'line-dasharray': [2, 2] } },
  ];
}

function line(points: readonly LngLat[], level?: RouteLevel): Feature<LineString> {
  return {
    type: 'Feature',
    properties: level === undefined ? {} : { level },
    geometry: { type: 'LineString', coordinates: points.map(([lng, lat]) => [lng, lat]) },
  };
}

function collection(features: Feature<LineString>[]): FeatureCollection<LineString> {
  return { type: 'FeatureCollection', features };
}
