import type { LegMode, LegModeState } from '../route/legMode';

/** The bar's element; `refresh` shows the editor's current state again, e.g. after a handle was dragged. */
export type LegModeBar = HTMLElement & { refresh(): void };

/**
 * Creates the bar telling what the leg mode is doing, with its buttons. It is hidden while the mode
 * is off and follows the mode's state changes; waypoint ids are shown by `nameOf`.
 */
export function createLegModeBar(mode: LegMode, nameOf: (id: string) => string): LegModeBar {
  const element = document.createElement('div');
  element.className = 'leg-mode-bar';
  element.setAttribute('role', 'status');
  const title = document.createElement('p');
  title.className = 'leg-mode-bar__title';
  const detail = document.createElement('p');
  detail.className = 'leg-mode-bar__detail';
  const apply = button('Apply', () => mode.apply());
  const cancel = button('Cancel', () => mode.cancel());
  const done = button('Done', () => mode.done());
  const buttons = document.createElement('div');
  buttons.className = 'leg-mode-bar__buttons';
  buttons.append(apply, cancel, done);
  element.append(title, detail, buttons);

  const render = (state: LegModeState): void => {
    element.hidden = state.kind === 'off';
    if (state.kind === 'off') return;
    title.textContent = `Define leg ${nameOf(state.from)} \u2192 ${nameOf(state.to)}`;
    const editing = state.kind === 'editing';
    apply.hidden = cancel.hidden = !editing;
    done.hidden = editing;
    if (state.kind === 'editing') {
      const { ref, name } = state.editor.section();
      detail.textContent = ref ? `${ref} ${name}` : name;
      apply.disabled = !state.editor.canApply();
    } else {
      detail.textContent = state.kind === 'loading' ? `Loading ${state.name}\u2026` : 'Click a route on the map.';
    }
  };
  render(mode.state());
  mode.subscribe(render);
  return Object.assign(element, { refresh: () => render(mode.state()) });
}

function button(label: string, onClick: () => void): HTMLButtonElement {
  const element = document.createElement('button');
  element.type = 'button';
  element.textContent = label;
  element.addEventListener('click', onClick);
  return element;
}
