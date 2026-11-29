import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PlaceSearchUnavailableError } from '../../src/api/backendApi';
import type { Place } from '../../src/plan/place';
import { createPlanStore, type PlanStore } from '../../src/plan/planStore';
import { type PinKind, pendingWaypoint, waypointFromPlace } from '../../src/plan/waypoint';
import { createPlaceSearchField, type WaypointSlot } from '../../src/ui/placeSearchField';

const bern: Place = { name: 'Bern', type: 'City', area: 'Switzerland', latitude: 46.95, longitude: 7.45 };
const bernBE: Place = { name: 'Bern', type: 'Administrative', area: 'Bern, Switzerland', latitude: 46.9, longitude: 7.5 };
const basel: Place = { name: 'Basel', type: 'City', area: 'Switzerland', latitude: 47.56, longitude: 7.59 };
const pass: Place = { name: 'Grimsel Pass', type: 'Pass', area: '', latitude: 46.56, longitude: 8.33 };

const NOT_FOUND = "No place found for 'Brn'. Check the spelling or try a nearby town.";
const UNAVAILABLE = 'Place search is not available right now. Please try again in a moment.';

type PendingSearch = { query: string; resolve: (places: Place[]) => void; reject: (error: unknown) => void };

/** Lets pending promise callbacks run. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('createPlaceSearchField', () => {
  let store: PlanStore;
  let pending: PendingSearch[];
  let search: ReturnType<typeof vi.fn<(query: string) => Promise<Place[]>>>;
  let field: HTMLElement;
  let dispose: () => void;
  let relabel: (label: string, pin: PinKind) => void;

  const input = () => field.querySelector<HTMLInputElement>('input')!;
  const searchButton = () => field.querySelector<HTMLButtonElement>('button[aria-label="Search"]')!;
  const removeButton = () => field.querySelector<HTMLButtonElement>('button[aria-label="Remove"]')!;
  const listbox = () => field.querySelector<HTMLElement>('[role="listbox"]')!;
  const options = () => [...field.querySelectorAll<HTMLElement>('[role="option"]')];
  const message = () => field.querySelector<HTMLElement>('[role="status"]')!;
  const press = (key: string) => input().dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));

  const typeAndEnter = (text: string) => {
    input().focus();
    input().value = text;
    press('Enter');
  };

  const searchWith = async (text: string, places: Place[]) => {
    typeAndEnter(text);
    pending.at(-1)!.resolve(places);
    await settle();
  };

  beforeEach(() => {
    document.body.replaceChildren();
    store = createPlanStore();
    pending = [];
    search = vi.fn(
      (query: string) => new Promise<Place[]>((resolve, reject) => pending.push({ query, resolve, reject })),
    );
    const slot: WaypointSlot = {
      key: 'start',
      label: 'Start',
      pin: { kind: 'start' },
      current: (plan) => plan.start,
      choose: (place) => store.setEnd('start', waypointFromPlace(place)),
      clear: () => {
        const start = store.plan().start;
        if (start) {
          store.remove(start.id);
        }
      },
    };
    ({ element: field, dispose, relabel } = createPlaceSearchField(slot, store, search));
    document.body.append(field);
  });

  it('labels the input and links it to the dropdown', () => {
    const label = field.querySelector('label')!;
    expect(label.textContent).toBe('Start');
    expect(label.htmlFor).toBe(input().id);
    expect(input().id).toBe('place-search-start');
    expect(input().getAttribute('aria-controls')).toBe(listbox().id);
    expect(input().getAttribute('aria-expanded')).toBe('false');
  });

  it('is a group named by its label with the small start pin in front', () => {
    const legend = field.querySelector('legend')!;
    expect(field.tagName).toBe('FIELDSET');
    expect(legend.querySelector('label')).toBe(field.querySelector('label'));
    expect(legend.querySelector('.waypoint-label-pin--start svg[aria-hidden="true"]')).not.toBeNull();
  });

  it('shows the drag handle only while the field holds a waypoint', () => {
    const handle = () => field.querySelector<HTMLElement>('.place-search__handle')!;
    expect(handle().hidden).toBe(true);
    expect(handle().getAttribute('draggable')).toBe('true');
    expect(handle().title).toBe('Drag to reorder');
    expect(handle().getAttribute('aria-label')).toBe('Drag to reorder');

    const first = waypointFromPlace(bern);
    store.setEnd('start', first);
    expect(handle().hidden).toBe(false);
    expect(handle().dataset.waypointId).toBe(first.id);

    const second = waypointFromPlace(basel);
    store.setEnd('start', second);
    expect(handle().dataset.waypointId).toBe(second.id);

    store.remove(second.id);
    expect(handle().hidden).toBe(true);
  });

  it('changes label and pin when relabelled', () => {
    relabel('Stop 2', { kind: 'stop', number: 2 });
    expect(field.querySelector('label')!.textContent).toBe('Stop 2');
    expect(field.querySelector('.waypoint-label-pin--stop svg text')!.textContent).toBe('2');
    expect(field.querySelector('.waypoint-label-pin--start')).toBeNull();
  });

  it('keeps the pin when relabelled with the same label and pin', () => {
    const pin = field.querySelector('.waypoint-label-pin');
    relabel('Start', { kind: 'start' });
    expect(field.querySelector('.waypoint-label-pin')).toBe(pin);
  });

  it('shows the pending name while the name is looked up', () => {
    store.setEnd('start', pendingWaypoint({ latitude: 46.7, longitude: 7.7 }));
    expect(input().value).toBe('Looking up name…');
  });

  it('ignores the answer of a search running when disposed', async () => {
    typeAndEnter('Bern');
    dispose();
    pending[0].resolve([bern]);
    await settle();
    expect(listbox().hidden).toBe(true);
  });

  it('searches the input text on Enter and is busy while waiting', async () => {
    typeAndEnter('Bern');
    expect(search).toHaveBeenCalledWith('Bern');
    expect(field.getAttribute('aria-busy')).toBe('true');
    pending[0].resolve([bern]);
    await settle();
    expect(field.getAttribute('aria-busy')).toBe('false');
  });

  it('searches the input text with the Search button', () => {
    input().focus();
    input().value = 'Bern';
    searchButton().click();
    expect(search).toHaveBeenCalledWith('Bern');
    expect(field.getAttribute('aria-busy')).toBe('true');
  });

  it('shows the results of the Search button even when the input was not focused', async () => {
    input().value = 'Bern';
    searchButton().click();
    pending[0].resolve([bern]);
    await settle();
    expect(document.activeElement).toBe(input());
    expect(options().map((option) => option.textContent)).toEqual(['BernCity · Switzerland']);
  });

  it('cancels a pending search when the text is edited', async () => {
    typeAndEnter('Bern');
    input().value = 'Basel';
    input().dispatchEvent(new Event('input', { bubbles: true }));
    expect(field.getAttribute('aria-busy')).toBe('false');
    pending[0].resolve([bern]);
    await settle();
    expect(listbox().hidden).toBe(true);
    expect(field.getAttribute('aria-busy')).toBe('false');
  });

  it('shows results as options and chooses one on click', async () => {
    await searchWith('Bern', [bern, bernBE]);
    expect(listbox().hidden).toBe(false);
    expect(input().getAttribute('aria-expanded')).toBe('true');
    expect(options().map((option) => option.textContent)).toEqual([
      'BernCity · Switzerland',
      'BernAdministrative · Bern, Switzerland',
    ]);

    options()[1].click();

    expect(store.plan().start?.place).toEqual(bernBE);
    expect(input().value).toBe('Bern');
    expect(listbox().hidden).toBe(true);
    expect(input().getAttribute('aria-expanded')).toBe('false');
  });

  it('mouse choice survives blur', async () => {
    store.setEnd('start', waypointFromPlace(basel));
    await searchWith('Bern', [bern]);
    const option = options()[0];

    const mousedown = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
    option.dispatchEvent(mousedown);
    input().blur();
    option.click();

    expect(mousedown.defaultPrevented).toBe(true);
    expect(store.plan().start?.place).toEqual(bern);
    expect(input().value).toBe('Bern');
  });

  it('option without area has no separator', async () => {
    await searchWith('Grimsel', [pass]);
    expect(options()[0].textContent).toBe('Grimsel PassPass');
    expect(options()[0].textContent).not.toContain('·');
  });

  it('moves the active option with the arrow keys and chooses it with Enter', async () => {
    await searchWith('Bern', [bern, bernBE]);
    const selected = () => options().map((option) => option.getAttribute('aria-selected'));

    press('ArrowDown');
    expect(selected()).toEqual(['true', 'false']);
    expect(input().getAttribute('aria-activedescendant')).toBe(options()[0].id);
    press('ArrowDown');
    expect(selected()).toEqual(['false', 'true']);
    press('ArrowUp');
    expect(selected()).toEqual(['true', 'false']);

    press('Enter');

    expect(store.plan().start?.place).toEqual(bern);
    expect(listbox().hidden).toBe(true);
    expect(input().hasAttribute('aria-activedescendant')).toBe(false);
    expect(search).toHaveBeenCalledOnce();
  });

  it('closes the dropdown on Escape and leaves the store unchanged', async () => {
    await searchWith('Bern', [bern]);
    press('ArrowDown');
    press('Escape');
    expect(listbox().hidden).toBe(true);
    expect(store.plan()).toEqual({ stops: [] });
  });

  it('reports an unknown place', async () => {
    store.setEnd('start', waypointFromPlace(basel));
    await searchWith('Brn', []);
    expect(message().textContent).toBe(NOT_FOUND);
    expect(listbox().hidden).toBe(true);
    expect(store.plan().start?.place).toEqual(basel);
  });

  it.each([new PlaceSearchUnavailableError(), new Error('boom')])('reports an unavailable search (%s)', async (error) => {
    store.setEnd('start', waypointFromPlace(basel));
    typeAndEnter('Bern');
    pending[0].reject(error);
    await settle();
    expect(message().textContent).toBe(UNAVAILABLE);
    expect(field.getAttribute('aria-busy')).toBe('false');
    expect(store.plan().start?.place).toEqual(basel);
  });

  it('clears the message when a new search starts', async () => {
    await searchWith('Brn', []);
    typeAndEnter('Bern');
    expect(message().textContent).toBe('');
  });

  it('ignores the failure of an outdated search', async () => {
    typeAndEnter('Bas');
    typeAndEnter('Bern');
    pending[1].resolve([bern]);
    await settle();
    pending[0].reject(new Error('late'));
    await settle();
    expect(message().textContent).toBe('');
    expect(options().map((option) => option.textContent)).toEqual(['BernCity · Switzerland']);
  });

  it('ignores results of an outdated search', async () => {
    typeAndEnter('Bas');
    typeAndEnter('Bern');
    pending[1].resolve([bern]);
    await settle();
    pending[0].resolve([basel]);
    await settle();
    expect(options().map((option) => option.textContent)).toEqual(['BernCity · Switzerland']);
    expect(field.getAttribute('aria-busy')).toBe('false');
  });

  it('restores the chosen name on blur', () => {
    store.setEnd('start', waypointFromPlace(basel));
    const listener = vi.fn();
    store.subscribe(listener);
    input().focus();
    input().value = 'Bas';
    input().blur();
    expect(input().value).toBe('Basel');
    expect(listener).not.toHaveBeenCalled();
  });

  it('restores the chosen name when focus leaves via the buttons', async () => {
    store.setEnd('start', waypointFromPlace(basel));
    await searchWith('Bas', [basel]);
    searchButton().focus();
    expect(input().value).toBe('Bas');
    expect(listbox().hidden).toBe(false);
    searchButton().blur();
    expect(input().value).toBe('Basel');
    expect(listbox().hidden).toBe(true);
  });

  it('does not open the dropdown when results arrive after focus left', async () => {
    typeAndEnter('Bern');
    input().blur();
    pending[0].resolve([bern]);
    await settle();
    expect(listbox().hidden).toBe(true);
    expect(field.getAttribute('aria-busy')).toBe('false');
  });

  it('searches the new text after editing instead of choosing a stale option', async () => {
    await searchWith('Bern', [bern]);
    press('ArrowDown');
    input().value = 'Basel';
    input().dispatchEvent(new Event('input', { bubbles: true }));
    press('Enter');
    expect(search).toHaveBeenLastCalledWith('Basel');
    expect(store.plan()).toEqual({ stops: [] });
  });

  it('lets the arrow keys act normally while the dropdown is closed', () => {
    const arrow = new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true });
    input().dispatchEvent(arrow);
    expect(arrow.defaultPrevented).toBe(false);
  });

  it('shows the Remove button only while a place is set and removes it', () => {
    expect(removeButton().hidden).toBe(true);
    store.setEnd('start', waypointFromPlace(basel));
    expect(removeButton().hidden).toBe(false);
    removeButton().click();
    expect(store.plan().start).toBeUndefined();
    expect(input().value).toBe('');
    expect(removeButton().hidden).toBe(true);
  });

  it('removes the place on Enter in an empty input without searching', () => {
    store.setEnd('start', waypointFromPlace(basel));
    typeAndEnter('  ');
    expect(store.plan().start).toBeUndefined();
    expect(search).not.toHaveBeenCalled();
  });

  it('redraws the input from the store', () => {
    store.setEnd('start', waypointFromPlace(bern));
    expect(input().value).toBe('Bern');
  });

  it('ignores changes of the other role', () => {
    input().value = 'Bas';
    store.setEnd('destination', waypointFromPlace(bern));
    expect(input().value).toBe('Bas');
  });

  it('closes the dropdown on a click outside', async () => {
    await searchWith('Bern', [bern]);
    document.body.click();
    expect(listbox().hidden).toBe(true);
  });

  it('shows the chosen name even when the rider typed something else', async () => {
    await searchWith('Grim', [pass]);
    options()[0].click();
    expect(input().value).toBe('Grimsel Pass');
  });

  it('empties the input on Remove even when the rider typed something else', () => {
    store.setEnd('start', waypointFromPlace(basel));
    input().focus();
    input().value = 'Bas';
    removeButton().click();
    expect(input().value).toBe('');
  });

  it('keeps the typed text when the store changes while the rider types', () => {
    input().focus();
    input().value = 'Gri';
    store.setEnd('start', waypointFromPlace(basel));
    expect(input().value).toBe('Gri');
    expect(removeButton().hidden).toBe(false);
    input().blur();
    expect(input().value).toBe('Basel');
  });

  it('redraws a focused input whose text is the shown name', () => {
    store.setEnd('start', waypointFromPlace(basel));
    input().focus();
    store.setEnd('start', waypointFromPlace(bern));
    expect(input().value).toBe('Bern');
  });

  it('no longer redraws after dispose', () => {
    dispose();
    store.setEnd('start', waypointFromPlace(bern));
    expect(input().value).toBe('');
    expect(removeButton().hidden).toBe(true);
  });

  it('no longer handles outside clicks after dispose', async () => {
    await searchWith('Bern', [bern]);
    dispose();
    document.body.click();
    expect(listbox().hidden).toBe(false);
  });
  describe('rename', () => {
    const renameButton = () => field.querySelector<HTMLButtonElement>('button[aria-label="Rename"]')!;
    const startRenaming = () => {
      store.setEnd('start', waypointFromPlace(basel));
      renameButton().click();
    };

    it('shows the Rename button only while a place is set', () => {
      expect(renameButton().hidden).toBe(true);
      store.setEnd('start', waypointFromPlace(basel));
      expect(renameButton().hidden).toBe(false);
      expect(renameButton().title).toBe('Rename');
    });

    it('switches the input to editing the name with the text selected', () => {
      startRenaming();
      expect(field.classList).toContain('place-search--renaming');
      expect(document.activeElement).toBe(input());
      expect(input().value).toBe('Basel');
      expect(input().selectionStart).toBe(0);
      expect(input().selectionEnd).toBe('Basel'.length);
    });

    it('saves the name given by the rider on Enter without searching', () => {
      startRenaming();
      input().value = ' Hotel Bären ';
      press('Enter');
      expect(store.plan().start).toMatchObject({ name: 'Hotel Bären', nameSource: 'rider', place: basel });
      expect(input().value).toBe('Hotel Bären');
      expect(field.classList).not.toContain('place-search--renaming');
      expect(search).not.toHaveBeenCalled();
    });

    it.each([
      ['Escape', 'Home', () => press('Escape')],
      ['blur', 'Home', () => input().blur()],
      ['Enter with a blank name', '   ', () => press('Enter')],
    ])('cancels on %s', (_case, text, finish) => {
      startRenaming();
      const before = store.plan();
      input().value = text;
      finish();
      expect(store.plan()).toBe(before);
      expect(input().value).toBe('Basel');
      expect(field.classList).not.toContain('place-search--renaming');
      expect(search).not.toHaveBeenCalled();
    });

    it('keeps a pending waypoint pending when Enter confirms the unchanged name', () => {
      store.setEnd('start', pendingWaypoint({ latitude: 46.95, longitude: 7.45 }));
      const before = store.plan();
      renameButton().click();
      press('Enter');
      expect(store.plan()).toBe(before);
      expect(store.plan().start).toMatchObject({ nameSource: 'pending' });
      expect(field.classList).not.toContain('place-search--renaming');
    });

    it('keeps a lookup name a lookup name when Enter confirms it unchanged', () => {
      store.setEnd('start', { ...pendingWaypoint({ latitude: 46.95, longitude: 7.45 }), name: 'near Spiez', nameSource: 'lookup' });
      const before = store.plan();
      renameButton().click();
      press('Enter');
      expect(store.plan()).toBe(before);
      expect(store.plan().start).toMatchObject({ name: 'near Spiez', nameSource: 'lookup' });
    });

    it('closes the dropdown when renaming starts', async () => {
      store.setEnd('start', waypointFromPlace(basel));
      await searchWith('Bern', [bern]);
      renameButton().click();
      expect(listbox().hidden).toBe(true);
    });

    it('keeps the edited text when Rename is clicked again', () => {
      startRenaming();
      input().value = 'Home';
      renameButton().click();
      expect(input().value).toBe('Home');
      expect(field.classList).toContain('place-search--renaming');
      expect(renameButton().hidden).toBe(true);
    });

    it('does not search with the Search button while renaming', () => {
      startRenaming();
      searchButton().click();
      expect(search).not.toHaveBeenCalled();
    });

    it('answer during rename keeps the edited text', () => {
      startRenaming();
      const id = store.plan().start!.id;
      store.update(id, { name: 'near Basel', nameSource: 'lookup' });
      expect(input().value).toBe('Basel');
      input().value = 'Home';
      store.update(id, { name: 'near Riehen', nameSource: 'lookup' });
      expect(input().value).toBe('Home');
      press('Enter');
      expect(store.plan().start).toMatchObject({ name: 'Home', nameSource: 'rider' });
    });
  });
});
