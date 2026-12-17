export type InstrumentType = 'guitar' | 'bass' | 'piano';

export type TabInstrumentType = 'guitar' | 'bass';

export type FolderColorTag = 'amber' | 'teal' | 'slate' | 'rose' | 'indigo' | 'emerald';

export type AppTab = 'identifier' | 'library' | 'circle' | 'tablature' | 'song' | 'projects';

export interface TuningPreset {
  id: string;
  name: string;
  instrument: TabInstrumentType;
  /** Open string MIDI numbers ordered from lowest-pitched string (index 0) to highest-pitched string */
  openMidi: number[];
  /** Open string note labels ordered from lowest-pitched string (index 0) to highest-pitched string */
  stringLabels: string[];
}

export interface ChordMatch {
  symbol: string;
  rootName: string;
  rootPc: number;
  qualityNamePt: string;
  intervals: string[];
  notes: string[];
  bassNote: string;
  isSlash: boolean;
  score: number;
}

export interface ChordSuggestion {
  symbol: string;
  rootName: string;
  qualityNamePt: string;
  functionLabel: string;
  reasonPt: string;
  midiNotes: number[];
  guitarFrets?: number[];
  bassFrets?: number[];
}

export interface ChordVoicing {
  id: string;
  symbol: string;
  rootName: string;
  rootPc: number;
  qualityId: string;
  qualityLabelPt: string;
  variationLabel: string;
  instrument: InstrumentType;
  tuningId: string;
  /** Fret numbers from lowest string to highest string (-1 = muted, 0 = open, 1..24 = fret). Empty for piano. */
  frets: number[];
  /** MIDI note numbers sounded by this voicing */
  midiNotes: number[];
  notes: string[];
  intervals: string[];
}

export interface ProjectFolder {
  id: string;
  ownerId: string;
  name: string;
  description: string;
  colorTag: FolderColorTag;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface SavedChord {
  id: string;
  ownerId: string;
  folderId: string;
  name: string;
  symbol: string;
  instrument: InstrumentType;
  tuning: string;
  notes: string[];
  midiNotes: number[];
  frets: number[];
  annotation: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export type TimeSignature = { numerator: number; denominator: 2 | 4 | 8 | 16 };
export type TabSubdivision = 4 | 8 | 16 | 32 | 64;

export interface TabStep {
  /** Cell values ordered from highest string (index 0, top line of tab) to lowest string (bottom line of tab). */
  cells: string[];
  /** Per-string note length in 1/64-whole-note ticks (1 = 1/64; 16 = quarter note). */
  durationTicks?: number[];
  label?: string;
}

export interface SavedTablature {
  id: string;
  ownerId: string;
  folderId: string;
  title: string;
  instrument: TabInstrumentType;
  tuning: string;
  stringCount: 4 | 5 | 6;
  bpm: number;
  timeSignature?: TimeSignature;
  subdivision?: TabSubdivision;
  steps: TabStep[];
  annotation: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface DiatonicChordInfo {
  degree: string;
  symbol: string;
  namePt: string;
  functionPt: string;
  midiNotes: number[];
  guitarFrets: number[];
  bassFrets: number[];
}

export interface CircleKeyInfo {
  id: string;
  majorSymbol: string;
  majorNamePt: string;
  minorSymbol: string;
  minorNamePt: string;
  rootPc: number;
  accidentalsCount: number;
  accidentalsType: 'none' | 'sharp' | 'flat';
  signatureLabel: string;
  preferFlats: boolean;
  majorMidi: number[];
  minorMidi: number[];
  diatonicChords: DiatonicChordInfo[];
}
