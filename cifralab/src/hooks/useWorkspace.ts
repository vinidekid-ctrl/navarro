import { useCallback, useEffect, useState } from 'react';
import { SEED_WORKSPACE } from '../data/seedWorkspace';
import {
  generateSafeId,
  validateChordInput,
  validateFolderInput,
  validateTablatureInput,
} from '../utils/validation';
import type {
  FolderColorTag,
  InstrumentType,
  ProjectFolder,
  SavedChord,
  SavedTablature,
  TabInstrumentType,
  TabStep,
} from '../types/music';

const LOCAL_STORAGE_KEY = 'cifralab_workspace_v1';

interface LocalWorkspaceState {
  folders: ProjectFolder[];
  chords: SavedChord[];
  tablatures: SavedTablature[];
}

function readLocalWorkspace(): LocalWorkspaceState {
  if (typeof window === 'undefined') return SEED_WORKSPACE;
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) {
      window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(SEED_WORKSPACE));
      return SEED_WORKSPACE;
    }
    const parsed = JSON.parse(raw) as Partial<LocalWorkspaceState>;
    if (
      Array.isArray(parsed.folders) &&
      Array.isArray(parsed.chords) &&
      Array.isArray(parsed.tablatures)
    ) {
      return {
        folders: parsed.folders,
        chords: parsed.chords,
        tablatures: parsed.tablatures,
      };
    }
  } catch {
    // Recover with the starter workspace if local data is malformed or unavailable.
  }
  return SEED_WORKSPACE;
}

function writeLocalWorkspace(state: LocalWorkspaceState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Browser storage can be unavailable or full; keep the in-memory session usable.
  }
}

export function useWorkspace() {
  const [loading, setLoading] = useState(true);
  const [folders, setFolders] = useState<ProjectFolder[]>([]);
  const [chords, setChords] = useState<SavedChord[]>([]);
  const [tablatures, setTablatures] = useState<SavedTablature[]>([]);

  useEffect(() => {
    const local = readLocalWorkspace();
    setFolders(local.folders);
    setChords(local.chords);
    setTablatures(local.tablatures);
    setLoading(false);
  }, []);

  const persist = useCallback((next: LocalWorkspaceState) => {
    writeLocalWorkspace(next);
  }, []);

  const createFolder = useCallback(async (input: {
    name: string;
    description: string;
    colorTag: FolderColorTag;
  }) => {
    const checked = validateFolderInput(input);
    if (!checked.ok) return { ok: false as const, error: checked.error };

    const now = Date.now();
    const folder: ProjectFolder = {
      id: generateSafeId('folder'),
      ownerId: 'local',
      name: checked.name,
      description: checked.description,
      colorTag: checked.colorTag,
      createdAtMs: now,
      updatedAtMs: now,
    };
    const nextFolders = [...folders, folder];
    setFolders(nextFolders);
    persist({ folders: nextFolders, chords, tablatures });
    return { ok: true as const, folder };
  }, [folders, chords, tablatures, persist]);

  const renameFolder = useCallback(async (folderId: string, input: {
    name: string;
    description: string;
    colorTag: FolderColorTag;
  }) => {
    const checked = validateFolderInput(input);
    if (!checked.ok) return { ok: false as const, error: checked.error };

    const nextFolders = folders.map((folder) => folder.id === folderId
      ? {
          ...folder,
          name: checked.name,
          description: checked.description,
          colorTag: checked.colorTag,
          updatedAtMs: Date.now(),
        }
      : folder);
    setFolders(nextFolders);
    persist({ folders: nextFolders, chords, tablatures });
    return { ok: true as const };
  }, [folders, chords, tablatures, persist]);

  const deleteFolder = useCallback(async (folderId: string) => {
    if (folders.length <= 1) {
      return { ok: false as const, error: 'Mantenha ao menos uma pasta de projeto.' };
    }

    const nextFolders = folders.filter((folder) => folder.id !== folderId);
    const nextChords = chords.filter((chord) => chord.folderId !== folderId);
    const nextTabs = tablatures.filter((tab) => tab.folderId !== folderId);
    setFolders(nextFolders);
    setChords(nextChords);
    setTablatures(nextTabs);
    persist({ folders: nextFolders, chords: nextChords, tablatures: nextTabs });
    return { ok: true as const };
  }, [folders, chords, tablatures, persist]);

  const saveChord = useCallback(async (input: {
    id?: string;
    folderId: string;
    name: string;
    symbol: string;
    instrument: InstrumentType;
    tuning: string;
    notes: string[];
    midiNotes: number[];
    frets: number[];
    annotation: string;
  }) => {
    const checked = validateChordInput(input);
    if (!checked.ok) return { ok: false as const, error: checked.error };

    const id = input.id ?? generateSafeId('chord');
    const now = Date.now();
    const existing = chords.find((chord) => chord.id === id);
    const saved: SavedChord = {
      id,
      ownerId: 'local',
      ...checked.data,
      createdAtMs: existing?.createdAtMs ?? now,
      updatedAtMs: now,
    };
    const nextChords = existing
      ? chords.map((chord) => chord.id === id ? saved : chord)
      : [saved, ...chords];
    setChords(nextChords);
    persist({ folders, chords: nextChords, tablatures });
    return { ok: true as const, chord: saved };
  }, [folders, chords, tablatures, persist]);

  const deleteChord = useCallback(async (chordId: string) => {
    const nextChords = chords.filter((chord) => chord.id !== chordId);
    setChords(nextChords);
    persist({ folders, chords: nextChords, tablatures });
  }, [folders, chords, tablatures, persist]);

  const saveTablature = useCallback(async (input: {
    id?: string;
    folderId: string;
    title: string;
    instrument: TabInstrumentType;
    tuning: string;
    stringCount: 4 | 5 | 6;
    bpm: number;
    timeSignature?: { numerator: number; denominator: 2 | 4 | 8 | 16 };
    subdivision?: 4 | 8 | 16 | 32 | 64;
    steps: TabStep[];
    annotation: string;
  }) => {
    const checked = validateTablatureInput(input);
    if (!checked.ok) return { ok: false as const, error: checked.error };

    const id = input.id ?? generateSafeId('tab');
    const now = Date.now();
    const existing = tablatures.find((tab) => tab.id === id);
    const saved: SavedTablature = {
      id,
      ownerId: 'local',
      ...checked.data,
      createdAtMs: existing?.createdAtMs ?? now,
      updatedAtMs: now,
    };
    const nextTabs = existing
      ? tablatures.map((tab) => tab.id === id ? saved : tab)
      : [saved, ...tablatures];
    setTablatures(nextTabs);
    persist({ folders, chords, tablatures: nextTabs });
    return { ok: true as const, tablature: saved };
  }, [folders, chords, tablatures, persist]);

  const deleteTablature = useCallback(async (tabId: string) => {
    const nextTabs = tablatures.filter((tab) => tab.id !== tabId);
    setTablatures(nextTabs);
    persist({ folders, chords, tablatures: nextTabs });
  }, [folders, chords, tablatures, persist]);

  return {
    loading,
    folders,
    chords,
    tablatures,
    createFolder,
    renameFolder,
    deleteFolder,
    saveChord,
    deleteChord,
    saveTablature,
    deleteTablature,
  };
}
