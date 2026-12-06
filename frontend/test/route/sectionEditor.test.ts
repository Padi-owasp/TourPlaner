import { describe, expect, it } from 'vitest';
import type { RouteData } from '../../src/route/routeData';
import { createSectionEditor } from '../../src/route/sectionEditor';
import { at, length, metres, position } from './geometry';

const route = (lines: RouteData['lines']): RouteData => ({
  id: 'relation/2938',
  ref: '8',
  name: 'Aare Route',
  level: 'national',
  lines,
});
const straight = route([[at(0, 0), at(500, 0), at(1000, 0)]]);
const twoParts = route([
  [at(0, 0), at(1000, 0)],
  [at(0, 500), at(1000, 500)],
]);

describe('sectionEditor', () => {
  it('places the handles nearest to the leg\'s waypoints', () => {
    const editor = createSectionEditor(straight, position(100, 50), position(900, -50));

    expect(metres(editor.start().at, at(100, 0))).toBeLessThan(0.5);
    expect(metres(editor.end().at, at(900, 0))).toBeLessThan(0.5);
  });

  it('moves the end along the route only', () => {
    const editor = createSectionEditor(straight, position(100, 0), position(900, 0));

    editor.moveEnd(position(600, 80));

    expect(metres(editor.end().at, at(600, 0))).toBeLessThan(0.5);
    expect(editor.line()[0]).toEqual(editor.start().at);
    expect(editor.line().at(-1)).toEqual(editor.end().at);
    expect(length(editor.line())).toBeCloseTo(500, 0);
  });

  it('restricts the end to the start\'s part', () => {
    const editor = createSectionEditor(twoParts, position(100, 0), position(900, 480));

    expect(metres(editor.end().at, at(900, 0))).toBeLessThan(0.5);
    expect(length(editor.line())).toBeCloseTo(800, 0);

    editor.moveEnd(position(500, 490));

    expect(metres(editor.end().at, at(500, 0))).toBeLessThan(0.5);
  });

  it('moving the start to another part moves the end onto it', () => {
    const editor = createSectionEditor(twoParts, position(100, 0), position(900, 480));

    editor.moveStart(position(200, 510));

    expect(metres(editor.start().at, at(200, 500))).toBeLessThan(0.5);
    expect(metres(editor.end().at, at(900, 500))).toBeLessThan(0.5);
    expect(length(editor.line())).toBeCloseTo(700, 0);
  });

  it('cannot apply with both handles on one spot', () => {
    const editor = createSectionEditor(straight, position(100, 0), position(900, 0));
    expect(editor.canApply()).toBe(true);

    editor.moveEnd(position(100.5, 0));

    expect(editor.canApply()).toBe(false);
  });

  it('section carries the route and the rounded line', () => {
    const editor = createSectionEditor(straight, position(100, 0), position(900, 0));

    const section = editor.section();

    expect(section).toMatchObject({ routeId: 'relation/2938', ref: '8', name: 'Aare Route', level: 'national' });
    expect(section.line).toHaveLength(3);
    for (const point of section.line) {
      for (const value of point) expect(value).toBe(Math.round(value * 1e5) / 1e5);
    }
    expect(metres(section.line[0], at(100, 0))).toBeLessThan(1);
    expect(metres(section.line[2], at(900, 0))).toBeLessThan(1);
  });

  it('tells the route it edits', () => {
    expect(createSectionEditor(straight, position(100, 0), position(900, 0)).route()).toBe(straight);
  });
});
