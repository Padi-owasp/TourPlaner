import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHeader } from '../../src/ui/header';

describe('renderHeader', () => {
  let header: HTMLElement;
  let onAbout: ReturnType<typeof vi.fn<() => void>>;
  let onExport: ReturnType<typeof vi.fn<() => void>>;
  let onImport: ReturnType<typeof vi.fn<() => void>>;
  let onNewTour: ReturnType<typeof vi.fn<() => void>>;
  const menuButton = () => header.querySelector<HTMLButtonElement>('button[aria-label="Menu"]')!;
  const menu = () => header.querySelector<HTMLElement>('[role="menu"]')!;
  const menuItems = () => [...header.querySelectorAll<HTMLElement>('[role="menuitem"]')];
  const menuItemNamed = (text: string) => menuItems().find((item) => item.textContent === text)!;
  const aboutItem = () => menuItemNamed('About TourPlaner');
  const exportItem = () => menuItemNamed('Export tour');
  const importItem = () => menuItemNamed('Import tour');
  const newTourItem = () => menuItemNamed('New tour');

  beforeEach(() => {
    document.body.replaceChildren();
    onAbout = vi.fn<() => void>();
    onExport = vi.fn<() => void>();
    onImport = vi.fn<() => void>();
    onNewTour = vi.fn<() => void>();
    header = renderHeader({ onNewTour, onExport, onImport, onAbout });
    document.body.append(header);
  });

  it('shows the logo and the name', () => {
    expect(header.querySelector('svg')).not.toBeNull();
    expect(header.textContent).toContain('TourPlaner');
  });

  it('keeps the menu hidden until the Menu button is clicked', () => {
    expect(menu().hidden).toBe(true);
    expect(menuButton().getAttribute('aria-expanded')).toBe('false');
    menuButton().click();
    expect(menu().hidden).toBe(false);
    expect(menuButton().getAttribute('aria-expanded')).toBe('true');
    expect(menuItems().map((item) => item.textContent)).toEqual(['New tour', 'Export tour', 'Import tour', 'About TourPlaner']);
  });

  it('calls onAbout and closes the menu when About is chosen', () => {
    menuButton().click();
    aboutItem().click();
    expect(onAbout).toHaveBeenCalledOnce();
    expect(menu().hidden).toBe(true);
  });

  it('moves the focus back to the Menu button before calling onAbout', () => {
    let focusedOnAbout: Element | null = null;
    onAbout.mockImplementation(() => (focusedOnAbout = document.activeElement));
    menuButton().click();
    aboutItem().focus();
    aboutItem().click();
    expect(focusedOnAbout).toBe(menuButton());
  });

  it('calls onExport and closes the menu when Export is chosen', () => {
    menuButton().click();
    exportItem().click();
    expect(onExport).toHaveBeenCalledOnce();
    expect(onAbout).not.toHaveBeenCalled();
    expect(menu().hidden).toBe(true);
  });

  it('moves the focus back to the Menu button before calling onExport', () => {
    let focusedOnExport: Element | null = null;
    onExport.mockImplementation(() => (focusedOnExport = document.activeElement));
    menuButton().click();
    exportItem().focus();
    exportItem().click();
    expect(focusedOnExport).toBe(menuButton());
  });

  it('calls onImport and closes the menu when Import is chosen', () => {
    let focusedOnImport: Element | null = null;
    onImport.mockImplementation(() => (focusedOnImport = document.activeElement));
    menuButton().click();
    importItem().focus();
    importItem().click();
    expect(onImport).toHaveBeenCalledOnce();
    expect(onExport).not.toHaveBeenCalled();
    expect(onAbout).not.toHaveBeenCalled();
    expect(menu().hidden).toBe(true);
    expect(focusedOnImport).toBe(menuButton());
  });

  it('calls onNewTour and closes the menu when New tour is chosen', () => {
    let focusedOnNewTour: Element | null = null;
    onNewTour.mockImplementation(() => (focusedOnNewTour = document.activeElement));
    menuButton().click();
    newTourItem().focus();
    newTourItem().click();
    expect(onNewTour).toHaveBeenCalledOnce();
    expect(onExport).not.toHaveBeenCalled();
    expect(onImport).not.toHaveBeenCalled();
    expect(onAbout).not.toHaveBeenCalled();
    expect(menu().hidden).toBe(true);
    expect(focusedOnNewTour).toBe(menuButton());
  });

  it('closes the menu on Escape', () => {
    menuButton().click();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(menu().hidden).toBe(true);
  });

  it('closes the menu on a click outside', () => {
    menuButton().click();
    document.body.click();
    expect(menu().hidden).toBe(true);
  });

  it('closes the open menu when the Menu button is clicked again', () => {
    menuButton().click();
    menuButton().click();
    expect(menu().hidden).toBe(true);
  });
});
