import type { PlanStore } from '../plan/planStore';
import type { LngLat } from '../plan/section';
import { fillOf, gapKey, gapsOf, type Gap } from './gaps';

/** The answer to the question for a way between two points: the way, or why there is none. */
export type WayAnswer = { result: 'path'; line: readonly LngLat[] } | { result: 'no-path' } | { result: 'too-far' };

/** What the gap filling needs from outside. */
export type GapFillingSteps = Readonly<{
  /**
   * Calculates a way that starts and ends exactly at the points; rejects if that is not possible right
   * now. The signal tells that the answer is no longer needed.
   */
  calculate(start: LngLat, end: LngLat, signal: AbortSignal): Promise<WayAnswer>;
  /** Whether the leg is still changing, so its gaps must wait. */
  waits(from: string, to: string): boolean;
  /** Resolves after the time in milliseconds. */
  pause(ms: number): Promise<void>;
}>;

/** Pauses in milliseconds before a failed request is repeated; after the last one the gap is given up. */
const RETRY_PAUSES_MS = [2000, 4000, 8000];

/** How many gaps could not be filled: `unavailable` ones may work later, `unroutable` ones have no way. */
export type GapProblems = Readonly<{ unavailable: number; unroutable: number }>;

/** Fills the gaps of the tour. */
export interface GapFilling {
  /** Looks for gaps to fill, e.g. after a leg stopped waiting. */
  check(): void;
  /** Asks again for the gaps that were unavailable. */
  retry(): void;
  /** Returns how many gaps of the current plan could not be filled. */
  problems(): GapProblems;
  /** Registers a listener told whenever the problems may have changed. */
  subscribe(listener: () => void): void;
}

/**
 * Starts filling the gaps of the store's plan, now and after every change. One gap is asked for at a
 * time, always the first open one of the current plan. A failed request is repeated a few times, because
 * the routing service is often busy only for a moment. When the gap asked for is gone, its request is
 * abandoned and the next gap follows at once.
 */
export function startGapFilling(store: PlanStore, steps: GapFillingSteps): GapFilling {
  const problems = new Map<string, keyof GapProblems>();
  const listeners = new Set<() => void>();
  let running = false;
  /** The gap being asked for. */
  let current: { key: string; abandoned: AbortController } | undefined;

  const keyOf = (gap: Gap): string => gapKey([gap.start, gap.end]);
  const currentKeys = (): Set<string> => new Set(gapsOf(store.plan()).map(keyOf));
  const nextGap = (): Gap | undefined =>
    gapsOf(store.plan()).find(
      (gap) => !fillOf(store.plan(), gap) && !problems.has(keyOf(gap)) && !steps.waits(gap.from, gap.to),
    );
  const notify = (): void => listeners.forEach((listener) => listener());

  /** Asks for the way, repeatedly if that fails; `undefined` if no attempt was answered or the gap is gone. */
  const calculate = async ({ start, end }: Gap, signal: AbortSignal): Promise<WayAnswer | undefined> => {
    for (const pause of [...RETRY_PAUSES_MS, undefined]) {
      try {
        return await unlessAborted(steps.calculate(start, end, signal), signal);
      } catch {
        if (signal.aborted || pause === undefined) return undefined;
      }
      await unlessAborted(steps.pause(pause), signal).catch(() => {});
      if (signal.aborted) return undefined;
    }
    return undefined;
  };
  const fill = async (gap: Gap): Promise<void> => {
    const key = keyOf(gap);
    const abandoned = new AbortController();
    current = { key, abandoned };
    const answer = await calculate(gap, abandoned.signal);
    current = undefined;
    const keys = currentKeys();
    if (abandoned.signal.aborted || !keys.has(key)) return;
    if (answer?.result === 'path' && gapKey(answer.line) === key) {
      const kept = (store.plan().fills ?? []).filter((line) => keys.has(gapKey(line)));
      store.setFills([...kept, answer.line]);
      return;
    }
    problems.set(key, answer && answer.result !== 'path' ? 'unroutable' : 'unavailable');
    notify();
  };
  const run = async (): Promise<void> => {
    if (running) return;
    running = true;
    try {
      for (let gap = nextGap(); gap; gap = nextGap()) await fill(gap);
    } finally {
      running = false;
    }
  };
  const check = (): void => {
    const keys = currentKeys();
    [...problems.keys()].filter((key) => !keys.has(key)).forEach((key) => problems.delete(key));
    if (current && !keys.has(current.key)) current.abandoned.abort();
    notify();
    void run();
  };

  store.subscribe((_, cause) => {
    if (cause === 'load') problems.clear();
    check();
  });
  check();

  return {
    check,
    retry() {
      [...problems].filter(([, problem]) => problem === 'unavailable').forEach(([key]) => problems.delete(key));
      check();
    },
    problems() {
      const kinds = [...problems.values()];
      const count = (kind: keyof GapProblems): number => kinds.filter((problem) => problem === kind).length;
      return { unavailable: count('unavailable'), unroutable: count('unroutable') };
    },
    subscribe: (listener) => void listeners.add(listener),
  };
}

/** Settles like the promise, but rejects as soon as the signal is aborted. */
function unlessAborted<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const abort = (): void => reject(new Error('No longer needed'));
    signal.addEventListener('abort', abort, { once: true });
    promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
  });
}
