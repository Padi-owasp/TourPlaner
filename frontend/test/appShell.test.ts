import { beforeEach, describe, expect, it } from 'vitest';
import { renderAppShell } from '../src/appShell';

describe('renderAppShell', () => {
  let root: HTMLElement;
  let shell: ReturnType<typeof renderAppShell>;

  beforeEach(() => {
    root = document.createElement('div');
    shell = renderAppShell(root);
  });

  it('renders a sidebar with a header slot and a content area', () => {
    const sidebar = root.querySelector('aside.sidebar')!;
    expect(sidebar.contains(shell.headerSlot)).toBe(true);
    expect(sidebar.contains(shell.sidebarContent)).toBe(true);
    expect(shell.sidebarContent.classList.contains('sidebar-content')).toBe(true);
  });

  it('provides a map container beside the sidebar', () => {
    expect(root.querySelector('#map')).toBe(shell.map);
    expect(root.querySelector('aside')!.contains(shell.map)).toBe(false);
  });

  it('has no page title', () => {
    expect(root.querySelector('h1')).toBeNull();
  });
});
