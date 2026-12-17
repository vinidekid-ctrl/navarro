import { RiderState } from '../types';
import { createEmptyRiderState } from '../data/defaults';
import { normalizeImportedRiderState } from './templateLibrary';
import { getProjectRiderStorageKey } from '../../../shared/storage/indexedDbWorkspaceStore';

export interface RiderStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export type RiderLoadStatus = 'loaded' | 'empty' | 'error';

export interface RiderLoadResult {
  state: RiderState;
  status: RiderLoadStatus;
}

export const RIDER_STATE_STORAGE_KEY = 'tecnica_rider_app_state_v2';

export const getRiderStorageKey = (projectId?: string | null): string =>
  projectId ? getProjectRiderStorageKey(projectId) : RIDER_STATE_STORAGE_KEY;

function resolveStorage(storage?: RiderStorageLike | null): RiderStorageLike | null {
  if (storage !== undefined) return storage;
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

/**
 * Loads and normalizes a saved rider. A failed read or invalid document is
 * reported instead of silently treating it as a valid empty project.
 */
export function loadRiderState(
  storage?: RiderStorageLike | null,
  storageKey = RIDER_STATE_STORAGE_KEY,
): RiderLoadResult {
  const store = resolveStorage(storage);
  if (!store) {
    return { state: { ...createEmptyRiderState(), activeTab: 'mapa' }, status: 'error' };
  }

  try {
    const saved = store.getItem(storageKey);
    if (!saved) {
      return { state: { ...createEmptyRiderState(), activeTab: 'mapa' }, status: 'empty' };
    }

    const parsed: unknown = JSON.parse(saved);
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      Array.isArray(parsed) ||
      !('showDetails' in parsed) ||
      !parsed.showDetails ||
      typeof parsed.showDetails !== 'object' ||
      !('equipments' in parsed) ||
      !Array.isArray(parsed.equipments)
    ) {
      return { state: { ...createEmptyRiderState(), activeTab: 'mapa' }, status: 'error' };
    }

    return {
      state: normalizeImportedRiderState(
        parsed as Partial<RiderState> & Pick<RiderState, 'showDetails' | 'equipments'>
      ),
      status: 'loaded',
    };
  } catch {
    return { state: { ...createEmptyRiderState(), activeTab: 'mapa' }, status: 'error' };
  }
}

/** Returns false when browser storage is unavailable or the write fails. */
export function saveRiderState(
  state: RiderState,
  storage?: RiderStorageLike | null,
  storageKey = RIDER_STATE_STORAGE_KEY,
): boolean {
  const store = resolveStorage(storage);
  if (!store) return false;

  try {
    store.setItem(storageKey, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}
