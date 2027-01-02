import { describe, expect, it } from 'vitest';
import type { GapFill, Plan } from '../../src/plan/plan';
import type { LngLat, Section } from '../../src/plan/section';
import { pendingWaypoint } from '../../src/plan/waypoint';
import { gapsOf } from '../../src/route/gaps';
import { legDistances, lengthOf, sumOf, type Distance } from '../../src/route/tourDistance';
import { at, length, position } from './geometry';

const start = pendingWaypoint(position(0, 0));
const stop = pendingWaypoint(position(1000, 0));
const destination = pendingWaypoint(position(2000, 0));
const section = (...line: LngLat[]): Section => ({ routeId: 'relation/1', name: 'Aare', level: 'national', line });
const direct = (...sections: Section[]): Plan => ({
  start,
  stops: [],
  destination,
  legs: [{ from: start.id, to: destination.id, sections }],
});
/** A way over the plan's gap at `index`, with `via` between its ends. */
const fillFor = (plan: Plan, index: number, ...via: LngLat[]): GapFill => {
  const gap = gapsOf(plan)[index]!;
  return [gap.start, ...via, gap.end];
};
/** The distances in whole metres. */
const inMetres = ({ official, calculated, unrouted }: Distance): Distance => ({
  official: Math.round(official),
  calculated: Math.round(calculated),
  unrouted: Math.round(unrouted),
});

describe('legDistances', () => {
  it('measures a leg without sections as unrouted', () => {
    const [leg] = legDistances({ start, stops: [], destination: stop });

    expect(inMetres(leg!)).toEqual({ official: 0, calculated: 0, unrouted: 1000 });
  });

  it('measures a filled gap along its way', () => {
    const plan: Plan = { start, stops: [], destination };
    const fill = fillFor(plan, 0, at(1000, 800));

    const [leg] = legDistances({ ...plan, fills: [fill] });

    expect(leg!.calculated).toBeCloseTo(length(fill), 3);
    expect(leg!.calculated).toBeGreaterThan(2500);
    expect(leg).toMatchObject({ official: 0, unrouted: 0 });
  });

  it('adds up sections, ways and open gaps', () => {
    const plan = direct(section(at(100, 0), at(500, 0)), section(at(700, 0), at(1800, 0)));

    const [leg] = legDistances({ ...plan, fills: [fillFor(plan, 0)] });

    expect(inMetres(leg!)).toEqual({ official: 1500, calculated: 100, unrouted: 400 });
  });

  it('counts a stretch of up to 20 m as official', () => {
    const [leg] = legDistances(direct(section(at(0, 0), at(500, 0)), section(at(515, 0), at(2000, 0))));

    expect(inMetres(leg!)).toEqual({ official: 2000, calculated: 0, unrouted: 0 });
  });

  it('gives one entry per leg in tour order', () => {
    const plan: Plan = {
      start,
      stops: [stop],
      destination,
      legs: [{ from: start.id, to: stop.id, sections: [section(at(0, 0), at(1000, 0))] }],
    };

    const legs = legDistances(plan);

    expect(legs.map(({ from, to }) => [from, to])).toEqual([[start.id, stop.id], [stop.id, destination.id]]);
    expect(inMetres(sumOf(legs))).toEqual({ official: 1000, calculated: 0, unrouted: 1000 });
    expect(Math.round(lengthOf(sumOf(legs)))).toBe(2000);
  });

  it('has no legs with fewer than two waypoints', () => {
    expect(legDistances({ stops: [] })).toEqual([]);
    expect(legDistances({ start, stops: [] })).toEqual([]);
    expect(sumOf([])).toEqual({ official: 0, calculated: 0, unrouted: 0 });
  });
});
