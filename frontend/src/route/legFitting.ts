import type { Leg } from '../plan/plan';
import { findWaypoint, type Plan, type PlanStore } from '../plan/planStore';
import type { Position } from '../plan/waypoint';
import type { RouteData } from './routeData';
import { fitLeg } from './sectionFit';

/** What the leg fitting needs from outside. */
export type LegFittingSteps = Readonly<{
  /** Loads a route with its way. */
  loadRoute(id: string): Promise<RouteData>;
  /** Whether a section of the leg is open for editing, so the leg must not change now. */
  busy(from: string, to: string): boolean;
}>;

/** Fits legs after the rider changed them. */
export interface LegFitting {
  /** Fits the legs skipped while they were busy and no longer are. */
  retry(): void;
  /** Whether a fit of the leg is running, from the edit until its result is written or dropped. */
  pending(from: string, to: string): boolean;
  /** Registers a listener told whenever a fit has ended, whatever its outcome. */
  subscribe(listener: () => void): void;
}

/**
 * Starts fitting the legs of the store after every edit (see {@link fitLeg}). A loaded plan stays as it
 * is, and so does a leg with a route that cannot be loaded.
 */
export function startLegFitting(store: PlanStore, steps: LegFittingSteps): LegFitting {
  let known = store.plan();
  let writing = false;
  /** The waypoints of the legs to fit once they are no longer busy, by leg. */
  const skipped = new Map<string, Pick<Leg, 'from' | 'to'>>();
  /** How many fits run, by leg: a leg edited again meanwhile has several. */
  const running = new Map<string, number>();
  const ended = new Set<() => void>();
  const keyOf = (from: string, to: string): string => `${from} ${to}`;
  const skip = ({ from, to }: Leg): void => void skipped.set(keyOf(from, to), { from, to });

  const fit = async (leg: Leg): Promise<void> => {
    const key = keyOf(leg.from, leg.to);
    const count = (change: number): void => void running.set(key, (running.get(key) ?? 0) + change);
    count(1);
    try {
      await fitNow(leg);
    } finally {
      count(-1);
      ended.forEach((listener) => listener());
    }
  };
  const fitNow = async (leg: Leg): Promise<void> => {
    if (steps.busy(leg.from, leg.to)) return skip(leg);
    const plan = store.plan();
    let routes: Map<string, RouteData>;
    try {
      const ids = [...new Set(leg.sections.map((section) => section.routeId))];
      routes = new Map(await Promise.all(ids.map(async (id) => [id, await steps.loadRoute(id)] as const)));
    } catch {
      return;
    }
    // A leg that changed meanwhile is fitted by the run its change started.
    if (hasChanged(leg, plan, store.plan()) || !store.plan().legs?.includes(leg)) return;
    if (steps.busy(leg.from, leg.to)) return skip(leg);
    const fitted = fitLeg(leg.sections, routes, positionOf(plan, leg.from), positionOf(plan, leg.to));
    writing = true;
    try {
      store.setSections(leg.from, leg.to, fitted);
    } finally {
      writing = false;
    }
  };

  store.subscribe((plan, cause) => {
    const before = known;
    known = plan;
    if (cause === 'load') skipped.clear();
    else if (!writing) plan.legs?.filter((leg) => hasChanged(leg, before, plan)).forEach((leg) => void fit(leg));
  });

  return {
    retry() {
      for (const [key, { from, to }] of [...skipped]) {
        if (steps.busy(from, to)) continue;
        skipped.delete(key);
        const leg = store.plan().legs?.find((candidate) => candidate.from === from && candidate.to === to);
        if (leg) void fit(leg);
      }
    },
    pending: (from, to) => (running.get(keyOf(from, to)) ?? 0) > 0,
    subscribe: (listener) => void ended.add(listener),
  };
}

/** Whether the leg is not in the plan `before`, or one of its waypoints has another position in `after`. */
function hasChanged(leg: Leg, before: Plan, after: Plan): boolean {
  const moved = (id: string): boolean => {
    const [old, next] = [findWaypoint(before, id)?.position, findWaypoint(after, id)?.position];
    return old?.latitude !== next?.latitude || old?.longitude !== next?.longitude;
  };
  return !before.legs?.includes(leg) || moved(leg.from) || moved(leg.to);
}

/** The position of a waypoint the plan holds. */
function positionOf(plan: Plan, id: string): Position {
  return findWaypoint(plan, id)!.position;
}
