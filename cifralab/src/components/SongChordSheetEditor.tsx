import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Check, ChevronDown, Plus, Save, Trash2, X } from 'lucide-react';
import type { LanguageCode } from '../i18n/translations';
import type { MaterialRecord, WorkspaceSnapshot } from '../../../shared/domain';
import { migrateCifraLabWorkspace } from '../../../shared/domain';
import { IndexedDbWorkspaceStore } from '../../../shared/storage/indexedDbWorkspaceStore';

type ChordAnchor = { id: string; offset: number; symbol: string; pending?: boolean };
type SongSection = { id: string; offset: number; name: string };
type SongPayload = {
  format: 'navarro.song-chord-sheet.v1';
  lyrics: string;
  chords: ChordAnchor[];
  sections: SongSection[];
  key: string;
  timeSignature: string;
};

interface SongChordSheetEditorProps {
  language: LanguageCode;
  material: MaterialRecord | null;
  onSaved: (material: MaterialRecord) => void;
  onNewSong: () => void;
}

const makeId = () => globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2);
const COMMON_CHORDS = ['C', 'Cm', 'C7', 'Cmaj7', 'Cadd9', 'Dm', 'Dm7', 'D7', 'Em', 'Em7', 'E7', 'F', 'Fmaj7', 'Fm', 'G', 'G7', 'Gmaj7', 'Am', 'Am7', 'A7', 'Bb', 'Bdim'];
const pitchClasses: Record<string, number> = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };
const sharpNames = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const flatNames = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

function transposeSymbol(symbol: string, semitones: number): string {
  const transposePart = (part: string) => {
    const match = part.match(/^([A-G](?:#|b)?)(.*)$/);
    if (!match) return part;
    const pitch = pitchClasses[match[1]];
    if (pitch === undefined) return part;
    const names = match[1].includes('b') ? flatNames : sharpNames;
    return names[(pitch + semitones + 120) % 12] + match[2];
  };
  const [main, bass] = symbol.split('/');
  return transposePart(main) + (bass ? '/' + transposePart(bass) : '');
}

function readPayload(material: MaterialRecord | null): SongPayload {
  const raw = material?.content?.payload;
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const value = raw as Record<string, unknown>;
    if (value.format === 'navarro.song-chord-sheet.v1') {
      return {
        format: 'navarro.song-chord-sheet.v1',
        lyrics: typeof value.lyrics === 'string' ? value.lyrics : '',
        chords: Array.isArray(value.chords) ? value.chords as ChordAnchor[] : [],
        sections: Array.isArray(value.sections) ? value.sections as SongSection[] : [],
        key: typeof value.key === 'string' ? value.key : 'C',
        timeSignature: typeof value.timeSignature === 'string' ? value.timeSignature : '4/4',
      };
    }
  }
  return { format: 'navarro.song-chord-sheet.v1', lyrics: '', chords: [], sections: [], key: 'C', timeSignature: '4/4' };
}

function reconcileOffset(previous: string, next: string, offset: number): { offset: number; pending: boolean } {
  let prefix = 0;
  while (prefix < previous.length && prefix < next.length && previous[prefix] === next[prefix]) prefix++;
  let suffix = 0;
  while (suffix < previous.length - prefix && suffix < next.length - prefix &&
    previous[previous.length - 1 - suffix] === next[next.length - 1 - suffix]) suffix++;
  const oldSuffixStart = previous.length - suffix;
  const delta = next.length - previous.length;
  if (offset <= prefix) return { offset, pending: false };
  if (offset >= oldSuffixStart) return { offset: Math.max(0, offset + delta), pending: false };
  return { offset, pending: true };
}

function reconcileAnchors(previous: string, next: string, anchors: ChordAnchor[]): ChordAnchor[] {
  return anchors.map((anchor) => ({ ...anchor, ...reconcileOffset(previous, next, anchor.offset) }));
}

function emptySnapshot(): WorkspaceSnapshot {
  return migrateCifraLabWorkspace({ folders: [], chords: [], tablatures: [] });
}

export function SongChordSheetEditor({ language, material, onSaved, onNewSong }: SongChordSheetEditorProps) {
  const isEn = language === 'en';
  const initial = useMemo(() => readPayload(material), [material?.id]);
  const [title, setTitle] = useState(material?.title ?? '');
  const [artist, setArtist] = useState(material?.artist ?? '');
  const [lyrics, setLyrics] = useState(initial.lyrics);
  const [chords, setChords] = useState<ChordAnchor[]>(initial.chords);
  const [sections, setSections] = useState<SongSection[]>(initial.sections);
  const [key, setKey] = useState(initial.key);
  const [timeSignature, setTimeSignature] = useState(initial.timeSignature);
  const [mode, setMode] = useState<'edit' | 'read'>('edit');
  const [cursor, setCursor] = useState(0);
  const [selectedChordId, setSelectedChordId] = useState<string | null>(null);
  const [chordSearch, setChordSearch] = useState('');
  const [showChordPicker, setShowChordPicker] = useState(false);
  const [newSectionName, setNewSectionName] = useState('');
  const [showSectionInput, setShowSectionInput] = useState(false);
  const [transpose, setTranspose] = useState(0);
  const [fontScale, setFontScale] = useState(18);
  const [autoScroll, setAutoScroll] = useState(false);
  const [status, setStatus] = useState<'ready' | 'saving' | 'saved' | 'error'>('ready');
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);
  const [dirty, setDirty] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const readAreaRef = useRef<HTMLDivElement>(null);
  const storeRef = useRef<IndexedDbWorkspaceStore | null>(null);
  const materialIdRef = useRef(material?.id ?? null);

  useEffect(() => {
    const store = new IndexedDbWorkspaceStore();
    storeRef.current = store;
    setReady(true);
    return () => { void store.close(); };
  }, []);

  useEffect(() => {
    materialIdRef.current = material?.id ?? null;
    const payload = readPayload(material);
    setTitle(material?.title ?? '');
    setArtist(material?.artist ?? '');
    setLyrics(payload.lyrics);
    setChords(payload.chords);
    setSections(payload.sections);
    setKey(payload.key);
    setTimeSignature(payload.timeSignature);
    setTranspose(0);
    setMode('edit');
    setDirty(false);
    setStatus('ready');
  }, [material?.id]);

  const saveSong = useCallback(async () => {
    const store = storeRef.current;
    if (!store || !ready || (!lyrics.trim() && !title.trim())) return;
    setStatus('saving');
    setError('');
    try {
      const current = await store.load() ?? emptySnapshot();
      const id = materialIdRef.current ?? `song_${makeId()}`;
      const previous = current.materials.find((item) => item.id === id);
      const now = new Date().toISOString();
      const record: MaterialRecord = {
        id,
        kind: 'song',
        title: title.trim() || (isEn ? 'Untitled song' : 'Música sem título'),
        ...(artist.trim() ? { artist: artist.trim() } : {}),
        owner: previous?.owner ?? { kind: 'local', id: 'local' },
        tags: previous?.tags ?? [],
        createdAt: previous?.createdAt ?? now,
        updatedAt: now,
        revision: (previous?.revision ?? 0) + 1,
        content: JSON.parse(JSON.stringify({
          format: 'navarro.song-chord-sheet.v1',
          payload: { format: 'navarro.song-chord-sheet.v1', lyrics, chords, sections, key, timeSignature },
        })) as MaterialRecord['content'],
      };
      const next: WorkspaceSnapshot = {
        ...current,
        workspace: { ...current.workspace, updatedAt: now },
        materials: previous
          ? current.materials.map((item) => item.id === id ? record : item)
          : [record, ...current.materials],
      };
      await store.save(next);
      materialIdRef.current = id;
      onSaved(record);
      setDirty(false);
      setStatus('saved');
    } catch (cause) {
      setStatus('error');
      setError(cause instanceof Error ? cause.message : (isEn ? 'Could not save this song.' : 'Não foi possível salvar esta música.'));
    }
  }, [ready, lyrics, title, artist, chords, sections, key, timeSignature, isEn, onSaved]);

  useEffect(() => {
    if (!ready || !dirty) return;
    const timer = window.setTimeout(() => { void saveSong(); }, 900);
    return () => window.clearTimeout(timer);
  }, [ready, dirty, saveSong]);

  useEffect(() => {
    if (!autoScroll || mode !== 'read') return;
    const area = readAreaRef.current;
    if (!area) return;
    const timer = window.setInterval(() => {
      if (area.scrollTop + area.clientHeight < area.scrollHeight) area.scrollTop += 0.45;
    }, 40);
    return () => window.clearInterval(timer);
  }, [autoScroll, mode]);

  const markDirty = () => { setDirty(true); setStatus('ready'); };
  const startNewSong = () => {
    onNewSong();
    materialIdRef.current = null;
    setTitle(''); setArtist(''); setLyrics(''); setChords([]); setSections([]);
    setKey('C'); setTimeSignature('4/4'); setTranspose(0); setMode('edit');
    setDirty(false); setStatus('ready'); setError('');
  };
  const insertChord = (symbol: string) => {
    const selected = chords.find((item) => item.id === selectedChordId);
    if (selected) {
      setChords((current) => current.map((item) => item.id === selected.id ? { ...item, symbol, pending: false } : item));
    } else {
      const anchor: ChordAnchor = { id: makeId(), offset: cursor, symbol };
      setChords((current) => [...current, anchor].sort((a, b) => a.offset - b.offset));
    }
    setSelectedChordId(null);
    setChordSearch('');
    setShowChordPicker(false);
    markDirty();
  };
  const openNewChord = () => {
    const input = textareaRef.current;
    if (input) setCursor(input.selectionStart);
    setSelectedChordId(null);
    setChordSearch('');
    setShowChordPicker(true);
  };
  const openChord = (chord: ChordAnchor) => {
    setSelectedChordId(chord.id);
    setChordSearch(chord.symbol);
    setShowChordPicker(true);
  };
  const removeChord = (id: string) => {
    setChords((current) => current.filter((item) => item.id !== id));
    setSelectedChordId(null);
    setShowChordPicker(false);
    markDirty();
  };
  const addSection = () => {
    if (!newSectionName.trim()) return;
    setSections((current) => [...current, { id: makeId(), offset: cursor, name: newSectionName.trim() }].sort((a, b) => a.offset - b.offset));
    setNewSectionName('');
    setShowSectionInput(false);
    markDirty();
  };

  const filteredChords = COMMON_CHORDS.filter((symbol) => symbol.toLowerCase().includes(chordSearch.toLowerCase()));
  const sortedChords = [...chords].sort((a, b) => a.offset - b.offset);
  const lineRows = useMemo(() => {
    const rows: Array<{ text: string; start: number; end: number }> = [];
    let start = 0;
    lyrics.split('\n').forEach((line) => {
      rows.push({ text: line, start, end: start + line.length });
      start += line.length + 1;
    });
    return rows;
  }, [lyrics]);

  const renderScore = (reading: boolean) => (
    <div className="min-w-0 space-y-3">
      {lineRows.map((line, index) => {
        const lineChords = sortedChords.filter((item) => item.offset >= line.start && item.offset <= line.end);
        const section = sections.find((item) => item.offset >= line.start && item.offset <= line.end);
        return (
          <div key={index} className="min-w-0 overflow-x-auto">
            {section && <p className="text-[10px] uppercase tracking-[0.18em] text-[var(--studio-accent)] font-semibold mb-1">{section.name}</p>}
            <div className="relative min-h-6 pt-5 whitespace-pre font-mono" style={{ fontSize: `${fontScale}px` }}>
              {lineChords.map((chord) => (
                <button key={chord.id} type="button" onClick={() => !reading && openChord(chord)} disabled={reading}
                  className={`absolute top-0 text-xs font-semibold whitespace-nowrap ${chord.pending ? 'text-amber-500 underline decoration-dotted' : 'text-[var(--studio-accent)]'}`}
                  style={{ left: `${Math.max(0, chord.offset - line.start) * 0.61}em` }}
                  title={chord.pending ? (isEn ? 'Chord needs repositioning' : 'Acorde precisa ser reposicionado') : chord.symbol}>
                  {transposeSymbol(chord.symbol, reading ? transpose : 0)}
                </button>
              ))}
              <span>{line.text || ' '}</span>
            </div>
          </div>
        );
      })}
      {sortedChords.some((item) => item.pending) && (
        <p className="text-xs text-amber-500">{isEn ? 'Some chords need repositioning after lyric edits.' : 'Alguns acordes precisam ser reposicionados após a edição da letra.'}</p>
      )}
    </div>
  );

  return (
    <section className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[10px] uppercase tracking-[0.18em] text-[var(--studio-muted)]">NAVARRO / {isEn ? 'Studio' : 'Estúdio'}</p>
          <h1 className="text-2xl font-semibold mt-1">{isEn ? 'Song & chords' : 'Cifra completa'}</h1>
          <p className="text-sm text-[var(--studio-muted)] mt-1">{isEn ? 'Write lyrics, then place chords exactly where they belong.' : 'Escreva a letra e coloque os acordes exatamente onde devem entrar.'}</p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={startNewSong} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[var(--studio-border)] text-xs font-medium hover:border-[var(--studio-accent-border)]"><Plus className="w-3.5 h-3.5" /> {isEn ? 'New song' : 'Nova cifra'}</button>
          <span className="text-xs text-[var(--studio-muted)]" aria-live="polite">
            {status === 'saving' ? (isEn ? 'Saving…' : 'Salvando…') : status === 'saved' ? (isEn ? 'Saved' : 'Salvo') : status === 'error' ? (isEn ? 'Save error' : 'Erro ao salvar') : (isEn ? 'Local draft' : 'Rascunho local')}
          </span>
          <button type="button" onClick={() => void saveSong()} disabled={!dirty || status === 'saving'}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-[var(--studio-text)] text-[var(--studio-surface)] text-xs font-semibold disabled:opacity-40">
            <Save className="w-3.5 h-3.5" /> {isEn ? 'Save now' : 'Salvar agora'}
          </button>
        </div>
      </header>

      <div className="flex items-center justify-between gap-3 border-b border-[var(--studio-border)] pb-3">
        <div className="inline-flex p-1 rounded-lg bg-[var(--studio-subtle)] border border-[var(--studio-border)]">
          <button type="button" onClick={() => setMode('edit')} className={`px-3 py-1.5 text-xs rounded-md ${mode === 'edit' ? 'bg-[var(--studio-raised)] text-[var(--studio-text)] shadow-sm' : 'text-[var(--studio-muted)]'}`}>{isEn ? 'Edit' : 'Edição'}</button>
          <button type="button" onClick={() => setMode('read')} className={`px-3 py-1.5 text-xs rounded-md ${mode === 'read' ? 'bg-[var(--studio-raised)] text-[var(--studio-text)] shadow-sm' : 'text-[var(--studio-muted)]'}`}>{isEn ? 'Read' : 'Leitura'}</button>
        </div>
        {mode === 'edit' && <div className="flex items-center gap-2 text-xs text-[var(--studio-muted)]">{isEn ? 'Changes are saved automatically' : 'As alterações são salvas automaticamente'}</div>}
      </div>

      {mode === 'edit' ? (
        <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_280px] gap-4">
          <div className="studio-card p-4 sm:p-6 min-w-0">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
              <input value={title} onChange={(event) => { setTitle(event.target.value); markDirty(); }} placeholder={isEn ? 'Song title (optional)' : 'Nome da música (opcional)'} className="w-full bg-transparent border-b border-[var(--studio-border)] py-2 text-lg font-semibold outline-none focus:border-[var(--studio-accent)]" />
              <input value={artist} onChange={(event) => { setArtist(event.target.value); markDirty(); }} placeholder={isEn ? 'Artist (optional)' : 'Artista (opcional)'} className="w-full bg-transparent border-b border-[var(--studio-border)] py-2 text-sm outline-none focus:border-[var(--studio-accent)]" />
            </div>
            <div className="flex flex-wrap items-center gap-2 mb-3">
              <button type="button" onClick={openNewChord} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg studio-btn-accent text-xs font-semibold"><Plus className="w-3.5 h-3.5" /> {isEn ? 'Add chord at cursor' : 'Adicionar acorde na posição'}</button>
              <button type="button" onClick={() => setShowSectionInput((value) => !value)} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[var(--studio-border)] text-xs text-[var(--studio-text)]"><Plus className="w-3.5 h-3.5" /> {isEn ? 'Add section' : 'Adicionar seção'}</button>
              <label className="ml-auto flex items-center gap-2 text-xs text-[var(--studio-muted)]">{isEn ? 'Key' : 'Tom'}
                <select value={key} onChange={(event) => { setKey(event.target.value); markDirty(); }} className="bg-[var(--studio-subtle)] border border-[var(--studio-border)] rounded-md px-2 py-1.5 text-[var(--studio-text)]">
                  {['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B','Am','Bm','Cm','Dm','Em','Fm','Gm'].map((value) => <option key={value}>{value}</option>)}
                </select>
              </label>
              <label className="flex items-center gap-2 text-xs text-[var(--studio-muted)]">{isEn ? 'Time' : 'Compasso'}
                <select value={timeSignature} onChange={(event) => { setTimeSignature(event.target.value); markDirty(); }} className="bg-[var(--studio-subtle)] border border-[var(--studio-border)] rounded-md px-2 py-1.5 text-[var(--studio-text)]">
                  {['4/4','3/4','6/8','2/4','12/8'].map((value) => <option key={value}>{value}</option>)}
                </select>
              </label>
            </div>

            {showChordPicker && (
              <div className="relative z-10 mb-3 max-w-md rounded-xl border border-[var(--studio-accent-border)] bg-[var(--studio-raised)] p-3 shadow-xl">
                <div className="flex items-center gap-2">
                  <input autoFocus value={chordSearch} onChange={(event) => setChordSearch(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && chordSearch.trim()) insertChord(chordSearch.trim()); if (event.key === 'Escape') setShowChordPicker(false); }} placeholder={isEn ? 'Search or type a chord (F#m7)' : 'Busque ou digite um acorde (F#m7)'} className="min-w-0 flex-1 bg-[var(--studio-bg)] border border-[var(--studio-border)] rounded-lg px-3 py-2 text-sm outline-none focus:border-[var(--studio-accent)]" />
                  <button type="button" onClick={() => setShowChordPicker(false)} aria-label={isEn ? 'Close' : 'Fechar'} className="p-2 text-[var(--studio-muted)]"><X className="w-4 h-4" /></button>
                </div>
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {(chordSearch ? filteredChords : COMMON_CHORDS.slice(0, 10)).map((symbol) => <button key={symbol} type="button" onClick={() => insertChord(symbol)} className="px-2.5 py-1.5 rounded-md bg-[var(--studio-subtle)] text-xs font-semibold hover:text-[var(--studio-accent)]">{symbol}</button>)}
                  {chordSearch.trim() && !COMMON_CHORDS.includes(chordSearch.trim()) && <button type="button" onClick={() => insertChord(chordSearch.trim())} className="px-2.5 py-1.5 rounded-md studio-btn-accent text-xs">{isEn ? 'Use' : 'Usar'} “{chordSearch.trim()}”</button>}
                </div>
                {selectedChordId && <button type="button" onClick={() => removeChord(selectedChordId)} className="inline-flex items-center gap-1 mt-3 text-xs text-red-400"><Trash2 className="w-3.5 h-3.5" /> {isEn ? 'Remove chord' : 'Remover acorde'}</button>}
              </div>
            )}

            {showSectionInput && <form className="flex gap-2 mb-3" onSubmit={(event) => { event.preventDefault(); addSection(); }}>
              <input value={newSectionName} onChange={(event) => setNewSectionName(event.target.value)} placeholder={isEn ? 'Section name (Verse, Chorus…)' : 'Nome da seção (Verso, Refrão…)'} className="flex-1 min-w-0 bg-[var(--studio-subtle)] border border-[var(--studio-border)] rounded-lg px-3 py-2 text-sm" />
              <button type="submit" disabled={!newSectionName.trim()} className="px-3 py-2 rounded-lg studio-btn-accent text-xs disabled:opacity-40">{isEn ? 'Add' : 'Adicionar'}</button>
            </form>}

            <textarea ref={textareaRef} value={lyrics} onChange={(event) => { const next = event.target.value; setChords((current) => reconcileAnchors(lyrics, next, current)); setSections((current) => current.map((section) => ({ ...section, ...reconcileOffset(lyrics, next, section.offset) }))); setLyrics(next); setCursor(event.target.selectionStart); markDirty(); }} onSelect={(event) => setCursor(event.currentTarget.selectionStart)} onClick={(event) => setCursor(event.currentTarget.selectionStart)} onKeyUp={(event) => setCursor(event.currentTarget.selectionStart)} placeholder={isEn ? 'Paste or write your lyrics here…\n\nSelect a word or place the cursor where a chord should appear.' : 'Cole ou escreva sua letra aqui…\n\nSelecione uma palavra ou posicione o cursor onde o acorde deve entrar.'} spellCheck className="w-full min-h-[360px] resize-y bg-transparent text-[var(--studio-text)] text-[15px] leading-8 outline-none placeholder:text-[var(--studio-subdued)] border-t border-[var(--studio-border)] pt-4" />
            <p className="mt-2 text-[11px] text-[var(--studio-muted)]">{isEn ? 'Tip: click a word, then add a chord. Select an existing chord above the preview to change or remove it.' : 'Dica: clique numa palavra e adicione um acorde. Selecione um acorde na prévia para trocar ou remover.'}</p>
          </div>

          <aside className="space-y-3">
            <div className="studio-card p-4">
              <h3 className="text-sm font-semibold mb-3">{isEn ? 'Chord map' : 'Mapa de acordes'}</h3>
              {renderScore(false)}
              {chords.length === 0 && <p className="text-xs text-[var(--studio-muted)] mt-2">{isEn ? 'Your chords will appear above the lyrics.' : 'Seus acordes aparecerão acima da letra.'}</p>}
            </div>
            {sections.length > 0 && <div className="studio-card p-4">
              <h3 className="text-sm font-semibold mb-2">{isEn ? 'Sections' : 'Seções'}</h3>
              <div className="space-y-2">{sections.map((section) => <div key={section.id} className="flex items-center justify-between gap-2 text-xs"><span>{section.name}</span><button type="button" onClick={() => { setSections((current) => current.filter((item) => item.id !== section.id)); markDirty(); }} aria-label={isEn ? 'Remove section' : 'Remover seção'} className="text-[var(--studio-muted)] hover:text-red-400"><X className="w-3.5 h-3.5" /></button></div>)}</div>
            </div>}
          </aside>
        </div>
      ) : (
        <div className="studio-card p-4 sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--studio-border)] pb-4 mb-5">
            <div><h2 className="text-xl font-semibold">{title || (isEn ? 'Untitled song' : 'Música sem título')}</h2>{artist && <p className="text-sm text-[var(--studio-muted)] mt-1">{artist}</p>}</div>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => setTranspose((value) => value - 1)} className="p-2 rounded-lg border border-[var(--studio-border)]" aria-label={isEn ? 'Transpose down' : 'Baixar tom'}><ArrowDown className="w-4 h-4" /></button>
              <span className="text-xs font-mono min-w-8 text-center">{transpose > 0 ? '+' : ''}{transpose}</span>
              <button type="button" onClick={() => setTranspose((value) => value + 1)} className="p-2 rounded-lg border border-[var(--studio-border)]" aria-label={isEn ? 'Transpose up' : 'Subir tom'}><ArrowUp className="w-4 h-4" /></button>
              <label className="text-xs text-[var(--studio-muted)] flex items-center gap-2">{isEn ? 'Text size' : 'Tamanho'} <input type="range" min="14" max="28" value={fontScale} onChange={(event) => setFontScale(Number(event.target.value))} /></label>
              <label className="text-xs text-[var(--studio-muted)] flex items-center gap-1.5"><input type="checkbox" checked={autoScroll} onChange={(event) => setAutoScroll(event.target.checked)} /> {isEn ? 'Auto-scroll' : 'Rolagem automática'}</label>
            </div>
          </div>
          <div ref={readAreaRef} className="max-h-[68vh] overflow-y-auto py-3">
            {renderScore(true)}
          </div>
          <div className="flex items-center justify-between mt-4 pt-3 border-t border-[var(--studio-border)] text-xs text-[var(--studio-muted)]"><span>{isEn ? 'Original key' : 'Tom original'}: {key} · {timeSignature}</span><button type="button" onClick={() => setMode('edit')} className="text-[var(--studio-accent)] font-medium">{isEn ? 'Back to editing' : 'Voltar à edição'}</button></div>
        </div>
      )}

      {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
    </section>
  );
}
