/** A place found by the search, as delivered by the backend. */
export type Place = {
  name: string;
  type: string;
  area: string;
  latitude: number;
  longitude: number;
};

/** The role a place plays in the tour. */
export type WaypointRole = 'start' | 'destination';

/** Immutable snapshot of the tour plan: the places by role, absent while not set. */
export type Plan = Readonly<Partial<Record<WaypointRole, Place>>>;

/** Holds the plan and tells subscribers about every change. */
export interface PlanStore {
  /** Returns the current plan snapshot. */
  plan(): Plan;
  /** Sets the place for the role, replacing any previous one. */
  setWaypoint(role: WaypointRole, place: Place): void;
  /** Removes the place for the role. */
  clearWaypoint(role: WaypointRole): void;
  /** Registers a listener for plan changes; returns a function that unregisters it. */
  subscribe(listener: (plan: Plan) => void): () => void;
}

/** Creates an empty plan store. */
export function createPlanStore(): PlanStore {
  let plan: Plan = {};
  const listeners = new Set<(plan: Plan) => void>();

  const update = (next: Plan): void => {
    plan = next;
    listeners.forEach((listener) => listener(plan));
  };

  return {
    plan: () => plan,
    setWaypoint: (role, place) => update({ ...plan, [role]: place }),
    clearWaypoint: (role) => {
      const { [role]: _removed, ...rest } = plan;
      update(rest);
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
