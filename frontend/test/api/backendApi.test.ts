import { describe, expect, it, vi } from 'vitest';
import {
  calculateWay,
  fetchAppInfo,
  loadRoute,
  PlaceSearchUnavailableError,
  reversePlace,
  routesIn,
  searchPlaces,
} from '../../src/api/backendApi';
import { RoutesUnavailableError } from '../../src/route/routeData';

const bern = { name: 'Bern', type: 'city', area: 'Bern, Switzerland', latitude: 46.95, longitude: 7.45 };

const answering = (body: BodyInit, status = 200): typeof fetch =>
  vi.fn(async () => new Response(body, { status }));

describe('searchPlaces', () => {
  it('encodes the query into the request URL', async () => {
    const fetchFn = answering('[]');
    await searchPlaces('St. Gallen & Appenzell', fetchFn);
    expect(fetchFn).toHaveBeenCalledWith('/api/places?q=St.%20Gallen%20%26%20Appenzell');
  });

  it('returns the parsed places', async () => {
    expect(await searchPlaces('Bern', answering(JSON.stringify([bern])))).toEqual([bern]);
  });

  it.each([503, 500, 400])('rejects with status %i as unavailable', async (status) => {
    await expect(searchPlaces('Bern', answering('', status))).rejects.toBeInstanceOf(PlaceSearchUnavailableError);
  });

  it('rejects invalid JSON as unavailable', async () => {
    await expect(searchPlaces('Bern', answering('<html>'))).rejects.toBeInstanceOf(PlaceSearchUnavailableError);
  });

  it.each(['{}', 'null'])('rejects body %s that is not an array as unavailable', async (body) => {
    await expect(searchPlaces('Bern', answering(body))).rejects.toBeInstanceOf(PlaceSearchUnavailableError);
  });

  it('rejects a failed request as unavailable', async () => {
    const fetchFn = vi.fn(async () => {
      throw new TypeError('network down');
    });
    await expect(searchPlaces('Bern', fetchFn)).rejects.toBeInstanceOf(PlaceSearchUnavailableError);
  });
});

describe('fetchAppInfo', () => {
  it('reads the info endpoint', async () => {
    const fetchFn = answering(JSON.stringify({ name: 'TourPlaner', version: '1.2.3' }));
    expect(await fetchAppInfo(fetchFn)).toEqual({ name: 'TourPlaner', version: '1.2.3' });
    expect(fetchFn).toHaveBeenCalledWith('/api/info');
  });
});

describe('reversePlace', () => {
  it('requests the position', async () => {
    const fetchFn = answering(JSON.stringify(bern));
    expect(await reversePlace({ latitude: 46.95, longitude: 7.45 }, fetchFn)).toEqual(bern);
    expect(fetchFn).toHaveBeenCalledWith('/api/places/reverse?lat=46.95&lon=7.45');
  });

  it('returns null when nothing is near', async () => {
    expect(await reversePlace({ latitude: 0, longitude: 0 }, answering('', 404))).toBeNull();
  });

  it.each([503, 500, 400])('rejects with status %i as unavailable', async (status) => {
    await expect(reversePlace({ latitude: 0, longitude: 0 }, answering('', status))).rejects.toBeInstanceOf(
      PlaceSearchUnavailableError,
    );
  });

  it.each(['null', '[]', '{}', '<html>'])('rejects body %s that is not a place as unavailable', async (body) => {
    await expect(reversePlace({ latitude: 0, longitude: 0 }, answering(body))).rejects.toBeInstanceOf(
      PlaceSearchUnavailableError,
    );
  });

  it('rejects a failed request as unavailable', async () => {
    const fetchFn = vi.fn(async () => {
      throw new TypeError('network down');
    });
    await expect(reversePlace({ latitude: 0, longitude: 0 }, fetchFn)).rejects.toBeInstanceOf(
      PlaceSearchUnavailableError,
    );
  });
});

describe('routesIn', () => {
  const box = { west: 7.4, south: 46.9, east: 7.5, north: 47 };
  const aare = { id: 'relation/2938', ref: '8', name: 'Aare Route', level: 'national' };

  it('sends the four query parameters and returns the list', async () => {
    const fetchFn = answering(JSON.stringify([aare]));

    expect(await routesIn(box, fetchFn)).toEqual([aare]);
    expect(fetchFn).toHaveBeenCalledWith('/api/routes?west=7.4&south=46.9&east=7.5&north=47');
  });

  it.each([503, 400])('rejects with status %i as unavailable', async (status) => {
    await expect(routesIn(box, answering('', status))).rejects.toBeInstanceOf(RoutesUnavailableError);
  });

  it('rejects a body that is not a list as unavailable', async () => {
    await expect(routesIn(box, answering('{}'))).rejects.toBeInstanceOf(RoutesUnavailableError);
  });

  it('rejects a failed request as unavailable', async () => {
    const fetchFn = vi.fn(async () => {
      throw new TypeError('network down');
    });
    await expect(routesIn(box, fetchFn)).rejects.toBeInstanceOf(RoutesUnavailableError);
  });
});

describe('loadRoute', () => {
  const route = { id: 'relation/9001', name: 'Rhone Route', level: 'national', lines: [[[7, 46], [7.1, 46.1]]] };

  it('fetches the route by its id', async () => {
    const fetchFn = answering(JSON.stringify(route));

    expect(await loadRoute('relation/9001', fetchFn)).toEqual(route);
    expect(fetchFn).toHaveBeenCalledWith('/api/routes/relation/9001');
  });

  it.each([503, 404, 400])('rejects with status %i as unavailable', async (status) => {
    await expect(loadRoute('relation/9001', answering('', status))).rejects.toBeInstanceOf(RoutesUnavailableError);
  });

  it('rejects a body without lines as unavailable', async () => {
    await expect(loadRoute('relation/9001', answering('{}'))).rejects.toBeInstanceOf(RoutesUnavailableError);
  });

  it('rejects a failed request as unavailable', async () => {
    const fetchFn = vi.fn(async () => {
      throw new TypeError('network down');
    });
    await expect(loadRoute('relation/9001', fetchFn)).rejects.toBeInstanceOf(RoutesUnavailableError);
  });
});

describe('calculateWay', () => {
  const start = [7.4474, 46.948] as const;
  const end = [7.5, 46.93] as const;
  const { signal } = new AbortController();
  const way = { result: 'path', line: [start, [7.48, 46.94], end] };

  it('asks for a way', async () => {
    const fetchFn = answering(JSON.stringify(way));

    expect(await calculateWay(start, end, signal, fetchFn)).toEqual(way);
    expect(fetchFn).toHaveBeenCalledWith('/api/route-calc?fromLat=46.948&fromLon=7.4474&toLat=46.93&toLon=7.5', { signal });
  });

  it.each(['no-path', 'too-far'])('reads that there is no path: %s', async (result) => {
    expect(await calculateWay(start, end, signal, answering(JSON.stringify({ result })))).toEqual({ result });
  });

  it('asks on the real world for points on a copy of the world map', async () => {
    const fetchFn = answering(JSON.stringify({ result: 'path', line: [[7.44741, 46.948], [7.5, 46.93]] }));

    const answer = await calculateWay([367.44741, 46.948], [367.5, 46.93], signal, fetchFn);

    expect(fetchFn).toHaveBeenCalledWith('/api/route-calc?fromLat=46.948&fromLon=7.44741&toLat=46.93&toLon=7.5', { signal });
    expect(answer).toEqual({ result: 'path', line: [[367.44741, 46.948], [367.5, 46.93]] });
  });

  it.each([503, 400])('rejects with status %i', async (status) => {
    await expect(calculateWay(start, end, signal, answering('', status))).rejects.toThrow();
  });

  it.each(['null', '{}', '{"result":"path"}', '{"result":"path","line":[[7,46]]}', '<html>'])('rejects body %s', async (body) => {
    await expect(calculateWay(start, end, signal, answering(body))).rejects.toThrow();
  });
});
