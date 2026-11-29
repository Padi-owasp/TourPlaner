import type { Place } from '../plan/place';
import type { Plan, PlanStore } from '../plan/planStore';
import type { PinKind, Waypoint } from '../plan/waypoint';
import { createFieldLegend } from './fieldLegend';
import { RENAME_SVG, SEARCH_SVG } from './icons';
import { iconButton } from './iconButton';
import { createPlaceListbox } from './placeListbox';
import { createRenameMode } from './renameMode';

/** One waypoint place of the plan that a search field edits: start, a stop or destination. */
export type WaypointSlot = {
  /** Identifies the slot among all fields; part of the input id. */
  key: string;
  /** Visible label of the input, also naming the field's group. */
  label: string;
  /** How the slot's pin in front of the label is drawn. */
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
  /** Shows a new label and pin, for example when stops are renumbered. */
  relabel(label: string, pin: PinKind): void;
  /** Stops listening to the document and the store and ignores the answer of a running search. */
  dispose(): void;
};

const UNAVAILABLE = 'Place search is not available right now. Please try again in a moment.';

const notFound = (query: string): string =>
  `No place found for '${query}'. Check the spelling or try a nearby town.`;

/**
 * Creates the search field for one waypoint slot. Enter or the Search button looks the text up and
 * lists the places found in a dropdown; choosing one puts it into the slot. Enter on an empty input
 * or the Remove button clears the slot. The Rename button lets the rider name the waypoint instead.
 * The input text follows the store, except that a change arriving while the rider types or renames
 * keeps the typed text.
 */
export function createPlaceSearchField(
  slot: WaypointSlot,
  store: PlanStore,
  search: (query: string) => Promise<Place[]>,
): PlaceSearchField {
  const field = document.createElement('fieldset');
  field.className = 'place-search';
  field.setAttribute('aria-busy', 'false');

  const input = document.createElement('input');
  input.id = `place-search-${slot.key}`;
  input.type = 'text';
  input.autocomplete = 'off';
  input.setAttribute('role', 'combobox');

  const legend = createFieldLegend(input.id);
  legend.relabel(slot.label, slot.pin);

  const renameButton = iconButton('Rename', RENAME_SVG, 'place-search__rename');
  const removeButton = iconButton('Remove', '<span aria-hidden="true">✕</span>', 'place-search__remove');
  const searchButton = iconButton('Search', SEARCH_SVG, 'place-search__search');

  const handle = dragHandle();

  const row = document.createElement('div');
  row.className = 'place-search__row';
  row.append(input, renameButton, removeButton, searchButton);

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
  const showButtons = (): void => {
    handle.hidden = !shown;
    handle.dataset.waypointId = shown?.id ?? '';
    removeButton.hidden = !shown;
    renameButton.hidden = !shown || rename.isActive();
  };
  const rename = createRenameMode(field, input, store, () => shown, () => {
    showName();
    showButtons();
  });
  const clear = (): void => {
    rename.cancel();
    slot.clear();
    showName();
  };
  const listbox = createPlaceListbox(input, choose);

  let latestSearch = 0;

  const runSearch = async (): Promise<void> => {
    if (rename.isActive()) {
      return;
    }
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
    const renameActions: Record<string, () => void> = { Escape: rename.cancel, Enter: rename.save };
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
    const action = (rename.isActive() ? renameActions : keyActions)[event.key];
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
    if (rename.isActive()) {
      rename.cancel();
    } else if (shown) {
      showName();
    }
  });
  searchButton.addEventListener('click', () => {
    input.focus();
    void runSearch();
  });
  removeButton.addEventListener('click', clear);
  renameButton.addEventListener('click', () => {
    listbox.close();
    rename.start();
    showButtons();
  });
  const closeOnOutsideClick = (event: MouseEvent): void => {
    if (!field.contains(event.target as Node)) {
      listbox.close();
    }
  };
  document.addEventListener('click', closeOnOutsideClick);

  const redraw = (waypoint: Waypoint | undefined): void => {
    const typing = document.activeElement === input && input.value !== (shown?.name ?? '');
    shown = waypoint;
    if (!waypoint) {
      rename.cancel();
    }
    if (!typing && !rename.isActive()) {
      showName();
    }
    showButtons();
  };
  redraw(shown);
  const unsubscribe = store.subscribe((plan) => {
    const waypoint = slot.current(plan);
    if (waypoint !== shown) {
      redraw(waypoint);
    }
  });

  field.append(legend.element, handle, row, listbox.element, message);
  return {
    element: field,
    relabel: legend.relabel,
    dispose: () => {
      latestSearch++;
      document.removeEventListener('click', closeOnOutsideClick);
      unsubscribe();
    },
  };
}

/**
 * The handle the rider drags to move the field's waypoint to another place in the tour. It takes the
 * focus when pressed (outside the tab order), so the panel can tell a press on it from leaving a field.
 */
function dragHandle(): HTMLElement {
  const handle = document.createElement('span');
  handle.className = 'place-search__handle';
  handle.draggable = true;
  handle.title = 'Drag to reorder';
  handle.setAttribute('aria-label', 'Drag to reorder');
  handle.innerHTML = '<span aria-hidden="true">⠿</span>';
  handle.tabIndex = -1;
  return handle;
}
