import type { RasterLayerSpecification, RasterSourceSpecification } from 'maplibre-gl';

/** URL of the base map style (OpenFreeMap Positron). */
export const BASE_STYLE_URL = 'https://tiles.openfreemap.org/styles/positron';

/** Map view shown when the tool opens: Switzerland. */
export const INITIAL_VIEW: { center: [number, number]; zoom: number } = {
  center: [8.23, 46.82],
  zoom: 7,
};

/** Id shared by the cycling route overlay source and layer. */
export const CYCLING_OVERLAY_ID = 'cycling-routes';

/** Source of the cycling route overlay tiles from Waymarked Trails. */
export function cyclingOverlaySource(): RasterSourceSpecification {
  return {
    type: 'raster',
    tiles: ['https://tile.waymarkedtrails.org/cycling/{z}/{x}/{y}.png'],
    tileSize: 256,
    attribution:
      'Cycling routes: <a href="https://cycling.waymarkedtrails.org">Waymarked Trails</a> (CC BY-SA)',
  };
}

/** Layer that draws the cycling route overlay on top of the base map. */
export function cyclingOverlayLayer(): RasterLayerSpecification {
  return { id: CYCLING_OVERLAY_ID, type: 'raster', source: CYCLING_OVERLAY_ID };
}
