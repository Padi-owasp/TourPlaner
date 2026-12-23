import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LEVEL_COLORS, type Section } from '../../src/plan/section';
import { createLegSections, type LegSections } from '../../src/ui/legSections';

const section = (routeId: string, name: string, ref?: string): Section => ({
  routeId,
  name,
  level: ref ? 'national' : 'regional',
  ...(ref && { ref }),
  line: [
    [8, 47],
    [7, 46],
  ],
});
const aare = section('relation/1', 'Aare-Route', '8');
const jura = section('relation/2', 'Jura-Route');
const rhone = section('relation/3', 'Rhone-Route', '1');

/** The text of an element without the parts hidden from assistive technology. */
function accessibleText(element: Element): string {
  const copy = element.cloneNode(true) as Element;
  copy.querySelectorAll('[aria-hidden="true"]').forEach((hidden) => hidden.remove());
  return copy.textContent!.trim();
}

describe('createLegSections', () => {
  let onRemove: ReturnType<typeof vi.fn<(index: number) => void>>;
  let onHighlight: ReturnType<typeof vi.fn<(index: number | undefined) => void>>;
  let onMove: ReturnType<typeof vi.fn<(index: number, gap: number) => void>>;
  let onEdit: ReturnType<typeof vi.fn<(index: number) => void>>;
  let sections: LegSections;
  const toggle = () => sections.element.querySelector<HTMLButtonElement>('.leg-sections__toggle')!;
  const list = () => sections.element.querySelector<HTMLElement>('.leg-sections__list')!;
  const entries = () => [...sections.element.querySelectorAll<HTMLElement>('.leg-sections__entry')];
  const removeButton = (name: string) =>
    [...sections.element.querySelectorAll<HTMLButtonElement>('.leg-sections__remove')].find(
      (button) => button.getAttribute('aria-label') === `Remove ${name}`,
    )!;

  beforeEach(() => {
    onRemove = vi.fn();
    onHighlight = vi.fn();
    onMove = vi.fn();
    onEdit = vi.fn();
    sections = createLegSections({ remove: onRemove, highlight: onHighlight, move: onMove, edit: onEdit });
    document.body.replaceChildren(sections.element);
  });

  const editButtons = () => [...sections.element.querySelectorAll<HTMLButtonElement>('.leg-sections__edit')];

  it('names the edit button after the section', () => {
    sections.show([aare, jura], false);

    expect(editButtons().map((button) => button.getAttribute('aria-label'))).toEqual(['Edit 8 Aare-Route', 'Edit Jura-Route']);
    expect(editButtons().map((button) => button.title)).toEqual(['Edit 8 Aare-Route', 'Edit Jura-Route']);
    expect(editButtons()[0].textContent).toBe('✎');
    expect(editButtons()[0].nextElementSibling).toBe(removeButton('8 Aare-Route'));
  });

  it('reports the edited section', () => {
    sections.show([aare, jura], false);

    editButtons()[1].click();

    expect(onEdit).toHaveBeenCalledWith(1);
  });

  it('gives the focus back to the edited entry when the edit took it away', () => {
    sections.show([aare, jura], true);
    editButtons()[1].click();
    const bar = document.createElement('div');
    const apply = document.createElement('button');
    bar.append(apply);
    document.body.append(bar);
    apply.focus();
    bar.hidden = true;

    sections.show([aare, { ...jura }], true);

    expect(document.activeElement).toBe(editButtons()[1]);
  });

  it('keeps the focus on the same button when a section is adjusted', () => {
    sections.show([aare, jura], true);
    editButtons()[1].focus();

    sections.show([aare, { ...jura }], true);

    expect(document.activeElement).toBe(editButtons()[1]);
    expect(onHighlight).toHaveBeenLastCalledWith(1);
  });

  it('does not move the focus to another section', () => {
    sections.show([aare, jura], true);
    editButtons()[1].focus();

    sections.show([jura, aare], true);

    expect(document.activeElement).toBe(document.body);
  });

  it('leaves the focus alone on other rebuilds', () => {
    const outside = document.createElement('button');
    document.body.append(outside);
    sections.show([aare, jura], true);
    editButtons()[1].click();
    outside.focus();
    sections.show([aare, { ...jura }], true);
    expect(document.activeElement).toBe(outside);

    sections.element.querySelectorAll<HTMLElement>('.leg-sections__handle')[0].focus();
    sections.show([{ ...jura }, aare], true);
    expect(editButtons()).not.toContain(document.activeElement);
  });

  it('names the number of sections', () => {
    sections.show([aare], false);
    expect(accessibleText(toggle())).toBe('1 section');

    sections.show([aare, jura], false);
    expect(accessibleText(toggle())).toBe('2 sections');
  });

  it('starts collapsed and toggles', () => {
    sections.show([aare], false);
    expect(list().hidden).toBe(true);
    expect(toggle().getAttribute('aria-expanded')).toBe('false');
    expect(toggle().textContent).toContain('▸');

    toggle().click();
    expect(list().hidden).toBe(false);
    expect(toggle().getAttribute('aria-expanded')).toBe('true');
    expect(toggle().textContent).toContain('▾');

    toggle().click();
    expect(list().hidden).toBe(true);
  });

  it('lists the sections in order', () => {
    sections.show([aare, jura], false);

    expect(entries().map((entry) => entry.querySelector('.leg-sections__label')!.textContent)).toEqual([
      '8 Aare-Route',
      'Jura-Route',
    ]);
    const expected = document.createElement('span');
    expected.style.backgroundColor = LEVEL_COLORS.national;
    expect(entries()[0].querySelector<HTMLElement>('.leg-sections__dot')!.style.backgroundColor).toBe(
      expected.style.backgroundColor,
    );
    expect(removeButton('Jura-Route').textContent).toBe('×');
  });

  it('expands when sections grow', () => {
    sections.show([aare], true);
    expect(list().hidden).toBe(false);
    toggle().click();

    sections.show([aare], true);
    expect(list().hidden).toBe(true);
    sections.show([aare, jura], true);
    expect(list().hidden).toBe(false);
    toggle().click();
    sections.show([aare, jura, rhone], false);
    expect(list().hidden).toBe(true);
    sections.show([aare, jura, rhone], true);
    expect(list().hidden).toBe(true);
  });

  it('highlights on hover and focus', () => {
    sections.show([aare, jura], true);

    entries()[1].dispatchEvent(new MouseEvent('mouseenter'));
    expect(onHighlight).toHaveBeenLastCalledWith(1);
    entries()[1].dispatchEvent(new MouseEvent('mouseleave'));
    expect(onHighlight).toHaveBeenLastCalledWith(undefined);
    removeButton('8 Aare-Route').focus();
    expect(onHighlight).toHaveBeenLastCalledWith(0);
  });

  it('keeps entries for the same sections', () => {
    const shown = [aare, jura];
    sections.show(shown, true);
    const button = removeButton('Jura-Route');
    button.focus();
    onHighlight.mockClear();

    sections.show(shown, true);
    expect(document.activeElement).toBe(button);
    expect(onHighlight).not.toHaveBeenCalled();

    sections.show([aare, jura], true);
    expect(button.isConnected).toBe(false);
    expect(onHighlight).toHaveBeenCalledWith(undefined);
  });

  it('ends the highlight when an entry is removed', () => {
    sections.show([aare, jura], true);
    const calls: string[] = [];
    onHighlight.mockImplementation((index) => void calls.push(`highlight ${index}`));
    onRemove.mockImplementation((index) => void calls.push(`remove ${index}`));

    removeButton('8 Aare-Route').click();

    expect(calls.at(-2)).toBe('highlight undefined');
    expect(calls.at(-1)).toBe('remove 0');
    expect(document.activeElement).toBe(toggle());
  });

  it('names the drag handle after the section', () => {
    sections.show([aare, jura], false);
    const handles = [...sections.element.querySelectorAll<HTMLElement>('.leg-sections__handle')];
    expect(handles.map((handle) => handle.getAttribute('aria-label'))).toEqual(['Move 8 Aare-Route', 'Move Jura-Route']);
    expect(handles.map((handle) => handle.title)).toEqual(['Move 8 Aare-Route', 'Move Jura-Route']);
    expect(handles.map((handle) => handle.dataset.dragKey)).toEqual(['0', '1']);
    expect(handles[0]!.draggable).toBe(true);
    expect(handles[0]!.tabIndex).toBe(-1);
  });

  it('moves a dragged entry to the gap it is dropped in', () => {
    sections.show([aare, jura, rhone], true);
    entries().forEach((entry, index) =>
      vi
        .spyOn(entry, 'getBoundingClientRect')
        .mockReturnValue({ top: index * 50, bottom: index * 50 + 40, left: 0, right: 100 } as DOMRect),
    );
    const fire = (target: EventTarget, type: string, clientY = 0): void => {
      const event = new Event(type, { bubbles: true, cancelable: true });
      Object.defineProperty(event, 'clientY', { value: clientY });
      target.dispatchEvent(event);
    };

    fire(entries()[2]!.querySelector('.leg-sections__handle')!, 'dragstart');
    fire(list(), 'dragover', 5);
    expect(sections.element.querySelector<HTMLElement>('.leg-sections__drop-line')!.hidden).toBe(false);
    fire(list(), 'drop', 5);

    expect(onMove).toHaveBeenCalledWith(2, 0);
    expect(onHighlight).toHaveBeenLastCalledWith(undefined);
  });
});
