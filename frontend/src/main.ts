import './style.css';
import { renderAppShell } from './appShell';
import { calculateWay, fetchAppInfo, loadRoute, reversePlace, routesIn, searchPlaces } from './api/backendApi';
import { Marker } from 'maplibre-gl';
import { clickBox } from './map/clickBox';
import { createMap } from './map/createMap';
import { createMapClickMenu } from './map/mapClickMenu';
import { showMapHint } from './map/mapHint';
import { createMapNavigator } from './map/mapNavigator';
import { createRouteChoiceMenu } from './map/routeChoiceMenu';
import { syncRouteLayers } from './map/routeLayers';
import { createSectionHandles, type AddHandle } from './map/sectionHandles';
import { TourViewControl } from './map/tourViewControl';
import { markerPins } from './map/markerPin';
import { syncWaypointPins } from './map/waypointPins';
import { createMapEditing } from './plan/mapEditing';
import { TOUR_FILE_EXTENSION, exportFileName } from './plan/exportFile';
import { serializePlan } from './plan/planFormat';
import { createPlanStorage } from './plan/planStorage';
import { createPlanStore, findWaypoint, waypointsInOrder, type Plan } from './plan/planStore';
import { importTour } from './plan/tourImport';
import { replaceTour, type ReplaceAnswer } from './plan/tourReplacement';
import { startGapFilling } from './route/gapFilling';
import { startLegFitting } from './route/legFitting';
import { createLegMode } from './route/legMode';
import { cachedRoutes } from './route/routeCache';
import { createAboutDialog } from './ui/aboutDialog';
import { createChoiceDialog } from './ui/choiceDialog';
import { downloadText } from './ui/download';
import { createFileOpener } from './ui/fileOpener';
import { createGapNotice } from './ui/gapNotice';
import { createLegModeBar } from './ui/legModeBar';
import { renderHeader } from './ui/header';
import { createStorageNotice } from './ui/storageNotice';
import { createTourSummary } from './ui/tourSummary';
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
const routeChoice = createRouteChoiceMenu(shell.map);
const routes = cachedRoutes(loadRoute);
const legMode = createLegMode(store, {
  routesAt: (box) => routesIn(box),
  loadRoute: routes,
  chooseRoute: (routes, at) => routeChoice.choose(routes, at),
  hint: (text, at) => showMapHint(shell.map, text, at),
});
const isReplacingIn = (from: string, to: string): boolean => {
  const state = legMode.state();
  const replacing = (state.kind === 'loading' || state.kind === 'editing') && state.replacing !== undefined;
  return replacing && state.from === from && state.to === to;
};
const legFitting = startLegFitting(store, { loadRoute: routes, busy: isReplacingIn });
// Started after the leg fitting, so that a changed leg is already pending when its gaps are looked at.
const gapFilling = startGapFilling(store, {
  calculate: (start, end, signal) => calculateWay(start, end, signal),
  waits: (from, to) => isReplacingIn(from, to) || legFitting.pending(from, to),
  pause: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
});
const gapNotice = createGapNotice(() => gapFilling.retry());
gapFilling.subscribe(() => gapNotice.show(gapFilling.problems()));
legFitting.subscribe(() => gapFilling.check());
legMode.subscribe(() => {
  legFitting.retry();
  gapFilling.check();
});
const legModeBar = createLegModeBar(legMode, (id) => findWaypoint(store.plan(), id)?.name ?? '');
store.subscribe(() => legModeBar.refresh());
const tourSummary = createTourSummary();
tourSummary.show(store.plan());
store.subscribe((plan) => tourSummary.show(plan));
shell.sidebarContent.append(
  storageNotice.element,
  gapNotice.element,
  renderWaypointPanel(store, (query) => searchPlaces(query), {
    define: (from, to) => legMode.start(from, to),
    edit: (ref) => legMode.edit(ref),
    // Called only after start-up, when the route layers exist.
    highlight: (ref) => routeLayers.highlight(ref),
  }),
  tourSummary.element,
);
const map = createMap(
  shell.map,
  waypointsInOrder(store.plan()).map((waypoint) => waypoint.position),
);
const mapNavigator = createMapNavigator(map);
map.addControl(new TourViewControl(store, mapNavigator), 'top-right');
const mapEditing = createMapEditing(store, (position) => reversePlace(position));

map.getContainer().append(legModeBar);
const routeLayers = syncRouteLayers(map, store, legMode);
const addHandle: AddHandle = (role, at, onDrag, onDragEnd) => {
  const element = document.createElement('div');
  element.className = `section-handle section-handle--${role}`;
  element.setAttribute('aria-label', role === 'start' ? 'Section start' : 'Section end');
  element.addEventListener('click', (event) => event.stopPropagation());
  const marker = new Marker({ element, draggable: true }).setLngLat([...at]).addTo(map);
  const position = () => ({ latitude: marker.getLngLat().lat, longitude: marker.getLngLat().lng });
  marker.on('drag', () => onDrag(position()));
  marker.on('dragend', () => onDragEnd(position()));
  return { setAt: (next) => void marker.setLngLat([...next]), remove: () => void marker.remove() };
};
createSectionHandles(addHandle, legMode, () => {
  routeLayers.refresh();
  legModeBar.refresh();
});

const menu = createMapClickMenu(map.getContainer(), (kind, position) => mapEditing.placeAt(kind, position));
map.on('click', (event) => {
  if ((event.originalEvent.target as Element).closest('.waypoint-pin, .section-handle')) {
    return;
  }
  if (legMode.state().kind === 'off') {
    menu.handleMapClick(event.point, { latitude: event.lngLat.lat, longitude: event.lngLat.lng });
  } else {
    void legMode.click(clickBox((point) => map.unproject(point), event.point), event.point);
  }
});
map.on('movestart', () => menu.close());
document.addEventListener('keydown', (event) => {
  const target = event.target as Element;
  if (
    event.key === 'Escape' &&
    !event.defaultPrevented &&
    legMode.state().kind !== 'off' &&
    !target.closest?.('input, textarea, [role="menu"], dialog')
  ) {
    legMode.escape();
  }
});

syncWaypointPins(
  store,
  mapNavigator,
  markerPins(
    (marker) => marker.addTo(map),
    (id, position) => mapEditing.move(id, position),
  ),
);
