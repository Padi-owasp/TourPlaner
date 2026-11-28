import './style.css';
import { renderAppShell } from './appShell';
import { fetchAppInfo } from './api/backendApi';
import { createMap } from './map/createMap';
import { createAboutDialog } from './ui/aboutDialog';
import { renderHeader } from './ui/header';

const app = document.querySelector<HTMLElement>('#app')!;
const shell = renderAppShell(app);
const about = createAboutDialog(() => fetchAppInfo());
shell.headerSlot.append(renderHeader(() => void about.open()));
document.body.append(about.element);
createMap(shell.map);
