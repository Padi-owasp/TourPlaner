/** One answer the rider can give in a choice dialog: the button text and the value it stands for. */
export type Choice<T extends string> = { label: string; value: T };

/** A dialog that asks the rider something and waits for the answer. */
export type ChoiceDialog = {
  /** The dialog's element, hidden while nothing is asked; to be added to the page once. */
  element: HTMLElement;
  /**
   * Shows the message with one button per choice, in order, and resolves with the chosen value.
   * Escape or a click beside the dialog answers with `dismissal`, whose button gets the focus.
   */
  ask<T extends string>(message: string, choices: Choice<T>[], dismissal: T): Promise<T>;
};

/**
 * Creates the hidden choice dialog, used for questions and messages. After an answer it hides and
 * returns the focus to where it was.
 */
export function createChoiceDialog(): ChoiceDialog {
  const element = document.createElement('div');
  element.className = 'dialog-backdrop';
  element.hidden = true;
  element.setAttribute('role', 'dialog');
  element.setAttribute('aria-modal', 'true');

  const dialog = document.createElement('div');
  dialog.className = 'dialog';
  const text = document.createElement('p');
  const buttons = document.createElement('div');
  buttons.className = 'dialog-buttons';
  dialog.append(text, buttons);
  element.append(dialog);

  let answer: ((value: string) => void) | undefined;
  let dismissal = '';
  let returnFocusTo: HTMLElement | undefined;

  const close = (value: string): void => {
    if (!answer) {
      return;
    }
    const resolve = answer;
    answer = undefined;
    element.hidden = true;
    returnFocusTo?.focus();
    returnFocusTo = undefined;
    resolve(value);
  };
  element.addEventListener('click', (event) => {
    if (event.target === element) {
      close(dismissal);
    }
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      close(dismissal);
    }
  });

  return {
    element,
    ask: <T extends string>(message: string, choices: Choice<T>[], dismissedWith: T) =>
      new Promise<T>((resolve) => {
        answer = resolve as (value: string) => void;
        dismissal = dismissedWith;
        returnFocusTo = document.activeElement instanceof HTMLElement ? document.activeElement : undefined;
        text.textContent = message;
        element.setAttribute('aria-label', message);
        buttons.replaceChildren(
          ...choices.map((choice) => {
            const button = document.createElement('button');
            button.type = 'button';
            button.textContent = choice.label;
            button.addEventListener('click', () => close(choice.value));
            return button;
          }),
        );
        element.hidden = false;
        (buttons.children[choices.findIndex((choice) => choice.value === dismissedWith)] as HTMLElement | undefined)?.focus();
      }),
  };
}
