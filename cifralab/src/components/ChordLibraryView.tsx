import { useMemo, useState } from 'react';
import { BookmarkPlus, FileDown, Search, Volume2 } from 'lucide-react';
import {
  LIBRARY_QUALITIES,
  getChordLibraryVoicings,
} from '../theory/chordLibrary';
import { NOTE_NAMES_SHARP } from '../theory/notes';
import type {
  ChordVoicing,
  FolderColorTag,
  InstrumentType,
  ProjectFolder,
} from '../types/music';
import type { LanguageCode, TranslationBundle } from '../i18n/translations';
import { audioEngine } from '../audio/synth';
import { exportSingleChordPdf } from '../utils/pdfExport';
import { ChordDiagramMini } from './ChordDiagramMini';
import { SaveChordModal } from './SaveChordModal';

interface ChordLibraryViewProps {
  t: TranslationBundle;
  language: LanguageCode;
  folders: ProjectFolder[];
  onLoadInStudio: (payload: {
    instrument: InstrumentType;
    frets?: number[];
    midiNotes: number[];
  }) => void;
  onCreateFolder: (input: {
    name: string;
    description: string;
    colorTag: FolderColorTag;
  }) => Promise<{ ok: true; folder: ProjectFolder } | { ok: false; error: string }>;
  onSaveChord: (input: {
    id?: string;
    folderId: string;
    name: string;
    symbol: string;
    instrument: InstrumentType;
    tuning: string;
    notes: string[];
    midiNotes: number[];
    frets: number[];
    annotation: string;
  }) => Promise<{ ok: true } | { ok: false; error: string }>;
}

export function ChordLibraryView({
  t,
  language,
  folders,
  onLoadInStudio,
  onCreateFolder,
  onSaveChord,
}: ChordLibraryViewProps) {
  const [instrument, setInstrument] = useState<InstrumentType>('guitar');
  const [selectedRootPc, setSelectedRootPc] = useState<number>(0);
  const [qualityFilter, setQualityFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [voicingToSave, setVoicingToSave] = useState<ChordVoicing | null>(null);

  const voicings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list: ChordVoicing[] = [];
    const qualities =
      qualityFilter === 'all'
        ? LIBRARY_QUALITIES
        : LIBRARY_QUALITIES.filter((item) => item.id === qualityFilter);

    const rootsToScan = q ? Array.from({ length: 12 }, (_, i) => i) : [selectedRootPc];

    for (const rootPc of rootsToScan) {
      for (const qual of qualities) {
        const items = getChordLibraryVoicings(rootPc, qual.id, instrument);
        for (const v of items) {
          if (!q) {
            list.push(v);
          } else {
            const hay = `${v.symbol} ${v.qualityLabelPt} ${v.variationLabel}`.toLowerCase();
            if (hay.includes(q)) list.push(v);
          }
        }
      }
    }
    return list;
  }, [instrument, selectedRootPc, qualityFilter, searchQuery]);

  return (
    <div className="space-y-6">
      {/* Filter Toolbar */}
      <div className="studio-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-[var(--studio-text)]">
              {t.library.title}
            </h2>
            <p className="text-xs text-[var(--studio-muted)] mt-0.5">
              {t.library.subtitle}
            </p>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-[var(--studio-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.library.searchPlaceholder}
              aria-label={t.library.searchPlaceholder}
              className="w-full pl-9 pr-3 py-2 text-sm studio-subtle border rounded-lg text-[var(--studio-text)] placeholder:text-[var(--studio-muted)] focus:outline-none focus:border-[var(--studio-accent)]"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 pt-3 border-t border-[var(--studio-border)]">
          {/* Instrument Filter */}
          <div className="inline-flex items-center p-1 studio-subtle border rounded-lg">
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
                onClick={() => setInstrument(item.id)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  instrument === item.id
                    ? 'bg-[var(--studio-surface)] text-[var(--studio-text)] shadow-xs'
                    : 'text-[var(--studio-muted)] hover:text-[var(--studio-text)]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* Root Selector */}
          {!searchQuery.trim() && (
            <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Root note">
              {NOTE_NAMES_SHARP.map((note, pc) => (
                <button
                  key={note}
                  type="button"
                  onClick={() => setSelectedRootPc(pc)}
                  className={`w-8 h-8 text-xs font-mono font-semibold rounded-md border transition-colors ${
                    selectedRootPc === pc
                      ? 'bg-[var(--studio-text)] text-[var(--studio-surface)] border-[var(--studio-text)]'
                      : 'studio-subtle text-[var(--studio-text)] border-[var(--studio-border)] hover:opacity-80'
                  }`}
                >
                  {note}
                </button>
              ))}
            </div>
          )}

          {/* Quality Select */}
          <div className="flex items-center gap-2 ml-auto">
            <label htmlFor="library-quality-select" className="text-xs text-[var(--studio-muted)]">
              {t.library.typeLabel}
            </label>
            <select
              id="library-quality-select"
              value={qualityFilter}
              onChange={(e) => setQualityFilter(e.target.value)}
              className="px-3 py-1.5 text-xs font-medium studio-subtle border rounded-lg text-[var(--studio-text)] focus:outline-none focus:border-[var(--studio-accent)]"
            >
              <option value="all">{t.library.allQualities}</option>
              {LIBRARY_QUALITIES.map((q) => (
                <option key={q.id} value={q.id}>
                  {q.labelPt} ({q.suffix || 'Maj'})
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Voicing Grid */}
      {voicings.length === 0 ? (
        <div className="studio-card p-10 text-center space-y-2">
          <p className="text-sm font-medium text-[var(--studio-text)]">
            {t.library.emptySearch}
          </p>
          <p className="text-xs text-[var(--studio-muted)]">
            {t.library.emptySearchHint}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {voicings.slice(0, 60).map((voicing) => (
            <article
              key={voicing.id}
              className="studio-card p-4 flex flex-col justify-between gap-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-xl font-bold font-display text-[var(--studio-text)]">
                    {voicing.symbol}
                  </h3>
                  <p className="text-xs text-[var(--studio-muted)] mt-0.5">
                    {voicing.qualityLabelPt} · {voicing.variationLabel}
                  </p>
                  <div className="mt-2 space-y-0.5 text-[11px] font-mono text-[var(--studio-muted)]">
                    <div>
                      {t.library.notesPrefix} {voicing.notes.join(' · ')}
                    </div>
                    <div>
                      {t.library.degreesPrefix} {voicing.intervals.join(' – ')}
                    </div>
                  </div>
                </div>
                <ChordDiagramMini
                  instrument={voicing.instrument}
                  frets={voicing.frets}
                  midiNotes={voicing.midiNotes}
                  compact
                />
              </div>

              <div className="flex items-center gap-2 pt-3 border-t border-[var(--studio-border)]">
                <button
                  type="button"
                  onClick={() => audioEngine.playChord(voicing.midiNotes, voicing.instrument)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[var(--studio-text)] text-[var(--studio-surface)] rounded-lg hover:opacity-90 transition-opacity"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  {t.library.listen}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onLoadInStudio({
                      instrument: voicing.instrument,
                      frets: voicing.frets,
                      midiNotes: voicing.midiNotes,
                    })
                  }
                  className="px-3 py-1.5 text-xs font-medium studio-subtle text-[var(--studio-text)] border rounded-lg hover:opacity-85 transition-opacity whitespace-nowrap"
                >
                  {t.library.loadInStudio}
                </button>
                <div className="ml-auto flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      exportSingleChordPdf(
                        {
                          name: `${voicing.symbol} · ${voicing.variationLabel}`,
                          symbol: voicing.symbol,
                          instrument: voicing.instrument,
                          tuning: voicing.tuningId,
                          notes: voicing.notes,
                          midiNotes: voicing.midiNotes,
                          frets: voicing.frets,
                          annotation: `${voicing.qualityLabelPt} — ${voicing.variationLabel}`,
                        },
                        language
                      )
                    }
                    aria-label={`${t.controls.exportPdf} ${voicing.symbol}`}
                    title={t.controls.exportPdf}
                    className="p-1.5 text-[var(--studio-muted)] hover:text-[var(--studio-text)] rounded-lg transition-colors"
                  >
                    <FileDown className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setVoicingToSave(voicing)}
                    aria-label={`${t.controls.saveToProject} ${voicing.symbol} (${voicing.variationLabel})`}
                    className="p-1.5 text-[var(--studio-accent)] hover:bg-[var(--studio-accent-soft)] rounded-lg transition-colors"
                  >
                    <BookmarkPlus className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {voicingToSave && (
        <SaveChordModal
          isOpen={Boolean(voicingToSave)}
          onClose={() => setVoicingToSave(null)}
          folders={folders}
          defaultFolderId={folders[0]?.id ?? ''}
          initialData={{
            name: `${voicingToSave.symbol} · ${voicingToSave.variationLabel}`,
            symbol: voicingToSave.symbol,
            instrument: voicingToSave.instrument,
            tuning: voicingToSave.tuningId,
            notes: voicingToSave.notes,
            midiNotes: voicingToSave.midiNotes,
            frets: voicingToSave.frets,
            annotation: `${voicingToSave.variationLabel}`,
          }}
          onCreateFolder={onCreateFolder}
          onSaveChord={onSaveChord}
        />
      )}
    </div>
  );
}
