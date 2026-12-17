import { useEffect, useState } from 'react';
import type { InstrumentType } from './types/music';
import { useWorkspace } from './hooks/useWorkspace';
import { usePreferences } from './hooks/usePreferences';
import { ErrorBoundary } from './components/ErrorBoundary';
import { IdentifierWorkspace } from './components/IdentifierWorkspace';
import { CircleOfFifthsView } from './components/CircleOfFifthsView';
import { IntegratedLibraryView } from './components/IntegratedLibraryView';
import { MusicDocumentEditor } from './components/MusicDocumentEditor';
import type { MaterialRecord, WorkspaceLink } from '../../shared/domain';
import { IndexedDbWorkspaceStore } from '../../shared/storage/indexedDbWorkspaceStore';

function StudioApp() {
  const {
    loading,
    folders,
    chords,
    tablatures,
    saveTablature,
    deleteTablature,
  } = useWorkspace();

  const {
    language,
    t,
  } = usePreferences();

  const [activeTab, setActiveTab] = useState<'projects' | 'song'>(() => {
    const requestedView = new URLSearchParams(window.location.search).get('navarroView');
    return requestedView === 'projects' ? 'projects' : 'song';
  });
  const [projectContextId, setProjectContextId] = useState<string | null>(() => new URLSearchParams(window.location.search).get('projectId'));
  const [libraryReturnSection, setLibraryReturnSection] = useState<'overview' | 'all' | 'collections' | 'projects' | 'trash'>('overview');
  const [libraryReturnCollectionId, setLibraryReturnCollectionId] = useState<string | null>(null);
  const [riderRefreshKey, setRiderRefreshKey] = useState(0);

  useEffect(() => {
    const handleGlobalNavigation = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (event.data?.type === 'NAVARRO_PROJECT_CONTEXT') {
        const projectId = typeof event.data.projectId === 'string' && event.data.projectId.trim() ? event.data.projectId : null;
        setProjectContextId(projectId);
        return;
      }
      if (event.data?.type === 'NAVARRO_RIDER_REFRESH') {
        setRiderRefreshKey((key) => key + 1);
        return;
      }
      if (event.data?.type !== 'NAVARRO_NAVIGATE') return;
      if (event.data.area === 'projects') setActiveTab('projects');
      if (event.data.area === 'cifralab') setActiveTab('song');
    };
    window.addEventListener('message', handleGlobalNavigation);
    // Let the NAVARRO shell know the iframe is ready to receive navigation.
    window.top?.postMessage({ type: 'NAVARRO_CIFRALAB_READY' }, window.location.origin);
    return () => window.removeEventListener('message', handleGlobalNavigation);
  }, []);

  const notifyGlobalNavigation = () => {
    window.top?.postMessage({ type: 'NAVARRO_OPEN_CIFRALAB', projectId: projectContextId }, window.location.origin);
  };
  const notifyLibraryNavigation = () => {
    window.top?.postMessage({ type: 'NAVARRO_OPEN_PROJECTS', projectId: projectContextId }, window.location.origin);
  };
  const [instrument, setInstrument] = useState<InstrumentType>('guitar');
  const [guitarTuningId, setGuitarTuningId] = useState('guitar-standard');
  const [bassTuningId, setBassTuningId] = useState('bass-4-standard');

  // Default open Cmaj7 on Guitar so user sees instant live identification on arrival
  const [guitarFrets, setGuitarFrets] = useState<number[]>([-1, 3, 2, 0, 0, 0]);
  const [bassFrets, setBassFrets] = useState<number[]>([-1, 3, 2, 4]);
  const [pianoMidi, setPianoMidi] = useState<number[]>([48, 52, 55, 59]);

  const [selectedSong, setSelectedSong] = useState<MaterialRecord | null>(null);
  const [selectedSongCollectionId, setSelectedSongCollectionId] = useState<string | null>(null);
  const [documentTool, setDocumentTool] = useState<'identifier' | 'circle' | null>(null);
  const [identifiedChordRequest, setIdentifiedChordRequest] = useState<{ id: string; symbol: string } | null>(null);

  const handleLoadVoicingInStudio = (payload: {
    instrument: InstrumentType;
    frets?: number[];
    midiNotes: number[];
  }) => {
    setInstrument(payload.instrument);
    if (payload.instrument === 'guitar' && payload.frets && payload.frets.length > 0) {
      setGuitarTuningId('guitar-standard');
      setGuitarFrets(payload.frets);
    } else if (payload.instrument === 'bass' && payload.frets && payload.frets.length > 0) {
      setBassTuningId(payload.frets.length === 5 ? 'bass-5-standard' : 'bass-4-standard');
      setBassFrets(payload.frets);
    } else {
      setInstrument('piano');
      setPianoMidi(payload.midiNotes);
    }
    setActiveTab('song');
  };

  const handleOpenSong = (material: MaterialRecord, collectionId?: string, returnSection?: 'overview' | 'all' | 'collections' | 'projects' | 'trash', returnCollectionId?: string | null) => {
    setSelectedSong(material);
    setSelectedSongCollectionId(collectionId ?? null);
    setLibraryReturnSection(returnSection ?? 'overview');
    setLibraryReturnCollectionId(returnCollectionId ?? collectionId ?? null);
    setActiveTab('song');
    notifyGlobalNavigation();
  };

  const handleBackToLibrary = () => {
    setSelectedSong(null);
    setSelectedSongCollectionId(null);
    setActiveTab('projects');
    notifyLibraryNavigation();
  };

  const handleCreateSong = (collectionId: string) => {
    setSelectedSong(null);
    setSelectedSongCollectionId(collectionId);
    setLibraryReturnSection('projects');
    setLibraryReturnCollectionId(collectionId);
    setActiveTab('song');
    notifyGlobalNavigation();
  };

  const handleSongSaved = async (material: MaterialRecord) => {
    setSelectedSong(material);
    const collectionId = selectedSongCollectionId;
    if (!collectionId) return;

    const store = new IndexedDbWorkspaceStore();
    try {
      await store.updateSnapshot((snapshot) => {
        if (!snapshot) throw new Error('Workspace NAVARRO ainda não foi inicializado.');
        const alreadyLinked = snapshot.links.some((link) =>
          link.subjectType === 'material' &&
          link.subjectId === material.id &&
          link.relation === 'in_collection' &&
          link.targetId === collectionId,
        );
        if (alreadyLinked) return snapshot;
        const now = new Date().toISOString();
        const link: WorkspaceLink = {
          id: `link_${globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2)}`,
          subjectType: 'material',
          subjectId: material.id,
          relation: 'in_collection',
          targetType: 'collection',
          targetId: collectionId,
          createdAt: now,
        };
        return {
          ...snapshot,
          workspace: { ...snapshot.workspace, updatedAt: now },
          links: [...snapshot.links, link],
        };
      });
    } catch (error) {
      console.error('Não foi possível vincular o documento à pasta da música:', error);
      throw error;
    } finally {
      await store.close();
    }
  };

  const documentToolContent = documentTool === 'identifier' ? (
    <IdentifierWorkspace
      t={t}
      language={language}
      instrument={instrument}
      onChangeInstrument={setInstrument}
      guitarTuningId={guitarTuningId}
      onChangeGuitarTuning={setGuitarTuningId}
      bassTuningId={bassTuningId}
      onChangeBassTuning={setBassTuningId}
      guitarFrets={guitarFrets}
      onChangeGuitarFrets={setGuitarFrets}
      bassFrets={bassFrets}
      onChangeBassFrets={setBassFrets}
      pianoMidi={pianoMidi}
      onChangePianoMidi={setPianoMidi}
      onInsertChord={(symbol) => {
        setIdentifiedChordRequest({ id: `${Date.now()}-${Math.random()}`, symbol });
        setDocumentTool(null);
      }}
    />
  ) : documentTool === 'circle' ? (
    <CircleOfFifthsView t={t} language={language} onLoadInStudio={(payload) => {
      handleLoadVoicingInStudio(payload);
      setActiveTab('song');
      setDocumentTool(null);
    }} />
  ) : null;

  return (
    <div className="min-h-screen bg-[var(--studio-bg)] text-[var(--studio-text)] flex flex-col transition-colors">

      <main className="flex-1 max-w-[1360px] w-full mx-auto px-4 sm:px-6 pt-4 pb-0 space-y-3">
        {loading ? (
          <div className="studio-card p-10 text-center text-sm text-[var(--studio-muted)]">
            CifraLab...
          </div>
        ) : (
          <>

            {activeTab === 'song' && (
              <MusicDocumentEditor
                key={selectedSong?.id ?? 'new-song'}
                t={t}
                language={language}
                material={selectedSong}
                onSaved={handleSongSaved}
                onNewSong={() => setSelectedSong(null)}
                onBackToLibrary={handleBackToLibrary}
                tablatures={tablatures}
                onSaveTablature={saveTablature}
                onDeleteTablature={deleteTablature}
                activeToolPanel={documentToolContent}
                activeToolPanelMode={documentTool}
                onSelectTool={setDocumentTool}
                identifiedChordRequest={identifiedChordRequest}
                onChordRequestHandled={(id) => setIdentifiedChordRequest((current) => current?.id === id ? null : current)}
              />
            )}

            {activeTab === 'projects' && (
              <IntegratedLibraryView
                language={language}
                projectId={projectContextId}
                riderRefreshKey={riderRefreshKey}
                folders={folders}
                chords={chords}
                tablatures={tablatures}
                onOpenSong={handleOpenSong}
                onCreateSong={handleCreateSong}
                initialSection={libraryReturnSection}
                initialCollectionId={libraryReturnCollectionId}
                onOpenRider={(projectId) => {
                  window.top?.postMessage({ type: 'NAVARRO_OPEN_RIDER', projectId }, window.location.origin);
                }}
              />
            )}
          </>
        )}
      </main>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <StudioApp />
    </ErrorBoundary>
  );
}
