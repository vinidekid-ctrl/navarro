import { useMemo, useState, type FormEvent } from 'react';
import {
  FileDown,
  FileMusic,
  Folder,
  FolderPlus,
  Pencil,
  Search,
  Trash2,
  Volume2,
} from 'lucide-react';
import type {
  FolderColorTag,
  InstrumentType,
  ProjectFolder,
  SavedChord,
  SavedTablature,
} from '../types/music';
import type { LanguageCode, TranslationBundle } from '../i18n/translations';
import { BLUEPRINT_LIMITS } from '../utils/validation';
import { audioEngine } from '../audio/synth';
import {
  exportFolderPdf,
  exportSingleChordPdf,
  exportSingleTablaturePdf,
  exportWorkspacePdf,
} from '../utils/pdfExport';
import { ChordDiagramMini } from './ChordDiagramMini';
import { SaveChordModal } from './SaveChordModal';

interface ProjectsViewProps {
  t: TranslationBundle;
  language: LanguageCode;
  folders: ProjectFolder[];
  chords: SavedChord[];
  tablatures: SavedTablature[];
  onCreateFolder: (input: {
    name: string;
    description: string;
    colorTag: FolderColorTag;
  }) => Promise<{ ok: true; folder: ProjectFolder } | { ok: false; error: string }>;
  onRenameFolder: (
    folderId: string,
    input: { name: string; description: string; colorTag: FolderColorTag }
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  onDeleteFolder: (folderId: string) => Promise<{ ok: true } | { ok: false; error: string }>;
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
  onDeleteChord: (chordId: string) => Promise<void>;
  onDeleteTablature: (tabId: string) => Promise<void>;
  onOpenChordInStudio: (chord: SavedChord) => void;
  onOpenTabInEditor: (tab: SavedTablature) => void;
}

const COLOR_SWATCHES: Record<FolderColorTag, { bg: string; label: string }> = {
  amber: { bg: 'bg-amber-600', label: 'Amber' },
  teal: { bg: 'bg-teal-700', label: 'Teal' },
  indigo: { bg: 'bg-indigo-700', label: 'Indigo' },
  rose: { bg: 'bg-rose-700', label: 'Rose' },
  emerald: { bg: 'bg-emerald-700', label: 'Emerald' },
  slate: { bg: 'bg-slate-700', label: 'Slate' },
};

export function ProjectsView({
  t,
  language,
  folders,
  chords,
  tablatures,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
  onSaveChord,
  onDeleteChord,
  onDeleteTablature,
  onOpenChordInStudio,
  onOpenTabInEditor,
}: ProjectsViewProps) {
  const [selectedFolderId, setSelectedFolderId] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | 'chords' | 'tabs'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [showNewFolderForm, setShowNewFolderForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newColor, setNewColor] = useState<FolderColorTag>('amber');
  const [folderFormError, setFolderFormError] = useState<string | null>(null);

  const [editingFolder, setEditingFolder] = useState<ProjectFolder | null>(null);
  const [chordBeingEdited, setChordBeingEdited] = useState<SavedChord | null>(null);
  const [deleteFeedback, setDeleteFeedback] = useState<string | null>(null);

  const activeFolder = useMemo(
    () => folders.find((f) => f.id === selectedFolderId) ?? null,
    [folders, selectedFolderId]
  );

  const filteredChords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return chords.filter((c) => {
      if (selectedFolderId !== 'all' && c.folderId !== selectedFolderId) return false;
      if (!q) return true;
      return `${c.name} ${c.symbol} ${c.annotation}`.toLowerCase().includes(q);
    });
  }, [chords, selectedFolderId, searchQuery]);

  const filteredTabs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tablatures.filter((item) => {
      if (selectedFolderId !== 'all' && item.folderId !== selectedFolderId) return false;
      if (!q) return true;
      return `${item.title} ${item.annotation}`.toLowerCase().includes(q);
    });
  }, [tablatures, selectedFolderId, searchQuery]);

  const handleCreateOrEditFolder = async (e: FormEvent) => {
    e.preventDefault();
    setFolderFormError(null);

    if (editingFolder) {
      const res = await onRenameFolder(editingFolder.id, {
        name: newName,
        description: newDesc,
        colorTag: newColor,
      });
      if (!res.ok) {
        setFolderFormError(res.error);
        return;
      }
      setEditingFolder(null);
      setShowNewFolderForm(false);
      setNewName('');
      setNewDesc('');
      return;
    }

    const res = await onCreateFolder({
      name: newName,
      description: newDesc,
      colorTag: newColor,
    });
    if (!res.ok) {
      setFolderFormError(res.error);
      return;
    }
    setSelectedFolderId(res.folder.id);
    setShowNewFolderForm(false);
    setNewName('');
    setNewDesc('');
  };

  const handleStartEditFolder = (folder: ProjectFolder) => {
    setEditingFolder(folder);
    setNewName(folder.name);
    setNewDesc(folder.description);
    setNewColor(folder.colorTag);
    setFolderFormError(null);
    setShowNewFolderForm(true);
  };

  const handleDeleteFolderClick = async (folderId: string) => {
    setDeleteFeedback(null);
    const res = await onDeleteFolder(folderId);
    if (!res.ok) {
      setDeleteFeedback(res.error);
      return;
    }
    if (selectedFolderId === folderId) {
      setSelectedFolderId('all');
    }
  };

  const handleExportActivePdf = () => {
    if (activeFolder) {
      exportFolderPdf(activeFolder, chords, tablatures, language);
    } else {
      exportWorkspacePdf(folders, chords, tablatures, language);
    }
  };

  const instrumentLabel = (inst: InstrumentType) =>
    inst === 'guitar'
      ? t.controls.guitar
      : inst === 'bass'
        ? t.controls.bass
        : t.controls.piano;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Project Folders Sidebar */}
      <aside className="lg:col-span-4 studio-card p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[var(--studio-text)]">
              {t.projects.foldersHeading}
            </h2>
            <p className="text-xs text-[var(--studio-muted)]">
              {t.projects.foldersSubtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setEditingFolder(null);
              setNewName('');
              setNewDesc('');
              setNewColor('amber');
              setFolderFormError(null);
              setShowNewFolderForm((v) => !v);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[var(--studio-text)] text-[var(--studio-surface)] rounded-lg hover:opacity-90 transition-opacity whitespace-nowrap"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            {t.projects.newFolderBtn}
          </button>
        </div>

        {showNewFolderForm && (
          <form
            onSubmit={handleCreateOrEditFolder}
            className="p-3.5 studio-subtle border rounded-lg space-y-3"
          >
            <div>
              <label
                htmlFor="project-folder-name"
                className="block text-xs font-medium text-[var(--studio-text)] mb-1"
              >
                {editingFolder ? t.projects.editFolderTitle : t.projects.newFolderTitle}
              </label>
              <input
                id="project-folder-name"
                type="text"
                maxLength={BLUEPRINT_LIMITS.FOLDER_NAME_MAX}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder={t.projects.folderNameLabel}
                className="w-full px-3 py-1.5 text-sm bg-[var(--studio-surface)] border border-[var(--studio-border)] rounded-md text-[var(--studio-text)] focus:outline-none focus:border-[var(--studio-accent)]"
              />
            </div>

            <div>
              <label
                htmlFor="project-folder-desc"
                className="block text-xs font-medium text-[var(--studio-text)] mb-1"
              >
                {t.projects.folderDescLabel}
              </label>
              <input
                id="project-folder-desc"
                type="text"
                maxLength={BLUEPRINT_LIMITS.FOLDER_DESC_MAX}
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="..."
                className="w-full px-3 py-1.5 text-sm bg-[var(--studio-surface)] border border-[var(--studio-border)] rounded-md text-[var(--studio-text)] focus:outline-none focus:border-[var(--studio-accent)]"
              />
            </div>

            <div>
              <span className="block text-xs font-medium text-[var(--studio-text)] mb-1.5">
                {t.projects.folderColorLabel}
              </span>
              <div className="flex items-center gap-2">
                {(Object.keys(COLOR_SWATCHES) as FolderColorTag[]).map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setNewColor(tag)}
                    aria-label={COLOR_SWATCHES[tag].label}
                    className={`w-6 h-6 rounded-full ${COLOR_SWATCHES[tag].bg} ${
                      newColor === tag
                        ? 'ring-2 ring-offset-2 ring-[var(--studio-text)]'
                        : 'opacity-75 hover:opacity-100'
                    }`}
                  />
                ))}
              </div>
            </div>

            {folderFormError && (
              <p role="alert" className="text-xs text-red-600 dark:text-red-400">
                {folderFormError}
              </p>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowNewFolderForm(false);
                  setEditingFolder(null);
                }}
                className="px-3 py-1.5 text-xs font-medium text-[var(--studio-muted)] hover:text-[var(--studio-text)] rounded-md"
              >
                {t.tablature.cancel}
              </button>
              <button
                type="submit"
                className="px-3 py-1.5 text-xs font-medium studio-btn-accent rounded-md"
              >
                {editingFolder ? t.projects.saveFolderBtn : t.projects.createFolderBtn}
              </button>
            </div>
          </form>
        )}

        {deleteFeedback && (
          <div
            role="alert"
            className="p-2.5 bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 rounded-lg text-xs text-amber-900 dark:text-amber-200"
          >
            {deleteFeedback}
          </div>
        )}

        <div className="space-y-1.5 pt-1">
          <button
            type="button"
            onClick={() => setSelectedFolderId('all')}
            className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-left transition-colors ${
              selectedFolderId === 'all'
                ? 'bg-[var(--studio-text)] text-[var(--studio-surface)]'
                : 'text-[var(--studio-text)] hover:bg-[var(--studio-subtle)]'
            }`}
          >
            <span className="text-sm font-medium">{t.projects.allFolders}</span>
            <span className="text-xs font-mono tabular-nums opacity-75">
              {chords.length + tablatures.length}
            </span>
          </button>

          {folders.map((folder) => {
            const count =
              chords.filter((c) => c.folderId === folder.id).length +
              tablatures.filter((item) => item.folderId === folder.id).length;
            const isActive = selectedFolderId === folder.id;

            return (
              <div
                key={folder.id}
                className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg border transition-colors ${
                  isActive
                    ? 'bg-[var(--studio-accent-soft)] border-[var(--studio-accent)]'
                    : 'studio-subtle border-[var(--studio-border)] hover:opacity-90'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setSelectedFolderId(folder.id)}
                  className="flex-1 min-w-0 text-left flex items-start gap-2.5"
                >
                  <Folder className="w-4 h-4 text-[var(--studio-accent)] shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[var(--studio-text)] truncate">
                      {folder.name}
                    </div>
                    {folder.description && (
                      <div className="text-[11px] text-[var(--studio-muted)] truncate">
                        {folder.description}
                      </div>
                    )}
                  </div>
                </button>

                <div className="flex items-center gap-0.5 shrink-0">
                  <span className="text-xs font-mono text-[var(--studio-muted)] tabular-nums mr-1">
                    {count}
                  </span>
                  <button
                    type="button"
                    onClick={() => exportFolderPdf(folder, chords, tablatures, language)}
                    aria-label={`${t.controls.exportFolderPdf} ${folder.name}`}
                    title={t.controls.exportFolderPdf}
                    className="p-1 text-[var(--studio-muted)] hover:text-[var(--studio-accent)] rounded"
                  >
                    <FileDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStartEditFolder(folder)}
                    aria-label={`Edit ${folder.name}`}
                    className="p-1 text-[var(--studio-muted)] hover:text-[var(--studio-text)] rounded"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteFolderClick(folder.id)}
                    aria-label={`Delete ${folder.name}`}
                    className="p-1 text-[var(--studio-muted)] hover:text-red-600 dark:hover:text-red-400 rounded"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </aside>

      {/* Right: Saved Chords & Tablatures Content */}
      <div className="lg:col-span-8 space-y-5">
        {/* Filter Bar + PDF Export */}
        <div className="studio-card p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center p-1 studio-subtle border rounded-lg">
            {(
              [
                { id: 'all', label: t.projects.filterAll },
                { id: 'chords', label: `${t.projects.filterChords} (${filteredChords.length})` },
                { id: 'tabs', label: `${t.projects.filterTabs} (${filteredTabs.length})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTypeFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  typeFilter === tab.id
                    ? 'bg-[var(--studio-surface)] text-[var(--studio-text)] shadow-xs'
                    : 'text-[var(--studio-muted)] hover:text-[var(--studio-text)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 ml-auto w-full sm:w-auto justify-end">
            <div className="relative flex-1 sm:w-56">
              <Search className="w-4 h-4 text-[var(--studio-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.projects.searchPlaceholder}
                aria-label={t.projects.searchPlaceholder}
                className="w-full pl-9 pr-3 py-1.5 text-sm studio-subtle border rounded-lg text-[var(--studio-text)] focus:outline-none focus:border-[var(--studio-accent)]"
              />
            </div>

            <button
              type="button"
              onClick={handleExportActivePdf}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium studio-btn-accent rounded-lg whitespace-nowrap shrink-0"
            >
              <FileDown className="w-3.5 h-3.5" />
              {activeFolder ? t.controls.exportFolderPdf : t.controls.exportAllPdf}
            </button>
          </div>
        </div>

        {/* Saved Chords Section */}
        {(typeFilter === 'all' || typeFilter === 'chords') && (
          <section className="space-y-3">
            <h3 className="text-sm font-semibold text-[var(--studio-text)]">
              {t.projects.savedChordsTitle} ({filteredChords.length})
            </h3>
            {filteredChords.length === 0 ? (
              <div className="studio-card p-6 text-center text-xs text-[var(--studio-muted)]">
                {t.projects.emptyChords}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredChords.map((chord) => {
                  const folderName =
                    folders.find((f) => f.id === chord.folderId)?.name ?? '';
                  return (
                    <article
                      key={chord.id}
                      className="studio-card p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-xs text-[var(--studio-muted)]">
                            {instrumentLabel(chord.instrument)} {folderName ? `· ${folderName}` : ''}
                          </div>
                          <h4 className="text-lg font-bold font-display text-[var(--studio-text)] mt-0.5 truncate">
                            {chord.name}
                          </h4>
                          <div className="text-xs font-mono text-[var(--studio-accent)] font-semibold mt-0.5">
                            {chord.symbol} · {chord.notes.join(' · ')}
                          </div>
                          {chord.annotation && (
                            <p className="text-xs text-[var(--studio-muted)] mt-2 leading-relaxed">
                              {chord.annotation}
                            </p>
                          )}
                        </div>
                        <ChordDiagramMini
                          instrument={chord.instrument}
                          frets={chord.frets}
                          midiNotes={chord.midiNotes}
                          compact
                        />
                      </div>

                      <div className="flex items-center gap-2 pt-3 border-t border-[var(--studio-border)]">
                        <button
                          type="button"
                          onClick={() => audioEngine.playChord(chord.midiNotes, chord.instrument)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[var(--studio-text)] text-[var(--studio-surface)] rounded-lg hover:opacity-90 transition-opacity"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          {t.library.listen}
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenChordInStudio(chord)}
                          className="px-3 py-1.5 text-xs font-medium studio-subtle text-[var(--studio-text)] border rounded-lg hover:opacity-85 transition-opacity whitespace-nowrap"
                        >
                          {t.projects.openInIdentifier}
                        </button>
                        <div className="ml-auto flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => exportSingleChordPdf(chord, language)}
                            aria-label={`${t.controls.exportPdf} ${chord.name}`}
                            title={t.controls.exportPdf}
                            className="p-1.5 text-[var(--studio-muted)] hover:text-[var(--studio-accent)] rounded-md hover:bg-[var(--studio-subtle)]"
                          >
                            <FileDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setChordBeingEdited(chord)}
                            aria-label={`Edit ${chord.name}`}
                            className="p-1.5 text-[var(--studio-muted)] hover:text-[var(--studio-text)] rounded-md hover:bg-[var(--studio-subtle)]"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void onDeleteChord(chord.id)}
                            aria-label={`Delete ${chord.name}`}
                            className="p-1.5 text-[var(--studio-muted)] hover:text-red-600 dark:hover:text-red-400 rounded-md hover:bg-[var(--studio-subtle)]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* Saved Tablatures Section */}
        {(typeFilter === 'all' || typeFilter === 'tabs') && (
          <section className="space-y-3 pt-2">
            <h3 className="text-sm font-semibold text-[var(--studio-text)]">
              {t.projects.savedTabsTitle} ({filteredTabs.length})
            </h3>
            {filteredTabs.length === 0 ? (
              <div className="studio-card p-6 text-center text-xs text-[var(--studio-muted)]">
                {t.projects.emptyTabs}
              </div>
            ) : (
              <div className="space-y-3">
                {filteredTabs.map((tab) => {
                  const folderName =
                    folders.find((f) => f.id === tab.folderId)?.name ?? '';
                  return (
                    <article
                      key={tab.id}
                      className="studio-card p-4 flex flex-wrap items-center justify-between gap-4"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-lg studio-subtle border flex items-center justify-center shrink-0">
                          <FileMusic className="w-5 h-5 text-[var(--studio-secondary)]" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs text-[var(--studio-muted)]">
                            {tab.instrument === 'guitar' ? t.controls.guitar : t.controls.bass} ·{' '}
                            {tab.stringCount} str · {tab.bpm} BPM{' '}
                            {folderName ? `· ${folderName}` : ''}
                          </div>
                          <h4 className="text-base font-bold font-display text-[var(--studio-text)] truncate">
                            {tab.title}
                          </h4>
                          {tab.annotation && (
                            <p className="text-xs text-[var(--studio-muted)] mt-0.5 line-clamp-2">
                              {tab.annotation}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => exportSingleTablaturePdf(tab, language)}
                          aria-label={`${t.controls.exportPdf} ${tab.title}`}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium studio-subtle text-[var(--studio-text)] border rounded-lg hover:opacity-85 transition-opacity whitespace-nowrap"
                        >
                          <FileDown className="w-3.5 h-3.5 text-[var(--studio-accent)]" />
                          PDF
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenTabInEditor(tab)}
                          className="px-3.5 py-1.5 text-xs font-medium bg-[var(--studio-text)] text-[var(--studio-surface)] rounded-lg hover:opacity-90 transition-opacity whitespace-nowrap"
                        >
                          {t.projects.openInEditor}
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteTablature(tab.id)}
                          aria-label={`Delete ${tab.title}`}
                          className="p-1.5 text-[var(--studio-muted)] hover:text-red-600 dark:hover:text-red-400 rounded-md hover:bg-[var(--studio-subtle)]"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </div>

      {chordBeingEdited && (
        <SaveChordModal
          isOpen={Boolean(chordBeingEdited)}
          onClose={() => setChordBeingEdited(null)}
          folders={folders}
          defaultFolderId={chordBeingEdited.folderId}
          initialData={{
            id: chordBeingEdited.id,
            name: chordBeingEdited.name,
            symbol: chordBeingEdited.symbol,
            instrument: chordBeingEdited.instrument,
            tuning: chordBeingEdited.tuning,
            notes: chordBeingEdited.notes,
            midiNotes: chordBeingEdited.midiNotes,
            frets: chordBeingEdited.frets,
            annotation: chordBeingEdited.annotation,
          }}
          onCreateFolder={onCreateFolder}
          onSaveChord={onSaveChord}
        />
      )}
    </div>
  );
}
