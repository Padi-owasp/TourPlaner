import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Place } from '../../src/plan/place';
import { createPlanStore, type PlanStore } from '../../src/plan/planStore';
import { waypointFromPlace } from '../../src/plan/waypoint';
import type { Section } from '../../src/plan/section';
import { gapsOf } from '../../src/route/gaps';
import type { LegActions } from '../../src/ui/legLists';
import { renderWaypointPanel } from '../../src/ui/waypointPanel';

const place = (name: string, latitude: number, longitude: number): Place => ({
  name,
  type: 'City',
  area: 'Switzerland',
  latitude,
  longitude,
});
const zurich = place('Zürich', 47.37, 8.54);
const bern = place('Bern', 46.95, 7.45);
const thun = place('Thun', 46.75, 7.63);
const spiez = place('Spiez', 46.69, 7.68);
const olten = place('Olten', 47.35, 7.9);

/** Lets pending promise callbacks run. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

/** The accessible name of an element named by its content: its text without the parts hidden from assistive technology. */
function accessibleName(element: Element): string {
  const copy = element.cloneNode(true) as Element;
  copy.querySelectorAll('[aria-hidden="true"]').forEach((hidden) => hidden.remove());
  return copy.textContent ?? '';
}

describe('renderWaypointPanel Define leg', () => {
  let store: PlanStore;
  let onDefineLeg: ReturnType<typeof vi.fn<(from: string, to: string) => void>>;
  let panel: HTMLElement;
  const defineButtons = () =>
    [...panel.querySelectorAll<HTMLButtonElement>('button')].filter((button) => button.textContent === 'Define leg');

  beforeEach(() => {
    store = createPlanStore();
    onDefineLeg = vi.fn();
    panel = renderWaypointPanel(store, async (query) => [zurich, bern].filter((p) => p.name === query), {
      define: onDefineLeg,
      highlight: () => {},
      edit: () => {},
    });
    document.body.replaceChildren(panel);
  });

  it('offers Define leg between two set waypoints', () => {
    store.setEnd('start', waypointFromPlace(zurich));
    expect(defineButtons()).toHaveLength(0);

    store.setEnd('destination', waypointFromPlace(bern));
    expect(defineButtons()).toHaveLength(1);
  });

  it('offers no Define leg next to an empty stop field', () => {
    store.setEnd('start', waypointFromPlace(zurich));
    store.setEnd('destination', waypointFromPlace(bern));

    panel.querySelector<HTMLButtonElement>('.add-stop')!.click();

    expect(defineButtons()).toHaveLength(0);
  });

  it('calls onDefineLeg with both ids', () => {
    store.setEnd('start', waypointFromPlace(zurich));
    store.addStop(0, waypointFromPlace(thun));
    store.setEnd('destination', waypointFromPlace(bern));
    const { start, stops, destination } = store.plan();

    defineButtons()[1].click();

    expect(onDefineLeg).toHaveBeenCalledWith(stops[0].id, destination!.id);
    defineButtons()[0].click();
    expect(onDefineLeg).toHaveBeenLastCalledWith(start!.id, stops[0].id);
  });

  it('an end keeps its id when another place is chosen', async () => {
    store.setEnd('destination', waypointFromPlace(bern));
    const id = store.plan().destination!.id;
    const field = panel.querySelector<HTMLInputElement>('#place-search-destination')!;

    field.focus();
    field.value = 'Zürich';
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await settle();
    panel.querySelector<HTMLElement>('[role="option"]')!.click();

    expect(store.plan().destination).toMatchObject({ id, place: zurich });
  });

  it('shows no Define leg without a handler', () => {
    const plain = renderWaypointPanel(store, async () => []);
    store.setEnd('start', waypointFromPlace(zurich));
    store.setEnd('destination', waypointFromPlace(bern));

    expect([...plain.querySelectorAll('button')].some((b) => b.textContent === 'Define leg')).toBe(false);
  });
});

describe('renderWaypointPanel leg distance', () => {
  let store: PlanStore;
  let panel: HTMLElement;
  const distances = () => [...panel.querySelectorAll<HTMLElement>('.leg-distance')];
  /** What the rider sees of the distance, without the text meant for screen readers only. */
  const visibleText = (element: HTMLElement) => {
    const copy = element.cloneNode(true) as Element;
    copy.querySelectorAll('.visually-hidden').forEach((hidden) => hidden.remove());
    return copy.textContent;
  };
  const fillGaps = () => store.setFills(gapsOf(store.plan()).map(({ start, end }) => [start, end]));

  beforeEach(() => {
    store = createPlanStore();
    panel = renderWaypointPanel(store, async () => [], { define: () => {}, highlight: () => {}, edit: () => {} });
    document.body.replaceChildren(panel);
    store.setEnd('start', waypointFromPlace(zurich));
    store.setEnd('destination', waypointFromPlace(bern));
  });

  it('shows the distance between two set waypoints', () => {
    fillGaps();

    expect(distances()).toHaveLength(1);
    expect(visibleText(distances()[0]!)).toBe('95 km');
    expect(accessibleName(distances()[0]!)).toBe('95 km');
    expect(distances()[0]!.title).toBe('');
    expect(distances()[0]!.previousElementSibling!.textContent).toBe('Define leg');
  });

  it('marks a leg with an open gap', () => {
    expect(visibleText(distances()[0]!)).toBe('≥ 95 km');
    expect(distances()[0]!.title).toBe('at least 95 km');
    expect(accessibleName(distances()[0]!)).toBe('at least 95 km');
  });

  it('updates when a way arrives', () => {
    expect(visibleText(distances()[0]!)).toContain('≥');

    fillGaps();

    expect(visibleText(distances()[0]!)).not.toContain('≥');
  });

  it('shows no distance next to an empty stop field', () => {
    panel.querySelector<HTMLButtonElement>('.add-stop')!.click();

    expect(distances()).toHaveLength(0);
  });

  it('keeps the focus on Define leg when a way arrives', () => {
    const define = panel.querySelector<HTMLButtonElement>('.define-leg')!;
    define.focus();

    fillGaps();

    expect(document.activeElement).toBe(define);
  });
});

describe('renderWaypointPanel sections', () => {
  const section = (routeId: string, name: string, ref?: string): Section => ({
    routeId,
    name,
    level: 'national',
    ...(ref && { ref }),
    line: [
      [8, 47],
      [7, 46],
    ],
  });
  const aare = section('relation/1', 'Aare-Route', '8');
  const jura = section('relation/2', 'Jura-Route');
  let store: PlanStore;
  let highlight: ReturnType<typeof vi.fn<LegActions['highlight']>>;
  let edit: ReturnType<typeof vi.fn<LegActions['edit']>>;
  let panel: HTMLElement;
  let from: string;
  let to: string;
  const lists = () => [...panel.querySelectorAll<HTMLElement>('.leg-sections')];
  const toggle = () => panel.querySelector<HTMLButtonElement>('.leg-sections__toggle')!;
  const list = () => panel.querySelector<HTMLElement>('.leg-sections__list')!;
  const removeButton = (name: string) => panel.querySelector<HTMLButtonElement>(`[aria-label="Remove ${name}"]`)!;
  const render = () => {
    panel = renderWaypointPanel(store, async () => [], { define: () => {}, highlight, edit });
    const elsewhere = document.createElement('button');
    elsewhere.id = 'outside';
    document.body.replaceChildren(panel, elsewhere);
  };

  beforeEach(() => {
    store = createPlanStore();
    store.setEnd('start', waypointFromPlace(zurich));
    store.setEnd('destination', waypointFromPlace(bern));
    from = store.plan().start!.id;
    to = store.plan().destination!.id;
    highlight = vi.fn();
    edit = vi.fn();
    render();
  });

  it('has no list for a leg without sections', () => {
    expect(lists()).toHaveLength(0);
  });

  it('lists the sections of a leg below its buttons', () => {
    store.addSection(from, to, aare);
    store.addSection(from, to, jura);

    expect(lists()).toHaveLength(1);
    expect(lists()[0].previousElementSibling!.textContent).toContain('Define leg');
    expect(toggle().textContent).toContain('2 sections');
  });

  it('expands the list when a section is applied', () => {
    store.addSection(from, to, aare);

    expect(list().hidden).toBe(false);
  });

  it('starts collapsed after a load', () => {
    const plan = { ...store.plan(), legs: [{ from, to, sections: [aare] }] };
    store.load(plan);
    expect(list().hidden).toBe(true);

    store = createPlanStore(plan);
    render();
    expect(list().hidden).toBe(true);
  });

  it('collapses open lists when a tour with the same legs is loaded', () => {
    store.addSection(from, to, aare);
    expect(list().hidden).toBe(false);

    store.load({ ...store.plan(), legs: [{ from, to, sections: [aare, jura] }] });

    expect(list().hidden).toBe(true);
  });

  it('stays collapsed on later edits after a load', () => {
    store.load({ ...store.plan(), legs: [{ from, to, sections: [aare] }] });

    store.update(from, { name: 'Zurich' });

    expect(list().hidden).toBe(true);
  });

  it('removes a section with ×', () => {
    store.addSection(from, to, aare);
    store.addSection(from, to, jura);

    removeButton('8 Aare-Route').click();
    expect(store.plan().legs![0].sections).toEqual([jura]);

    removeButton('Jura-Route').click();
    expect(lists()).toHaveLength(0);
  });

  it('moves the focus to Define leg after the last section is removed', () => {
    store.addSection(from, to, aare);

    removeButton('8 Aare-Route').click();

    expect(document.activeElement!.textContent).toBe('Define leg');
  });

  it('tells the highlighted section', () => {
    store.addSection(from, to, aare);
    store.addSection(from, to, jura);

    panel.querySelectorAll('.leg-sections__entry')[1].dispatchEvent(new MouseEvent('mouseenter'));

    expect(highlight).toHaveBeenLastCalledWith({ from, to, index: 1 });
  });

  it('tells the section to edit', () => {
    store.addSection(from, to, aare);

    panel.querySelector<HTMLButtonElement>('[aria-label="Edit 8 Aare-Route"]')!.click();

    expect(edit).toHaveBeenCalledWith({ from, to, index: 0 });
  });

  it('hides the list while an empty stop field is open', () => {
    store.addSection(from, to, aare);
    panel.querySelector<HTMLButtonElement>('.add-stop')!.click();
    expect(lists().filter((element) => element.isConnected)).toHaveLength(0);

    document.getElementById('outside')!.focus();

    expect(lists()).toHaveLength(1);
    expect(list().hidden).toBe(false);
  });

  it('drops the list of a disappeared leg', () => {
    store.addSection(from, to, aare);
    panel.querySelector('.leg-sections__entry')!.dispatchEvent(new MouseEvent('mouseenter'));

    store.remove(to);
    expect(lists()).toHaveLength(0);
    expect(highlight).toHaveBeenLastCalledWith(undefined);

    const stop = waypointFromPlace(thun);
    store.setEnd('destination', stop);
    store.addSection(from, stop.id, jura);
    expect(lists()).toHaveLength(1);
    expect(list().hidden).toBe(false);
  });

  it('keeps an open empty stop field when the focus moves to a section handle', () => {
    const stop = waypointFromPlace(thun);
    store.addStop(0, stop);
    store.addSection(from, stop.id, aare);
    panel.querySelectorAll<HTMLButtonElement>('.add-stop:not(.define-leg)')[1]!.click();
    const handle = panel.querySelector<HTMLElement>('.leg-sections__handle')!;
    expect(panel.querySelectorAll('fieldset')).toHaveLength(4);

    handle.focus();

    expect(document.activeElement).toBe(handle);
    expect(panel.querySelectorAll('fieldset')).toHaveLength(4);
  });

  it('reorders the sections of a leg', () => {
    store.addSection(from, to, aare);
    store.addSection(from, to, jura);
    const entries = [...panel.querySelectorAll('.leg-sections__entry')];
    entries.forEach((entry, index) =>
      vi
        .spyOn(entry, 'getBoundingClientRect')
        .mockReturnValue({ top: index * 50, bottom: index * 50 + 40, left: 0, right: 100 } as DOMRect),
    );
    const fire = (target: EventTarget, type: string, clientY = 0) => {
      const event = new Event(type, { bubbles: true, cancelable: true });
      Object.defineProperty(event, 'clientY', { value: clientY });
      target.dispatchEvent(event);
    };

    fire(entries[1]!.querySelector('.leg-sections__handle')!, 'dragstart');
    fire(list(), 'drop', 5);

    expect(store.plan().legs![0].sections).toEqual([jura, aare]);
    expect(list().hidden).toBe(false);
  });

  it('expands the lists of legs made by a split', () => {
    const long: Section = {
      ...aare,
      line: [
        [8.54, 47.37],
        [8.0, 47.0],
        [7.63, 46.75],
        [7.45, 46.95],
      ],
    };
    store.addSection(from, to, long);
    toggle().click();
    expect(list().hidden).toBe(true);

    store.addStop(0, waypointFromPlace(thun));

    expect(lists()).toHaveLength(2);
    expect([...panel.querySelectorAll<HTMLElement>('.leg-sections__list')].map((l) => l.hidden)).toEqual([false, false]);
  });
});

describe('renderWaypointPanel', () => {
  let store: PlanStore;
  let search: ReturnType<typeof vi.fn<(query: string) => Promise<Place[]>>>;
  let panel: HTMLElement;

  const groups = () => [...panel.querySelectorAll('[role="group"], fieldset')];
  const groupNames = () => groups().map((group) => accessibleName(group.querySelector('legend')!));
  const group = (name: string) => groups().find((candidate) => accessibleName(candidate.querySelector('legend')!) === name)!;
  const input = (name: string) => group(name).querySelector('input')!;
  const addStopButtons = () =>
    [...panel.querySelectorAll<HTMLButtonElement>('button')].filter((button) => button.textContent === '+ Add stop');
  const outside = () => document.getElementById('outside')!;

  const chooseIn = async (name: string, text: string) => {
    const field = input(name);
    field.focus();
    field.value = text;
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await settle();
    group(name).querySelector<HTMLElement>('[role="option"]')!.click();
  };

  beforeEach(() => {
    store = createPlanStore();
    search = vi.fn(async (query: string) => [zurich, bern, thun, spiez, olten].filter((p) => p.name === query));
    panel = renderWaypointPanel(store, search);
    const elsewhere = document.createElement('button');
    elsewhere.id = 'outside';
    document.body.replaceChildren(panel, elsewhere);
  });

  it('holds a Start and a Destination field under the title Waypoints, linked by one + Add stop', () => {
    expect(panel.querySelector('h2')!.textContent).toBe('Waypoints');
    expect(groupNames()).toEqual(['Start', 'Destination']);
    expect([...panel.querySelectorAll('input')].map((field) => field.id)).toEqual([
      'place-search-start',
      'place-search-destination',
    ]);
    expect(addStopButtons()).toHaveLength(1);
  });

  it('sets and removes the ends of the plan', async () => {
    await chooseIn('Destination', 'Bern');

    expect(store.plan().destination?.place).toEqual(bern);
    expect(store.plan().start).toBeUndefined();
    group('Destination').querySelector<HTMLButtonElement>('button[aria-label="Remove"]')!.click();
    expect(store.plan().destination).toBeUndefined();
  });

  it('shows the stops numbered between Start and Destination with + Add stop between neighbours', () => {
    store.setEnd('start', waypointFromPlace(zurich));
    store.addStop(0, waypointFromPlace(thun));
    store.addStop(1, waypointFromPlace(spiez));
    store.setEnd('destination', waypointFromPlace(bern));

    expect(groupNames()).toEqual(['Start', 'Stop 1', 'Stop 2', 'Destination']);
    expect(input('Stop 1').value).toBe('Thun');
    expect(input('Stop 2').value).toBe('Spiez');
    expect(addStopButtons()).toHaveLength(3);
    expect(group('Stop 2').querySelector('svg text')!.textContent).toBe('2');
  });

  it('opens a focused empty stop field at the position of + Add stop and renumbers later stops', () => {
    store.addStop(0, waypointFromPlace(thun));

    addStopButtons()[0].click();

    expect(groupNames()).toEqual(['Start', 'Stop 1', 'Stop 2', 'Destination']);
    expect(input('Stop 2').value).toBe('Thun');
    expect(input('Stop 1').value).toBe('');
    expect(document.activeElement).toBe(input('Stop 1'));
    expect(store.plan().stops).toHaveLength(1);
  });

  it('adds the chosen place as a stop at the position of the empty field', async () => {
    store.addStop(0, waypointFromPlace(thun));
    addStopButtons()[1].click();

    await chooseIn('Stop 2', 'Spiez');

    expect(store.plan().stops.map((stop) => stop.name)).toEqual(['Thun', 'Spiez']);
    expect(groupNames()).toEqual(['Start', 'Stop 1', 'Stop 2', 'Destination']);
    expect(input('Stop 2').value).toBe('Spiez');
  });

  it.each(['', 'Spi'])('removes the empty stop field when the focus leaves it (text "%s")', (text) => {
    addStopButtons()[0].click();
    input('Stop 1').value = text;

    outside().focus();

    expect(groupNames()).toEqual(['Start', 'Destination']);
    expect(store.plan().stops).toHaveLength(0);
  });

  it('moves the focus back onto + Add stop between the same neighbours when it leaves the empty field backwards', () => {
    store.addStop(0, waypointFromPlace(thun));
    addStopButtons()[0].click();

    addStopButtons()[0].focus();

    expect(groupNames()).toEqual(['Start', 'Stop 1', 'Destination']);
    expect(document.activeElement).toBe(addStopButtons()[0]);
  });

  it('focuses the new stop after choosing a place in the empty stop field', async () => {
    addStopButtons()[0].click();

    await chooseIn('Stop 1', 'Spiez');

    expect(document.activeElement).toBe(input('Stop 1'));
    expect(input('Stop 1').value).toBe('Spiez');
  });

  it('adds the chosen place where the empty stop field is shown after the stops changed', async () => {
    const thunStop = waypointFromPlace(thun);
    store.addStop(0, thunStop);
    addStopButtons()[1].click();
    store.remove(thunStop.id);
    store.addStop(0, waypointFromPlace(olten));
    const emptyName = groupNames().find((name) => name.startsWith('Stop') && input(name).value === '')!;

    await chooseIn(emptyName, 'Spiez');

    expect(input(emptyName).value).toBe('Spiez');
  });

  it('replaces the empty stop field on a second + Add stop', () => {
    store.addStop(0, waypointFromPlace(thun));
    addStopButtons()[0].click();

    addStopButtons().at(-1)!.click();

    expect(groupNames()).toEqual(['Start', 'Stop 1', 'Stop 2', 'Destination']);
    expect(input('Stop 1').value).toBe('Thun');
    expect(input('Stop 2').value).toBe('');
    expect(document.activeElement).toBe(input('Stop 2'));
  });

  it('keeps the focus in a stop field after choosing a new place', async () => {
    store.addStop(0, waypointFromPlace(thun));
    const field = input('Stop 1');

    await chooseIn('Stop 1', 'Olten');

    expect(store.plan().stops.map((stop) => stop.name)).toEqual(['Olten']);
    expect(input('Stop 1')).toBe(field);
    expect(document.activeElement).toBe(field);
  });

  it('removes a stop with its Remove button', () => {
    store.addStop(0, waypointFromPlace(thun));
    store.addStop(1, waypointFromPlace(spiez));

    group('Stop 1').querySelector<HTMLButtonElement>('button[aria-label="Remove"]')!.click();

    expect(store.plan().stops.map((stop) => stop.name)).toEqual(['Spiez']);
    expect(groupNames()).toEqual(['Start', 'Stop 1', 'Destination']);
  });

  it('releases the field of a removed stop', async () => {
    const thunStop = waypointFromPlace(thun);
    store.addStop(0, thunStop);
    const removedField = input('Stop 1');
    removedField.focus();
    removedField.value = 'Olten';
    removedField.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));

    store.remove(thunStop.id);
    await settle();

    expect(removedField.value).toBe('Olten');
    expect(removedField.closest('fieldset')!.querySelectorAll('[role="option"]')).toHaveLength(0);
  });

  it('shows a drag handle for every set waypoint in tour order, none for empty fields', async () => {
    const handles = () => [...panel.querySelectorAll<HTMLElement>('.place-search__handle')];
    const shownIds = () => handles().filter((handle) => !handle.hidden).map((handle) => handle.dataset.dragKey);
    await chooseIn('Start', 'Zürich');
    addStopButtons()[0]!.click();
    await chooseIn('Stop 1', 'Thun');
    addStopButtons()[1]!.click();
    await chooseIn('Stop 2', 'Spiez');

    const plan = store.plan();
    expect(shownIds()).toEqual([plan.start!.id, plan.stops[0]!.id, plan.stops[1]!.id]);
    expect(group('Destination').querySelector<HTMLElement>('.place-search__handle')!.hidden).toBe(true);

    addStopButtons()[0]!.click();
    expect(group('Stop 1').querySelector<HTMLElement>('.place-search__handle')!.hidden).toBe(true);
  });

  it('moves a waypoint dropped on the list', async () => {
    await chooseIn('Start', 'Zürich');
    await chooseIn('Destination', 'Bern');
    const fields = [...panel.querySelectorAll('fieldset')];
    vi.spyOn(fields[0]!, 'getBoundingClientRect').mockReturnValue({ top: 0, bottom: 40 } as DOMRect);
    vi.spyOn(fields[1]!, 'getBoundingClientRect').mockReturnValue({ top: 50, bottom: 90 } as DOMRect);
    const fire = (target: EventTarget, type: string, clientY = 0) => {
      const event = new Event(type, { bubbles: true, cancelable: true });
      Object.defineProperty(event, 'clientY', { value: clientY });
      target.dispatchEvent(event);
    };

    fire(group('Destination').querySelector('.place-search__handle')!, 'dragstart');
    fire(panel.querySelector('.waypoint-panel__fields')!, 'drop', 5);

    expect(store.plan().start?.place).toEqual(bern);
    expect(store.plan().destination?.place).toEqual(zurich);
  });

  it('keeps an open empty stop field when the focus moves to a handle and closes it once the drag starts', async () => {
    await chooseIn('Start', 'Zürich');
    await chooseIn('Destination', 'Bern');
    addStopButtons()[0]!.click();
    const handle = group('Destination').querySelector<HTMLElement>('.place-search__handle')!;

    handle.focus();
    expect(document.activeElement).toBe(handle);
    expect(groupNames()).toEqual(['Start', 'Stop 1', 'Destination']);

    handle.dispatchEvent(new Event('dragstart', { bubbles: true }));
    expect(groupNames()).toEqual(['Start', 'Destination']);
  });

  it('closes an open empty stop field when a handle is clicked without dragging', async () => {
    await chooseIn('Start', 'Zürich');
    addStopButtons()[0]!.click();
    const handle = group('Start').querySelector<HTMLElement>('.place-search__handle')!;

    handle.focus();
    handle.click();

    expect(groupNames()).toEqual(['Start', 'Destination']);
  });

  describe('Turn tour around', () => {
    const turnButton = () => panel.querySelector<HTMLButtonElement>('button.add-stop.turn-around')!;

    it('offers Turn tour around with two waypoints', () => {
      expect(turnButton().textContent).toBe('Turn tour around');
      expect(turnButton().hidden).toBe(true);
      store.setEnd('start', waypointFromPlace(zurich));
      expect(turnButton().hidden).toBe(true);
      store.setEnd('destination', waypointFromPlace(bern));
      expect(turnButton().hidden).toBe(false);
      store.remove(store.plan().destination!.id);
      expect(turnButton().hidden).toBe(true);
    });

    it('turns the tour around', () => {
      store.setEnd('start', waypointFromPlace(zurich));
      store.setEnd('destination', waypointFromPlace(bern));
      store.addStop(0, waypointFromPlace(thun));

      turnButton().click();

      expect(input('Start').value).toBe('Bern');
      expect(input('Stop 1').value).toBe('Thun');
      expect(input('Destination').value).toBe('Zürich');
    });

    it('keeps the focus when Turn tour around is pressed', () => {
      const event = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
      turnButton().dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true);
    });
  });
});
