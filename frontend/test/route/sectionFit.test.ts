import { describe, expect, it } from 'vitest';
import type { LngLat, Section } from '../../src/plan/section';
import type { RouteData } from '../../src/route/routeData';
import { sectionOn } from '../../src/route/routeSection';
import { fitLeg } from '../../src/route/sectionFit';
import { at, length, metres, position } from './geometry';

const route = (id: string, ...lines: LngLat[][]): RouteData => ({ id, name: id, level: 'national', lines });
const routeA = route('A', [at(0, 0), at(1000, 0)]);
const routeB = route('B', [at(600, -500), at(600, 500)]);
const far = position(500, 1000);

/** A straight section of the route between two points. */
const on = (data: RouteData, from: LngLat, to: LngLat): Section => sectionOn(data, [from, to]);
const onA = (from: number, to: number): Section => on(routeA, at(from, 0), at(to, 0));
const b = on(routeB, at(600, 100), at(600, 500));

const start = (section: Section): LngLat => section.line[0];
const end = (section: Section): LngLat => section.line.at(-1)!;
const fit = (sections: readonly Section[], routes: RouteData[], from = far, to = far): readonly Section[] =>
  fitLeg(sections, new Map(routes.map((data) => [data.id, data])), from, to);
const expectNear = (actual: LngLat, expected: LngLat, tolerance = 5): void =>
  expect(metres(actual, expected)).toBeLessThan(tolerance);

describe('fitLeg', () => {
  it('meets where the routes cross', () => {
    const [first, second] = fit([onA(100, 500), b], [routeA, routeB]);

    expectNear(start(first), at(100, 0), 1);
    expectNear(end(first), at(600, 0));
    expectNear(start(second), at(600, 0));
    expectNear(end(second), at(600, 500), 1);
  });

  it('shortens a section running past the crossing', () => {
    const [first] = fit([onA(100, 700), b], [routeA, routeB]);

    expectNear(end(first), at(600, 0));
  });

  it('leaves sections apart that do not meet within reach', () => {
    const sections = [onA(100, 300), b];

    expect(fit(sections, [routeA, routeB])).toBe(sections);
  });

  it('meets on parallel routes near the current ends', () => {
    const routeC = route('C', [at(400, 15), at(1000, 15)]);
    const sections = [onA(100, 500), on(routeC, at(600, 15), at(900, 15))];

    const [first, second] = fit(sections, [routeA, routeC]);

    expect(metres(end(first), start(second))).toBeLessThanOrEqual(20);
    expect(end(first)[0]).toBeGreaterThan(at(400, 0)[0]);
    expect(end(first)[0]).toBeLessThan(at(605, 0)[0]);
    expect(fit(sections, [routeA, routeC])).toEqual([first, second]);
  });

  it('meets sections of the same route', () => {
    const [first, second] = fit([onA(100, 500), onA(650, 900)], [routeA]);

    expectNear(end(first), start(second), 1);
    expect(end(first)[0]).toBeGreaterThan(at(499, 0)[0]);
    expect(end(first)[0]).toBeLessThan(at(651, 0)[0]);
  });

  it('meets on a straight many kilometres long', () => {
    const straight = route('L', [at(0, 0), at(40_000, 0)]);

    const [first, second] = fit([on(straight, at(0, 0), at(19_950, 0)), on(straight, at(20_050, 0), at(40_000, 0))], [straight]);

    expectNear(end(first), start(second), 1);
  });

  it('cuts overlapping sections of the same route at the end of the first', () => {
    const [first, second] = fit([onA(100, 700), onA(550, 900)], [routeA]);

    expectNear(end(first), at(700, 0), 1);
    expectNear(start(second), at(700, 0), 1);
  });

  it('fits a single section to both waypoints', () => {
    const [only] = fit([onA(100, 900)], [routeA], position(50, 10), position(950, -10));

    expectNear(start(only), at(50, 0));
    expectNear(end(only), at(950, 0));
  });

  it('touches the start waypoint', () => {
    const [section] = fit([onA(100, 500)], [routeA], position(50, 10));

    expectNear(start(section), at(50, 0));
    expectNear(end(section), at(500, 0), 1);
  });

  it('touches the end waypoint', () => {
    const [section] = fit([onA(100, 500)], [routeA], far, position(550, 10));

    expectNear(start(section), at(100, 0), 1);
    expectNear(end(section), at(550, 0));
  });

  it('leaves the ends alone when the route passes the waypoints too far away', () => {
    const sections = [onA(100, 500)];

    expect(fit(sections, [routeA], position(50, 40), position(550, 40))).toBe(sections);
  });

  it('never turns a section around', () => {
    const behind = route('B2', [at(300, -500), at(300, 500)]);

    const sections = [onA(400, 450), on(behind, at(300, 100), at(300, 500))];

    expect(fit(sections, [routeA, behind])).toBe(sections);
  });

  it('does not move the end past the moved start', () => {
    const crossing = route('B3', [at(220, -500), at(220, 500)]);
    const next = on(crossing, at(220, 100), at(220, 500));

    const [first, second] = fit([onA(200, 300), next], [routeA, crossing], position(280, 10));

    expectNear(start(first), at(280, 0));
    expectNear(end(first), at(300, 0), 1);
    expect(second).toBe(next);
  });

  it('leaves both ends alone when only one of them could move', () => {
    const bend = route('C', [at(300, -300), at(300, 25), at(1500, 25)]);
    const sections = [onA(400, 450), on(bend, at(450, 25), at(1500, 25))];

    expect(fit(sections, [routeA, bend])).toBe(sections);
  });

  it('stays on its own strand where the route runs on two parallel ones', () => {
    const strands = route(
      'S',
      [at(0, 0), at(5000, 0)],
      [at(0, 12), at(5000, 12)],
      [at(0, 0), at(0, 12)],
      [at(5000, 0), at(5000, 12)],
    );
    const north = route('N', [at(2600, 2), at(2600, 500)]);
    const sections = [on(strands, at(2000, 0), at(2500, 0)), on(north, at(2600, 100), at(2600, 500))];

    const [first] = fit(sections, [strands, north]);

    expectNear(end(first), at(2600, 0));
    expect(length(first.line)).toBeLessThan(620);
  });

  it('never sends a section around the other side of a ring', () => {
    const ring = route('R', [at(0, 0), at(300, 0), at(300, 200)], [at(300, 200), at(0, 200), at(0, 0)]);
    const crossing = route('X', [at(150, 100), at(150, 600)]);
    const sections = [
      sectionOn(ring, [at(0, 0), at(300, 0), at(300, 150)]),
      on(crossing, at(150, 250), at(150, 600)),
    ];

    expect(fit(sections, [ring, crossing])).toBe(sections);
  });

  it('moves the start backwards and the end closer together', () => {
    const crossing = route('B4', [at(120, -500), at(120, 500)]);

    const [first] = fit([onA(100, 300), on(crossing, at(120, 100), at(120, 500))], [routeA, crossing], position(50, 10));

    expectNear(start(first), at(50, 0));
    expectNear(end(first), at(120, 0));
  });

  it('moves an end that becomes free once the other end has moved', () => {
    const crossing = route('B5', [at(300, -500), at(300, 500)]);
    const sections = [onA(400, 450), on(crossing, at(300, 100), at(300, 500))];

    const [first] = fit(sections, [routeA, crossing], position(250, 10));

    expectNear(start(first), at(250, 0));
    expectNear(end(first), at(300, 0));
  });

  it('returns the same sections when they already meet', () => {
    const fitted = fit([onA(100, 500), b], [routeA, routeB]);

    expect(fit(fitted, [routeA, routeB])).toBe(fitted);
  });

  it('joins only neighbours', () => {
    const distant = route('D', [at(0, 5000), at(1000, 5000)]);
    const sections = [onA(100, 500), on(distant, at(100, 5000), at(900, 5000)), b];

    expect(fit(sections, [routeA, routeB, distant])).toBe(sections);
  });

  it('keeps sections without a loaded route', () => {
    const sections = [onA(100, 500), b];

    expect(fit(sections, [routeA])).toBe(sections);
    expect(fit(sections, [routeA, route('B')])).toBe(sections);
  });

  it('keeps a section that no longer lies on its route', () => {
    const moved = route('A', [at(0, 100), at(1000, 100)]);
    const sections = [onA(100, 500), b];

    expect(fit(sections, [moved, routeB])[0]).toBe(sections[0]);
  });

  it("stays on the section's piece of the route", () => {
    const pieces = route('D', [at(0, 0), at(500, 0)], [at(590, 300), at(590, -300)]);
    const sections = [on(pieces, at(100, 0), at(450, 0)), b];

    expect(fit(sections, [pieces, routeB])).toBe(sections);
  });

  it('keeps unchanged sections as they are', () => {
    const distant = route('D', [at(0, 5000), at(1000, 5000)]);
    const third = on(distant, at(100, 5000), at(900, 5000));

    const fitted = fit([onA(100, 500), b, third], [routeA, routeB, distant]);

    expectNear(end(fitted[0]), at(600, 0));
    expect(fitted[2]).toBe(third);
  });
});
