import './style.css';
import { renderAppShell } from './appShell';
import { fetchAppInfo, searchPlaces } from './api/backendApi';
import { createMap } from './map/createMap';
import { createPlanStore } from './plan/planStore';
import { createAboutDialog } from './ui/aboutDialog';
import { renderHeader } from './ui/header';
import { renderWaypointPanel } from './ui/waypointPanel';

const app = document.querySelector<HTMLElement>('#app')!;
const shell = renderAppShell(app);
const about = createAboutDialog(() => fetchAppInfo());
shell.headerSlot.append(renderHeader(() => void about.open()));
document.body.append(about.element);
const store = createPlanStore();
shell.sidebarContent.append(renderWaypointPanel(store, (query) => searchPlaces(query)));
createMap(shell.map);
