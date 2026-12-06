import type { Leg, Plan } from './plan';
import { sectionsOf, waypointsInOrder } from './plan';
import { cutSections, joinSections, reversedSection } from './sectionCut';

/**
 * Splits the leg that ran past the stop into the legs before and after it, cut at the route point
 * nearest to the stop. The new legs take the place of the old one. The plan already holds the stop;
 * the same plan is returned if its neighbours have no leg between them.
 */
export function withSplitLeg(plan: Plan, stopId: string): Plan {
  const order = waypointsInOrder(plan);
  const at = order.findIndex((waypoint) => waypoint.id === stopId);
  const previous = order[at - 1];
  const next = order[at + 1];
  const whole = previous && next && plan.legs?.find((leg) => leg.from === previous.id && leg.to === next.id);
  if (!whole) {
    return plan;
  }
  const { latitude, longitude } = order[at]!.position;
  const { before, after } = cutSections(whole.sections, [longitude, latitude]);
  const parts: Leg[] = [
    { from: previous.id, to: stopId, sections: before },
    { from: stopId, to: next.id, sections: after },
  ];
  return { ...plan, legs: plan.legs!.flatMap((leg) => (leg === whole ? parts : [leg])) };
}

/**
 * Joins the legs on both sides of the waypoint into one leg between its neighbours, at the place of
 * the first of them. The plan still holds the waypoint; the same plan is returned at an end or if
 * neither leg has sections.
 */
export function withJoinedLeg(plan: Plan, id: string): Plan {
  const order = waypointsInOrder(plan);
  const at = order.findIndex((waypoint) => waypoint.id === id);
  const previous = order[at - 1];
  const next = order[at + 1];
  if (!previous || !next) {
    return plan;
  }
  const first = sectionsOf(plan, previous.id, id);
  const second = sectionsOf(plan, id, next.id);
  if (first.length + second.length === 0) {
    return plan;
  }
  const joined: Leg = { from: previous.id, to: next.id, sections: joinSections(first, second) };
  const replaced = new Set([`${previous.id}>${id}`, `${id}>${next.id}`]);
  let placed = false;
  const legs = plan.legs!.flatMap((leg) => {
    if (!replaced.has(`${leg.from}>${leg.to}`)) {
      return [leg];
    }
    const result = placed ? [] : [joined];
    placed = true;
    return result;
  });
  return { ...plan, legs };
}

/**
 * Replaces every leg that now runs against the tour order, its `to` directly followed by its
 * `from`, by its reverse. Returns the same plan if there is none.
 */
export function withReversedLegs(plan: Plan): Plan {
  const order = waypointsInOrder(plan).map((waypoint) => waypoint.id);
  const runsBackwards = (leg: Leg) => order.indexOf(leg.to) >= 0 && order[order.indexOf(leg.to) + 1] === leg.from;
  if (!plan.legs?.some(runsBackwards)) {
    return plan;
  }
  const reversed = (leg: Leg): Leg => ({
    from: leg.to,
    to: leg.from,
    sections: leg.sections.map(reversedSection).reverse(),
  });
  return { ...plan, legs: plan.legs.map((leg) => (runsBackwards(leg) ? reversed(leg) : leg)) };
}
