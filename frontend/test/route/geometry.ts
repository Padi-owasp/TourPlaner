import distance from '@turf/distance';
import type { LngLat } from '../../src/plan/section';
import type { Position } from '../../src/plan/waypoint';

const METRES_PER_DEGREE = 111_195;
const ORIGIN: LngLat = [8, 47];

/** Returns the point `x` metres east and `y` metres north of a fixed origin near 47°N. */
export function at(x: number, y: number): LngLat {
  const lng = ORIGIN[0] + x / (METRES_PER_DEGREE * Math.cos((ORIGIN[1] * Math.PI) / 180));
  return [lng, ORIGIN[1] + y / METRES_PER_DEGREE];
}

/** Returns the position `x` metres east and `y` metres north of the origin. */
export function position(x: number, y: number): Position {
  const [longitude, latitude] = at(x, y);
  return { latitude, longitude };
}

/** Returns the distance between two points in metres. */
export function metres(a: LngLat, b: LngLat): number {
  return distance([...a], [...b], { units: 'meters' });
}

/** Returns the length of a line in metres. */
export function length(line: readonly LngLat[]): number {
  return line.slice(1).reduce((sum, point, i) => sum + metres(line[i], point), 0);
}
