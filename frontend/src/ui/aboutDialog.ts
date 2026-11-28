import type { AppInfo } from '../api/backendApi';

/**
 * Creates the hidden "About" dialog. `open()` loads name and version and shows the dialog;
 * the close button and Escape hide it. If the info cannot be loaded, only the name is shown.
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
  close.setAttribute('aria-label', 'Close');
  close.textContent = 'Close';

  dialog.append(title, version, close);
  element.append(dialog);

  const hide = (): void => {
    element.hidden = true;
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
      try {
        const info = await loadInfo();
        title.textContent = info.name;
        version.textContent = `Version ${info.version}`;
      } catch {
        version.textContent = '';
      }
      element.hidden = false;
      close.focus();
    },
  };
}
