import { describe, expect, it, vi } from 'vitest';
import type { Plan } from '../../src/plan/plan';
import { serializePlan } from '../../src/plan/planFormat';
import { TOO_NEW_MESSAGE, UNREADABLE_MESSAGE, importTour, type ReplaceAnswer } from '../../src/plan/tourImport';
import type { Waypoint } from '../../src/plan/waypoint';

const zurich: Waypoint = { id: 't-1', position: { latitude: 47.37, longitude: 8.54 }, name: 'Zürich', nameSource: 'search' };
const thun: Waypoint = { id: 'a-1', position: { latitude: 46.76, longitude: 7.63 }, name: 'Thun', nameSource: 'search' };
const imported: Plan = { start: zurich, stops: [] };

/** Import steps on the current plan, answering the question with `answer`. */
function steps(current: Plan, answer: ReplaceAnswer = 'replace') {
  return {
    current: () => current,
    confirmReplace: vi.fn(async () => answer),
    reject: vi.fn(async () => {}),
    exportCurrent: vi.fn(),
    replace: vi.fn(),
  };
}

describe('importTour', () => {
  it('imports into an empty tour without asking', async () => {
    const empty = steps({ stops: [] });

    await importTour(serializePlan(imported), empty);

    expect(empty.replace).toHaveBeenCalledWith(imported);
    expect(empty.confirmReplace).not.toHaveBeenCalled();
  });

  it('replaces a non-empty tour when the rider agrees', async () => {
    const open = steps({ start: thun, stops: [] }, 'replace');

    await importTour(serializePlan(imported), open);

    expect(open.confirmReplace).toHaveBeenCalledOnce();
    expect(open.replace).toHaveBeenCalledWith(imported);
    expect(open.exportCurrent).not.toHaveBeenCalled();
  });

  it('exports the current tour first when asked to', async () => {
    const open = steps({ stops: [thun] }, 'export');

    await importTour(serializePlan(imported), open);

    expect(open.exportCurrent).toHaveBeenCalledOnce();
    expect(open.replace).toHaveBeenCalledWith(imported);
    expect(open.exportCurrent.mock.invocationCallOrder[0]).toBeLessThan(open.replace.mock.invocationCallOrder[0]);
  });

  it('keeps the tour when the rider cancels', async () => {
    const open = steps({ start: thun, stops: [] }, 'cancel');

    await importTour(serializePlan(imported), open);

    expect(open.replace).not.toHaveBeenCalled();
    expect(open.exportCurrent).not.toHaveBeenCalled();
  });

  it('rejects an unreadable file without asking', async () => {
    const open = steps({ start: thun, stops: [] });

    await importTour('{', open);

    expect(open.reject).toHaveBeenCalledWith(UNREADABLE_MESSAGE);
    expect(UNREADABLE_MESSAGE).toBe("This file can't be read as a tour.");
    expect(open.confirmReplace).not.toHaveBeenCalled();
    expect(open.replace).not.toHaveBeenCalled();
  });

  it('rejects a too-new file without asking', async () => {
    const open = steps({ start: thun, stops: [] });

    await importTour(JSON.stringify({ version: 3, plan: { stops: [] } }), open);

    expect(open.reject).toHaveBeenCalledWith(TOO_NEW_MESSAGE);
    expect(TOO_NEW_MESSAGE).toBe('This tour was saved by a newer version of TourPlaner.');
    expect(open.confirmReplace).not.toHaveBeenCalled();
    expect(open.replace).not.toHaveBeenCalled();
  });

  it('imports an empty tour from the file', async () => {
    const open = steps({ start: thun, stops: [] }, 'replace');

    await importTour(serializePlan({ stops: [] }), open);

    expect(open.replace).toHaveBeenCalledWith({ stops: [] });
  });
});
