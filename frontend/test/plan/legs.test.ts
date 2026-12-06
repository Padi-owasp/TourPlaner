import { describe, expect, it } from 'vitest';
import { keepNeighbourLegs, withSection, withoutSection } from '../../src/plan/legs';
import type { Plan } from '../../src/plan/plan';
import type { Section } from '../../src/plan/section';
import type { Waypoint } from '../../src/plan/waypoint';

const waypoint = (id: string): Waypoint => ({
  id,
  position: { latitude: 47, longitude: 8 },
  name: id,
  nameSource: 'rider',
});
const section: Section = {
  routeId: 'relation/1',
  name: 'Aare Route',
  level: 'national',
  line: [
    [8, 47],
    [8.1, 47.1],
  ],
};
const a = waypoint('a');
const b = waypoint('b');
const c = waypoint('c');

describe('legs', () => {
  it('keeps legs of neighbours', () => {
    const plan: Plan = { start: a, stops: [b], destination: c, legs: [{ from: 'a', to: 'b', sections: [section] }] };

    expect(keepNeighbourLegs(plan).legs).toEqual([{ from: 'a', to: 'b', sections: [section] }]);
  });

  it('drops a leg when a stop comes between its waypoints', () => {
    const plan: Plan = { start: a, stops: [c, b], legs: [{ from: 'a', to: 'b', sections: [section] }] };

    expect(keepNeighbourLegs(plan).legs).toBeUndefined();
  });

  it('drops a reversed leg', () => {
    const plan: Plan = { start: a, stops: [], destination: b, legs: [{ from: 'b', to: 'a', sections: [section] }] };

    expect(keepNeighbourLegs(plan).legs).toBeUndefined();
  });

  it('returns the same plan when nothing is dropped', () => {
    const plan: Plan = { start: a, stops: [], destination: b, legs: [{ from: 'a', to: 'b', sections: [section] }] };

    expect(keepNeighbourLegs(plan)).toBe(plan);
    expect(keepNeighbourLegs({ stops: [] })).toEqual({ stops: [] });
  });

  it('appends sections to a leg', () => {
    const plan = withSection(withSection({ start: a, stops: [], destination: b }, 'a', 'b', section), 'a', 'b', section);

    expect(plan.legs).toEqual([{ from: 'a', to: 'b', sections: [section, section] }]);
  });

  it('removes only the section at the index', () => {
    const twin: Section = { ...section };
    const other: Section = { ...section, routeId: 'relation/2' };
    const plan: Plan = { start: a, stops: [], destination: b, legs: [{ from: 'a', to: 'b', sections: [section, twin, other] }] };

    const sections = withoutSection(plan, { from: 'a', to: 'b', index: 1 }).legs![0].sections;

    expect(sections).toHaveLength(2);
    expect(sections[0]).toBe(section);
    expect(sections[1]).toBe(other);
  });

  it('returns the same plan for an unknown section', () => {
    const plan: Plan = { start: a, stops: [], destination: b, legs: [{ from: 'a', to: 'b', sections: [section] }] };

    expect(withoutSection(plan, { from: 'a', to: 'b', index: 5 })).toBe(plan);
    expect(withoutSection(plan, { from: 'x', to: 'b', index: 0 })).toBe(plan);
  });
});
