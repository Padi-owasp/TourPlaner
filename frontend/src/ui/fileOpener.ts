/** Opens the browser's file dialog and hands over the text of the chosen file. */
export type FileOpener = {
  /** The hidden file input; to be added to the page once. */
  element: HTMLInputElement;
  /** Opens the browser's file dialog; must be called while handling a click of the rider. */
  open(): void;
};

/**
 * Creates a file opener offering files of the given types (e.g. `.TourPlaner`). Choosing a file calls
 * `onText` with its text, or with empty text if it cannot be read; the same file can be chosen again.
 * Closing the file dialog without a choice does nothing.
 */
export function createFileOpener(accept: string, onText: (text: string) => void): FileOpener {
  const element = document.createElement('input');
  element.type = 'file';
  element.accept = accept;
  element.hidden = true;
  element.addEventListener('change', async () => {
    const file = element.files?.[0];
    if (!file) {
      return;
    }
    const text = await file.text().catch(() => '');
    element.value = '';
    onText(text);
  });
  return { element, open: () => element.click() };
}
