import distance from '@turf/distance';
import { lineString } from '@turf/helpers';
import nearestPointOnLine from '@turf/nearest-point-on-line';
import type { Feature, LineString } from 'geojson';
import type { LngLat } from '../plan/section';
import type { Position } from '../plan/waypoint';

/** Line ends closer than this many metres to another line are joined to it. */
export const CONNECT_TOLERANCE_M = 20;

/** A point on a route: on segment `segment` of line `line`, at `fraction` of the segment's length. */
export type RoutePoint = Readonly<{ line: number; segment: number; fraction: number; at: LngLat }>;

/** The lines of a route joined into a network to snap onto and to find ways along. */
export interface RouteNetwork {
  /** Returns the point on the route nearest to `to`, only on lines of part `part` if given. */
  snap(to: Position, part?: number): RoutePoint;
  /** Returns the connected part of the route the point lies on. */
  partOf(point: RoutePoint): number;
  /** Returns the shortest way along the route from `from` to `to`; throws if they lie on different parts. */
  path(from: RoutePoint, to: RoutePoint): LngLat[];
}

/** A node splitting a segment, at `fraction` of the segment's length. */
type Split = { fraction: number; node: number };

const GRID_CELL_DEGREES = 0.001;
const METRES_PER_DEGREE = 111_195;

const metres = (a: LngLat, b: LngLat): number => distance([...a], [...b], { units: 'meters' });
const between = (a: LngLat, b: LngLat, f: number): LngLat => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];

/** Joins the lines of a route into a network; line ends within `connectTolerance` metres of another line are joined to it. */
export function createRouteNetwork(
  lines: readonly (readonly LngLat[])[],
  connectTolerance = CONNECT_TOLERANCE_M,
): RouteNetwork {
  // Nodes: vertex i of line l is node first[l] + i; nodes splitting segments follow after all vertices.
  let count = 0;
  const first = lines.map((line) => (count += line.length) - line.length);
  const coords: LngLat[] = lines.flat();
  // Splits of a segment, keyed by the node of its first vertex.
  const splits = new Map<number, Split[]>();
  const links = joinLineEnds(lines, first, coords, splits, connectTolerance);
  const graph = toGraph(lines, first, coords, splits, links);
  const parts = partsOf(graph);
  const features: Feature<LineString>[] = [];

  const partOf = (point: RoutePoint): number => parts[first[point.line]];

  /** The two nodes enclosing the point on its segment, each with its distance to the point. */
  const ends = (point: RoutePoint): [number, number][] => {
    const start = first[point.line] + point.segment;
    const chain = [{ fraction: 0, node: start }, ...(splits.get(start) ?? []), { fraction: 1, node: start + 1 }];
    const upper = Math.max(1, chain.findIndex((split) => split.fraction >= point.fraction));
    return [chain[upper - 1], chain[upper]].map(({ node }) => [node, metres(point.at, coords[node])]);
  };

  return {
    snap(to, part) {
      const line = nearestLine(lines, [to.longitude, to.latitude], (l) => part === undefined || part === parts[first[l]]);
      features[line] ??= lineString(lines[line].map((point) => [...point]));
      const nearest = nearestPointOnLine(features[line], [to.longitude, to.latitude]);
      const segment = Math.min(nearest.properties.segmentIndex, lines[line].length - 2);
      const [lng, lat] = nearest.geometry.coordinates;
      const a = lines[line][segment];
      const length = metres(a, lines[line][segment + 1]);
      return { line, segment, fraction: length === 0 ? 0 : Math.min(1, metres(a, [lng, lat]) / length), at: [lng, lat] };
    },
    partOf,
    path(from, to) {
      if (partOf(from) !== partOf(to)) throw new Error('The points lie on different parts of the route');
      if (from.line === to.line && from.segment === to.segment) return [from.at, to.at];
      const way: LngLat[] = [from.at];
      const add = (p: LngLat): void => {
        if (p[0] !== way[way.length - 1][0] || p[1] !== way[way.length - 1][1]) way.push(p);
      };
      shortestWay(graph, ends(from), ends(to)).forEach((node) => add(coords[node]));
      add(to.at);
      return way;
    },
  };
}

/** Returns the line nearest to `p` among those `accepted`, measured in a flat projection around `p`. */
function nearestLine(lines: readonly (readonly LngLat[])[], p: LngLat, accepted: (line: number) => boolean): number {
  let best = -1;
  let bestSquared = Infinity;
  lines.forEach((line, l) => {
    if (line.length < 2 || !accepted(l)) return;
    for (let s = 1; s < line.length; s += 1) {
      const squared = onSegment(p, line[s - 1], line[s]).squared;
      if (squared < bestSquared) [best, bestSquared] = [l, squared];
    }
  });
  if (best < 0) throw new Error('No line to snap to');
  return best;
}

/** Nearest point to `p` on segment a–b in a flat projection: its fraction and squared distance in degrees. */
function onSegment(p: LngLat, a: LngLat, b: LngLat): { fraction: number; squared: number } {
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
 */
function joinLineEnds(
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

/** The network as adjacency lists: the edges of node n are `offsets[n]` up to `offsets[n + 1]`. */
type Graph = { offsets: Int32Array; targets: Int32Array; weights: Float64Array };

/** Builds the graph from the segments of the lines, cut at their splits, and the links joining line ends. */
function toGraph(
  lines: readonly (readonly LngLat[])[],
  first: number[],
  coords: LngLat[],
  splits: Map<number, Split[]>,
  links: [number, number][],
): Graph {
  const edges = [...links];
  lines.forEach((line, l) => {
    for (let start = first[l]; start < first[l] + line.length - 1; start += 1) {
      const chain = [start, ...(splits.get(start) ?? []).map((split) => split.node), start + 1];
      chain.slice(1).forEach((node, i) => edges.push([chain[i], node]));
    }
  });
  const offsets = new Int32Array(coords.length + 1);
  for (const [a, b] of edges) [offsets[a + 1], offsets[b + 1]] = [offsets[a + 1] + 1, offsets[b + 1] + 1];
  for (let n = 0; n < coords.length; n += 1) offsets[n + 1] += offsets[n];
  const fill = offsets.slice(0, -1);
  const targets = new Int32Array(edges.length * 2);
  const weights = new Float64Array(edges.length * 2);
  for (const [a, b] of edges) {
    const weight = metres(coords[a], coords[b]);
    [targets[fill[a]], weights[fill[a]++]] = [b, weight];
    [targets[fill[b]], weights[fill[b]++]] = [a, weight];
  }
  return { offsets, targets, weights };
}

/** Returns the connected part of each node, numbered from 0. */
function partsOf({ offsets, targets }: Graph): Int32Array {
  const part = new Int32Array(offsets.length - 1).fill(-1);
  let parts = 0;
  for (let seed = 0; seed < part.length; seed += 1) {
    if (part[seed] >= 0) continue;
    const stack = [seed];
    part[seed] = parts;
    while (stack.length) {
      const node = stack.pop()!;
      for (let e = offsets[node]; e < offsets[node + 1]; e += 1) {
        if (part[targets[e]] >= 0) continue;
        part[targets[e]] = parts;
        stack.push(targets[e]);
      }
    }
    parts += 1;
  }
  return part;
}

/**
 * Dijkstra from several sources, each with its starting distance, to the nearest of several targets, each with a
 * remaining distance. Returns the nodes of the shortest way; empty if no target can be reached.
 */
function shortestWay({ offsets, targets, weights }: Graph, sources: [number, number][], goals: [number, number][]) {
  const dist = new Float64Array(offsets.length - 1).fill(Infinity);
  const previous = new Int32Array(dist.length).fill(-1);
  const heap = new MinHeap();
  for (const [node, d] of sources) if (d < dist[node]) heap.push(node, (dist[node] = d));
  const remaining = new Map(goals);
  let [best, last] = [Infinity, -1];
  while (heap.size > 0) {
    const d = heap.topKey;
    const node = heap.pop();
    if (d >= best) break;
    if (d > dist[node]) continue; // stale heap entry
    const rest = remaining.get(node);
    if (rest !== undefined && d + rest < best) [best, last] = [d + rest, node];
    for (let e = offsets[node]; e < offsets[node + 1]; e += 1) {
      const next = targets[e];
      if (d + weights[e] < dist[next]) {
        [dist[next], previous[next]] = [d + weights[e], node];
        heap.push(next, dist[next]);
      }
    }
  }
  const way: number[] = [];
  for (let node = last; node >= 0; node = previous[node]) way.push(node);
  return way.reverse();
}

/** A binary min-heap of nodes keyed by distance. */
class MinHeap {
  private readonly nodes: number[] = [];
  private readonly keys: number[] = [];

  /** Number of entries. */
  get size(): number {
    return this.nodes.length;
  }

  /** Adds a node with its key. */
  push(node: number, key: number): void {
    let i = this.nodes.length;
    this.nodes.push(node);
    this.keys.push(key);
    while (i > 0 && this.keys[(i - 1) >> 1] > key) i = this.swap(i, (i - 1) >> 1);
  }

  /** The smallest key. */
  get topKey(): number {
    return this.keys[0];
  }

  /** Removes and returns the node with the smallest key. */
  pop(): number {
    const top = this.nodes[0];
    const [node, key] = [this.nodes.pop()!, this.keys.pop()!];
    if (this.nodes.length > 0) {
      [this.nodes[0], this.keys[0]] = [node, key];
      for (let i = 0, child = 1; child < this.nodes.length; child = 2 * i + 1) {
        if (child + 1 < this.nodes.length && this.keys[child + 1] < this.keys[child]) child += 1;
        if (this.keys[child] >= this.keys[i]) break;
        i = this.swap(i, child);
      }
    }
    return top;
  }

  /** Swaps two entries and returns the second index. */
  private swap(i: number, j: number): number {
    [this.nodes[i], this.nodes[j]] = [this.nodes[j], this.nodes[i]];
    [this.keys[i], this.keys[j]] = [this.keys[j], this.keys[i]];
    return j;
  }
}
