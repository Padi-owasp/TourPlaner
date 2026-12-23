import { describe, expect, it } from 'vitest';
import { keepNeighbourLegs, withMovedSection, withReplacedSection, withSection, withSections, withoutSection } from '../../src/plan/legs';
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

  describe('withMovedSection', () => {
    const x = { ...section, routeId: 'x' };
    const y = { ...section, routeId: 'y' };
    const z = { ...section, routeId: 'z' };
    const plan: Plan = { start: a, stops: [], destination: b, legs: [{ from: 'a', to: 'b', sections: [x, y, z] }] };
    const ids = (moved: Plan) => moved.legs![0].sections.map((s) => s.routeId);

    it('moves a section in front of another', () => {
      expect(ids(withMovedSection(plan, { from: 'a', to: 'b', index: 2 }, 0))).toEqual(['z', 'x', 'y']);
      expect(ids(withMovedSection(plan, { from: 'a', to: 'b', index: 0 }, 3))).toEqual(['y', 'z', 'x']);
    });

    it('returns the same plan for a move to its own place', () => {
      expect(withMovedSection(plan, { from: 'a', to: 'b', index: 1 }, 1)).toBe(plan);
      expect(withMovedSection(plan, { from: 'a', to: 'b', index: 1 }, 2)).toBe(plan);
    });

    it('returns the same plan for an unknown section', () => {
      expect(withMovedSection(plan, { from: 'a', to: 'b', index: 5 }, 0)).toBe(plan);
      expect(withMovedSection(plan, { from: 'x', to: 'b', index: 0 }, 1)).toBe(plan);
    });
  });

  describe('withReplacedSection', () => {
    const x = { ...section, routeId: 'x' };
    const y = { ...section, routeId: 'y' };
    const z = { ...section, routeId: 'z' };
    const w = { ...section, routeId: 'w' };
    const plan: Plan = { start: a, stops: [], destination: b, legs: [{ from: 'a', to: 'b', sections: [x, y, z] }] };

    it('replaces only the section at the index', () => {
      const sections = withReplacedSection(plan, { from: 'a', to: 'b', index: 1 }, w).legs![0].sections;

      expect(sections).toEqual([x, w, z]);
      expect(sections[0]).toBe(x);
      expect(sections[2]).toBe(z);
    });

    it('returns the same plan for an unknown section ref', () => {
      expect(withReplacedSection(plan, { from: 'a', to: 'b', index: 5 }, w)).toBe(plan);
      expect(withReplacedSection(plan, { from: 'x', to: 'b', index: 0 }, w)).toBe(plan);
    });
  });

  describe('withSections', () => {
    const other: Section = { ...section, routeId: 'relation/2' };
    const plan: Plan = {
      start: a,
      stops: [b],
      destination: c,
      legs: [
        { from: 'a', to: 'b', sections: [section] },
        { from: 'b', to: 'c', sections: [section] },
      ],
    };

    it('sets the sections of a leg', () => {
      const legs = withSections(plan, 'a', 'b', [other, section]).legs!;

      expect(legs[0]).toEqual({ from: 'a', to: 'b', sections: [other, section] });
      expect(legs[1]).toBe(plan.legs![1]);
    });

    it('returns the same plan for an unknown leg or the same sections', () => {
      expect(withSections(plan, 'a', 'c', [other])).toBe(plan);
      expect(withSections(plan, 'a', 'b', plan.legs![0].sections)).toBe(plan);
    });
  });
});
