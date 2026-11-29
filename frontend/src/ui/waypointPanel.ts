import type { Place } from '../plan/place';
import type { EndRole, Plan, PlanStore } from '../plan/planStore';
import { waypointFromPlace } from '../plan/waypoint';
import { createPlaceSearchField, type PlaceSearchField, type WaypointSlot } from './placeSearchField';
import { enableWaypointReorder } from './waypointReorder';

const HANDLE = '.place-search__handle';

/** A field of the panel with the place among the stops where a stop added in front of it goes. */
type Row = { slot: WaypointSlot; stopIndex: number };

/**
 * Builds the sidebar section "Waypoints": Start, the numbered stops and Destination, each a search
 * field, with a "+ Add stop" button between neighbours. The button opens an empty stop field that
 * exists only on the page until a place is chosen in it; it disappears when the focus leaves it.
 * Set waypoints can be dragged by their handle to another place in the tour; starting a drag closes
 * the empty stop field.
 */
export function renderWaypointPanel(store: PlanStore, search: (query: string) => Promise<Place[]>): HTMLElement {
  const panel = document.createElement('section');
  panel.className = 'waypoint-panel';
  const title = document.createElement('h2');
  title.textContent = 'Waypoints';
  const list = document.createElement('div');
  list.className = 'waypoint-panel__fields';
  const dropLine = document.createElement('div');
  dropLine.className = 'waypoint-panel__drop-line';
  dropLine.hidden = true;
  panel.append(title, list, dropLine);
  enableWaypointReorder(list, dropLine, store.move);

  const fields = new Map<string, PlaceSearchField>();
  const addButtons = new Map<string, HTMLButtonElement>();
  let emptyStop: { key: string; index: number } | undefined;
  let lastEmptyStop = 0;

  const focusField = (key: string): void => fields.get(key)?.element.querySelector('input')!.focus();
  const openEmptyStop = (index: number): void => {
    emptyStop = { key: `new-stop-${++lastEmptyStop}`, index };
    redraw();
    focusField(emptyStop.key);
  };
  /** Where the empty stop field stands among the current stops. */
  const emptyStopIndex = (plan: Plan): number => Math.min(emptyStop?.index ?? 0, plan.stops.length);
  const closeEmptyStop = (key: string): void => {
    if (emptyStop?.key === key) {
      emptyStop = undefined;
      redraw();
    }
  };
  // A press on a handle keeps the empty stop field until the drag starts or the press ends as a click:
  // closing it earlier would shift the list under the pointer and drag another waypoint.
  const closeOnHandle = (event: Event): void => {
    if (emptyStop && (event.target as Element).closest?.(HANDLE)) {
      closeEmptyStop(emptyStop.key);
    }
  };
  list.addEventListener('dragstart', closeOnHandle);
  list.addEventListener('click', closeOnHandle);

  const emptyStopSlot = (key: string, number: number): WaypointSlot => ({
    ...stopNumbered(number),
    key,
    current: () => undefined,
    choose: (place) => {
      const index = emptyStopIndex(store.plan());
      const waypoint = waypointFromPlace(place);
      emptyStop = undefined;
      store.addStop(index, waypoint);
      focusField(waypoint.id);
    },
    clear: () => closeEmptyStop(key),
  });

  const rows = (plan: Plan): Row[] => {
    const stops = plan.stops.map((stop, index) => ({ key: stop.id, index }));
    if (emptyStop) {
      const index = emptyStopIndex(plan);
      stops.splice(index, 0, { key: emptyStop.key, index });
    }
    const stopRows = stops.map(({ key, index }, position): Row => {
      const number = position + 1;
      const slot = key === emptyStop?.key ? emptyStopSlot(key, number) : stopSlot(store, key, number);
      return { slot, stopIndex: index };
    });
    return [
      { slot: endSlot(store, 'start', 'Start'), stopIndex: 0 },
      ...stopRows,
      { slot: endSlot(store, 'destination', 'Destination'), stopIndex: plan.stops.length },
    ];
  };

  const fieldFor = ({ slot }: Row): HTMLElement => {
    const existing = fields.get(slot.key);
    if (existing) {
      existing.relabel(slot.label, slot.pin);
      return existing.element;
    }
    const field = createPlaceSearchField(slot, store, search);
    fields.set(slot.key, field);
    if (slot.key === emptyStop?.key) {
      field.element.addEventListener('focusout', (event) => {
        const target = event.relatedTarget as HTMLElement | null;
        if (field.element.contains(target) || target?.closest(HANDLE)) {
          return;
        }
        const buttonAfter = field.element.nextElementSibling as HTMLElement;
        closeEmptyStop(slot.key);
        // The "+ Add stop" in front of the empty field goes with it; the one after it takes its place.
        if (target && !target.isConnected) {
          buttonAfter.focus();
        }
      });
    }
    return field.element;
  };

  const addButtonBefore = ({ slot, stopIndex }: Row): HTMLButtonElement => {
    const button = addButtons.get(slot.key) ?? addStopButton();
    addButtons.set(slot.key, button);
    button.onclick = () => openEmptyStop(stopIndex);
    return button;
  };

  const redraw = (): void => {
    const wanted = rows(store.plan());
    const keys = new Set(wanted.map((row) => row.slot.key));
    for (const [key, field] of fields) {
      if (!keys.has(key)) {
        field.dispose();
        fields.delete(key);
        addButtons.delete(key);
      }
    }
    arrange(
      list,
      wanted.flatMap((row, position) => (position === 0 ? [fieldFor(row)] : [addButtonBefore(row), fieldFor(row)])),
    );
  };

  redraw();
  store.subscribe(redraw);
  return panel;
}

/** The label and pin of the stop at the position, counting from 1. */
function stopNumbered(number: number): Pick<WaypointSlot, 'label' | 'pin'> {
  return { label: `Stop ${number}`, pin: { kind: 'stop', number } };
}

/** The slot of the stop with the id at the position, counting from 1. */
function stopSlot(store: PlanStore, id: string, number: number): WaypointSlot {
  return {
    ...stopNumbered(number),
    key: id,
    current: (plan) => plan.stops.find((stop) => stop.id === id),
    choose: (place) => store.replace(id, waypointFromPlace(place)),
    clear: () => store.remove(id),
  };
}

/** The slot of the waypoint at one end of the tour. */
function endSlot(store: PlanStore, role: EndRole, label: string): WaypointSlot {
  return {
    key: role,
    label,
    pin: { kind: role },
    current: (plan) => plan[role],
    choose: (place) => store.setEnd(role, waypointFromPlace(place)),
    clear: () => {
      const waypoint = store.plan()[role];
      if (waypoint) {
        store.remove(waypoint.id);
      }
    },
  };
}

/** A "+ Add stop" button; it keeps the focus where it is when clicked, so an open empty stop field is replaced. */
function addStopButton(): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'add-stop';
  button.textContent = '+ Add stop';
  button.addEventListener('mousedown', (event) => event.preventDefault());
  return button;
}

/**
 * Makes the children of the parent the nodes in order. Nodes already in place are not moved, because
 * moving a node takes the focus out of it.
 */
function arrange(parent: HTMLElement, nodes: HTMLElement[]): void {
  [...parent.children].filter((child) => !nodes.includes(child as HTMLElement)).forEach((child) => child.remove());
  nodes.forEach((node, position) => {
    if (parent.children[position] !== node) {
      parent.insertBefore(node, parent.children[position] ?? null);
    }
  });
}
