import type { RouteData } from './routeData';

/** Returns a loader that loads each route once and shares it; a failed load is forgotten, so the next call tries again. */
export function cachedRoutes(load: (id: string) => Promise<RouteData>): (id: string) => Promise<RouteData> {
  const loads = new Map<string, Promise<RouteData>>();
  return (id) => {
    const known = loads.get(id);
    if (known) return known;
    const loading = load(id);
    loads.set(id, loading);
    loading.catch(() => loads.delete(id));
    return loading;
  };
}
