/**
 * Creates the notice telling that the tour cannot be kept in the browser. It is hidden at first;
 * `show(true)` displays it, `show(false)` hides it again.
 */
export function createStorageNotice(): { element: HTMLElement; show(visible: boolean): void } {
  const element = document.createElement('p');
  element.className = 'storage-notice';
  element.setAttribute('role', 'status');
  element.hidden = true;
  element.textContent = 'This tour is too large to keep in the browser. Export it to keep your changes.';
  return {
    element,
    show: (visible) => {
      element.hidden = !visible;
    },
  };
}
