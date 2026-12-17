import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, Play, Square, Volume2 } from 'lucide-react';
import {
  CIRCLE_OF_FIFTHS,
  CIRCLE_PROGRESSIONS,
  type CircleProgressionPreset,
} from '../theory/circleOfFifths';
import type { DiatonicChordInfo, InstrumentType } from '../types/music';
import type { LanguageCode, TranslationBundle } from '../i18n/translations';
import { translateCircleLabel, translateCircleProgressionDescription } from '../i18n/musicLabels';
import { audioEngine } from '../audio/synth';
import { ChordDiagramMini } from './ChordDiagramMini';

interface CircleOfFifthsViewProps {
  t: TranslationBundle;
  language: LanguageCode;
  onLoadInStudio: (payload: {
    instrument: InstrumentType;
    frets?: number[];
    midiNotes: number[];
  }) => void;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeRingSlice(
  cx: number,
  cy: number,
  rInner: number,
  rOuter: number,
  startAngle: number,
  endAngle: number
) {
  const outerStart = polarToCartesian(cx, cy, rOuter, endAngle);
  const outerEnd = polarToCartesian(cx, cy, rOuter, startAngle);
  const innerStart = polarToCartesian(cx, cy, rInner, endAngle);
  const innerEnd = polarToCartesian(cx, cy, rInner, startAngle);
  const largeArc = endAngle - startAngle <= 180 ? '0' : '1';

  return [
    'M', outerStart.x, outerStart.y,
    'A', rOuter, rOuter, 0, largeArc, 0, outerEnd.x, outerEnd.y,
    'L', innerEnd.x, innerEnd.y,
    'A', rInner, rInner, 0, largeArc, 1, innerStart.x, innerStart.y,
    'Z',
  ].join(' ');
}

export function CircleOfFifthsView({ t, language, onLoadInStudio }: CircleOfFifthsViewProps) {
  const [selectedKeyId, setSelectedKeyId] = useState('C');
  const [selectedMode, setSelectedMode] = useState<'major' | 'minor'>('major');
  const [previewInstrument, setPreviewInstrument] = useState<InstrumentType>('guitar');
  const [activeProgId, setActiveProgId] = useState<string | null>(null);
  const [activeChordDegree, setActiveChordDegree] = useState<string | null>(null);
  const [harmonicFieldOpen, setHarmonicFieldOpen] = useState(false);
  const [progressionsOpen, setProgressionsOpen] = useState(false);
  const progTimerRef = useRef<number | null>(null);

  const selectedKey =
    CIRCLE_OF_FIFTHS.find((k) => k.id === selectedKeyId) ?? CIRCLE_OF_FIFTHS[0];

  const stopProgression = () => {
    if (progTimerRef.current !== null) {
      window.clearInterval(progTimerRef.current);
      progTimerRef.current = null;
    }
    setActiveProgId(null);
    setActiveChordDegree(null);
  };

  useEffect(() => {
    return () => {
      if (progTimerRef.current !== null) {
        window.clearInterval(progTimerRef.current);
      }
    };
  }, []);

  const handleSelectMajorSlice = (keyId: string) => {
    stopProgression();
    setSelectedKeyId(keyId);
    setSelectedMode('major');
    const found = CIRCLE_OF_FIFTHS.find((k) => k.id === keyId);
    if (found) {
      audioEngine.playChord(found.majorMidi, previewInstrument);
    }
  };

  const handleSelectMinorSlice = (keyId: string) => {
    stopProgression();
    setSelectedKeyId(keyId);
    setSelectedMode('minor');
    const found = CIRCLE_OF_FIFTHS.find((k) => k.id === keyId);
    if (found) {
      audioEngine.playChord(found.minorMidi, previewInstrument);
    }
  };

  const handlePlayProgression = (preset: CircleProgressionPreset) => {
    if (activeProgId === preset.id) {
      stopProgression();
      return;
    }
    stopProgression();
    setActiveProgId(preset.id);

    const sequence = preset.degrees
      .map((deg) => selectedKey.diatonicChords.find((c) => c.degree === deg))
      .filter((c): c is DiatonicChordInfo => Boolean(c));

    if (sequence.length === 0) return;

    let step = 0;
    const triggerStep = () => {
      const chord = sequence[step % sequence.length];
      setActiveChordDegree(chord.degree);
      audioEngine.playChord(chord.midiNotes, previewInstrument);
      step += 1;
      if (step > sequence.length) {
        stopProgression();
      }
    };

    triggerStep();
    progTimerRef.current = window.setInterval(triggerStep, 1150);
  };

  return (
    <div className="space-y-6">
      {/* Header Toolbar */}
      <div className="studio-card p-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-[var(--studio-text)]">
            {t.circle.title}
          </h2>
          <p className="text-xs text-[var(--studio-muted)] mt-0.5">
            {t.circle.subtitle}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-[var(--studio-muted)]">{t.circle.audioTimbre}</span>
          <div className="inline-flex items-center p-1 bg-[var(--studio-subtle)] border border-[var(--studio-border)] rounded-lg">
            {(
              [
                { id: 'guitar', label: t.controls.guitar },
                { id: 'bass', label: t.controls.bass },
                { id: 'piano', label: t.controls.piano },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setPreviewInstrument(item.id)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  previewInstrument === item.id
                    ? 'bg-[var(--studio-surface)] text-[var(--studio-text)] shadow-xs'
                    : 'text-[var(--studio-muted)] hover:text-[var(--studio-text)]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Split: SVG Wheel + Diatonic Explorer */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: SVG Circle of Fifths */}
        <div className="lg:col-span-5 studio-card p-5 flex flex-col items-center">
          <svg
            viewBox="0 0 420 420"
            className="w-full max-w-[390px] h-auto select-none"
            role="img"
            aria-label={t.circle.title}
          >
            {CIRCLE_OF_FIFTHS.map((item, idx) => {
              const startAngle = idx * 30 - 15;
              const endAngle = idx * 30 + 15;
              const midAngle = idx * 30;
              const isSelectedKey = item.id === selectedKey.id;
              const isSelectedMajor = isSelectedKey && selectedMode === 'major';
              const isSelectedMinor = isSelectedKey && selectedMode === 'minor';

              const majorLabelPos = polarToCartesian(210, 210, 158, midAngle);
              const minorLabelPos = polarToCartesian(210, 210, 102, midAngle);

              return (
                <g key={item.id}>
                  <path
                    d={describeRingSlice(210, 210, 126, 194, startAngle, endAngle)}
                    fill={
                      isSelectedMajor
                        ? 'var(--studio-accent)'
                        : isSelectedKey
                        ? 'var(--studio-accent-soft)'
                        : 'var(--studio-surface)'
                    }
                    stroke="var(--studio-border)"
                    strokeWidth={1.2}
                    className={`cursor-pointer focus:outline-none ${
                      isSelectedMajor ? '' : 'hover:opacity-85'
                    }`}
                    role="button"
                    tabIndex={0}
                    aria-label={`${t.circle.listenMajor} ${translateCircleLabel(item.majorNamePt, language)} (${item.majorSymbol})`}
                    onClick={() => handleSelectMajorSlice(item.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleSelectMajorSlice(item.id);
                      }
                    }}
                  />
                  <text
                    x={majorLabelPos.x}
                    y={majorLabelPos.y + 5}
                    textAnchor="middle"
                    className="pointer-events-none font-display font-bold"
                    fontSize={item.majorSymbol.length > 4 ? 11.5 : 15}
                    fill={isSelectedMajor ? '#FFFFFF' : 'var(--studio-text)'}
                  >
                    {item.majorSymbol}
                  </text>

                  <path
                    d={describeRingSlice(210, 210, 72, 126, startAngle, endAngle)}
                    fill={
                      isSelectedMinor
                        ? 'var(--studio-accent)'
                        : isSelectedKey
                        ? 'var(--studio-subtle)'
                        : 'var(--studio-subtle)'
                    }
                    stroke="var(--studio-border)"
                    strokeWidth={1.2}
                    className={`cursor-pointer focus:outline-none ${
                      isSelectedMinor ? '' : 'hover:opacity-80'
                    }`}
                    role="button"
                    tabIndex={0}
                    aria-label={`${t.circle.listenMinor} ${translateCircleLabel(item.minorNamePt, language)} (${item.minorSymbol})`}
                    onClick={() => handleSelectMinorSlice(item.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleSelectMinorSlice(item.id);
                      }
                    }}
                  />
                  <text
                    x={minorLabelPos.x}
                    y={minorLabelPos.y + 4}
                    textAnchor="middle"
                    className="pointer-events-none font-mono font-semibold"
                    fontSize={item.minorSymbol.length > 4 ? 9.5 : 12}
                    fill={isSelectedMinor ? '#FFFFFF' : 'var(--studio-text)'}
                  >
                    {item.minorSymbol}
                  </text>
                </g>
              );
            })}

            <circle
              cx={210}
              cy={210}
              r={68}
              fill="var(--studio-surface)"
              stroke="var(--studio-border)"
              strokeWidth={1.5}
            />
            <text
              x={210}
              y={198}
              textAnchor="middle"
              className="font-display font-bold"
              fontSize={22}
              fill="var(--studio-text)"
            >
              {selectedMode === 'major' ? selectedKey.majorSymbol : selectedKey.minorSymbol}
            </text>
            <text
              x={210}
              y={218}
              textAnchor="middle"
              fontSize={11}
              fill="var(--studio-muted)"
            >
              {translateCircleLabel(selectedMode === 'major' ? selectedKey.majorNamePt : selectedKey.minorNamePt, language)}
            </text>
            <text
              x={210}
              y={236}
              textAnchor="middle"
              fontSize={10}
              className="font-mono"
              fill="var(--studio-muted)"
            >
              {selectedKey.accidentalsCount === 0
                ? t.circle.accidentsNone
                : `${selectedKey.accidentalsCount} ${
                    selectedKey.accidentalsType === 'sharp'
                      ? t.circle.sharpsUnit
                      : t.circle.flatsUnit
                  }`}
            </text>
          </svg>

          <div className="w-full pt-4 mt-4 border-t border-[var(--studio-border)] flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => handleSelectMajorSlice(selectedKey.id)}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium studio-btn-accent rounded-lg transition-colors"
            >
              <Volume2 className="w-3.5 h-3.5" />
              {t.circle.listenMajor} {selectedKey.majorSymbol}
            </button>
            <button
              type="button"
              onClick={() => handleSelectMinorSlice(selectedKey.id)}
              style={{ backgroundColor: 'var(--studio-accent)' }}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-white rounded-lg hover:opacity-90 transition-opacity"
            >
              <Volume2 className="w-3.5 h-3.5" />
              {t.circle.listenMinor} {selectedKey.minorSymbol}
            </button>
          </div>
        </div>

        {/* Right: Diatonic Chords + Progressions */}
        <div className="lg:col-span-7 space-y-6">
          <section className="studio-card p-5">
            <button
              type="button"
              aria-expanded={harmonicFieldOpen}
              onClick={() => setHarmonicFieldOpen((open) => !open)}
              className="w-full flex items-center justify-between gap-3 text-left"
            >
              <span>
                <span className="block text-base font-semibold text-[var(--studio-text)]">
                  {t.circle.harmonicField} {translateCircleLabel(selectedKey.majorNamePt, language)}
                </span>
                <span className="block text-xs text-[var(--studio-muted)] mt-0.5">
                  {t.circle.keySignature}: {translateCircleLabel(selectedKey.signatureLabel, language)} · {t.circle.relativeMinor}:{' '}
                  {selectedKey.minorSymbol}
                </span>
              </span>
              {harmonicFieldOpen ? <ChevronDown className="w-4 h-4 shrink-0" /> : <ChevronRight className="w-4 h-4 shrink-0" />}
            </button>

            {harmonicFieldOpen && <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
              {selectedKey.diatonicChords.map((dc) => {
                const isPlayingNow = activeChordDegree === dc.degree;
                const frets =
                  previewInstrument === 'guitar'
                    ? dc.guitarFrets
                    : previewInstrument === 'bass'
                    ? dc.bassFrets
                    : [];

                return (
                  <div
                    key={dc.degree}
                    style={
                      isPlayingNow
                        ? {
                            borderColor: 'var(--studio-accent)',
                            backgroundColor: 'var(--studio-accent-soft)',
                          }
                        : undefined
                    }
                    className={`border rounded-lg p-3 transition-colors flex flex-col justify-between gap-2.5 ${
                      isPlayingNow
                        ? ''
                        : 'border-[var(--studio-border)] bg-[var(--studio-subtle)]/55'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-mono font-semibold text-[var(--studio-accent)]">
                          {t.circle.degreePrefix} {dc.degree}
                        </span>
                        <h4 className="text-lg font-bold font-display text-[var(--studio-text)]">
                          {dc.symbol}
                        </h4>
                        <p className="text-[11px] text-[var(--studio-muted)]">{translateCircleLabel(dc.functionPt, language)}</p>
                      </div>
                      <ChordDiagramMini
                        instrument={previewInstrument}
                        frets={frets}
                        midiNotes={dc.midiNotes}
                        compact
                        language={language}
                      />
                    </div>

                    <div className="flex items-center gap-1.5 pt-1 border-t border-[var(--studio-border)]">
                      <button
                        type="button"
                        onClick={() => audioEngine.playChord(dc.midiNotes, previewInstrument)}
                        aria-label={`${t.circle.listenMajor} ${dc.symbol}`}
                        className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-[var(--studio-surface)] border border-[var(--studio-border)] text-[var(--studio-text)] rounded-md hover:bg-[var(--studio-subtle)] transition-colors"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        {t.library.listen}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onLoadInStudio({
                            instrument: previewInstrument,
                            frets,
                            midiNotes: dc.midiNotes,
                          })
                        }
                        className="px-2.5 py-1.5 text-xs font-medium text-[var(--studio-accent)] hover:bg-[var(--studio-subtle)] rounded-md transition-colors whitespace-nowrap"
                      >
                        {t.circle.openInStudio}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>}
          </section>

          <section className="studio-card p-5">
            <button
              type="button"
              aria-expanded={progressionsOpen}
              onClick={() => setProgressionsOpen((open) => !open)}
              className="w-full flex items-center justify-between gap-3 text-left"
            >
              <span>
                <span className="block text-base font-semibold text-[var(--studio-text)] mb-1">
                  {t.circle.progressionsTitle}
                </span>
                <span className="block text-xs text-[var(--studio-muted)]">
                  {t.circle.progressionsSubtitle}
                </span>
              </span>
              {progressionsOpen ? <ChevronDown className="w-4 h-4 shrink-0" /> : <ChevronRight className="w-4 h-4 shrink-0" />}
            </button>

            {progressionsOpen && <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {CIRCLE_PROGRESSIONS.map((preset) => {
                const isRunning = activeProgId === preset.id;
                const chordSymbols = preset.degrees
                  .map(
                    (deg) =>
                      selectedKey.diatonicChords.find((c) => c.degree === deg)?.symbol ?? deg
                  )
                  .join(' → ');

                return (
                  <div
                    key={preset.id}
                    style={
                      isRunning
                        ? {
                            borderColor: 'var(--studio-accent)',
                            backgroundColor: 'var(--studio-accent-soft)',
                          }
                        : undefined
                    }
                    className={`border rounded-lg p-3.5 flex items-center justify-between gap-3 ${
                      isRunning
                        ? ''
                        : 'border-[var(--studio-border)] bg-[var(--studio-subtle)]/55'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-mono font-semibold text-[var(--studio-text)]">
                        {preset.label}
                      </div>
                      <div className="text-sm font-display font-semibold text-[var(--studio-accent)] truncate mt-0.5">
                        {chordSymbols}
                      </div>
                      <p className="text-[11px] text-[var(--studio-muted)] mt-0.5">
                        {translateCircleProgressionDescription(preset.descriptionPt, language)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handlePlayProgression(preset)}
                      className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg transition-colors shrink-0 ${
                        isRunning
                          ? 'bg-[var(--studio-accent)] text-white'
                          : 'bg-[var(--studio-surface)] border border-[var(--studio-border)] text-[var(--studio-text)] hover:bg-[var(--studio-subtle)]'
                      }`}
                    >
                      {isRunning ? (
                        <Square className="w-3.5 h-3.5" />
                      ) : (
                        <Play className="w-3.5 h-3.5" />
                      )}
                      {isRunning ? t.circle.stop : t.library.listen}
                    </button>
                  </div>
                );
              })}
            </div>}
          </section>
        </div>
      </div>
    </div>
  );
}
