import { describe, expect, it } from 'vitest';
import { withJoinedLeg, withReversedLegs, withSplitLeg } from '../../src/plan/legChanges';
import type { Leg, Plan } from '../../src/plan/plan';
import type { LngLat, Section } from '../../src/plan/section';
import { reversedSection } from '../../src/plan/sectionCut';
import type { Waypoint } from '../../src/plan/waypoint';

const waypoint = (id: string, latitude = 47, longitude = 8): Waypoint => ({
  id,
  position: { latitude, longitude },
  name: id,
  nameSource: 'rider',
});
const section = (routeId: string, line: LngLat[]): Section => ({ routeId, name: routeId, level: 'national', line });
const s1 = section('relation/1', [[7, 46], [7.5, 46]]);
const s2 = section('relation/2', [[8, 47], [8.1, 47], [8.2, 47]]);
const s3 = section('relation/3', [[9, 46], [9.5, 46]]);
const x = section('relation/10', [[1, 1], [2, 2]]);
const y = section('relation/11', [[3, 3], [4, 4]]);
const [a, c, d] = [waypoint('a'), waypoint('c'), waypoint('d')] as [Waypoint, Waypoint, Waypoint];
const b = waypoint('b', 47.01, 8.1);
const leg = (from: string, to: string, ...sections: Section[]): Leg => ({ from, to, sections });

describe('withSplitLeg', () => {
  it('splits the leg at an added stop', () => {
    const plan: Plan = { start: a, stops: [b, c], destination: d, legs: [leg('a', 'c', s1, s2, s3), leg('c', 'd', x)] };

    expect(withSplitLeg(plan, 'b').legs).toEqual([
      leg('a', 'b', s1, { ...s2, line: [[8, 47], [8.1, 47]] }),
      leg('b', 'c', { ...s2, line: [[8.1, 47], [8.2, 47]] }, s3),
      leg('c', 'd', x),
    ]);
  });

  it('leaves a plan without that leg as it is', () => {
    const plan: Plan = { start: a, stops: [b, c], destination: d, legs: [leg('c', 'd', x)] };

    expect(withSplitLeg(plan, 'b')).toBe(plan);
    expect(withSplitLeg({ start: a, stops: [b] }, 'b')).toEqual({ start: a, stops: [b] });
  });
});

describe('withJoinedLeg', () => {
  it('keeps the leg order when joining', () => {
    const plan: Plan = { start: a, stops: [b, c], destination: d, legs: [leg('a', 'b', x), leg('b', 'c', y), leg('c', 'd', s1)] };

    expect(withJoinedLeg(plan, 'b').legs).toEqual([leg('a', 'c', x, y), leg('c', 'd', s1)]);
  });

  it('joins the legs of a removed stop', () => {
    const plan: Plan = { start: a, stops: [b], destination: c, legs: [leg('a', 'b', x), leg('b', 'c', y)] };

    expect(withJoinedLeg(plan, 'b').legs).toEqual([leg('a', 'c', x, y)]);
  });

  it('joins when only one leg has sections', () => {
    const plan: Plan = { start: a, stops: [b], destination: c, legs: [leg('b', 'c', y)] };

    expect(withJoinedLeg(plan, 'b').legs).toEqual([leg('a', 'c', y)]);
  });

  it('leaves a plan without sections at the waypoint as it is', () => {
    const plan: Plan = { start: a, stops: [b], destination: c, legs: [leg('a', 'c', x)] };

    expect(withJoinedLeg(plan, 'b')).toBe(plan);
  });

  it('does not join at an end', () => {
    const plan: Plan = { start: a, stops: [b], destination: c, legs: [leg('a', 'b', x)] };

    expect(withJoinedLeg(plan, 'a')).toBe(plan);
    expect(withJoinedLeg(plan, 'c')).toBe(plan);
  });
});

describe('withReversedLegs', () => {
  it('reverses legs of swapped neighbours', () => {
    const plan: Plan = { start: b, stops: [], destination: a, legs: [leg('a', 'b', x, y)] };

    expect(withReversedLegs(plan).legs).toEqual([leg('b', 'a', reversedSection(y), reversedSection(x))]);
  });

  it('keeps other legs as they are', () => {
    const kept = leg('c', 'd', s1);
    const plan: Plan = { start: b, stops: [a, c], destination: d, legs: [leg('a', 'b', x), kept] };

    expect(withReversedLegs(plan).legs![1]).toBe(kept);
  });

  it('returns the same plan without such a leg', () => {
    const plan: Plan = { start: a, stops: [], destination: b, legs: [leg('a', 'b', x)] };

    expect(withReversedLegs(plan)).toBe(plan);
    expect(withReversedLegs({ start: a, stops: [] })).toEqual({ start: a, stops: [] });
  });
});
