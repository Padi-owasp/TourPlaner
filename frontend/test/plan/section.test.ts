import { describe, expect, it } from 'vitest';
import { LEVEL_COLORS } from '../../src/plan/section';

describe('LEVEL_COLORS', () => {
  it('has a distinct color per level', () => {
    expect(new Set(Object.values(LEVEL_COLORS)).size).toBe(4);
  });
});
