export const OUTCOMES = [
  { value: 'order_placed', label: 'Order placed' },
  { value: 'no_order', label: 'No order' },
  { value: 'shop_closed', label: 'Shop closed' },
  { value: 'follow_up', label: 'Follow-up needed' },
] as const;

export type Outcome = (typeof OUTCOMES)[number]['value'];

export type SyncStatus = 'pending' | 'syncing' | 'synced' | 'failed';

export type Visit = {
  id: string;
  shopName: string;
  outcome: Outcome;
  note: string;
  photoUri: string | null;
  createdAt: string;
  syncStatus: SyncStatus;
  attempts: number;
  lastError: string | null;
  nextAttemptAt: string | null;
  syncedAt: string | null;
};

export type VisitDraft = {
  shopName: string;
  outcome: Outcome | null;
  note: string;
  photoUri: string | null;
};

/** What we send to the server. Local sync bookkeeping stays on the phone. */
export type VisitPayload = {
  id: string;
  shopName: string;
  outcome: Outcome;
  note: string;
  photoUri: string | null;
  createdAt: string;
};

export type SyncResult =
  | { ok: true; duplicate: boolean }
  | { ok: false; error: string };

export interface SyncApi {
  syncVisit(payload: VisitPayload): Promise<SyncResult>;
}
