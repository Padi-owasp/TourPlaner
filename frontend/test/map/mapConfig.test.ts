import { describe, expect, it } from 'vitest';
import {
  CYCLING_OVERLAY_ID,
  INITIAL_VIEW,
  cyclingOverlayLayer,
  cyclingOverlaySource,
} from '../../src/map/mapConfig';

describe('map configuration', () => {
  it('starts over Switzerland', () => {
    const [lon, lat] = INITIAL_VIEW.center;
    expect(lon).toBeGreaterThanOrEqual(5.9);
    expect(lon).toBeLessThanOrEqual(10.5);
    expect(lat).toBeGreaterThanOrEqual(45.8);
    expect(lat).toBeLessThanOrEqual(47.8);
    expect(INITIAL_VIEW.zoom).toBe(7);
  });

  it('overlay source serves Waymarked Trails cycling tiles', () => {
    const source = cyclingOverlaySource();
    expect(source.type).toBe('raster');
    expect(source.tiles).toEqual(['https://tile.waymarkedtrails.org/cycling/{z}/{x}/{y}.png']);
    expect(source.tileSize).toBe(256);
  });

  it('overlay source credits Waymarked Trails', () => {
    const attribution = cyclingOverlaySource().attribution;
    expect(attribution).toContain('Waymarked Trails');
    expect(attribution).toContain('https://cycling.waymarkedtrails.org');
  });

  it('overlay layer draws the overlay source', () => {
    const layer = cyclingOverlayLayer();
    expect(layer.type).toBe('raster');
    expect(layer.source).toBe(CYCLING_OVERLAY_ID);
  });
});
