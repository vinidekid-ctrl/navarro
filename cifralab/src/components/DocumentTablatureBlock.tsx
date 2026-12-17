import type { SavedTablature, TabInstrumentType, TabStep, TabSubdivision, TimeSignature } from '../types/music';
import { BASS_TUNINGS, GUITAR_TUNINGS, getTuningById } from '../theory/notes';
import { createEmptyTabSteps, getGridStepTicks, getMeasureTicks, normalizeTabCell } from '../theory/tablature';
import { translateTuningName } from '../i18n/musicLabels';

export type DocumentTabData = {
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

interface DocumentTablatureBlockProps {
  value: DocumentTabData;
  language: 'pt' | 'en';
  readOnly?: boolean;
  measureStart?: number;
  measureEnd?: number;
  showHeader?: boolean;
  showControls?: boolean;
  continued?: boolean;
  onChange: (value: DocumentTabData) => void;
}

export function createDocumentTabData(source?: SavedTablature | null): DocumentTabData {
  if (source) {
    return {
      title: source.title,
      instrument: source.instrument,
      tuning: source.tuning,
      stringCount: source.stringCount,
      bpm: source.bpm,
      timeSignature: source.timeSignature ?? { numerator: 4, denominator: 4 },
      subdivision: 32,
      steps: source.steps.map((step) => ({
        ...step,
        cells: [...step.cells],
        durationTicks: step.durationTicks ? [...step.durationTicks] : undefined,
      })),
      annotation: source.annotation ?? '',
    };
  }
  return {
    title: '',
    instrument: 'guitar',
    tuning: 'guitar-standard',
    stringCount: 6,
    bpm: 96,
    timeSignature: { numerator: 4, denominator: 4 },
    subdivision: 32,
    steps: createEmptyTabSteps(6, 64),
    annotation: '',
  };
}

export function DocumentTablatureBlock({
  value, language, readOnly = false, measureStart = 0, measureEnd,
  showHeader = true, showControls = true, continued = false, onChange,
}: DocumentTablatureBlockProps) {
  const isEn = language === 'en';
  const tuning = getTuningById(value.tuning);
  const measureTicks = getMeasureTicks(value.timeSignature ?? { numerator: 4, denominator: 4 });
  const gridTicks = getGridStepTicks(32);
  const measureCount = Math.max(1, Math.ceil(value.steps.length / measureTicks));
  const measures = Array.from({ length: measureCount }, (_, measureIndex) => {
    const start = measureIndex * measureTicks;
    const steps = value.steps
      .slice(start, start + measureTicks)
      .map((step, index) => ({ step, stepIdx: start + index }))
      .filter(({ step, stepIdx }) => (stepIdx - start) % gridTicks === 0 || step.cells.some(Boolean));
    return { measureIndex, steps };
  });
  const visibleMeasures = measures.filter(({ measureIndex }) =>
    measureIndex >= measureStart && (measureEnd === undefined || measureIndex < measureEnd));
  const labels = [...tuning.stringLabels].reverse();

  const patch = (next: Partial<DocumentTabData>) => onChange({ ...value, ...next });
  const updateCell = (stepIdx: number, rowIdx: number, raw: string) => {
    const cell = normalizeTabCell(raw);
    const steps = value.steps.map((step, index) => {
      if (index !== stepIdx) return step;
      const cells = [...step.cells];
      cells[rowIdx] = cell;
      const durationTicks = Array.from({ length: value.stringCount }, (_, row) => step.durationTicks?.[row] ?? 0);
      durationTicks[rowIdx] = cell ? gridTicks : 0;
      return { ...step, cells, durationTicks };
    });
    patch({ steps });
  };
  const changeInstrument = (instrument: TabInstrumentType) => {
    const preset = instrument === 'guitar' ? GUITAR_TUNINGS[0] : BASS_TUNINGS[0];
    const stringCount = preset.openMidi.length as 4 | 5 | 6;
    patch({
      instrument,
      tuning: preset.id,
      stringCount,
      steps: value.steps.map((step) => ({ ...step, cells: Array.from({ length: stringCount }, (_, index) => step.cells[index] ?? '') })),
    });
  };
  const addLine = () => {
    const next = [...value.steps, ...createEmptyTabSteps(value.stringCount, measureTicks)];
    patch({ steps: next.slice(0, 2048) });
  };
  const removeLine = () => {
    if (value.steps.length <= measureTicks) return;
    patch({ steps: value.steps.slice(0, -measureTicks) });
  };

  return (
    <section className="music-native-tab" aria-label={isEn ? 'Tablature' : 'Tablatura'}>
      {showHeader && <header className="flex flex-wrap items-center gap-2 mb-2">
        {readOnly ? (
          value.title.trim() && <strong className="text-sm">{value.title}</strong>
        ) : (
          <input
            value={value.title}
            onChange={(event) => patch({ title: event.target.value })}
            placeholder={isEn ? 'Tablature title (optional)' : 'Título da tablatura (opcional)'}
            aria-label={isEn ? 'Tablature title' : 'Título da tablatura'}
            className="min-w-0 flex-1 bg-transparent border-0 border-b border-[var(--studio-border)] py-1 text-sm font-semibold outline-none focus:border-[var(--studio-accent)]"
          />
        )}
        <span className="text-[10px] text-[var(--studio-muted)] font-mono">
          {translateTuningName(tuning.id, tuning.name, language)} · {value.bpm} BPM · {value.timeSignature.numerator}/{value.timeSignature.denominator}
        </span>
      </header>}

      {continued && <div className="music-tab-continuation-label">{isEn ? 'Continued' : 'Continuação'}</div>}
      <div className="music-tab-measures">
        {visibleMeasures.map(({ measureIndex, steps: measureSteps }) => (
          <section
            className="music-tab-measure"
            key={measureIndex}
            style={{ flexBasis: `${Math.max(1, measureSteps.length) * 19 + 28}px` }}
            aria-label={`${isEn ? 'Line' : 'Linha'} ${measureIndex + 1}`}
          >
            <div className="music-tab-measure-number">{measureIndex + 1}</div>
            <div className="music-tab-staff">
              {labels.map((label, rowIdx) => (
                <div key={`${label}-${rowIdx}`} className="music-tab-string-row">
                  <span className="music-tab-string-label">{label}</span>
                  <div className="music-tab-string-track">
                    {measureSteps.map(({ step, stepIdx }) => {
                      const cell = step.cells[rowIdx] ?? '';
                      const beatTicks = 64 / value.timeSignature.denominator;
                      const isBeat = (stepIdx - measureIndex * measureTicks) % beatTicks === 0;
                      return (
                        <div key={stepIdx} className={`music-tab-cell ${isBeat ? 'is-beat' : ''}`}>
                          <span className="music-tab-string-line" />
                          {readOnly ? (
                            <span className="music-tab-note">{cell || '—'}</span>
                          ) : (
                            <input
                              value={cell}
                              onChange={(event) => updateCell(stepIdx, rowIdx, event.target.value)}
                              aria-label={`${isEn ? 'String' : 'Corda'} ${label}, ${isEn ? 'position' : 'posição'} ${stepIdx + 1}`}
                              placeholder="·"
                              className="music-tab-note-input"
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>

      {!readOnly && showControls && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[10px] text-[var(--studio-muted)]">{isEn ? 'Edit the fret numbers directly on the strings.' : 'Edite os números das casas diretamente nas cordas.'}</span>
          <div className="flex items-center gap-2">
            <button type="button" onClick={removeLine} disabled={value.steps.length <= measureTicks} className="text-[11px] text-[var(--studio-muted)] disabled:opacity-30">{isEn ? '− Line' : '− Linha'}</button>
            <button type="button" onClick={addLine} disabled={value.steps.length >= 2048} className="text-[11px] font-medium text-[var(--studio-accent)] disabled:opacity-30">{isEn ? '+ Add line' : '+ Adicionar outra linha'}</button>
            <details className="relative">
              <summary className="cursor-pointer list-none text-[11px] text-[var(--studio-muted)] underline underline-offset-2">{isEn ? 'Settings' : 'Ajustes'}</summary>
              <div className="absolute right-0 z-20 mt-2 grid min-w-52 gap-2 rounded-lg border border-[var(--studio-border)] bg-[var(--studio-surface)] p-3 shadow-lg">
                <label className="grid gap-1 text-[11px]">{isEn ? 'Instrument' : 'Instrumento'}
                  <select value={value.instrument} onChange={(event) => changeInstrument(event.target.value as TabInstrumentType)} className="rounded border border-[var(--studio-border)] bg-[var(--studio-bg)] px-2 py-1.5 text-xs">
                    <option value="guitar">{isEn ? 'Guitar' : 'Guitarra'}</option>
                    <option value="bass">{isEn ? 'Bass' : 'Baixo'}</option>
                  </select>
                </label>
                <label className="grid gap-1 text-[11px]">{isEn ? 'Tuning' : 'Afinação'}
                  <select value={value.tuning} onChange={(event) => {
                    const preset = [...GUITAR_TUNINGS, ...BASS_TUNINGS].find((item) => item.id === event.target.value);
                    if (!preset) return;
                    const stringCount = preset.openMidi.length as 4 | 5 | 6;
                    patch({ tuning: preset.id, instrument: preset.instrument, stringCount, steps: value.steps.map((step) => ({ ...step, cells: Array.from({ length: stringCount }, (_, index) => step.cells[index] ?? '') })) });
                  }} className="rounded border border-[var(--studio-border)] bg-[var(--studio-bg)] px-2 py-1.5 text-xs">
                    {[...GUITAR_TUNINGS, ...BASS_TUNINGS].filter((item) => item.instrument === value.instrument).map((item) => <option key={item.id} value={item.id}>{translateTuningName(item.id, item.name, language)}</option>)}
                  </select>
                </label>
                <label className="grid gap-1 text-[11px]">{isEn ? 'Tempo (BPM)' : 'Andamento (BPM)'}
                  <input type="number" min="30" max="260" value={value.bpm} onChange={(event) => patch({ bpm: Math.max(30, Math.min(260, Number(event.target.value) || 96)) })} className="rounded border border-[var(--studio-border)] bg-[var(--studio-bg)] px-2 py-1.5 text-xs" />
                </label>
                <label className="grid gap-1 text-[11px]">{isEn ? 'Time signature' : 'Compasso'}
                  <select value={`${value.timeSignature.numerator}/${value.timeSignature.denominator}`} onChange={(event) => {
                    const [numerator, denominator] = event.target.value.split('/').map(Number);
                    const timeSignature = { numerator, denominator: denominator as TimeSignature['denominator'] };
                    const ticks = getMeasureTicks(timeSignature);
                    const measures = Math.max(1, Math.ceil(value.steps.length / ticks));
                    patch({ timeSignature, steps: Array.from({ length: Math.min(2048, measures * ticks) }, (_, index) => value.steps[index] ?? { cells: Array.from({ length: value.stringCount }, () => '') }) });
                  }} className="rounded border border-[var(--studio-border)] bg-[var(--studio-bg)] px-2 py-1.5 text-xs">
                    {['2/4', '3/4', '4/4', '5/4', '6/8', '7/8', '12/8'].map((item) => <option key={item}>{item}</option>)}
                  </select>
                </label>
              </div>
            </details>
          </div>
        </div>
      )}
    </section>
  );
}
