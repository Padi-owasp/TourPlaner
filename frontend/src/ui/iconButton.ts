/**
 * Creates a button showing only an icon, named by its tooltip, with an optional extra class; it keeps
 * the focus where it is when clicked.
 */
export function iconButton(name: string, icon: string, className?: string): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.classList.add('icon-button', ...(className ? [className] : []));
  button.setAttribute('aria-label', name);
  button.title = name;
  button.innerHTML = icon;
  button.addEventListener('mousedown', (event) => event.preventDefault());
  return button;
}
