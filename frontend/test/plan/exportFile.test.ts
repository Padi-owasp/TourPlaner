import { afterAll, describe, expect, it } from 'vitest';
import { exportFileName } from '../../src/plan/exportFile';
import type { Plan } from '../../src/plan/plan';
import { PENDING_NAME, type Waypoint } from '../../src/plan/waypoint';

// Far from UTC, so a date taken in UTC instead of local time fails every case.
const originalTimeZone = process.env.TZ;
process.env.TZ = 'Pacific/Kiritimati';
afterAll(() => {
  process.env.TZ = originalTimeZone;
});

/** A waypoint with the name, found by search unless another name source is given. */
const waypoint = (name: string, nameSource: Waypoint['nameSource'] = 'search'): Waypoint => ({
  id: `id-${name}`,
  position: { latitude: 46.6863, longitude: 7.6617 },
  name,
  nameSource,
});
const zurich = waypoint('Zürich');
const thun = waypoint('Thun');
const bern = waypoint('Bern');

/** The file name for a plan with the given ends, exported on 5 December 2026 in the morning. */
const nameFor = (start?: Waypoint, destination?: Waypoint): string =>
  exportFileName({ ...(start && { start }), stops: [], ...(destination && { destination }) }, new Date(2026, 11, 5, 10, 0));

describe('exportFileName', () => {
  it('names the file after start, destination and date', () => {
    expect(nameFor(zurich, bern)).toBe('Zürich-Bern_2026-12-05.TourPlaner');
  });

  it('names the file after the start only', () => {
    expect(nameFor(zurich)).toBe('Zürich_2026-12-05.TourPlaner');
  });

  it('names the file after the destination only', () => {
    expect(nameFor(undefined, bern)).toBe('Bern_2026-12-05.TourPlaner');
  });

  it('falls back to tour for an empty tour', () => {
    expect(nameFor()).toBe('tour_2026-12-05.TourPlaner');
  });

  it('ignores the stops', () => {
    const plan: Plan = { start: zurich, stops: [thun], destination: bern };

    expect(exportFileName(plan, new Date(2026, 11, 5, 10, 0))).toBe('Zürich-Bern_2026-12-05.TourPlaner');
  });

  it('drops near from looked-up names', () => {
    expect(nameFor(waypoint('near Thun', 'lookup'))).toBe('Thun_2026-12-05.TourPlaner');
    expect(nameFor(waypoint(' near Thun ', 'lookup'))).toBe('Thun_2026-12-05.TourPlaner');
  });

  it('removes characters not allowed in file names', () => {
    expect(nameFor(waypoint('A/B\\C:D*E?F"G<H>I|J\u0007\u007f', 'rider'))).toBe('ABCDEFGHIJ_2026-12-05.TourPlaner');
  });

  it('keeps coordinate names readable', () => {
    expect(nameFor(waypoint('46.6863, 7.6617', 'lookup'))).toBe('46.6863, 7.6617_2026-12-05.TourPlaner');
  });

  it('treats a name that is empty after cleaning as not set', () => {
    expect(nameFor(waypoint('near ', 'rider'), waypoint('?*', 'rider'))).toBe('tour_2026-12-05.TourPlaner');
    expect(nameFor(zurich, waypoint('|', 'rider'))).toBe('Zürich_2026-12-05.TourPlaner');
    expect(nameFor(waypoint('| Bern', 'rider'))).toBe('Bern_2026-12-05.TourPlaner');
  });

  it('uses the local date', () => {
    expect(exportFileName({ stops: [] }, new Date(2026, 11, 5, 23, 59))).toBe('tour_2026-12-05.TourPlaner');
    expect(exportFileName({ stops: [] }, new Date(2027, 0, 9, 0, 1))).toBe('tour_2027-01-09.TourPlaner');
  });

  it('names an end whose lookup is still running by its coordinates', () => {
    expect(nameFor(waypoint(PENDING_NAME, 'pending'), bern)).toBe('46.6863, 7.6617-Bern_2026-12-05.TourPlaner');
  });
});
