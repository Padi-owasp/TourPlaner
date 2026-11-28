import './style.css';
import { renderAppShell } from './appShell';
import { fetchAppInfo, searchPlaces } from './api/backendApi';
import { Marker } from 'maplibre-gl';
import { createMap } from './map/createMap';
import { createMapNavigator } from './map/mapNavigator';
import { TourViewControl } from './map/tourViewControl';
import { syncWaypointPins } from './map/waypointPins';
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

syncWaypointPins(store, mapNavigator, ({ position }: Waypoint, { kind }: PinKind) => {
  const element = document.createElement('div');
  element.className = `waypoint-pin waypoint-pin--${kind}`;
  element.innerHTML = pinSvg();
  return new Marker({ element, anchor: 'bottom' }).setLngLat([position.longitude, position.latitude]).addTo(map);
});
