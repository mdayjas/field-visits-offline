import type { SyncApi, VisitPayload } from './types';

export const OFFLINE_ERROR = 'No signal. Saved on this phone.';
export const SERVER_ERROR = 'The server did not accept the visit.';

export const DEMO_FAILURE_RATE = 0.3;
export const DEMO_LATENCY_MS = 700;

export type FakeApiOptions = {
  isOnline: () => boolean;
  /** Returns a number from 0 up to, but not including, 1. */
  random?: () => number;
  failureRate?: number;
  latencyMs?: number;
  sleep?: (ms: number) => Promise<void>;
};

export type FakeApi = SyncApi & {
  acceptedCount: () => number;
  has: (id: string) => boolean;
};

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * Stand-in for the field server.
 * It waits, sometimes refuses, and always refuses while `isOnline` is false.
 * Accepted ids live in a map for this app session. Sending the same id again
 * returns success and does not store a second copy.
 */
export function createFakeApi(options: FakeApiOptions): FakeApi {
  const accepted = new Map<string, VisitPayload>();
  const random = options.random ?? Math.random;
  const failureRate = options.failureRate ?? DEMO_FAILURE_RATE;
  const latencyMs = options.latencyMs ?? DEMO_LATENCY_MS;
  const sleep = options.sleep ?? defaultSleep;

  return {
    async syncVisit(payload) {
      if (latencyMs > 0) await sleep(latencyMs);

      if (!options.isOnline()) {
        return { ok: false, error: OFFLINE_ERROR };
      }
      if (accepted.has(payload.id)) {
        return { ok: true, duplicate: true };
      }
      if (random() < failureRate) {
        return { ok: false, error: SERVER_ERROR };
      }

      accepted.set(payload.id, payload);
      return { ok: true, duplicate: false };
    },
    acceptedCount: () => accepted.size,
    has: (id) => accepted.has(id),
  };
}
