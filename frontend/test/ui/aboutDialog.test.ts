import { beforeEach, describe, expect, it } from 'vitest';
import type { AppInfo } from '../../src/api/backendApi';
import { createAboutDialog } from '../../src/ui/aboutDialog';

describe('createAboutDialog', () => {
  let dialog: ReturnType<typeof createAboutDialog>;

  beforeEach(() => {
    document.body.replaceChildren();
    dialog = createAboutDialog(async () => ({ name: 'TourPlaner', version: '1.2.3' }));
    document.body.append(dialog.element);
  });

  it('is hidden until opened', () => {
    expect(dialog.element.getAttribute('role')).toBe('dialog');
    expect(dialog.element.hidden).toBe(true);
  });

  it('shows name and version from the backend', async () => {
    await dialog.open();
    expect(dialog.element.hidden).toBe(false);
    expect(dialog.element.textContent).toContain('TourPlaner');
    expect(dialog.element.textContent).toContain('Version 1.2.3');
  });

  it('closes with the close button', async () => {
    await dialog.open();
    dialog.element.querySelector<HTMLButtonElement>('button')!.click();
    expect(dialog.element.hidden).toBe(true);
  });

  it('closes on Escape', async () => {
    await dialog.open();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(dialog.element.hidden).toBe(true);
  });

  it('still opens when the version cannot be loaded', async () => {
    const failing = createAboutDialog(async () => {
      throw new Error('down');
    });
    document.body.append(failing.element);
    await failing.open();
    expect(failing.element.hidden).toBe(false);
    expect(failing.element.textContent).toContain('TourPlaner');
  });

  it('shows the dialog at once and fills in the version when it arrives', async () => {
    let resolve: (info: AppInfo) => void = () => {};
    const slow = createAboutDialog(() => new Promise<AppInfo>((done) => (resolve = done)));
    document.body.append(slow.element);

    const opening = slow.open();
    expect(slow.element.hidden).toBe(false);
    expect(slow.element.textContent).not.toContain('Version');

    resolve({ name: 'TourPlaner', version: '1.2.3' });
    await opening;
    expect(slow.element.textContent).toContain('Version 1.2.3');
  });

  it('returns the focus to where it was when closed', async () => {
    const opener = document.createElement('button');
    document.body.append(opener);
    opener.focus();

    await dialog.open();
    expect(document.activeElement).not.toBe(opener);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));

    expect(document.activeElement).toBe(opener);
  });
});
