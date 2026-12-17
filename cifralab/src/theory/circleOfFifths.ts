import type { CircleKeyInfo, DiatonicChordInfo } from '../types/music';
import { NOTE_NAMES_PT, pitchClassName } from './notes';

interface RawCircleSeed {
  id: string;
  majorSymbol: string;
  minorSymbol: string;
  rootPc: number;
  accidentalsCount: number;
  accidentalsType: 'none' | 'sharp' | 'flat';
  signatureLabel: string;
  preferFlats: boolean;
}

const CIRCLE_SEEDS: RawCircleSeed[] = [
  { id: 'C', majorSymbol: 'C', minorSymbol: 'Am', rootPc: 0, accidentalsCount: 0, accidentalsType: 'none', signatureLabel: 'Sem acidentes', preferFlats: false },
  { id: 'G', majorSymbol: 'G', minorSymbol: 'Em', rootPc: 7, accidentalsCount: 1, accidentalsType: 'sharp', signatureLabel: '1 sustenido (F#)', preferFlats: false },
  { id: 'D', majorSymbol: 'D', minorSymbol: 'Bm', rootPc: 2, accidentalsCount: 2, accidentalsType: 'sharp', signatureLabel: '2 sustenidos (F#, C#)', preferFlats: false },
  { id: 'A', majorSymbol: 'A', minorSymbol: 'F#m', rootPc: 9, accidentalsCount: 3, accidentalsType: 'sharp', signatureLabel: '3 sustenidos (F#, C#, G#)', preferFlats: false },
  { id: 'E', majorSymbol: 'E', minorSymbol: 'C#m', rootPc: 4, accidentalsCount: 4, accidentalsType: 'sharp', signatureLabel: '4 sustenidos (F#, C#, G#, D#)', preferFlats: false },
  { id: 'B', majorSymbol: 'B', minorSymbol: 'G#m', rootPc: 11, accidentalsCount: 5, accidentalsType: 'sharp', signatureLabel: '5 sustenidos (F#, C#, G#, D#, A#)', preferFlats: false },
  { id: 'Gb', majorSymbol: 'F# / Gb', minorSymbol: 'D#m / Ebm', rootPc: 6, accidentalsCount: 6, accidentalsType: 'flat', signatureLabel: '6 alterações (F# / Gb)', preferFlats: true },
  { id: 'Db', majorSymbol: 'Db', minorSymbol: 'Bbm', rootPc: 1, accidentalsCount: 5, accidentalsType: 'flat', signatureLabel: '5 bemóis (Bb, Eb, Ab, Db, Gb)', preferFlats: true },
  { id: 'Ab', majorSymbol: 'Ab', minorSymbol: 'Fm', rootPc: 8, accidentalsCount: 4, accidentalsType: 'flat', signatureLabel: '4 bemóis (Bb, Eb, Ab, Db)', preferFlats: true },
  { id: 'Eb', majorSymbol: 'Eb', minorSymbol: 'Cm', rootPc: 3, accidentalsCount: 3, accidentalsType: 'flat', signatureLabel: '3 bemóis (Bb, Eb, Ab)', preferFlats: true },
  { id: 'Bb', majorSymbol: 'Bb', minorSymbol: 'Gm', rootPc: 10, accidentalsCount: 2, accidentalsType: 'flat', signatureLabel: '2 bemóis (Bb, Eb)', preferFlats: true },
  { id: 'F', majorSymbol: 'F', minorSymbol: 'Dm', rootPc: 5, accidentalsCount: 1, accidentalsType: 'flat', signatureLabel: '1 bemol (Bb)', preferFlats: true },
];

const DIATONIC_STEPS: Array<{
  semitones: number;
  degree: string;
  suffix: string;
  intervals: number[];
  namePt: string;
  functionPt: string;
}> = [
  { semitones: 0, degree: 'I', suffix: '', intervals: [0, 4, 7], namePt: 'Maior', functionPt: 'Tônica' },
  { semitones: 2, degree: 'ii', suffix: 'm', intervals: [0, 3, 7], namePt: 'Menor', functionPt: 'Subdominante Relativo' },
  { semitones: 4, degree: 'iii', suffix: 'm', intervals: [0, 3, 7], namePt: 'Menor', functionPt: 'Mediante' },
  { semitones: 5, degree: 'IV', suffix: '', intervals: [0, 4, 7], namePt: 'Maior', functionPt: 'Subdominante' },
  { semitones: 7, degree: 'V', suffix: '', intervals: [0, 4, 7], namePt: 'Maior', functionPt: 'Dominante' },
  { semitones: 9, degree: 'vi', suffix: 'm', intervals: [0, 3, 7], namePt: 'Menor', functionPt: 'Relativo Menor' },
  { semitones: 11, degree: 'vii°', suffix: 'dim', intervals: [0, 3, 6], namePt: 'Diminuto', functionPt: 'Sensível' },
];

/** Computes a practical playable guitar E-shape or A-shape barre voicing for any root & triad quality */
function buildMovableGuitarFrets(rootPc: number, suffix: string): number[] {
  // E-string root fret (E2 = pc 4)
  const eFret = (rootPc - 4 + 12) % 12;
  // A-string root fret (A2 = pc 9)
  const aFret = (rootPc - 9 + 12) % 12;

  if (suffix === 'dim') {
    const fret = aFret === 0 ? 12 : aFret;
    return [-1, fret, fret + 1, fret + 2, fret + 1, -1];
  }

  if (eFret <= 5) {
    if (suffix === 'm') {
      return [eFret, eFret + 2, eFret + 2, eFret, eFret, eFret];
    }
    return [eFret, eFret + 2, eFret + 2, eFret + 1, eFret, eFret];
  }

  if (suffix === 'm') {
    return [-1, aFret, aFret + 2, aFret + 2, aFret + 1, aFret];
  }
  return [-1, aFret, aFret + 2, aFret + 2, aFret + 2, aFret];
}

function buildMovableBassFrets(rootPc: number, suffix: string): number[] {
  const thirdPc = (rootPc + (suffix === 'm' || suffix === 'dim' ? 3 : 4)) % 12;
  const fifthPc = (rootPc + (suffix === 'dim' ? 6 : 7)) % 12;
  // E1=4, A1=9, D2=2, G2=7 (pitch classes)
  const eFret = (rootPc - 4 + 12) % 12;
  const highEFret = eFret < 5 ? eFret + 12 : eFret;

  const findNear = (openPc: number, targetPc: number, anchor: number) => {
    let best = 0;
    let bestDist = 99;
    for (let f = Math.max(0, anchor - 3); f <= anchor + 4; f += 1) {
      if ((openPc + f) % 12 === targetPc) {
        const d = Math.abs(f - anchor);
        if (d < bestDist) {
          bestDist = d;
          best = f;
        }
      }
    }
    return best;
  };

  return [
    highEFret,
    -1,
    findNear(2, fifthPc, highEFret + 1),
    findNear(7, thirdPc, highEFret),
  ];
}

function buildDiatonicChords(seed: RawCircleSeed): DiatonicChordInfo[] {
  return DIATONIC_STEPS.map((step) => {
    const chordPc = (seed.rootPc + step.semitones) % 12;
    const noteName = pitchClassName(chordPc, seed.preferFlats);
    const rootMidi = 48 + chordPc; // C3..B3 range
    return {
      degree: step.degree,
      symbol: `${noteName}${step.suffix}`,
      namePt: `${NOTE_NAMES_PT[noteName] ?? noteName} ${step.namePt}`,
      functionPt: step.functionPt,
      midiNotes: step.intervals.map((iv) => rootMidi + iv),
      guitarFrets: buildMovableGuitarFrets(chordPc, step.suffix),
      bassFrets: buildMovableBassFrets(chordPc, step.suffix),
    };
  });
}

export const CIRCLE_OF_FIFTHS: CircleKeyInfo[] = CIRCLE_SEEDS.map((seed) => {
  const majorNamePt = `${NOTE_NAMES_PT[pitchClassName(seed.rootPc, seed.preferFlats)] ?? seed.majorSymbol} Maior`;
  const minorPc = (seed.rootPc + 9) % 12;
  const minorNote = pitchClassName(minorPc, seed.preferFlats);
  const minorNamePt = `${NOTE_NAMES_PT[minorNote] ?? seed.minorSymbol} Menor`;
  const majorRootMidi = 48 + seed.rootPc;
  const minorRootMidi = 48 + minorPc;

  return {
    ...seed,
    majorNamePt,
    minorNamePt,
    majorMidi: [majorRootMidi, majorRootMidi + 4, majorRootMidi + 7],
    minorMidi: [minorRootMidi, minorRootMidi + 3, minorRootMidi + 7],
    diatonicChords: buildDiatonicChords(seed),
  };
});

export interface CircleProgressionPreset {
  id: string;
  label: string;
  degrees: string[];
  descriptionPt: string;
}

export const CIRCLE_PROGRESSIONS: CircleProgressionPreset[] = [
  {
    id: 'pop-1564',
    label: 'I · V · vi · IV',
    degrees: ['I', 'V', 'vi', 'IV'],
    descriptionPt: 'Progressão clássica de pop, rock e baladas.',
  },
  {
    id: 'jazz-251',
    label: 'ii · V · I',
    degrees: ['ii', 'V', 'I'],
    descriptionPt: 'Cadência essencial do jazz, bossa nova e MPB.',
  },
  {
    id: 'blues-1451',
    label: 'I · IV · V · I',
    degrees: ['I', 'IV', 'V', 'I'],
    descriptionPt: 'Base tonal tradicional de blues, folk e rock.',
  },
  {
    id: 'minor-6415',
    label: 'vi · IV · I · V',
    degrees: ['vi', 'IV', 'I', 'V'],
    descriptionPt: 'Movimento emotivo partindo do relativo menor.',
  },
];
