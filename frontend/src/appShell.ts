/** The containers of the application frame. */
export type AppShell = {
  /** Top of the sidebar; receives the header. */
  headerSlot: HTMLElement;
  /** Scrollable area of the sidebar below the header. */
  sidebarContent: HTMLElement;
  /** Container of the map, filling the page beside the sidebar. */
  map: HTMLElement;
};

/**
 * Renders the static application frame into the given root element:
 * a sidebar (header slot and content area) and the container for the map.
 */
export function renderAppShell(root: HTMLElement): AppShell {
  const headerSlot = document.createElement('div');
  headerSlot.className = 'sidebar-header';

  const sidebarContent = document.createElement('div');
  sidebarContent.className = 'sidebar-content';

  const sidebar = document.createElement('aside');
  sidebar.className = 'sidebar';
  sidebar.append(headerSlot, sidebarContent);

  const map = document.createElement('div');
  map.id = 'map';

  root.replaceChildren(sidebar, map);
  return { headerSlot, sidebarContent, map };
}
