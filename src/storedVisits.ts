import type { SyncStatus, Visit } from './types';
import { isOutcome } from './visit';

export const VISIT_STORAGE_KEY = 'field-visits.v1';

const STATUSES: readonly SyncStatus[] = ['pending', 'syncing', 'synced', 'failed'];

export function serializeVisits(visits: Visit[]): string {
  return JSON.stringify(visits);
}

export function parseStoredVisits(raw: string | null): Visit[] {
  if (raw === null || raw.trim() === '') return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('Saved visits could not be read.');
  }

  if (!Array.isArray(parsed)) {
    throw new Error('Saved visits were not a list.');
  }

  return parsed.map(parseVisit);
}

function parseVisit(value: unknown, index: number): Visit {
  if (!value || typeof value !== 'object') {
    throw new Error(`Saved visit ${index + 1} was unreadable.`);
  }

  const record = value as Record<string, unknown>;
  const label = `Saved visit ${index + 1}`;

  if (typeof record.id !== 'string' || record.id.length === 0) {
    throw new Error(`${label} has no id.`);
  }
  if (typeof record.shopName !== 'string') {
    throw new Error(`${label} has no shop name.`);
  }
  if (!isOutcome(record.outcome)) {
    throw new Error(`${label} has an unknown outcome.`);
  }
  if (typeof record.createdAt !== 'string') {
    throw new Error(`${label} has no time.`);
  }
  if (!isStatus(record.syncStatus)) {
    throw new Error(`${label} has an unknown sync status.`);
  }

  return {
    id: record.id,
    shopName: record.shopName,
    outcome: record.outcome,
    note: typeof record.note === 'string' ? record.note : '',
    photoUri: typeof record.photoUri === 'string' ? record.photoUri : null,
    createdAt: record.createdAt,
    // A visit left on "syncing" never finished. Try it again as pending.
    syncStatus: record.syncStatus === 'syncing' ? 'pending' : record.syncStatus,
    attempts: typeof record.attempts === 'number' && record.attempts >= 0 ? Math.floor(record.attempts) : 0,
    lastError: typeof record.lastError === 'string' ? record.lastError : null,
    nextAttemptAt: typeof record.nextAttemptAt === 'string' ? record.nextAttemptAt : null,
    syncedAt: typeof record.syncedAt === 'string' ? record.syncedAt : null,
  };
}

function isStatus(value: unknown): value is SyncStatus {
  return typeof value === 'string' && STATUSES.includes(value as SyncStatus);
}
