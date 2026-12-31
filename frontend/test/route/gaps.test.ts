import { describe, expect, it } from 'vitest';
import type { Plan } from '../../src/plan/plan';
import type { LngLat, Section } from '../../src/plan/section';
import { pendingWaypoint } from '../../src/plan/waypoint';
import { fillOf, gapsOf, joinsOf } from '../../src/route/gaps';
import { at, metres, position } from './geometry';

const start = pendingWaypoint(position(0, 0));
const stop = pendingWaypoint(position(1000, 0));
const destination = pendingWaypoint(position(2000, 0));
const section = (...line: LngLat[]): Section => ({ routeId: 'relation/1', name: 'Aare', level: 'national', line });
const direct = (...sections: Section[]): Plan => ({
  start,
  stops: [],
  destination,
  ...(sections.length > 0 && { legs: [{ from: start.id, to: destination.id, sections }] }),
});
/** The ends of the gaps as metres east of the start. */
const stretches = (plan: Plan) =>
  gapsOf(plan).map((gap) => [gap.start, gap.end].map((end) => Math.round(metres(at(0, 0), end))));

describe('gapsOf', () => {
  it('is one gap from waypoint to waypoint without sections', () => {
    const plan: Plan = { start, stops: [stop], destination };

    expect(stretches(plan)).toEqual([[0, 1000], [1000, 2000]]);
    expect(gapsOf(plan).map(({ from, to }) => [from, to])).toEqual([[start.id, stop.id], [stop.id, destination.id]]);
  });

  it('finds the gaps before, between and after sections', () => {
    const plan = direct(section(at(100, 0), at(500, 0)), section(at(700, 0), at(1800, 0)));

    expect(stretches(plan)).toEqual([[0, 100], [500, 700], [1800, 2000]]);
  });

  it('has no gap where sections meet within 20 m', () => {
    const plan = direct(section(at(0, 0), at(500, 0)), section(at(515, 0), at(2000, 0)));

    expect(gapsOf(plan)).toEqual([]);
    expect(joinsOf(plan).map((line) => line.map((point) => Math.round(metres(at(0, 0), point))))).toEqual([[500, 515]]);
  });

  it('has no gap between waypoints at the same place', () => {
    const back = pendingWaypoint(start.position);

    expect(gapsOf({ start, stops: [], destination: back })).toEqual([]);
    expect(joinsOf({ start, stops: [], destination: back })).toEqual([]);
  });

  it('has no gap with fewer than two waypoints', () => {
    expect(gapsOf({ stops: [] })).toEqual([]);
    expect(gapsOf({ start, stops: [] })).toEqual([]);
  });

  it('rounds the ends to 5 decimals', () => {
    const exact = pendingWaypoint({ latitude: 46.123456789, longitude: 7.987654321 });

    expect(gapsOf({ start: exact, stops: [], destination })[0].start).toEqual([7.98765, 46.12346]);
  });
});

describe('fillOf', () => {
  const plan = direct();
  const [gap] = gapsOf(plan);
  const fill: LngLat[] = [gap.start, at(1000, 300), gap.end];

  it('finds the fill of a gap', () => {
    expect(fillOf({ ...plan, fills: [[at(5, 5), at(900, 9)], fill] }, gap)).toBe(fill);
  });

  it('finds nothing for a gap without a fill', () => {
    expect(fillOf(plan, gap)).toBeUndefined();
  });

  it('does not use a fill in the other direction', () => {
    expect(fillOf({ ...plan, fills: [fill.toReversed()] }, gap)).toBeUndefined();
  });
});
