import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AppState } from 'react-native';
import * as Network from 'expo-network';

import { isDeviceOnline } from './network';
import { loadVisits, saveVisits } from './storage';
import { nextRetryDelayMs, overlayVisits, shouldSyncVisit, syncVisits } from './sync';
import { syncApi, syncOnline } from './syncClient';
import type { Visit, VisitDraft } from './types';
import { buildVisit } from './visit';

type SyncRequest = {
  force?: boolean;
  onlyId?: string;
};

type VisitsContextValue = {
  ready: boolean;
  loadError: string | null;
  saveError: string | null;
  visits: Visit[];
  deviceOnline: boolean | null;
  simulateOffline: boolean;
  setSimulateOffline: (value: boolean) => void;
  online: boolean;
  syncing: boolean;
  addVisit: (draft: VisitDraft) => Promise<void>;
  syncNow: () => void;
  retryVisit: (id: string) => void;
  reload: () => Promise<void>;
};

const VisitsContext = createContext<VisitsContextValue | null>(null);

// One queue for the whole session, so a save and a sync cannot overwrite each other.
let queue: Promise<void> = Promise.resolve();

function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const job = queue.then(task, task);
  queue = job.then(
    () => undefined,
    () => undefined,
  );
  return job;
}

function publishOnline(deviceOnline: boolean | null, simulateOffline: boolean) {
  syncOnline.current = deviceOnline === true && !simulateOffline;
}

export function VisitsProvider({ children }: { children: ReactNode }) {
  const [visits, setVisits] = useState<Visit[]>([]);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [deviceOnline, setDeviceOnline] = useState<boolean | null>(null);
  const [simulateOffline, setSimulateOfflineState] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const visitsRef = useRef<Visit[]>([]);
  const deviceOnlineRef = useRef<boolean | null>(null);
  const simulateRef = useRef(false);

  const applyDeviceOnline = useCallback((value: boolean) => {
    deviceOnlineRef.current = value;
    publishOnline(value, simulateRef.current);
    setDeviceOnline(value);
  }, []);

  const setSimulateOffline = useCallback((value: boolean) => {
    simulateRef.current = value;
    publishOnline(deviceOnlineRef.current, value);
    setSimulateOfflineState(value);
  }, []);

  const runSync = useCallback((request: SyncRequest) => {
    return enqueue(async () => {
      const snapshot = visitsRef.current;
      const hasDueVisit = snapshot.some((visit) => shouldSyncVisit(visit, Date.now(), request));
      if (!hasDueVisit || !syncOnline.current) return;

      setSyncing(true);
      setSaveError(null);
      try {
        const updated = await syncVisits(
          snapshot,
          syncApi,
          () => Date.now(),
          () => syncOnline.current,
          {
            ...request,
            onUpdate: (next) => {
              const merged = overlayVisits(visitsRef.current, next);
              visitsRef.current = merged;
              setVisits(merged);
            },
          },
        );
        const merged = overlayVisits(visitsRef.current, updated);
        visitsRef.current = merged;
        setVisits(merged);
        try {
          await saveVisits(merged);
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Could not save visits on this phone.';
          setSaveError(message);
        }
      } finally {
        setSyncing(false);
      }
    });
  }, []);

  const reload = useCallback(() => {
    return enqueue(async () => {
      try {
        const stored = await loadVisits();
        visitsRef.current = stored;
        setVisits(stored);
        setLoadError(null);
        setReady(true);
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Could not load visits.';
        setLoadError(message);
        setReady(false);
      }
    });
  }, []);

  const addVisit = useCallback(
    (draft: VisitDraft) => {
      const visit = buildVisit(draft);
      return enqueue(async () => {
        const previous = visitsRef.current;
        const next = [visit, ...previous];
        visitsRef.current = next;
        setVisits(next);
        try {
          await saveVisits(next);
          setSaveError(null);
        } catch (error) {
          visitsRef.current = previous;
          setVisits(previous);
          if (error instanceof Error) throw error;
          throw new Error('Could not save the visit on this phone.');
        }
      }).then(() => {
        void runSync({ force: true, onlyId: visit.id });
      });
    },
    [runSync],
  );

  const syncNow = useCallback(() => {
    void runSync({ force: true });
  }, [runSync]);

  const retryVisit = useCallback(
    (id: string) => {
      void runSync({ force: true, onlyId: id });
    },
    [runSync],
  );

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    let active = true;

    Network.getNetworkStateAsync()
      .then((state) => {
        if (!active) return;
        applyDeviceOnline(isDeviceOnline(state));
      })
      .catch(() => {
        if (!active) return;
        applyDeviceOnline(true);
      });

    const subscription = Network.addNetworkStateListener((state) => {
      if (!active) return;
      applyDeviceOnline(isDeviceOnline(state));
    });

    return () => {
      active = false;
      subscription.remove();
    };
  }, [applyDeviceOnline]);

  const online = deviceOnline === true && !simulateOffline;

  useEffect(() => {
    syncOnline.current = online;
    if (!ready || !online) return;
    void runSync({ force: true });
  }, [ready, online, runSync]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void runSync({ force: true });
    });
    return () => subscription.remove();
  }, [runSync]);

  useEffect(() => {
    if (!ready || !online) return;
    const delay = nextRetryDelayMs(visits, Date.now());
    if (delay === null) return;
    const timer = setTimeout(() => {
      void runSync({ force: false });
    }, delay);
    return () => clearTimeout(timer);
  }, [ready, online, visits, runSync]);

  const value = useMemo<VisitsContextValue>(
    () => ({
      ready,
      loadError,
      saveError,
      visits,
      deviceOnline,
      simulateOffline,
      setSimulateOffline,
      online,
      syncing,
      addVisit,
      syncNow,
      retryVisit,
      reload,
    }),
    [
      ready,
      loadError,
      saveError,
      visits,
      deviceOnline,
      simulateOffline,
      setSimulateOffline,
      online,
      syncing,
      addVisit,
      syncNow,
      retryVisit,
      reload,
    ],
  );

  return <VisitsContext.Provider value={value}>{children}</VisitsContext.Provider>;
}

export function useVisits(): VisitsContextValue {
  const value = useContext(VisitsContext);
  if (!value) {
    throw new Error('useVisits must be used inside VisitsProvider.');
  }
  return value;
}
