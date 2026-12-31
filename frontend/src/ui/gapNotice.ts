import type { GapProblems } from '../route/gapFilling';

/**
 * Creates the notice telling that gaps of the tour could not be filled and what helps. It is hidden
 * while there are no problems; `onRetry` is called when the rider wants to try again.
 */
export function createGapNotice(onRetry: () => void): { element: HTMLElement; show(problems: GapProblems): void } {
  const element = document.createElement('div');
  element.className = 'storage-notice gap-notice';
  element.setAttribute('role', 'status');
  element.hidden = true;

  const unavailable = sentence('Some gaps could not be routed.');
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.textContent = 'Try again';
  retry.addEventListener('click', onRetry);
  const unroutable = sentence('Some gaps have no way for bikes. Add a stop or a section there.');
  element.append(unavailable, retry, unroutable);

  return {
    element,
    show: (problems) => {
      unavailable.hidden = retry.hidden = problems.unavailable === 0;
      unroutable.hidden = problems.unroutable === 0;
      element.hidden = unavailable.hidden && unroutable.hidden;
    },
  };
}

function sentence(text: string): HTMLElement {
  const element = document.createElement('p');
  element.textContent = text;
  return element;
}
