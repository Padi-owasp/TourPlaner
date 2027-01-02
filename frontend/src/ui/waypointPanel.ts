import type { Place } from '../plan/place';
import { sectionsOf, waypointsInOrder } from '../plan/plan';
import type { EndRole, Plan, PlanStore } from '../plan/planStore';
import { waypointFromPlace } from '../plan/waypoint';
import { legDistances, lengthOf, type LegDistance } from '../route/tourDistance';
import { kilometres } from './distanceText';
import { createPlaceSearchField, type PlaceSearchField, type WaypointSlot } from './placeSearchField';
import { enableDragReorder } from './dragReorder';
import { createLegLists, type LegActions } from './legLists';

const HANDLE = '[data-drag-key]';

/** A field of the panel with the place among the stops where a stop added in front of it goes. */
type Row = { slot: WaypointSlot; stopIndex: number };

/**
 * Builds the sidebar section "Waypoints": Start, the numbered stops and Destination, each a search
 * field, with a "+ Add stop" button between neighbours. The button opens an empty stop field that
 * exists only on the page until a place is chosen in it; it disappears when the focus leaves it.
 * When `legs` is given, "Define leg" and the distance of the leg stand between two set waypoints, and
 * below them the collapsible list of the leg's sections, if it has any (see {@link createLegLists}); a
 * list expands by itself when the rider's edit adds a section. Set waypoints can be dragged by their
 * handle to another place in the tour; starting a drag closes the empty stop field. Below the fields,
 * "Turn tour around" reverses the whole tour once two waypoints are set.
 */
export function renderWaypointPanel(store: PlanStore, search: (query: string) => Promise<Place[]>, legs?: LegActions): HTMLElement {
  const panel = document.createElement('section');
  panel.className = 'waypoint-panel';
  const title = document.createElement('h2');
  title.textContent = 'Waypoints';
  const list = document.createElement('div');
  list.className = 'waypoint-panel__fields';
  const dropLine = document.createElement('div');
  dropLine.className = 'waypoint-panel__drop-line';
  dropLine.hidden = true;
  const turnAround = createTurnAround(store);
  panel.append(title, list, dropLine, turnAround);
  enableDragReorder(list, dropLine, { handle: '.place-search__handle', row: 'fieldset' }, store.move);

  const fields = new Map<string, PlaceSearchField>();
  const gaps = new Map<string, Gap>();
  const legLists = legs && createLegLists(store, legs);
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
        const buttonAfter = field.element.nextElementSibling!.querySelector<HTMLElement>('.add-stop')!;
        closeEmptyStop(slot.key);
        // The "+ Add stop" in front of the empty field goes with it; the one after it takes its place.
        if (target && !target.isConnected) {
          buttonAfter.focus();
        }
      });
    }
    return field.element;
  };

  /**
   * The gap in front of the row: "+ Add stop" and, between two set waypoints, "Define leg" and the
   * distance, followed by the leg's list of sections, if it has any.
   */
  const gapBefore = (row: Row, previous: Row, plan: Plan, distances: LegDistance[], expand: boolean): HTMLElement[] => {
    const gap = gaps.get(row.slot.key) ?? createGap();
    gaps.set(row.slot.key, gap);
    gap.add.onclick = () => openEmptyStop(row.stopIndex);
    const from = previous.slot.current(plan);
    const to = row.slot.current(plan);
    if (!legs || !legLists || !from || !to) {
      arrange(gap.element, [gap.add]);
      return [gap.element];
    }
    gap.define.onclick = () => legs.define(from.id, to.id);
    showDistance(gap.distance, distances.find((leg) => leg.from === from.id && leg.to === to.id)!);
    arrange(gap.element, [gap.add, gap.define, gap.distance]);
    return sectionsOf(plan, from.id, to.id).length > 0
      ? [gap.element, legLists.listFor(from.id, to.id, plan, expand)]
      : [gap.element];
  };

  /** Draws the panel for the current plan; with `expand`, lists of legs that got sections expand. */
  const redraw = (expand = false): void => {
    const plan = store.plan();
    legLists?.dropEmpty(plan);
    turnAround.hidden = waypointsInOrder(plan).length < 2;
    const wanted = rows(plan);
    const distances = legDistances(plan);
    const keys = new Set(wanted.map((row) => row.slot.key));
    for (const [key, field] of fields) {
      if (!keys.has(key)) {
        field.dispose();
        fields.delete(key);
        gaps.delete(key);
      }
    }
    arrange(
      list,
      wanted.flatMap((row, position) =>
        position === 0 ? [fieldFor(row)] : [...gapBefore(row, wanted[position - 1], plan, distances, expand), fieldFor(row)],
      ),
    );
  };

  redraw();
  store.subscribe((_, cause) => {
    if (cause === 'load') {
      // A loaded tour starts with collapsed lists, also for legs it shares with the previous tour.
      legLists?.clear();
    }
    redraw(cause === 'edit');
  });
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
    choose: (place) => {
      const current = store.plan()[role];
      if (current) store.replace(current.id, waypointFromPlace(place));
      else store.setEnd(role, waypointFromPlace(place));
    },
    clear: () => {
      const waypoint = store.plan()[role];
      if (waypoint) {
        store.remove(waypoint.id);
      }
    },
  };
}

/** The "Turn tour around" button; it keeps the focus where it is when pressed, like "+ Add stop". */
function createTurnAround(store: PlanStore): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'add-stop turn-around';
  button.textContent = 'Turn tour around';
  button.addEventListener('mousedown', (event) => event.preventDefault());
  button.addEventListener('click', () => store.turnAround());
  return button;
}

/** The buttons and the distance between two rows of the panel. */
type Gap = { element: HTMLElement; add: HTMLButtonElement; define: HTMLButtonElement; distance: HTMLElement };

/** A gap holding a "+ Add stop" button; "Define leg" and the distance are added only when they apply. */
function createGap(): Gap {
  const element = document.createElement('div');
  element.className = 'waypoint-panel__gap';
  const add = document.createElement('button');
  add.type = 'button';
  add.className = 'add-stop';
  add.textContent = '+ Add stop';
  // It keeps the focus where it is when clicked, so an open empty stop field is replaced.
  add.addEventListener('mousedown', (event) => event.preventDefault());
  const define = document.createElement('button');
  define.type = 'button';
  define.className = 'add-stop define-leg';
  define.textContent = 'Define leg';
  const distance = document.createElement('span');
  distance.className = 'leg-distance';
  element.append(add);
  return { element, add, define, distance };
}

/**
 * Shows the distance of the leg. While the leg has a gap without a way it reads "≥ 31 km", and
 * "at least 31 km" in the tooltip and for screen readers.
 */
function showDistance(element: HTMLElement, leg: LegDistance): void {
  const text = kilometres(lengthOf(leg));
  if (leg.unrouted === 0) {
    element.removeAttribute('title');
    element.textContent = text;
    return;
  }
  const visible = document.createElement('span');
  visible.setAttribute('aria-hidden', 'true');
  visible.textContent = `≥ ${text}`;
  const spoken = document.createElement('span');
  spoken.className = 'visually-hidden';
  spoken.textContent = `at least ${text}`;
  element.title = spoken.textContent;
  element.replaceChildren(visible, spoken);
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
