import 'maplibre-gl/dist/maplibre-gl.css';
import { Map as MapLibreMap, NavigationControl, ScaleControl, setWorkerUrl } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import {
  BASE_STYLE_URL,
  CYCLING_OVERLAY_ID,
  INITIAL_VIEW,
  cyclingOverlayLayer,
  cyclingOverlaySource,
} from './mapConfig';
import { tourFit } from './mapNavigator';
import type { Position } from '../plan/waypoint';

// Vite does not bundle MapLibre's worker on its own; point MapLibre to the emitted file.
setWorkerUrl(workerUrl);

/**
 * Creates the map in the given container: base map, zoom buttons, scale bar and the cycling route
 * overlay on top. It starts on the whole tour given by its positions, or on the start view without any.
 */
export function createMap(container: HTMLElement, tour: Position[] = []): MapLibreMap {
  const map = new MapLibreMap({
    container,
    style: BASE_STYLE_URL,
    ...(tour.length > 0 ? tourFit(tour) : INITIAL_VIEW),
    attributionControl: { compact: false },
  });
  map.addControl(new NavigationControl({ showCompass: false }));
  map.addControl(new ScaleControl({ unit: 'metric' }));
  map.on('load', () => {
    map.addSource(CYCLING_OVERLAY_ID, cyclingOverlaySource());
    map.addLayer(cyclingOverlayLayer());
  });
  return map;
}
