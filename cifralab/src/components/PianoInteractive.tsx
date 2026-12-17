import type { LanguageCode, TranslationBundle } from '../i18n/translations';
import { midiToNoteName, midiToPitchClass } from '../theory/notes';

interface PianoInteractiveProps {
  selectedMidi: number[];
  baseOctave: number;
  t: TranslationBundle;
  language: LanguageCode;
  onChangeOctave: (nextOctave: number) => void;
  onToggleMidi: (midi: number) => void;
}

const WHITE_OFFSETS = [0, 2, 4, 5, 7, 9, 11];
const BLACK_OFFSETS = new Set([1, 3, 6, 8, 10]);

export function PianoInteractive({
  selectedMidi,
  baseOctave,
  t,
  language,
  onChangeOctave,
  onToggleMidi,
}: PianoInteractiveProps) {
  const startMidi = (baseOctave + 1) * 12;
  const keyCount = 29;
  const selectedSet = new Set(selectedMidi);

  const whiteKeys: number[] = [];
  const allKeys: number[] = [];
  for (let i = 0; i < keyCount; i += 1) {
    const midi = startMidi + i;
    allKeys.push(midi);
    if (WHITE_OFFSETS.includes(midiToPitchClass(midi))) {
      whiteKeys.push(midi);
    }
  }

  return (
    <div className="studio-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <p className="text-xs text-[var(--studio-muted)]">{t.identifier.pianoHelp}</p>
        <div className="flex items-center gap-2">
          <span className="text-xs text-[var(--studio-muted)]">{t.identifier.startOctave}</span>
          <div className="inline-flex items-center border border-[var(--studio-border)] rounded-lg bg-[var(--studio-subtle)] p-0.5">
            {[2, 3, 4].map((oct) => (
              <button
                key={oct}
                type="button"
                onClick={() => onChangeOctave(oct)}
                className={`px-2.5 py-1 text-xs font-mono rounded-md transition-colors ${
                  baseOctave === oct
                    ? 'bg-[var(--studio-surface)] text-[var(--studio-text)] font-semibold shadow-xs'
                    : 'text-[var(--studio-muted)] hover:text-[var(--studio-text)]'
                }`}
              >
                C{oct}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="overflow-x-auto studio-scroll pb-2">
        <div className="relative h-48 min-w-[680px] select-none bg-[#121417] p-1.5 rounded-lg">
          <div className="flex h-full gap-0.5">
            {whiteKeys.map((midi) => {
              const isSelected = selectedSet.has(midi);
              const noteLabel = midiToNoteName(midi);
              return (
                <button
                  key={midi}
                  type="button"
                  onClick={() => onToggleMidi(midi)}
                  aria-label={language === 'en' ? `Key ${noteLabel}` : `Tecla ${noteLabel}`}
                  aria-pressed={isSelected}
                  className={`flex-1 h-full rounded-b-md border transition-colors flex flex-col justify-end items-center pb-2.5 text-[11px] font-mono ${
                    isSelected
                      ? 'bg-[var(--studio-accent-soft)] border-[var(--studio-accent)] text-[var(--studio-text)] font-semibold'
                      : 'bg-[#F0EEE8] border-[#A1A1AA] text-[#555D65] hover:bg-white'
                  }`}
                >
                  {isSelected && (
                    <span
                      className="w-2 h-2 rounded-full mb-1"
                      style={{ backgroundColor: 'var(--studio-accent)' }}
                      aria-hidden="true"
                    />
                  )}
                  <span>{noteLabel}</span>
                </button>
              );
            })}
          </div>

          <div className="absolute inset-x-1.5 top-1.5 h-[58%] pointer-events-none">
            {allKeys.map((midi) => {
              if (!BLACK_OFFSETS.has(midiToPitchClass(midi))) return null;
              const whiteBefore = allKeys.filter(
                (m) => m < midi && WHITE_OFFSETS.includes(midiToPitchClass(m))
              ).length;
              const leftPct = (whiteBefore / whiteKeys.length) * 100;
              const widthPct = (1 / whiteKeys.length) * 62;
              const isSelected = selectedSet.has(midi);
              const noteLabel = midiToNoteName(midi);

              return (
                <button
                  key={midi}
                  type="button"
                  onClick={() => onToggleMidi(midi)}
                  aria-label={language === 'en' ? `Key ${noteLabel}` : `Tecla ${noteLabel}`}
                  aria-pressed={isSelected}
                  style={{
                    left: `calc(${leftPct}% - ${widthPct / 2}%)`,
                    width: `${widthPct}%`,
                    backgroundColor: isSelected ? 'var(--studio-accent)' : undefined,
                  }}
                  className={`pointer-events-auto absolute top-0 h-full rounded-b-md border transition-colors flex flex-col justify-end items-center pb-2 text-[10px] font-mono ${
                    isSelected
                      ? 'border-[var(--studio-accent)] text-white font-semibold'
                      : 'bg-[#20242A] border-[#121417] text-[#A1A1AA] hover:bg-[#30363D]'
                  }`}
                >
                  <span>{noteLabel.replace(/\d+$/, '')}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
