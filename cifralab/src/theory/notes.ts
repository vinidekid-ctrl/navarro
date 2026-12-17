import type { TuningPreset } from '../types/music';

export const NOTE_NAMES_SHARP = [
  'C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B',
] as const;

export const NOTE_NAMES_FLAT = [
  'C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B',
] as const;

export const NOTE_NAMES_PT: Record<string, string> = {
  C: 'Dó',
  'C#': 'Dó#',
  Db: 'Réb',
  D: 'Ré',
  'D#': 'Ré#',
  Eb: 'Mib',
  E: 'Mi',
  F: 'Fá',
  'F#': 'Fá#',
  Gb: 'Solb',
  G: 'Sol',
  'G#': 'Sol#',
  Ab: 'Láb',
  A: 'Lá',
  'A#': 'Lá#',
  Bb: 'Sib',
  B: 'Si',
};

export const INTERVAL_LABELS: Record<number, string> = {
  0: '1',
  1: 'b2',
  2: '2',
  3: 'b3',
  4: '3',
  5: '4',
  6: 'b5',
  7: '5',
  8: '#5',
  9: '6',
  10: 'b7',
  11: '7',
};

export const GUITAR_TUNINGS: TuningPreset[] = [
  {
    id: 'guitar-standard',
    name: 'Padrão (E A D G B E)',
    instrument: 'guitar',
    openMidi: [40, 45, 50, 55, 59, 64],
    stringLabels: ['E', 'A', 'D', 'G', 'B', 'e'],
  },
  {
    id: 'guitar-drop-d',
    name: 'Drop D (D A D G B E)',
    instrument: 'guitar',
    openMidi: [38, 45, 50, 55, 59, 64],
    stringLabels: ['D', 'A', 'D', 'G', 'B', 'e'],
  },
  {
    id: 'guitar-half-step-down',
    name: '½ Tom Abaixo (Eb Ab Db Gb Bb Eb)',
    instrument: 'guitar',
    openMidi: [39, 44, 49, 54, 58, 63],
    stringLabels: ['Eb', 'Ab', 'Db', 'Gb', 'Bb', 'eb'],
  },
  {
    id: 'guitar-open-g',
    name: 'Open G (D G D G B D)',
    instrument: 'guitar',
    openMidi: [38, 43, 50, 55, 59, 62],
    stringLabels: ['D', 'G', 'D', 'G', 'B', 'd'],
  },
];

export const BASS_TUNINGS: TuningPreset[] = [
  {
    id: 'bass-4-standard',
    name: 'Baixo 4C Padrão (E A D G)',
    instrument: 'bass',
    openMidi: [28, 33, 38, 43],
    stringLabels: ['E', 'A', 'D', 'G'],
  },
  {
    id: 'bass-4-drop-d',
    name: 'Baixo 4C Drop D (D A D G)',
    instrument: 'bass',
    openMidi: [26, 33, 38, 43],
    stringLabels: ['D', 'A', 'D', 'G'],
  },
  {
    id: 'bass-5-standard',
    name: 'Baixo 5C Padrão (B E A D G)',
    instrument: 'bass',
    openMidi: [23, 28, 33, 38, 43],
    stringLabels: ['B', 'E', 'A', 'D', 'G'],
  },
];

export function getTuningById(tuningId: string): TuningPreset {
  return (
    GUITAR_TUNINGS.find((t) => t.id === tuningId) ??
    BASS_TUNINGS.find((t) => t.id === tuningId) ??
    GUITAR_TUNINGS[0]
  );
}

export function pitchClassName(pc: number, preferFlats = false): string {
  const norm = ((pc % 12) + 12) % 12;
  return preferFlats ? NOTE_NAMES_FLAT[norm] : NOTE_NAMES_SHARP[norm];
}

export function midiToNoteName(midi: number, preferFlats = false): string {
  const pc = ((midi % 12) + 12) % 12;
  const octave = Math.floor(midi / 12) - 1;
  return `${pitchClassName(pc, preferFlats)}${octave}`;
}

export function midiToPitchClass(midi: number): number {
  return ((midi % 12) + 12) % 12;
}

export function midiToFrequency(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function fretsToMidi(openMidi: number[], frets: number[]): number[] {
  const result: number[] = [];
  for (let i = 0; i < openMidi.length; i += 1) {
    const fret = frets[i];
    if (typeof fret === 'number' && fret >= 0) {
      result.push(openMidi[i] + fret);
    }
  }
  return result;
}
