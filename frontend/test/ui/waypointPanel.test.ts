import { describe, expect, it, vi } from 'vitest';
import { createPlanStore } from '../../src/plan/planStore';
import { renderWaypointPanel } from '../../src/ui/waypointPanel';

describe('renderWaypointPanel', () => {
  it('holds a Start and a Destination field under the title Waypoints', () => {
    const panel = renderWaypointPanel(createPlanStore(), vi.fn());
    document.body.replaceChildren(panel);

    expect(panel.querySelector('h2')!.textContent).toBe('Waypoints');
    expect([...panel.querySelectorAll('label')].map((label) => label.textContent)).toEqual(['Start', 'Destination']);
    expect([...panel.querySelectorAll('input')].map((input) => input.id)).toEqual([
      'place-search-start',
      'place-search-destination',
    ]);
  });

  it('sets and removes the ends of the plan', async () => {
    const store = createPlanStore();
    const bern = { name: 'Bern', type: 'City', area: 'Switzerland', latitude: 46.95, longitude: 7.45 };
    const panel = renderWaypointPanel(store, vi.fn(async () => [bern]));
    document.body.replaceChildren(panel);
    const destination = panel.querySelector<HTMLInputElement>('#place-search-destination')!;

    destination.focus();
    destination.value = 'Bern';
    destination.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 0));
    panel.querySelector<HTMLElement>('[role="option"]')!.click();

    expect(store.plan().destination?.place).toEqual(bern);
    expect(store.plan().start).toBeUndefined();
    panel.querySelectorAll<HTMLButtonElement>('button[aria-label="Remove"]')[1].click();
    expect(store.plan().destination).toBeUndefined();
  });
});
