import { describe, expect, it } from 'vitest';
import { nameFor, stopInsertionIndex } from '../../src/plan/stopInsertion';
import type { Plan } from '../../src/plan/planStore';
import type { Waypoint } from '../../src/plan/waypoint';

const at = (id: string, latitude: number, longitude: number): Waypoint => ({
  id,
  position: { latitude, longitude },
  name: id,
  nameSource: 'search',
});

const start = at('start', 0, 0);
const destination = at('destination', 0, 3);

describe('stopInsertionIndex', () => {
  it('puts a stop between start and destination at index 0', () => {
    expect(stopInsertionIndex({ start, stops: [], destination }, { latitude: 0.1, longitude: 1 })).toBe(0);
  });

  it('chooses the leg with the least added distance', () => {
    const plan: Plan = { start, stops: [at('a', 0, 1), at('b', 0, 2)], destination };
    expect(stopInsertionIndex(plan, { latitude: 0.05, longitude: 1.5 })).toBe(1);
  });

  it('prefers the earlier leg on a tie', () => {
    const plan: Plan = { start, stops: [at('a', 0, 1)], destination: at('destination', 0, 2) };
    expect(stopInsertionIndex(plan, { latitude: 0, longitude: 1 })).toBe(0);
  });

  it('appends after the stops when only the start is set', () => {
    expect(stopInsertionIndex({ start, stops: [at('a', 0, 1), at('b', 0, 2)] }, { latitude: 5, longitude: 5 })).toBe(2);
  });

  it('appends after the stops when only the destination is set', () => {
    expect(stopInsertionIndex({ stops: [at('a', 0, 1)], destination }, { latitude: 5, longitude: 5 })).toBe(1);
  });

  it('appends after the stops when neither end is set', () => {
    expect(stopInsertionIndex({ stops: [at('a', 0, 1), at('b', 0, 2)] }, { latitude: 5, longitude: 5 })).toBe(2);
  });
});

describe('nameFor', () => {
  const position = { latitude: 46.68634, longitude: 7.66168 };

  it('names a looked-up place', () => {
    const place = { name: 'Spiez', type: 'town', area: 'Bern', latitude: 46.68, longitude: 7.66 };
    expect(nameFor(place, position)).toBe('near Spiez');
  });

  it('falls back to the coordinates with 4 decimals', () => {
    expect(nameFor(null, position)).toBe('46.6863, 7.6617');
  });
});
