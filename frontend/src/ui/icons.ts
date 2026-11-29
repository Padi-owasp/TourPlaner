const PIN_PATH = 'M55 125 C55 125 8 72 8 48 A47 47 0 0 1 102 48 C102 72 55 125 55 125Z';

/** The TourPlaner logo at header size: map pin with a light circle holding mountains. */
export const LOGO_SVG =
  `<svg width="24" height="28" viewBox="0 0 110 130" aria-hidden="true"><path d="${PIN_PATH}" style="fill: var(--lake-blue)"/>` +
  '<circle cx="55" cy="48" r="36" style="fill: var(--meadow)"/>' +
  '<polygon points="22,62 42,34 52,48 62,30 88,62" style="fill: var(--forest-green)"/></svg>';

/**
 * A solid map pin in the logo's shape, filled with the current text colour, with no picture inside.
 * An optional number, such as a stop number, is written in white in the middle of the pin head.
 */
export function pinSvg(label?: number): string {
  const text =
    label === undefined
      ? ''
      : `<text x="55" y="66" font-size="52" font-weight="700" fill="white" text-anchor="middle">${label}</text>`;
  return `<svg width="28" height="33" viewBox="0 0 110 130" aria-hidden="true"><path d="${PIN_PATH}" fill="currentColor"/>${text}</svg>`;
}

/** Map button icon: both pins with corner marks. */
export const ZOOM_TO_TOUR_SVG =
  '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<path d="M7 21s-4-4.5-4-7.5a4 4 0 0 1 8 0C11 16.5 7 21 7 21z" style="fill: var(--lake-blue)"/>' +
  '<path d="M17 13s-4-4.5-4-7.5a4 4 0 0 1 8 0C21 8.5 17 13 17 13z" style="fill: var(--sunset-orange)"/>' +
  '<path d="M2 3l3 0M2 3v3M22 21h-3M22 21v-3" stroke="currentColor" stroke-width="2"/></svg>';

/** Map button icon: magnifier with a back arrow. */
export const BACK_TO_VIEW_SVG =
  '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l5 5"/><path d="M13.5 11h-5M10 8.5L7.5 11l2.5 2.5"/></svg>';

/** Hamburger icon of the menu button. */
export const MENU_SVG =
  '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">' +
  '<path d="M4 6h16M4 12h16M4 18h16"/></svg>';

/** Magnifier icon of the place search button. */
export const SEARCH_SVG =
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">' +
  '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l5 5"/></svg>';

/** Pencil icon of the button that renames a waypoint. */
export const RENAME_SVG =
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13 7l4 4"/></svg>';
