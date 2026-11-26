/**
 * Renders the static application frame into the given root element:
 * the application title and an empty container for the map.
 */
export function renderAppShell(root: HTMLElement): void {
  const title = document.createElement('h1');
  title.textContent = 'TourPlaner';

  const map = document.createElement('div');
  map.id = 'map';

  root.replaceChildren(title, map);
}
