/** How long the downloaded file stays readable for the browser after the click. */
const REVOKE_DELAY_MS = 40_000;

/**
 * Lets the browser download the text as a file with the given name and MIME type, the way it handles
 * any download (download folder or its save dialog).
 */
export function downloadText(fileName: string, text: string, type: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
  // Some browsers read the file only after the click, e.g. while asking where to save it.
  setTimeout(() => URL.revokeObjectURL(url), REVOKE_DELAY_MS);
}
