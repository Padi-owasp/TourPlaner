import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createMapNavigator, type MapNavigator, type NavigableMap } from '../../src/map/mapNavigator';
import type { Place } from '../../src/plan/planStore';

const zurich: Place = { name: 'Zürich', type: 'City', area: 'Switzerland', latitude: 47.37, longitude: 8.54 };
const bern: Place = { name: 'Bern', type: 'City', area: 'Switzerland', latitude: 46.95, longitude: 7.45 };

/** Fake map whose view is set directly and whose moves are recorded. */
function fakeMap(center: [number, number], zoom: number) {
  const view = { center, zoom };
  const map = {
    view,
    getCenter: () => ({ lng: view.center[0], lat: view.center[1] }),
    getZoom: () => view.zoom,
    easeTo: vi.fn(),
    fitBounds: vi.fn(),
  };
  return map;
}

describe('createMapNavigator', () => {
  let map: ReturnType<typeof fakeMap>;
  let navigator: MapNavigator;

  beforeEach(() => {
    map = fakeMap([8, 46.8], 7);
    navigator = createMapNavigator(map as unknown as NavigableMap);
  });

  it('cannot go back before it moved the map', () => {
    expect(navigator.canGoBack()).toBe(false);
  });

  it('centres on a place at zoom 11 and remembers the view before', () => {
    navigator.centerOn(zurich);

    expect(map.easeTo).toHaveBeenCalledWith({ center: [8.54, 47.37], zoom: 11 });
    expect(navigator.canGoBack()).toBe(true);
  });

  it('fits the map to the tour with padding and a zoom limit', () => {
    navigator.zoomToTour([zurich, bern]);

    expect(map.fitBounds).toHaveBeenCalledWith([[7.45, 46.95], [8.54, 47.37]], {
      padding: { top: 90, right: 100, bottom: 60, left: 60 },
      maxZoom: 11,
    });
    expect(navigator.canGoBack()).toBe(true);
  });

  it('goes back to the remembered view once', () => {
    navigator.centerOn(zurich);

    navigator.back();

    expect(map.easeTo).toHaveBeenLastCalledWith({ center: [8, 46.8], zoom: 7 });
    expect(navigator.canGoBack()).toBe(false);
  });

  it('does nothing on a second Back', () => {
    navigator.centerOn(zurich);
    navigator.back();

    navigator.back();

    expect(map.easeTo).toHaveBeenCalledTimes(2);
  });

  it('ignores a tour without places', () => {
    navigator.zoomToTour([]);

    expect(map.fitBounds).not.toHaveBeenCalled();
    expect(navigator.canGoBack()).toBe(false);
  });

  it('keeps only the view before the last move', () => {
    navigator.centerOn(zurich);
    map.view.center = [8.54, 47.37];
    map.view.zoom = 11;
    navigator.zoomToTour([zurich, bern]);

    navigator.back();

    expect(map.easeTo).toHaveBeenLastCalledWith({ center: [8.54, 47.37], zoom: 11 });
  });

  it('tells listeners when going back becomes possible or impossible', () => {
    const listener = vi.fn();
    navigator.onChange(listener);

    navigator.centerOn(zurich);
    navigator.centerOn(bern);
    expect(listener).toHaveBeenCalledTimes(1);

    navigator.back();
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('stops telling a listener after it unregistered', () => {
    const listener = vi.fn();
    navigator.onChange(listener)();

    navigator.centerOn(zurich);

    expect(listener).not.toHaveBeenCalled();
  });
});
