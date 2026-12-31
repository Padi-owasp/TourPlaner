import { describe, expect, it } from 'vitest';
import type { Plan } from '../../src/plan/plan';
import { parsePlan, readPlan, serializePlan } from '../../src/plan/planFormat';
import type { Section } from '../../src/plan/section';
import type { Waypoint } from '../../src/plan/waypoint';

const zurich: Waypoint = {
  id: 'a-1',
  position: { latitude: 47.37, longitude: 8.54 },
  name: 'Zürich',
  nameSource: 'search',
  place: { name: 'Zürich', type: 'City', area: 'Switzerland', latitude: 47.37, longitude: 8.54 },
};
const thun: Waypoint = { id: 'a-2', position: { latitude: 46.76, longitude: 7.63 }, name: 'near Thun', nameSource: 'lookup' };
const home: Waypoint = { id: 'a-3', position: { latitude: 46.69, longitude: 7.68 }, name: 'Home', nameSource: 'rider' };
const bern: Waypoint = { id: 'a-4', position: { latitude: 46.95, longitude: 7.45 }, name: 'Bern', nameSource: 'search' };

/** Text of a stored document with the given plan part, in the current version unless given. */
const stored = (plan: unknown, version: unknown = 1): string => JSON.stringify({ version, plan });

describe('planFormat', () => {
  it('reads back a serialized plan', () => {
    const plan: Plan = { start: zurich, stops: [thun, home], destination: bern };

    expect(parsePlan(serializePlan(plan))).toEqual(plan);
  });

  it('reads back an empty plan', () => {
    const plan = parsePlan(serializePlan({ stops: [] }));

    expect(plan).toEqual({ stops: [] });
    expect(Object.keys(plan!)).toEqual(['stops']);
  });

  it('writes the format version', () => {
    expect(JSON.parse(serializePlan({ stops: [] })).version).toBe(3);
  });

  it('names a waypoint by its coordinates when its lookup was still running', () => {
    const pending = { id: 'a-5', position: { latitude: 46.6863, longitude: 7.6617 }, name: 'Looking up name…', nameSource: 'pending' };

    expect(parsePlan(stored({ stops: [pending] }))?.stops).toEqual([
      { id: 'a-5', position: { latitude: 46.6863, longitude: 7.6617 }, name: '46.6863, 7.6617', nameSource: 'lookup' },
    ]);
  });

  it('rejects text that is not JSON', () => {
    expect(parsePlan('{')).toBeUndefined();
  });

  it('rejects a newer format version', () => {
    expect(parsePlan(stored({ stops: [] }, 4))).toBeUndefined();
  });

  it('rejects a document without version', () => {
    expect(parsePlan(JSON.stringify({ plan: { stops: [] } }))).toBeUndefined();
  });

  it('rejects a version that is not a whole number from 1 on', () => {
    expect(parsePlan(stored({ stops: [] }, 0))).toBeUndefined();
    expect(parsePlan(stored({ stops: [] }, 0.5))).toBeUndefined();
    expect(parsePlan(stored({ stops: [] }, '1'))).toBeUndefined();
  });

  it('rejects a plan whose stops are not a list', () => {
    expect(parsePlan(stored({ stops: {} }))).toBeUndefined();
  });

  it('rejects a waypoint without position', () => {
    const { position: _position, ...withoutPosition } = thun;

    expect(parsePlan(stored({ start: withoutPosition, stops: [] }))).toBeUndefined();
  });

  it('rejects an unknown name source', () => {
    expect(parsePlan(stored({ stops: [{ ...thun, nameSource: 'guess' }] }))).toBeUndefined();
  });

  it('rejects a waypoint with an empty id or a position that is not a finite number', () => {
    expect(parsePlan(stored({ stops: [{ ...thun, id: '' }] }))).toBeUndefined();
    expect(parsePlan(stored({ stops: [{ ...thun, name: '' }] }))).toBeUndefined();
    expect(parsePlan(stored({ stops: [{ ...thun, position: { latitude: '46', longitude: 7 } }] }))).toBeUndefined();
    expect(parsePlan(stored({ destination: { ...bern, position: { latitude: 46, longitude: null } }, stops: [] }))).toBeUndefined();
  });

  it('rejects a latitude beyond the poles, which the map cannot show', () => {
    expect(parsePlan(stored({ stops: [{ ...thun, position: { latitude: 95, longitude: 7 } }] }))).toBeUndefined();
    expect(parsePlan(stored({ stops: [{ ...thun, position: { latitude: -90.5, longitude: 7 } }] }))).toBeUndefined();
  });

  it('accepts a longitude beyond ±180, as the map reports on its world copies', () => {
    const east = { ...thun, position: { latitude: 46.76, longitude: 367.63 } };

    expect(parsePlan(stored({ stops: [east] }))?.stops).toEqual([east]);
  });

  it('rejects waypoints sharing an id', () => {
    expect(parsePlan(stored({ start: zurich, stops: [{ ...thun, id: zurich.id }] }))).toBeUndefined();
  });
});

describe('readPlan', () => {
  it('reads a plan', () => {
    const plan: Plan = { start: zurich, stops: [thun], destination: bern };

    expect(readPlan(serializePlan(plan))).toEqual({ kind: 'plan', plan });
  });

  it('reports text that is not a plan as unreadable', () => {
    expect(readPlan('{')).toEqual({ kind: 'unreadable' });
    expect(readPlan(stored({ stops: 'x' }))).toEqual({ kind: 'unreadable' });
    expect(readPlan(JSON.stringify({ plan: { stops: [] } }))).toEqual({ kind: 'unreadable' });
    expect(readPlan(stored({ stops: [] }, 0))).toEqual({ kind: 'unreadable' });
  });

  it('reports a newer version as too new', () => {
    expect(readPlan(stored({ stops: [] }, 4))).toEqual({ kind: 'too-new' });
    expect(readPlan(stored('broken', 4))).toEqual({ kind: 'too-new' });
    expect(readPlan(stored({ stops: [] }, 2.5))).toEqual({ kind: 'unreadable' });
  });

  it('reports waypoints sharing an id as unreadable', () => {
    expect(readPlan(stored({ start: zurich, stops: [{ ...thun, id: zurich.id }] }))).toEqual({ kind: 'unreadable' });
    expect(readPlan(stored({ stops: [thun, { ...home, id: thun.id }] }))).toEqual({ kind: 'unreadable' });
  });

  describe('sections', () => {
    const section: Section = {
      routeId: 'relation/2938',
      ref: '8',
      name: 'Aare Route',
      level: 'national',
      line: [
        [8.54, 47.37],
        [7.45, 46.95],
      ],
    };
    const leg = { from: 'a-1', to: 'a-4', sections: [section] };
    const ends = { start: zurich, stops: [], destination: bern };

    it('reads back sections', () => {
      const plan: Plan = { ...ends, legs: [leg] };

      expect(parsePlan(serializePlan(plan))).toEqual(plan);
    });

    it('reads a version 1 document without sections', () => {
      expect(parsePlan(stored(ends, 1))).toEqual(ends);
    });

    it('drops legs whose waypoints are not neighbours', () => {
      const plan = parsePlan(stored({ ...ends, stops: [thun], legs: [leg] }, 2));

      expect(plan?.legs).toBeUndefined();
    });

    it('rejects a section with an unknown level as unreadable', () => {
      const legs = [{ ...leg, sections: [{ ...section, level: 'galactic' }] }];

      expect(readPlan(stored({ ...ends, legs }, 2))).toEqual({ kind: 'unreadable' });
    });

    it('rejects a section line with fewer than two finite points as unreadable', () => {
      const short = [{ ...leg, sections: [{ ...section, line: [[8, 47]] }] }];
      const infinite = [{ ...leg, sections: [{ ...section, line: [[8, 47], [null, 46]] }] }];

      expect(readPlan(stored({ ...ends, legs: short }, 2))).toEqual({ kind: 'unreadable' });
      expect(readPlan(stored({ ...ends, legs: infinite }, 2))).toEqual({ kind: 'unreadable' });
    });
  });

  describe('fills', () => {
    const ends = { start: zurich, stops: [], destination: bern };
    const fill = [[8.54, 47.37], [8, 47.1], [7.45, 46.95]] as const;

    it('reads back fills', () => {
      const plan: Plan = { ...ends, fills: [fill] };

      expect(parsePlan(serializePlan(plan))).toEqual(plan);
    });

    it('reads version 2 without fills', () => {
      expect(parsePlan(stored(ends, 2))).toEqual(ends);
    });

    it('rejects an invalid fill', () => {
      for (const fills of ['x', [[[8, 47]]], [[[8, 47], [null, 46]]], ['x']]) {
        expect(readPlan(stored({ ...ends, fills }, 3))).toEqual({ kind: 'unreadable' });
      }
    });
  });
});
