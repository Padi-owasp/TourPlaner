import { describe, expect, it } from 'vitest';
import { kilometres, percentages } from '../../src/ui/distanceText';

describe('kilometres', () => {
  it.each([
    [0, '0 km'],
    [40, '0 km'],
    [4_240, '4.2 km'],
    [9_940, '9.9 km'],
    [9_960, '10 km'],
    [142_400, '142 km'],
    [1_334_000, '1334 km'],
  ])('shows %d m as %s', (metres, text) => {
    expect(kilometres(metres)).toBe(text);
  });
});

describe('percentages', () => {
  it.each([
    [[1, 1, 1], [34, 33, 33]],
    [[128, 14, 31], [74, 8, 18]],
    [[5, 0, 0], [100, 0, 0]],
    [[0, 0, 0], [0, 0, 0]],
  ])('splits %j into %j', (values, shares) => {
    expect(percentages(values)).toEqual(shares);
  });
});
