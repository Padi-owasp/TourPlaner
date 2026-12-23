import { describe, expect, it, vi } from 'vitest';
import { cachedRoutes } from '../../src/route/routeCache';
import type { RouteData } from '../../src/route/routeData';
import { at } from './geometry';

const route = (id: string): RouteData => ({ id, name: id, level: 'national', lines: [[at(0, 0), at(100, 0)]] });

describe('cachedRoutes', () => {
  it('loads a route once', async () => {
    const load = vi.fn(async (id: string) => route(id));
    const routes = cachedRoutes(load);

    const first = await routes('relation/1');

    expect(first).toEqual(route('relation/1'));
    expect(await routes('relation/1')).toBe(first);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('shares a pending load', async () => {
    let resolve!: (data: RouteData) => void;
    const load = vi.fn(() => new Promise<RouteData>((done) => (resolve = done)));
    const routes = cachedRoutes(load);

    const both = Promise.all([routes('relation/1'), routes('relation/1')]);
    resolve(route('relation/1'));

    const [first, second] = await both;
    expect(first).toBe(second);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('loads again after a failure', async () => {
    const load = vi.fn(async (id: string) => route(id)).mockRejectedValueOnce(new Error('offline'));
    const routes = cachedRoutes(load);

    await expect(routes('relation/1')).rejects.toThrow('offline');

    expect(await routes('relation/1')).toEqual(route('relation/1'));
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('loads different routes separately', async () => {
    const load = vi.fn(async (id: string) => route(id));
    const routes = cachedRoutes(load);

    expect((await routes('relation/1')).id).toBe('relation/1');
    expect((await routes('relation/2')).id).toBe('relation/2');
    expect(load).toHaveBeenCalledTimes(2);
  });
});
