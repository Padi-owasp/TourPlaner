import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MapNavigator } from '../../src/map/mapNavigator';
import { TourViewControl } from '../../src/map/tourViewControl';
import { createPlanStore, type Place, type PlanStore } from '../../src/plan/planStore';

const zurich: Place = { name: 'Zürich', type: 'City', area: 'Switzerland', latitude: 47.37, longitude: 8.54 };
const bern: Place = { name: 'Bern', type: 'City', area: 'Switzerland', latitude: 46.95, longitude: 7.45 };

/** Fake navigator whose back state is set by the test. */
function fakeNavigator() {
  const listeners = new Set<() => void>();
  return {
    goBackPossible: false,
    zoomToTour: vi.fn(),
    back: vi.fn(),
    centerOn: vi.fn(),
    canGoBack() {
      return this.goBackPossible;
    },
    onChange(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    notify: () => listeners.forEach((listener) => listener()),
  };
}

describe('TourViewControl', () => {
  let store: PlanStore;
  let navigator: ReturnType<typeof fakeNavigator>;
  let container: HTMLElement;
  const zoomButton = () => container.querySelector<HTMLButtonElement>('button[aria-label="Zoom to whole tour"]')!;
  const backButton = () => container.querySelector<HTMLButtonElement>('button[aria-label="Back to previous view"]')!;

  beforeEach(() => {
    store = createPlanStore();
    navigator = fakeNavigator();
    container = new TourViewControl(store, navigator as unknown as MapNavigator).onAdd();
  });

  it('is a map control group with two buttons carrying tooltips', () => {
    expect(container.classList).toContain('maplibregl-ctrl');
    expect(container.classList).toContain('maplibregl-ctrl-group');
    expect(zoomButton().title).toBe('Zoom to whole tour');
    expect(backButton().title).toBe('Back to previous view');
  });

  it('stays hidden while only the start is set', () => {
    store.setWaypoint('start', zurich);

    expect(container.hidden).toBe(true);
  });

  it('shows once start and destination are set', () => {
    store.setWaypoint('start', zurich);
    store.setWaypoint('destination', bern);

    expect(container.hidden).toBe(false);
  });

  it('hides again when the destination is cleared', () => {
    store.setWaypoint('start', zurich);
    store.setWaypoint('destination', bern);

    store.clearWaypoint('destination');

    expect(container.hidden).toBe(true);
  });

  it('zooms to both places', () => {
    store.setWaypoint('start', zurich);
    store.setWaypoint('destination', bern);

    zoomButton().click();

    expect(navigator.zoomToTour).toHaveBeenCalledWith([zurich, bern]);
  });

  it('enables Back only when the navigator can go back, and goes back on click', () => {
    expect(backButton().disabled).toBe(true);

    navigator.goBackPossible = true;
    navigator.notify();
    expect(backButton().disabled).toBe(false);

    backButton().click();
    expect(navigator.back).toHaveBeenCalled();
  });

  it('removes its container and stops listening when removed from the map', () => {
    const control = new TourViewControl(store, navigator as unknown as MapNavigator);
    const element = control.onAdd();
    document.body.append(element);

    control.onRemove();
    navigator.goBackPossible = true;
    navigator.notify();

    expect(element.isConnected).toBe(false);
    expect(element.querySelector<HTMLButtonElement>('button[aria-label="Back to previous view"]')!.disabled).toBe(true);
  });
});
