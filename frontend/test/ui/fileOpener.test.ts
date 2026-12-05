import { describe, expect, it, vi } from 'vitest';
import { createFileOpener } from '../../src/ui/fileOpener';

/** Lets the opener's input report the file as chosen. */
function choose(input: HTMLInputElement, file: File): void {
  Object.defineProperty(input, 'files', { value: [file], configurable: true });
  input.dispatchEvent(new Event('change'));
}

describe('createFileOpener', () => {
  it('accepts only the given files', () => {
    const { element } = createFileOpener('.TourPlaner', vi.fn());

    expect(element.type).toBe('file');
    expect(element.accept).toBe('.TourPlaner');
    expect(element.hidden).toBe(true);
  });

  it("opens the browser's file dialog", () => {
    const opener = createFileOpener('.TourPlaner', vi.fn());
    const click = vi.spyOn(opener.element, 'click').mockImplementation(() => {});

    opener.open();

    expect(click).toHaveBeenCalledOnce();
  });

  it('hands over the text of the chosen file', async () => {
    const onText = vi.fn();
    const { element } = createFileOpener('.TourPlaner', onText);

    choose(element, new File(['{"x":1}'], 'a.TourPlaner'));

    await vi.waitFor(() => expect(onText).toHaveBeenCalledWith('{"x":1}'));
  });

  it('lets the same file be chosen again', async () => {
    const onText = vi.fn();
    const { element } = createFileOpener('.TourPlaner', onText);
    const reset = vi.spyOn(element, 'value', 'set');

    choose(element, new File(['{}'], 'a.TourPlaner'));

    await vi.waitFor(() => expect(onText).toHaveBeenCalled());
    expect(reset).toHaveBeenCalledWith('');
  });

  it('hands over empty text for a file that cannot be read', async () => {
    const onText = vi.fn();
    const { element } = createFileOpener('.TourPlaner', onText);
    const reset = vi.spyOn(element, 'value', 'set');
    const file = new File(['{}'], 'a.TourPlaner');
    file.text = () => Promise.reject(new Error('gone'));

    choose(element, file);

    await vi.waitFor(() => expect(onText).toHaveBeenCalledWith(''));
    expect(reset).toHaveBeenCalledWith('');
  });

  it('does nothing when no file is chosen', async () => {
    const onText = vi.fn();
    const { element } = createFileOpener('.TourPlaner', onText);

    Object.defineProperty(element, 'files', { value: [], configurable: true });
    element.dispatchEvent(new Event('change'));
    await new Promise((resolve) => setTimeout(resolve));

    expect(onText).not.toHaveBeenCalled();
  });
});
