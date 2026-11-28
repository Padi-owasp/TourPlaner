import { LOGO_SVG, MENU_SVG } from './icons';

/**
 * Builds the sidebar header: menu button, logo and name.
 * The menu holds the entry "About TourPlaner", which hands the focus back to the menu button
 * and calls `onAbout`.
 * Escape or a click outside closes the menu.
 */
export function renderHeader(onAbout: () => void): HTMLElement {
  const header = document.createElement('div');
  header.className = 'header';

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'icon-button';
  button.setAttribute('aria-label', 'Menu');
  button.setAttribute('aria-haspopup', 'menu');
  button.title = 'Menu';
  button.innerHTML = MENU_SVG;

  const menu = document.createElement('div');
  menu.className = 'menu';
  menu.setAttribute('role', 'menu');

  const about = document.createElement('button');
  about.type = 'button';
  about.setAttribute('role', 'menuitem');
  about.textContent = 'About TourPlaner';
  menu.append(about);

  let isOpen = false;
  const setOpen = (open: boolean): void => {
    isOpen = open;
    menu.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
  };
  setOpen(false);

  button.addEventListener('click', (event) => {
    event.stopPropagation();
    setOpen(!isOpen);
  });
  about.addEventListener('click', () => {
    setOpen(false);
    button.focus();
    onAbout();
  });
  document.addEventListener('click', () => setOpen(false));
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      setOpen(false);
    }
  });

  const logo = document.createElement('span');
  logo.className = 'logo';
  logo.innerHTML = LOGO_SVG;

  const name = document.createElement('span');
  name.className = 'app-name';
  name.textContent = 'TourPlaner';

  header.append(button, menu, logo, name);
  return header;
}
