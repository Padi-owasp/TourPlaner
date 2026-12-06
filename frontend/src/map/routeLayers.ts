import type { ExpressionSpecification, GeoJSONSource, LayerSpecification, Map as MapLibreMap } from 'maplibre-gl';
import type { Feature, FeatureCollection, LineString } from 'geojson';
import { findWaypoint, type Plan, type PlanStore } from '../plan/planStore';
import { ROUTE_LEVELS, type LngLat, type RouteLevel } from '../plan/section';
import type { LegMode, LegModeState } from '../route/legMode';

/** Color of each route level, clearly distinct from the pin colors. */
export const LEVEL_COLORS: Readonly<Record<RouteLevel, string>> = {
  international: '#7b2cbf',
  national: '#c1121f',
  regional: '#8d6e00',
  local: '#6c757d',
};

/** What is drawn for routes: applied sections, the edited route and its section, and the leg being defined. */
export type RouteFeatures = Readonly<{
  sections: FeatureCollection<LineString>;
  route: FeatureCollection<LineString>;
  section: FeatureCollection<LineString>;
  leg: FeatureCollection<LineString>;
}>;

/** The parts of a MapLibre map the route layers need. */
export type RouteLayerMap = Pick<MapLibreMap, 'addSource' | 'addLayer' | 'getSource' | 'on' | 'isStyleLoaded' | 'getContainer'>;

const SOURCES = { sections: 'route-sections', route: 'route-edited', section: 'route-section', leg: 'route-leg' } as const;

/** Returns what to draw for the plan's applied sections and the leg mode's state. */
export function routeFeatures(plan: Plan, state: LegModeState): RouteFeatures {
  const sections = (plan.legs ?? []).flatMap((leg) => leg.sections.map((section) => line(section.line, section.level)));
  if (state.kind === 'off') {
    return { sections: collection(sections), route: collection([]), section: collection([]), leg: collection([]) };
  }
  const ends = [findWaypoint(plan, state.from), findWaypoint(plan, state.to)];
  const leg = ends.every((end) => end !== undefined)
    ? [line(ends.map(({ position }) => [position.longitude, position.latitude] as const))]
    : [];
  if (state.kind !== 'editing') {
    return { sections: collection(sections), route: collection([]), section: collection([]), leg: collection(leg) };
  }
  const { lines, level } = state.editor.route();
  return {
    sections: collection(sections),
    route: collection(lines.filter((points) => points.length >= 2).map((points) => line(points, level))),
    section: collection([line(state.editor.line(), level)]),
    leg: collection(leg),
  };
}

/**
 * Draws the routes on the map and keeps them in line with the plan and the leg mode; `refresh` draws
 * them again, e.g. after a handle was dragged. The number of drawn applied sections is written to the
 * map container's `data-sections` attribute.
 */
export function syncRouteLayers(map: RouteLayerMap, store: PlanStore, mode: LegMode): { refresh(): void } {
  let ready = false;
  const refresh = (): void => {
    if (!ready) return;
    const features = routeFeatures(store.plan(), mode.state());
    for (const key of Object.keys(SOURCES) as (keyof RouteFeatures)[]) {
      (map.getSource(SOURCES[key]) as GeoJSONSource).setData(features[key]);
    }
    map.getContainer().dataset.sections = String(features.sections.features.length);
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
  return { refresh };
}

/** The layers, bottom to top: applied sections, edited route, edited section, leg. */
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
