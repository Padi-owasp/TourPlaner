import { describe, expect, it, vi } from 'vitest';
import { createGapNotice } from '../../src/ui/gapNotice';

const UNAVAILABLE = 'Some gaps could not be routed.';
const UNROUTABLE = 'Some gaps have no way for bikes. Add a stop or a section there.';

describe('createGapNotice', () => {
  const visibleTexts = (element: HTMLElement): string[] =>
    element.hidden ? [] : [...element.querySelectorAll('p')].filter((p) => !p.hidden).map((p) => p.textContent ?? '');
  const button = (element: HTMLElement): HTMLButtonElement => element.querySelector('button')!;

  it('is hidden without problems', () => {
    const notice = createGapNotice(() => {});
    expect(notice.element.hidden).toBe(true);
    expect(notice.element.getAttribute('role')).toBe('status');

    notice.show({ unavailable: 1, unroutable: 0 });
    notice.show({ unavailable: 0, unroutable: 0 });

    expect(notice.element.hidden).toBe(true);
  });

  it('offers to try again', () => {
    const retry = vi.fn();
    const notice = createGapNotice(retry);

    notice.show({ unavailable: 2, unroutable: 0 });
    button(notice.element).click();

    expect(visibleTexts(notice.element)).toEqual([UNAVAILABLE]);
    expect(button(notice.element).textContent).toBe('Try again');
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('suggests a stop or a section', () => {
    const notice = createGapNotice(() => {});

    notice.show({ unavailable: 0, unroutable: 1 });

    expect(visibleTexts(notice.element)).toEqual([UNROUTABLE]);
    expect(button(notice.element).hidden).toBe(true);
  });

  it('shows both sentences', () => {
    const notice = createGapNotice(() => {});

    notice.show({ unavailable: 1, unroutable: 1 });

    expect(visibleTexts(notice.element)).toEqual([UNAVAILABLE, UNROUTABLE]);
    expect(button(notice.element).hidden).toBe(false);
  });
});
