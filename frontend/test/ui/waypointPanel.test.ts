import { describe, expect, it, vi } from 'vitest';
import { createPlanStore } from '../../src/plan/planStore';
import { renderWaypointPanel } from '../../src/ui/waypointPanel';

describe('renderWaypointPanel', () => {
  it('holds a Start and a Destination field under the title Waypoints', () => {
    const panel = renderWaypointPanel(createPlanStore(), vi.fn());
    document.body.replaceChildren(panel);

    expect(panel.querySelector('h2')!.textContent).toBe('Waypoints');
    expect([...panel.querySelectorAll('label')].map((label) => label.textContent)).toEqual(['Start', 'Destination']);
    const ids = [...panel.querySelectorAll('input')].map((input) => input.id);
    expect(new Set(ids).size).toBe(2);
  });
});
