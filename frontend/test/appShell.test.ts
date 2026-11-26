import { beforeEach, describe, expect, it } from 'vitest';
import { renderAppShell } from '../src/appShell';

describe('renderAppShell', () => {
  let root: HTMLElement;

  beforeEach(() => {
    root = document.createElement('div');
    renderAppShell(root);
  });

  it('renders the application title', () => {
    expect(root.querySelector('h1')?.textContent).toBe('TourPlaner');
  });

  it('provides a map container', () => {
    expect(root.querySelector('#map')).not.toBeNull();
  });
});
