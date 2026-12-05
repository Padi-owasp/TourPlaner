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
  // Some browsers cancel the download when the URL is revoked during the click.
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
