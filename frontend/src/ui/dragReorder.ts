/** The vertical extent of a field in the list. */
export type RowBox = { top: number; bottom: number };

/** Returns the gap a drop at `y` falls into: in front of the first row whose middle lies below `y`. */
export function dropGap(rows: readonly RowBox[], y: number): number {
  const index = rows.findIndex((row) => y < (row.top + row.bottom) / 2);
  return index < 0 ? rows.length : index;
}

/** CSS selectors of the drag handles and of the row each handle moves. */
export type DragParts = Readonly<{ handle: string; row: string }>;

/**
 * Lets the rider reorder rows by dragging their handle. Only rows whose handle is shown count. While
 * dragging, `line` marks the gap the row would land in; a drop reports the handle's `data-drag-key`
 * and the gap. Drags starting at a handle of other parts are ignored.
 */
export function enableDragReorder(
  list: HTMLElement,
  line: HTMLElement,
  { handle: handleSelector, row: rowSelector }: DragParts,
  onMove: (key: string, gap: number) => void,
): void {
  let dragged: string | undefined;

  const rows = (): HTMLElement[] =>
    [...list.querySelectorAll<HTMLElement>(`${handleSelector}:not([hidden])`)].map(
      (handle) => handle.closest<HTMLElement>(rowSelector)!,
    );
  const gapAt = (y: number): { gap: number; boxes: RowBox[] } => {
    const boxes = rows().map((row) => row.getBoundingClientRect());
    return { gap: dropGap(boxes, y), boxes };
  };
  const stop = (): void => {
    dragged = undefined;
    line.hidden = true;
  };

  list.addEventListener('dragstart', (event) => {
    const handle = (event.target as Element).closest?.<HTMLElement>(handleSelector);
    if (!handle?.dataset.dragKey) {
      return;
    }
    dragged = handle.dataset.dragKey;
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
