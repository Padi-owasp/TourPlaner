import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPlanStore, type Plan, type PlanStore } from '../../src/plan/planStore';
import type { LngLat, Section } from '../../src/plan/section';
import { pendingWaypoint } from '../../src/plan/waypoint';
import { startGapFilling, type GapFilling, type WayAnswer } from '../../src/route/gapFilling';
import { fillOf, gapsOf } from '../../src/route/gaps';
import { at, position } from './geometry';

const start = pendingWaypoint(position(0, 0));
const stop = pendingWaypoint(position(1000, 0));
const destination = pendingWaypoint(position(2000, 0));
const direct: Plan = { start, stops: [], destination };
const withStop: Plan = { start, stops: [stop], destination };
const settle = (): Promise<void> => new Promise((done) => setTimeout(done));

type Request = { start: LngLat; end: LngLat; signal: AbortSignal; answer(answer: WayAnswer): void; fail(): void };

describe('gapFilling', () => {
  let store: PlanStore;
  let filling: GapFilling;
  let requests: Request[];
  let waiting: Set<string>;
  let pauses: number[];
  /** Whether pauses between attempts end only when the gap is gone. */
  let endlessPauses: boolean;

  const begin = (plan: Plan): void => {
    store = createPlanStore(plan);
    filling = startGapFilling(store, {
      calculate: (from, to, signal) =>
        new Promise((resolve, reject) => {
          requests.push({ start: from, end: to, signal, answer: resolve, fail: () => reject(new Error('busy')) });
        }),
      waits: (from) => waiting.has(from),
      pause: (ms) => {
        pauses.push(ms);
        return endlessPauses ? new Promise(() => {}) : Promise.resolve();
      },
    });
  };
  const wayFor = ({ start: from, end }: Request): WayAnswer => ({ result: 'path', line: [from, at(500, 300), end] });
  /** Answers the latest request and waits for what follows. */
  const answer = async (reply: (request: Request) => void = (request) => request.answer(wayFor(request))): Promise<void> => {
    reply(requests.at(-1)!);
    await settle();
  };
  /** Fails the latest request and its repetitions until the gap is given up. */
  const failForGood = async (): Promise<void> => {
    for (let attempt = 1; attempt <= 4; attempt++) await answer((request) => request.fail());
  };
  const filled = (): number => gapsOf(store.plan()).filter((gap) => fillOf(store.plan(), gap)).length;

  beforeEach(() => {
    requests = [];
    waiting = new Set();
    pauses = [];
    endlessPauses = false;
  });

  it('fills the gap of a leg without sections', async () => {
    begin({ start, stops: [] });
    store.setEnd('destination', destination);

    await answer();

    expect(filled()).toBe(1);
    expect(requests).toHaveLength(1);
  });

  it('fills the gaps of a loaded tour', async () => {
    begin({ stops: [] });
    store.load(withStop);

    await answer();
    await answer();

    expect(filled()).toBe(2);
  });

  it('asks only for gaps without a fill', async () => {
    const [first] = gapsOf(withStop);

    begin({ ...withStop, fills: [[first.start, first.end]] });

    expect(requests.map((request) => request.start)).toEqual([gapsOf(withStop)[1].start]);
  });

  it('asks for one gap at a time', async () => {
    begin(withStop);
    await settle();
    expect(requests).toHaveLength(1);

    await answer();

    expect(requests).toHaveLength(2);
  });

  it('asks only for the changed leg', async () => {
    begin(withStop);
    await answer();
    await answer();

    store.update(destination.id, { position: position(3000, 0) });
    await answer();

    expect(requests).toHaveLength(3);
    expect(filled()).toBe(2);
  });

  it('waits for a leg that is still changing', async () => {
    waiting.add(start.id);
    begin(withStop);
    await answer();
    expect(requests.map((request) => request.start)).toEqual([gapsOf(withStop)[1].start]);

    waiting.clear();
    filling.check();
    await answer();

    expect(filled()).toBe(2);
  });

  it('drops the answer for a gap that is gone', async () => {
    begin(direct);
    const [outdated] = requests;

    store.update(destination.id, { position: position(3000, 0) });
    await settle();
    outdated.answer(wayFor(outdated));
    await settle();

    expect(store.plan().fills).toBeUndefined();
    expect(requests).toHaveLength(2);
  });

  it('goes on with the gaps of a tour loaded meanwhile', async () => {
    begin(direct);

    store.load({ start: stop, stops: [], destination });
    await settle();
    await answer();

    expect(filled()).toBe(1);
    expect(filling.problems()).toEqual({ unavailable: 0, unroutable: 0 });
  });

  it('counts an unavailable gap and goes on', async () => {
    begin(withStop);
    const listener = vi.fn();
    filling.subscribe(listener);

    await failForGood();
    expect(listener).toHaveBeenCalled();
    await answer();

    expect(filling.problems()).toEqual({ unavailable: 1, unroutable: 0 });
    expect(filled()).toBe(1);
  });

  it('repeats a failed request with growing pauses', async () => {
    begin(direct);

    await answer((request) => request.fail());
    await answer((request) => request.fail());
    expect(filling.problems()).toEqual({ unavailable: 0, unroutable: 0 });
    await answer();

    expect(pauses).toEqual([2000, 4000]);
    expect(filled()).toBe(1);
  });

  it('gives up after four attempts', async () => {
    begin(direct);

    await failForGood();

    expect(requests).toHaveLength(4);
    expect(pauses).toEqual([2000, 4000, 8000]);
    expect(filling.problems()).toEqual({ unavailable: 1, unroutable: 0 });
  });

  it('asks for the new gap at once when the requested one is gone', async () => {
    begin(direct);

    store.update(destination.id, { position: position(3000, 0) });
    await settle();

    expect(requests).toHaveLength(2);
    expect(requests[0].signal.aborted).toBe(true);
    expect(requests[1].signal.aborted).toBe(false);
    await answer();
    expect(filled()).toBe(1);
  });

  it('ends the pause between attempts when the gap is gone', async () => {
    endlessPauses = true;
    begin(direct);
    await answer((request) => request.fail());
    expect(requests).toHaveLength(1);

    store.update(destination.id, { position: position(3000, 0) });
    await settle();

    expect(requests).toHaveLength(2);
    expect(filling.problems()).toEqual({ unavailable: 0, unroutable: 0 });
  });

  it('goes on with the open request when another leg changes', async () => {
    begin(withStop);

    store.update(destination.id, { position: position(3000, 0) });
    await settle();

    expect(requests).toHaveLength(1);
    expect(requests[0].signal.aborted).toBe(false);
  });

  it('asks again on retry, only for unavailable gaps', async () => {
    begin(withStop);
    await answer((request) => request.answer({ result: 'no-path' }));
    await failForGood();

    filling.retry();
    expect(filling.problems()).toEqual({ unavailable: 0, unroutable: 1 });
    await answer();

    expect(requests).toHaveLength(6);
    expect(filled()).toBe(1);
  });

  it('does not ask again for a gap without a path', async () => {
    begin(direct);
    await answer((request) => request.answer({ result: 'too-far' }));

    store.update(start.id, { name: 'Home' });
    await settle();

    expect(requests).toHaveLength(1);
    expect(filling.problems()).toEqual({ unavailable: 0, unroutable: 1 });
  });

  it('forgets the problem when the gap changes', async () => {
    begin(direct);
    await answer((request) => request.answer({ result: 'no-path' }));

    store.update(destination.id, { position: position(3000, 0) });
    expect(filling.problems()).toEqual({ unavailable: 0, unroutable: 0 });
    await settle();
    store.update(destination.id, { position: destination.position });
    await settle();
    await answer();

    expect(filled()).toBe(1);
    expect(filling.problems()).toEqual({ unavailable: 0, unroutable: 0 });
  });

  it('forgets the problems when a tour is loaded', async () => {
    begin(direct);
    await answer((request) => request.answer({ result: 'no-path' }));

    store.load({ ...direct });
    await settle();

    expect(requests).toHaveLength(2);
  });

  it('removes outdated fills when it writes', async () => {
    const outdated = [at(0, 0), at(9, 9000)];
    begin({ ...direct, fills: [outdated] });

    await answer();

    expect(store.plan().fills).toHaveLength(1);
    expect(store.plan().fills).not.toContain(outdated);
  });

  it('counts a way that misses the ends of the gap as unavailable', async () => {
    begin(direct);

    await answer((request) => request.answer({ result: 'path', line: [at(1, 100), request.end] }));

    expect(filling.problems()).toEqual({ unavailable: 1, unroutable: 0 });
    expect(requests).toHaveLength(1);
  });

  it('fills the gaps around a section', async () => {
    const section: Section = { routeId: 'relation/1', name: 'Aare', level: 'national', line: [at(500, 0), at(1500, 0)] };
    begin({ ...direct, legs: [{ from: start.id, to: destination.id, sections: [section] }] });

    await answer();
    await answer();

    expect(filled()).toBe(2);
    expect(requests).toHaveLength(2);
  });
});
