import type { Place } from '../plan/place';
import type { PlanStore } from '../plan/planStore';
import { createPlaceSearchField } from './placeSearchField';

/** Builds the sidebar section "Waypoints" with the Start and Destination search fields. */
export function renderWaypointPanel(store: PlanStore, search: (query: string) => Promise<Place[]>): HTMLElement {
  const panel = document.createElement('section');
  panel.className = 'waypoint-panel';

  const title = document.createElement('h2');
  title.textContent = 'Waypoints';

  panel.append(
    title,
    createPlaceSearchField({ role: 'start', label: 'Start', store, search }),
    createPlaceSearchField({ role: 'destination', label: 'Destination', store, search }),
  );
  return panel;
}
