import { describe, expect, it } from 'vitest';
import type { LngLat, Section } from '../../src/plan/section';
import { cutSections, joinSections, reversedSection } from '../../src/plan/sectionCut';

const section = (routeId: string, line: LngLat[]): Section => ({ routeId, name: routeId, level: 'national', line });
const s1 = section('relation/1', [[7, 46], [7.5, 46]]);
const s2 = section('relation/2', [[8, 47], [8.1, 47], [8.2, 47]]);
const s3 = section('relation/3', [[9, 46], [9.5, 46]]);

describe('cutSections', () => {
  it('cuts the nearest section at its nearest point', () => {
    expect(cutSections([s1, s2, s3], [8.1, 47.01])).toEqual({
      before: [s1, { ...s2, line: [[8, 47], [8.1, 47]] }],
      after: [{ ...s2, line: [[8.1, 47], [8.2, 47]] }, s3],
    });
  });

  it('takes the earlier point on a tie', () => {
    const only = section('relation/2', [[8, 47], [8.2, 47], [8.4, 47]]);
    const { before, after } = cutSections([only], [8.1, 47]);
    expect(before).toEqual([]);
    expect(after).toEqual([only]);
  });

  it('keeps a section whole when cut at its end', () => {
    const atEnd = cutSections([s1, s2, s3], [8.2, 47]);
    expect(atEnd.before[atEnd.before.length - 1]).toBe(s2);
    expect(atEnd.after).toEqual([s3]);
    const atStart = cutSections([s1, s2, s3], [8, 47]);
    expect(atStart.before).toEqual([s1]);
    expect(atStart.after[0]).toBe(s2);
  });

  it('prefers the earlier section on a tie', () => {
    const a = section('relation/1', [[7, 47], [8, 47]]);
    const b = section('relation/2', [[8, 47], [9, 47]]);
    expect(cutSections([a, b], [8, 47])).toEqual({ before: [a], after: [b] });
  });

  it('cuts however far the point is', () => {
    const { before, after } = cutSections([s1, s2, s3], [8.1, 48]);
    expect(before.length + after.length).toBe(4);
    expect(before[before.length - 1]!.line.at(-1)).toEqual([8.1, 47]);
  });

  it('gives two empty lists without sections', () => {
    expect(cutSections([], [8, 47])).toEqual({ before: [], after: [] });
  });
});

describe('joinSections', () => {
  it('joins two lists in order', () => {
    expect(joinSections([s1], [s3])).toEqual([s1, s3]);
  });

  it('merges touching pieces of the same route', () => {
    const { before, after } = cutSections([s1, s2, s3], [8.1, 47.01]);
    expect(joinSections(before, after)).toEqual([s1, s2, s3]);
  });

  it('does not merge pieces that do not touch', () => {
    const first = section('relation/2', [[8, 47], [8.1, 47]]);
    const second = section('relation/2', [[8.2, 47], [8.3, 47]]);
    expect(joinSections([first], [second])).toEqual([first, second]);
  });

  it('merges touching pieces applied separately', () => {
    const first = section('relation/2', [[8, 47], [8.1, 47]]);
    const second = section('relation/2', [[8.1, 47], [8.2, 47]]);
    expect(joinSections([first], [second])).toEqual([s2]);
  });
});

describe('reversedSection', () => {
  it('reverses a section', () => {
    const copy = [...s2.line];
    expect(reversedSection(s2)).toEqual({ ...s2, line: [[8.2, 47], [8.1, 47], [8, 47]] });
    expect(s2.line).toEqual(copy);
  });
});
