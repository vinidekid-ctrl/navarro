import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Check,
  Copy,
  FileDown,
  FilePlus2,
  FolderPlus,
  Minus,
  Play,
  Plus,
  Save,
  Square,
  Trash2,
} from 'lucide-react';
import type {
  FolderColorTag,
  ProjectFolder,
  SavedTablature,
  TabInstrumentType,
  TabStep,
} from '../types/music';
import type { LanguageCode, TranslationBundle } from '../i18n/translations';
import { BASS_TUNINGS, GUITAR_TUNINGS, getTuningById } from '../theory/notes';
import {
  createEmptyTabSteps,
  exportTabToAscii,
  getGridStepTicks,
  getMeasureTicks,
  migrateLegacyTabSteps,
  normalizeTabCell,
  parseFretFromCell,
} from '../theory/tablature';
import { BLUEPRINT_LIMITS } from '../utils/validation';
import { audioEngine } from '../audio/synth';
import { exportSingleTablaturePdf } from '../utils/pdfExport';

interface TablatureEditorViewProps {
  t: TranslationBundle;
  language: LanguageCode;
  folders: ProjectFolder[];
  tablatures: SavedTablature[];
  activeTabId: string | null;
  onSelectSavedTab: (tab: SavedTablature | null) => void;
  onCreateFolder: (input: {
    name: string;
    description: string;
    colorTag: FolderColorTag;
  }) => Promise<{ ok: true; folder: ProjectFolder } | { ok: false; error: string }>;
  onSaveTablature: (input: {
    id?: string;
    folderId: string;
    title: string;
    instrument: TabInstrumentType;
    tuning: string;
    stringCount: 4 | 5 | 6;
    bpm: number;
    timeSignature: { numerator: number; denominator: 2 | 4 | 8 | 16 };
    subdivision: 4 | 8 | 16 | 32 | 64;
    steps: TabStep[];
    annotation: string;
  }) => Promise<{ ok: true; tablature: SavedTablature } | { ok: false; error: string }>;
  onDeleteTablature: (tabId: string) => Promise<void>;
  embedded?: boolean;
}

const TECHNIQUES = [
  { token: 'h', label: 'h (Hammer)' },
  { token: 'p', label: 'p (Pull-off)' },
  { token: '/', label: '/ (Slide)' },
  { token: 'b', label: 'b (Bend)' },
  { token: '~', label: '~ (Vibrato)' },
  { token: 'x', label: '× (Mute)' },
];

export function TablatureEditorView({
  t,
  language,
  folders,
  tablatures,
  activeTabId,
  onSelectSavedTab,
  onCreateFolder,
  onSaveTablature,
  onDeleteTablature,
  embedded = false,
}: TablatureEditorViewProps) {
  const loadedTab = useMemo(
    () => tablatures.find((item) => item.id === activeTabId) ?? null,
    [tablatures, activeTabId]
  );

  const [editingId, setEditingId] = useState<string | undefined>(loadedTab?.id);
  const [title, setTitle] = useState(loadedTab?.title ?? t.tablature.newTab);
  const [folderId, setFolderId] = useState(loadedTab?.folderId ?? folders[0]?.id ?? '');
  const [instrument, setInstrument] = useState<TabInstrumentType>(
    loadedTab?.instrument ?? 'guitar'
  );
  const [tuningId, setTuningId] = useState(loadedTab?.tuning ?? 'guitar-standard');
  const [bpm, setBpm] = useState(loadedTab?.bpm ?? 96);
  const [timeSignature, setTimeSignature] = useState(loadedTab?.timeSignature ?? { numerator: 4, denominator: 4 as const });
  const [subdivision, setSubdivision] = useState<4 | 8 | 16 | 32 | 64>(loadedTab?.subdivision ?? (loadedTab ? 4 : 16));
  const [selectedDuration, setSelectedDuration] = useState<number>(16);
  const [annotation, setAnnotation] = useState(loadedTab?.annotation ?? '');
  const [steps, setSteps] = useState<TabStep[]>(loadedTab?.steps.length ? (loadedTab.timeSignature ? loadedTab.steps : migrateLegacyTabSteps(loadedTab.steps, loadedTab.stringCount)) : createEmptyTabSteps(6, 64 * 4));

  const [focusedCell, setFocusedCell] = useState<{ stepIdx: number; rowIdx: number } | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playheadIdx, setPlayheadIdx] = useState<number | null>(null);
  const playTimerRef = useRef<number | null>(null);

  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [showAscii, setShowAscii] = useState(false);
  const [copiedAscii, setCopiedAscii] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const embeddedFingerprintRef = useRef('');

  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [folderError, setFolderError] = useState<string | null>(null);

  const justSavedIdRef = useRef<string | null>(null);

  const isEn = language === 'en';
  const currentTuning = useMemo(() => getTuningById(tuningId), [tuningId]);
  const stringCount = currentTuning.openMidi.length as 4 | 5 | 6;

  const embeddedFingerprint = JSON.stringify({ title, instrument, tuningId, bpm, timeSignature, subdivision, steps, annotation });
  useEffect(() => {
    if (!embedded) return;
    if (!embeddedFingerprintRef.current) {
      embeddedFingerprintRef.current = embeddedFingerprint;
      return;
    }
    if (embeddedFingerprintRef.current === embeddedFingerprint || !folderId) return;
    const timer = window.setTimeout(async () => {
      setSaving(true);
      setSaveError(null);
      try {
        const res = await onSaveTablature({
          id: editingId, folderId, title, instrument, tuning: tuningId, stringCount, bpm,
          timeSignature, subdivision, steps, annotation,
        });
        if (!res.ok) {
          setSaveError(res.error);
          return;
        }
        embeddedFingerprintRef.current = embeddedFingerprint;
        justSavedIdRef.current = res.tablature.id;
        setEditingId(res.tablature.id);
        onSelectSavedTab(res.tablature);
      } catch {
        setSaveError(isEn ? 'Could not save tablature.' : 'Não foi possível salvar a tablatura.');
      } finally {
        setSaving(false);
      }
    }, 700);
    return () => window.clearTimeout(timer);
  }, [embedded, embeddedFingerprint, folderId, editingId, instrument, tuningId, stringCount, bpm, timeSignature, subdivision, steps, annotation, title, onSaveTablature, onSelectSavedTab, isEn]);


  useEffect(() => {
    if (loadedTab) {
      const wasJustSaved = justSavedIdRef.current === loadedTab.id;
      justSavedIdRef.current = null;
      setEditingId(loadedTab.id);
      setTitle(loadedTab.title);
      setFolderId(loadedTab.folderId);
      setInstrument(loadedTab.instrument);
      setTuningId(loadedTab.tuning);
      setBpm(loadedTab.bpm);
      setTimeSignature(loadedTab.timeSignature ?? { numerator: 4, denominator: 4 });
      setSubdivision(loadedTab.subdivision ?? 4);
      setSelectedDuration(loadedTab.subdivision ?? 4);
      setAnnotation(loadedTab.annotation);
      const loadedSteps = loadedTab.timeSignature ? loadedTab.steps : migrateLegacyTabSteps(loadedTab.steps, loadedTab.stringCount);
      setSteps(loadedSteps.map((s) => ({ ...s, cells: [...s.cells], durationTicks: s.durationTicks ? [...s.durationTicks] : undefined })));
      if (!wasJustSaved) {
        setSaveError(null);
        setSaveSuccess(null);
      }
    }
  }, [loadedTab]);

  useEffect(() => {
    if (!folderId && folders[0]?.id) {
      setFolderId(folders[0].id);
    }
  }, [folderId, folders]);

  const stopPlayback = () => {
    if (playTimerRef.current !== null) {
      window.clearInterval(playTimerRef.current);
      playTimerRef.current = null;
    }
    setIsPlaying(false);
    setPlayheadIdx(null);
  };

  useEffect(() => {
    return () => {
      if (playTimerRef.current !== null) {
        window.clearInterval(playTimerRef.current);
      }
    };
  }, []);

  const visualStringLabels = useMemo(
    () => [...currentTuning.stringLabels].reverse(),
    [currentTuning]
  );

  const availableTunings = instrument === 'guitar' ? GUITAR_TUNINGS : BASS_TUNINGS;
  const measureTicks = getMeasureTicks(timeSignature);
  const gridStepTicks = getGridStepTicks(subdivision);
  const visibleSteps = useMemo(() => steps.map((step, stepIdx) => ({ step, stepIdx })).filter(({ step, stepIdx }) => stepIdx % gridStepTicks === 0 || step.cells.some(Boolean)), [steps, gridStepTicks]);

  const handleInstrumentChange = (nextInst: TabInstrumentType) => {
    stopPlayback();
    setInstrument(nextInst);
    const defaultTuning = nextInst === 'guitar' ? GUITAR_TUNINGS[0] : BASS_TUNINGS[0];
    setTuningId(defaultTuning.id);
    const nextCount = defaultTuning.openMidi.length as 4 | 5 | 6;
    setSteps((prev) =>
      prev.map((step) => ({
        ...step,
        cells: Array.from({ length: nextCount }, (_, r) => step.cells[r] ?? ''),
      }))
    );
  };

  const handleTuningChange = (nextTuningId: string) => {
    stopPlayback();
    setTuningId(nextTuningId);
    const preset = getTuningById(nextTuningId);
    const nextCount = preset.openMidi.length as 4 | 5 | 6;
    setSteps((prev) =>
      prev.map((step) => ({
        ...step,
        cells: Array.from({ length: nextCount }, (_, r) => step.cells[r] ?? ''),
      }))
    );
  };

  const handleCellChange = (stepIdx: number, rowIdx: number, raw: string) => {
    const cleaned = normalizeTabCell(raw);
    setSteps((prev) =>
      prev.map((step, idx) => {
        if (idx !== stepIdx) return step;
        const nextCells = [...step.cells];
        nextCells[rowIdx] = cleaned;
        const nextDurations = Array.from({ length: stringCount }, (_, row) => step.durationTicks?.[row] ?? 0);
        nextDurations[rowIdx] = cleaned ? 64 / selectedDuration : 0;
        return { ...step, cells: nextCells, durationTicks: nextDurations };
      })
    );
  };

  const handleStepLabelChange = (stepIdx: number, val: string) => {
    setSteps((prev) =>
      prev.map((step, idx) =>
        idx === stepIdx ? { ...step, label: val.slice(0, 16) || undefined } : step
      )
    );
  };

  const handleAppendTechnique = (token: string) => {
    if (!focusedCell) return;
    const { stepIdx, rowIdx } = focusedCell;
    const current = steps[stepIdx]?.cells[rowIdx] ?? '';
    const nextVal = token === 'x' ? 'x' : normalizeTabCell(`${current}${token}`);
    handleCellChange(stepIdx, rowIdx, nextVal);
  };

  const handleAddMeasure = () => {
    if (steps.length + measureTicks > BLUEPRINT_LIMITS.STEPS_MAX) return;
    setSteps((prev) => [...prev, ...createEmptyTabSteps(stringCount, measureTicks)]);
  };

  const handleRemoveMeasure = () => {
    if (steps.length <= measureTicks) return;
    setSteps((prev) => prev.slice(0, prev.length - measureTicks));
  };

  const handleTimeSignatureChange = (value: string) => {
    const [numerator, denominator] = value.split('/').map(Number);
    const nextSignature = { numerator, denominator: denominator as 2 | 4 | 8 | 16 };
    const nextMeasureTicks = getMeasureTicks(nextSignature);
    setTimeSignature(nextSignature);
    setSteps((prev) => {
      const measures = Math.max(1, Math.ceil(prev.length / nextMeasureTicks));
      const nextLength = Math.min(BLUEPRINT_LIMITS.STEPS_MAX, measures * nextMeasureTicks);
      return Array.from({ length: nextLength }, (_, index) => prev[index] ?? { cells: Array.from({ length: stringCount }, () => '') });
    });
  };

  const handleDurationChange = (value: number) => {
    setSelectedDuration(value);
    if (!focusedCell || !steps[focusedCell.stepIdx]?.cells[focusedCell.rowIdx]) return;
    setSteps((prev) => prev.map((step, idx) => {
      if (idx !== focusedCell.stepIdx) return step;
      const durations = Array.from({ length: stringCount }, (_, row) => step.durationTicks?.[row] ?? 0);
      durations[focusedCell.rowIdx] = 64 / value;
      return { ...step, durationTicks: durations };
    }));
  };

  const handleNewTab = () => {
    stopPlayback();
    onSelectSavedTab(null);
    setEditingId(undefined);
    setTitle(t.tablature.newTab);
    setAnnotation('');
    setTimeSignature({ numerator: 4, denominator: 4 });
    setSubdivision(16);
    setSelectedDuration(16);
    setSteps(createEmptyTabSteps(stringCount, 64 * 4));
    setSaveError(null);
    setSaveSuccess(null);
  };

  const handleTogglePlay = () => {
    if (isPlaying) {
      stopPlayback();
      return;
    }
    const clampedBpm = Math.max(30, Math.min(260, Number(bpm) || 96));
    const stepMs = Math.round((60 / clampedBpm * 4 / 64) * 1000);
    setIsPlaying(true);

    let cursor = 0;
    const tick = () => {
      if (cursor >= steps.length) {
        stopPlayback();
        return;
      }
      setPlayheadIdx(cursor);
      const step = steps[cursor];
      step.cells.forEach((cell, rowIdx) => {
        const fret = parseFretFromCell(cell);
        if (fret === null) return;
        const openMidiIndex = currentTuning.openMidi.length - 1 - rowIdx;
        const midi = currentTuning.openMidi[openMidiIndex] + fret;
        const durationTicks = step.durationTicks?.[rowIdx] ?? gridStepTicks;
        audioEngine.playSingleNote(midi, instrument, 0, Math.max(0.01, durationTicks * stepMs / 1000));
      });
      cursor += 1;
    };

    tick();
    playTimerRef.current = window.setInterval(tick, stepMs);
  };

  const handleQuickCreateFolder = async () => {
    setFolderError(null);
    const res = await onCreateFolder({
      name: newFolderName,
      description: '',
      colorTag: 'teal',
    });
    if (!res.ok) {
      setFolderError(res.error);
      return;
    }
    setFolderId(res.folder.id);
    setNewFolderName('');
    setCreatingFolder(false);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaveError(null);
    setSaveSuccess(null);
    setSaving(true);
    try {
      const res = await onSaveTablature({
        id: editingId,
        folderId,
        title,
        instrument,
        tuning: tuningId,
        stringCount,
        bpm,
        timeSignature,
        subdivision,
        steps,
        annotation,
      });
      if (!res.ok) {
        setSaveError(res.error);
        return;
      }
      justSavedIdRef.current = res.tablature.id;
      setEditingId(res.tablature.id);
      onSelectSavedTab(res.tablature);
      setSaveSuccess(t.tablature.savedBanner);
    } finally {
      setSaving(false);
    }
  };

  const handleExportCurrentPdf = () => {
    const nowMs = Date.now();
    exportSingleTablaturePdf(
      {
        id: editingId ?? 'draft-tab',
        ownerId: 'local',
        folderId,
        title: title.trim() || t.tablature.newTab,
        instrument,
        tuning: tuningId,
        stringCount,
        bpm,
        timeSignature,
        subdivision,
        steps,
        annotation,
        createdAtMs: nowMs,
        updatedAtMs: nowMs,
      },
      language
    );
  };

  const asciiOutput = useMemo(
    () => exportTabToAscii(title || 'Tablatura', tuningId, bpm, steps, timeSignature, subdivision),
    [title, tuningId, bpm, steps, timeSignature, subdivision]
  );

  const handleCopyAscii = async () => {
    try {
      await navigator.clipboard.writeText(asciiOutput);
      setCopiedAscii(true);
      window.setTimeout(() => setCopiedAscii(false), 1800);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  return (
    <div className={embedded ? "min-w-0 space-y-4" : "grid grid-cols-1 xl:grid-cols-12 gap-6 items-start"}>
      {/* Main Tab Editor Column */}
      <div className={embedded ? "min-w-0 space-y-4" : "xl:col-span-9 space-y-5"}>
        {/* Top Controls & Playback */}
        <div className="studio-card p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {(!embedded || showAdvanced) && (
              <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex items-center p-1 studio-subtle border rounded-lg">
                  {(
                    [
                      { id: 'guitar', label: t.tablature.guitarLabel },
                      { id: 'bass', label: t.tablature.bassLabel },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleInstrumentChange(item.id)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        instrument === item.id
                          ? 'bg-[var(--studio-surface)] text-[var(--studio-text)] shadow-xs'
                          : 'text-[var(--studio-muted)] hover:text-[var(--studio-text)]'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

              <select
                  aria-label={t.controls.tuning}
                  value={tuningId}
                  onChange={(e) => handleTuningChange(e.target.value)}
                  className="px-3 py-1.5 text-xs font-medium studio-subtle border rounded-lg text-[var(--studio-text)] focus:outline-none focus:border-[var(--studio-accent)]"
                >
                  {availableTunings.map((tuning) => (
                    <option key={tuning.id} value={tuning.id}>
                      {tuning.name}
                    </option>
                  ))}
                </select>
                <div className="flex items-center gap-1.5">
                  <label htmlFor="tab-bpm-input" className="text-xs text-[var(--studio-muted)]">
                    BPM:
                  </label>
                  <input
                    id="tab-bpm-input"
                    type="number"
                    min={BLUEPRINT_LIMITS.BPM_MIN}
                    max={BLUEPRINT_LIMITS.BPM_MAX}
                    value={bpm}
                    onChange={(e) => setBpm(Number(e.target.value))}
                    className="w-16 px-2 py-1 text-xs font-mono tabular-nums studio-subtle border rounded-md text-[var(--studio-text)]"
                  />
                </div>
                <div className="flex items-center gap-1.5">
                  <label htmlFor="tab-meter" className="text-xs text-[var(--studio-muted)]">Compasso</label>
                  <select id="tab-meter" value={`${timeSignature.numerator}/${timeSignature.denominator}`} onChange={(e) => handleTimeSignatureChange(e.target.value)} className="px-2 py-1 text-xs studio-subtle border rounded-md text-[var(--studio-text)]">
                    {['2/4','3/4','4/4','5/4','6/8','7/8','9/8','12/8'].map((meter) => <option key={meter} value={meter}>{meter}</option>)}
                  </select>
                </div>
                <div className="flex items-center gap-1.5">
                  <label htmlFor="tab-grid" className="text-xs text-[var(--studio-muted)]">Grade</label>
                  <select id="tab-grid" value={subdivision} onChange={(e) => setSubdivision(Number(e.target.value) as 4 | 8 | 16 | 32 | 64)} className="px-2 py-1 text-xs studio-subtle border rounded-md text-[var(--studio-text)]">
                    {[4,8,16,32,64].map((value) => <option key={value} value={value}>1/{value}</option>)}
                  </select>
                </div>
              </div>
              )}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleTogglePlay}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                  isPlaying
                    ? 'bg-[var(--studio-text)] text-[var(--studio-surface)]'
                    : 'bg-[var(--studio-secondary)] text-white hover:opacity-90'
                }`}
              >
                {isPlaying ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                {isPlaying ? t.tablature.stopTab : t.tablature.playTab}
              </button>
              <button
                type="button"
                onClick={handleExportCurrentPdf}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium studio-subtle text-[var(--studio-text)] border rounded-lg hover:opacity-85 transition-opacity whitespace-nowrap"
              >
                <FileDown className="w-3.5 h-3.5 text-[var(--studio-accent)]" />
                {t.controls.exportPdf}
              </button>
              <button
                type="button"
                onClick={() => setShowAscii((v) => !v)}
                className="px-3 py-2 text-xs font-medium studio-subtle text-[var(--studio-text)] border rounded-lg hover:opacity-85 transition-opacity whitespace-nowrap"
              >
                {showAscii ? t.tablature.hideAscii : t.tablature.showAscii}
              </button>
              <button
                type="button"
                onClick={handleNewTab}
                className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-[var(--studio-muted)] border border-[var(--studio-border)] rounded-lg hover:text-[var(--studio-text)] hover:bg-[var(--studio-subtle)] transition-colors whitespace-nowrap"
              >
                <FilePlus2 className="w-3.5 h-3.5" />
                {t.tablature.newTab}
              </button>
            </div>
          </div>

          {/* Quick Techniques & Measure Controls */}
          {(!embedded || showAdvanced) && (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[var(--studio-border)]">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-[var(--studio-muted)] mr-1">
                  {t.tablature.techniquesLabel}
                </span>
                <label className="text-xs text-[var(--studio-muted)] ml-2" htmlFor="tab-duration">Duração</label>
                <select id="tab-duration" value={selectedDuration} onChange={(e) => handleDurationChange(Number(e.target.value))} className="px-2 py-1 text-xs studio-subtle border rounded-md text-[var(--studio-text)]">
                  {[1,2,4,8,16,32,64].map((value) => <option key={value} value={value}>1/{value}</option>)}
                </select>
                {TECHNIQUES.map((tech) => (
                  <button
                    key={tech.token}
                    type="button"
                    disabled={!focusedCell}
                    onClick={() => handleAppendTechnique(tech.token)}
                    className="px-2 py-1 text-[11px] font-mono studio-subtle border rounded text-[var(--studio-text)] hover:border-[var(--studio-accent)] disabled:opacity-40 transition-colors"
                  >
                    {tech.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs font-mono text-[var(--studio-muted)] tabular-nums">
                  {Math.ceil(steps.length / measureTicks)} compassos
                </span>
                <button
                  type="button"
                  onClick={handleRemoveMeasure}
                  disabled={steps.length <= measureTicks}
                  aria-label={`- ${t.tablature.measureBtn}`}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs border border-[var(--studio-border)] rounded-md text-[var(--studio-text)] hover:bg-[var(--studio-subtle)] disabled:opacity-40"
                >
                  <Minus className="w-3.5 h-3.5" />
                  {t.tablature.measureBtn}
                </button>
                <button
                  type="button"
                  onClick={handleAddMeasure}
                  disabled={steps.length + measureTicks > BLUEPRINT_LIMITS.STEPS_MAX}
                  aria-label={`+ ${t.tablature.measureBtn}`}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs border border-[var(--studio-border)] rounded-md text-[var(--studio-text)] hover:bg-[var(--studio-subtle)] disabled:opacity-40"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {t.tablature.measureBtn}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Interactive Tablature Grid */}
        <div className="studio-card p-4 sm:p-5">
          <div className="overflow-x-auto studio-scroll pb-2">
            <div className="inline-flex flex-col min-w-max">
              {/* Chord label header row */}
              <div className="flex items-center mb-1.5">
                <div className="w-10 shrink-0 text-[10px] font-mono text-[var(--studio-muted)]">
                  Tab
                </div>
                {visibleSteps.map(({ step, stepIdx }) => (
                  <div
                    key={`lbl-${stepIdx}`}
                    className={`w-11 shrink-0 px-0.5 ${
                      stepIdx > 0 && stepIdx % measureTicks === 0
                        ? 'ml-2 pl-2 border-l-2 border-[var(--studio-border)]'
                        : ''
                    }`}
                  >
                    <input
                      type="text"
                      value={step.label ?? ''}
                      onChange={(e) => handleStepLabelChange(stepIdx, e.target.value)}
                      placeholder={t.tablature.chordPlaceholder}
                      aria-label={`Chord label ${stepIdx + 1}`}
                      className="w-full text-center text-[11px] font-display font-semibold text-[var(--studio-accent)] bg-transparent border-b border-transparent focus:border-[var(--studio-accent)] focus:outline-none placeholder:text-[var(--studio-muted)]"
                    />
                  </div>
                ))}
              </div>

              {/* String rows */}
              {visualStringLabels.map((label, rowIdx) => (
                <div key={`row-${rowIdx}`} className="flex items-center h-9 relative">
                  <div className="w-10 shrink-0 font-mono text-xs font-semibold text-[var(--studio-text)] border-r-2 border-[var(--studio-text)] pr-2 text-right">
                    {label}
                  </div>
                  {visibleSteps.map(({ step, stepIdx }) => {
                    const isMeasureStart = stepIdx > 0 && stepIdx % measureTicks === 0;
                    const isCurrentPlayhead = playheadIdx === stepIdx;
                    const isFocused =
                      focusedCell?.stepIdx === stepIdx && focusedCell?.rowIdx === rowIdx;

                    return (
                      <div
                        key={`cell-${rowIdx}-${stepIdx}`}
                        className={`w-11 h-full shrink-0 flex items-center justify-center relative ${
                          isMeasureStart
                            ? 'ml-2 pl-2 border-l-2 border-[var(--studio-border)]'
                            : ''
                        } ${isCurrentPlayhead ? 'bg-[var(--studio-accent-soft)]' : ''}`}
                      >
                        <div className="absolute inset-x-0 h-[1px] bg-[var(--studio-border)] pointer-events-none" />
                        <input
                          type="text"
                          value={step.cells[rowIdx] ?? ''}
                          onFocus={() => {
                            setFocusedCell({ stepIdx, rowIdx });
                            if (step.cells[rowIdx]) {
                              const durationTicks = step.durationTicks?.[rowIdx] ?? gridStepTicks;
                              const durationDenominator = 64 / durationTicks;
                              if ([1, 2, 4, 8, 16, 32, 64].includes(durationDenominator)) {
                                setSelectedDuration(durationDenominator);
                              }
                            }
                          }}
                          onChange={(e) => handleCellChange(stepIdx, rowIdx, e.target.value)}
                          aria-label={`Corda ${label} tempo ${stepIdx + 1}`}
                          placeholder="-"
                          className={`relative z-10 w-9 h-7 text-center font-mono text-xs font-semibold rounded transition-colors focus:outline-none ${
                            step.cells[rowIdx]
                              ? 'bg-[var(--studio-subtle)] text-[var(--studio-text)] border border-[var(--studio-border)]'
                              : 'bg-transparent text-[var(--studio-muted)] hover:bg-[var(--studio-subtle)]'
                          } ${isFocused ? 'ring-2 ring-[var(--studio-accent)]/40 border-[var(--studio-accent)] bg-[var(--studio-surface)]' : ''}`}
                        />
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>

          {showAscii && (
            <div className="mt-4 pt-4 border-t border-[var(--studio-border)] space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[var(--studio-text)]">
                  {t.tablature.asciiTitle}
                </span>
                <button
                  type="button"
                  onClick={handleCopyAscii}
                  className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium bg-[var(--studio-text)] text-[var(--studio-surface)] rounded-md hover:opacity-90"
                >
                  {copiedAscii ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedAscii ? t.tablature.copiedAscii : t.tablature.copyAscii}
                </button>
              </div>
              <pre className="p-3 studio-subtle border border-[var(--studio-border)] text-[var(--studio-text)] text-xs font-mono rounded-lg overflow-x-auto leading-relaxed">
                {asciiOutput}
              </pre>
            </div>
          )}
        </div>

        {!embedded ? (
          <form onSubmit={handleSave} className="studio-card p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-[var(--studio-text)]">
                {editingId ? t.tablature.updateHeading : t.tablature.saveHeading}
              </h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="tab-title-input"
                  className="block text-xs font-medium text-[var(--studio-text)] mb-1.5"
                >
                  {t.tablature.titleLabel}
                </label>
                <input
                  id="tab-title-input"
                  type="text"
                  maxLength={BLUEPRINT_LIMITS.TAB_TITLE_MAX}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={t.tablature.titlePlaceholder}
                  className="w-full px-3 py-2 text-sm studio-subtle border rounded-lg text-[var(--studio-text)] focus:outline-none focus:border-[var(--studio-accent)]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="tab-folder-select"
                    className="block text-xs font-medium text-[var(--studio-text)]"
                  >
                    {t.tablature.folderLabel}
                  </label>
                  <button
                    type="button"
                    onClick={() => setCreatingFolder((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[var(--studio-accent)] hover:underline"
                  >
                    <FolderPlus className="w-3.5 h-3.5" />
                    {creatingFolder ? t.tablature.cancel : t.tablature.newFolder}
                  </button>
                </div>

                {creatingFolder ? (
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newFolderName}
                      onChange={(e) => setNewFolderName(e.target.value)}
                      placeholder={t.tablature.newFolder}
                      aria-label={t.tablature.newFolder}
                      className="flex-1 px-3 py-2 text-sm studio-subtle border rounded-lg text-[var(--studio-text)] focus:outline-none focus:border-[var(--studio-accent)]"
                    />
                    <button
                      type="button"
                      onClick={handleQuickCreateFolder}
                      className="px-3 py-2 text-xs font-medium bg-[var(--studio-text)] text-[var(--studio-surface)] rounded-lg"
                    >
                      {t.tablature.create}
                    </button>
                  </div>
                ) : (
                  <select
                    id="tab-folder-select"
                    value={folderId}
                    onChange={(e) => setFolderId(e.target.value)}
                    className="w-full px-3 py-2 text-sm studio-subtle border rounded-lg text-[var(--studio-text)] focus:outline-none focus:border-[var(--studio-accent)]"
                  >
                    {folders.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                )}
                {folderError && <p className="text-xs text-red-600 dark:text-red-400 mt-1">{folderError}</p>}
              </div>
            </div>

            <div>
              <label
                htmlFor="tab-annotation-input"
                className="block text-xs font-medium text-[var(--studio-text)] mb-1.5"
              >
                {t.tablature.notesLabel}
              </label>
              <textarea
                id="tab-annotation-input"
                rows={2}
                maxLength={BLUEPRINT_LIMITS.ANNOTATION_MAX}
                value={annotation}
                onChange={(e) => setAnnotation(e.target.value)}
                placeholder={t.tablature.notesPlaceholder}
                className="w-full px-3 py-2 text-sm studio-subtle border rounded-lg text-[var(--studio-text)] focus:outline-none focus:border-[var(--studio-accent)] resize-none"
              />
            </div>

            {saveError && (
              <div
                role="alert"
                className="p-2.5 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 rounded-lg text-xs text-red-800 dark:text-red-200"
              >
                {saveError}
              </div>
            )}
            {saveSuccess && (
              <div className="p-2.5 bg-[var(--studio-success-soft)] border border-[var(--studio-secondary)]/30 rounded-lg text-xs text-[var(--studio-secondary)]">
                {saveSuccess}
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium studio-btn-accent rounded-lg disabled:opacity-50 transition-colors"
              >
                <Save className="w-4 h-4" />
                {saving
                  ? t.tablature.saving
                  : editingId
                    ? t.tablature.saveUpdates
                    : t.tablature.saveTabBtn}
              </button>
            </div>
          </form>

        ) : (
          <div className="flex items-center justify-between px-1 text-xs text-[var(--studio-muted)]">
            <span>{saving ? (isEn ? 'Saving…' : 'Salvando…') : saveError ?? (isEn ? 'Automatic saving' : 'Salvamento automático ativo')}</span>
            <button type="button" onClick={() => setShowAdvanced((value) => !value)} className="underline underline-offset-2">
              {showAdvanced ? (isEn ? 'Hide settings' : 'Ocultar ajustes') : (isEn ? 'Instrument & settings' : 'Instrumento e ajustes')}
            </button>
          </div>
        )}
      </div>

      {!embedded && (
      <aside className="xl:col-span-3 studio-card p-4 space-y-3">
        <div className="flex items-center justify-between border-b border-[var(--studio-border)] pb-3">
          <h3 className="text-sm font-semibold text-[var(--studio-text)]">
            {t.tablature.savedSidebarTitle}
          </h3>
          <span className="text-xs font-mono text-[var(--studio-muted)] tabular-nums">
            {tablatures.length}
          </span>
        </div>

        {tablatures.length === 0 ? (
          <p className="text-xs text-[var(--studio-muted)] py-4">
            {t.tablature.emptySidebar}
          </p>
        ) : (
          <div className="space-y-2.5 max-h-[640px] overflow-y-auto studio-scroll pr-1">
            {tablatures.map((tab) => {
              const folderName = folders.find((f) => f.id === tab.folderId)?.name ?? '';
              const isSelected = editingId === tab.id;
              return (
                <div
                  key={tab.id}
                  className={`border rounded-lg p-3 transition-colors ${
                    isSelected
                      ? 'border-[var(--studio-accent)] bg-[var(--studio-accent-soft)]'
                      : 'border-[var(--studio-border)] studio-subtle hover:opacity-90'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectSavedTab(tab)}
                      className="text-left flex-1 min-w-0"
                    >
                      <div className="text-sm font-semibold text-[var(--studio-text)] truncate">
                        {tab.title}
                      </div>
                      <div className="text-[11px] text-[var(--studio-muted)] mt-0.5">
                        {tab.instrument === 'guitar' ? t.controls.guitar : t.controls.bass} ·{' '}
                        {tab.bpm} BPM {folderName ? `· ${folderName}` : ''}
                      </div>
                    </button>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => exportSingleTablaturePdf(tab, language)}
                        aria-label={`${t.controls.exportPdf} ${tab.title}`}
                        title={t.controls.exportPdf}
                        className="p-1 text-[var(--studio-muted)] hover:text-[var(--studio-text)] rounded transition-colors"
                      >
                        <FileDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (editingId === tab.id) handleNewTab();
                          void onDeleteTablature(tab.id);
                        }}
                        aria-label={`Delete ${tab.title}`}
                        className="p-1 text-[var(--studio-muted)] hover:text-red-600 dark:hover:text-red-400 rounded transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </aside>
      )}
    </div>
  );
}
