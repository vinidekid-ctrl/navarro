import type { ChordVoicing } from '../types/music';
import {
  BASS_TUNINGS,
  GUITAR_TUNINGS,
  INTERVAL_LABELS,
  fretsToMidi,
  midiToNoteName,
  pitchClassName,
} from './notes';

export interface LibraryQualitySpec {
  id: string;
  suffix: string;
  labelPt: string;
  intervals: number[];
}

export const LIBRARY_QUALITIES: LibraryQualitySpec[] = [
  { id: 'maj', suffix: '', labelPt: 'Maior', intervals: [0, 4, 7] },
  { id: 'min', suffix: 'm', labelPt: 'Menor', intervals: [0, 3, 7] },
  { id: '7', suffix: '7', labelPt: 'Dominante 7ª', intervals: [0, 4, 7, 10] },
  { id: 'maj7', suffix: 'maj7', labelPt: 'Sétima Maior', intervals: [0, 4, 7, 11] },
  { id: 'm7', suffix: 'm7', labelPt: 'Menor 7ª', intervals: [0, 3, 7, 10] },
  { id: 'sus2', suffix: 'sus2', labelPt: 'Sus2', intervals: [0, 2, 7] },
  { id: 'sus4', suffix: 'sus4', labelPt: 'Sus4', intervals: [0, 5, 7] },
  { id: 'add9', suffix: 'add9', labelPt: 'Add9', intervals: [0, 2, 4, 7] },
  { id: 'm7b5', suffix: 'm7(b5)', labelPt: 'Meio-Diminuto', intervals: [0, 3, 6, 10] },
  { id: 'dim7', suffix: 'dim7', labelPt: 'Diminuto 7ª', intervals: [0, 3, 6, 9] },
  { id: '9', suffix: '9', labelPt: 'Nona', intervals: [0, 2, 4, 7, 10] },
];

/** Curated open guitar shapes for common roots */
const OPEN_GUITAR_SHAPES: Record<string, number[]> = {
  'C': [-1, 3, 2, 0, 1, 0],
  'Cmaj7': [-1, 3, 2, 0, 0, 0],
  'C7': [-1, 3, 2, 3, 1, 0],
  'Cadd9': [-1, 3, 2, 0, 3, 0],
  'D': [-1, -1, 0, 2, 3, 2],
  'Dm': [-1, -1, 0, 2, 3, 1],
  'D7': [-1, -1, 0, 2, 1, 2],
  'Dmaj7': [-1, -1, 0, 2, 2, 2],
  'Dm7': [-1, -1, 0, 2, 1, 1],
  'Dsus2': [-1, -1, 0, 2, 3, 0],
  'Dsus4': [-1, -1, 0, 2, 3, 3],
  'E': [0, 2, 2, 1, 0, 0],
  'Em': [0, 2, 2, 0, 0, 0],
  'E7': [0, 2, 0, 1, 0, 0],
  'Em7': [0, 2, 2, 0, 3, 0],
  'Emaj7': [0, 2, 1, 1, 0, 0],
  'Fmaj7': [-1, -1, 3, 2, 1, 0],
  'G': [3, 2, 0, 0, 0, 3],
  'G7': [3, 2, 0, 0, 0, 1],
  'Gmaj7': [3, 2, 0, 0, 0, 2],
  'A': [-1, 0, 2, 2, 2, 0],
  'Am': [-1, 0, 2, 2, 1, 0],
  'A7': [-1, 0, 2, 0, 2, 0],
  'Am7': [-1, 0, 2, 0, 1, 0],
  'Amaj7': [-1, 0, 2, 1, 2, 0],
  'Asus2': [-1, 0, 2, 2, 0, 0],
  'Asus4': [-1, 0, 2, 2, 3, 0],
  'B7': [-1, 2, 1, 2, 0, 2],
};

function buildGuitarVariations(rootPc: number, quality: LibraryQualitySpec): ChordVoicing[] {
  const preferFlats = [1, 3, 5, 8, 10].includes(rootPc);
  const rootName = pitchClassName(rootPc, preferFlats);
  const symbol = `${rootName}${quality.suffix}`;
  const openMidi = GUITAR_TUNINGS[0].openMidi;
  const intervals = quality.intervals.map((iv) => INTERVAL_LABELS[iv] ?? String(iv));

  const variations: Array<{ label: string; frets: number[] }> = [];

  if (OPEN_GUITAR_SHAPES[symbol]) {
    variations.push({ label: 'Posição Aberta', frets: OPEN_GUITAR_SHAPES[symbol] });
  }

  // E-string root movable shape (E2 = 4)
  const eFret = ((rootPc - 4 + 12) % 12) || 12;
  const eBase = eFret > 9 ? eFret - 12 : eFret;
  const eRootFret = eBase === 0 ? 12 : eBase;
  const eShapeMap: Record<string, number[]> = {
    maj: [eRootFret, eRootFret + 2, eRootFret + 2, eRootFret + 1, eRootFret, eRootFret],
    min: [eRootFret, eRootFret + 2, eRootFret + 2, eRootFret, eRootFret, eRootFret],
    '7': [eRootFret, eRootFret + 2, eRootFret, eRootFret + 1, eRootFret, eRootFret],
    maj7: [eRootFret, -1, eRootFret + 1, eRootFret + 1, eRootFret, -1],
    m7: [eRootFret, -1, eRootFret, eRootFret, eRootFret, -1],
    sus2: [eRootFret, eRootFret + 2, eRootFret + 4, eRootFret + 4, -1, -1],
    sus4: [eRootFret, eRootFret + 2, eRootFret + 2, eRootFret + 2, eRootFret, eRootFret],
    add9: [eRootFret, eRootFret + 2, eRootFret + 4, eRootFret + 1, eRootFret, -1],
    m7b5: [eRootFret, -1, eRootFret, eRootFret, Math.max(0, eRootFret - 1), -1],
    dim7: [eRootFret, -1, Math.max(0, eRootFret - 1), eRootFret, Math.max(0, eRootFret - 1), -1],
    '9': [eRootFret, eRootFret + 2, eRootFret, eRootFret + 1, eRootFret, eRootFret + 2],
  };
  if (eShapeMap[quality.id]) {
    variations.push({ label: `Pestana / Shell (Corda 6 · Casa ${eRootFret})`, frets: eShapeMap[quality.id] });
  }

  // A-string root movable shape (A2 = 9)
  const aFret = ((rootPc - 9 + 12) % 12) || 12;
  const aRootFret = aFret === 0 ? 12 : aFret;
  const aShapeMap: Record<string, number[]> = {
    maj: [-1, aRootFret, aRootFret + 2, aRootFret + 2, aRootFret + 2, aRootFret],
    min: [-1, aRootFret, aRootFret + 2, aRootFret + 2, aRootFret + 1, aRootFret],
    '7': [-1, aRootFret, aRootFret + 2, aRootFret, aRootFret + 2, aRootFret],
    maj7: [-1, aRootFret, aRootFret + 2, aRootFret + 1, aRootFret + 2, aRootFret],
    m7: [-1, aRootFret, aRootFret + 2, aRootFret, aRootFret + 1, aRootFret],
    sus2: [-1, aRootFret, aRootFret + 2, aRootFret + 2, aRootFret, aRootFret],
    sus4: [-1, aRootFret, aRootFret + 2, aRootFret + 2, aRootFret + 3, aRootFret],
    add9: [-1, aRootFret, aRootFret + 2, aRootFret + 4, aRootFret + 2, -1],
    m7b5: [-1, aRootFret, aRootFret + 1, aRootFret, aRootFret + 1, -1],
    dim7: [-1, aRootFret, aRootFret + 1, Math.max(0, aRootFret - 1), aRootFret + 1, -1],
    '9': [-1, aRootFret, Math.max(0, aRootFret - 1), aRootFret, aRootFret, -1],
  };
  if (aShapeMap[quality.id]) {
    variations.push({ label: `Forma A (Corda 5 · Casa ${aRootFret})`, frets: aShapeMap[quality.id] });
  }

  // D-string compact Drop-2 / triad voicing (D3 = 2)
  const dFret = ((rootPc - 2 + 12) % 12) || 12;
  const dShapeMap: Record<string, number[]> = {
    maj: [-1, -1, dFret, dFret + 2, dFret + 3, dFret + 2],
    min: [-1, -1, dFret, dFret + 2, dFret + 3, dFret + 1],
    maj7: [-1, -1, dFret, dFret + 2, dFret + 2, dFret + 2],
    m7: [-1, -1, dFret, dFret + 2, dFret + 1, dFret + 1],
    '7': [-1, -1, dFret, dFret + 2, dFret + 1, dFret + 2],
  };
  if (dShapeMap[quality.id]) {
    variations.push({ label: `Tríade / Agudo (Corda 4 · Casa ${dFret})`, frets: dShapeMap[quality.id] });
  }

  return variations.map((v, idx) => {
    const midiNotes = fretsToMidi(openMidi, v.frets);
    return {
      id: `guitar-${rootPc}-${quality.id}-${idx}`,
      symbol,
      rootName,
      rootPc,
      qualityId: quality.id,
      qualityLabelPt: quality.labelPt,
      variationLabel: v.label,
      instrument: 'guitar',
      tuningId: GUITAR_TUNINGS[0].id,
      frets: v.frets,
      midiNotes,
      notes: midiNotes.map((m) => midiToNoteName(m, preferFlats)),
      intervals,
    };
  });
}

function findFretNear(openMidi: number, targetPc: number, anchorFret: number, minFret = 0): number {
  const openPc = ((openMidi % 12) + 12) % 12;
  let best = -1;
  let bestDist = 999;
  for (let f = minFret; f <= 20; f += 1) {
    if ((openPc + f) % 12 === targetPc) {
      const dist = Math.abs(f - anchorFret);
      if (dist < bestDist) {
        bestDist = dist;
        best = f;
      }
    }
  }
  return best;
}

function buildBassVariations(rootPc: number, quality: LibraryQualitySpec): ChordVoicing[] {
  const preferFlats = [1, 3, 5, 8, 10].includes(rootPc);
  const rootName = pitchClassName(rootPc, preferFlats);
  const symbol = `${rootName}${quality.suffix}`;
  const openMidi = BASS_TUNINGS[0].openMidi; // E1=28, A1=33, D2=38, G2=43
  const intervals = quality.intervals.map((iv) => INTERVAL_LABELS[iv] ?? String(iv));

  const thirdPc = (rootPc + (quality.intervals.includes(3) ? 3 : quality.id === 'sus2' ? 2 : quality.id === 'sus4' ? 5 : 4)) % 12;
  const fifthPc = (rootPc + (quality.intervals.includes(6) ? 6 : 7)) % 12;
  const seventhIv = quality.intervals.includes(11) ? 11 : quality.intervals.includes(10) ? 10 : quality.intervals.includes(9) ? 9 : null;
  const seventhPc = seventhIv !== null ? (rootPc + seventhIv) % 12 : null;

  const eFret = (rootPc - 4 + 12) % 12;
  const highEFret = eFret < 5 ? eFret + 12 : eFret;
  const aFret = (rootPc - 9 + 12) % 12;
  const highAFret = aFret < 3 ? aFret + 12 : aFret;

  const variations: Array<{ label: string; frets: number[] }> = [];

  // Variation 1: E-string root + 10th / 7th shell on D and G strings (non-muddy bass chord)
  if (seventhPc !== null) {
    variations.push({
      label: `Voicing Shell (Casa ${highEFret})`,
      frets: [
        highEFret,
        -1,
        findFretNear(openMidi[2], seventhPc, highEFret - 1, Math.max(0, highEFret - 3)),
        findFretNear(openMidi[3], thirdPc, highEFret, Math.max(0, highEFret - 3)),
      ],
    });
  } else {
    variations.push({
      label: `Acorde com 10ª (Casa ${highEFret})`,
      frets: [
        highEFret,
        -1,
        findFretNear(openMidi[2], fifthPc, highEFret + 1, Math.max(0, highEFret - 2)),
        findFretNear(openMidi[3], thirdPc, highEFret, Math.max(0, highEFret - 3)),
      ],
    });
  }

  // Variation 2: A-string root + 5th/7th on D + 3rd/10th on G
  variations.push({
    label: `Posição Corda A (Casa ${highAFret})`,
    frets: [
      -1,
      highAFret,
      findFretNear(openMidi[2], seventhPc ?? fifthPc, highAFret + 1, Math.max(0, highAFret - 2)),
      findFretNear(openMidi[3], thirdPc, highAFret, Math.max(0, highAFret - 3)),
    ],
  });

  // Variation 3: Compact Triad on A-D-G or E-A-D in mid register
  const midEFret = eFret === 0 ? 12 : eFret;
  variations.push({
    label: `Tríade Fechada (Casa ${midEFret})`,
    frets: [
      midEFret,
      findFretNear(openMidi[1], thirdPc, midEFret - 1, Math.max(0, midEFret - 3)),
      findFretNear(openMidi[2], seventhPc ?? fifthPc, midEFret, Math.max(0, midEFret - 2)),
      -1,
    ],
  });

  return variations.map((v, idx) => {
    const midiNotes = fretsToMidi(openMidi, v.frets);
    return {
      id: `bass-${rootPc}-${quality.id}-${idx}`,
      symbol,
      rootName,
      rootPc,
      qualityId: quality.id,
      qualityLabelPt: quality.labelPt,
      variationLabel: v.label,
      instrument: 'bass',
      tuningId: BASS_TUNINGS[0].id,
      frets: v.frets,
      midiNotes,
      notes: midiNotes.map((m) => midiToNoteName(m, preferFlats)),
      intervals,
    };
  });
}

function buildPianoVariations(rootPc: number, quality: LibraryQualitySpec): ChordVoicing[] {
  const preferFlats = [1, 3, 5, 8, 10].includes(rootPc);
  const rootName = pitchClassName(rootPc, preferFlats);
  const symbol = `${rootName}${quality.suffix}`;
  const intervals = quality.intervals.map((iv) => INTERVAL_LABELS[iv] ?? String(iv));

  // Fundamental position around C4 (60) / C3 (48)
  const rootBase = 48 + rootPc;
  const fundamental = quality.intervals.map((iv) => rootBase + iv);

  // 1st Inversion (lowest note moved up an octave)
  const firstInversion = [...fundamental.slice(1), fundamental[0] + 12];

  // 2nd Inversion
  const secondInversion =
    fundamental.length >= 3
      ? [...fundamental.slice(2), fundamental[0] + 12, fundamental[1] + 12]
      : [...firstInversion];

  // Open / Spread Voicing (Root in left hand + upper structure in right hand)
  const spreadVoicing = [
    rootBase - 12,
    ...fundamental.slice(1).map((m) => (m < rootBase ? m + 12 : m)),
  ];

  const variations = [
    { label: 'Posição Fundamental', midiNotes: fundamental },
    { label: '1ª Inversão', midiNotes: firstInversion },
    { label: '2ª Inversão', midiNotes: secondInversion },
    { label: 'Voicing Aberto (Mão Esq. + Dir.)', midiNotes: [...new Set(spreadVoicing)].sort((a, b) => a - b) },
  ];

  return variations.map((v, idx) => ({
    id: `piano-${rootPc}-${quality.id}-${idx}`,
    symbol,
    rootName,
    rootPc,
    qualityId: quality.id,
    qualityLabelPt: quality.labelPt,
    variationLabel: v.label,
    instrument: 'piano',
    tuningId: 'piano-standard',
    frets: [],
    midiNotes: v.midiNotes,
    notes: v.midiNotes.map((m) => midiToNoteName(m, preferFlats)),
    intervals,
  }));
}

export function getChordLibraryVoicings(
  rootPc: number,
  qualityId: string,
  instrument: 'guitar' | 'bass' | 'piano'
): ChordVoicing[] {
  const quality = LIBRARY_QUALITIES.find((q) => q.id === qualityId) ?? LIBRARY_QUALITIES[0];
  const voicings = instrument === 'guitar'
    ? buildGuitarVariations(rootPc, quality)
    : instrument === 'bass'
      ? buildBassVariations(rootPc, quality)
      : buildPianoVariations(rootPc, quality);
  if (instrument === 'piano') return voicings;
  const positionOf = (voicing: ChordVoicing) => {
    const frettedNotes = voicing.frets.filter((fret) => fret > 0);
    return frettedNotes.length > 0 ? Math.min(...frettedNotes) : 0;
  };
  return [...voicings].sort((a, b) => {
    const aOpen = a.instrument === 'guitar' && a.variationLabel === 'Posição Aberta' ? 0 : 1;
    const bOpen = b.instrument === 'guitar' && b.variationLabel === 'Posição Aberta' ? 0 : 1;
    return aOpen - bOpen || positionOf(a) - positionOf(b);
  });
}

export function searchChordLibrary(
  query: string,
  instrument: 'guitar' | 'bass' | 'piano',
  qualityFilter: string | 'all'
): ChordVoicing[] {
  const normalized = query.trim().toLowerCase();
  const results: ChordVoicing[] = [];

  for (let rootPc = 0; rootPc < 12; rootPc += 1) {
    for (const q of LIBRARY_QUALITIES) {
      if (qualityFilter !== 'all' && q.id !== qualityFilter) continue;
      const voicings = getChordLibraryVoicings(rootPc, q.id, instrument);
      for (const v of voicings) {
        if (!normalized) {
          results.push(v);
        } else {
          const hay = `${v.symbol} ${v.qualityLabelPt} ${v.variationLabel}`.toLowerCase();
          if (hay.includes(normalized)) {
            results.push(v);
          }
        }
      }
    }
  }
  return results;
}
