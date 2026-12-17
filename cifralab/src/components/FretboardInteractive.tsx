import type { TuningPreset } from '../types/music';
import type { LanguageCode, TranslationBundle } from '../i18n/translations';
import { midiToNoteName } from '../theory/notes';

interface FretboardInteractiveProps {
  tuning: TuningPreset;
  frets: number[];
  t: TranslationBundle;
  language: LanguageCode;
  onSetStringFret: (stringIndex: number, fret: number) => void;
  onPlaySingleMidi: (midi: number) => void;
  maxFrets?: number;
}

const INLAY_FRETS = new Set([3, 5, 7, 9, 12, 15]);

export function FretboardInteractive({
  tuning,
  frets,
  t,
  language,
  onSetStringFret,
  onPlaySingleMidi,
  maxFrets = 14,
}: FretboardInteractiveProps) {
  const stringCount = tuning.openMidi.length;
  const displayRows = Array.from(
    { length: stringCount },
    (_, visualIdx) => stringCount - 1 - visualIdx
  );

  return (
    <div className="studio-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <p className="text-xs text-[var(--studio-muted)]">{t.identifier.fretboardHelp}</p>
        <div className="flex items-center gap-3 text-xs text-[var(--studio-muted)]">
          <span>{t.identifier.openMarkerHelp}</span>
          <span aria-hidden="true">·</span>
          <span>{t.identifier.frettedMarkerHelp}</span>
        </div>
      </div>

      <div className="overflow-x-auto studio-scroll pb-2">
        <div className="min-w-[760px] select-none">
          {/* Fret numbers header */}
          <div className="grid grid-cols-[56px_44px_repeat(14,minmax(44px,1fr))] items-center mb-1.5">
            <div className="text-[11px] font-mono text-[var(--studio-muted)] text-center">
              #
            </div>
            <div className="text-[11px] font-mono text-[var(--studio-muted)] text-center">
              0
            </div>
            {Array.from({ length: maxFrets }, (_, i) => i + 1).map((fretNum) => (
              <div
                key={`hdr-${fretNum}`}
                className={`text-[11px] font-mono tabular-nums text-center ${
                  INLAY_FRETS.has(fretNum)
                    ? 'font-semibold text-[var(--studio-text)]'
                    : 'text-[var(--studio-muted)]'
                }`}
              >
                {fretNum}
              </div>
            ))}
          </div>

          {/* Fretboard wood surface */}
          <div className="relative bg-[#20242A] dark:bg-[#20242A] border border-[#30363D] rounded-lg overflow-hidden">
            {displayRows.map((stringIdx, rowPos) => {
              const currentFret = frets[stringIdx] ?? -1;
              const openMidi = tuning.openMidi[stringIdx];
              const stringLabel = tuning.stringLabels[stringIdx];
              const stringThickness =
                tuning.instrument === 'bass'
                  ? 1.5 + (stringCount - 1 - stringIdx) * 0.75
                  : 1 + (stringCount - 1 - stringIdx) * 0.35;

              return (
                <div
                  key={`str-${stringIdx}`}
                  className={`grid grid-cols-[56px_44px_repeat(14,minmax(44px,1fr))] items-center h-11 relative ${
                    rowPos < stringCount - 1 ? 'border-b border-[#30363D]/70' : ''
                  }`}
                >
                  {/* String tuning & mute button */}
                  <div className="h-full bg-[#181B1F] border-r border-[#30363D] flex items-center justify-center gap-1.5 px-1 z-10">
                    <span className="text-xs font-mono font-semibold text-[var(--studio-text)] w-5 text-center">
                      {stringLabel}
                    </span>
                    <button
                      type="button"
                      onClick={() => onSetStringFret(stringIdx, currentFret === -1 ? 0 : -1)}
                      aria-label={language === 'en' ? `Toggle string ${stringLabel} between muted and open` : `Alternar corda ${stringLabel} entre abafada e solta`}
                      className={`w-6 h-6 rounded text-xs font-mono transition-colors ${
                        currentFret === -1
                          ? 'bg-[#30363D] text-[#F0EEE8]'
                          : 'text-[#A1A1AA] hover:bg-[#30363D] hover:text-[#F0EEE8]'
                      }`}
                    >
                      {currentFret === -1 ? '×' : '○'}
                    </button>
                  </div>

                  {/* Fret 0 (Open string / Nut) */}
                  <div className="h-full bg-[#2A3036] dark:bg-[#2A3036] border-r-4 border-[#444B54] dark:border-[#444B54] flex items-center justify-center relative z-10">
                    <button
                      type="button"
                      onClick={() => {
                        const nextFret = currentFret === 0 ? -1 : 0;
                        onSetStringFret(stringIdx, nextFret);
                        if (nextFret === 0) onPlaySingleMidi(openMidi);
                      }}
                      aria-label={language === 'en' ? `String ${stringLabel}, open` : `Corda ${stringLabel} casa 0 solta`}
                      className={`w-8 h-8 rounded-full text-[11px] font-mono font-semibold transition-transform active:scale-95 flex items-center justify-center ${
                        currentFret === 0
                          ? 'bg-[var(--studio-secondary)] text-[#101614] shadow-sm'
                          : 'text-[#A1A1AA] hover:bg-[#30363D] hover:text-[#F0EEE8]'
                      }`}
                    >
                      {currentFret === 0 ? midiToNoteName(openMidi) : '0'}
                    </button>
                  </div>

                  {/* Frets 1..14 */}
                  {Array.from({ length: maxFrets }, (_, i) => i + 1).map((fretNum) => {
                    const isActive = currentFret === fretNum;
                    const noteMidi = openMidi + fretNum;
                    const showSingleDot =
                      INLAY_FRETS.has(fretNum) &&
                      fretNum !== 12 &&
                      rowPos === Math.floor(stringCount / 2);
                    const showDoubleDot =
                      fretNum === 12 && (rowPos === 1 || rowPos === stringCount - 2);

                    return (
                      <div
                        key={`cell-${stringIdx}-${fretNum}`}
                        className="h-full border-r border-[#3B424B] relative flex items-center justify-center"
                      >
                        <div
                          className="absolute inset-x-0 bg-[#A1A1AA]/80 pointer-events-none"
                          style={{ height: `${stringThickness}px` }}
                        />

                        {(showSingleDot || showDoubleDot) && (
                          <div className="w-2.5 h-2.5 rounded-full bg-[#717780] pointer-events-none" />
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            const nextFret = isActive ? -1 : fretNum;
                            onSetStringFret(stringIdx, nextFret);
                            if (nextFret >= 0) onPlaySingleMidi(noteMidi);
                          }}
                          aria-label={language === 'en' ? `String ${stringLabel}, fret ${fretNum} (${midiToNoteName(noteMidi)})` : `Corda ${stringLabel} casa ${fretNum} (${midiToNoteName(noteMidi)})`}
                          style={
                            isActive
                              ? { backgroundColor: 'var(--studio-accent)', color: '#FFFFFF' }
                              : undefined
                          }
                          className={`relative z-10 w-8 h-8 rounded-full text-[11px] font-mono font-semibold transition-all flex items-center justify-center ${
                            isActive
                              ? 'ring-2 ring-[var(--studio-accent)]/50 shadow-sm scale-105'
                              : 'text-transparent hover:text-[#F0EEE8] hover:bg-[#30363D]/70'
                          }`}
                        >
                          {isActive ? midiToNoteName(noteMidi) : fretNum}
                        </button>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
