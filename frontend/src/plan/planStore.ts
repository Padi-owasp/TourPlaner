import { findWaypoint, sectionsOf, withEnds, type EndRole, type GapFill, type Plan, type SectionRef } from './plan';
import type { Waypoint } from './waypoint';
import { withJoinedLeg, withReversedLegs, withSplitLeg } from './legChanges';
import { keepNeighbourLegs, withMovedSection, withReplacedSection, withSection, withSections, withoutSection } from './legs';
import type { Section } from './section';
import { moveWaypoint, reversedTour, withoutWaypoint } from './waypointOrder';

export { findWaypoint, waypointsInOrder, type EndRole, type GapFill, type Leg, type Plan, type SectionRef } from './plan';

/** Why the plan changed: an edit of the rider, or a whole plan loaded, e.g. from a tour file. */
export type ChangeCause = 'edit' | 'load';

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
  /** Inserts the stop at the index of the stop list; a leg running past it is split at the stop. */
  addStop(index: number, waypoint: Waypoint): void;
  /** Puts the waypoint into the slot of the waypoint with the id; it keeps that id. */
  replace(id: string, waypoint: Waypoint): void;
  /** Changes the given fields of the waypoint; a new position drops the search details. */
  update(id: string, change: WaypointChange): void;
  /**
   * Moves the waypoint in front of the waypoint at `gap` in tour order; roles follow the new order
   * (see `moveWaypoint`). Legs that now run against the tour are reversed, legs whose waypoints are
   * no longer neighbours are dropped. Notifies nobody if nothing changes.
   */
  move(id: string, gap: number): void;
  /** Appends the section to the leg between the two waypoints; ignored unless `to` directly follows `from`. */
  addSection(from: string, to: string, section: Section): void;
  /** Removes the section the ref points to; an unknown section is ignored. */
  removeSection(ref: SectionRef): void;
  /**
   * Removes the waypoint; a removed start or destination is replaced by the first or last stop. The
   * legs on both sides of a removed stop are joined into one; the legs of a removed end are dropped.
   */
  remove(id: string): void;
  /** Turns the tour around: waypoints in reverse order, legs reversed with them. Ignored with fewer than two waypoints. */
  turnAround(): void;
  /**
   * Moves the section the ref points to in front of the section at `gap` in its leg (`gap` equal to
   * the number of sections moves it to the end). Notifies nobody if nothing changes.
   */
  moveSection(ref: SectionRef, gap: number): void;
  /** Replaces the section the ref points to, keeping its place in the leg; an unknown section is ignored. */
  replaceSection(ref: SectionRef, section: Section): void;
  /**
   * Sets the sections of the leg between the two waypoints; an unknown leg is ignored. Notifies nobody
   * if it is the leg's current list. The list must not be empty: use {@link removeSection} to empty a leg.
   */
  setSections(from: string, to: string, sections: readonly Section[]): void;
  /** Sets the fills of the gaps, all at once. Notifies nobody if it is the current list. */
  setFills(fills: readonly GapFill[]): void;
  /** Replaces the whole plan, e.g. with one read from a tour file; tells it as a load. */
  load(plan: Plan): void;
  /** Registers a listener for plan changes and their cause; returns a function that unregisters it. */
  subscribe(listener: (plan: Plan, cause: ChangeCause) => void): () => void;
}

/** Creates a store holding the given plan, an empty one if none is given. */
export function createPlanStore(initial: Plan = { stops: [] }): PlanStore {
  let plan = initial;
  const listeners = new Set<(plan: Plan, cause: ChangeCause) => void>();

  const publish = (candidate: Plan, cause: ChangeCause = 'edit'): void => {
    const next = keepNeighbourLegs(candidate);
    if (next === plan) {
      return;
    }
    plan = next;
    listeners.forEach((listener) => listener(plan, cause));
  };
  /** Publishes the plan with the waypoint of the id mapped to a new one. */
  const mapWaypoint = (id: string, map: (waypoint: Waypoint) => Waypoint): void => {
    if (!findWaypoint(plan, id)) {
      return;
    }
    const mapEnd = (waypoint: Waypoint | undefined) => (waypoint?.id === id ? map(waypoint) : waypoint);
    const { start, destination, ...rest } = plan;
    const stops = plan.stops.map((stop) => mapEnd(stop)!);
    publish(withEnds({ ...rest, stops }, mapEnd(start), mapEnd(destination)));
  };

  return {
    plan: () => plan,
    setEnd: (role, waypoint) => publish({ ...plan, [role]: waypoint }),
    addStop: (index, waypoint) =>
      publish(withSplitLeg({ ...plan, stops: plan.stops.toSpliced(index, 0, waypoint) }, waypoint.id)),
    replace: (id, waypoint) => mapWaypoint(id, () => ({ ...waypoint, id })),
    update: (id, change) => mapWaypoint(id, (waypoint) => changed(waypoint, change)),
    move: (id, gap) => publish(withReversedLegs(moveWaypoint(plan, id, gap))),
    addSection: (from, to, section) => {
      const next = keepNeighbourLegs(withSection(plan, from, to, section));
      if (sectionsOf(next, from, to).length > 0) {
        publish(next);
      }
    },
    removeSection: (ref) => publish(withoutSection(plan, ref)),
    remove: (id) => publish(withoutWaypoint(withJoinedLeg(plan, id), id)),
    turnAround: () => publish(withReversedLegs(reversedTour(plan))),
    moveSection: (ref, gap) => publish(withMovedSection(plan, ref, gap)),
    replaceSection: (ref, section) => publish(withReplacedSection(plan, ref, section)),
    setSections: (from, to, sections) => publish(withSections(plan, from, to, sections)),
    setFills: (fills) => publish(withFills(plan, fills)),
    load: (next) => publish(next, 'load'),
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/** Returns the plan with the fills set; the same plan if nothing changes. */
function withFills(plan: Plan, fills: readonly GapFill[]): Plan {
  if (fills === plan.fills || (fills.length === 0 && !plan.fills)) {
    return plan;
  }
  const { fills: _previous, ...rest } = plan;
  return fills.length > 0 ? { ...rest, fills } : rest;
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
