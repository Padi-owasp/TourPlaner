/** Lets the arrow keys, Home and End move the focus between the `menuitem` entries of the menu. */
export function moveFocusWithKeys(menu: HTMLElement): void {
  menu.addEventListener('keydown', (event) => {
    const entries = [...menu.querySelectorAll<HTMLElement>('[role="menuitem"]')];
    const current = entries.indexOf(document.activeElement as HTMLElement);
    const target = {
      ArrowDown: (current + 1) % entries.length,
      ArrowUp: (current - 1 + entries.length) % entries.length,
      Home: 0,
      End: entries.length - 1,
    }[event.key];
    if (target !== undefined) {
      event.preventDefault();
      entries[target].focus();
    }
  });
}

/** Returns the start of a box of the size at the wanted start, moved back so it stays inside the room. */
export function placed(wanted: number, size: number, room: number): number {
  return Math.max(0, Math.min(wanted, room - size));
}
