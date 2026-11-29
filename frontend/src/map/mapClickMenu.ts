import type { PointKind } from '../plan/mapEditing';
import type { Position } from '../plan/waypoint';

/** A pixel point inside the map container. */
export type ScreenPoint = { x: number; y: number };

/** The menu offered where the map was clicked: set the point as start, stop or destination. */
export interface MapClickMenu {
  /** The menu element; it is in the container only while the menu is open. */
  element: HTMLElement;
  /** Opens the menu at the clicked point for the map position there; an open menu moves there. */
  open(point: ScreenPoint, position: Position): void;
  /**
   * Answers a click on the map: opens the menu there, unless the press of this click has just closed
   * the menu, or the menu is open, in which case the click only closes it.
   */
  handleMapClick(point: ScreenPoint, position: Position): void;
  /** Closes the menu without choosing. */
  close(): void;
  /** Tells whether the menu is open. */
  isOpen(): boolean;
}

const CHOICES: readonly { label: string; kind: PointKind }[] = [
  { label: 'Set as start', kind: 'start' },
  { label: 'Add as stop', kind: 'stop' },
  { label: 'Set as destination', kind: 'destination' },
];

/** Gap in pixels between the clicked point and the menu. */
const OFFSET = 8;

/**
 * Creates the map click menu in the container. A cross marks the clicked point. Escape, a choice or a
 * pointer press outside the menu closes it and gives the focus back; `onChoose` gets the chosen kind
 * and the clicked position. The arrow keys, Home and End move between the entries.
 */
export function createMapClickMenu(
  container: HTMLElement,
  onChoose: (kind: PointKind, position: Position) => void,
): MapClickMenu {
  const element = document.createElement('div');
  element.className = 'map-click-menu';
  element.setAttribute('role', 'menu');
  const cross = document.createElement('div');
  cross.className = 'map-click-menu__cross';
  cross.setAttribute('aria-hidden', 'true');
  cross.textContent = '+';
  let position: Position | undefined;
  let focusBefore: HTMLElement | null = null;
  /** Set while the latest pointer press has closed the menu, so the click it ends in only closes. */
  let closedByPress = false;

  for (const { label, kind } of CHOICES) {
    const item = document.createElement('button');
    item.type = 'button';
    item.setAttribute('role', 'menuitem');
    item.textContent = label;
    item.addEventListener('click', () => {
      const chosen = position!;
      close();
      onChoose(kind, chosen);
    });
    element.append(item);
  }

  element.addEventListener('keydown', (event) => {
    const entries = [...element.querySelectorAll<HTMLElement>('[role="menuitem"]')];
    const current = entries.indexOf(document.activeElement as HTMLElement);
    const target = {
      ArrowDown: (current + 1) % entries.length,
      ArrowUp: (current - 1 + entries.length) % entries.length,
      Home: 0,
      End: entries.length - 1,
    }[event.key];
    if (target !== undefined) {
      event.preventDefault();
      entries[target].focus();
    }
  });

  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') {
      close();
    }
  };
  const onPointerDown = (event: Event): void => {
    if (!element.contains(event.target as Node)) {
      close();
      closedByPress = true;
      // Registered while this press is dispatched, so it runs only for the next press.
      document.addEventListener('pointerdown', () => (closedByPress = false), { capture: true, once: true });
    }
  };

  const close = (): void => {
    if (position === undefined) {
      return;
    }
    position = undefined;
    if (element.contains(document.activeElement)) {
      focusBefore?.focus({ preventScroll: true });
    }
    focusBefore = null;
    element.remove();
    cross.remove();
    document.removeEventListener('keydown', onKeyDown);
    document.removeEventListener('pointerdown', onPointerDown, true);
  };

  const open = (point: ScreenPoint, at: Position): void => {
    if (position === undefined) {
      focusBefore = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    }
    position = at;
    container.append(cross, element);
    cross.style.left = `${point.x}px`;
    cross.style.top = `${point.y}px`;
    element.style.left = `${placed(point.x + OFFSET, element.offsetWidth, container.clientWidth)}px`;
    element.style.top = `${placed(point.y + OFFSET, element.offsetHeight, container.clientHeight)}px`;
    element.querySelector<HTMLElement>('[role="menuitem"]')!.focus({ preventScroll: true });
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown, true);
  };

  const handleMapClick = (point: ScreenPoint, at: Position): void => {
    if (closedByPress) {
      closedByPress = false;
    } else if (position !== undefined) {
      close();
    } else {
      open(point, at);
    }
  };

  return { element, open, handleMapClick, close, isOpen: () => position !== undefined };
}

/** Returns the start of a box of the size at the wanted start, moved back so it stays inside the room. */
function placed(wanted: number, size: number, room: number): number {
  return Math.max(0, Math.min(wanted, room - size));
}
