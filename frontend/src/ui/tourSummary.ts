import { waypointsInOrder, type Plan } from '../plan/plan';
import { legDistances, lengthOf, sumOf } from '../route/tourDistance';
import { kilometres, percentages } from './distanceText';

/** The summary of the tour and the function that shows a plan in it. */
export type TourSummary = { element: HTMLElement; show(plan: Plan): void };

/**
 * Creates the summary of the tour: its distance and the shares of official routes, calculated ways and
 * stretches without a way. It is hidden with fewer than two waypoints.
 */
export function createTourSummary(): TourSummary {
  const element = document.createElement('section');
  element.className = 'tour-summary';
  element.setAttribute('aria-label', 'Tour summary');
  element.hidden = true;
  const list = document.createElement('dl');
  element.append(list);
  return {
    element,
    show: (plan) => {
      element.hidden = waypointsInOrder(plan).length < 2;
      list.replaceChildren(...rowsOf(plan).flatMap(([term, value]) => [cell('dt', term), cell('dd', value)]));
    },
  };
}

/** The rows as term and value. */
function rowsOf(plan: Plan): [string, string][] {
  const distance = sumOf(legDistances(plan));
  const total = lengthOf(distance);
  const kinds: [string, number][] = [
    ['Official routes', distance.official],
    ['Calculated ways', distance.calculated],
    ['Not routed yet', distance.unrouted],
  ];
  const shares = percentages(kinds.map(([, metres]) => metres));
  return [
    ['Total', `${distance.unrouted > 0 ? 'at least ' : ''}${kilometres(total)}`],
    ...kinds.flatMap(([term, metres], index): [string, string][] => {
      const share = total > 0 ? ` · ${shares[index]} %` : '';
      return index === 0 || metres > 0 ? [[term, kilometres(metres) + share]] : [];
    }),
  ];
}

function cell(tag: 'dt' | 'dd', text: string): HTMLElement {
  const element = document.createElement(tag);
  element.textContent = text;
  return element;
}
