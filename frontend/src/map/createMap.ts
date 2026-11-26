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

// Vite does not bundle MapLibre's worker on its own; point MapLibre to the emitted file.
setWorkerUrl(workerUrl);

/**
 * Creates the map in the given container: base map, start view, zoom buttons,
 * scale bar and the cycling route overlay on top.
 */
export function createMap(container: HTMLElement): MapLibreMap {
  const map = new MapLibreMap({
    container,
    style: BASE_STYLE_URL,
    center: INITIAL_VIEW.center,
    zoom: INITIAL_VIEW.zoom,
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
