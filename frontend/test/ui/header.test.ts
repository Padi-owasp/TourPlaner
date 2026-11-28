import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHeader } from '../../src/ui/header';

describe('renderHeader', () => {
  let header: HTMLElement;
  let onAbout: ReturnType<typeof vi.fn<() => void>>;
  const menuButton = () => header.querySelector<HTMLButtonElement>('button[aria-label="Menu"]')!;
  const menu = () => header.querySelector<HTMLElement>('[role="menu"]')!;
  const aboutItem = () => header.querySelector<HTMLElement>('[role="menuitem"]')!;

  beforeEach(() => {
    document.body.replaceChildren();
    onAbout = vi.fn<() => void>();
    header = renderHeader(onAbout);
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
    expect(aboutItem().textContent).toBe('About TourPlaner');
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
