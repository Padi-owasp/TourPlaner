import { beforeEach, describe, expect, it } from 'vitest';
import { createChoiceDialog } from '../../src/ui/choiceDialog';

const choices = [
  { label: 'Yes', value: 'yes' },
  { label: 'No', value: 'no' },
] as const;

describe('createChoiceDialog', () => {
  let dialog: ReturnType<typeof createChoiceDialog>;
  let opener: HTMLButtonElement;

  beforeEach(() => {
    document.body.replaceChildren();
    dialog = createChoiceDialog();
    opener = document.createElement('button');
    document.body.append(opener, dialog.element);
    opener.focus();
  });

  const button = (label: string): HTMLButtonElement =>
    [...dialog.element.querySelectorAll('button')].find((candidate) => candidate.textContent === label)!;
  const ask = () => dialog.ask('Go on?', [...choices], 'no');

  it('is hidden until asked', () => {
    expect(dialog.element.getAttribute('role')).toBe('dialog');
    expect(dialog.element.getAttribute('aria-modal')).toBe('true');
    expect(dialog.element.hidden).toBe(true);
  });

  it('shows the message and the choices in order', () => {
    void ask();

    expect(dialog.element.hidden).toBe(false);
    expect(dialog.element.getAttribute('aria-label')).toBe('Go on?');
    expect(dialog.element.textContent).toContain('Go on?');
    expect([...dialog.element.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Yes', 'No']);
  });

  it('resolves with the chosen value and hides', async () => {
    const answer = ask();
    button('Yes').click();

    await expect(answer).resolves.toBe('yes');
    expect(dialog.element.hidden).toBe(true);
  });

  it('focuses the dismissal button and gives the focus back afterwards', async () => {
    const answer = ask();
    expect(document.activeElement).toBe(button('No'));

    button('Yes').click();
    await answer;

    expect(document.activeElement).toBe(opener);
  });

  it('resolves with the dismissal on Escape', async () => {
    const answer = ask();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));

    await expect(answer).resolves.toBe('no');
    expect(dialog.element.hidden).toBe(true);
  });

  it('resolves with the dismissal on a click on the backdrop, not on a click inside the dialog', async () => {
    const answer = ask();
    dialog.element.querySelector<HTMLElement>('.dialog')!.click();
    expect(dialog.element.hidden).toBe(false);

    dialog.element.click();

    await expect(answer).resolves.toBe('no');
  });

  it('ignores Escape while hidden', async () => {
    const answer = ask();
    button('Yes').click();
    await answer;
    opener.focus();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));

    expect(dialog.element.hidden).toBe(true);
    expect(document.activeElement).toBe(opener);
  });

  it('shows a second question with its own choices', async () => {
    const first = ask();
    button('Yes').click();
    await first;

    const second = dialog.ask('Done.', [{ label: 'OK', value: 'ok' }], 'ok');
    expect([...dialog.element.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['OK']);
    button('OK').click();

    await expect(second).resolves.toBe('ok');
  });
});
