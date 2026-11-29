/** The vertical extent of a field in the list. */
export type RowBox = { top: number; bottom: number };

/** Returns the gap a drop at `y` falls into: in front of the first row whose middle lies below `y`. */
export function dropGap(rows: readonly RowBox[], y: number): number {
  const index = rows.findIndex((row) => y < (row.top + row.bottom) / 2);
  return index < 0 ? rows.length : index;
}

const HANDLE = '.place-search__handle';

/**
 * Lets the rider reorder waypoints by dragging the handle of a field in the list. Only fields that
 * hold a waypoint (handle shown) count as rows. While dragging, `line` marks the gap the waypoint
 * would land in; a drop reports the waypoint id and the gap.
 */
export function enableWaypointReorder(
  list: HTMLElement,
  line: HTMLElement,
  onMove: (id: string, gap: number) => void,
): void {
  let dragged: string | undefined;

  const rows = (): HTMLElement[] =>
    [...list.querySelectorAll<HTMLElement>(`${HANDLE}:not([hidden])`)].map((handle) => handle.closest('fieldset')!);
  const gapAt = (y: number): { gap: number; boxes: RowBox[] } => {
    const boxes = rows().map((row) => row.getBoundingClientRect());
    return { gap: dropGap(boxes, y), boxes };
  };
  const stop = (): void => {
    dragged = undefined;
    line.hidden = true;
  };

  list.addEventListener('dragstart', (event) => {
    const handle = (event.target as Element).closest?.<HTMLElement>(HANDLE);
    if (!handle?.dataset.waypointId) {
      return;
    }
    dragged = handle.dataset.waypointId;
    const transfer = (event as DragEvent).dataTransfer;
    transfer?.setData('text/plain', dragged);
    if (transfer) {
      transfer.effectAllowed = 'move';
    }
  });
  list.addEventListener('dragover', (event) => {
    if (!dragged) {
      return;
    }
    event.preventDefault();
    const { gap, boxes } = gapAt((event as MouseEvent).clientY);
    showLine(gap, boxes);
  });
  list.addEventListener('drop', (event) => {
    const id = dragged;
    if (!id) {
      return;
    }
    event.preventDefault();
    const { gap } = gapAt((event as MouseEvent).clientY);
    // The move redraws the list and may take the dragged field off the page, so its dragend never arrives.
    stop();
    onMove(id, gap);
  });
  list.addEventListener('dragend', stop);

  /** Puts the line between the rows around the gap, relative to the line's positioned parent. */
  const showLine = (gap: number, boxes: RowBox[]): void => {
    const parentTop = line.offsetParent?.getBoundingClientRect().top ?? 0;
    const before = boxes[gap - 1];
    const after = boxes[gap];
    const y = before && after ? (before.bottom + after.top) / 2 : (after?.top ?? before?.bottom ?? 0);
    line.style.top = `${y - parentTop}px`;
    line.hidden = false;
  };
}
