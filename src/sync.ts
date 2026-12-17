import type { SyncApi, Visit, VisitPayload } from './types';

export const BACKOFF_BASE_MS = 1000;
export const BACKOFF_CAP_MS = 30_000;

export type SyncOptions = {
  /** Skip the backoff wait. Used for Sync now, foreground, and coming back online. */
  force?: boolean;
  onlyId?: string;
  onUpdate?: (visits: Visit[]) => void;
};

/** Delay before the next automatic try. Attempt 1 waits 1s, then 2s, 4s, up to 30s. */
export function backoffDelayMs(failedAttempts: number): number {
  const step = Math.max(1, failedAttempts);
  const delay = BACKOFF_BASE_MS * 2 ** (step - 1);
  return Math.min(BACKOFF_CAP_MS, delay);
}

export function isWaitingForBackoff(visit: Visit, now: number, force: boolean): boolean {
  if (force) return false;
  if (visit.syncStatus !== 'failed' || !visit.nextAttemptAt) return false;
  const dueAt = new Date(visit.nextAttemptAt).getTime();
  if (Number.isNaN(dueAt)) return false;
  return dueAt > now;
}

export function shouldSyncVisit(visit: Visit, now: number, options: SyncOptions = {}): boolean {
  if (options.onlyId && visit.id !== options.onlyId) return false;
  if (visit.syncStatus !== 'pending' && visit.syncStatus !== 'failed') return false;
  return !isWaitingForBackoff(visit, now, options.force === true);
}

export function toPayload(visit: Visit): VisitPayload {
  return {
    id: visit.id,
    shopName: visit.shopName,
    outcome: visit.outcome,
    note: visit.note,
    photoUri: visit.photoUri,
    createdAt: visit.createdAt,
  };
}

/** Milliseconds until the soonest failed visit is due. Null when nothing is waiting. */
export function nextRetryDelayMs(visits: Visit[], now: number): number | null {
  let earliest: number | null = null;
  for (const visit of visits) {
    if (visit.syncStatus !== 'failed' || !visit.nextAttemptAt) continue;
    const dueAt = new Date(visit.nextAttemptAt).getTime();
    if (Number.isNaN(dueAt)) continue;
    if (earliest === null || dueAt < earliest) earliest = dueAt;
  }
  if (earliest === null) return null;
  return Math.max(0, earliest - now);
}

/** Replace visits that the sync pass updated. Visits added during the pass stay put. */
export function overlayVisits(current: Visit[], updates: Visit[]): Visit[] {
  const byId = new Map(updates.map((visit) => [visit.id, visit]));
  return current.map((visit) => byId.get(visit.id) ?? visit);
}

function markSynced(visit: Visit, now: number): Visit {
  return {
    ...visit,
    syncStatus: 'synced',
    attempts: visit.attempts + 1,
    lastError: null,
    nextAttemptAt: null,
    syncedAt: new Date(now).toISOString(),
  };
}

function markFailed(visit: Visit, error: string, now: number): Visit {
  const attempts = visit.attempts + 1;
  return {
    ...visit,
    syncStatus: 'failed',
    attempts,
    lastError: error,
    nextAttemptAt: new Date(now + backoffDelayMs(attempts)).toISOString(),
    syncedAt: null,
  };
}

/**
 * Sends due visits one at a time.
 * Offline stops the pass and leaves saved visits as they are.
 * The same client id is sent on every try. The endpoint uses that id
 * so a retry cannot create a second visit.
 */
export async function syncVisits(
  visits: Visit[],
  api: SyncApi,
  now: () => number,
  isOnline: () => boolean,
  options: SyncOptions = {},
): Promise<Visit[]> {
  let current = visits;

  for (const visit of visits) {
    if (!shouldSyncVisit(visit, now(), options)) continue;
    if (!isOnline()) break;

    const syncing: Visit = { ...visit, syncStatus: 'syncing', lastError: null };
    current = current.map((item) => (item.id === visit.id ? syncing : item));
    options.onUpdate?.(current);

    let result;
    try {
      result = await api.syncVisit(toPayload(visit));
    } catch (error) {
      const message = error instanceof Error && error.message ? error.message : 'Sync failed.';
      result = { ok: false as const, error: message };
    }

    const finished = result.ok
      ? markSynced(visit, now())
      : markFailed(visit, result.error, now());
    current = current.map((item) => (item.id === visit.id ? finished : item));
    options.onUpdate?.(current);
  }

  return current;
}
