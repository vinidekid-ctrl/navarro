import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, Eye, ExternalLink, FileDown, FilePlus2, Minus, Music2, Plus, Save, SlidersHorizontal, X } from 'lucide-react';
import { jsPDF } from 'jspdf';
import type { MaterialRecord, WorkspaceSnapshot } from '../../../shared/domain';
import { migrateCifraLabWorkspace } from '../../../shared/domain';
import { IndexedDbWorkspaceStore } from '../../../shared/storage/indexedDbWorkspaceStore';
import type { SavedTablature, TabInstrumentType, TabStep } from '../types/music';
import type { LanguageCode, TranslationBundle } from '../i18n/translations';
import { exportTabToAscii, getMeasureTicks } from '../theory/tablature';
import { createDocumentTabData, DocumentTablatureBlock, type DocumentTabData } from './DocumentTablatureBlock';
import { ChordDiagramMini } from './ChordDiagramMini';
import { searchChordLibrary } from '../theory/chordLibrary';
import { translateChordVariation } from '../i18n/musicLabels';

type ChordAnchor = { id: string; offset: number; symbol: string; pending?: boolean; voicing?: { instrument: 'guitar' | 'bass' | 'piano'; tuningId: string; variationLabel: string; frets: number[]; midiNotes: number[]; notes: string[] } };
type DocumentChordDiagram = { id: string; symbol: string; instrument: 'guitar' | 'bass' | 'piano'; tuningId: string; variationLabel: string; frets: number[]; midiNotes: number[]; notes: string[] };
type DocumentBlock = { id: string; type: 'tablature'; tabId?: string | null; tab?: DocumentTabData; offset: number };
type MusicDocumentPayload = {
  format: 'navarro.music-document.v1';
  lyrics: string;
  chords: ChordAnchor[];
  blocks: DocumentBlock[];
  key: string;
  timeSignature: string;
  fontSize: number;
  externalMusicUrl?: string;
};

interface MusicDocumentEditorProps {
  t: TranslationBundle;
  language: LanguageCode;
  material: MaterialRecord | null;
  onSaved: (material: MaterialRecord) => void | Promise<void>;
  onNewSong: () => void;
  onBackToLibrary: () => void;
  tablatures: SavedTablature[];
  onSaveTablature: (input: {
    id?: string; folderId: string; title: string; instrument: TabInstrumentType; tuning: string;
    stringCount: 4 | 5 | 6; bpm: number; timeSignature: { numerator: number; denominator: 2 | 4 | 8 | 16 };
    subdivision: 4 | 8 | 16 | 32 | 64; steps: TabStep[]; annotation: string;
  }) => Promise<{ ok: true; tablature: SavedTablature } | { ok: false; error: string }>;
  onDeleteTablature: (tabId: string) => Promise<void>;
  activeToolPanel: ReactNode | null;
  activeToolPanelMode: 'identifier' | 'circle' | null;
  onSelectTool: (tool: 'identifier' | 'circle' | null) => void;
  identifiedChordRequest?: { id: string; symbol: string } | null;
  onChordRequestHandled?: (id: string) => void;
}

const makeId = () => globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2);
const COMMON_CHORDS = ['C', 'Cm', 'C7', 'Cmaj7', 'Cadd9', 'Dm', 'Dm7', 'D7', 'Em', 'Em7', 'E7', 'F', 'Fmaj7', 'Fm', 'G', 'G7', 'Gmaj7', 'Am', 'Am7', 'A7', 'Bb', 'Bdim'];
const PAGE_LINE_HEIGHT = 36;
const PAGE_CONTENT_HEIGHT = 900;
const FIRST_PAGE_CONTENT_HEIGHT = 820;
const TAB_MEASURE_HEIGHT = 154;
const TAB_HEADER_HEIGHT = 28;
const TAB_CONTROLS_HEIGHT = 30;
const TAB_FRAGMENT_SPACING = 32;
const TAB_CONTINUATION_LABEL_HEIGHT = 18;
// A4 content width: 794px page minus 66px margins on both sides.

type DocumentPagePart =
  | { kind: 'text'; start: number; end: number; text: string }
  | { kind: 'chords'; entries: DocumentChordDiagram[] }
  | { kind: 'block'; block: DocumentBlock; measureStart: number; measureEnd: number; showHeader: boolean; showControls: boolean; continued: boolean };
type DocumentPage = { parts: DocumentPagePart[] };

function readDocument(material: MaterialRecord | null): MusicDocumentPayload {
  const raw = material?.content?.payload;
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const value = raw as Record<string, unknown>;
    if (value.format === 'navarro.music-document.v1' || value.format === 'navarro.song-chord-sheet.v1') {
      return {
        format: 'navarro.music-document.v1',
        lyrics: typeof value.lyrics === 'string' ? value.lyrics : '',
        chords: Array.isArray(value.chords) ? value.chords as ChordAnchor[] : [],
        blocks: Array.isArray(value.blocks) ? (value.blocks as DocumentBlock[]).map((block) => block.tab ? { ...block, tab: { ...block.tab, subdivision: 32 } } : block) : [],
        key: typeof value.key === 'string' ? value.key : 'C',
        timeSignature: typeof value.timeSignature === 'string' ? value.timeSignature : '4/4',
        fontSize: typeof value.fontSize === 'number' ? Math.min(24, Math.max(9, value.fontSize)) : 13,
        externalMusicUrl: typeof value.externalMusicUrl === 'string' ? value.externalMusicUrl : '',
      };
    }
  }
  return { format: 'navarro.music-document.v1', lyrics: '', chords: [], blocks: [], key: 'C', timeSignature: '4/4', fontSize: 13 };
}

function reconcileOffset(previous: string, next: string, offset: number): { offset: number; pending: boolean } {
  let prefix = 0;
  while (prefix < previous.length && prefix < next.length && previous[prefix] === next[prefix]) prefix += 1;
  let suffix = 0;
  while (suffix < previous.length - prefix && suffix < next.length - prefix &&
    previous[previous.length - 1 - suffix] === next[next.length - 1 - suffix]) suffix += 1;
  const oldSuffixStart = previous.length - suffix;
  const delta = next.length - previous.length;
  if (offset <= prefix) return { offset, pending: false };
  if (offset >= oldSuffixStart) return { offset: Math.max(0, offset + delta), pending: false };
  return { offset, pending: true };
}

function emptySnapshot(): WorkspaceSnapshot {
  return migrateCifraLabWorkspace({ folders: [], chords: [], tablatures: [] });
}

function sanitizeFileName(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'navarro-documento-musical';
}

export function MusicDocumentEditor({
  language, material, onSaved, onNewSong, onBackToLibrary, tablatures,
  activeToolPanel, activeToolPanelMode, onSelectTool, identifiedChordRequest, onChordRequestHandled,
}: MusicDocumentEditorProps) {
  const isEn = language === 'en';
  const initial = useMemo(() => readDocument(material), [material?.id]);
  const [title, setTitle] = useState(material?.title ?? '');
  const [artist, setArtist] = useState(material?.artist ?? '');
  const [externalMusicUrl, setExternalMusicUrl] = useState(initial.externalMusicUrl ?? '');
  const [lyrics, setLyrics] = useState(initial.lyrics);
  const [chords, setChords] = useState<ChordAnchor[]>(initial.chords);
  const [showChordDiagrams, setShowChordDiagrams] = useState(true);
  const [chordDiagramsPosition, setChordDiagramsPosition] = useState<'start' | 'end'>('start');
  const [editingChordId, setEditingChordId] = useState<string | null>(null);
  const [chordInstrument, setChordInstrument] = useState<'guitar' | 'bass' | 'piano'>('guitar');
  const [chordVoicingId, setChordVoicingId] = useState('');
  const [blocks, setBlocks] = useState<DocumentBlock[]>(initial.blocks);
  const [key, setKey] = useState(initial.key);
  const [timeSignature, setTimeSignature] = useState(initial.timeSignature);
  const [fontSize, setFontSize] = useState(initial.fontSize);
  const [viewMode, setViewMode] = useState<'edit' | 'preview'>('edit');
  const [isInspectorOpen, setIsInspectorOpen] = useState(false);
  const [cursor, setCursor] = useState(0);
  const [showChordPicker, setShowChordPicker] = useState(false);
  const [chordSearch, setChordSearch] = useState('');
  const [status, setStatus] = useState<'ready' | 'saving' | 'saved' | 'error'>('ready');
  const [error, setError] = useState('');
  const [dirty, setDirty] = useState(false);
  const [ready, setReady] = useState(false);
  const storeRef = useRef<IndexedDbWorkspaceStore | null>(null);
  const inspectorRef = useRef<HTMLElement | null>(null);
  const inspectorToggleRef = useRef<HTMLButtonElement | null>(null);
  const materialIdRef = useRef(material?.id ?? null);
  const textareaRefs = useRef<Array<HTMLTextAreaElement | null>>([]);
  const onSavedRef = useRef(onSaved);
  onSavedRef.current = onSaved;

  useEffect(() => {
    if (!isInspectorOpen) return;
    const dialog = inspectorRef.current;
    if (!dialog) return;
    const getFocusable = () => Array.from(dialog.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    )).filter((element) => element.getAttribute('aria-hidden') !== 'true');
    getFocusable()[0]?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setIsInspectorOpen(false);
        inspectorToggleRef.current?.focus();
        return;
      }
      if (event.key !== 'Tab') return;
      const focusable = getFocusable();
      if (focusable.length === 0) {
        event.preventDefault();
        dialog.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isInspectorOpen]);

  useEffect(() => {
    const store = new IndexedDbWorkspaceStore();
    storeRef.current = store;
    setReady(true);
    return () => { void store.close(); };
  }, []);

  useEffect(() => {
    materialIdRef.current = material?.id ?? null;
    const payload = readDocument(material);
    setTitle(material?.title ?? '');
    setArtist(material?.artist ?? '');
    setExternalMusicUrl(payload.externalMusicUrl ?? '');
    setLyrics(payload.lyrics);
    setChords(payload.chords);
    setBlocks(payload.blocks);
    setKey(payload.key);
    setTimeSignature(payload.timeSignature);
    setFontSize(payload.fontSize);
    setDirty(false);
    setStatus('ready');
    setError('');
  }, [material?.id]);

  const markDirty = () => { setDirty(true); setStatus('ready'); };

  const saveDocument = useCallback(async () => {
    const store = storeRef.current;
    if (!store || !ready) return false;
    if (!lyrics.trim() && !title.trim() && blocks.length === 0 && !externalMusicUrl.trim()) return true;
    if (externalMusicUrl.trim()) {
      try {
        const parsedUrl = new URL(externalMusicUrl.trim());
        if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') throw new Error('Unsupported URL protocol.');
      } catch {
        setStatus('error');
        setError(isEn ? 'Enter a valid music link starting with https:// or http://.' : 'Informe um link válido começando com https:// ou http://.');
        return false;
      }
    }
    setStatus('saving');
    setError('');
    try {
      const id = materialIdRef.current ?? `song_${makeId()}`;
      materialIdRef.current = id;
      const now = new Date().toISOString();
      const saved = await store.updateSnapshot((loaded) => {
        const current = loaded ?? emptySnapshot();
        const previous = current.materials.find((item) => item.id === id);
        const record: MaterialRecord = {
          id, kind: 'song',
          title: title.trim() || (isEn ? 'Untitled song' : 'Música sem título'),
          ...(artist.trim() ? { artist: artist.trim() } : {}),
          owner: previous?.owner ?? { kind: 'local', id: 'local' },
          tags: previous?.tags ?? [],
          createdAt: previous?.createdAt ?? now,
          updatedAt: now,
          revision: (previous?.revision ?? 0) + 1,
          content: JSON.parse(JSON.stringify({
            format: 'navarro.music-document.v1',
            payload: { format: 'navarro.music-document.v1', lyrics, chords, blocks, key, timeSignature, fontSize, ...(externalMusicUrl.trim() ? { externalMusicUrl: externalMusicUrl.trim() } : {}) },
          })) as MaterialRecord['content'],
        };
        return {
          ...current,
          workspace: { ...current.workspace, updatedAt: now },
          materials: previous
            ? current.materials.map((item) => item.id === id ? record : item)
            : [record, ...current.materials],
        };
      });
      const savedRecord = saved.materials.find((item) => item.id === id);
      if (!savedRecord) throw new Error(isEn ? 'The document was not saved.' : 'O documento não foi gravado.');
      materialIdRef.current = id;
      await onSavedRef.current(savedRecord);
      setDirty(false);
      setStatus('saved');
      return true;
    } catch (cause) {
      setStatus('error');
      const message = cause instanceof Error ? cause.message.trim() : '';
      const containsPortuguese = /[áàâãéêíóôõúüç]|\b(não|nao|possível|possivel|salvar|salvo|documento|música|musica|acorde|tablatura|projeto|pasta|armazenamento|falha)\b/i.test(message);
      setError(isEn && containsPortuguese ? 'Could not save this document.' : message || (isEn ? 'Could not save this document.' : 'Não foi possível salvar este documento.'));
      return false;
    }
  }, [ready, lyrics, title, artist, externalMusicUrl, chords, blocks, key, timeSignature, fontSize, isEn]);

  useEffect(() => {
    if (!ready || !dirty) return;
    const timer = window.setTimeout(() => { void saveDocument(); }, 900);
    return () => window.clearTimeout(timer);
  }, [ready, dirty, saveDocument]);

  const rows = useMemo(() => {
    const result: Array<{ text: string; start: number; end: number }> = [];
    let start = 0;
    lyrics.split('\n').forEach((line) => {
      result.push({ text: line, start, end: start + line.length });
      start += line.length + 1;
    });
    return result;
  }, [lyrics]);

  const pages = useMemo(() => {
    const result: DocumentPage[] = [{ parts: [] }];
    let usedHeight = 0;
    let blockIndex = 0;
    const orderedBlocks = [...blocks].sort((a, b) => a.offset - b.offset);
    const capacity = () => result.length === 1 ? FIRST_PAGE_CONTENT_HEIGHT : PAGE_CONTENT_HEIGHT;
    const nextPage = () => {
      result.push({ parts: [] });
      usedHeight = 0;
    };
    const ensureSpace = (height: number) => {
      if (usedHeight > 0 && usedHeight + height > capacity()) nextPage();
    };
    const appendText = (start: number, end: number) => {
      const height = PAGE_LINE_HEIGHT;
      ensureSpace(height);
      const page = result[result.length - 1];
      const previous = page.parts[page.parts.length - 1];
      if (previous?.kind === 'text' && lyrics.slice(previous.end, start) === '\n') {
        previous.end = end;
        previous.text = lyrics.slice(previous.start, end);
      } else {
        page.parts.push({ kind: 'text', start, end, text: lyrics.slice(start, end) });
      }
      usedHeight += height;
    };
    const chordDiagrams: DocumentChordDiagram[] = chords.filter((chord) => chord.voicing).map((chord) => ({ id: chord.id, symbol: chord.symbol, ...chord.voicing! }));
    const appendChordDiagrams = () => {
      if (viewMode !== 'preview' || !showChordDiagrams || chordDiagrams.length === 0) return;
      const height = Math.ceil(chordDiagrams.length / 3) * 142 + 34;
      ensureSpace(height);
      result[result.length - 1].parts.push({ kind: 'chords', entries: chordDiagrams });
      usedHeight += height;
    };

    const appendBlock = (block: DocumentBlock) => {
      const tab = block.tab ?? createDocumentTabData(tablatures.find((item) => item.id === block.tabId) ?? null);
      const measureTicks = getMeasureTicks(tab.timeSignature ?? { numerator: 4, denominator: 4 });
      const measureCount = Math.max(1, Math.ceil(tab.steps.length / measureTicks));

      // One measure is one tablature line. Page breaks happen only between complete lines.
      const measureRows = Array.from({ length: measureCount }, (_, measureIndex) => ({
        start: measureIndex,
        end: measureIndex + 1,
      }));

      let lastTabPageIndex = result.length - 1;
      for (const row of measureRows) {
        const showHeader = row.start === 0;
        const showControls = row.end === measureCount;
        const baseHeight = TAB_MEASURE_HEIGHT + (showHeader ? TAB_HEADER_HEIGHT : 0) + (showControls ? TAB_CONTROLS_HEIGHT : 0);
        let pageIndex = result.length - 1;
        let continued = row.start > 0 && pageIndex > lastTabPageIndex;
        let height = baseHeight + (
          showHeader ? TAB_FRAGMENT_SPACING :
          continued ? TAB_FRAGMENT_SPACING + TAB_CONTINUATION_LABEL_HEIGHT : 0
        );

        if (usedHeight > 0 && usedHeight + height > capacity()) {
          nextPage();
          pageIndex = result.length - 1;
          continued = row.start > 0 && pageIndex > lastTabPageIndex;
          height = baseHeight + (
            showHeader ? TAB_FRAGMENT_SPACING :
            continued ? TAB_FRAGMENT_SPACING + TAB_CONTINUATION_LABEL_HEIGHT : 0
          );
        }

        const page = result[result.length - 1];
        const previous = page.parts[page.parts.length - 1];
        if (previous?.kind === 'block' && previous.block.id === block.id && previous.measureEnd === row.start) {
          previous.measureEnd = row.end;
          previous.showControls = showControls;
        } else {
          page.parts.push({
            kind: 'block', block, measureStart: row.start, measureEnd: row.end,
            showHeader, showControls, continued,
          });
        }
        usedHeight += height;
        lastTabPageIndex = pageIndex;
      }
    };

    if (viewMode === 'preview' && chordDiagramsPosition === 'start') appendChordDiagrams();

    for (const row of rows) {
      let position = row.start;
      let hadBlock = false;
      while (blockIndex < orderedBlocks.length && orderedBlocks[blockIndex].offset <= row.end) {
        const block = orderedBlocks[blockIndex];
        const blockOffset = Math.max(position, Math.min(row.end, block.offset));
        if (blockOffset > position) appendText(position, blockOffset);
        appendBlock(block);
        position = blockOffset;
        hadBlock = true;
        blockIndex += 1;
      }
      if (position < row.end) appendText(position, row.end);
      else if (!hadBlock) appendText(row.start, row.end);
    }
    while (blockIndex < orderedBlocks.length) {
      appendBlock(orderedBlocks[blockIndex]);
      blockIndex += 1;
    }
    if (viewMode === 'preview' && chordDiagramsPosition === 'end') appendChordDiagrams();

    const lastPage = result[result.length - 1];
    if (lastPage.parts.length === 0 || lastPage.parts[lastPage.parts.length - 1]?.kind === 'block') {
      lastPage.parts.push({ kind: 'text', start: lyrics.length, end: lyrics.length, text: '' });
    }
    return result;
  }, [rows, lyrics, blocks, tablatures, chords, showChordDiagrams, chordDiagramsPosition, viewMode]);

  const createChordAnchor = (symbol: string, offset: number): ChordAnchor => {
    const firstVoicing = searchChordLibrary('', 'guitar', 'all')
      .find((voicing) => voicing.symbol.toLowerCase() === symbol.toLowerCase());
    return {
      id: makeId(),
      offset,
      symbol,
      ...(firstVoicing ? {
        voicing: {
          instrument: firstVoicing.instrument,
          tuningId: firstVoicing.tuningId,
          variationLabel: firstVoicing.variationLabel,
          frets: firstVoicing.frets,
          midiNotes: firstVoicing.midiNotes,
          notes: firstVoicing.notes,
        },
      } : {}),
    };
  };

  const insertChord = (symbol: string) => {
    const anchor = createChordAnchor(symbol, cursor);
    setChords((current) => [...current, anchor].sort((a, b) => a.offset - b.offset));
    setShowChordPicker(false);
    setChordSearch('');
    markDirty();
  };

  useEffect(() => {
    if (!identifiedChordRequest) return;
    const anchor = createChordAnchor(identifiedChordRequest.symbol, cursor);
    setChords((current) => [...current, anchor].sort((a, b) => a.offset - b.offset));
    setShowChordPicker(false);
    setChordSearch('');
    markDirty();
    onChordRequestHandled?.(identifiedChordRequest.id);
  }, [identifiedChordRequest?.id]);

  const editingChord = chords.find((chord) => chord.id === editingChordId) ?? null;
  const chordVoicings = useMemo(() => editingChord
    ? searchChordLibrary('', chordInstrument, 'all').filter((voicing) => voicing.symbol.toLowerCase() === editingChord.symbol.toLowerCase())
    : [], [editingChord, chordInstrument]);
  const selectedChordVoicing = chordVoicings.find((voicing) => voicing.id === chordVoicingId)
    ?? chordVoicings.find((voicing) => voicing.variationLabel === editingChord?.voicing?.variationLabel)
    ?? chordVoicings[0]
    ?? null;
  const storeChordVoicing = (chordId: string, voicing: typeof selectedChordVoicing) => {
    if (!voicing) return;
    const { instrument, tuningId, variationLabel, frets, midiNotes, notes } = voicing;
    setChords((current) => current.map((chord) => chord.id === chordId
      ? { ...chord, voicing: { instrument, tuningId, variationLabel, frets, midiNotes, notes } }
      : chord));
    markDirty();
  };
  const openChordShape = (chord: ChordAnchor) => {
    const instrument = chord.voicing?.instrument ?? 'guitar';
    const options = searchChordLibrary('', instrument, 'all').filter((voicing) => voicing.symbol.toLowerCase() === chord.symbol.toLowerCase());
    const current = options.find((voicing) => voicing.variationLabel === chord.voicing?.variationLabel) ?? options[0] ?? null;
    setEditingChordId(chord.id);
    setChordInstrument(instrument);
    setChordVoicingId(current?.id ?? '');
    if (!chord.voicing && current) storeChordVoicing(chord.id, current);
  };
  const changeChordInstrument = (instrument: 'guitar' | 'bass' | 'piano') => {
    setChordInstrument(instrument);
    const options = editingChord
      ? searchChordLibrary('', instrument, 'all').filter((voicing) => voicing.symbol.toLowerCase() === editingChord.symbol.toLowerCase())
      : [];
    const first = options[0] ?? null;
    setChordVoicingId(first?.id ?? '');
    if (editingChordId && first) storeChordVoicing(editingChordId, first);
  };

  const insertTabBlock = () => {
    const block: DocumentBlock = { id: makeId(), type: 'tablature', tabId: null, tab: createDocumentTabData(), offset: cursor };
    setBlocks((current) => [...current, block]);
    markDirty();
  };

  const updateTabBlock = (id: string, tab: DocumentTabData) => {
    setBlocks((current) => current.map((block) => block.id === id ? { ...block, tab: { ...tab, subdivision: 32 }, tabId: null } : block));
    markDirty();
  };

  const updateLyricsSegment = (start: number, end: number, nextSegmentText: string) => {
    const nextLyrics = lyrics.slice(0, start) + nextSegmentText + lyrics.slice(end);
    setChords((current) => current.map((anchor) => ({ ...anchor, ...reconcileOffset(lyrics, nextLyrics, anchor.offset) })));
    setBlocks((current) => current.map((block) => ({
      ...block,
      offset: reconcileOffset(lyrics, nextLyrics, block.offset).offset,
    })));
    setLyrics(nextLyrics);
    setCursor(start + nextSegmentText.length);
    markDirty();
  };

  const removeBlock = (id: string) => {
    setBlocks((current) => current.filter((block) => block.id !== id));
    markDirty();
  };

  const exportPdf = () => {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const margin = 18;
    const pageWidth = 210;
    const pageHeight = 297;
    const maxWidth = pageWidth - margin * 2;
    let y = 22;
    let pageNumber = 1;
    const addPageIfNeeded = (height: number) => {
      if (y + height > pageHeight - 18) {
        doc.addPage();
        pageNumber += 1;
        y = 20;
      }
    };
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(19);
    doc.text(title.trim() || (isEn ? 'Untitled song' : 'Música sem título'), margin, y);
    y += 7;
    if (artist.trim()) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      doc.text(artist.trim(), margin, y);
      y += 8;
    } else y += 3;

    const renderTabBlock = (block: DocumentBlock) => {
      const tab = block.tab ?? createDocumentTabData(tablatures.find((item) => item.id === block.tabId) ?? null);
      if (tab.title.trim()) {
        addPageIfNeeded(12);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(12);
        doc.text(tab.title.trim(), margin, y);
        y += 7;
      }
      if (!tab) {
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(9);
        doc.text(isEn ? 'Save the tablature to include it in the PDF.' : 'Salve a tablatura para incluí-la no PDF.', margin, y);
        y += 8;
        return;
      }
      const measureTicks = getMeasureTicks(tab.timeSignature ?? { numerator: 4, denominator: 4 });
      const measureCount = Math.max(1, Math.ceil(tab.steps.length / measureTicks));
      for (let measure = 0; measure < measureCount; measure += 1) {
        const measureSteps = tab.steps.slice(measure * measureTicks, (measure + 1) * measureTicks);
        const ascii = exportTabToAscii(tab.title, tab.tuning, tab.bpm, measureSteps, tab.timeSignature, tab.subdivision);
        const lines = ascii.split('\n').slice(2);
        addPageIfNeeded(lines.length * 4.1 + 4);
        doc.setFont('courier', 'normal');
        doc.setFontSize(7.5);
        for (const line of lines) {
          doc.text(line.slice(0, 100), margin, y, { maxWidth });
          y += 4.1;
        }
        y += 3;
      }
      if (tab.annotation) {
        addPageIfNeeded(10);
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(8.5);
        const noteLines = doc.splitTextToSize(tab.annotation, maxWidth);
        doc.text(noteLines, margin, y);
        y += noteLines.length * 4 + 3;
      }
    };

    const renderChordDiagramSection = () => {
      if (chordDiagrams.length === 0) return;
      addPageIfNeeded(18);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.text(isEn ? 'Chord diagrams' : 'Diagramas de acordes', margin, y);
      y += 8;
      for (const chord of chordDiagrams) {
        const rowHeight = 31;
        addPageIfNeeded(rowHeight + 2);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.text(chord.symbol, margin, y + 5);
        if (chord.variationLabel) {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8);
          doc.text(chord.variationLabel, margin + 22, y + 5);
        }
        if (chord.instrument !== 'piano' && chord.frets.length) {
          const count = chord.instrument === 'bass' ? chord.frets.length : 6;
          const active = chord.frets.filter((fret) => fret > 0);
          const minFret = active.length ? Math.min(...active) : 1;
          const maxFret = active.length ? Math.max(...active) : 4;
          const startFret = maxFret <= 4 ? 1 : minFret;
          const x = margin + 82, top = y + 1, width = 54, height = 25;
          const sx = width / Math.max(1, count - 1), fy = height / 4;
          doc.setDrawColor(150, 150, 150); doc.setLineWidth(0.25);
          for (let fret = 0; fret <= 4; fret += 1) doc.line(x, top + fret * fy, x + width, top + fret * fy);
          for (let string = 0; string < count; string += 1) {
            const px = x + string * sx; doc.line(px, top, px, top + height);
            const value = chord.frets[string] ?? -1;
            if (value < 0) { doc.setFontSize(7); doc.text('x', px - 1, top - 1); }
            else if (value === 0) { doc.circle(px, top - 1, 0.9, 'S'); }
            else {
              const relative = value - startFret + 1;
              if (relative >= 1 && relative <= 4) doc.circle(px, top + (relative - 0.5) * fy, 1.4, 'F');
            }
          }
          if (startFret > 1) { doc.setFontSize(7); doc.text(`${startFret}fr`, x - 8, top + fy * 0.7); }
        } else if (chord.instrument === 'piano') {
          const activePcs = new Set(chord.midiNotes.map((midi) => ((midi % 12) + 12) % 12));
          const x = margin + 82, top = y + 1, keyWidth = 8, keyHeight = 24;
          const whitePcs = [0, 2, 4, 5, 7, 9, 11];
          whitePcs.forEach((pc, index) => {
            doc.setDrawColor(145, 145, 145);
            if (activePcs.has(pc)) { doc.setFillColor(180, 83, 9); doc.rect(x + index * keyWidth, top, keyWidth, keyHeight, 'FD'); }
            else { doc.setFillColor(255, 255, 255); doc.rect(x + index * keyWidth, top, keyWidth, keyHeight, 'FD'); }
          });
          [{ pc: 1, left: 0 }, { pc: 3, left: 1 }, { pc: 6, left: 3 }, { pc: 8, left: 4 }, { pc: 10, left: 5 }].forEach(({ pc, left }) => {
            if (activePcs.has(pc)) doc.setFillColor(180, 83, 9); else doc.setFillColor(35, 35, 35);
            doc.rect(x + (left + 0.68) * keyWidth, top, keyWidth * 0.62, keyHeight * 0.58, 'F');
          });
        }
        y += rowHeight;
      }
      y += 3;
    };

    const chordDiagrams: DocumentChordDiagram[] = chords.filter((chord) => chord.voicing).map((chord) => ({ id: chord.id, symbol: chord.symbol, ...chord.voicing! }));
    if (showChordDiagrams && chordDiagramsPosition === 'start') renderChordDiagramSection();
    const orderedBlocks = [...blocks].sort((left, right) => left.offset - right.offset);
    let nextBlockIndex = 0;
    const pdfLines = lyrics.split('\n');
    let offset = 0;
    for (const line of pdfLines) {
      const lineChords = chords.filter((item) => item.offset >= offset && item.offset <= offset + line.length);
      const pdfScale = fontSize / 13;
      doc.setFont('courier', 'normal');
      doc.setFontSize(10 * pdfScale);
      const wrappedLine = doc.splitTextToSize(line || ' ', maxWidth);
      const lineHeight = 9 * pdfScale;
      addPageIfNeeded(wrappedLine.length * lineHeight);
      doc.setFont('courier', 'bold');
      doc.setFontSize(8.5 * pdfScale);
      const charactersPerPdfLine = Math.max(1, Math.floor(maxWidth / (2.15 * pdfScale)));
      for (const chord of lineChords) {
        const localOffset = Math.max(0, chord.offset - offset);
        const wrappedRow = Math.floor(localOffset / charactersPerPdfLine);
        const wrappedColumn = localOffset % charactersPerPdfLine;
        const x = margin + wrappedColumn * 2.15;
        if (x < pageWidth - margin - 10) doc.text(chord.symbol, x, y + wrappedRow * lineHeight);
      }
      doc.setFont('courier', 'normal');
      doc.setFontSize(10 * pdfScale);
      doc.text(wrappedLine, margin, y + 4.5);
      y += wrappedLine.length * lineHeight;
      offset += line.length + 1;
      while (nextBlockIndex < orderedBlocks.length && orderedBlocks[nextBlockIndex].offset <= offset) {
        renderTabBlock(orderedBlocks[nextBlockIndex]);
        nextBlockIndex += 1;
      }
    }
    while (nextBlockIndex < orderedBlocks.length) {
      renderTabBlock(orderedBlocks[nextBlockIndex]);
      nextBlockIndex += 1;
    }
    if (showChordDiagrams && chordDiagramsPosition === 'end') renderChordDiagramSection();

    const total = doc.getNumberOfPages();
    for (let page = 1; page <= total; page += 1) {
      doc.setPage(page);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(130, 130, 130);
      doc.text(`NAVARRO · ${page}/${total}`, pageWidth - margin, pageHeight - 8, { align: 'right' });
    }
    doc.save(`${sanitizeFileName(title || 'cifra')}.pdf`);
  };

  const statusLabel = status === 'saving'
    ? (isEn ? 'Saving…' : 'Salvando…')
    : status === 'saved'
      ? (isEn ? 'Saved' : 'Salvo')
      : status === 'error'
        ? (isEn ? 'Save error' : 'Erro ao salvar')
        : (isEn ? 'Local document' : 'Documento local');

  const filteredChords = COMMON_CHORDS.filter((symbol) => symbol.toLowerCase().includes(chordSearch.toLowerCase()));


  return (
    <div className={`music-workspace ${viewMode === 'preview' ? 'is-preview' : ''} ${activeToolPanelMode === 'identifier' || activeToolPanelMode === 'circle' ? 'has-inspector-tool' : ''} ${isInspectorOpen ? 'is-inspector-open' : ''}`}>
      <aside className="music-tool-rail" aria-label={isEn ? 'Document tools' : 'Ferramentas do documento'}>
        <button type="button" className="music-tool-button active" onClick={() => textareaRefs.current[0]?.focus()} title={isEn ? 'Text' : 'Texto'}><Music2 size={17} /><span>{isEn ? 'Text' : 'Texto'}</span></button>
        <button type="button" className="music-tool-button" onClick={() => setShowChordPicker(true)} title={isEn ? 'Insert chord' : 'Inserir acorde'}><Plus size={17} /><span>{isEn ? 'Chord' : 'Acorde'}</span></button>
        <button type="button" className="music-tool-button" onClick={insertTabBlock} title={isEn ? 'Insert tablature' : 'Inserir tablatura'}><FilePlus2 size={17} /><span>{isEn ? 'Tab' : 'Tablatura'}</span></button>
      </aside>

      <main className="music-document-main">
        <div className="music-document-toolbar">
          <div className="min-w-[130px] sm:min-w-0">
            <div className="text-[9px] uppercase tracking-[0.1em] text-[var(--studio-muted)] sm:text-[10px] sm:tracking-[0.16em]"><span className="hidden sm:inline">NAVARRO / </span>{isEn ? 'MUSIC DOCUMENT' : 'DOCUMENTO MUSICAL'}</div>
            <div className="text-xs text-[var(--studio-muted)] mt-1" aria-live="polite">{statusLabel}</div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button type="button" onClick={() => { void (async () => { if (dirty && !(await saveDocument())) return; onBackToLibrary(); })(); }} className="music-toolbar-button"><ChevronLeft size={15} />{isEn ? 'Library' : 'Biblioteca'}</button>
            <button type="button" onClick={() => setViewMode((mode) => mode === 'edit' ? 'preview' : 'edit')} className="music-toolbar-button" aria-pressed={viewMode === 'preview'}><Eye size={15} />{viewMode === 'edit' ? (isEn ? 'Preview' : 'Prévia') : (isEn ? 'Edit' : 'Edição')}</button>
            <button type="button" onClick={() => setIsInspectorOpen((open) => !open)} className="music-toolbar-button music-inspector-toggle" ref={inspectorToggleRef} aria-expanded={isInspectorOpen} aria-controls="music-document-inspector"><SlidersHorizontal size={15} />{isEn ? 'Inspector' : 'Ajustes'}</button>
            {viewMode === 'edit' && <div className="music-font-controls" aria-label={isEn ? 'Document font size' : 'Tamanho da fonte'}><button type="button" onClick={() => { setFontSize((size) => Math.max(9, size - 1)); markDirty(); }} aria-label={isEn ? 'Decrease font size' : 'Diminuir fonte'}><Minus size={14} /></button><span>{fontSize}</span><button type="button" onClick={() => { setFontSize((size) => Math.min(24, size + 1)); markDirty(); }} aria-label={isEn ? 'Increase font size' : 'Aumentar fonte'}><Plus size={14} /></button></div>}
            <button type="button" onClick={onNewSong} className="music-toolbar-button"><FilePlus2 size={15} />{isEn ? 'New' : 'Novo'}</button>
            {viewMode === 'preview' && <div className="flex items-center gap-2 text-xs rounded-lg border border-[var(--studio-border)] px-2 py-1"><label className="flex items-center gap-1.5"><input type="checkbox" checked={showChordDiagrams} onChange={(event) => setShowChordDiagrams(event.target.checked)} />{isEn ? 'Chord shapes' : 'Formas dos acordes'}</label><select aria-label={isEn ? 'Chord diagram position' : 'Posição dos diagramas'} value={chordDiagramsPosition} onChange={(event) => setChordDiagramsPosition(event.target.value as 'start' | 'end')}><option value="start">{isEn ? 'At beginning' : 'No início'}</option><option value="end">{isEn ? 'At end' : 'No final'}</option></select></div>}
            <button type="button" onClick={exportPdf} className="music-toolbar-button"><FileDown size={15} />PDF</button>
            {viewMode === 'edit' && <button type="button" onClick={() => void saveDocument()} disabled={!dirty || status === 'saving'} className="music-toolbar-primary"><Save size={15} />{isEn ? 'Save' : 'Salvar'}</button>}
          </div>
        </div>

        <div
          className={`music-document-scroll ${viewMode === 'preview' ? 'preview-scroll' : ''}`}
          onClick={() => {
            if (activeToolPanelMode === 'identifier' || activeToolPanelMode === 'circle') {
              onSelectTool(null);
            }
          }}
        >
          <div className="music-document-pages">
            {pages.map((page, pageIndex) => (
              <Fragment key={pageIndex}>
              <section className="music-a4-page" key={pageIndex} aria-label={`${isEn ? 'Page' : 'Página'} ${pageIndex + 1}`}>
                {pageIndex === 0 && (
                  <header className="music-page-heading">
                    <input value={title} readOnly={viewMode === 'preview'} onChange={(event) => { setTitle(event.target.value); markDirty(); }} placeholder={isEn ? 'Song title' : 'Título da música'} aria-label={isEn ? 'Song title' : 'Título da música'} />
                    <input value={artist} readOnly={viewMode === 'preview'} onChange={(event) => { setArtist(event.target.value); markDirty(); }} placeholder={isEn ? 'Artist (optional)' : 'Artista (opcional)'} aria-label={isEn ? 'Artist' : 'Artista'} />
                  </header>
                )}
                {page.parts.map((part, partIndex) => part.kind === 'chords' ? (
                  <section key={`chords-${partIndex}`} className="mb-5">
                    <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-[var(--studio-muted)]">{isEn ? 'Chord diagrams' : 'Diagramas de acordes'}</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {part.entries.map((chord) => <article key={chord.id} className="flex items-center gap-3 rounded-lg border border-[var(--studio-border)] p-2">
                        <ChordDiagramMini instrument={chord.instrument} frets={chord.frets} midiNotes={chord.midiNotes} compact language={language} />
                        <div className="min-w-0"><strong className="text-sm">{chord.symbol}</strong>{chord.variationLabel && <p className="text-[10px] text-[var(--studio-muted)]">{translateChordVariation(chord.variationLabel, language)}</p>}</div>

                      </article>)}
                    </div>
                  </section>
                ) : part.kind === 'text' ? (
                  <div key={`text-${partIndex}`} className="music-page-lyrics">
                    <div className="music-chord-overlay">
                      {part.text.split('\n').map((line, lineIndex) => {
                        const lineStart = part.start + part.text.split('\n').slice(0, lineIndex).reduce((sum, value) => sum + value.length + 1, 0);
                        return chords.filter((chord) => chord.offset >= lineStart && chord.offset <= lineStart + line.length).map((chord) => (
                          <button key={chord.id} type="button" className={`${chord.pending ? 'pending ' : ''}music-chord-anchor ${chord.voicing ? 'has-voicing' : ''}`} onClick={() => { if (viewMode === 'edit') openChordShape(chord); }} title={chord.voicing?.variationLabel ? translateChordVariation(chord.voicing.variationLabel, language) : (isEn ? 'Choose chord shape' : 'Escolher forma do acorde')} style={{ top: `${lineIndex * PAGE_LINE_HEIGHT}px`, left: `${Math.max(0, chord.offset - lineStart) * 0.61}em`, fontSize: `${Math.max(9, fontSize - 2)}px` }}>{chord.symbol}</button>
                        ));
                      })}
                    </div>
                    <textarea
                      ref={(element) => { if (element && !textareaRefs.current[pageIndex]) textareaRefs.current[pageIndex] = element; }}
                      value={part.text}
                      onChange={(event) => updateLyricsSegment(part.start, part.end, event.target.value)}
                      onSelect={(event) => setCursor(part.start + event.currentTarget.selectionStart)}
                      onClick={(event) => setCursor(part.start + event.currentTarget.selectionStart)}
                      onKeyUp={(event) => setCursor(part.start + event.currentTarget.selectionStart)}
                      rows={Math.max(1, part.text.split('\n').length)}
                      readOnly={viewMode === 'preview'}
                      style={{ fontSize: `${fontSize}px` }}
                      spellCheck
                      placeholder={part.text.length === 0 ? (isEn ? 'Continue writing…' : 'Continue escrevendo…') : pageIndex === 0 && partIndex === 0 ? (isEn ? 'Write or paste your lyrics here…' : 'Escreva ou cole a letra aqui…') : ''}
                      aria-label={isEn ? `Lyrics page ${pageIndex + 1}` : `Letra — página ${pageIndex + 1}`}
                    />
                  </div>
                ) : (() => {
                  const block = part.block;
                  const savedTab = tablatures.find((item) => item.id === block.tabId) ?? null;
                  const tab = block.tab ?? createDocumentTabData(savedTab);
                  return (
                    <section key={block.id} className="music-embedded-block music-native-tab-host">
                      {viewMode === 'edit' && (
                        <div className="flex justify-end mb-1">
                          <button type="button" onClick={() => removeBlock(block.id)} aria-label={isEn ? 'Remove tablature' : 'Remover tablatura'} title={isEn ? 'Remove tablature' : 'Remover tablatura'}><X size={14} /></button>
                        </div>
                      )}
                      <DocumentTablatureBlock
                        value={tab}
                        language={language === 'en' ? 'en' : 'pt'}
                        readOnly={viewMode === 'preview'}
                        measureStart={part.measureStart}
                        measureEnd={part.measureEnd}
                        showHeader={part.showHeader}
                        showControls={part.showControls}
                        continued={part.continued}
                        onChange={(next) => updateTabBlock(block.id, next)}
                      />
                    </section>
                  );
                })())}
                <footer className="music-page-footer"><span>NAVARRO</span><span>{pageIndex + 1}</span></footer>
              </section>
              </Fragment>
            ))}
          </div>
        </div>

        {viewMode === 'edit' && showChordPicker && (
          <div className="music-insert-popover">
            <div className="flex items-center justify-between mb-3">
              <strong className="text-sm">{isEn ? 'Add chord' : 'Adicionar acorde'}</strong>
              <button type="button" onClick={() => setShowChordPicker(false)} aria-label={isEn ? 'Close' : 'Fechar'}><X size={16} /></button>
            </div>
            <input autoFocus value={chordSearch} onChange={(event) => { setChordSearch(event.target.value); setChordVoicingId(''); }} onKeyDown={(event) => { if (event.key === 'Enter' && chordSearch.trim()) insertChord(chordSearch.trim()); }} placeholder={isEn ? 'Search or type a chord (F#m7)' : 'Busque ou digite um acorde (F#m7)'} />
            <div className="flex flex-wrap gap-1.5 mt-2">
              {(chordSearch ? filteredChords : COMMON_CHORDS.slice(0, 12)).map((symbol) => <button key={symbol} type="button" onClick={() => insertChord(symbol)}>{symbol}</button>)}
              {chordSearch.trim() && !COMMON_CHORDS.includes(chordSearch.trim()) && <button type="button" onClick={() => insertChord(chordSearch.trim())}>{isEn ? 'Use' : 'Usar'} “{chordSearch.trim()}”</button>}
            </div>
          </div>
        )}

        {viewMode === 'edit' && editingChord && (
          <div className="music-insert-popover">
            <div className="flex items-center justify-between mb-3">
              <strong className="text-sm">{isEn ? 'Chord shape' : 'Forma do acorde'} · {editingChord.symbol}</strong>
              <button type="button" onClick={() => setEditingChordId(null)} aria-label={isEn ? 'Close' : 'Fechar'}><X size={16} /></button>
            </div>
            <label className="grid gap-1 text-xs">{isEn ? 'Instrument' : 'Instrumento'}
              <select value={chordInstrument} onChange={(event) => changeChordInstrument(event.target.value as 'guitar' | 'bass' | 'piano')}>
                <option value="guitar">{isEn ? 'Guitar' : 'Guitarra'}</option><option value="bass">{isEn ? 'Bass' : 'Baixo'}</option><option value="piano">Piano</option>
              </select>
            </label>
            <label className="grid gap-1 text-xs mt-3">{isEn ? 'Position / fingering' : 'Posição no braço / digitação'}
              <select value={selectedChordVoicing?.id ?? ''} onChange={(event) => { const next = chordVoicings.find((voicing) => voicing.id === event.target.value); setChordVoicingId(event.target.value); if (editingChordId && next) storeChordVoicing(editingChordId, next); }} disabled={chordVoicings.length === 0}>
                {chordVoicings.map((voicing) => <option key={voicing.id} value={voicing.id}>{translateChordVariation(voicing.variationLabel, language)}</option>)}
              </select>
            </label>
            {selectedChordVoicing ? <div className="flex items-center gap-3 rounded-lg border border-[var(--studio-border)] p-2 mt-3"><ChordDiagramMini instrument={selectedChordVoicing.instrument} frets={selectedChordVoicing.frets} midiNotes={selectedChordVoicing.midiNotes} compact language={language} /><div className="min-w-0"><strong className="text-sm">{selectedChordVoicing.symbol}</strong><p className="text-[11px] text-[var(--studio-muted)]">{translateChordVariation(selectedChordVoicing.variationLabel, language)}</p></div></div> : <p className="text-xs text-[var(--studio-muted)] mt-3">{isEn ? 'No fingering available for this chord yet.' : 'Ainda não há uma digitação cadastrada para este acorde.'}</p>}
            <div className="flex gap-2 mt-3">
              {editingChord.voicing && <button type="button" className="music-toolbar-button" onClick={() => { setChords((items) => items.map((item) => item.id === editingChordId ? { ...item, voicing: undefined } : item)); setChordVoicingId(''); markDirty(); }}>{isEn ? 'Clear shape' : 'Remover forma'}</button>}
              <span className="text-[11px] text-[var(--studio-muted)] self-center">{isEn ? 'Changes are saved automatically.' : 'As alterações são aplicadas automaticamente.'}</span>
            </div>
          </div>
        )}
        {error && <p role="alert" className="text-sm text-red-500">{error}</p>}
      </main>

      {isInspectorOpen && <button type="button" className="music-inspector-backdrop" aria-label={isEn ? 'Close inspector' : 'Fechar inspetor'} onClick={() => setIsInspectorOpen(false)} />}
      <aside id="music-document-inspector" className="music-inspector" ref={inspectorRef} tabIndex={-1} role={isInspectorOpen ? "dialog" : undefined} aria-modal={isInspectorOpen ? true : undefined} aria-labelledby="music-inspector-title">
        <div className="music-inspector-heading"><span id="music-inspector-title">{isEn ? 'Inspector' : 'Inspetor'}</span><button type="button" className="music-inspector-close" onClick={() => setIsInspectorOpen(false)} aria-label={isEn ? 'Close inspector' : 'Fechar inspetor'}><X size={16} /></button></div>
        <div className="music-inspector-tool-tabs" role="group" aria-label={isEn ? 'Inspector tools' : 'Ferramentas do inspetor'}>
          <button type="button" className={activeToolPanelMode === 'identifier' ? 'active' : ''} aria-pressed={activeToolPanelMode === 'identifier'} onClick={() => onSelectTool(activeToolPanelMode === 'identifier' ? null : 'identifier')}>
            {isEn ? 'Chord creator' : 'Criador de acordes'}
          </button>
          <button type="button" className={activeToolPanelMode === 'circle' ? 'active' : ''} aria-pressed={activeToolPanelMode === 'circle'} onClick={() => onSelectTool(activeToolPanelMode === 'circle' ? null : 'circle')}>
            {isEn ? 'Theory' : 'Teoria'}
          </button>
        </div>
        {viewMode === 'edit' && (activeToolPanelMode === 'identifier' || activeToolPanelMode === 'circle') && activeToolPanel ? (
          <div className="music-inspector-tool-content">{activeToolPanel}</div>
        ) : (
          <>
            <section>
              <div className="music-inspector-label">{isEn ? 'Document' : 'Documento'}</div>
              <div className="text-sm font-semibold">{title || (isEn ? 'Untitled song' : 'Música sem título')}</div>
              <div className="text-xs text-[var(--studio-muted)] mt-1">{artist || (isEn ? 'No artist' : 'Sem artista')}</div>
            </section>
            <section>
              <label className="music-inspector-label" htmlFor="document-music-url">{isEn ? 'Related music link' : 'Link da música'}</label>
              <input id="document-music-url" type="url" inputMode="url" value={externalMusicUrl} readOnly={viewMode === 'preview'} onChange={(event) => { setExternalMusicUrl(event.target.value); markDirty(); }} placeholder="https://open.spotify.com/..." className="w-full" />
              <p className="mt-1 text-[11px] text-[var(--studio-muted)]">{isEn ? 'Paste Spotify, YouTube, Bandcamp or another track link.' : 'Cole um link do Spotify, YouTube, Bandcamp ou outra plataforma.'}</p>
              {externalMusicUrl.trim() && /^https?:\/\//i.test(externalMusicUrl.trim()) && <a href={externalMusicUrl.trim()} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-xs text-[var(--studio-accent-text)] hover:underline"><ExternalLink size={13} />{isEn ? 'Open linked track' : 'Abrir música vinculada'}</a>}
            </section>
            <section>
              <label className="music-inspector-label" htmlFor="document-key">{isEn ? 'Key' : 'Tom'}</label>
              <select id="document-key" value={key} onChange={(event) => { setKey(event.target.value); markDirty(); }}>
                {['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B','Am','Bm','Cm','Dm','Em','Fm','Gm'].map((value) => <option key={value}>{value}</option>)}
              </select>
              <label className="music-inspector-label mt-3" htmlFor="document-meter">{isEn ? 'Time signature' : 'Compasso'}</label>
              <select id="document-meter" value={timeSignature} onChange={(event) => { setTimeSignature(event.target.value); markDirty(); }}>
                {['4/4','3/4','6/8','2/4','5/4','7/8','12/8'].map((value) => <option key={value}>{value}</option>)}
              </select>
            </section>
            <section>
              <div className="music-inspector-label">{isEn ? 'Page layout' : 'Página'}</div>
              <div className="text-sm">A4 · {isEn ? 'Portrait' : 'Retrato'}</div>
              <div className="text-xs text-[var(--studio-muted)] mt-1">{pages.length} {isEn ? 'page(s)' : 'página(s)'}</div>
            </section>
            <section>
              <div className="music-inspector-label">{isEn ? 'Elements' : 'Elementos'}</div>
              <div className="text-sm">{blocks.length} {isEn ? 'tablature block(s)' : 'bloco(s) de tablatura'}</div>
              <div className="text-sm">{chords.length} {isEn ? 'chord(s)' : 'acorde(s)'}</div>
            </section>
            <p className="text-[11px] text-[var(--studio-muted)] leading-relaxed">{isEn ? 'Music elements stay editable in the document. PDF export composes them into a continuous printable score.' : 'Os elementos musicais continuam editáveis no documento. A exportação PDF os compõe em uma partitura contínua para impressão.'}</p>
          </>
        )}
      </aside>
    </div>
  );
}
