import type { ScreenPosition } from '../route/legMode';
import type { RouteSummary } from '../route/routeData';
import { moveFocusWithKeys, placed } from './menuKeys';

/** The menu that lets the rider choose one of several routes found at a click. */
export interface RouteChoiceMenu {
  /**
   * Shows the routes, in the given order, at the screen position; resolves to the chosen one, or to
   * `undefined` on Escape, a press outside the menu or a new choice.
   */
  choose(routes: RouteSummary[], at: ScreenPosition): Promise<RouteSummary | undefined>;
}

/** Gap in pixels between the clicked point and the menu. */
const OFFSET = 8;

/** Creates the route choice menu in the container. Its Escape does nothing else (`preventDefault`). */
export function createRouteChoiceMenu(container: HTMLElement): RouteChoiceMenu {
  const element = document.createElement('div');
  element.className = 'map-click-menu route-choice-menu';
  element.setAttribute('role', 'menu');
  element.setAttribute('aria-label', 'Choose a route');
  moveFocusWithKeys(element);
  let finish: ((route: RouteSummary | undefined) => void) | undefined;

  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') {
      event.preventDefault();
      finish?.(undefined);
    }
  };
  const onPointerDown = (event: Event): void => {
    if (!element.contains(event.target as Node)) finish?.(undefined);
  };

  const entry = (route: RouteSummary): HTMLButtonElement => {
    const item = document.createElement('button');
    item.type = 'button';
    item.setAttribute('role', 'menuitem');
    item.textContent = route.ref ? `${route.ref} ${route.name}` : route.name;
    item.addEventListener('click', () => finish?.(route));
    return item;
  };

  return {
    choose(routes, at) {
      finish?.(undefined);
      element.replaceChildren(...routes.map(entry));
      container.append(element);
      element.style.left = `${placed(at.x + OFFSET, element.offsetWidth, container.clientWidth)}px`;
      element.style.top = `${placed(at.y + OFFSET, element.offsetHeight, container.clientHeight)}px`;
      element.querySelector<HTMLElement>('[role="menuitem"]')?.focus({ preventScroll: true });
      document.addEventListener('keydown', onKeyDown);
      document.addEventListener('pointerdown', onPointerDown, true);
      return new Promise((resolve) => {
        finish = (route) => {
          finish = undefined;
          element.remove();
          document.removeEventListener('keydown', onKeyDown);
          document.removeEventListener('pointerdown', onPointerDown, true);
          resolve(route);
        };
      });
    },
  };
}
