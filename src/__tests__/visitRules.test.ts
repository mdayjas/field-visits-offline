import { isDeviceOnline } from '../network';
import { parseStoredVisits, serializeVisits } from '../storedVisits';
import type { Visit } from '../types';
import {
  buildVisit,
  draftErrors,
  olderUnsyncedCount,
  todaysVisits,
  unsyncedCount,
} from '../visit';

function makeVisit(overrides: Partial<Visit> = {}): Visit {
  return {
    id: 'visit-1',
    shopName: 'Ravi Stores',
    outcome: 'no_order',
    note: '',
    photoUri: null,
    createdAt: new Date(2026, 11, 17, 15, 0, 0).toISOString(),
    syncStatus: 'pending',
    attempts: 0,
    lastError: null,
    nextAttemptAt: null,
    syncedAt: null,
    ...overrides,
  };
}

describe('visit draft', () => {
  it('requires a shop name and an outcome', () => {
    expect(draftErrors({ shopName: '   ', outcome: null, note: '', photoUri: null })).toEqual({
      shopName: 'Enter the shop name.',
      outcome: 'Choose an outcome.',
    });
    expect(draftErrors({ shopName: 'Ravi Stores', outcome: 'shop_closed', note: '', photoUri: null })).toEqual({
      shopName: null,
      outcome: null,
    });
  });

  it('trims the shop name and starts unsynced', () => {
    const visit = buildVisit(
      { shopName: '  Ravi Stores  ', outcome: 'follow_up', note: '  call Friday  ', photoUri: null },
      new Date(2026, 11, 17, 15, 30, 0).getTime(),
    );

    expect(visit.shopName).toBe('Ravi Stores');
    expect(visit.note).toBe('call Friday');
    expect(visit.syncStatus).toBe('pending');
    expect(visit.attempts).toBe(0);
    expect(visit.id.length).toBeGreaterThan(0);
  });
});

describe('today', () => {
  const now = new Date(2026, 11, 17, 18, 0, 0);

  it('shows only today, newest first', () => {
    const morning = makeVisit({ id: 'morning', createdAt: new Date(2026, 11, 17, 9, 0, 0).toISOString() });
    const evening = makeVisit({ id: 'evening', createdAt: new Date(2026, 11, 17, 17, 0, 0).toISOString() });
    const yesterday = makeVisit({ id: 'yesterday', createdAt: new Date(2026, 11, 16, 17, 0, 0).toISOString() });

    expect(todaysVisits([morning, yesterday, evening], now).map((visit) => visit.id)).toEqual([
      'evening',
      'morning',
    ]);
  });

  it('counts older visits that still need a sync', () => {
    const visits = [
      makeVisit({ id: 'today', syncStatus: 'pending' }),
      makeVisit({
        id: 'old',
        syncStatus: 'failed',
        createdAt: new Date(2026, 11, 16, 12, 0, 0).toISOString(),
      }),
      makeVisit({
        id: 'old-done',
        syncStatus: 'synced',
        createdAt: new Date(2026, 11, 16, 12, 0, 0).toISOString(),
      }),
    ];

    expect(unsyncedCount(visits)).toBe(2);
    expect(olderUnsyncedCount(visits, now)).toBe(1);
  });
});

describe('stored visits', () => {
  it('reads an empty store as no visits', () => {
    expect(parseStoredVisits(null)).toEqual([]);
    expect(parseStoredVisits('')).toEqual([]);
  });

  it('refuses a file that is not a list of visits', () => {
    expect(() => parseStoredVisits('{')).toThrow('Saved visits could not be read.');
    expect(() => parseStoredVisits('{}')).toThrow('Saved visits were not a list.');
  });

  it('turns a visit left on syncing back into pending', () => {
    const raw = serializeVisits([makeVisit({ syncStatus: 'syncing', attempts: 1 })]);
    const [visit] = parseStoredVisits(raw);

    expect(visit.syncStatus).toBe('pending');
    expect(visit.attempts).toBe(1);
    expect(visit.shopName).toBe('Ravi Stores');
  });
});

describe('device network', () => {
  it('trusts internet reachability, then the connection flag', () => {
    expect(isDeviceOnline({ isConnected: true, isInternetReachable: false })).toBe(false);
    expect(isDeviceOnline({ isConnected: true, isInternetReachable: true })).toBe(true);
    expect(isDeviceOnline({ isConnected: false })).toBe(false);
    expect(isDeviceOnline({ type: 'NONE' })).toBe(false);
    expect(isDeviceOnline({})).toBe(true);
  });
});
