import type { Marker } from 'maplibre-gl';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { drawPin, markerPins } from '../../src/map/markerPin';
import type { Pin } from '../../src/map/waypointPins';
import { pendingWaypoint, type Position } from '../../src/plan/waypoint';

describe('drawPin', () => {
  it('draws a start pin by its role class without a label', () => {
    const element = document.createElement('div');

    drawPin(element, { kind: 'start' });

    expect([...element.classList]).toEqual(['waypoint-pin', 'waypoint-pin--start']);
    expect(element.textContent).toBe('');
  });

  it('draws a stop pin with its number', () => {
    const element = document.createElement('div');

    drawPin(element, { kind: 'stop', number: 2 });

    expect(element.classList.contains('waypoint-pin--stop')).toBe(true);
    expect(element.textContent).toBe('2');
  });

  it('swaps only the role class and keeps the classes others put on the element', () => {
    const element = document.createElement('div');
    element.classList.add('maplibregl-marker');
    drawPin(element, { kind: 'stop', number: 1 });

    drawPin(element, { kind: 'destination' });

    expect([...element.classList]).toEqual(['maplibregl-marker', 'waypoint-pin', 'waypoint-pin--destination']);
    expect(element.textContent).toBe('');
  });
});

describe('markerPins', () => {
  const spiez: Position = { latitude: 46.69, longitude: 7.66 };
  let markers: Marker[];
  let onMoved: ReturnType<typeof vi.fn<(id: string, position: Position) => void>>;
  let pin: Pin;
  let id: string;

  beforeEach(() => {
    markers = [];
    onMoved = vi.fn<(id: string, position: Position) => void>();
    const waypoint = pendingWaypoint(spiez);
    id = waypoint.id;
    pin = markerPins((marker) => void markers.push(marker), onMoved)(waypoint, { kind: 'stop', number: 3 });
  });

  it('shows a draggable marker anchored at the bottom on the waypoint', () => {
    const [marker] = markers;

    expect(marker.isDraggable()).toBe(true);
    expect(marker.getLngLat()).toMatchObject({ lat: spiez.latitude, lng: spiez.longitude });
    expect(marker.getElement().classList.contains('maplibregl-marker-anchor-bottom')).toBe(true);
    expect(marker.getElement().classList.contains('waypoint-pin--stop')).toBe(true);
    expect(marker.getElement().textContent).toBe('3');
  });

  it('keeps clicks on the pin from reaching the map', () => {
    const map = document.createElement('div');
    map.append(markers[0].getElement());
    const mapClick = vi.fn();
    map.addEventListener('click', mapClick);

    markers[0].getElement().click();

    expect(mapClick).not.toHaveBeenCalled();
  });

  it('reports where the pin was dropped after a drag', () => {
    markers[0].setLngLat([7.7, 46.7]);

    markers[0].fire('dragend');

    expect(onMoved).toHaveBeenCalledWith(id, { latitude: 46.7, longitude: 7.7 });
  });

  it('follows its waypoint and redraws as a new kind', () => {
    pin.setPosition({ latitude: 47, longitude: 8 });
    pin.setKind({ kind: 'stop', number: 1 });

    expect(markers[0].getLngLat()).toMatchObject({ lat: 47, lng: 8 });
    expect(markers[0].getElement().classList.contains('maplibregl-marker')).toBe(true);
    expect(markers[0].getElement().textContent).toBe('1');
  });
});
