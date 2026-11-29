import { beforeEach, describe, expect, it, vi } from 'vitest';
import { dropGap, enableWaypointReorder } from '../../src/ui/waypointReorder';

const ROWS = [
  { top: 0, bottom: 40 },
  { top: 50, bottom: 90 },
  { top: 100, bottom: 140 },
];

describe('dropGap', () => {
  it.each([
    [10, 0],
    [30, 1],
    [95, 2],
    [200, 3],
  ])('puts y %d into gap %d', (y, gap) => {
    expect(dropGap(ROWS, y)).toBe(gap);
  });

  it('gives gap 0 without rows', () => {
    expect(dropGap([], 10)).toBe(0);
  });
});

describe('enableWaypointReorder', () => {
  let list: HTMLElement;
  let line: HTMLElement;
  let onMove: ReturnType<typeof vi.fn<(id: string, gap: number) => void>>;

  /** Adds a field whose box is the row; with an id it holds a waypoint and shows its handle. */
  const addField = (row: { top: number; bottom: number }, id?: string): HTMLElement => {
    const field = document.createElement('fieldset');
    const handle = document.createElement('span');
    handle.className = 'place-search__handle';
    handle.hidden = !id;
    handle.dataset.waypointId = id ?? '';
    field.append(handle);
    vi.spyOn(field, 'getBoundingClientRect').mockReturnValue({ ...row, left: 0, right: 100 } as DOMRect);
    list.append(field);
    return handle;
  };

  const fire = (target: EventTarget, type: string, clientY = 0): Event => {
    const event = new Event(type, { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'clientY', { value: clientY });
    target.dispatchEvent(event);
    return event;
  };

  beforeEach(() => {
    list = document.createElement('div');
    line = document.createElement('div');
    line.hidden = true;
    document.body.replaceChildren(list, line);
    onMove = vi.fn();
    enableWaypointReorder(list, line, onMove);
  });

  it('moves the dragged waypoint to the gap it is dropped in', () => {
    addField(ROWS[0]!, 'wp-a');
    addField(ROWS[1]!, 'wp-b');
    const handle = addField(ROWS[2]!, 'wp-c');

    fire(handle, 'dragstart');
    const over = fire(list, 'dragover', 10);
    expect(over.defaultPrevented).toBe(true);
    expect(line.hidden).toBe(false);
    fire(list, 'drop', 10);

    expect(onMove).toHaveBeenCalledWith('wp-c', 0);
  });

  it('drop hides the line without a later dragend', () => {
    addField(ROWS[0]!, 'wp-a');
    const handle = addField(ROWS[1]!, 'wp-b');

    fire(handle, 'dragstart');
    fire(list, 'dragover', 10);
    fire(list, 'drop', 10);

    expect(line.hidden).toBe(true);
  });

  it('hides the line and moves nothing when the drag is cancelled', () => {
    addField(ROWS[0]!, 'wp-a');
    const handle = addField(ROWS[1]!, 'wp-b');

    fire(handle, 'dragstart');
    fire(list, 'dragover', 10);
    fire(handle, 'dragend');
    fire(list, 'drop', 10);

    expect(line.hidden).toBe(true);
    expect(onMove).not.toHaveBeenCalled();
  });

  it('only counts fields that hold a waypoint', () => {
    const handle = addField(ROWS[0]!, 'wp-a');
    addField(ROWS[1]!);
    addField(ROWS[2]!, 'wp-c');

    fire(handle, 'dragstart');
    fire(list, 'drop', 200);

    expect(onMove).toHaveBeenCalledWith('wp-a', 2);
  });

  it('ignores drags that do not start at a handle', () => {
    addField(ROWS[0]!, 'wp-a');

    fire(list, 'dragstart');
    const over = fire(list, 'dragover', 10);
    fire(list, 'drop', 10);

    expect(over.defaultPrevented).toBe(false);
    expect(line.hidden).toBe(true);
    expect(onMove).not.toHaveBeenCalled();
  });
});
