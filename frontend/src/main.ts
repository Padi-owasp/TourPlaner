import './style.css';
import { renderAppShell } from './appShell';
import { fetchAppInfo, searchPlaces } from './api/backendApi';
import { Marker } from 'maplibre-gl';
import { createMap } from './map/createMap';
import { createMapNavigator } from './map/mapNavigator';
import { TourViewControl } from './map/tourViewControl';
import { syncWaypointPins } from './map/waypointPins';
import { createPlanStore, type Place, type WaypointRole } from './plan/planStore';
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

const PIN_COLORS: Record<WaypointRole, string> = { start: '#2b6ca3', destination: '#e07a2f' };
syncWaypointPins(store, mapNavigator, (role: WaypointRole, place: Place) => {
  const element = document.createElement('div');
  element.className = `waypoint-pin waypoint-pin--${role}`;
  element.innerHTML = pinSvg(PIN_COLORS[role]);
  return new Marker({ element, anchor: 'bottom' }).setLngLat([place.longitude, place.latitude]).addTo(map);
});
