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
import { TOUR_FILE_EXTENSION, exportFileName } from './plan/exportFile';
import { serializePlan } from './plan/planFormat';
import { createPlanStorage } from './plan/planStorage';
import { createPlanStore, waypointsInOrder, type Plan } from './plan/planStore';
import { importTour } from './plan/tourImport';
import { replaceTour, type ReplaceAnswer } from './plan/tourReplacement';
import { createAboutDialog } from './ui/aboutDialog';
import { createChoiceDialog } from './ui/choiceDialog';
import { downloadText } from './ui/download';
import { createFileOpener } from './ui/fileOpener';
import { renderHeader } from './ui/header';
import { createStorageNotice } from './ui/storageNotice';
import { renderWaypointPanel } from './ui/waypointPanel';

const app = document.querySelector<HTMLElement>('#app')!;
const shell = renderAppShell(app);
const storage = createPlanStorage(() => window.localStorage);
const store = createPlanStore(storage.load());
const storageNotice = createStorageNotice();
storage.keep(store, (kept) => storageNotice.show(!kept));
const about = createAboutDialog(() => fetchAppInfo());
const dialog = createChoiceDialog();
const exportTour = (): void =>
  downloadText(exportFileName(store.plan(), new Date()), serializePlan(store.plan()), 'application/json');
const showLoaded = (plan: Plan): void => {
  store.load(plan);
  mapNavigator.showTour(waypointsInOrder(plan).map((waypoint) => waypoint.position));
};
const askReplace = (message: string): Promise<ReplaceAnswer> =>
  dialog.ask(
    message,
    [
      { label: 'Export first', value: 'export' },
      { label: 'Replace', value: 'replace' },
      { label: 'Cancel', value: 'cancel' },
    ],
    'cancel',
  );
const opener = createFileOpener(TOUR_FILE_EXTENSION, (text) =>
  importTour(text, {
    current: store.plan,
    confirmReplace: () => askReplace('Replace the current tour with the imported one?'),
    reject: async (message) => void (await dialog.ask(message, [{ label: 'OK', value: 'ok' }], 'ok')),
    exportCurrent: exportTour,
    replace: showLoaded,
  }),
);
const newTour = (): Promise<void> =>
  replaceTour(
    { stops: [] },
    {
      current: store.plan,
      confirmReplace: () => askReplace('Replace the current tour with a new one?'),
      exportCurrent: exportTour,
      replace: showLoaded,
    },
  );
shell.headerSlot.append(
  renderHeader({ onNewTour: () => void newTour(), onExport: exportTour, onImport: () => opener.open(), onAbout: () => void about.open() }),
);
document.body.append(about.element, dialog.element, opener.element);
shell.sidebarContent.append(storageNotice.element, renderWaypointPanel(store, (query) => searchPlaces(query)));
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
