import { useEffect, useState, type FormEvent } from 'react';
import { FolderPlus, X } from 'lucide-react';
import type { FolderColorTag, InstrumentType, ProjectFolder } from '../types/music';
import { BLUEPRINT_LIMITS } from '../utils/validation';

interface SaveChordModalProps {
  isOpen: boolean;
  onClose: () => void;
  folders: ProjectFolder[];
  defaultFolderId: string;
  initialData: {
    id?: string;
    name: string;
    symbol: string;
    instrument: InstrumentType;
    tuning: string;
    notes: string[];
    midiNotes: number[];
    frets: number[];
    annotation: string;
  };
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

export function SaveChordModal({
  isOpen,
  onClose,
  folders,
  defaultFolderId,
  initialData,
  onCreateFolder,
  onSaveChord,
}: SaveChordModalProps) {
  const [name, setName] = useState(initialData.name);
  const [folderId, setFolderId] = useState(defaultFolderId);
  const [annotation, setAnnotation] = useState(initialData.annotation);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [folderError, setFolderError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setName(initialData.name);
      setFolderId(defaultFolderId || folders[0]?.id || '');
      setAnnotation(initialData.annotation);
      setError(null);
      setCreatingFolder(false);
      setNewFolderName('');
      setFolderError(null);
    }
  }, [isOpen, initialData, defaultFolderId, folders]);

  if (!isOpen) return null;

  const handleQuickCreateFolder = async () => {
    setFolderError(null);
    const res = await onCreateFolder({
      name: newFolderName,
      description: 'Pasta criada ao salvar acorde.',
      colorTag: 'amber',
    });
    if (!res.ok) {
      setFolderError(res.error);
      return;
    }
    setFolderId(res.folder.id);
    setNewFolderName('');
    setCreatingFolder(false);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const res = await onSaveChord({
        id: initialData.id,
        folderId,
        name,
        symbol: initialData.symbol,
        instrument: initialData.instrument,
        tuning: initialData.tuning,
        notes: initialData.notes,
        midiNotes: initialData.midiNotes,
        frets: initialData.frets,
        annotation,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="save-chord-title"
    >
      <div className="studio-card max-w-md w-full p-6 shadow-xl">
        <div className="flex items-center justify-between gap-4 mb-4">
          <div>
            <h2 id="save-chord-title" className="text-lg font-semibold text-[var(--studio-text)]">
              {initialData.id ? 'Editar acorde salvo' : 'Salvar acorde no projeto'}
            </h2>
            <p className="text-xs text-[var(--studio-muted)] mt-0.5">
              Cifra detectada: <strong className="font-mono text-[var(--studio-text)]">{initialData.symbol}</strong>
              {' · '}
              {initialData.notes.join(' · ')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela"
            className="p-1.5 rounded-lg text-[var(--studio-muted)] hover:bg-[var(--studio-subtle)] hover:text-[var(--studio-text)] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="chord-name-input" className="block text-xs font-medium text-[var(--studio-text)] mb-1.5">
              Nome ou identificação personalizada
            </label>
            <input
              id="chord-name-input"
              type="text"
              value={name}
              maxLength={BLUEPRINT_LIMITS.CHORD_NAME_MAX}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: Cmaj9 da Introdução"
              className="w-full px-3 py-2 text-sm bg-[var(--studio-surface)] text-[var(--studio-text)] border border-[var(--studio-border)] rounded-lg focus:outline-none focus:border-[var(--studio-accent)]"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="chord-folder-select" className="block text-xs font-medium text-[var(--studio-text)]">
                Pasta do projeto
              </label>
              <button
                type="button"
                onClick={() => setCreatingFolder((prev) => !prev)}
                className="inline-flex items-center gap-1 text-xs font-medium text-[var(--studio-accent)] hover:underline"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                {creatingFolder ? 'Cancelar nova pasta' : 'Nova pasta'}
              </button>
            </div>

            {creatingFolder ? (
              <div className="p-3 bg-[var(--studio-subtle)] border border-[var(--studio-border)] rounded-lg space-y-2">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newFolderName}
                    maxLength={BLUEPRINT_LIMITS.FOLDER_NAME_MAX}
                    onChange={(e) => setNewFolderName(e.target.value)}
                    placeholder="Nome da nova pasta..."
                    aria-label="Nome da nova pasta"
                    className="flex-1 px-3 py-1.5 text-sm bg-[var(--studio-surface)] text-[var(--studio-text)] border border-[var(--studio-border)] rounded-lg focus:outline-none focus:border-[var(--studio-accent)]"
                  />
                  <button
                    type="button"
                    onClick={handleQuickCreateFolder}
                    className="px-3 py-1.5 text-xs font-medium studio-btn-accent rounded-lg whitespace-nowrap shrink-0"
                  >
                    Criar
                  </button>
                </div>
                {folderError && <p className="text-xs text-red-600 dark:text-red-400">{folderError}</p>}
              </div>
            ) : (
              <select
                id="chord-folder-select"
                value={folderId}
                onChange={(e) => setFolderId(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[var(--studio-surface)] text-[var(--studio-text)] border border-[var(--studio-border)] rounded-lg focus:outline-none focus:border-[var(--studio-accent)]"
              >
                {folders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div>
            <label htmlFor="chord-annotation-input" className="block text-xs font-medium text-[var(--studio-text)] mb-1.5">
              Anotações (dedilhado, posição, música)
            </label>
            <textarea
              id="chord-annotation-input"
              rows={3}
              maxLength={BLUEPRINT_LIMITS.ANNOTATION_MAX}
              value={annotation}
              onChange={(e) => setAnnotation(e.target.value)}
              placeholder="Ex.: Usar pestana leve na casa 3 ou deixar corda Si solta."
              className="w-full px-3 py-2 text-sm bg-[var(--studio-surface)] text-[var(--studio-text)] border border-[var(--studio-border)] rounded-lg focus:outline-none focus:border-[var(--studio-accent)] resize-none"
            />
          </div>

          {error && (
            <div role="alert" className="p-2.5 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-lg text-xs text-red-800 dark:text-red-200">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-[var(--studio-text)] bg-[var(--studio-subtle)] rounded-lg hover:opacity-90 transition-opacity"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium studio-btn-accent rounded-lg disabled:opacity-50 transition-colors"
            >
              {saving ? 'Salvando...' : 'Salvar Acorde'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
