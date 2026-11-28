import type { AppInfo } from '../api/backendApi';

/**
 * Creates the hidden "About" dialog. `open()` shows the dialog and fills in name and version once
 * they are loaded; the close button and Escape hide it and return the focus to where it was.
 * If the info cannot be loaded, only the name is shown.
 */
export function createAboutDialog(loadInfo: () => Promise<AppInfo>): {
  element: HTMLElement;
  open(): Promise<void>;
} {
  const element = document.createElement('div');
  element.className = 'dialog-backdrop';
  element.hidden = true;
  element.setAttribute('role', 'dialog');
  element.setAttribute('aria-modal', 'true');
  element.setAttribute('aria-label', 'About TourPlaner');

  const dialog = document.createElement('div');
  dialog.className = 'dialog';

  const title = document.createElement('h2');
  title.textContent = 'TourPlaner';
  const version = document.createElement('p');

  const close = document.createElement('button');
  close.type = 'button';
  close.textContent = 'Close';

  dialog.append(title, version, close);
  element.append(dialog);

  let returnFocusTo: HTMLElement | undefined;
  const hide = (): void => {
    if (element.hidden) {
      return;
    }
    element.hidden = true;
    returnFocusTo?.focus();
    returnFocusTo = undefined;
  };
  close.addEventListener('click', hide);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      hide();
    }
  });

  return {
    element,
    async open() {
      if (element.hidden) {
        returnFocusTo = document.activeElement instanceof HTMLElement ? document.activeElement : undefined;
        element.hidden = false;
        close.focus();
      }
      try {
        const info = await loadInfo();
        title.textContent = info.name;
        version.textContent = `Version ${info.version}`;
      } catch {
        version.textContent = '';
      }
    },
  };
}
