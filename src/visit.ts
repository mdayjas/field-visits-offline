import { OUTCOMES, type Outcome, type SyncStatus, type Visit, type VisitDraft } from './types';

const STATUS_LABEL: Record<SyncStatus, string> = {
  pending: 'Not synced',
  syncing: 'Syncing',
  synced: 'Synced',
  failed: 'Sync failed',
};

export function createVisitId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `visit-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function isOutcome(value: unknown): value is Outcome {
  return OUTCOMES.some((item) => item.value === value);
}

export function outcomeLabel(outcome: Outcome): string {
  const match = OUTCOMES.find((item) => item.value === outcome);
  return match ? match.label : outcome;
}

export function statusLabel(status: SyncStatus): string {
  return STATUS_LABEL[status];
}

export function draftErrors(draft: VisitDraft): { shopName: string | null; outcome: string | null } {
  return {
    shopName: draft.shopName.trim().length === 0 ? 'Enter the shop name.' : null,
    outcome: draft.outcome ? null : 'Choose an outcome.',
  };
}

export function validateDraft(draft: VisitDraft): string | null {
  const errors = draftErrors(draft);
  return errors.shopName ?? errors.outcome;
}

export function buildVisit(draft: VisitDraft, now = Date.now()): Visit {
  const problem = validateDraft(draft);
  if (problem || !draft.outcome) {
    throw new Error(problem ?? 'Choose an outcome.');
  }
  return {
    id: createVisitId(),
    shopName: draft.shopName.trim(),
    outcome: draft.outcome,
    note: draft.note.trim(),
    photoUri: draft.photoUri,
    createdAt: new Date(now).toISOString(),
    syncStatus: 'pending',
    attempts: 0,
    lastError: null,
    nextAttemptAt: null,
    syncedAt: null,
  };
}

export function isSameLocalDay(iso: string, now: Date): boolean {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return false;
  return (
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()
  );
}

export function todaysVisits(visits: Visit[], now = new Date()): Visit[] {
  return visits
    .filter((visit) => isSameLocalDay(visit.createdAt, now))
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
}

export function unsyncedCount(visits: Visit[]): number {
  return visits.filter((visit) => visit.syncStatus !== 'synced').length;
}

export function olderUnsyncedCount(visits: Visit[], now = new Date()): number {
  return visits.filter(
    (visit) => visit.syncStatus !== 'synced' && !isSameLocalDay(visit.createdAt, now),
  ).length;
}

export function formatToday(now: Date): string {
  return now.toLocaleDateString(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
  });
}

export function formatVisitTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

export function attemptLabel(attempts: number): string {
  if (attempts === 1) return 'Tried 1 time';
  return `Tried ${attempts} times`;
}
