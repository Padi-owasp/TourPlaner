import { sectionsOf } from '../plan/plan';
import type { Plan, PlanStore, SectionRef } from '../plan/planStore';
import { createLegSections, type LegSections } from './legSections';

/** What the panel can do with a leg: start defining it, highlight one of its sections on the map, and edit one. */
export type LegActions = {
  /** Starts defining the leg from `from` to `to`. */
  define(from: string, to: string): void;
  /** Highlights the section the ref points to; `undefined` ends the highlight. */
  highlight(ref: SectionRef | undefined): void;
  /** Opens the section the ref points to for editing. */
  edit(ref: SectionRef): void;
};

/** The collapsible section lists of the panel's legs, one per leg that has sections. */
export type LegLists = {
  /** The list of the leg's sections, created when needed and shown with the plan's sections. */
  listFor(from: string, to: string, plan: Plan, expand: boolean): HTMLElement;
  /** Drops the lists of legs that have no sections any more; that ends any highlight. */
  dropEmpty(plan: Plan): void;
  /** Drops all lists, so every list starts collapsed again; that ends any highlight. */
  clear(): void;
};

/** Creates the lists of leg sections whose changes go to the store and whose highlights and edits go to `actions`. */
export function createLegLists(store: PlanStore, actions: LegActions): LegLists {
  const lists = new Map<string, LegSections>();
  return {
    listFor(from, to, plan, expand) {
      const key = `${from}>${to}`;
      let list = lists.get(key);
      if (!list) {
        const created = createLegSections({
          remove: (index) => {
            const define = created.element.previousElementSibling?.querySelector<HTMLElement>('.define-leg');
            store.removeSection({ from, to, index });
            if (!lists.has(key)) define?.focus();
          },
          highlight: (index) => actions.highlight(index === undefined ? undefined : { from, to, index }),
          move: (index, gap) => store.moveSection({ from, to, index }, gap),
          edit: (index) => actions.edit({ from, to, index }),
        });
        lists.set(key, created);
        list = created;
      }
      list.show(sectionsOf(plan, from, to), expand);
      return list.element;
    },
    dropEmpty(plan) {
      for (const key of lists.keys()) {
        const [from, to] = key.split('>');
        if (sectionsOf(plan, from, to).length === 0) {
          lists.delete(key);
          actions.highlight(undefined);
        }
      }
    },
    clear() {
      lists.clear();
      actions.highlight(undefined);
    },
  };
}
