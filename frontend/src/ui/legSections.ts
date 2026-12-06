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

/**
 * Creates the collapsible list of a leg's sections, collapsed. Pointing at an entry or focusing it
 * reports its index to `onHighlight`, leaving it reports `undefined`; its `×` button reports the index
 * to `onRemove`. Dragging an entry by its handle reports its index and the gap it is dropped in to `onMove`.
 */
export function createLegSections(
  onRemove: (index: number) => void,
  onHighlight: (index: number | undefined) => void,
  onMove: (index: number, gap: number) => void,
): LegSections {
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
  const highlight = (index: number | undefined): void => {
    highlighted = index;
    onHighlight(index);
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
    onMove(Number(key), gap);
  });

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
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'leg-sections__remove';
    remove.textContent = '×';
    remove.setAttribute('aria-label', `Remove ${label.textContent}`);
    handle.title = `Move ${label.textContent}`;
    handle.setAttribute('aria-label', handle.title);
    remove.addEventListener('click', () => {
      toggle.focus();
      highlight(undefined);
      onRemove(index);
    });
    item.append(handle, dot, label, remove);
    item.addEventListener('mouseenter', () => highlight(index));
    item.addEventListener('mouseleave', () => highlight(undefined));
    item.addEventListener('focusin', () => highlight(index));
    item.addEventListener('focusout', (event) => {
      if (!item.contains(event.relatedTarget as Node | null)) highlight(undefined);
    });
    return item;
  };

  return {
    element,
    show(sections, expandIfGrown) {
      if (sections === shown) return;
      if (expandIfGrown && sections.length > (shown?.length ?? 0)) setExpanded(true);
      if (highlighted !== undefined) highlight(undefined);
      shown = sections;
      count.textContent = sections.length === 1 ? '1 section' : `${sections.length} sections`;
      list.replaceChildren(...sections.map(entry));
    },
  };
}
