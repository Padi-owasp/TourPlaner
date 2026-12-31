import { enableDragReorder } from './dragReorder';
import { LEVEL_COLORS, type Section } from '../plan/section';

/** One leg's toggle row and list of sections. */
export type LegSections = {
  element: HTMLElement;
  /**
   * Shows the sections; with `expandIfGrown` the list expands when there are more than shown before.
   * The count is remembered on every call. Entries are rebuilt only when the array is another object.
   */
  show(sections: readonly Section[], expandIfGrown: boolean): void;
};

/** What a leg's section list reports, each with the index of the section. */
export type LegSectionActions = Readonly<{
  /** The entry's `×` button was clicked. */
  remove(index: number): void;
  /** The entry is pointed at or focused; `undefined` when it is left. */
  highlight(index: number | undefined): void;
  /** The entry was dragged by its handle and dropped in front of the entry at `gap`. */
  move(index: number, gap: number): void;
  /** The entry's `✎` button was clicked. */
  edit(index: number): void;
}>;

/**
 * Creates the collapsible list of a leg's sections, collapsed, reporting what the rider does with an
 * entry to `actions`. After a `✎` was clicked, the next rebuild gives that entry's `✎` the focus back
 * if the edit took it away (focus nowhere or on a hidden element, e.g. the closed leg mode bar). A focused
 * `✎` or `×` keeps the focus through a rebuild as long as the same route stays at its place.
 */
export function createLegSections(actions: LegSectionActions): LegSections {
  const element = document.createElement('div');
  element.className = 'leg-sections';
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'leg-sections__toggle';
  const arrow = document.createElement('span');
  arrow.setAttribute('aria-hidden', 'true');
  const count = document.createElement('span');
  toggle.append(arrow, count);
  const list = document.createElement('ol');
  list.className = 'leg-sections__list';
  const dropLine = document.createElement('div');
  dropLine.className = 'leg-sections__drop-line';
  dropLine.hidden = true;
  element.append(toggle, list, dropLine);

  let shown: readonly Section[] | undefined;
  let highlighted: number | undefined;
  /** The entry whose `✎` was clicked last, until the next rebuild. */
  let edited: number | undefined;
  const highlight = (index: number | undefined): void => {
    highlighted = index;
    actions.highlight(index);
  };
  const setExpanded = (expanded: boolean): void => {
    list.hidden = !expanded;
    toggle.setAttribute('aria-expanded', String(expanded));
    arrow.textContent = expanded ? '▾ ' : '▸ ';
  };
  toggle.addEventListener('click', () => setExpanded(toggle.getAttribute('aria-expanded') !== 'true'));
  setExpanded(false);
  enableDragReorder(list, dropLine, { handle: '.leg-sections__handle', row: '.leg-sections__entry' }, (key, gap) => {
    highlight(undefined);
    actions.move(Number(key), gap);
  });

  const entries = (): HTMLElement[] => [...list.children] as HTMLElement[];
  const entry = (section: Section, index: number): HTMLLIElement => {
    const item = document.createElement('li');
    item.className = 'leg-sections__entry';
    const handle = document.createElement('span');
    handle.className = 'leg-sections__handle';
    handle.draggable = true;
    handle.tabIndex = -1;
    handle.dataset.dragKey = String(index);
    handle.innerHTML = '<span aria-hidden="true">⠿</span>';
    const dot = document.createElement('span');
    dot.className = 'leg-sections__dot';
    dot.style.backgroundColor = LEVEL_COLORS[section.level];
    const label = document.createElement('span');
    label.className = 'leg-sections__label';
    label.textContent = section.ref ? `${section.ref} ${section.name}` : section.name;
    handle.title = `Move ${label.textContent}`;
    handle.setAttribute('aria-label', handle.title);
    const edit = button('leg-sections__edit', '✎', `Edit ${label.textContent}`, () => {
      edited = index;
      actions.edit(index);
    });
    const remove = button('leg-sections__remove', '×', `Remove ${label.textContent}`, () => {
      toggle.focus();
      highlight(undefined);
      actions.remove(index);
    });
    item.append(handle, dot, label, edit, remove);
    item.addEventListener('mouseenter', () => highlight(index));
    item.addEventListener('mouseleave', () => highlight(undefined));
    item.addEventListener('focusin', () => highlight(index));
    item.addEventListener('focusout', (event) => {
      if (!item.contains(event.relatedTarget as Node | null)) highlight(undefined);
    });
    return item;
  };

  /** Returns how to focus the now focused button of the same section again after a rebuild with `sections`. */
  const keepFocus = (sections: readonly Section[]): (() => void) | undefined => {
    const focused = document.activeElement;
    const index = entries().findIndex((item) => item.contains(focused));
    const kind = ['.leg-sections__edit', '.leg-sections__remove'].find((selector) => focused?.matches(selector));
    if (!kind || index < 0 || sections[index]?.routeId !== shown?.[index]?.routeId) return undefined;
    return () => entries()[index].querySelector<HTMLElement>(kind)?.focus();
  };

  return {
    element,
    show(sections, expandIfGrown) {
      if (sections === shown) return;
      if (expandIfGrown && sections.length > (shown?.length ?? 0)) setExpanded(true);
      const restoreFocus = keepFocus(sections);
      if (highlighted !== undefined) highlight(undefined);
      shown = sections;
      count.textContent = sections.length === 1 ? '1 section' : `${sections.length} sections`;
      const refocus = edited !== undefined && focusTakenAway() ? edited : undefined;
      edited = undefined;
      list.replaceChildren(...sections.map(entry));
      if (refocus !== undefined) entries()[refocus]?.querySelector<HTMLElement>('.leg-sections__edit')?.focus();
      else restoreFocus?.();
    },
  };
}

/** A button with the class and text, named for assistive technology and in its tooltip. */
function button(className: string, text: string, name: string, onClick: () => void): HTMLButtonElement {
  const element = document.createElement('button');
  element.type = 'button';
  element.className = className;
  element.textContent = text;
  element.title = name;
  element.setAttribute('aria-label', name);
  element.addEventListener('click', onClick);
  return element;
}

/** Whether the focus is nowhere, or on an element that is gone or hidden. */
function focusTakenAway(): boolean {
  const focused = document.activeElement;
  return !focused || focused === document.body || !focused.isConnected || focused.closest('[hidden]') !== null;
}
