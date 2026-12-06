import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createRouteChoiceMenu, type RouteChoiceMenu } from '../../src/map/routeChoiceMenu';
import type { RouteSummary } from '../../src/route/routeData';

const ev6: RouteSummary = { id: 'relation/1', ref: 'EV6', name: 'EuroVelo 6', level: 'international' };
const aare: RouteSummary = { id: 'relation/2', ref: '8', name: 'Aare-Route', level: 'national' };
const local: RouteSummary = { id: 'relation/3', name: 'Seeweg', level: 'local' };

describe('createRouteChoiceMenu', () => {
  let container: HTMLElement;
  let menu: RouteChoiceMenu;

  const items = (): HTMLElement[] => [...container.querySelectorAll<HTMLElement>('[role="menuitem"]')];
  const escape = (): KeyboardEvent => {
    const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    document.activeElement!.dispatchEvent(event);
    return event;
  };

  beforeEach(() => {
    container = document.createElement('div');
    document.body.append(container);
    menu = createRouteChoiceMenu(container);
  });

  afterEach(() => container.remove());

  it('lists the routes in the given order with ref and name', () => {
    void menu.choose([ev6, aare, local], { x: 10, y: 20 });

    expect(container.querySelector('[role="menu"]')).not.toBeNull();
    expect(items().map((item) => item.textContent)).toEqual(['EV6 EuroVelo 6', '8 Aare-Route', 'Seeweg']);
    expect(document.activeElement).toBe(items()[0]);
  });

  it('resolves the chosen route and closes', async () => {
    const chosen = menu.choose([ev6, aare], { x: 10, y: 20 });

    items()[1].click();

    await expect(chosen).resolves.toBe(aare);
    expect(container.querySelector('[role="menu"]')).toBeNull();
  });

  it('resolves nothing on Escape and keeps Escape from doing more', async () => {
    const chosen = menu.choose([ev6, aare], { x: 10, y: 20 });

    const event = escape();

    await expect(chosen).resolves.toBeUndefined();
    expect(event.defaultPrevented).toBe(true);
    expect(container.querySelector('[role="menu"]')).toBeNull();
  });

  it('resolves nothing on a press outside', async () => {
    const chosen = menu.choose([ev6, aare], { x: 10, y: 20 });

    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));

    await expect(chosen).resolves.toBeUndefined();
  });

  it('moves between the entries with the arrow keys', () => {
    void menu.choose([ev6, aare, local], { x: 10, y: 20 });

    items()[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));

    expect(document.activeElement).toBe(items()[2]);
  });

  it('a new choice dismisses the open one', async () => {
    const first = menu.choose([ev6, aare], { x: 10, y: 20 });

    void menu.choose([aare, local], { x: 30, y: 40 });

    await expect(first).resolves.toBeUndefined();
    expect(container.querySelectorAll('[role="menu"]')).toHaveLength(1);
  });
});
