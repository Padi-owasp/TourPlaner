import type { LngLat } from '../plan/section';
import type { Position } from '../plan/waypoint';
import type { LegMode } from '../route/legMode';
import type { SectionEditor } from '../route/sectionEditor';

/** Which end of the section a handle marks. */
export type HandleRole = 'start' | 'end';

/** A handle shown on the map. */
export type HandleMarker = {
  /** Puts the handle at the point. */
  setAt(at: LngLat): void;
  /** Takes the handle off the map. */
  remove(): void;
};

/** Puts a draggable handle on the map; it reports where it is dragged to and where it is dropped. */
export type AddHandle = (
  role: HandleRole,
  at: LngLat,
  onDrag: (to: Position) => void,
  onDragEnd: (to: Position) => void,
) => HandleMarker;

/**
 * Shows the two handles of the section while the leg mode edits one. A dragged handle moves the
 * section at most once per `frame` and is kept on the route; `onSectionChange` is called after every
 * move, e.g. to redraw the section.
 */
export function createSectionHandles(
  addHandle: AddHandle,
  mode: LegMode,
  onSectionChange: () => void,
  frame: (callback: () => void) => void = (callback) => void requestAnimationFrame(callback),
): void {
  let shown: { editor: SectionEditor; markers: HandleMarker[] } | undefined;

  const show = (editor: SectionEditor): void => {
    const markers: HandleMarker[] = [];
    const handle = (role: HandleRole): HandleMarker => {
      const move = (to: Position): void => {
        if (role === 'start') editor.moveStart(to);
        else editor.moveEnd(to);
        markers[0].setAt(editor.start().at);
        markers[1].setAt(editor.end().at);
        onSectionChange();
      };
      let pending: Position | undefined;
      const onDrag = (to: Position): void => {
        if (pending === undefined) {
          frame(() => {
            if (pending !== undefined) move(pending);
            pending = undefined;
          });
        }
        pending = to;
      };
      const onDragEnd = (to: Position): void => {
        pending = undefined;
        move(to);
      };
      const at = role === 'start' ? editor.start().at : editor.end().at;
      return addHandle(role, at, onDrag, onDragEnd);
    };
    markers.push(handle('start'), handle('end'));
    shown = { editor, markers };
  };

  mode.subscribe((state) => {
    const editor = state.kind === 'editing' ? state.editor : undefined;
    if (shown?.editor === editor) return;
    shown?.markers.forEach((marker) => marker.remove());
    shown = undefined;
    if (editor) show(editor);
  });
}
