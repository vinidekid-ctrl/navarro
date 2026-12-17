import { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Play, Plus, RotateCcw, Sparkles, Volume2 } from 'lucide-react';
import type {
  ChordSuggestion,
  InstrumentType,
} from '../types/music';
import type { LanguageCode, TranslationBundle } from '../i18n/translations';
import { translateChordFunction, translateChordQuality, translateChordReason, translateTuningName } from '../i18n/musicLabels';
import {
  BASS_TUNINGS,
  GUITAR_TUNINGS,
  fretsToMidi,
  getTuningById,
  midiToNoteName,
  midiToPitchClass,
} from '../theory/notes';
import { identifyChords, suggestNextChords } from '../theory/chordIdentifier';
import { audioEngine } from '../audio/synth';
import { FretboardInteractive } from './FretboardInteractive';
import { PianoInteractive } from './PianoInteractive';

interface IdentifierWorkspaceProps {
  t: TranslationBundle;
  language: LanguageCode;
  instrument: InstrumentType;
  onChangeInstrument: (inst: InstrumentType) => void;
  guitarTuningId: string;
  onChangeGuitarTuning: (id: string) => void;
  bassTuningId: string;
  onChangeBassTuning: (id: string) => void;
  guitarFrets: number[];
  onChangeGuitarFrets: (frets: number[]) => void;
  bassFrets: number[];
  onChangeBassFrets: (frets: number[]) => void;
  pianoMidi: number[];
  onChangePianoMidi: (midi: number[]) => void;
  onInsertChord?: (symbol: string) => void;
}

export function IdentifierWorkspace({
  t,
  language,
  instrument,
  onChangeInstrument,
  guitarTuningId,
  onChangeGuitarTuning,
  bassTuningId,
  onChangeBassTuning,
  guitarFrets,
  onChangeGuitarFrets,
  bassFrets,
  onChangeBassFrets,
  pianoMidi,
  onChangePianoMidi,
  onInsertChord,
}: IdentifierWorkspaceProps) {
  const [pianoOctave, setPianoOctave] = useState(3);
  const [selectedMatchIdx, setSelectedMatchIdx] = useState(0);
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);

  const activeTuning = useMemo(() => {
    if (instrument === 'guitar') return getTuningById(guitarTuningId);
    if (instrument === 'bass') return getTuningById(bassTuningId);
    return null;
  }, [instrument, guitarTuningId, bassTuningId]);

  const activeFrets = instrument === 'guitar' ? guitarFrets : instrument === 'bass' ? bassFrets : [];

  const activeMidi = useMemo(() => {
    if (instrument === 'piano') {
      return [...pianoMidi].sort((a, b) => a - b);
    }
    if (!activeTuning) return [];
    return fretsToMidi(activeTuning.openMidi, activeFrets);
  }, [instrument, pianoMidi, activeTuning, activeFrets]);

  const matches = useMemo(() => identifyChords(activeMidi), [activeMidi]);
  const primaryMatch = matches[selectedMatchIdx] ?? matches[0] ?? null;
  const suggestions = useMemo(() => suggestNextChords(primaryMatch), [primaryMatch]);

  const activeNoteLabels = useMemo(
    () => activeMidi.map((m) => midiToNoteName(m)),
    [activeMidi]
  );

  const handleSetFret = (stringIndex: number, fret: number) => {
    setSelectedMatchIdx(0);
    if (instrument === 'guitar') {
      const next = [...guitarFrets];
      next[stringIndex] = fret;
      onChangeGuitarFrets(next);
    } else if (instrument === 'bass') {
      const next = [...bassFrets];
      next[stringIndex] = fret;
      onChangeBassFrets(next);
    }
  };

  const handleTogglePianoKey = (midi: number) => {
    setSelectedMatchIdx(0);
    const exists = pianoMidi.includes(midi);
    if (exists) {
      onChangePianoMidi(pianoMidi.filter((m) => m !== midi));
    } else {
      audioEngine.playSingleNote(midi, 'piano', 0, 1.1);
      onChangePianoMidi([...pianoMidi, midi].sort((a, b) => a - b));
    }
  };

  const handleClear = () => {
    setSelectedMatchIdx(0);
    if (instrument === 'guitar') {
      onChangeGuitarFrets(Array.from({ length: activeTuning?.openMidi.length ?? 6 }, () => -1));
    } else if (instrument === 'bass') {
      onChangeBassFrets(Array.from({ length: activeTuning?.openMidi.length ?? 4 }, () => -1));
    } else {
      onChangePianoMidi([]);
    }
  };

  const handleApplySuggestion = (suggestion: ChordSuggestion) => {
    setSelectedMatchIdx(0);
    audioEngine.playChord(suggestion.midiNotes, instrument);

    if (instrument === 'piano') {
      onChangePianoMidi(suggestion.midiNotes);
      return;
    }

    if (activeTuning) {
      const targetPcs = suggestion.midiNotes.map((m) => midiToPitchClass(m));
      const rootPc = targetPcs[0];
      const stringCount = activeTuning.openMidi.length;
      const nextFrets = Array.from({ length: stringCount }, () => -1);

      const bassCandidateIdx = ((rootPc - midiToPitchClass(activeTuning.openMidi[0]) + 12) % 12) <= 6 ? 0 : 1;
      const rootFret = (rootPc - midiToPitchClass(activeTuning.openMidi[bassCandidateIdx]) + 12) % 12;
      nextFrets[bassCandidateIdx] = rootFret;

      const anchor = rootFret === 0 ? 2 : rootFret;
      for (let s = bassCandidateIdx + 1; s < stringCount; s += 1) {
        const openPc = midiToPitchClass(activeTuning.openMidi[s]);
        let bestFret = -1;
        let bestDist = 99;
        for (const pc of targetPcs) {
          for (let f = 0; f <= 12; f += 1) {
            if ((openPc + f) % 12 === pc) {
              const dist = Math.abs(f - anchor);
              if (dist <= 3 && dist < bestDist) {
                bestDist = dist;
                bestFret = f;
              }
            }
          }
        }
        nextFrets[s] = bestFret;
      }

      if (instrument === 'guitar') onChangeGuitarFrets(nextFrets);
      else onChangeBassFrets(nextFrets);
    }
  };

  const handleChangeBassTuningLocal = (nextTuningId: string) => {
    onChangeBassTuning(nextTuningId);
    const preset = getTuningById(nextTuningId);
    if (preset.openMidi.length !== bassFrets.length) {
      onChangeBassFrets(
        preset.openMidi.length === 5 ? [-1, 0, 2, 2, 0] : [0, 2, 2, 0]
      );
    }
  };

  return (
    <div className="space-y-4">
      {/* Workspace Toolbar */}
      <div className="studio-card px-3 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div
            role="group"
            aria-label={language === 'en' ? 'Select instrument' : 'Selecionar instrumento'}
            className="inline-flex items-center p-1 bg-[var(--studio-subtle)] border border-[var(--studio-border)] rounded-lg"
          >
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
                onClick={() => {
                  setSelectedMatchIdx(0);
                  onChangeInstrument(item.id);
                }}
                className={`px-3.5 py-1.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  instrument === item.id
                    ? 'bg-[var(--studio-surface)] text-[var(--studio-text)] shadow-xs border border-[var(--studio-border)]'
                    : 'text-[var(--studio-muted)] hover:text-[var(--studio-text)]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {instrument === 'guitar' && (
            <div className="flex items-center gap-2">
              <label htmlFor="guitar-tuning-select" className="text-xs font-medium text-[var(--studio-muted)]">
                {t.controls.tuning}
              </label>
              <select
                id="guitar-tuning-select"
                value={guitarTuningId}
                onChange={(e) => onChangeGuitarTuning(e.target.value)}
                className="px-3 py-1.5 text-xs font-medium bg-[var(--studio-subtle)] border border-[var(--studio-border)] rounded-lg text-[var(--studio-text)] focus:outline-none focus:border-[var(--studio-accent)]"
              >
                {GUITAR_TUNINGS.map((tPreset) => (
                  <option key={tPreset.id} value={tPreset.id}>
                    {translateTuningName(tPreset.id, tPreset.name, language)}
                  </option>
                ))}
              </select>
            </div>
          )}

          {instrument === 'bass' && (
            <div className="flex items-center gap-2">
              <label htmlFor="bass-tuning-select" className="text-xs font-medium text-[var(--studio-muted)]">
                {t.controls.tuning}
              </label>
              <select
                id="bass-tuning-select"
                value={bassTuningId}
                onChange={(e) => handleChangeBassTuningLocal(e.target.value)}
                className="px-3 py-1.5 text-xs font-medium bg-[var(--studio-subtle)] border border-[var(--studio-border)] rounded-lg text-[var(--studio-text)] focus:outline-none focus:border-[var(--studio-accent)]"
              >
                {BASS_TUNINGS.map((tPreset) => (
                  <option key={tPreset.id} value={tPreset.id}>
                    {tPreset.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={activeMidi.length === 0}
            onClick={() => audioEngine.playChord(activeMidi, instrument, { strum: true })}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium studio-btn-accent rounded-lg hover:opacity-90 disabled:opacity-40 transition-opacity whitespace-nowrap shrink-0"
          >
            <Volume2 className="w-3.5 h-3.5" />
            {t.controls.playChord}
          </button>
          <button
            type="button"
            disabled={activeMidi.length === 0}
            onClick={() => audioEngine.playChord(activeMidi, instrument, { arpeggiate: true })}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[var(--studio-subtle)] text-[var(--studio-text)] border border-[var(--studio-border)] rounded-lg hover:opacity-90 disabled:opacity-40 transition-opacity whitespace-nowrap shrink-0"
          >
            <Play className="w-3.5 h-3.5" />
            {t.controls.arpeggiate}
          </button>
          <button
            type="button"
            onClick={handleClear}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[var(--studio-muted)] border border-[var(--studio-border)] rounded-lg hover:bg-[var(--studio-subtle)] transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {t.controls.clear}
          </button>
        </div>
      </div>

      {/* Interactive Instrument Surface */}
      {instrument === 'piano' ? (
        <PianoInteractive
          selectedMidi={pianoMidi}
          baseOctave={pianoOctave}
          t={t}
          language={language}
          onChangeOctave={setPianoOctave}
          onToggleMidi={handleTogglePianoKey}
        />
      ) : activeTuning ? (
        <FretboardInteractive
          tuning={activeTuning}
          frets={activeFrets}
          t={t}
          language={language}
          onSetStringFret={handleSetFret}
          onPlaySingleMidi={(midi) => audioEngine.playSingleNote(midi, instrument)}
        />
      ) : null}

      {/* Identification Result & Harmonic Suggestions Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: Chord Identity + Cozy Fox Tip */}
        <div className="lg:col-span-5 space-y-3">
          <section
            aria-label={t.identifier.detectedChord}
            className="studio-card p-4 space-y-3"
          >
            <div className="flex items-start justify-between gap-4 border-b border-[var(--studio-border)] pb-4">
              <div>
                <p className="text-xs font-medium text-[var(--studio-muted)]">
                  {t.identifier.detectedChord}
                </p>
                <h2
                  data-testid="identified-chord-symbol"
                  className="text-4xl font-bold tracking-tight text-[var(--studio-text)] mt-1 font-display"
                >
                  {primaryMatch ? primaryMatch.symbol : '—'}
                </h2>
                {primaryMatch && onInsertChord && <button type="button" onClick={() => onInsertChord(primaryMatch.symbol)} className="inline-flex items-center gap-1.5 mt-2 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-[var(--studio-accent-soft)] text-[var(--studio-accent)] border border-[var(--studio-accent-border)]"><Plus className="w-3.5 h-3.5" />{language === 'en' ? 'Insert in document' : 'Inserir no documento'}</button>}
                <p className="text-sm text-[var(--studio-muted)] mt-1">
                  {primaryMatch ? translateChordQuality(primaryMatch.qualityNamePt, language) : t.identifier.emptyPrompt}
                </p>
              </div>
              {primaryMatch && (
                <div className="text-right font-mono text-xs text-[var(--studio-muted)] tabular-nums">
                  <div>
                    {t.identifier.bassLabel}: {primaryMatch.bassNote}
                  </div>
                  <div>
                    {activeMidi.length} {t.identifier.notesCount}
                  </div>
                </div>
              )}
            </div>

            {primaryMatch ? (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <span className="block text-xs text-[var(--studio-muted)] mb-1">
                      {t.identifier.activeNotes}
                    </span>
                    <span className="font-mono text-[var(--studio-text)] font-medium">
                      {activeNoteLabels.join(' · ')}
                    </span>
                  </div>
                  <div>
                    <span className="block text-xs text-[var(--studio-muted)] mb-1">
                      {t.identifier.intervals}
                    </span>
                    <span className="font-mono text-[var(--studio-accent)] font-medium">
                      {primaryMatch.intervals.join(' – ')}
                    </span>
                  </div>
                </div>

                {matches.length > 1 && (
                  <div className="pt-3 border-t border-[var(--studio-border)]">
                    <p className="text-xs text-[var(--studio-muted)] mb-2">
                      {t.identifier.alternatives}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {matches.slice(0, 5).map((alt, idx) => (
                        <button
                          key={alt.symbol}
                          type="button"
                          onClick={() => setSelectedMatchIdx(idx)}
                          className={`px-2.5 py-1 text-xs font-mono rounded-md border transition-colors ${
                            idx === selectedMatchIdx
                              ? 'bg-[var(--studio-accent)] text-white border-[var(--studio-accent)]'
                              : 'bg-[var(--studio-subtle)] text-[var(--studio-text)] border-[var(--studio-border)] hover:opacity-80'
                          }`}
                        >
                          {alt.symbol}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="py-4 text-xs text-[var(--studio-muted)]">{t.identifier.hintEmpty}</div>
            )}
          </section>

        </div>

        {/* Right: Chord Progression Suggestions */}
        <section
          aria-label={t.identifier.suggestionsTitle}
          className="lg:col-span-7 studio-card p-4"
        >
          <button
            type="button"
            aria-expanded={suggestionsOpen}
            onClick={() => setSuggestionsOpen((open) => !open)}
            className="w-full flex items-center justify-between gap-3 text-left"
          >
            <span className="min-w-0">
              <span className="text-base font-semibold text-[var(--studio-text)] flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[var(--studio-accent)]" />
                {t.identifier.suggestionsTitle}
              </span>
              <span className="block text-xs text-[var(--studio-muted)] mt-0.5">
                {primaryMatch
                  ? t.identifier.suggestionsBasedOn.replace('{symbol}', primaryMatch.symbol)
                  : t.identifier.suggestionsDefault}
              </span>
            </span>
            {suggestionsOpen ? <ChevronDown className="w-4 h-4 shrink-0" /> : <ChevronRight className="w-4 h-4 shrink-0" />}
          </button>

          {suggestionsOpen && <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {suggestions.map((sug) => (
              <div
                key={sug.symbol}
                className="border border-[var(--studio-border)] rounded-lg p-3.5 flex flex-col justify-between gap-2.5 bg-[var(--studio-subtle)]/55"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-baseline gap-2">
                      <span className="text-lg font-bold font-display text-[var(--studio-text)]">
                        {sug.symbol}
                      </span>
                      <span className="text-xs text-[var(--studio-muted)]">
                        {translateChordQuality(sug.qualityNamePt, language)}
                      </span>
                    </div>
                    <p
                      className="text-[11px] font-mono mt-0.5"
                      style={{ color: 'var(--studio-secondary)' }}
                    >
                      {translateChordFunction(sug.functionLabel, language)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => audioEngine.playChord(sug.midiNotes, instrument)}
                      aria-label={`${t.identifier.listenSuggested} ${sug.symbol}`}
                      className="p-1.5 rounded-md text-[var(--studio-muted)] hover:bg-[var(--studio-subtle)] hover:text-[var(--studio-text)] transition-colors"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleApplySuggestion(sug)}
                      className="px-2.5 py-1 text-xs font-medium bg-[var(--studio-surface)] border border-[var(--studio-border)] text-[var(--studio-text)] rounded-md hover:bg-[var(--studio-subtle)] transition-colors whitespace-nowrap"
                    >
                      {t.identifier.apply}
                    </button>
                  </div>
                </div>
                <p className="text-xs text-[var(--studio-muted)] leading-relaxed">{translateChordReason(sug.reasonPt, language)}</p>
              </div>
            ))}
          </div>}
        </section>
      </div>
    </div>
  );
}
