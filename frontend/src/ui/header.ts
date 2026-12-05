import { LOGO_SVG, MENU_SVG } from './icons';

/** What the entries of the header menu do. */
export type HeaderActions = {
  /** Called when the rider chooses "New tour". */
  onNewTour: () => void;
  /** Called when the rider chooses "Export tour". */
  onExport: () => void;
  /** Called when the rider chooses "Import tour". */
  onImport: () => void;
  /** Called when the rider chooses "About TourPlaner". */
  onAbout: () => void;
};

/**
 * Builds the sidebar header: menu button, logo and name.
 * The menu holds the entries "New tour", "Export tour", "Import tour" and "About TourPlaner". Choosing one closes the menu,
 * hands the focus back to the menu button and calls its action.
 * Escape or a click outside closes the menu.
 */
export function renderHeader(actions: HeaderActions): HTMLElement {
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
  const menuItem = (text: string, action: () => void): HTMLButtonElement => {
    const item = document.createElement('button');
    item.type = 'button';
    item.setAttribute('role', 'menuitem');
    item.textContent = text;
    item.addEventListener('click', () => {
      setOpen(false);
      button.focus();
      action();
    });
    return item;
  };
  menu.append(
    menuItem('New tour', actions.onNewTour),
    menuItem('Export tour', actions.onExport),
    menuItem('Import tour', actions.onImport),
    menuItem('About TourPlaner', actions.onAbout),
  );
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
