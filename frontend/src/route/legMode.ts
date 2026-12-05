import { findWaypoint, waypointsInOrder, type Plan, type PlanStore } from '../plan/planStore';
import { RoutesUnavailableError, type GeoBox, type RouteData, type RouteSummary } from './routeData';
import { createSectionEditor, type SectionEditor } from './sectionEditor';

/** A point on the screen in pixels, e.g. where the rider clicked. */
export type ScreenPosition = Readonly<{ x: number; y: number }>;

/**
 * What the leg mode is doing: off, waiting for a route to be clicked for the leg from `from` to `to`,
 * loading the clicked route, or editing the section of the loaded route.
 */
export type LegModeState =
  | { kind: 'off' }
  | { kind: 'picking'; from: string; to: string }
  | { kind: 'loading'; from: string; to: string; name: string }
  | { kind: 'editing'; from: string; to: string; editor: SectionEditor };

/** What the leg mode needs from outside: the routes, and ways to ask and tell the rider. */
export type LegModeSteps = {
  /** Lists the routes in the box; rejects with {@link RoutesUnavailableError} when they cannot be fetched. */
  routesAt(box: GeoBox): Promise<RouteSummary[]>;
  /** Loads the route with its way; rejects with {@link RoutesUnavailableError} when it cannot be fetched. */
  loadRoute(id: string): Promise<RouteData>;
  /** Lets the rider choose one of the routes; resolves to `undefined` when the choice is dismissed. */
  chooseRoute(routes: RouteSummary[], at: ScreenPosition): Promise<RouteSummary | undefined>;
  /** Shows a short hint at the screen position. */
  hint(text: string, at: ScreenPosition): void;
};

/** Decides what a map click means while a leg is being defined, and applies the chosen sections. */
export interface LegMode {
  /** The current state. */
  state(): LegModeState;
  /** Starts picking a route for the leg from `from` to `to`, dropping whatever was going on. */
  start(from: string, to: string): void;
  /**
   * Handles a map click on the box around the screen position; the last picked route wins. Never
   * rejects: any failure hints that routes are unavailable and goes back to the previous state.
   */
  click(box: GeoBox, at: ScreenPosition): Promise<void>;
  /** Adds the edited section to the leg and picks again. */
  apply(): void;
  /** Drops the edited section or the route being loaded and picks again. */
  cancel(): void;
  /** Drops the edited section; without one, ends the mode. */
  escape(): void;
  /** Ends the mode. */
  done(): void;
  /** Registers a listener for state changes; returns a function that unregisters it. */
  subscribe(listener: (state: LegModeState) => void): () => void;
}

type Leg = Readonly<{ from: string; to: string }>;

const OFF: LegModeState = { kind: 'off' };
const NO_ROUTE = 'No route here';
const UNAVAILABLE = 'Routes are unavailable right now.';

/** Whether `to` directly follows `from` in the tour. */
function isLeg(plan: Plan, { from, to }: Leg): boolean {
  const order = waypointsInOrder(plan).map((waypoint) => waypoint.id);
  const index = order.indexOf(from);
  return index >= 0 && order[index + 1] === to;
}

/** Creates the leg mode, off, on the store; it ends by itself when its leg is no longer in the tour. */
export function createLegMode(store: PlanStore, steps: LegModeSteps): LegMode {
  let state: LegModeState = OFF;
  /** Number of the latest click or change of mode; older clicks are not followed up. */
  let clicks = 0;
  /** Number of the latest route load or change of mode; older loads are ignored. */
  let loads = 0;
  const listeners = new Set<(state: LegModeState) => void>();

  const show = (next: LegModeState): void => {
    state = next;
    listeners.forEach((listener) => listener(state));
  };
  /** Switches to the state, dropping any click or load still running. */
  const switchTo = (next: LegModeState): void => {
    clicks += 1;
    loads += 1;
    show(next);
  };
  const leg = (): Leg | undefined => (state.kind === 'off' ? undefined : { from: state.from, to: state.to });
  const picking = ({ from, to }: Leg): LegModeState => ({ kind: 'picking', from, to });

  /** Creates the editor for the leg; a route without a line of two or more points is unavailable. */
  const editor = (route: RouteData, { from, to }: Leg): SectionEditor => {
    if (!route.lines.some((line) => line.length >= 2)) throw new RoutesUnavailableError();
    const plan = store.plan();
    return createSectionEditor(route, findWaypoint(plan, from)!.position, findWaypoint(plan, to)!.position);
  };

  store.subscribe((plan) => {
    const current = leg();
    if (current && !isLeg(plan, current)) switchTo(OFF);
  });

  return {
    state: () => state,
    start(from, to) {
      if (isLeg(store.plan(), { from, to })) switchTo(picking({ from, to }));
    },
    async click(box, at) {
      const current = leg();
      if (!current) return;
      const click = ++clicks;
      let load: number | undefined;
      let before: LegModeState | undefined;
      const latest = (): boolean => (load === undefined ? click === clicks : load === loads);
      const settled = (): LegModeState => (state.kind === 'loading' ? picking(current) : state);
      try {
        const routes = await steps.routesAt(box);
        if (!latest()) return;
        if (routes.length === 0) {
          steps.hint(NO_ROUTE, at);
          return;
        }
        const route = routes.length === 1 ? routes[0] : await steps.chooseRoute(routes, at);
        if (!route || !latest()) return;
        load = ++loads;
        before = settled();
        show({ kind: 'loading', ...current, name: route.name });
        const data = await steps.loadRoute(route.id);
        if (latest()) show({ kind: 'editing', ...current, editor: editor(data, current) });
      } catch {
        if (!latest()) return;
        steps.hint(UNAVAILABLE, at);
        switchTo(before ?? settled());
      }
    },
    apply() {
      if (state.kind !== 'editing' || !state.editor.canApply()) return;
      const { from, to, editor } = state;
      switchTo(picking({ from, to }));
      store.addSection(from, to, editor.section());
    },
    cancel() {
      const current = leg();
      if (current) switchTo(picking(current));
    },
    escape() {
      const current = leg();
      if (current) switchTo(state.kind === 'editing' ? picking(current) : OFF);
    },
    done: () => switchTo(OFF),
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
