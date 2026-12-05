import { waypointsInOrder, type Leg, type Plan } from './plan';
import type { Section } from './section';

/**
 * Drops the legs whose `from` is not directly followed by `to` in tour order, and legs without
 * sections. Returns the same plan if nothing is dropped.
 */
export function keepNeighbourLegs(plan: Plan): Plan {
  if (!plan.legs) {
    return plan;
  }
  const order = waypointsInOrder(plan).map((waypoint) => waypoint.id);
  const kept = plan.legs.filter(
    (leg) => leg.sections.length > 0 && order.indexOf(leg.from) >= 0 && order[order.indexOf(leg.from) + 1] === leg.to,
  );
  if (kept.length === plan.legs.length) {
    return plan;
  }
  const { legs: _dropped, ...rest } = plan;
  return kept.length > 0 ? { ...rest, legs: kept } : rest;
}

/** Returns the plan with the section appended to the leg from `from` to `to`, creating the leg if needed. */
export function withSection(plan: Plan, from: string, to: string, section: Section): Plan {
  const legs = plan.legs ?? [];
  const known = legs.some((leg) => leg.from === from && leg.to === to);
  const extend = (leg: Leg): Leg => (leg.from === from && leg.to === to ? { ...leg, sections: [...leg.sections, section] } : leg);
  return { ...plan, legs: known ? legs.map(extend) : [...legs, { from, to, sections: [section] }] };
}
