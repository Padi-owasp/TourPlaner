import type { ScreenPosition } from '../route/legMode';
import type { GeoBox } from '../route/routeData';

/** How many pixels around a click a route may be to count as clicked. */
export const CLICK_TOLERANCE_PX = 8;

/** Returns the area within {@link CLICK_TOLERANCE_PX} of the clicked point; `unproject` turns pixels into coordinates. */
export function clickBox(
  unproject: (point: [number, number]) => { lng: number; lat: number },
  at: ScreenPosition,
): GeoBox {
  const topLeft = unproject([at.x - CLICK_TOLERANCE_PX, at.y - CLICK_TOLERANCE_PX]);
  const bottomRight = unproject([at.x + CLICK_TOLERANCE_PX, at.y + CLICK_TOLERANCE_PX]);
  return { west: topLeft.lng, south: bottomRight.lat, east: bottomRight.lng, north: topLeft.lat };
}
