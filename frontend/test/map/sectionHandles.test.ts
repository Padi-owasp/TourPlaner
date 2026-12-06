import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createSectionHandles, type HandleMarker } from '../../src/map/sectionHandles';
import { createPlanStore } from '../../src/plan/planStore';
import type { LngLat } from '../../src/plan/section';
import { pendingWaypoint, type Position } from '../../src/plan/waypoint';
import { createLegMode, type LegMode } from '../../src/route/legMode';
import type { RouteData } from '../../src/route/routeData';
import { at, metres, position } from '../route/geometry';

const route: RouteData = { id: 'relation/1', name: 'Aare-Route', level: 'national', lines: [[at(0, 0), at(1000, 0)]] };

type Shown = { role: 'start' | 'end'; at: LngLat; removed: boolean; onDrag(to: Position): void; onDragEnd(to: Position): void };

describe('createSectionHandles', () => {
  let mode: LegMode;
  let shown: Shown[];
  let onSectionChange: ReturnType<typeof vi.fn<() => void>>;
  let frames: (() => void)[];
  let ids: { from: string; to: string };

  const live = (): Shown[] => shown.filter((marker) => !marker.removed);
  const edit = async (): Promise<void> => {
    mode.start(ids.from, ids.to);
    await mode.click({ west: 0, south: 0, east: 1, north: 1 }, { x: 0, y: 0 });
  };
  const editor = () => {
    const state = mode.state();
    if (state.kind !== 'editing') throw new Error('not editing');
    return state.editor;
  };

  beforeEach(() => {
    const store = createPlanStore();
    const from = pendingWaypoint(position(100, 0));
    const to = pendingWaypoint(position(900, 0));
    store.setEnd('start', from);
    store.setEnd('destination', to);
    ids = { from: from.id, to: to.id };
    mode = createLegMode(store, {
      routesAt: async () => [route],
      loadRoute: async () => route,
      chooseRoute: async () => undefined,
      hint: () => {},
    });
    shown = [];
    frames = [];
    onSectionChange = vi.fn<() => void>();
    createSectionHandles(
      (role, start, onDrag, onDragEnd): HandleMarker => {
        const marker: Shown = { role, at: start, removed: false, onDrag, onDragEnd };
        shown.push(marker);
        return { setAt: (next) => void (marker.at = next), remove: () => void (marker.removed = true) };
      },
      mode,
      onSectionChange,
      (frame) => void frames.push(frame),
    );
  });

  it('shows two handles while editing', async () => {
    expect(live()).toEqual([]);

    await edit();

    expect(live().map((marker) => marker.role)).toEqual(['start', 'end']);
    expect(metres(live()[0].at, at(100, 0))).toBeLessThan(1);
    expect(metres(live()[1].at, at(900, 0))).toBeLessThan(1);
  });

  it('removes them outside editing', async () => {
    await edit();

    mode.cancel();

    expect(live()).toEqual([]);
  });

  it('moves the section while dragging, once per frame', async () => {
    await edit();
    const end = live()[1];

    end.onDrag(position(600, 30));
    end.onDrag(position(500, 30));
    expect(onSectionChange).not.toHaveBeenCalled();
    frames.forEach((frame) => frame());

    expect(frames).toHaveLength(1);
    expect(metres(editor().end().at, at(500, 0))).toBeLessThan(1);
    expect(end.at).toEqual(editor().end().at);
    expect(onSectionChange).toHaveBeenCalledTimes(1);
  });

  it('moves the start on drag end at once', async () => {
    await edit();
    const start = live()[0];

    start.onDragEnd(position(300, -40));

    expect(metres(editor().start().at, at(300, 0))).toBeLessThan(1);
    expect(start.at).toEqual(editor().start().at);
    expect(onSectionChange).toHaveBeenCalledTimes(1);
  });

  it('a frame after the drag end changes nothing more', async () => {
    await edit();
    const end = live()[1];

    end.onDrag(position(600, 0));
    end.onDragEnd(position(400, 0));
    frames.forEach((frame) => frame());

    expect(metres(editor().end().at, at(400, 0))).toBeLessThan(1);
    expect(onSectionChange).toHaveBeenCalledTimes(1);
  });
});
