import { describe, expect, it } from 'vitest';
import { CLICK_TOLERANCE_PX, clickBox } from '../../src/map/clickBox';

describe('clickBox', () => {
  it('spans the tolerance around the clicked point', () => {
    const unproject = ([x, y]: [number, number]) => ({ lng: x / 100, lat: -y / 100 });

    expect(clickBox(unproject, { x: 100, y: 200 })).toEqual({
      west: (100 - CLICK_TOLERANCE_PX) / 100,
      east: (100 + CLICK_TOLERANCE_PX) / 100,
      south: -(200 + CLICK_TOLERANCE_PX) / 100,
      north: -(200 - CLICK_TOLERANCE_PX) / 100,
    });
  });
});
