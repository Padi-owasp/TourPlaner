import { describe, expect, it } from 'vitest';
import { createStorageNotice } from '../../src/ui/storageNotice';

describe('createStorageNotice', () => {
  it('is hidden at first', () => {
    const notice = createStorageNotice();

    expect(notice.element.hidden).toBe(true);
  });

  it('is a status with the advice to export', () => {
    const notice = createStorageNotice();

    expect(notice.element.getAttribute('role')).toBe('status');
    expect(notice.element.textContent).toBe('This tour is too large to keep in the browser. Export it to keep your changes.');
  });

  it('shows and hides', () => {
    const notice = createStorageNotice();

    notice.show(true);
    expect(notice.element.hidden).toBe(false);

    notice.show(false);
    expect(notice.element.hidden).toBe(true);
  });
});
