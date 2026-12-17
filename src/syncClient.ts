import { createFakeApi, DEMO_FAILURE_RATE, DEMO_LATENCY_MS } from './fakeApi';
import type { FakeApi } from './fakeApi';

/**
 * One fake server for the whole app session.
 * It stays alive if the React tree remounts, so a retry still sees ids
 * that already succeeded.
 */
export const syncOnline = { current: false };

export const syncApi: FakeApi = createFakeApi({
  isOnline: () => syncOnline.current,
  failureRate: DEMO_FAILURE_RATE,
  latencyMs: DEMO_LATENCY_MS,
});
