import type { InstrumentType } from '../types/music';
import type { LanguageCode } from '../i18n/translations';
import { midiToPitchClass } from '../theory/notes';

interface ChordDiagramMiniProps {
  instrument: InstrumentType;
  frets: number[];
  midiNotes: number[];
  compact?: boolean;
  language?: LanguageCode;
}

export function ChordDiagramMini({
  instrument,
  frets,
  midiNotes,
  compact = false,
  language = 'pt',
}: ChordDiagramMiniProps) {
  const isEn = language === 'en';
  if (instrument === 'piano') {
    const activePcs = new Set(midiNotes.map((m) => midiToPitchClass(m)));
    const whitePcs = [0, 2, 4, 5, 7, 9, 11];
    const blackKeys: Array<{ pc: number; leftIndex: number }> = [
      { pc: 1, leftIndex: 0 },
      { pc: 3, leftIndex: 1 },
      { pc: 6, leftIndex: 3 },
      { pc: 8, leftIndex: 4 },
      { pc: 10, leftIndex: 5 },
    ];
    const width = compact ? 126 : 168;
    const height = compact ? 52 : 68;
    const keyW = width / 7;

    return (
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className="shrink-0 select-none"
        aria-label={isEn ? "Piano keyboard diagram" : "Diagrama de teclado"}
      >
        {whitePcs.map((pc, idx) => {
          const active = activePcs.has(pc);
          return (
            <rect
              key={pc}
              x={idx * keyW + 0.5}
              y={1}
              width={keyW - 1}
              height={height - 2}
              rx={2}
              fill={active ? 'var(--studio-accent-soft)' : 'var(--studio-surface)'}
              stroke={active ? 'var(--studio-accent)' : 'var(--studio-border-strong)'}
              strokeWidth={1}
            />
          );
        })}
        {blackKeys.map(({ pc, leftIndex }) => {
          const active = activePcs.has(pc);
          const bx = (leftIndex + 0.68) * keyW;
          return (
            <rect
              key={pc}
              x={bx}
              y={1}
              width={keyW * 0.62}
              height={height * 0.58}
              rx={1.5}
              fill={active ? 'var(--studio-accent)' : 'var(--studio-subtle)'}
              stroke={active ? 'var(--studio-accent-hover)' : 'var(--studio-border)'}
              strokeWidth={1}
            />
          );
        })}
      </svg>
    );
  }

  const stringCount = instrument === 'bass' ? (frets.length === 5 ? 5 : 4) : 6;
  const activeFrets = frets.filter((f) => f > 0);
  const minFret = activeFrets.length > 0 ? Math.min(...activeFrets) : 1;
  const maxFret = activeFrets.length > 0 ? Math.max(...activeFrets) : 4;
  const startFret = maxFret <= 4 ? 1 : minFret;
  const visibleFrets = 4;

  const width = compact ? 104 : 132;
  const height = compact ? 86 : 108;
  const padLeft = 22;
  const padRight = 10;
  const padTop = 18;
  const padBottom = 10;

  const gridW = width - padLeft - padRight;
  const gridH = height - padTop - padBottom;
  const stringGap = gridW / Math.max(1, stringCount - 1);
  const fretGap = gridH / visibleFrets;

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="shrink-0 select-none"
      aria-label={isEn ? `${instrument === 'bass' ? 'Bass' : 'Guitar'} chord diagram` : `Diagrama de ${instrument === 'bass' ? 'baixo' : 'guitarra'}`}
    >
      {/* Nut or starting fret indicator */}
      {startFret === 1 ? (
        <line
          x1={padLeft}
          y1={padTop}
          x2={padLeft + gridW}
          y2={padTop}
          stroke="var(--studio-text)"
          strokeWidth={3}
        />
      ) : (
        <text
          x={padLeft - 6}
          y={padTop + fretGap * 0.65}
          textAnchor="end"
          fontSize={10}
          fontFamily="IBM Plex Mono, monospace"
          fill="var(--studio-muted)"
        >
          {startFret}ª
        </text>
      )}

      {/* Horizontal fret lines */}
      {Array.from({ length: visibleFrets + 1 }, (_, i) => (
        <line
          key={`f-${i}`}
          x1={padLeft}
          y1={padTop + i * fretGap}
          x2={padLeft + gridW}
          y2={padTop + i * fretGap}
          stroke="var(--studio-border)"
          strokeWidth={1}
        />
      ))}

      {/* Vertical strings */}
      {Array.from({ length: stringCount }, (_, s) => (
        <line
          key={`s-${s}`}
          x1={padLeft + s * stringGap}
          y1={padTop}
          x2={padLeft + s * stringGap}
          y2={padTop + gridH}
          stroke="var(--studio-muted)"
          strokeOpacity={0.65}
          strokeWidth={1.2}
        />
      ))}

      {/* Markers per string */}
      {Array.from({ length: stringCount }, (_, s) => {
        const fret = frets[s] ?? -1;
        const cx = padLeft + s * stringGap;

        if (fret < 0) {
          return (
            <text
              key={`m-${s}`}
              x={cx}
              y={padTop - 5}
              textAnchor="middle"
              fontSize={10}
              fontFamily="IBM Plex Mono, monospace"
              fill="var(--studio-muted)"
            >
              ×
            </text>
          );
        }

        if (fret === 0) {
          return (
            <circle
              key={`m-${s}`}
              cx={cx}
              cy={padTop - 7}
              r={3.2}
              fill="none"
              stroke="var(--studio-secondary)"
              strokeWidth={1.5}
            />
          );
        }

        const relFret = fret - startFret + 1;
        if (relFret < 1 || relFret > visibleFrets) return null;
        const cy = padTop + (relFret - 0.5) * fretGap;

        return (
          <circle
            key={`m-${s}`}
            cx={cx}
            cy={cy}
            r={compact ? 4.2 : 5}
            fill="var(--studio-accent)"
          />
        );
      })}
    </svg>
  );
}
