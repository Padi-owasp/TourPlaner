import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { showMapHint } from '../../src/map/mapHint';

describe('showMapHint', () => {
  let container: HTMLElement;

  beforeEach(() => {
    vi.useFakeTimers();
    container = document.createElement('div');
  });

  afterEach(() => vi.useRealTimers());

  it('shows the text at the point for two seconds', () => {
    showMapHint(container, 'No route here', { x: 40, y: 60 });

    const hint = container.querySelector<HTMLElement>('.map-hint')!;
    expect(hint.textContent).toBe('No route here');
    expect(hint.style.left).toBe('40px');
    expect(hint.style.top).toBe('60px');

    vi.advanceTimersByTime(2000);

    expect(container.querySelector('.map-hint')).toBeNull();
  });

  it('shows a hint without position in the middle', () => {
    Object.defineProperty(container, 'clientWidth', { value: 400 });
    Object.defineProperty(container, 'clientHeight', { value: 300 });

    showMapHint(container, 'Routes are unavailable right now.');

    const hint = container.querySelector<HTMLElement>('.map-hint')!;
    expect(hint.style.left).toBe('200px');
    expect(hint.style.top).toBe('150px');
  });
});
