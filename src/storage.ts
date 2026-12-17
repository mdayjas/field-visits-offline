import AsyncStorage from '@react-native-async-storage/async-storage';

import { parseStoredVisits, serializeVisits, VISIT_STORAGE_KEY } from './storedVisits';
import type { Visit } from './types';

export async function loadVisits(): Promise<Visit[]> {
  let raw: string | null;
  try {
    raw = await AsyncStorage.getItem(VISIT_STORAGE_KEY);
  } catch {
    throw new Error('Could not read saved visits on this phone.');
  }
  return parseStoredVisits(raw);
}

export async function saveVisits(visits: Visit[]): Promise<void> {
  try {
    await AsyncStorage.setItem(VISIT_STORAGE_KEY, serializeVisits(visits));
  } catch {
    throw new Error('Could not save visits on this phone.');
  }
}
