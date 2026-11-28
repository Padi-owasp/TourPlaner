import type { Place } from '../plan/planStore';

/** The results dropdown of a place search field. */
export type PlaceListbox = {
  /** The dropdown element (`role="listbox"`), hidden while closed. */
  element: HTMLElement;
  /** Shows the places as options and opens the dropdown with no active option. */
  show(places: Place[]): void;
  /** Closes the dropdown and drops its options. */
  close(): void;
  /** Moves the active option by `step` (1 down, -1 up), staying within the list. */
  move(step: number): void;
  /** Returns the active option's place, if there is one. */
  activePlace(): Place | undefined;
  /** Tells whether the dropdown is open. */
  isOpen(): boolean;
};

/**
 * Creates the dropdown for the combobox `input`, keeping the input's `aria-expanded` and
 * `aria-activedescendant` in line. Clicking an option calls `onChoose` with its place.
 */
export function createPlaceListbox(input: HTMLInputElement, onChoose: (place: Place) => void): PlaceListbox {
  const element = document.createElement('ul');
  element.id = `${input.id}-listbox`;
  element.className = 'place-listbox';
  element.setAttribute('role', 'listbox');
  input.setAttribute('aria-controls', element.id);

  let places: Place[] = [];
  let active = -1;

  const options = () => [...element.children] as HTMLElement[];

  const setActive = (index: number): void => {
    active = index;
    options().forEach((option, i) => option.setAttribute('aria-selected', String(i === index)));
    if (index >= 0) {
      input.setAttribute('aria-activedescendant', options()[index].id);
    } else {
      input.removeAttribute('aria-activedescendant');
    }
  };

  const setOpen = (open: boolean): void => {
    element.hidden = !open;
    input.setAttribute('aria-expanded', String(open));
  };

  const renderOption = (place: Place, index: number): HTMLElement => {
    const option = document.createElement('li');
    option.id = `${element.id}-option-${index}`;
    option.className = 'place-option';
    option.setAttribute('role', 'option');
    const name = document.createElement('span');
    name.className = 'place-option__name';
    name.textContent = place.name;
    const detail = document.createElement('span');
    detail.className = 'place-option__detail';
    detail.textContent = place.area ? `${place.type} · ${place.area}` : place.type;
    option.append(name, detail);
    // Keeps the focus in the input, so a mouse choice is not undone by the input's blur handling.
    option.addEventListener('mousedown', (event) => event.preventDefault());
    option.addEventListener('click', () => onChoose(place));
    return option;
  };

  const show = (next: Place[]): void => {
    places = next;
    element.replaceChildren(...next.map(renderOption));
    setActive(-1);
    setOpen(true);
  };

  const close = (): void => {
    places = [];
    element.replaceChildren();
    setActive(-1);
    setOpen(false);
  };

  close();
  return {
    element,
    show,
    close,
    move: (step) => {
      if (places.length > 0) {
        setActive(Math.min(Math.max(active + step, 0), places.length - 1));
      }
    },
    activePlace: () => places[active],
    isOpen: () => !element.hidden,
  };
}
