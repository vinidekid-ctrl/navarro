import type { ChordMatch, ChordSuggestion } from '../types/music';
import {
  INTERVAL_LABELS,
  midiToNoteName,
  midiToPitchClass,
  pitchClassName,
} from './notes';

interface ChordFormula {
  id: string;
  suffix: string;
  qualityNamePt: string;
  intervals: number[];
  optionalIntervals?: number[];
  priority: number;
}

export const CHORD_FORMULAS: ChordFormula[] = [
  { id: 'maj', suffix: '', qualityNamePt: 'Maior', intervals: [0, 4, 7], priority: 100 },
  { id: 'min', suffix: 'm', qualityNamePt: 'Menor', intervals: [0, 3, 7], priority: 99 },
  { id: '5', suffix: '5', qualityNamePt: 'Power Chord (Quinta)', intervals: [0, 7], priority: 82 },
  { id: 'maj7', suffix: 'maj7', qualityNamePt: 'Maior com Sétima Maior', intervals: [0, 4, 7, 11], optionalIntervals: [7], priority: 96 },
  { id: '7', suffix: '7', qualityNamePt: 'Dominante com Sétima', intervals: [0, 4, 7, 10], optionalIntervals: [7], priority: 95 },
  { id: 'm7', suffix: 'm7', qualityNamePt: 'Menor com Sétima', intervals: [0, 3, 7, 10], optionalIntervals: [7], priority: 95 },
  { id: 'mMaj7', suffix: 'm(maj7)', qualityNamePt: 'Menor com Sétima Maior', intervals: [0, 3, 7, 11], optionalIntervals: [7], priority: 88 },
  { id: 'sus4', suffix: 'sus4', qualityNamePt: 'Suspenso (Quarta)', intervals: [0, 5, 7], priority: 90 },
  { id: 'sus2', suffix: 'sus2', qualityNamePt: 'Suspenso (Segunda)', intervals: [0, 2, 7], priority: 89 },
  { id: 'dim', suffix: 'dim', qualityNamePt: 'Diminuto', intervals: [0, 3, 6], priority: 89 },
  { id: 'dim7', suffix: 'dim7', qualityNamePt: 'Diminuto com Sétima', intervals: [0, 3, 6, 9], priority: 91 },
  { id: 'm7b5', suffix: 'm7(b5)', qualityNamePt: 'Meio-Diminuto', intervals: [0, 3, 6, 10], priority: 92 },
  { id: 'aug', suffix: 'aug', qualityNamePt: 'Aumentado', intervals: [0, 4, 8], priority: 86 },
  { id: '6', suffix: '6', qualityNamePt: 'Maior com Sexta', intervals: [0, 4, 7, 9], optionalIntervals: [7], priority: 87 },
  { id: 'm6', suffix: 'm6', qualityNamePt: 'Menor com Sexta', intervals: [0, 3, 7, 9], optionalIntervals: [7], priority: 87 },
  { id: 'add9', suffix: 'add9', qualityNamePt: 'Maior com Nona Adicionada', intervals: [0, 2, 4, 7], priority: 89 },
  { id: 'madd9', suffix: 'm(add9)', qualityNamePt: 'Menor com Nona Adicionada', intervals: [0, 2, 3, 7], priority: 88 },
  { id: '7sus4', suffix: '7sus4', qualityNamePt: 'Sétima Suspensa (Quarta)', intervals: [0, 5, 7, 10], optionalIntervals: [7], priority: 88 },
  { id: 'maj9', suffix: 'maj9', qualityNamePt: 'Maior com Nona e 7M', intervals: [0, 2, 4, 7, 11], optionalIntervals: [7], priority: 90 },
  { id: '9', suffix: '9', qualityNamePt: 'Dominante com Nona', intervals: [0, 2, 4, 7, 10], optionalIntervals: [7], priority: 90 },
  { id: 'm9', suffix: 'm9', qualityNamePt: 'Menor com Nona e Sétima', intervals: [0, 2, 3, 7, 10], optionalIntervals: [7], priority: 90 },
  { id: '69', suffix: '6/9', qualityNamePt: 'Sexta e Nona', intervals: [0, 2, 4, 7, 9], optionalIntervals: [7], priority: 85 },
  { id: '7b9', suffix: '7(b9)', qualityNamePt: 'Sétima e Nona Bemol', intervals: [0, 1, 4, 7, 10], optionalIntervals: [7], priority: 82 },
  { id: '7#9', suffix: '7(#9)', qualityNamePt: 'Sétima e Nona Aumentada', intervals: [0, 3, 4, 7, 10], optionalIntervals: [7], priority: 82 },
  { id: '7#5', suffix: '7(#5)', qualityNamePt: 'Sétima e Quinta Aumentada', intervals: [0, 4, 8, 10], priority: 81 },
  { id: 'm11', suffix: 'm11', qualityNamePt: 'Menor com Décima Primeira', intervals: [0, 3, 5, 7, 10], optionalIntervals: [7, 2], priority: 83 },
  { id: '13', suffix: '13', qualityNamePt: 'Dominante com Décima Terceira', intervals: [0, 4, 7, 9, 10], optionalIntervals: [7, 2], priority: 84 },
];

const FLAT_ROOT_PCS = new Set([1, 3, 5, 8, 10]); // Db, Eb, F, Ab, Bb

export function identifyChords(rawMidiNotes: number[], forceFlats?: boolean): ChordMatch[] {
  if (rawMidiNotes.length === 0) {
    return [];
  }

  const sortedMidi = [...new Set(rawMidiNotes)].sort((a, b) => a - b);
  const bassMidi = sortedMidi[0];
  const bassPc = midiToPitchClass(bassMidi);

  // Deduplicate pitch classes preserving ascending order from bass
  const uniquePcs: number[] = [];
  for (const m of sortedMidi) {
    const pc = midiToPitchClass(m);
    if (!uniquePcs.includes(pc)) {
      uniquePcs.push(pc);
    }
  }

  // Single note case
  if (uniquePcs.length === 1) {
    const pc = uniquePcs[0];
    const useFlats = forceFlats ?? FLAT_ROOT_PCS.has(pc);
    const rootName = pitchClassName(pc, useFlats);
    return [
      {
        symbol: rootName,
        rootName,
        rootPc: pc,
        qualityNamePt: 'Nota Única / Uníssono',
        intervals: ['1'],
        notes: sortedMidi.map((m) => midiToNoteName(m, useFlats)),
        bassNote: rootName,
        isSlash: false,
        score: 50,
      },
    ];
  }

  // Dyad (2 distinct pitch classes) common harmonic intervals
  if (uniquePcs.length === 2) {
    const [pcA, pcB] = uniquePcs;
    const diff = (pcB - pcA + 12) % 12;
    const useFlats = forceFlats ?? FLAT_ROOT_PCS.has(pcA);
    const rootName = pitchClassName(pcA, useFlats);
    const bassName = pitchClassName(bassPc, useFlats);
    if (diff === 7) {
      return [
        {
          symbol: `${rootName}5`,
          rootName,
          rootPc: pcA,
          qualityNamePt: 'Power Chord (Quinta)',
          intervals: ['1', '5'],
          notes: sortedMidi.map((m) => midiToNoteName(m, useFlats)),
          bassNote: bassName,
          isSlash: false,
          score: 92,
        },
      ];
    }
    if (diff === 4 || diff === 3) {
      const isMinor = diff === 3;
      return [
        {
          symbol: `${rootName}${isMinor ? 'm' : ''} (díade)`,
          rootName,
          rootPc: pcA,
          qualityNamePt: isMinor ? 'Intervalo de Terça Menor (sem 5ª)' : 'Intervalo de Terça Maior (sem 5ª)',
          intervals: isMinor ? ['1', 'b3'] : ['1', '3'],
          notes: sortedMidi.map((m) => midiToNoteName(m, useFlats)),
          bassNote: bassName,
          isSlash: false,
          score: 76,
        },
      ];
    }
  }

  const matches: ChordMatch[] = [];

  for (const candidateRoot of uniquePcs) {
    const relativeSet = new Set(uniquePcs.map((pc) => (pc - candidateRoot + 12) % 12));

    for (const formula of CHORD_FORMULAS) {
      const required = formula.intervals.filter(
        (iv) => !formula.optionalIntervals?.includes(iv)
      );
      const allowed = new Set(formula.intervals);

      // Every required interval must be present
      const hasAllRequired = required.every((iv) => relativeSet.has(iv));
      if (!hasAllRequired) continue;

      // Every played pitch class must belong to the formula
      let allNotesBelong = true;
      for (const rel of relativeSet) {
        if (!allowed.has(rel)) {
          allNotesBelong = false;
          break;
        }
      }
      if (!allNotesBelong) continue;

      // Score exactness, root in bass bonus, completeness bonus
      const omittedCount = formula.intervals.length - relativeSet.size;
      const isSlash = bassPc !== candidateRoot;
      let score = formula.priority;
      if (!isSlash) score += 16; // Strong preference for root in bass
      if (omittedCount === 0) score += 10;
      else score -= omittedCount * 6;
      // Prefer chords matching more notes naturally
      score += relativeSet.size * 2;

      const useFlats = forceFlats ?? FLAT_ROOT_PCS.has(candidateRoot);
      const rootName = pitchClassName(candidateRoot, useFlats);
      const bassName = pitchClassName(bassPc, useFlats);
      const symbol = isSlash
        ? `${rootName}${formula.suffix}/${bassName}`
        : `${rootName}${formula.suffix}`;

      const orderedIntervals = [...relativeSet]
        .sort((a, b) => a - b)
        .map((iv) => INTERVAL_LABELS[iv] ?? String(iv));

      matches.push({
        symbol,
        rootName,
        rootPc: candidateRoot,
        qualityNamePt: formula.qualityNamePt,
        intervals: orderedIntervals,
        notes: sortedMidi.map((m) => midiToNoteName(m, useFlats)),
        bassNote: bassName,
        isSlash,
        score,
      });
    }
  }

  // Deduplicate by symbol keeping highest score
  const bySymbol = new Map<string, ChordMatch>();
  for (const m of matches) {
    const existing = bySymbol.get(m.symbol);
    if (!existing || m.score > existing.score) {
      bySymbol.set(m.symbol, m);
    }
  }

  return [...bySymbol.values()].sort((a, b) => b.score - a.score);
}

function buildTriadMidi(rootPc: number, intervals: number[], baseOctaveMidi = 48): number[] {
  const rootMidi = baseOctaveMidi + rootPc;
  return intervals.map((iv) => rootMidi + iv);
}

/**
 * Generates contextual chord progression suggestions based on the currently identified chord
 * (or a default C major harmonic field if none is selected).
 */
export function suggestNextChords(currentMatch: ChordMatch | null): ChordSuggestion[] {
  const rootPc = currentMatch ? currentMatch.rootPc : 0;
  const isMinor = currentMatch
    ? currentMatch.symbol.includes('m') && !currentMatch.symbol.includes('maj')
    : false;
  const useFlats = FLAT_ROOT_PCS.has(rootPc);

  const noteAt = (semitones: number) =>
    pitchClassName((rootPc + semitones) % 12, useFlats);

  if (isMinor) {
    // Minor key harmonic suggestions relative to current minor chord
    return [
      {
        symbol: `${noteAt(5)}m7`,
        rootName: noteAt(5),
        qualityNamePt: 'Menor com Sétima',
        functionLabel: 'iv7 · Subdominante',
        reasonPt: 'Prepara movimento melancólico e abre caminho para o dominante.',
        midiNotes: buildTriadMidi((rootPc + 5) % 12, [0, 3, 7, 10]),
      },
      {
        symbol: `${noteAt(8)}maj7`,
        rootName: noteAt(8),
        qualityNamePt: 'Maior com Sétima Maior',
        functionLabel: 'bVImaj7 · Relativo / Epic',
        reasonPt: 'Cria contraste luminoso muito usado em rock, pop e trilhas.',
        midiNotes: buildTriadMidi((rootPc + 8) % 12, [0, 4, 7, 11]),
      },
      {
        symbol: `${noteAt(10)}7`,
        rootName: noteAt(10),
        qualityNamePt: 'Dominante com Sétima',
        functionLabel: 'bVII7 · Subtônica',
        reasonPt: 'Gera cadência modal moderna antes de retornar à tônica.',
        midiNotes: buildTriadMidi((rootPc + 10) % 12, [0, 4, 7, 10]),
      },
      {
        symbol: `${noteAt(7)}7`,
        rootName: noteAt(7),
        qualityNamePt: 'Dominante com Sétima',
        functionLabel: 'V7 · Dominante Harmônico',
        reasonPt: 'Tensão clássica que resolve diretamente na tônica menor.',
        midiNotes: buildTriadMidi((rootPc + 7) % 12, [0, 4, 7, 10]),
      },
      {
        symbol: `${noteAt(3)}maj7`,
        rootName: noteAt(3),
        qualityNamePt: 'Maior com Sétima Maior',
        functionLabel: 'IIImaj7 · Relativo Maior',
        reasonPt: 'Traz clareza e suavidade ao centro tonal relativo maior.',
        midiNotes: buildTriadMidi((rootPc + 3) % 12, [0, 4, 7, 11]),
      },
      {
        symbol: `${noteAt(2)}m7(b5)`,
        rootName: noteAt(2),
        qualityNamePt: 'Meio-Diminuto',
        functionLabel: 'ii°7 · Pré-Dominante',
        reasonPt: 'Conduz um II–V–i sofisticado típico de jazz e MPB.',
        midiNotes: buildTriadMidi((rootPc + 2) % 12, [0, 3, 6, 10]),
      },
    ];
  }

  // Major / Dominant context
  return [
    {
      symbol: `${noteAt(5)}maj7`,
      rootName: noteAt(5),
      qualityNamePt: 'Maior com Sétima Maior',
      functionLabel: 'IVmaj7 · Subdominante',
      reasonPt: 'Expande a progressão com sensação aberta e estável.',
      midiNotes: buildTriadMidi((rootPc + 5) % 12, [0, 4, 7, 11]),
    },
    {
      symbol: `${noteAt(7)}7`,
      rootName: noteAt(7),
      qualityNamePt: 'Dominante com Sétima',
      functionLabel: 'V7 · Dominante',
      reasonPt: 'Cria tensão harmônica natural para resolver na tônica.',
      midiNotes: buildTriadMidi((rootPc + 7) % 12, [0, 4, 7, 10]),
    },
    {
      symbol: `${noteAt(9)}m7`,
      rootName: noteAt(9),
      qualityNamePt: 'Menor com Sétima',
      functionLabel: 'vi7 · Relativo Menor',
      reasonPt: 'Adiciona profundidade emocional mantendo notas em comum.',
      midiNotes: buildTriadMidi((rootPc + 9) % 12, [0, 3, 7, 10]),
    },
    {
      symbol: `${noteAt(2)}m7`,
      rootName: noteAt(2),
      qualityNamePt: 'Menor com Sétima',
      functionLabel: 'ii7 · Subdominante Relativo',
      reasonPt: 'Ponte perfeita para iniciar um encadeamento II–V–I.',
      midiNotes: buildTriadMidi((rootPc + 2) % 12, [0, 3, 7, 10]),
    },
    {
      symbol: `${noteAt(4)}m7`,
      rootName: noteAt(4),
      qualityNamePt: 'Menor com Sétima',
      functionLabel: 'iii7 · Mediante',
      reasonPt: 'Suaviza a transição entre a tônica e o quarto ou sexto grau.',
      midiNotes: buildTriadMidi((rootPc + 4) % 12, [0, 3, 7, 10]),
    },
    {
      symbol: `${noteAt(5)}m6`,
      rootName: noteAt(5),
      qualityNamePt: 'Menor com Sexta',
      functionLabel: 'ivm6 · Empréstimo Modal',
      reasonPt: 'Cor nostálgica clássica de bossa nova e pop sofisticado.',
      midiNotes: buildTriadMidi((rootPc + 5) % 12, [0, 3, 7, 9]),
    },
  ];
}
