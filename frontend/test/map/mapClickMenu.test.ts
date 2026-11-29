import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMapClickMenu } from '../../src/map/mapClickMenu';
import type { PointKind } from '../../src/plan/mapEditing';
import type { Position } from '../../src/plan/waypoint';

const spiez: Position = { latitude: 46.6863, longitude: 7.6617 };

describe('createMapClickMenu', () => {
  let container: HTMLElement;
  let onChoose: ReturnType<typeof vi.fn<(kind: PointKind, position: Position) => void>>;
  let menu: ReturnType<typeof createMapClickMenu>;

  const items = (): HTMLElement[] => [...menu.element.querySelectorAll<HTMLElement>('[role="menuitem"]')];
  const item = (name: string): HTMLElement => items().find((candidate) => candidate.textContent === name)!;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.append(container);
    onChoose = vi.fn<(kind: PointKind, position: Position) => void>();
    menu = createMapClickMenu(container, onChoose);
  });

  afterEach(() => {
    container.remove();
    vi.restoreAllMocks();
  });

  it('is closed until opened', () => {
    expect(menu.isOpen()).toBe(false);
    expect(container.querySelector('[role="menu"]')).toBeNull();
  });

  it('shows the three choices in the container where the map was clicked', () => {
    menu.open({ x: 120, y: 80 }, spiez);

    expect(menu.isOpen()).toBe(true);
    expect(menu.element.parentElement).toBe(container);
    expect(menu.element.getAttribute('role')).toBe('menu');
    expect(items().map((entry) => entry.textContent)).toEqual(['Set as start', 'Add as stop', 'Set as destination']);
  });

  it('marks the clicked point with a cross', () => {
    menu.open({ x: 120, y: 80 }, spiez);

    const cross = container.querySelector<HTMLElement>('.map-click-menu__cross')!;
    expect(cross.style.left).toBe('120px');
    expect(cross.style.top).toBe('80px');
  });

  it.each([
    ['Set as start', 'start'],
    ['Add as stop', 'stop'],
    ['Set as destination', 'destination'],
  ] as const)('"%s" chooses %s at the clicked position and closes', (name, kind) => {
    menu.open({ x: 120, y: 80 }, spiez);

    item(name).click();

    expect(onChoose).toHaveBeenCalledWith(kind, spiez);
    expect(menu.isOpen()).toBe(false);
    expect(container.children).toHaveLength(0);
  });

  it('closes on Escape without choosing', () => {
    menu.open({ x: 120, y: 80 }, spiez);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

    expect(menu.isOpen()).toBe(false);
    expect(onChoose).not.toHaveBeenCalled();
  });

  it('closes on a pointer press outside the menu', () => {
    menu.open({ x: 120, y: 80 }, spiez);

    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));

    expect(menu.isOpen()).toBe(false);
  });

  it('stays open on a pointer press inside the menu', () => {
    menu.open({ x: 120, y: 80 }, spiez);

    item('Add as stop').dispatchEvent(new Event('pointerdown', { bubbles: true }));

    expect(menu.isOpen()).toBe(true);
  });

  it('a click that opens the menu does not close it', () => {
    const map = document.createElement('div');
    container.append(map);
    map.addEventListener('click', () => menu.open({ x: 120, y: 80 }, spiez));

    map.dispatchEvent(new MouseEvent('click', { bubbles: true }));

    expect(menu.isOpen()).toBe(true);
  });

  it('opens again at a new point', () => {
    menu.open({ x: 120, y: 80 }, spiez);
    menu.open({ x: 30, y: 40 }, spiez);

    expect(container.querySelectorAll('[role="menu"]')).toHaveLength(1);
    expect(container.querySelectorAll('.map-click-menu__cross')).toHaveLength(1);
  });

  it('keeps the menu inside the container near the right and bottom edges', () => {
    Object.defineProperty(container, 'clientWidth', { value: 300 });
    Object.defineProperty(container, 'clientHeight', { value: 200 });
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(150);
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(100);

    menu.open({ x: 280, y: 190 }, spiez);

    expect(menu.element.style.left).toBe('150px');
    expect(menu.element.style.top).toBe('100px');
  });

  describe('map clicks', () => {
    let map: HTMLElement;
    const pressAndClickMap = (point: { x: number; y: number }): void => {
      map.dispatchEvent(new Event('pointerdown', { bubbles: true }));
      menu.handleMapClick(point, spiez);
    };

    beforeEach(() => {
      map = document.createElement('canvas');
      container.append(map);
    });

    it('a map click opens the menu at the clicked point', () => {
      pressAndClickMap({ x: 120, y: 80 });

      expect(menu.isOpen()).toBe(true);
      expect(container.querySelector<HTMLElement>('.map-click-menu__cross')!.style.left).toBe('120px');
    });

    it('a map click while the menu is open only closes it', () => {
      pressAndClickMap({ x: 120, y: 80 });

      pressAndClickMap({ x: 30, y: 40 });

      expect(menu.isOpen()).toBe(false);
      expect(container.querySelector('.map-click-menu__cross')).toBeNull();
    });

    it('the map click after the closing one opens the menu again', () => {
      pressAndClickMap({ x: 120, y: 80 });
      pressAndClickMap({ x: 30, y: 40 });

      pressAndClickMap({ x: 30, y: 40 });

      expect(menu.isOpen()).toBe(true);
    });

    it('a press that closed the menu without a map click, e.g. a drag, does not swallow the next click', () => {
      pressAndClickMap({ x: 120, y: 80 });
      map.dispatchEvent(new Event('pointerdown', { bubbles: true }));

      pressAndClickMap({ x: 30, y: 40 });

      expect(menu.isOpen()).toBe(true);
    });
  });

  describe('focus', () => {
    it('gives focus back to the element that had it when the menu closes', () => {
      const field = document.createElement('input');
      container.append(field);
      field.focus();
      menu.open({ x: 120, y: 80 }, spiez);
      expect(document.activeElement).toBe(items()[0]);

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

      expect(document.activeElement).toBe(field);
    });

    it.each([
      ['ArrowDown', 0, 1],
      ['ArrowDown', 2, 0],
      ['ArrowUp', 0, 2],
      ['ArrowUp', 2, 1],
      ['Home', 2, 0],
      ['End', 0, 2],
    ])('%s moves from item %i to item %i', (key, from, to) => {
      menu.open({ x: 120, y: 80 }, spiez);
      items()[from].focus();

      items()[from].dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));

      expect(document.activeElement).toBe(items()[to]);
    });
  });
});
