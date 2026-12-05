import './style.css';
import { renderAppShell } from './appShell';
import { fetchAppInfo, reversePlace, searchPlaces } from './api/backendApi';
import { createMap } from './map/createMap';
import { createMapClickMenu } from './map/mapClickMenu';
import { createMapNavigator } from './map/mapNavigator';
import { TourViewControl } from './map/tourViewControl';
import { markerPins } from './map/markerPin';
import { syncWaypointPins } from './map/waypointPins';
import { createMapEditing } from './plan/mapEditing';
import { exportFileName } from './plan/exportFile';
import { serializePlan } from './plan/planFormat';
import { createPlanStorage } from './plan/planStorage';
import { createPlanStore, waypointsInOrder } from './plan/planStore';
import { createAboutDialog } from './ui/aboutDialog';
import { downloadText } from './ui/download';
import { renderHeader } from './ui/header';
import { renderWaypointPanel } from './ui/waypointPanel';

const app = document.querySelector<HTMLElement>('#app')!;
const shell = renderAppShell(app);
const storage = createPlanStorage(() => window.localStorage);
const store = createPlanStore(storage.load());
storage.keep(store);
const about = createAboutDialog(() => fetchAppInfo());
shell.headerSlot.append(
  renderHeader({
    onExport: () =>
      downloadText(exportFileName(store.plan(), new Date()), serializePlan(store.plan()), 'application/json'),
    onAbout: () => void about.open(),
  }),
);
document.body.append(about.element);
shell.sidebarContent.append(renderWaypointPanel(store, (query) => searchPlaces(query)));
const map = createMap(
  shell.map,
  waypointsInOrder(store.plan()).map((waypoint) => waypoint.position),
);
const mapNavigator = createMapNavigator(map);
map.addControl(new TourViewControl(store, mapNavigator), 'top-right');
const mapEditing = createMapEditing(store, (position) => reversePlace(position));

const menu = createMapClickMenu(map.getContainer(), (kind, position) => mapEditing.placeAt(kind, position));
map.on('click', (event) => {
  if (!(event.originalEvent.target as Element).closest('.waypoint-pin')) {
    menu.handleMapClick(event.point, { latitude: event.lngLat.lat, longitude: event.lngLat.lng });
  }
});
map.on('movestart', () => menu.close());

syncWaypointPins(
  store,
  mapNavigator,
  markerPins(
    (marker) => marker.addTo(map),
    (id, position) => mapEditing.move(id, position),
  ),
);
