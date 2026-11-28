import type { IControl } from 'maplibre-gl';
import type { Plan, PlanStore } from '../plan/planStore';
import { BACK_TO_VIEW_SVG, ZOOM_TO_TOUR_SVG } from '../ui/icons';
import type { MapNavigator } from './mapNavigator';

/**
 * Map control with the "Zoom to whole tour" and "Back to previous view" buttons.
 * It is shown only while start and destination are both set.
 */
export class TourViewControl implements IControl {
  private readonly container = document.createElement('div');
  private readonly unsubscribes: (() => void)[] = [];
  private readonly store: PlanStore;
  private readonly navigator: MapNavigator;

  /** Creates the control for the plan in the store, moving the map through the navigator. */
  constructor(store: PlanStore, navigator: MapNavigator) {
    this.store = store;
    this.navigator = navigator;
  }

  /** Builds the buttons and starts following the plan and the navigator. */
  onAdd(): HTMLElement {
    this.container.className = 'maplibregl-ctrl maplibregl-ctrl-group tour-view-control';
    const zoom = button('Zoom to whole tour', ZOOM_TO_TOUR_SVG, () => this.zoomToTour());
    const back = button('Back to previous view', BACK_TO_VIEW_SVG, () => this.navigator.back());
    this.container.replaceChildren(zoom, back);

    const showFor = (plan: Plan): void => {
      this.container.hidden = !(plan.start && plan.destination);
    };
    const updateBack = (): void => {
      back.disabled = !this.navigator.canGoBack();
    };
    showFor(this.store.plan());
    updateBack();
    this.unsubscribes.push(this.store.subscribe(showFor), this.navigator.onChange(updateBack));
    return this.container;
  }

  /** Takes the buttons off the map and stops following plan and navigator. */
  onRemove(): void {
    this.unsubscribes.splice(0).forEach((unsubscribe) => unsubscribe());
    this.container.remove();
  }

  private zoomToTour(): void {
    const { start, destination } = this.store.plan();
    if (start && destination) {
      this.navigator.zoomToTour([start, destination]);
    }
  }
}

function button(label: string, icon: string, onClick: () => void): HTMLButtonElement {
  const element = document.createElement('button');
  element.type = 'button';
  element.title = label;
  element.setAttribute('aria-label', label);
  element.innerHTML = icon;
  element.addEventListener('click', onClick);
  return element;
}
