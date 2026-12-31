import { describe, expect, it } from 'vitest';
import type { LngLat } from '../../src/plan/section';
import { createRouteNetwork } from '../../src/route/routeNetwork';
import { at, length, metres, position } from './geometry';

describe('routeNetwork', () => {
  it('snaps to the nearest line', () => {
    const network = createRouteNetwork([
      [at(0, 0), at(500, 0), at(1000, 0)],
      [at(0, 100), at(1000, 100)],
    ]);

    const point = network.snap(position(700, 30));

    expect(point.line).toBe(0);
    expect(point.segment).toBe(1);
    expect(point.fraction).toBeCloseTo(0.4, 2);
    expect(metres(point.at, at(700, 0))).toBeLessThan(0.5);
  });

  it('connects line ends closer than 20 m', () => {
    const network = createRouteNetwork([
      [at(0, 0), at(500, 0)],
      [at(510, 0), at(1000, 0)],
    ]);
    const from = network.snap(position(100, 0));
    const to = network.snap(position(900, 0));

    expect(network.partOf(from)).toBe(network.partOf(to));
    expect(length(network.path(from, to))).toBeCloseTo(800, 0);
  });

  it('does not connect ends 30 m apart', () => {
    const network = createRouteNetwork([
      [at(0, 0), at(500, 0)],
      [at(530, 0), at(1000, 0)],
    ]);
    const from = network.snap(position(100, 0));
    const to = network.snap(position(900, 0));

    expect(network.partOf(from)).not.toBe(network.partOf(to));
    expect(() => network.path(from, to)).toThrow();
  });

  it('connects an end to the middle of a segment', () => {
    const network = createRouteNetwork([
      [at(-200, 0), at(200, 0)],
      [at(0, 10), at(0, 500)],
    ]);
    const from = network.snap(position(-100, 0));
    const to = network.snap(position(0, 400));

    expect(length(network.path(from, to))).toBeCloseTo(500, 0);
  });

  it('finds the shortest way through a branch', () => {
    const network = createRouteNetwork([
      [at(-500, 0), at(0, 0)],
      [at(0, 0), at(500, 0), at(1000, 0)],
      [at(0, 0), at(0, 300), at(1000, 300), at(1000, 0)],
      [at(1000, 0), at(1500, 0)],
    ]);
    const from = network.snap(position(-250, 0));
    const to = network.snap(position(1250, 0));

    expect(length(network.path(from, to))).toBeCloseTo(1500, 0);
  });

  it('returns the way from start to end also when the end lies before the start', () => {
    const network = createRouteNetwork([[at(0, 0), at(500, 0), at(1000, 0)]]);
    const from = network.snap(position(800, 0));
    const to = network.snap(position(200, 0));

    const path = network.path(from, to);

    expect(path[0]).toEqual(from.at);
    expect(path.at(-1)).toEqual(to.at);
    expect(length(path)).toBeCloseTo(600, 0);
  });

  it('path on one segment is the piece between the points', () => {
    const network = createRouteNetwork([[at(0, 0), at(1000, 0)]]);
    const from = network.snap(position(200, 0));
    const to = network.snap(position(700, 0));

    expect(network.path(from, to)).toEqual([from.at, to.at]);
  });

  it('snap restricted to a part', () => {
    const network = createRouteNetwork([
      [at(0, 0), at(1000, 0)],
      [at(0, 500), at(1000, 500)],
    ]);
    const other = network.partOf(network.snap(position(500, 500)));

    const point = network.snap(position(300, 10), other);

    expect(point.line).toBe(1);
    expect(metres(point.at, at(300, 500))).toBeLessThan(0.5);
  });

  it('snaps and finds a way on a long route in well under 100 ms', () => {
    const lines = snake(100, 35, 20);
    const network = createRouteNetwork(lines);

    const started = performance.now();
    const from = network.snap(position(0, 0));
    const path = network.path(from, network.snap(position(0, 99 * 100)));
    const elapsed = performance.now() - started;

    console.info(`snap and path on ${lines.flat().length} points: ${elapsed.toFixed(1)} ms`);
    expect(path.length).toBeGreaterThan(60_000);
    expect(elapsed).toBeLessThan(100);
  });

  it('snaps on a very long line in well under 100 ms', () => {
    const network = createRouteNetwork([Array.from({ length: 100_000 }, (_, i) => at(i * 20, (i % 2) * 5))]);
    const started = performance.now();

    const point = network.snap(position(1_000_000, 0));

    expect(performance.now() - started).toBeLessThan(100);
    expect(point.segment).toBeGreaterThan(49_990);
  });

  it('snaps onto the straight line of a segment many kilometres long', () => {
    const network = createRouteNetwork([[at(0, 0), at(40_000, 0)]]);

    expect(metres(network.snap(position(20_000, 0)).at, at(20_000, 0))).toBeLessThan(0.5);
  });

  it('measures distances along the route', () => {
    const network = createRouteNetwork([
      [at(0, 0), at(500, 0), at(500, 300)],
      [at(500, 0), at(1000, 0)],
      [at(0, 500), at(1000, 500)],
    ]);
    const distanceTo = network.distancesFrom(network.snap(position(100, 0)));

    expect(distanceTo(network.snap(position(200, 0)))).toBeCloseTo(100, 0);
    expect(distanceTo(network.snap(position(500, 200)))).toBeCloseTo(600, 0);
    expect(distanceTo(network.snap(position(900, 0)))).toBeCloseTo(800, 0);
    expect(distanceTo(network.snap(position(500, 500)))).toBe(Infinity);
  });
});

/** Rows of lines with points 10 m apart, joined at alternate ends into one long way. */
function snake(rows: number, linesPerRow: number, pointsPerLine: number): LngLat[][] {
  const lineLength = (pointsPerLine - 1) * 10;
  const rowLength = linesPerRow * lineLength;
  const lines: LngLat[][] = [];
  for (let row = 0; row < rows; row += 1) {
    const x = (s: number): number => (row % 2 === 0 ? s : rowLength - s);
    for (let i = 0; i < linesPerRow; i += 1) {
      lines.push(Array.from({ length: pointsPerLine }, (_, p) => at(x(i * lineLength + p * 10), row * 100)));
    }
    if (row < rows - 1) lines.push([at(x(rowLength), row * 100), at(x(rowLength), (row + 1) * 100)]);
  }
  return lines;
}
