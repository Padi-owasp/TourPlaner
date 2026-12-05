import { describe, expect, it, vi } from 'vitest';
import type { Plan } from '../../src/plan/plan';
import { replaceTour, type ReplaceAnswer } from '../../src/plan/tourReplacement';
import type { Waypoint } from '../../src/plan/waypoint';

const thun: Waypoint = { id: 'a-1', position: { latitude: 46.76, longitude: 7.63 }, name: 'Thun', nameSource: 'search' };
const next: Plan = { stops: [] };

/** Replace steps on the current plan, answering the question with `answer`. */
function steps(current: Plan, answer: ReplaceAnswer = 'replace') {
  return {
    current: () => current,
    confirmReplace: vi.fn(async () => answer),
    exportCurrent: vi.fn(),
    replace: vi.fn(),
  };
}

describe('replaceTour', () => {
  it('replaces an empty tour without asking', async () => {
    const empty = steps({ stops: [] });

    await replaceTour(next, empty);

    expect(empty.replace).toHaveBeenCalledWith(next);
    expect(empty.confirmReplace).not.toHaveBeenCalled();
  });

  it('replaces a non-empty tour when the rider agrees', async () => {
    const open = steps({ start: thun, stops: [] }, 'replace');

    await replaceTour(next, open);

    expect(open.confirmReplace).toHaveBeenCalledOnce();
    expect(open.replace).toHaveBeenCalledWith(next);
    expect(open.exportCurrent).not.toHaveBeenCalled();
  });

  it('exports the current tour first when asked to', async () => {
    const open = steps({ start: thun, stops: [] }, 'export');

    await replaceTour(next, open);

    expect(open.exportCurrent.mock.invocationCallOrder[0]).toBeLessThan(open.replace.mock.invocationCallOrder[0]);
    expect(open.replace).toHaveBeenCalledWith(next);
  });

  it('keeps the tour when the rider cancels', async () => {
    const open = steps({ start: thun, stops: [] }, 'cancel');

    await replaceTour(next, open);

    expect(open.replace).not.toHaveBeenCalled();
    expect(open.exportCurrent).not.toHaveBeenCalled();
  });
});
