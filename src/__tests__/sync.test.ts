import { OFFLINE_ERROR, SERVER_ERROR, createFakeApi } from '../fakeApi';
import {
  BACKOFF_CAP_MS,
  backoffDelayMs,
  nextRetryDelayMs,
  overlayVisits,
  shouldSyncVisit,
  syncVisits,
  toPayload,
} from '../sync';
import type { SyncApi, SyncResult, Visit, VisitPayload } from '../types';

const NOW = 1_700_000_000_000;

function makeVisit(overrides: Partial<Visit> = {}): Visit {
  return {
    id: 'visit-1',
    shopName: 'Ravi Stores',
    outcome: 'order_placed',
    note: 'Left a catalogue',
    photoUri: null,
    createdAt: '2026-12-17T09:00:00.000Z',
    syncStatus: 'pending',
    attempts: 0,
    lastError: null,
    nextAttemptAt: null,
    syncedAt: null,
    ...overrides,
  };
}

function scriptedApi(results: SyncResult[]): SyncApi & { calls: VisitPayload[] } {
  const calls: VisitPayload[] = [];
  return {
    calls,
    async syncVisit(payload) {
      calls.push(payload);
      const next = results.shift();
      if (!next) throw new Error('No scripted result left.');
      return next;
    },
  };
}

describe('backoff', () => {
  it('doubles the wait and then stops at 30 seconds', () => {
    expect(backoffDelayMs(1)).toBe(1000);
    expect(backoffDelayMs(2)).toBe(2000);
    expect(backoffDelayMs(3)).toBe(4000);
    expect(backoffDelayMs(4)).toBe(8000);
    expect(backoffDelayMs(5)).toBe(16000);
    expect(backoffDelayMs(6)).toBe(BACKOFF_CAP_MS);
    expect(backoffDelayMs(10)).toBe(BACKOFF_CAP_MS);
  });

  it('picks the soonest failed visit for the next timer', () => {
    const visits = [
      makeVisit({
        id: 'later',
        syncStatus: 'failed',
        nextAttemptAt: new Date(NOW + 8_000).toISOString(),
      }),
      makeVisit({
        id: 'sooner',
        syncStatus: 'failed',
        nextAttemptAt: new Date(NOW + 2_000).toISOString(),
      }),
      makeVisit({ id: 'pending' }),
    ];

    expect(nextRetryDelayMs(visits, NOW)).toBe(2000);
    expect(nextRetryDelayMs([makeVisit()], NOW)).toBeNull();
  });
});

describe('syncVisits', () => {
  it('marks a pending visit synced and sends the client id', async () => {
    const visit = makeVisit();
    const api = scriptedApi([{ ok: true, duplicate: false }]);

    const [synced] = await syncVisits([visit], api, () => NOW, () => true);

    expect(api.calls).toEqual([toPayload(visit)]);
    expect(synced).toMatchObject({
      id: visit.id,
      syncStatus: 'synced',
      attempts: 1,
      lastError: null,
      nextAttemptAt: null,
      syncedAt: new Date(NOW).toISOString(),
    });
  });

  it('does not send a visit that is already synced', async () => {
    const api = scriptedApi([]);
    const visit = makeVisit({ syncStatus: 'synced', attempts: 1, syncedAt: new Date(NOW).toISOString() });

    const result = await syncVisits([visit], api, () => NOW, () => true);

    expect(api.calls).toEqual([]);
    expect(result).toEqual([visit]);
  });

  it('records a failure, counts the attempt, and sets the next time', async () => {
    const api = scriptedApi([{ ok: false, error: SERVER_ERROR }]);

    const [failed] = await syncVisits([makeVisit()], api, () => NOW, () => true);

    expect(failed.syncStatus).toBe('failed');
    expect(failed.attempts).toBe(1);
    expect(failed.lastError).toBe(SERVER_ERROR);
    expect(failed.nextAttemptAt).toBe(new Date(NOW + 1000).toISOString());
    expect(failed.syncedAt).toBeNull();
  });

  it('waits out the backoff unless the retry is forced', async () => {
    const waiting = makeVisit({
      syncStatus: 'failed',
      attempts: 2,
      lastError: SERVER_ERROR,
      nextAttemptAt: new Date(NOW + 4_000).toISOString(),
    });
    const held = scriptedApi([]);
    const forced = scriptedApi([{ ok: true, duplicate: false }]);

    expect(shouldSyncVisit(waiting, NOW)).toBe(false);
    expect(shouldSyncVisit(waiting, NOW, { force: true })).toBe(true);

    await syncVisits([waiting], held, () => NOW, () => true);
    expect(held.calls).toEqual([]);

    const [synced] = await syncVisits([waiting], forced, () => NOW, () => true, { force: true });
    expect(forced.calls).toHaveLength(1);
    expect(synced.syncStatus).toBe('synced');
    expect(synced.attempts).toBe(3);
  });

  it('retries only the visit that was asked for', async () => {
    const api = scriptedApi([{ ok: true, duplicate: false }]);
    const visits = [makeVisit({ id: 'keep' }), makeVisit({ id: 'send' })];

    const result = await syncVisits(visits, api, () => NOW, () => true, { onlyId: 'send' });

    expect(api.calls.map((payload) => payload.id)).toEqual(['send']);
    expect(result.find((visit) => visit.id === 'keep')?.syncStatus).toBe('pending');
    expect(result.find((visit) => visit.id === 'send')?.syncStatus).toBe('synced');
  });

  it('keeps going after one visit fails', async () => {
    const api = scriptedApi([
      { ok: false, error: SERVER_ERROR },
      { ok: true, duplicate: false },
    ]);
    const visits = [makeVisit({ id: 'first' }), makeVisit({ id: 'second' })];

    const result = await syncVisits(visits, api, () => NOW, () => true);

    expect(result.map((visit) => visit.syncStatus)).toEqual(['failed', 'synced']);
  });

  it('does not call the endpoint while offline', async () => {
    const api = scriptedApi([]);
    const visit = makeVisit();

    const result = await syncVisits([visit], api, () => NOW, () => false);

    expect(api.calls).toEqual([]);
    expect(result).toEqual([visit]);
  });

  it('stops the rest of the queue when the signal drops mid-sync', async () => {
    let online = true;
    const calls: string[] = [];
    const api: SyncApi = {
      async syncVisit(payload) {
        calls.push(payload.id);
        online = false;
        return { ok: true, duplicate: false };
      },
    };

    const result = await syncVisits(
      [makeVisit({ id: 'first' }), makeVisit({ id: 'second' })],
      api,
      () => NOW,
      () => online,
    );

    expect(calls).toEqual(['first']);
    expect(result.map((visit) => visit.syncStatus)).toEqual(['synced', 'pending']);
  });

  it('turns a thrown error into a failed visit', async () => {
    const api: SyncApi = {
      async syncVisit() {
        throw new Error('Network request failed');
      },
    };

    const [failed] = await syncVisits([makeVisit()], api, () => NOW, () => true);

    expect(failed.syncStatus).toBe('failed');
    expect(failed.lastError).toBe('Network request failed');
    expect(failed.attempts).toBe(1);
  });

  it('reports syncing before the final status', async () => {
    const api = scriptedApi([{ ok: true, duplicate: false }]);
    const seen: string[] = [];

    await syncVisits([makeVisit()], api, () => NOW, () => true, {
      onUpdate(visits) {
        seen.push(visits[0].syncStatus);
      },
    });

    expect(seen).toEqual(['syncing', 'synced']);
  });

  it('keeps a visit that was added while a sync was running', () => {
    const current = [makeVisit({ id: 'new' }), makeVisit({ id: 'old', syncStatus: 'syncing' })];
    const updates = [makeVisit({ id: 'old', syncStatus: 'synced', attempts: 1 })];

    const merged = overlayVisits(current, updates);

    expect(merged.map((visit) => visit.id)).toEqual(['new', 'old']);
    expect(merged[1].syncStatus).toBe('synced');
  });
});

describe('fake endpoint', () => {
  it('fails while offline and stores nothing', async () => {
    const api = createFakeApi({
      isOnline: () => false,
      failureRate: 0,
      latencyMs: 0,
    });

    const result = await api.syncVisit(toPayload(makeVisit()));

    expect(result).toEqual({ ok: false, error: OFFLINE_ERROR });
    expect(api.acceptedCount()).toBe(0);
  });

  it('accepts a visit once and treats a retry as the same visit', async () => {
    const api = createFakeApi({
      isOnline: () => true,
      failureRate: 0,
      latencyMs: 0,
      random: () => 0,
    });
    const visit = makeVisit();

    const first = await api.syncVisit(toPayload(visit));
    const second = await syncVisits([visit], api, () => NOW, () => true);

    expect(first).toEqual({ ok: true, duplicate: false });
    expect(second[0].syncStatus).toBe('synced');
    expect(api.acceptedCount()).toBe(1);
    expect(api.has(visit.id)).toBe(true);
  });

  it('can fail at random and then accept the same id on a forced retry', async () => {
    const rolls = [0.1, 0.9];
    const api = createFakeApi({
      isOnline: () => true,
      failureRate: 0.3,
      latencyMs: 0,
      random: () => rolls.shift() ?? 1,
    });

    const failed = await syncVisits([makeVisit()], api, () => NOW, () => true);
    expect(failed[0].syncStatus).toBe('failed');
    expect(failed[0].lastError).toBe(SERVER_ERROR);
    expect(api.acceptedCount()).toBe(0);

    const synced = await syncVisits(failed, api, () => NOW, () => true, { force: true });
    expect(synced[0].syncStatus).toBe('synced');
    expect(synced[0].attempts).toBe(2);
    expect(api.acceptedCount()).toBe(1);
  });

  it('waits before answering when latency is set', async () => {
    const slept: number[] = [];
    const api = createFakeApi({
      isOnline: () => true,
      failureRate: 0,
      latencyMs: 40,
      sleep: async (ms) => {
        slept.push(ms);
      },
    });

    await api.syncVisit(toPayload(makeVisit()));

    expect(slept).toEqual([40]);
  });
});
