import { Marker } from 'maplibre-gl';
import type { PinKind, Position } from '../plan/waypoint';
import { pinSvg } from '../ui/icons';
import type { AddPin } from './waypointPins';

const ROLE_CLASSES = ['waypoint-pin--start', 'waypoint-pin--stop', 'waypoint-pin--destination'];

/** Draws the pin of the kind into the element: its role colour and, for stops, the number. */
export function drawPin(element: HTMLElement, pinKind: PinKind): void {
  element.classList.remove(...ROLE_CLASSES);
  element.classList.add('waypoint-pin', `waypoint-pin--${pinKind.kind}`);
  element.innerHTML = pinSvg(pinKind.kind === 'stop' ? pinKind.number : undefined);
}

/**
 * Returns a factory for pins drawn as draggable MapLibre markers. `show` puts a marker on the map;
 * `onMoved` gets the waypoint id and the position where its pin was dropped. Clicks on a pin do not
 * reach the map.
 */
export function markerPins(show: (marker: Marker) => void, onMoved: (id: string, position: Position) => void): AddPin {
  return ({ id, position }, kind) => {
    const element = document.createElement('div');
    drawPin(element, kind);
    element.addEventListener('click', (event) => event.stopPropagation());
    const marker = new Marker({ element, anchor: 'bottom', draggable: true }).setLngLat([position.longitude, position.latitude]);
    marker.on('dragend', () => {
      const { lat, lng } = marker.getLngLat();
      onMoved(id, { latitude: lat, longitude: lng });
    });
    show(marker);
    return {
      setPosition: ({ latitude, longitude }) => void marker.setLngLat([longitude, latitude]),
      setKind: (next) => drawPin(element, next),
      remove: () => void marker.remove(),
    };
  };
}
