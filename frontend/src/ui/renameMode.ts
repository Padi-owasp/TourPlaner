import type { PlanStore } from '../plan/planStore';
import type { Waypoint } from '../plan/waypoint';

/** Lets the rider edit the name of a field's waypoint in its input instead of searching. */
export type RenameMode = {
  /** Tells whether the input currently edits the name. */
  isActive(): boolean;
  /** Puts the waypoint's name into the input, selected for editing; does nothing while already renaming. */
  start(): void;
  /** Gives the waypoint the edited name; a blank or unchanged name cancels instead. */
  save(): void;
  /** Leaves name editing without changing the waypoint. */
  cancel(): void;
};

/**
 * Creates the rename mode of a search field. While active, the field carries the class
 * `place-search--renaming`; when it ends, `onEnd` redraws the input from the waypoint.
 */
export function createRenameMode(
  field: HTMLElement,
  input: HTMLInputElement,
  store: PlanStore,
  current: () => Waypoint | undefined,
  onEnd: () => void,
): RenameMode {
  let active = false;

  const finish = (): void => {
    active = false;
    field.classList.remove('place-search--renaming');
    onEnd();
  };

  return {
    isActive: () => active,
    start: () => {
      const waypoint = current();
      if (!waypoint || active) {
        return;
      }
      active = true;
      field.classList.add('place-search--renaming');
      input.value = waypoint.name;
      input.focus();
      input.select();
    },
    save: () => {
      const waypoint = current();
      const name = input.value.trim();
      active = false;
      if (waypoint && name && name !== waypoint.name) {
        store.update(waypoint.id, { name, nameSource: 'rider' });
      }
      finish();
    },
    cancel: () => {
      if (active) {
        finish();
      }
    },
  };
}
