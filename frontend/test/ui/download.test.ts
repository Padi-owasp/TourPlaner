import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { downloadText } from '../../src/ui/download';

describe('downloadText', () => {
  let createObjectURL: ReturnType<typeof vi.fn<(blob: Blob) => string>>;
  let revokeObjectURL: ReturnType<typeof vi.fn<(url: string) => void>>;
  let clicked: { download: string; href: string; isConnected: boolean }[];

  beforeEach(() => {
    vi.useFakeTimers();
    createObjectURL = vi.fn<(blob: Blob) => string>(() => 'blob:test');
    revokeObjectURL = vi.fn<(url: string) => void>();
    Object.assign(URL, { createObjectURL, revokeObjectURL });
    clicked = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicked.push({ download: this.download, href: this.href, isConnected: this.isConnected });
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('downloads the text under the file name', async () => {
    downloadText('a.TourPlaner', '{"x":1}', 'application/json');

    expect(clicked).toEqual([{ download: 'a.TourPlaner', href: 'blob:test', isConnected: true }]);
    const blob = createObjectURL.mock.calls[0][0];
    expect(blob.type).toBe('application/json');
    expect(await blob.text()).toBe('{"x":1}');
  });

  it('cleans up after the download', () => {
    downloadText('a.TourPlaner', '{}', 'application/json');

    expect(document.body.querySelector('a')).toBeNull();
    vi.advanceTimersByTime(39_999);
    expect(revokeObjectURL).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(revokeObjectURL).toHaveBeenCalledExactlyOnceWith('blob:test');
  });
});
