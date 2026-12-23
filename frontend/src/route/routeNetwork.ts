import { lineString } from '@turf/helpers';
import nearestPointOnLine from '@turf/nearest-point-on-line';
import type { LngLat } from '../plan/section';
import type { Position } from '../plan/waypoint';
import { MinHeap } from './minHeap';
import { joinLineEnds, metres, onSegment, type Split } from './segmentGrid';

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
  /** Returns a function measuring the shortest way along the route from `from` in metres; infinite to another part. */
  distancesFrom(from: RoutePoint): (to: RoutePoint) => number;
}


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
      const { line, segment } = nearestSegment(lines, [to.longitude, to.latitude], (l) => part === undefined || part === parts[first[l]]);
      const [a, b] = [lines[line][segment], lines[line][segment + 1]];
      const nearest = nearestPointOnLine(lineString([[...a], [...b]]), [to.longitude, to.latitude]);
      const [lng, lat] = nearest.geometry.coordinates;
      const length = metres(a, b);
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
    distancesFrom(from) {
      const { dist } = explore(graph, ends(from), []);
      return (to) =>
        from.line === to.line && from.segment === to.segment
          ? metres(from.at, to.at)
          : Math.min(...ends(to).map(([node, rest]) => dist[node] + rest));
    },
  };
}

/** Returns the segment nearest to `p` among the lines `accepted`, measured in a flat projection around `p`. */
function nearestSegment(
  lines: readonly (readonly LngLat[])[],
  p: LngLat,
  accepted: (line: number) => boolean,
): { line: number; segment: number } {
  let best = { line: -1, segment: -1 };
  let bestSquared = Infinity;
  lines.forEach((line, l) => {
    if (line.length < 2 || !accepted(l)) return;
    for (let s = 1; s < line.length; s += 1) {
      const squared = onSegment(p, line[s - 1], line[s]).squared;
      if (squared < bestSquared) [best, bestSquared] = [{ line: l, segment: s - 1 }, squared];
    }
  });
  if (best.line < 0) throw new Error('No line to snap to');
  return best;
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
function shortestWay(graph: Graph, sources: [number, number][], goals: [number, number][]): number[] {
  const { previous, last } = explore(graph, sources, goals);
  const way: number[] = [];
  for (let node = last; node >= 0; node = previous[node]) way.push(node);
  return way.reverse();
}

/**
 * The search behind {@link shortestWay}: the distance of each node reached and the node before it, and the last node
 * of the shortest way to a goal. Without goals every reachable node is measured.
 */
function explore({ offsets, targets, weights }: Graph, sources: [number, number][], goals: [number, number][]) {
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
  return { dist, previous, last };
}
