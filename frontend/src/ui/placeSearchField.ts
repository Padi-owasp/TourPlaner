import type { Place } from '../plan/place';
import type { EndRole, PlanStore } from '../plan/planStore';
import { waypointFromPlace, type Waypoint } from '../plan/waypoint';
import { SEARCH_SVG } from './icons';
import { createPlaceListbox } from './placeListbox';

/** What a place search field needs to work. */
export type PlaceSearchFieldOptions = {
  /** The waypoint the field edits. */
  role: EndRole;
  /** Visible label of the input. */
  label: string;
  /** Plan store the chosen place goes to and is redrawn from. */
  store: PlanStore;
  /** Finds places by name; rejects when the search is not available. */
  search: (query: string) => Promise<Place[]>;
};

const UNAVAILABLE = 'Place search is not available right now. Please try again in a moment.';

const notFound = (query: string): string =>
  `No place found for '${query}'. Check the spelling or try a nearby town.`;

/**
 * Creates the search field for one waypoint. Enter or the Search button looks the text up and
 * lists the places found in a dropdown; choosing one sets it in the store. Enter on an empty input
 * or the Remove button clears the waypoint. The input text always follows the store.
 */
export function createPlaceSearchField({ role, label, store, search }: PlaceSearchFieldOptions): HTMLElement {
  const field = document.createElement('div');
  field.className = 'place-search';
  field.setAttribute('aria-busy', 'false');

  const input = document.createElement('input');
  input.id = `place-search-${role}`;
  input.type = 'text';
  input.autocomplete = 'off';
  input.setAttribute('role', 'combobox');

  const labelElement = document.createElement('label');
  labelElement.htmlFor = input.id;
  const dot = document.createElement('span');
  dot.className = `waypoint-dot waypoint-dot--${role}`;
  labelElement.append(dot, label);

  const removeButton = iconButton('Remove', '<span aria-hidden="true">✕</span>');
  removeButton.classList.add('place-search__remove');
  const searchButton = iconButton('Search', SEARCH_SVG);
  searchButton.classList.add('place-search__search');

  const row = document.createElement('div');
  row.className = 'place-search__row';
  row.append(input, removeButton, searchButton);

  const message = document.createElement('p');
  message.className = 'place-search__message';
  message.setAttribute('role', 'status');

  const chosenWaypoint = () => store.plan()[role];
  const choose = (place: Place): void => {
    listbox.close();
    store.setEnd(role, waypointFromPlace(place));
  };
  const clear = (): void => {
    const waypoint = chosenWaypoint();
    if (waypoint) {
      store.remove(waypoint.id);
    }
  };
  const listbox = createPlaceListbox(input, choose);

  let latestSearch = 0;

  const runSearch = async (): Promise<void> => {
    const query = input.value.trim();
    const current = ++latestSearch;
    listbox.close();
    message.textContent = '';
    if (!query) {
      field.setAttribute('aria-busy', 'false');
      clear();
      return;
    }
    field.setAttribute('aria-busy', 'true');
    try {
      const places = await search(query);
      if (current !== latestSearch) {
        return;
      }
      if (places.length === 0) {
        message.textContent = notFound(query);
      } else if (field.contains(document.activeElement)) {
        listbox.show(places);
      }
    } catch {
      if (current === latestSearch) {
        message.textContent = UNAVAILABLE;
      }
    } finally {
      if (current === latestSearch) {
        field.setAttribute('aria-busy', 'false');
      }
    }
  };

  input.addEventListener('keydown', (event) => {
    const keyActions: Record<string, () => void> = {
      Escape: () => listbox.close(),
      Enter: () => {
        const active = listbox.activePlace();
        if (active) {
          choose(active);
        } else {
          void runSearch();
        }
      },
    };
    const arrowStep = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (arrowStep && listbox.isOpen()) {
      event.preventDefault();
      listbox.move(arrowStep);
      return;
    }
    const action = keyActions[event.key];
    if (action) {
      event.preventDefault();
      action();
    }
  });
  // Results shown or still to come no longer match edited text.
  input.addEventListener('input', () => {
    latestSearch++;
    field.setAttribute('aria-busy', 'false');
    listbox.close();
  });
  field.addEventListener('focusout', (event) => {
    if (field.contains(event.relatedTarget as Node | null)) {
      return;
    }
    listbox.close();
    const waypoint = chosenWaypoint();
    if (waypoint) {
      input.value = waypoint.name;
    }
  });
  searchButton.addEventListener('click', () => {
    input.focus();
    void runSearch();
  });
  removeButton.addEventListener('click', clear);
  document.addEventListener('click', (event) => {
    if (!field.contains(event.target as Node)) {
      listbox.close();
    }
  });

  const redraw = (waypoint: Waypoint | undefined): void => {
    input.value = waypoint?.name ?? '';
    removeButton.hidden = !waypoint;
  };
  let shown = chosenWaypoint();
  redraw(shown);
  store.subscribe((plan) => {
    if (plan[role] !== shown) {
      shown = plan[role];
      redraw(shown);
    }
  });

  field.append(labelElement, row, listbox.element, message);
  return field;
}

/** A button showing only an icon, named by its tooltip; it keeps the focus in the input when clicked. */
function iconButton(name: string, icon: string): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'icon-button';
  button.setAttribute('aria-label', name);
  button.title = name;
  button.innerHTML = icon;
  button.addEventListener('mousedown', (event) => event.preventDefault());
  return button;
}
