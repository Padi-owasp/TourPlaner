import type { ScreenPosition } from '../route/legMode';

/** How long a hint stays, in milliseconds. */
const HINT_MS = 2000;

/** Shows the text for a moment at the screen position inside the map container, or in its middle without one. */
export function showMapHint(
  container: HTMLElement,
  text: string,
  at: ScreenPosition = { x: container.clientWidth / 2, y: container.clientHeight / 2 },
): void {
  const hint = document.createElement('div');
  hint.className = 'map-hint';
  hint.setAttribute('role', 'status');
  hint.textContent = text;
  hint.style.left = `${at.x}px`;
  hint.style.top = `${at.y}px`;
  container.append(hint);
  setTimeout(() => hint.remove(), HINT_MS);
}
