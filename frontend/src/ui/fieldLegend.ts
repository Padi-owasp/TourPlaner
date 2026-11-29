import type { PinKind } from '../plan/waypoint';
import { pinSvg } from './icons';

/** The legend of a waypoint field: the small pin of the waypoint and the label of the field's input. */
export type FieldLegend = {
  /** The legend to put first into the field's fieldset; it names the field's group. */
  element: HTMLLegendElement;
  /** Shows the label and pin; unchanged ones are left as they are. */
  relabel(label: string, pin: PinKind): void;
};

/** Creates the legend whose label belongs to the input with the id. */
export function createFieldLegend(inputId: string): FieldLegend {
  const legend = document.createElement('legend');
  const labelElement = document.createElement('label');
  labelElement.htmlFor = inputId;
  let shown = '';

  return {
    element: legend,
    relabel: (label, pin) => {
      const number = pin.kind === 'stop' ? pin.number : undefined;
      const next = `${label}|${pin.kind}|${number}`;
      if (next === shown) {
        return;
      }
      shown = next;
      const pinElement = document.createElement('span');
      pinElement.className = `waypoint-label-pin waypoint-label-pin--${pin.kind}`;
      pinElement.innerHTML = pinSvg(number);
      labelElement.textContent = label;
      legend.replaceChildren(pinElement, labelElement);
    },
  };
}
