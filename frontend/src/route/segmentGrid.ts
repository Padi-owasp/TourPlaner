import distance from '@turf/distance';
import type { LngLat } from '../plan/section';

/** A node splitting a segment, at `fraction` of the segment's length. */
export type Split = { fraction: number; node: number };

const GRID_CELL_DEGREES = 0.001;
const METRES_PER_DEGREE = 111_195;

/** Returns the distance between two points in metres. */
export const metres = (a: LngLat, b: LngLat): number => distance([...a], [...b], { units: 'meters' });
/** Returns the point at fraction `f` of the straight line from `a` to `b`. */
export const between = (a: LngLat, b: LngLat, f: number): LngLat => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];

/** Nearest point to `p` on segment a–b in a flat projection: its fraction and squared distance in degrees. */
export function onSegment(p: LngLat, a: LngLat, b: LngLat): { fraction: number; squared: number } {
  const k = Math.cos((p[1] * Math.PI) / 180);
  const [ax, ay, dx, dy] = [(a[0] - p[0]) * k, a[1] - p[1], (b[0] - a[0]) * k, b[1] - a[1]];
  const length2 = dx * dx + dy * dy;
  const fraction = length2 === 0 ? 0 : Math.min(1, Math.max(0, -(ax * dx + ay * dy) / length2));
  const [x, y] = [ax + fraction * dx, ay + fraction * dy];
  return { fraction, squared: x * x + y * y };
}

/**
 * Joins each line end to the nearest point of every other line within `tolerance` metres: to a vertex, or to a new
 * node splitting the segment there. Returns the joining links as node pairs.
 *
 * Vertex i of line l is node `first[l] + i`; new nodes are appended to `coords` and recorded in `splits`, keyed by the
 * node of the split segment's first vertex and sorted along the segment.
 */
export function joinLineEnds(
  lines: readonly (readonly LngLat[])[],
  first: number[],
  coords: LngLat[],
  splits: Map<number, Split[]>,
  tolerance: number,
): [number, number][] {
  const grid = segmentGrid(lines, first, tolerance);
  const lineOf = lines.flatMap((line, l) => line.map(() => l));
  const links: [number, number][] = [];
  for (const [l, line] of lines.entries()) {
    for (const end of line.length ? new Set([first[l], first[l] + line.length - 1]) : []) {
      const nearest = new Map<number, { start: number; fraction: number; squared: number }>();
      for (const start of grid.get(cellKey(cell(coords[end][0]), cell(coords[end][1]))) ?? []) {
        if (lineOf[start] === l) continue;
        const near = { start, ...onSegment(coords[end], coords[start], coords[start + 1]) };
        if (near.squared < (nearest.get(lineOf[start])?.squared ?? Infinity)) nearest.set(lineOf[start], near);
      }
      for (const { start, fraction } of nearest.values()) {
        const at = between(coords[start], coords[start + 1], fraction);
        if (metres(coords[end], at) > tolerance) continue;
        const vertex = [start, start + 1].find((node) => metres(coords[node], at) < 0.01);
        const node = vertex ?? coords.push(at) - 1;
        // Measured like the fraction of a snapped point, so both order the same along the segment.
        const along = metres(coords[start], at) / metres(coords[start], coords[start + 1]);
        if (vertex === undefined) splits.set(start, [...(splits.get(start) ?? []), { fraction: along, node }]);
        links.push([end, node]);
      }
    }
  }
  splits.forEach((list) => list.sort((a, b) => a.fraction - b.fraction));
  return links;
}

const cell = (degrees: number): number => Math.floor(degrees / GRID_CELL_DEGREES);
const cellKey = (x: number, y: number): number => (x + 200_000) * 400_000 + y + 200_000;

/** Returns the segments, by the node of their first vertex, per grid cell their surroundings within `tolerance` touch. */
function segmentGrid(lines: readonly (readonly LngLat[])[], first: number[], tolerance: number): Map<number, number[]> {
  const grid = new Map<number, number[]>();
  lines.forEach((line, l) => {
    for (let s = 1; s < line.length; s += 1) {
      const [a, b] = [line[s - 1], line[s]];
      const dLat = tolerance / METRES_PER_DEGREE;
      const dLng = dLat / Math.cos((Math.max(Math.abs(a[1]), Math.abs(b[1])) * Math.PI) / 180);
      const [west, south] = [Math.min(a[0], b[0]) - dLng, Math.min(a[1], b[1]) - dLat];
      const [east, north] = [Math.max(a[0], b[0]) + dLng, Math.max(a[1], b[1]) + dLat];
      for (let x = cell(west); x <= cell(east); x += 1) {
        for (let y = cell(south); y <= cell(north); y += 1) {
          const key = cellKey(x, y);
          if (!grid.has(key)) grid.set(key, []);
          grid.get(key)!.push(first[l] + s - 1);
        }
      }
    }
  });
  return grid;
}
