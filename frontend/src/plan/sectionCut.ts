import type { LngLat, Section } from './section';

/** The sections before and after a point that cuts a leg. */
export type CutSections = Readonly<{ before: readonly Section[]; after: readonly Section[] }>;

/** Squared distance in a flat projection around `at`: longitude scaled by the cosine of its latitude. */
function flatDistance(point: LngLat, at: LngLat): number {
  const dx = (point[0] - at[0]) * Math.cos((at[1] * Math.PI) / 180);
  const dy = point[1] - at[1];
  return dx * dx + dy * dy;
}

/** Finds the route point nearest to `at`; the earlier section, then the earlier point, wins a tie. */
function nearestPoint(sections: readonly Section[], at: LngLat): { section: number; point: number } {
  let best = { section: 0, point: 0 };
  let bestDistance = Infinity;
  sections.forEach((section, s) =>
    section.line.forEach((point, p) => {
      const distance = flatDistance(point, at);
      if (distance < bestDistance) {
        best = { section: s, point: p };
        bestDistance = distance;
      }
    }),
  );
  return best;
}

/** Cuts the sections at the route point nearest to `at`; empty input gives two empty lists. */
export function cutSections(sections: readonly Section[], at: LngLat): CutSections {
  if (sections.length === 0) {
    return { before: [], after: [] };
  }
  const { section: s, point: p } = nearestPoint(sections, at);
  const cut = sections[s]!;
  const head = { ...cut, line: cut.line.slice(0, p + 1) };
  const tail = { ...cut, line: cut.line.slice(p) };
  return {
    before: [...sections.slice(0, s), ...(p === 0 ? [] : [p === cut.line.length - 1 ? cut : head])],
    after: [...(p === cut.line.length - 1 ? [] : [p === 0 ? cut : tail]), ...sections.slice(s + 1)],
  };
}

/** Appends `second` to `first`, merging touching pieces of the same route at the seam. */
export function joinSections(first: readonly Section[], second: readonly Section[]): readonly Section[] {
  const last = first.at(-1);
  const next = second[0];
  if (!last || !next || last.routeId !== next.routeId || !samePoint(last.line.at(-1)!, next.line[0]!)) {
    return [...first, ...second];
  }
  return [...first.slice(0, -1), { ...last, line: [...last.line, ...next.line.slice(1)] }, ...second.slice(1)];
}

function samePoint(a: LngLat, b: LngLat): boolean {
  return a[0] === b[0] && a[1] === b[1];
}

/** The section running the other way: line reversed. */
export function reversedSection(section: Section): Section {
  return { ...section, line: [...section.line].reverse() };
}
