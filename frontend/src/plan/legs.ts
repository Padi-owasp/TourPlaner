import { waypointsInOrder, type Leg, type Plan, type SectionRef } from './plan';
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

/**
 * Returns the plan without the section the ref points to; the same plan if there is no such section.
 * An emptied leg stays until {@link keepNeighbourLegs} drops it.
 */
export function withoutSection(plan: Plan, ref: SectionRef): Plan {
  return withLegSections(plan, ref, (sections) => sections.toSpliced(ref.index, 1));
}

/**
 * Moves the section in front of the section at `gap` (`gap` equal to the number of sections moves it
 * to the end). Returns the same plan if there is no such section or it stays where it is.
 */
export function withMovedSection(plan: Plan, ref: SectionRef, gap: number): Plan {
  const { index } = ref;
  if (gap === index || gap === index + 1) {
    return plan;
  }
  return withLegSections(plan, ref, (sections) =>
    sections.toSpliced(index, 1).toSpliced(gap > index ? gap - 1 : gap, 0, sections[index]!),
  );
}

/** Returns the plan with the section the ref points to replaced; the same plan if there is no such section. */
export function withReplacedSection(plan: Plan, ref: SectionRef, section: Section): Plan {
  return withLegSections(plan, ref, (sections) => sections.with(ref.index, section));
}

/**
 * Returns the plan with the sections of the leg from `from` to `to` set; the same plan if there is no
 * such leg or it already holds that very list.
 */
export function withSections(plan: Plan, from: string, to: string, sections: readonly Section[]): Plan {
  const leg = findLeg(plan, from, to);
  return !leg || leg.sections === sections ? plan : withLeg(plan, leg, { ...leg, sections });
}

/** Changes the sections of the ref's leg if the ref points to a section; otherwise returns the same plan. */
function withLegSections(
  plan: Plan,
  { from, to, index }: SectionRef,
  change: (sections: readonly Section[]) => readonly Section[],
): Plan {
  const leg = findLeg(plan, from, to);
  if (!leg || index < 0 || index >= leg.sections.length) {
    return plan;
  }
  return withLeg(plan, leg, { ...leg, sections: change(leg.sections) });
}

/** Returns the leg from `from` to `to`, if the plan has one. */
function findLeg(plan: Plan, from: string, to: string): Leg | undefined {
  return plan.legs?.find((leg) => leg.from === from && leg.to === to);
}

/** Returns the plan with the leg replaced by the changed one. */
function withLeg(plan: Plan, leg: Leg, changed: Leg): Plan {
  return { ...plan, legs: plan.legs!.map((candidate) => (candidate === leg ? changed : candidate)) };
}
