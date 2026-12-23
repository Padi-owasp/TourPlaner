import { describe, expect, it } from 'vitest';
import type { RouteData } from '../../src/route/routeData';
import { sectionOn } from '../../src/route/routeSection';

const route: RouteData = { id: 'relation/1', ref: '8', name: 'Aare Route', level: 'national', lines: [] };

describe('sectionOn', () => {
  it('rounds the line and copies the route fields', () => {
    expect(sectionOn(route, [[8.1234567, 47.7654321], [8, 47]])).toEqual({
      routeId: 'relation/1',
      ref: '8',
      name: 'Aare Route',
      level: 'national',
      line: [[8.12346, 47.76543], [8, 47]],
    });
  });

  it('leaves out a missing ref', () => {
    const { ref: _none, ...unnumbered } = route;

    expect(sectionOn(unnumbered, [[8, 47], [8.1, 47]])).not.toHaveProperty('ref');
  });
});
