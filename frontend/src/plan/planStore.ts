import type { Waypoint } from './waypoint';

/** The role of a waypoint at one end of the tour. */
export type EndRole = 'start' | 'destination';

/** Immutable snapshot of the tour plan: the ends, absent while not set, and the stops in tour order. */
export type Plan = Readonly<{ start?: Waypoint; stops: readonly Waypoint[]; destination?: Waypoint }>;

/** The fields of a waypoint that can be changed in place. */
export type WaypointChange = Partial<Pick<Waypoint, 'position' | 'name' | 'nameSource'>>;

/**
 * Holds the plan and tells subscribers about every change. Waypoints a change does not touch keep
 * their object identity; changes of unknown ids are ignored.
 */
export interface PlanStore {
  /** Returns the current plan snapshot. */
  plan(): Plan;
  /** Sets the waypoint for the end, replacing any previous one. */
  setEnd(role: EndRole, waypoint: Waypoint): void;
  /** Inserts the stop at the index of the stop list. */
  addStop(index: number, waypoint: Waypoint): void;
  /** Puts the waypoint into the slot of the waypoint with the id; it keeps that id. */
  replace(id: string, waypoint: Waypoint): void;
  /** Changes the given fields of the waypoint; a new position drops the search details. */
  update(id: string, change: WaypointChange): void;
  /** Removes the waypoint from the plan. */
  remove(id: string): void;
  /** Registers a listener for plan changes; returns a function that unregisters it. */
  subscribe(listener: (plan: Plan) => void): () => void;
}

/** Returns all set waypoints in tour order: start, stops, destination. */
export function waypointsInOrder(plan: Plan): Waypoint[] {
  return [plan.start, ...plan.stops, plan.destination].filter((waypoint) => waypoint !== undefined);
}

/** Returns the waypoint with the id, if the plan holds it. */
export function findWaypoint(plan: Plan, id: string): Waypoint | undefined {
  return waypointsInOrder(plan).find((waypoint) => waypoint.id === id);
}

/** Creates a store with an empty plan. */
export function createPlanStore(): PlanStore {
  let plan: Plan = { stops: [] };
  const listeners = new Set<(plan: Plan) => void>();

  const publish = (next: Plan): void => {
    plan = next;
    listeners.forEach((listener) => listener(plan));
  };
  /** Publishes the plan with the waypoint of the id mapped to a new one, or to nothing to remove it. */
  const mapWaypoint = (id: string, map: (waypoint: Waypoint) => Waypoint | undefined): void => {
    if (!findWaypoint(plan, id)) {
      return;
    }
    const mapEnd = (waypoint: Waypoint | undefined) => (waypoint?.id === id ? map(waypoint) : waypoint);
    const { start, destination, ...rest } = plan;
    const stops = plan.stops.flatMap((stop) => mapEnd(stop) ?? []);
    publish(withEnds({ ...rest, stops }, mapEnd(start), mapEnd(destination)));
  };

  return {
    plan: () => plan,
    setEnd: (role, waypoint) => publish({ ...plan, [role]: waypoint }),
    addStop: (index, waypoint) => publish({ ...plan, stops: plan.stops.toSpliced(index, 0, waypoint) }),
    replace: (id, waypoint) => mapWaypoint(id, () => ({ ...waypoint, id })),
    update: (id, change) => mapWaypoint(id, (waypoint) => changed(waypoint, change)),
    remove: (id) => mapWaypoint(id, () => undefined),
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/** Applies the given fields of the change to the waypoint; a new position drops the search details. */
function changed(waypoint: Waypoint, change: WaypointChange): Waypoint {
  const given = Object.entries(change).filter(([, value]) => value !== undefined);
  const next = { ...waypoint, ...Object.fromEntries(given) };
  if (!change.position) {
    return next;
  }
  const { place: _dropped, ...moved } = next;
  return moved;
}

/** Adds the ends to the plan, leaving out those that are not set. */
function withEnds(plan: Plan, start: Waypoint | undefined, destination: Waypoint | undefined): Plan {
  return { ...(start && { start }), ...plan, ...(destination && { destination }) };
}
