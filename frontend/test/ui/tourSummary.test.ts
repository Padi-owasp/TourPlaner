import { beforeEach, describe, expect, it } from 'vitest';
import type { Plan } from '../../src/plan/plan';
import { pendingWaypoint } from '../../src/plan/waypoint';
import { gapsOf } from '../../src/route/gaps';
import { createTourSummary } from '../../src/ui/tourSummary';
import { at, position } from '../route/geometry';

const start = pendingWaypoint(position(0, 0));
const destination = pendingWaypoint(position(40_000, 0));
const open: Plan = { start, stops: [], destination };
/** The tour with an official route from `from` to `to` metres east of the start. */
const withSection = (from: number, to: number): Plan => ({
  ...open,
  legs: [
    {
      from: start.id,
      to: destination.id,
      sections: [{ routeId: 'relation/1', name: 'Aare', level: 'national', line: [at(from, 0), at(to, 0)] }],
    },
  ],
});
/** The plan with a straight way over its first `count` gaps. */
const filled = (plan: Plan, count: number): Plan => ({
  ...plan,
  fills: gapsOf(plan).slice(0, count).map((gap) => [gap.start, gap.end]),
});

describe('tourSummary', () => {
  let summary: ReturnType<typeof createTourSummary>;
  const rows = () =>
    [...summary.element.querySelectorAll('dt')].map((term) => [term.textContent, term.nextElementSibling!.textContent]);

  beforeEach(() => {
    summary = createTourSummary();
  });

  it('is hidden with fewer than two waypoints', () => {
    summary.show({ start, stops: [] });
    expect(summary.element.hidden).toBe(true);

    summary.show(open);
    expect(summary.element.hidden).toBe(false);

    summary.show({ stops: [], destination });
    expect(summary.element.hidden).toBe(true);
  });

  it('shows total and shares', () => {
    summary.show(filled(withSection(10_000, 40_000), 1));

    expect(rows()).toEqual([
      ['Total', '40 km'],
      ['Official routes', '30 km · 75 %'],
      ['Calculated ways', '10 km · 25 %'],
    ]);
  });

  it('says at least while a gap has no way', () => {
    summary.show(filled(withSection(10_000, 30_000), 1));

    expect(rows()).toEqual([
      ['Total', 'at least 40 km'],
      ['Official routes', '20 km · 50 %'],
      ['Calculated ways', '10 km · 25 %'],
      ['Not routed yet', '10 km · 25 %'],
    ]);
  });

  it('leaves out kinds the tour does not have', () => {
    summary.show(withSection(0, 40_000));

    expect(rows()).toEqual([
      ['Total', '40 km'],
      ['Official routes', '40 km · 100 %'],
    ]);
  });

  it('shows official routes with 0 km', () => {
    summary.show(filled(open, 1));

    expect(rows()).toEqual([
      ['Total', '40 km'],
      ['Official routes', '0 km · 0 %'],
      ['Calculated ways', '40 km · 100 %'],
    ]);
  });

  it('shows no percentages for a tour without length', () => {
    summary.show({ start, stops: [], destination: pendingWaypoint(start.position) });

    expect(rows()).toEqual([
      ['Total', '0 km'],
      ['Official routes', '0 km'],
    ]);
  });
});
