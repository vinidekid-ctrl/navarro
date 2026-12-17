import type { TabStep, TimeSignature, TuningPreset } from '../types/music';
import { getTuningById } from './notes';

export function getMeasureTicks(timeSignature: TimeSignature): number {
  const numerator = Math.max(1, Math.min(16, Math.round(timeSignature.numerator)));
  const denominator = [2, 4, 8, 16].includes(timeSignature.denominator) ? timeSignature.denominator : 4;
  return Math.round((numerator * 64) / denominator);
}

export function getGridStepTicks(subdivision: 4 | 8 | 16 | 32 | 64): number {
  return 64 / subdivision;
}

/** Converts stored 1/64-whole-note ticks to the duration selector denominator. */
export function getDurationDenominator(durationTicks: number, fallbackSubdivision: 4 | 8 | 16 | 32 | 64): 1 | 2 | 4 | 8 | 16 | 32 | 64 {
  const safeTicks = Number.isFinite(durationTicks) && durationTicks > 0 ? durationTicks : getGridStepTicks(fallbackSubdivision);
  const denominator = 64 / Math.max(1, Math.min(64, Math.round(safeTicks)));
  return ([1, 2, 4, 8, 16, 32, 64].includes(denominator) ? denominator : fallbackSubdivision) as 1 | 2 | 4 | 8 | 16 | 32 | 64;
}

/** Converts legacy quarter-note slots to the 1/64 timeline without dropping notes. */
export function migrateLegacyTabSteps(legacySteps: TabStep[], stringCount: 4 | 5 | 6): TabStep[] {
  const tickCount = Math.max(64, Math.min(2048, legacySteps.length * 16));
  const migrated = createEmptyTabSteps(stringCount, tickCount);
  legacySteps.slice(0, 128).forEach((step, index) => {
    const position = index * 16;
    if (position >= migrated.length) return;
    const cells = Array.from({ length: stringCount }, (_, row) => String(step.cells[row] ?? '').slice(0, 5));
    migrated[position] = { cells, durationTicks: cells.map((cell) => cell ? 16 : 0), ...(step.label ? { label: step.label } : {}) };
  });
  return migrated;
}

export function createEmptyTabSteps(stringCount: 4 | 5 | 6, stepCount = 16): TabStep[] {
  return Array.from({ length: stepCount }, () => ({
    cells: Array.from({ length: stringCount }, () => ''),
  }));
}

export function normalizeTabCell(raw: string): string {
  const trimmed = raw.trim().slice(0, 5);
  if (!trimmed) return '';
  // Allow fret digits 0..24 and common guitar/bass tab symbols: x, h, p, /, \, b, ~
  const cleaned = trimmed.replace(/[^0-9xhp/\\b~]/gi, '');
  return cleaned;
}

/**
 * Extracts the primary numeric fret from a tab cell (e.g. "5h7" -> 5, "12~" -> 12, "x" -> null)
 */
export function parseFretFromCell(cell: string): number | null {
  const match = cell.match(/^(\d{1,2})/);
  if (!match) return null;
  const fret = Number(match[1]);
  if (!Number.isInteger(fret) || fret < 0 || fret > 24) return null;
  return fret;
}

/**
 * Converts a single TabStep into playable MIDI notes.
 * Remember: `step.cells` is ordered top-to-bottom (highest-pitched string at index 0, lowest-pitched string at index stringCount - 1),
 * whereas `tuning.openMidi` is ordered lowest-pitched string at index 0.
 */
export function tabStepToMidi(step: TabStep, tuning: TuningPreset): number[] {
  const midiNotes: number[] = [];
  const count = tuning.openMidi.length;
  for (let row = 0; row < count; row += 1) {
    const cell = step.cells[row] ?? '';
    const fret = parseFretFromCell(cell);
    if (fret !== null) {
      const openMidiIndex = count - 1 - row;
      midiNotes.push(tuning.openMidi[openMidiIndex] + fret);
    }
  }
  return midiNotes.sort((a, b) => a - b);
}

/**
 * Exports tablature steps to clean ASCII tablature text ready to copy or share.
 */
export function exportTabToAscii(
  title: string,
  tuningId: string,
  bpm: number,
  steps: TabStep[],
  timeSignature: TimeSignature = { numerator: 4, denominator: 4 },
  subdivision: 4 | 8 | 16 | 32 | 64 = 4
): string {
  const tuning = getTuningById(tuningId);
  const count = tuning.openMidi.length;
  // Top-to-bottom string labels (highest pitch first)
  const labels = [...tuning.stringLabels].reverse().map((s) => s.padEnd(2, ' '));
  const measureTicks = getMeasureTicks(timeSignature);
  const gridTicks = getGridStepTicks(subdivision);
  const visible = steps.map((step, stepIdx) => ({ step, stepIdx })).filter(({ step, stepIdx }) => stepIdx % gridTicks === 0 || step.cells.some(Boolean));
  const lines: string[] = Array.from({ length: count }, (_, row) => `${labels[row]}|`);

  visible.forEach(({ step, stepIdx }) => {
    if (stepIdx > 0 && stepIdx % measureTicks === 0) {
      for (let row = 0; row < count; row += 1) {
        lines[row] += '|';
      }
    }

    let colWidth = 2;
    for (let row = 0; row < count; row += 1) {
      const val = step.cells[row] || '';
      if (val.length + 1 > colWidth) colWidth = val.length + 1;
    }

    for (let row = 0; row < count; row += 1) {
      const val = step.cells[row] || '';
      const padded = val ? `${val}${'-'.repeat(Math.max(1, colWidth - val.length))}` : '-'.repeat(colWidth);
      lines[row] += `-${padded}`;
    }
  });

  for (let row = 0; row < count; row += 1) {
    lines[row] += '|';
  }

  const durationNotes = visible.flatMap(({ step, stepIdx }) => step.cells.flatMap((cell, row) => {
    if (!cell) return [];
    const ticks = step.durationTicks?.[row] ?? gridTicks;
    return [`${stepIdx + 1}:${row + 1}=1/${64 / Math.max(1, ticks)}`];
  }));
  const rhythm = `${timeSignature.numerator}/${timeSignature.denominator} · grade 1/${subdivision}`;
  return `${title} (${tuning.name} · ${bpm} BPM · ${rhythm})\n\n${lines.join('\n')}\n\nDurações: ${durationNotes.join(' · ') || '—'}`;
}
