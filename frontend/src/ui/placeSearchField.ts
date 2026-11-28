import type { Place } from '../plan/place';
import type { Plan, PlanStore } from '../plan/planStore';
import type { PinKind, Waypoint } from '../plan/waypoint';
import { SEARCH_SVG } from './icons';
import { createPlaceListbox } from './placeListbox';

/** One waypoint place of the plan that a search field edits: start, a stop or destination. */
export type WaypointSlot = {
  /** Identifies the slot among all fields; part of the input id. */
  key: string;
  /** Visible label of the input. */
  label: string;
  /** How the slot's pin is drawn. */
  pin: PinKind;
  /** Returns the waypoint the slot holds in the plan, if any. */
  current(plan: Plan): Waypoint | undefined;
  /** Puts a waypoint on the chosen place into the slot. */
  choose(place: Place): void;
  /** Empties the slot. */
  clear(): void;
};

/** A place search field and the means to release it once it is removed from the page. */
export type PlaceSearchField = {
  /** The field to put on the page. */
  element: HTMLElement;
  /** Stops listening to the document and the store. */
  dispose(): void;
};

const UNAVAILABLE = 'Place search is not available right now. Please try again in a moment.';

const notFound = (query: string): string =>
  `No place found for '${query}'. Check the spelling or try a nearby town.`;

/**
 * Creates the search field for one waypoint slot. Enter or the Search button looks the text up and
 * lists the places found in a dropdown; choosing one puts it into the slot. Enter on an empty input
 * or the Remove button clears the slot. The input text follows the store, except that a change
 * arriving while the rider types keeps the typed text.
 */
export function createPlaceSearchField(
  slot: WaypointSlot,
  store: PlanStore,
  search: (query: string) => Promise<Place[]>,
): PlaceSearchField {
  const field = document.createElement('div');
  field.className = 'place-search';
  field.setAttribute('aria-busy', 'false');

  const input = document.createElement('input');
  input.id = `place-search-${slot.key}`;
  input.type = 'text';
  input.autocomplete = 'off';
  input.setAttribute('role', 'combobox');

  const labelElement = document.createElement('label');
  labelElement.htmlFor = input.id;
  const dot = document.createElement('span');
  dot.className = `waypoint-dot waypoint-dot--${slot.pin.kind}`;
  labelElement.append(dot, slot.label);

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

  let shown = slot.current(store.plan());
  const showName = (): void => {
    input.value = shown?.name ?? '';
  };
  const choose = (place: Place): void => {
    listbox.close();
    slot.choose(place);
    showName();
  };
  const clear = (): void => {
    slot.clear();
    showName();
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
    if (shown) {
      showName();
    }
  });
  searchButton.addEventListener('click', () => {
    input.focus();
    void runSearch();
  });
  removeButton.addEventListener('click', clear);
  const closeOnOutsideClick = (event: MouseEvent): void => {
    if (!field.contains(event.target as Node)) {
      listbox.close();
    }
  };
  document.addEventListener('click', closeOnOutsideClick);

  const redraw = (waypoint: Waypoint | undefined): void => {
    const typing = document.activeElement === input && input.value !== (shown?.name ?? '');
    shown = waypoint;
    if (!typing) {
      showName();
    }
    removeButton.hidden = !waypoint;
  };
  showName();
  removeButton.hidden = !shown;
  const unsubscribe = store.subscribe((plan) => {
    const waypoint = slot.current(plan);
    if (waypoint !== shown) {
      redraw(waypoint);
    }
  });

  field.append(labelElement, row, listbox.element, message);
  return {
    element: field,
    dispose: () => {
      document.removeEventListener('click', closeOnOutsideClick);
      unsubscribe();
    },
  };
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
