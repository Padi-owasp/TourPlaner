import { describe, expect, it, vi } from 'vitest';
import { fetchAppInfo, PlaceSearchUnavailableError, reversePlace, searchPlaces } from '../../src/api/backendApi';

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
