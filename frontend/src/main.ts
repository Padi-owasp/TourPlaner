import './style.css';
import { renderAppShell } from './appShell';
import { fetchAppInfo, reversePlace, searchPlaces } from './api/backendApi';
import { Marker } from 'maplibre-gl';
import { createMap } from './map/createMap';
import { createMapClickMenu } from './map/mapClickMenu';
import { createMapNavigator } from './map/mapNavigator';
import { TourViewControl } from './map/tourViewControl';
import { syncWaypointPins, type Pin } from './map/waypointPins';
import { createMapEditing } from './plan/mapEditing';
import { createPlanStore } from './plan/planStore';
import type { PinKind, Waypoint } from './plan/waypoint';
import { createAboutDialog } from './ui/aboutDialog';
import { renderHeader } from './ui/header';
import { pinSvg } from './ui/icons';
import { renderWaypointPanel } from './ui/waypointPanel';

const app = document.querySelector<HTMLElement>('#app')!;
const shell = renderAppShell(app);
const about = createAboutDialog(() => fetchAppInfo());
shell.headerSlot.append(renderHeader(() => void about.open()));
document.body.append(about.element);
const store = createPlanStore();
shell.sidebarContent.append(renderWaypointPanel(store, (query) => searchPlaces(query)));
const map = createMap(shell.map);
const mapNavigator = createMapNavigator(map);
map.addControl(new TourViewControl(store, mapNavigator), 'top-right');
const mapEditing = createMapEditing(store, (position) => reversePlace(position));

const menu = createMapClickMenu(map.getContainer(), (kind, position) => mapEditing.placeAt(kind, position));
map.on('click', (event) => {
  if (menu.isOpen()) {
    menu.close();
  } else if (!(event.originalEvent.target as Element).closest('.waypoint-pin')) {
    menu.open(event.point, { latitude: event.lngLat.lat, longitude: event.lngLat.lng });
  }
});
map.on('movestart', () => menu.close());

/** Shows the pin of the kind in the pin element: its role colour and, for stops, the number. */
const drawPin = (element: HTMLElement, pinKind: PinKind): void => {
  element.classList.remove('waypoint-pin--start', 'waypoint-pin--stop', 'waypoint-pin--destination');
  element.classList.add('waypoint-pin', `waypoint-pin--${pinKind.kind}`);
  element.innerHTML = pinSvg(pinKind.kind === 'stop' ? String(pinKind.number) : undefined);
};

syncWaypointPins(store, mapNavigator, ({ id, position }: Waypoint, kind: PinKind): Pin => {
  const element = document.createElement('div');
  drawPin(element, kind);
  element.addEventListener('click', (event) => event.stopPropagation());
  const marker = new Marker({ element, anchor: 'bottom', draggable: true })
    .setLngLat([position.longitude, position.latitude])
    .addTo(map);
  marker.on('dragend', () => {
    const { lat, lng } = marker.getLngLat();
    mapEditing.move(id, { latitude: lat, longitude: lng });
  });
  return {
    setPosition: ({ latitude, longitude }) => marker.setLngLat([longitude, latitude]),
    setKind: (next) => drawPin(element, next),
    remove: () => marker.remove(),
  };
});
