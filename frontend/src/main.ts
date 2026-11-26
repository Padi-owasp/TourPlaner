import './style.css';
import { renderAppShell } from './appShell';
import { createMap } from './map/createMap';

const app = document.querySelector<HTMLElement>('#app')!;
renderAppShell(app);
createMap(app.querySelector<HTMLElement>('#map')!);
