import type { FolderColorTag, InstrumentType, TabInstrumentType, TabStep, TabSubdivision, TimeSignature } from '../types/music';

/** Shared input limits and validation for locally stored CifraLab data. */
export const BLUEPRINT_LIMITS = {
  ID_PATTERN: /^[a-zA-Z0-9_\-]+$/,
  ID_MAX: 128,
  DISPLAY_NAME_MAX: 80,
  FOLDER_NAME_MAX: 60,
  FOLDER_DESC_MAX: 240,
  CHORD_NAME_MAX: 60,
  CHORD_SYMBOL_MAX: 32,
  TUNING_MAX: 32,
  ANNOTATION_MAX: 500,
  NOTES_MAX: 12,
  FRETS_MAX: 8,
  TAB_TITLE_MAX: 80,
  BPM_MIN: 30,
  BPM_MAX: 260,
  STEPS_MAX: 2048,
} as const;

export const ALLOWED_COLOR_TAGS: FolderColorTag[] = [
  'amber',
  'teal',
  'slate',
  'rose',
  'indigo',
  'emerald',
];

export function isValidEntityId(id: string): boolean {
  return (
    typeof id === 'string' &&
    id.length >= 1 &&
    id.length <= BLUEPRINT_LIMITS.ID_MAX &&
    BLUEPRINT_LIMITS.ID_PATTERN.test(id)
  );
}

export function generateSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 9);
  const stamp = Date.now().toString(36);
  return `${prefix}_${stamp}_${rand}`.replace(/[^a-zA-Z0-9_\-]/g, '');
}

export function validateFolderInput(input: {
  name: string;
  description: string;
  colorTag: FolderColorTag;
}): { ok: true; name: string; description: string; colorTag: FolderColorTag } | { ok: false; error: string } {
  const name = input.name.trim();
  const description = input.description.trim().slice(0, BLUEPRINT_LIMITS.FOLDER_DESC_MAX);
  if (!name) {
    return { ok: false, error: 'Informe um nome para a pasta do projeto.' };
  }
  if (name.length > BLUEPRINT_LIMITS.FOLDER_NAME_MAX) {
    return {
      ok: false,
      error: `O nome da pasta deve ter no máximo ${BLUEPRINT_LIMITS.FOLDER_NAME_MAX} caracteres.`,
    };
  }
  if (!ALLOWED_COLOR_TAGS.includes(input.colorTag)) {
    return { ok: false, error: 'Cor de etiqueta inválida.' };
  }
  return { ok: true, name, description, colorTag: input.colorTag };
}

export function validateChordInput(input: {
  folderId: string;
  name: string;
  symbol: string;
  instrument: InstrumentType;
  tuning: string;
  notes: string[];
  midiNotes: number[];
  frets: number[];
  annotation: string;
}):
  | {
      ok: true;
      data: {
        folderId: string;
        name: string;
        symbol: string;
        instrument: InstrumentType;
        tuning: string;
        notes: string[];
        midiNotes: number[];
        frets: number[];
        annotation: string;
      };
    }
  | { ok: false; error: string } {
  if (!isValidEntityId(input.folderId)) {
    return { ok: false, error: 'Selecione uma pasta de projeto válida.' };
  }
  const name = input.name.trim();
  if (!name) {
    return { ok: false, error: 'Informe um nome para salvar o acorde.' };
  }
  if (name.length > BLUEPRINT_LIMITS.CHORD_NAME_MAX) {
    return { ok: false, error: `O nome do acorde deve ter no máximo ${BLUEPRINT_LIMITS.CHORD_NAME_MAX} caracteres.` };
  }
  const symbol = input.symbol.trim().slice(0, BLUEPRINT_LIMITS.CHORD_SYMBOL_MAX);
  if (!symbol) {
    return { ok: false, error: 'Selecione pelo menos uma nota para identificar o acorde.' };
  }
  if (input.midiNotes.length === 0 || input.notes.length === 0) {
    return { ok: false, error: 'O acorde precisa ter ao menos 1 nota ativa.' };
  }
  const notes = input.notes.slice(0, BLUEPRINT_LIMITS.NOTES_MAX).map((n) => n.slice(0, 8));
  const midiNotes = input.midiNotes
    .slice(0, BLUEPRINT_LIMITS.NOTES_MAX)
    .map((m) => Math.max(0, Math.min(127, Math.round(m))));
  const frets = input.frets
    .slice(0, BLUEPRINT_LIMITS.FRETS_MAX)
    .map((f) => Math.max(-1, Math.min(24, Math.round(f))));
  const annotation = input.annotation.trim().slice(0, BLUEPRINT_LIMITS.ANNOTATION_MAX);
  const tuning = (input.tuning.trim() || 'Padrão').slice(0, BLUEPRINT_LIMITS.TUNING_MAX);

  return {
    ok: true,
    data: {
      folderId: input.folderId,
      name,
      symbol,
      instrument: input.instrument,
      tuning,
      notes,
      midiNotes,
      frets,
      annotation,
    },
  };
}

export function validateTablatureInput(input: {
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
}):
  | {
      ok: true;
      data: {
        folderId: string;
        title: string;
        instrument: TabInstrumentType;
        tuning: string;
        stringCount: 4 | 5 | 6;
        bpm: number;
        timeSignature: TimeSignature;
        subdivision: TabSubdivision;
        steps: TabStep[];
        annotation: string;
      };
    }
  | { ok: false; error: string } {
  if (!isValidEntityId(input.folderId)) {
    return { ok: false, error: 'Selecione uma pasta de projeto válida.' };
  }
  const title = input.title.trim();
  if (!title) {
    return { ok: false, error: 'Informe um título para a tablatura.' };
  }
  if (title.length > BLUEPRINT_LIMITS.TAB_TITLE_MAX) {
    return { ok: false, error: `O título deve ter no máximo ${BLUEPRINT_LIMITS.TAB_TITLE_MAX} caracteres.` };
  }
  if (![4, 5, 6].includes(input.stringCount)) {
    return { ok: false, error: 'Quantidade de cordas inválida.' };
  }
  const bpm = Math.round(input.bpm);
  if (Number.isNaN(bpm) || bpm < BLUEPRINT_LIMITS.BPM_MIN || bpm > BLUEPRINT_LIMITS.BPM_MAX) {
    return {
      ok: false,
      error: `O andamento (BPM) deve estar entre ${BLUEPRINT_LIMITS.BPM_MIN} e ${BLUEPRINT_LIMITS.BPM_MAX}.`,
    };
  }
  if (input.steps.length === 0 || input.steps.length > BLUEPRINT_LIMITS.STEPS_MAX) {
    return { ok: false, error: `A tablatura deve ter entre 1 e ${BLUEPRINT_LIMITS.STEPS_MAX} tempos.` };
  }

  const timeSignature = input.timeSignature ?? { numerator: 4, denominator: 4 as const };
  if (!Number.isInteger(timeSignature.numerator) || timeSignature.numerator < 1 || timeSignature.numerator > 16 || ![2, 4, 8, 16].includes(timeSignature.denominator)) return { ok: false, error: 'Fórmula de compasso inválida.' };
  const subdivision = input.subdivision ?? 4;
  if (![4, 8, 16, 32, 64].includes(subdivision)) return { ok: false, error: 'Subdivisão rítmica inválida.' };
  const normalizedSteps: TabStep[] = input.steps.map((step) => {
    const cells = Array.from({ length: input.stringCount }, (_, idx) => String(step.cells[idx] ?? '').slice(0, 5));
    const durationTicks = cells.map((cell, idx) => {
      if (!cell) return 0;
      const raw = Number(step.durationTicks?.[idx] ?? (64 / subdivision));
      return Math.max(1, Math.min(64, Math.round(raw)));
    });
    return { cells, durationTicks, ...(step.label ? { label: step.label.slice(0, 16) } : {}) };
  });

  return {
    ok: true,
    data: {
      folderId: input.folderId,
      title,
      instrument: input.instrument,
      tuning: (input.tuning.trim() || 'guitar-standard').slice(0, BLUEPRINT_LIMITS.TUNING_MAX),
      stringCount: input.stringCount,
      bpm,
      timeSignature,
      subdivision,
      steps: normalizedSteps,
      annotation: input.annotation.trim().slice(0, BLUEPRINT_LIMITS.ANNOTATION_MAX),
    },
  };
}
