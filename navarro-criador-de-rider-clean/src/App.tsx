import React, { useState, useEffect, useCallback, useRef } from 'react';
import { RiderState } from './types';
import { createEmptyRiderState } from './data/defaults';
import { defaultDemoRider } from './data/defaultDemo';
import { collectRiderWarnings } from './utils/connectionLogic';
import { Navbar } from './components/Navbar';
import type { OverlaySectionId } from './components/TopNavCards';
import { CanvasToolbar, CanvasToolId } from './components/CanvasToolbar';
import { toggleStageEquipmentLabels } from './utils/canvasTools';
import { RightPanel } from './components/RightPanel';
import { ShowDetailsTab } from './components/ShowDetailsTab';
import { EquipmentTab } from './components/EquipmentTab';
import { StageMapTab } from './components/StageMapTab';
import { CablingTab } from './components/CablingTab';
import { HouseInfraTab } from './components/HouseInfraTab';
import { PreviewExportTab } from './components/PreviewExportTab';
import { TemplateLibraryModal } from './components/TemplateLibraryModal';
import { normalizeImportedRiderState } from './utils/templateLibrary';
import { getRiderStorageKey, loadRiderState, saveRiderState } from './utils/riderStorage';
import { IndexedDbWorkspaceStore } from '../../shared/storage/indexedDbWorkspaceStore';
import { triggerBlobDownload } from './utils/exportCapture';
import {
  RiderHistoryStore,
  createHistoryStore,
  commitHistoryState,
  commitDragBatchEnd,
  undoRiderHistory,
  redoRiderHistory,
} from './utils/historyState';
import { AlertTriangle, X, ChevronRight, ChevronLeft, RotateCcw, Home, FolderKanban, Music2, SlidersHorizontal, Settings2, ArrowUpRight } from 'lucide-react';

const LEFT_BAR_COLLAPSED_KEY = 'tecnica_rider_left_bar_collapsed';
const RIGHT_BAR_COLLAPSED_KEY = 'tecnica_rider_right_bar_collapsed';
const ACTIVE_PROJECT_STORAGE_KEY = 'navarro_active_project_id';
const HOME_WELCOME_SEEN_KEY = 'navarro_home_welcome_seen_v1';

const OVERLAY_TITLES: Record<OverlaySectionId, { eyebrow: string; title: string }> = {
  dados: { eyebrow: 'PROJETO / METADADOS', title: 'Dados do show' },
  equipamentos: { eyebrow: 'INVENTÁRIO / BACKLINE', title: 'Equipamentos' },
  cabos: { eyebrow: 'ROTEAMENTO / SINAL', title: 'Conexões e cabos' },
  infra: { eyebrow: 'PRODUÇÃO / CASA', title: 'Infraestrutura' },
};

function RiderWorkspace({ projectId }: { projectId?: string | null } = {}) {
  const riderStorageKey = getRiderStorageKey(projectId);
  const [themePreference, setThemePreference] = useState<'dark' | 'light' | 'system'>(() => {
    try {
      const saved = localStorage.getItem('navarro_theme_preference');
      return saved === 'light' || saved === 'system' ? saved : 'dark';
    } catch { return 'dark'; }
  });
  const [resolvedTheme, setResolvedTheme] = useState<'dark' | 'light'>(() => {
    try { return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'; }
    catch { return 'dark'; }
  });
  const [interfaceLanguage, setInterfaceLanguage] = useState<'pt' | 'en'>(() => {
    try { return localStorage.getItem('navarro_interface_language') === 'en' ? 'en' : 'pt'; }
    catch { return 'pt'; }
  });

  useEffect(() => {
    try {
      localStorage.setItem('navarro_theme_preference', themePreference);
      localStorage.setItem('navarro_interface_language', interfaceLanguage);
      window.dispatchEvent(new CustomEvent('navarro:preferences-changed', { detail: interfaceLanguage }));
    } catch (error) {
      console.error('Não foi possível salvar as preferências do NAVARRO:', error);
    }
  }, [themePreference, interfaceLanguage]);

  useEffect(() => {
    const root = document.documentElement;
    root.lang = interfaceLanguage === 'en' ? 'en' : 'pt-BR';
    const media = window.matchMedia('(prefers-color-scheme: light)');
    const applyTheme = () => {
      const resolved = themePreference === 'system' ? (media.matches ? 'light' : 'dark') : themePreference;
      root.dataset.theme = resolved;
      setResolvedTheme(resolved);
    };
    applyTheme();
    if (themePreference === 'system') {
      media.addEventListener('change', applyTheme);
      return () => media.removeEventListener('change', applyTheme);
    }
  }, [themePreference, interfaceLanguage]);

  const [initialLoad] = useState(() => loadRiderState(undefined, riderStorageKey));
  const [history, setHistory] = useState<RiderHistoryStore>(() =>
    createHistoryStore(initialLoad.state)
  );
  const state = history.present;
  const [saveStatus, setSaveStatus] = useState<'saving' | 'saved' | 'error'>(() =>
    initialLoad.status === 'error' ? 'error' : 'saving'
  );
  const [projectRiderReady, setProjectRiderReady] = useState(!projectId);
  const skipInitialPersistenceRef = useRef(initialLoad.status === 'error');
  const batchBaseStateRef = useRef<RiderState | null>(null);

  const [showWarningsPanel, setShowWarningsPanel] = useState<boolean>(false);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [activeOverlayPanel, setActiveOverlayPanel] = useState<OverlaySectionId | null>(null);
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState<boolean>(false);
  const [templateModalState, setTemplateModalState] = useState<{
    open: boolean;
    mode: 'browse' | 'save';
  }>({ open: false, mode: 'browse' });
  const quickImportInputRef = useRef<HTMLInputElement>(null);

  // Independent collapsible sidebar states with persistent memory
  const [isLeftBarCollapsed, setIsLeftBarCollapsed] = useState<boolean>(() => {
    try {
      const val = localStorage.getItem(LEFT_BAR_COLLAPSED_KEY);
      return val ? JSON.parse(val) : false;
    } catch {
      return false;
    }
  });

  const [showMapText, setShowMapText] = useState<boolean>(() => {
    try { return localStorage.getItem('navarro_show_map_text') !== 'false'; } catch { return true; }
  });
  const [showMapConnections, setShowMapConnections] = useState<boolean>(() => {
    try { return localStorage.getItem('navarro_show_map_connections') !== 'false'; } catch { return true; }
  });

  const [showEquipmentBoxes, setShowEquipmentBoxes] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('navarro_show_equipment_boxes');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  const [isRightBarCollapsed, setIsRightBarCollapsed] = useState<boolean>(() => {
    try {
      const val = localStorage.getItem(RIGHT_BAR_COLLAPSED_KEY);
      return val ? JSON.parse(val) : false;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(LEFT_BAR_COLLAPSED_KEY, JSON.stringify(isLeftBarCollapsed));
    } catch (e) {
      console.error('Erro ao salvar estado da barra esquerda:', e);
    }
  }, [isLeftBarCollapsed]);

  useEffect(() => {
    try { localStorage.setItem('navarro_show_map_text', String(showMapText)); } catch (e) { console.error('Erro ao salvar visibilidade dos textos:', e); }
  }, [showMapText]);

  useEffect(() => {
    try { localStorage.setItem('navarro_show_map_connections', String(showMapConnections)); } catch (e) { console.error('Erro ao salvar visibilidade das conexões:', e); }
  }, [showMapConnections]);

  useEffect(() => {
    try {
      localStorage.setItem('navarro_show_equipment_boxes', String(showEquipmentBoxes));
    } catch (e) {
      console.error('Erro ao salvar preferência de molduras:', e);
    }
  }, [showEquipmentBoxes]);

  useEffect(() => {
    try {
      localStorage.setItem(RIGHT_BAR_COLLAPSED_KEY, JSON.stringify(isRightBarCollapsed));
    } catch (e) {
      console.error('Erro ao salvar estado da barra direita:', e);
    }
  }, [isRightBarCollapsed]);

  // Active canvas editing tool: 'select' (default), 'pan' (hand), 'cable', or 'text'
  const [activeTool, setActiveTool] = useState<CanvasToolId>('select');

  // Lifted canvas selection state shared between StageMapTab and RightPanel Inspector
  const [selectedEqId, setSelectedEqId] = useState<string | null>(null);
  const [selectedConnId, setSelectedConnId] = useState<string | null>(null);
  const [selectedAreaId, setSelectedAreaId] = useState<string | null>(null);
  const [selectedLabelId, setSelectedLabelId] = useState<string | null>(null);
  const [selectedElementId, setSelectedElementId] = useState<string | null>(null);

  const [openConnEditorSignal, setOpenConnEditorSignal] = useState<{
    connId: string;
    nonce: number;
  } | null>(null);

  // Zoom & canvas action triggers
  const [zoom, setZoom] = useState<number>(1.6);
  const [triggerQuickAdd, setTriggerQuickAdd] = useState<number>(0);
  const [triggerAddElement, setTriggerAddElement] = useState<number>(0);
  const [triggerOrganizeCables, setTriggerOrganizeCables] = useState<number>(0);
  const [triggerAddRouteArea, setTriggerAddRouteArea] = useState<{
    kind: 'avoid' | 'corridor';
    customLabel?: string;
  } | null>(null);
  const [resetCanvasVersion, setResetCanvasVersion] = useState<number>(0);

  const clearAllSelections = useCallback(() => {
    setSelectedEqId(null);
    setSelectedConnId(null);
    setSelectedAreaId(null);
    setSelectedLabelId(null);
    setSelectedElementId(null);
  }, []);

  const beginHistoryBatch = useCallback(() => {
    setHistory(current => {
      if (!batchBaseStateRef.current) {
        batchBaseStateRef.current = JSON.parse(JSON.stringify(current.present));
      }
      return current;
    });
  }, []);

  const endHistoryBatch = useCallback(() => {
    const base = batchBaseStateRef.current;
    batchBaseStateRef.current = null;
    if (!base) return;
    setHistory(current => commitDragBatchEnd(current, base, current.present));
  }, []);

  const setState: React.Dispatch<React.SetStateAction<RiderState>> = useCallback(updater => {
    setHistory(prevStore => {
      const prev = prevStore.present;
      const next = typeof updater === 'function' ? updater(prev) : updater;
      if (next === prev) return prevStore;

      if (batchBaseStateRef.current) {
        return { ...prevStore, present: next };
      }

      const isTextEdit =
        next.showDetails !== prev.showDetails ||
        next.houseInfra !== prev.houseInfra;
      const coalesceKey = isTextEdit ? `text-${prev.activeTab}` : undefined;
      return commitHistoryState(prevStore, next, { coalesceKey });
    });
  }, []);

  const handleUndo = useCallback(() => {
    setHistory(prev => undoRiderHistory(prev));
  }, []);

  const handleRedo = useCallback(() => {
    setHistory(prev => redoRiderHistory(prev));
  }, []);

  // Global shortcuts: Undo/Redo + Escape for overlay / reset modal
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isResetConfirmOpen) {
          setIsResetConfirmOpen(false);
          return;
        }
        if (templateModalState.open) {
          setTemplateModalState(prev => ({ ...prev, open: false }));
          return;
        }
        if (activeOverlayPanel) {
          setActiveOverlayPanel(null);
          return;
        }
        if (activeTool !== 'select') {
          setActiveTool('select');
          return;
        }
      }

      const target = e.target as HTMLElement | null;
      const isTypingTarget =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isTypingTarget) return;

      const isMod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (!isMod && !e.altKey && state.activeTab !== 'previa' && !activeOverlayPanel && !templateModalState.open) {
        if (key === 'v') {
          setActiveTool('select');
          return;
        }
        if (key === 'h') {
          setActiveTool('pan');
          return;
        }
        if (key === 'c') {
          setActiveTool('cable');
          return;
        }
        if (key === 't') {
          setActiveTool('text');
          return;
        }
        if (key === 'l') {
          setState(prev => toggleStageEquipmentLabels(prev));
          return;
        }
      }

      if (!isMod) return;
      if (key === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if (key === 'y' || (key === 'z' && e.shiftKey)) {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleUndo,
    handleRedo,
    activeOverlayPanel,
    isResetConfirmOpen,
    templateModalState.open,
    activeTool,
    state.activeTab,
    setState,
  ]);

  // Project-bound Riders use a dedicated IndexedDB record and update their
  // Library material/link in the same transaction. localStorage is read only
  // as a one-time migration path for Riders created by earlier beta versions.
  useEffect(() => {
    if (!projectId) {
      setProjectRiderReady(true);
      return;
    }
    let cancelled = false;
    const store = new IndexedDbWorkspaceStore();
    void store.loadProjectRider(projectId)
      .then(async (saved) => {
        if (cancelled) return;
        if (saved) {
          if (!saved.showDetails || typeof saved.showDetails !== 'object' || !Array.isArray(saved.equipments)) {
            throw new Error('O Rider salvo para este projeto não passou pela validação estrutural.');
          }
          skipInitialPersistenceRef.current = false;
          const savedState = saved as Partial<RiderState> & Pick<RiderState, 'showDetails' | 'equipments'>;
          setHistory(createHistoryStore(normalizeImportedRiderState(savedState)));
          setSaveStatus('saved');
          return;
        }
        if (initialLoad.status === 'loaded') {
          skipInitialPersistenceRef.current = false;
          await store.saveProjectRider(projectId, initialLoad.state as unknown as Record<string, unknown>);
          if (!cancelled) setSaveStatus('saved');
          return;
        }
        if (initialLoad.status === 'empty') {
          skipInitialPersistenceRef.current = false;
          setHistory(createHistoryStore({ ...createEmptyRiderState(), activeTab: 'mapa' }));
          setSaveStatus('saved');
          return;
        }
        // Preserve unreadable legacy bytes; do not silently replace them.
        skipInitialPersistenceRef.current = true;
        setSaveStatus('error');
      })
      .catch((cause) => {
        if (!cancelled) {
          setSaveStatus('error');
          console.error('Não foi possível carregar o Rider vinculado ao projeto:', cause);
        }
      })
      .finally(() => {
        if (!cancelled) setProjectRiderReady(true);
        void store.close();
      });
    return () => { cancelled = true; void store.close(); };
  }, [projectId]);

  // Persist RiderState and expose the actual result to the save indicator.
  useEffect(() => {
    if (projectId) {
      if (!projectRiderReady) return;
      if (skipInitialPersistenceRef.current) {
        skipInitialPersistenceRef.current = false;
        return;
      }
      setSaveStatus('saving');
      const store = new IndexedDbWorkspaceStore();
      void store.saveProjectRider(projectId, state as unknown as Record<string, unknown>)
        .then(() => {
          // Keep the old project key as a recoverable migration copy for older builds.
          saveRiderState(state, undefined, riderStorageKey);
          setSaveStatus('saved');
          window.top?.postMessage({ type: 'NAVARRO_RIDER_SAVED', projectId }, window.location.origin);
        })
        .catch((cause) => {
          setSaveStatus('error');
          console.error('Não foi possível salvar e sincronizar o Rider do projeto:', cause);
        })
        .finally(() => { void store.close(); });
      return;
    }

    // A standalone Rider (not opened from a Library project) retains its own
    // legacy workspace until it is explicitly attached to a Library project.
    if (skipInitialPersistenceRef.current) {
      skipInitialPersistenceRef.current = false;
      return;
    }
    setSaveStatus('saving');
    setSaveStatus(saveRiderState(state, undefined, riderStorageKey) ? 'saved' : 'error');
  }, [state, riderStorageKey, projectId, projectRiderReady]);

  // Auto-dismiss transient status toast
  useEffect(() => {
    if (!statusBanner) return;
    const t = window.setTimeout(() => setStatusBanner(null), 4000);
    return () => window.clearTimeout(t);
  }, [statusBanner]);

  const handleRequestReset = () => {
    setIsResetConfirmOpen(true);
  };
  const handleConfirmReset = () => {
    const empty: RiderState = { ...createEmptyRiderState(), activeTab: 'mapa' };
    batchBaseStateRef.current = null;
    setHistory(createHistoryStore(empty));
    clearAllSelections();
    setActiveOverlayPanel(null);
    setShowWarningsPanel(false);
    setActiveTool('select');
    setZoom(1);
    setOpenConnEditorSignal(null);
    setTriggerAddRouteArea(null);
    setResetCanvasVersion(v => v + 1);
    setIsResetConfirmOpen(false);
    setStatusBanner(interfaceLanguage === 'en' ? 'Rider reset to a blank project.' : 'Rider reiniciado do zero.');
  };

  const handleLoadDemo = () => {
    const demo: RiderState = { ...defaultDemoRider, activeTab: 'mapa' };
    clearAllSelections();
    setActiveOverlayPanel(null);
    setHistory(prev => commitHistoryState(prev, demo, { forceNewFrame: true }));
    setStatusBanner(interfaceLanguage === 'en' ? 'Editable example loaded.' : 'Exemplo editável carregado.');
  };

  const handleExportJson = () => {
    const json = JSON.stringify(state, null, 2);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const slug = (state.showDetails.artistName || 'projeto')
      .toLowerCase()
      .replace(/[^a-z0-9]+/gi, '-')
      .replace(/^-|-$/g, '');
    triggerBlobDownload(blob, `rider-tecnico-${slug || 'projeto'}.json`);
  };

  const handleApplyTemplateState = useCallback(
    (nextState: RiderState, templateName: string) => {
      batchBaseStateRef.current = null;
      clearAllSelections();
      setActiveOverlayPanel(null);
      setShowWarningsPanel(false);
      setActiveTool('select');
      setZoom(1);
      setOpenConnEditorSignal(null);
      setTriggerAddRouteArea(null);
      setResetCanvasVersion(v => v + 1);
      setHistory(prev => commitHistoryState(prev, nextState, { forceNewFrame: true }));
      setStatusBanner(interfaceLanguage === 'en' ? `Template "${templateName}" loaded in the editor.` : `Modelo "${templateName}" carregado no editor.`);
    },
    [clearAllSelections, interfaceLanguage]
  );

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fileReader = new FileReader();
    fileReader.readAsText(file, 'UTF-8');
    fileReader.onload = event => {
      try {
        const parsed = JSON.parse(event.target?.result as string);
        if (parsed && parsed.showDetails && Array.isArray(parsed.equipments)) {
          const imported = normalizeImportedRiderState(parsed);
          clearAllSelections();
          setActiveOverlayPanel(null);
          setHistory(prev => commitHistoryState(prev, imported, { forceNewFrame: true }));
          setStatusBanner(interfaceLanguage === 'en' ? 'Project imported successfully.' : 'Projeto importado com sucesso.');
        } else {
          setStatusBanner(interfaceLanguage === 'en' ? 'This JSON file is not a valid Technical Rider project.' : 'Arquivo JSON inválido para Rider Técnico.');
        }
      } catch {
        setStatusBanner(interfaceLanguage === 'en' ? 'Could not read the JSON file.' : 'Não foi possível ler o arquivo JSON.');
      }
    };
    e.target.value = '';
  };

  const handleNavigateTarget = (tab: RiderState['activeTab']) => {
    if (tab === 'previa') {
      setActiveOverlayPanel(null);
      setState(prev => ({ ...prev, activeTab: 'previa' }));
      return;
    }
    setState(prev => ({ ...prev, activeTab: 'mapa' }));
    if (tab === 'dados' || tab === 'equipamentos' || tab === 'cabos' || tab === 'infra') {
      setActiveOverlayPanel(tab);
    } else {
      setActiveOverlayPanel(null);
    }
  };

  const handleTogglePreview = () => {
    setActiveOverlayPanel(null);
    setState(prev => ({
      ...prev,
      activeTab: prev.activeTab === 'previa' ? 'mapa' : 'previa',
    }));
  };

  const handleSave = useCallback(async () => {
    setSaveStatus('saving');
    try {
      if (projectId) {
        const store = new IndexedDbWorkspaceStore();
        try {
          await store.saveProjectRider(projectId, state as unknown as Record<string, unknown>);
          // Keep the legacy key as a recoverable copy for older beta builds.
          saveRiderState(state, undefined, riderStorageKey);
          window.top?.postMessage({ type: 'NAVARRO_RIDER_SAVED', projectId }, window.location.origin);
        } finally {
          await store.close();
        }
      } else if (!saveRiderState(state, undefined, riderStorageKey)) {
        throw new Error('Não foi possível salvar o Rider neste navegador.');
      }
      setSaveStatus('saved');
      setStatusBanner(interfaceLanguage === 'en' ? 'Rider saved successfully.' : 'Rider salvo na Biblioteca.');
    } catch (cause) {
      setSaveStatus('error');
      setStatusBanner(cause instanceof Error ? cause.message : (interfaceLanguage === 'en' ? 'Could not save the Rider.' : 'Não foi possível salvar o Rider.'));
    }
  }, [projectId, state, riderStorageKey, interfaceLanguage]);

  const warnings = collectRiderWarnings(state);
  const getWarningCopy = (warning: (typeof warnings)[number]) => {
    if (interfaceLanguage !== 'en') {
      return { title: warning.title, description: warning.description };
    }

    if (warning.id === 'warn-artist-name') {
      return {
        title: 'Artist/band name not provided',
        description: 'Enter the artist name in the Show Details tab to identify the rider in the export.',
      };
    }

    if (warning.id.startsWith('warn-unpos-')) {
      return {
        title: warning.title.replace(/^Equipamento sem posição no mapa: /, 'Equipment not positioned on stage: '),
        description: 'Manually position this item in the Stage Map tab.',
      };
    }

    if (warning.id.startsWith('warn-broken-conn-')) {
      return {
        title: warning.title.replace(/^Conexão com ponto ausente/, 'Connection with a missing endpoint'),
        description: 'A connected piece of equipment or port was removed. Review or reassign the endpoints in the Cabling table.',
      };
    }

    if (warning.id.startsWith('warn-compat-')) {
      const reason = warning.description;
      const translations: Array<[RegExp, string]> = [
        [/^Selecione os equipamentos de origem e destino para continuar\.$/, 'Select the source and destination equipment to continue.'],
        [/^Origem e destino não podem ser o mesmo equipamento\.$/, 'Source and destination cannot be the same piece of equipment.'],
        [/^Selecione uma porta válida na origem e uma porta válida no destino\.$/, 'Select a valid source port and a valid destination port.'],
        [/^Direção incompatível: a porta de origem "(.+)" é uma ENTRADA\. Escolha uma porta de SAÍDA ou bidirecional na origem\.$/, 'Incompatible direction: source port "$1" is an INPUT. Choose an OUTPUT or bidirectional port on the source equipment.'],
        [/^Direção incompatível: a porta de destino "(.+)" é uma SAÍDA\. Escolha uma porta de ENTRADA ou bidirecional no destino\.$/, 'Incompatible direction: destination port "$1" is an OUTPUT. Choose an INPUT or bidirectional port on the destination equipment.'],
        [/^A entrada "(.+)" de (.+) já está ocupada \((.+)\)\. Escolha uma entrada livre ou aumente a quantidade de entradas\.$/, 'Input "$1" on $2 is already occupied ($3). Choose a free input or increase the number of inputs.'],
        [/^A porta "(.+)" de (.+) já está recebendo energia de outra tomada\.$/, 'Port "$1" on $2 is already receiving power from another outlet.'],
        [/^Incompatibilidade crítica: o tipo de sinal Energia \(AC\) não pode ser usado em portas de áudio\/dados \((.+) → (.+)\)\.$/, 'Critical incompatibility: the Power (AC) signal type cannot be used with audio/data ports ($1 → $2).'],
        [/^Incompatibilidade crítica: portas de energia elétrica \((.+) → (.+)\) não aceitam sinal "(.+)"\. Selecione Energia \(AC\)\.$/, 'Critical incompatibility: electrical power ports ($1 → $2) do not accept the "$3" signal. Select Power (AC).'],
        [/^Sinal de áudio incompatível com a porta "(.+)" \((.+) · (.+)\)\.$/, 'Audio signal is incompatible with port "$1" ($2 · $3).'],
        [/^Sinal USB incompatível com as portas selecionadas \((.+) → (.+)\)\. Utilize portas USB ou altere o tipo de sinal\.$/, 'USB signal is incompatible with the selected ports ($1 → $2). Use USB ports or change the signal type.'],
        [/^Sinal MIDI incompatível com as portas analógicas \((.+) → (.+)\)\. Selecione portas MIDI\/USB ou ajuste o tipo de sinal\.$/, 'MIDI signal is incompatible with the analog ports ($1 → $2). Select MIDI/USB ports or adjust the signal type.'],
        [/^Sinal digital incompatível com as portas selecionadas \((.+) → (.+)\)\.$/, 'Digital signal is incompatible with the selected ports ($1 → $2).'],
        [/^Sinal de vídeo incompatível com as portas selecionadas \((.+) → (.+)\)\.$/, 'Video signal is incompatible with the selected ports ($1 → $2).'],
        [/^Categoria "Energia" incompatível com portas ou sinal de áudio\/dados\. Ajuste a categoria ou o tipo de sinal\.$/, 'The "Power" category is incompatible with audio/data ports or signals. Adjust the category or signal type.'],
        [/^Portas de energia elétrica exigem a categoria "Energia" \(ou "Outros"\)\.$/, 'Electrical power ports require the "Power" (or "Other") category.'],
        [/^A categoria selecionada \((.+)\) não corresponde ao tipo de sinal "(.+)"\.$/, 'The selected category ($1) does not match the "$2" signal type.'],
        [/^A categoria MIDI não é compatível com o sinal "(.+)"\.$/, 'The MIDI category is incompatible with the "$1" signal.'],
        [/^A categoria USB \/ Dados não é compatível com o sinal "(.+)"\.$/, 'The USB / Data category is incompatible with the "$1" signal.'],
        [/^A categoria Vídeo não é compatível com o sinal "(.+)"\.$/, 'The Video category is incompatible with the "$1" signal.'],
        [/^O cabo informado \("(.+)"\) é de energia elétrica \(AC\), incompatível com portas de sinal \((.+) → (.+)\)\.$/, 'The specified cable ("$1") is an AC power cable and is incompatible with signal ports ($2 → $3).'],
        [/^O cabo informado \("(.+)"\) é de áudio, incompatível com portas de energia elétrica\.$/, 'The specified cable ("$1") is an audio cable and is incompatible with electrical power ports.'],
        [/^O cabo informado \("(.+)"\) é USB, incompatível com portas analógicas \((.+) → (.+)\)\.$/, 'The specified cable ("$1") is USB and is incompatible with analog ports ($2 → $3).'],
        [/^Atenção: ambos os pontos \("(.+)" e "(.+)"\) são SAÍDAS \(Output\)\. Conecte uma saída a uma entrada ou ponto bidirecional\.$/, 'Warning: both ports ("$1" and "$2") are OUTPUTS. Connect an output to an input or bidirectional port.'],
        [/^Atenção: ambos os pontos \("(.+)" e "(.+)"\) são ENTRADAS \(Input\)\. Verifique a direção do fluxo de sinal\.$/, 'Warning: both ports ("$1" and "$2") are INPUTS. Check the signal flow direction.'],
        [/^Incompatibilidade crítica: você está tentando conectar um ponto de energia elétrica \(AC\) a um ponto de sinal de áudio\/dados\.$/, 'Critical incompatibility: you are trying to connect an AC power port to an audio/data signal port.'],
        [/^Os tipos de sinal diferem \((.+) -> (.+)\)\. Confirme se há conversor ou interface intermediária\.$/, 'Signal types differ ($1 -> $2). Check whether a converter or intermediate interface is available.'],
        [/^Um dos pontos de conexão não foi encontrado ou especificado\. Você pode registrar o cabo manualmente\.$/, 'One of the connection points was not found or specified. You can record the cable manually.'],
        [/^Um ou ambos os pontos possuem conector ou sinal "Não especificado"\. A compatibilidade técnica não pôde ser confirmada automaticamente; registre ou edite o cabo manualmente\.$/, 'One or both ports have an unspecified connector or signal. Technical compatibility could not be confirmed automatically; record or edit the cable manually.'],
        [/^Conectores diferentes \((.+) para (.+)\)\. Verifique se o cabo híbrido ou adaptador é adequado\.$/, 'Different connectors ($1 to $2). Check whether a hybrid cable or adapter is suitable.'],
      ];
      const match = translations.find(([pattern]) => pattern.test(reason));
      return {
        title: warning.title.replace(/^Alerta de compatibilidade:/, 'Compatibility warning:'),
        description: match ? reason.replace(match[0], match[1]) : 'This connection is incompatible with its current ports or signal settings. Review the connection in the Cabling tab.',
      };
    }

    return { title: warning.title, description: warning.description };
  };
  const canUndo = history.past.length > 0;
  const canRedo = history.future.length > 0;
  const isMapMode = state.activeTab !== 'previa';
  const overlayTitles = interfaceLanguage === 'en'
    ? {
        dados: { eyebrow: 'PROJECT / METADATA', title: 'Show details' },
        equipamentos: { eyebrow: 'INVENTORY / BACKLINE', title: 'Equipment' },
        cabos: { eyebrow: 'ROUTING / SIGNAL', title: 'Connections & cables' },
        infra: { eyebrow: 'PRODUCTION / VENUE', title: 'Infrastructure' },
      }
    : OVERLAY_TITLES;

  return (
    <div data-theme={resolvedTheme} className="nv-app-shell mt-[52px] h-[calc(100dvh-52px)] w-full overflow-hidden md:ml-0 md:mt-[52px] md:h-[calc(100dvh-52px)] md:w-full bg-[var(--nv-bg)] text-[var(--nv-text)] flex flex-col print:mt-0 print:h-auto print:w-auto print:overflow-visible print:bg-white print:text-slate-900">
      {/* Top Navbar */}
      <Navbar
        state={state}
        activeOverlay={activeOverlayPanel}
        onSelectOverlay={section =>
          setActiveOverlayPanel(curr => (curr === section ? null : section))
        }
        showSectionNavigation={isMapMode}
        equipmentsCount={state.equipments.length}
        connectionsCount={state.connections.length}
        saveStatus={saveStatus}
        onSave={() => { void handleSave(); }}
        projectLinked={Boolean(projectId)}
        warnings={warnings}
        canUndo={canUndo}
        canRedo={canRedo}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onReset={handleRequestReset}
        onLoadDemo={handleLoadDemo}
        onOpenTemplates={() => setTemplateModalState({ open: true, mode: 'browse' })}
        onSaveAsTemplate={() => setTemplateModalState({ open: true, mode: 'save' })}
        onExportJson={handleExportJson}
        onImportJson={handleImportJson}
        onToggleWarnings={() => setShowWarningsPanel(prev => !prev)}
        onTogglePreview={handleTogglePreview}
        language={interfaceLanguage}
      />
      <input
        type="file"
        ref={quickImportInputRef}
        onChange={handleImportJson}
        accept=".json"
        aria-label="Importar arquivo de modelo JSON"
        className="hidden"
      />

      {/* Main Layout Area: Left Toolbar | Center Workbench | Right Inspector */}
      <div className="flex flex-1 min-h-0 overflow-hidden relative">
        {/* Left Vertical Canvas Toolbar */}
        {isMapMode && (
          <>
            {!isLeftBarCollapsed ? (
              <CanvasToolbar
                state={state}
                showEquipmentBoxes={showEquipmentBoxes}
                onToggleEquipmentBoxes={() => setShowEquipmentBoxes(prev => !prev)}
                setState={setState}
                activeTool={activeTool}
                setActiveTool={setActiveTool}
                onQuickAdd={() => setTriggerQuickAdd(n => n + 1)}
                onOpenElementLibrary={() => setTriggerAddElement(n => n + 1)}
                onOrganizeCables={() => setTriggerOrganizeCables(n => n + 1)}
                onAddRouteArea={kind => setTriggerAddRouteArea({ kind })}
                zoom={zoom}
                setZoom={setZoom}
                onToggleCollapse={() => setIsLeftBarCollapsed(true)}
                language={interfaceLanguage}
              />
            ) : (
              <button
                type="button"
                onClick={() => setIsLeftBarCollapsed(false)}
                title={interfaceLanguage === 'en' ? 'Open toolbar' : 'Abrir barra de ferramentas'}
                aria-label={interfaceLanguage === 'en' ? 'Open toolbar' : 'Abrir barra de ferramentas'}
                data-testid="reopen-left-toolbar"
                className="absolute left-0 top-14 z-30 bg-[#171b1e] hover:bg-[#24292e] text-zinc-200 border border-l-0 border-white/10 rounded-r-xl py-3 px-1.5 shadow-xl flex flex-col items-center gap-1.5 transition"
              >
                <ChevronRight className="w-4 h-4 text-[var(--nv-brand)]" />
                <span className="text-[9px] font-bold uppercase tracking-wider [writing-mode:vertical-lr] rotate-180 text-zinc-400">
                  Ferramentas
                </span>
              </button>
            )}
          </>
        )}

        {/* Center Workbench Area */}
        <div className="flex-1 flex flex-col min-w-0 nv-workbench overflow-y-auto print:overflow-visible print:bg-white relative">
          {/* Expandable Warnings Drawer */}
          {showWarningsPanel && warnings.length > 0 && (
            <div className="mx-3 sm:mx-5 mt-2 bg-amber-950/80 border border-amber-500/40 rounded-xl p-3 space-y-2 text-xs text-amber-200 print:hidden z-20">
              <div className="flex items-center justify-between">
                <strong className="flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-amber-400" />
                  <span>{interfaceLanguage === 'en' ? `Project warnings (${warnings.length})` : `Avisos do projeto (${warnings.length})`}</span>
                </strong>
                <button
                  type="button"
                  onClick={() => setShowWarningsPanel(false)}
                  aria-label={interfaceLanguage === 'en' ? 'Close warnings' : 'Fechar avisos'}
                  className="text-amber-300 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ul className="space-y-1">
                {warnings.map(w => (
                  <li key={w.id} className="flex justify-between items-center gap-2 border-t border-amber-800/50 pt-1">
                    <span>
                      <strong>{getWarningCopy(w).title}:</strong> {getWarningCopy(w).description}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        handleNavigateTarget(w.tab);
                        setShowWarningsPanel(false);
                      }}
                      className="underline text-[var(--nv-brand-text)] font-semibold shrink-0"
                    >
                      {interfaceLanguage === 'en' ? 'Go to' : 'Ir'}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <main
            className={`flex-1 print:p-0 ${
              isMapMode ? 'p-0 overflow-hidden flex flex-col' : 'py-5 overflow-y-auto'
            }`}
          >
            {isMapMode ? (
              <StageMapTab
                state={state}
                theme={resolvedTheme}
                language={interfaceLanguage}
                showEquipmentBoxes={showEquipmentBoxes}
                showMapText={showMapText}
                setShowMapText={setShowMapText}
                showMapConnections={showMapConnections}
                setShowMapConnections={setShowMapConnections}
                setState={setState}
                canUndo={canUndo}
                canRedo={canRedo}
                onUndo={handleUndo}
                onRedo={handleRedo}
                onBeginDragBatch={beginHistoryBatch}                onEndDragBatch={endHistoryBatch}
                zoom={zoom}
                setZoom={setZoom}
                activeTool={activeTool}
                setActiveTool={setActiveTool}
                triggerQuickAdd={triggerQuickAdd}
                triggerAddElement={triggerAddElement}
                triggerOrganizeCables={triggerOrganizeCables}
                triggerAddRouteArea={triggerAddRouteArea}
                onRouteAreaHandled={() => setTriggerAddRouteArea(null)}
                selectedEqId={selectedEqId}
                setSelectedEqId={setSelectedEqId}
                selectedConnId={selectedConnId}
                setSelectedConnId={setSelectedConnId}
                selectedAreaId={selectedAreaId}
                setSelectedAreaId={setSelectedAreaId}
                selectedLabelId={selectedLabelId}
                setSelectedLabelId={setSelectedLabelId}
                selectedElementId={selectedElementId}
                setSelectedElementId={setSelectedElementId}
                keyboardShortcutsEnabled={!activeOverlayPanel && !templateModalState.open && !isResetConfirmOpen}
                openConnEditorSignal={openConnEditorSignal}
                isRightBarCollapsed={isRightBarCollapsed}
                onOpenRightPanel={() => setIsRightBarCollapsed(false)}
                resetVersion={resetCanvasVersion}
                onOpenTemplates={() => setTemplateModalState({ open: true, mode: 'browse' })}
                onTriggerImportJson={() => quickImportInputRef.current?.click()}
              />
            ) : (
              <PreviewExportTab
                state={state}
                setState={setState}
                warnings={warnings}
                onNavigateTab={handleNavigateTarget}
                showEquipmentBoxes={showEquipmentBoxes}
                language={interfaceLanguage}
              />
            )}
          </main>
        </div>

        {/* Right Contextual Inspector Panel (Canvas Mode) */}
        {isMapMode && (
          <>
            {!isRightBarCollapsed ? (
              <>
                <button
                  type="button"
                  aria-label={interfaceLanguage === 'en' ? 'Close inspector' : 'Fechar inspetor'}
                  title={interfaceLanguage === 'en' ? 'Close inspector' : 'Fechar inspetor'}
                  onClick={() => setIsRightBarCollapsed(true)}
                  className="absolute inset-0 z-20 bg-black/35 backdrop-blur-[1px] lg:hidden"
                />
                <RightPanel
                state={state}
                language={interfaceLanguage}
                setState={setState}
                onToggleCollapse={() => setIsRightBarCollapsed(true)}
                selectedEquipmentId={selectedEqId}
                selectedConnectionId={selectedConnId}
                selectedAreaId={selectedAreaId}
                selectedElementId={selectedElementId}
                selectedLabelId={selectedLabelId}
                onSelectEquipment={id => {
                  clearAllSelections();
                  setSelectedEqId(id);
                }}
                onSelectConnection={id => {
                  clearAllSelections();
                  setSelectedConnId(id);
                }}
                onOpenConnectionEditor={connId => {
                  clearAllSelections();
                  setSelectedConnId(connId);
                  setOpenConnEditorSignal(prev => ({
                    connId,
                    nonce: (prev?.nonce ?? 0) + 1,
                  }));
                }}
                onOpenEquipmentsOverlay={() => setActiveOverlayPanel('equipamentos')}
                onClearSelection={clearAllSelections}
                onAddRouteArea={(kind, customLabel) =>
                  setTriggerAddRouteArea({ kind, customLabel })
                }
              />
              </>
            ) : (
              <button
                type="button"
                onClick={() => setIsRightBarCollapsed(false)}
                title={interfaceLanguage === 'en' ? 'Open inspector' : 'Abrir inspetor'}
                aria-label={interfaceLanguage === 'en' ? 'Open inspector' : 'Abrir inspetor'}
                data-testid="reopen-right-inspector"
                className="absolute right-0 top-14 z-30 bg-[#14171a] hover:bg-[#1c2026] text-zinc-200 border border-r-0 border-white/10 rounded-l-xl py-3 px-1.5 shadow-xl flex flex-col items-center gap-1.5 transition"
              >
                <ChevronLeft className="w-4 h-4 text-[var(--nv-brand)]" />
                <span className="text-[9px] font-bold uppercase tracking-wider [writing-mode:vertical-lr] text-zinc-400">
                  Inspetor
                </span>
              </button>
            )}
          </>
        )}
      </div>

      {/* Overlay Modal over Live Canvas for TopNavCards */}
      {isMapMode && activeOverlayPanel && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="overlay-section-title"
          data-testid={`overlay-modal-${activeOverlayPanel}`}
          onClick={e => {
            if (e.target === e.currentTarget) setActiveOverlayPanel(null);
          }}
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 print:hidden"
        >
          <div className="bg-[#0e1012] border border-white/12 rounded-2xl shadow-2xl w-full max-w-6xl max-h-[88vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 bg-[#121417] border-b border-white/10 flex items-center justify-between gap-3 shrink-0">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-[var(--nv-brand-text)]">
                  {overlayTitles[activeOverlayPanel].eyebrow}
                </p>
                <h2 id="overlay-section-title" className="text-base font-bold text-zinc-100">
                  {overlayTitles[activeOverlayPanel].title}
                </h2>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveOverlayPanel(null)}
                  className="px-3 py-1.5 rounded-lg bg-[#1b1f24] hover:bg-[#23282e] border border-[#2c3138] text-xs font-medium text-zinc-200 transition"
                >
                  {interfaceLanguage === 'en' ? 'Back to map' : 'Voltar ao mapa'}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveOverlayPanel(null)}
                  aria-label={interfaceLanguage === 'en' ? 'Close panel' : 'Fechar painel'}
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 transition"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="p-4 sm:p-6 overflow-y-auto flex-1">
              {activeOverlayPanel === 'dados' && <ShowDetailsTab state={state} setState={setState} language={interfaceLanguage} />}
              {activeOverlayPanel === 'equipamentos' && <EquipmentTab state={state} setState={setState} language={interfaceLanguage} />}
              {activeOverlayPanel === 'cabos' && <CablingTab state={state} setState={setState} language={interfaceLanguage} />}
              {activeOverlayPanel === 'infra' && <HouseInfraTab state={state} setState={setState} language={interfaceLanguage} />}
            </div>
          </div>
        </div>
      )}

      {/* Template Library Modal (Official + Personal Models) */}
      <TemplateLibraryModal
        isOpen={templateModalState.open}
        initialMode={templateModalState.mode}
        currentState={state}
        language={interfaceLanguage}
        onClose={() => setTemplateModalState(prev => ({ ...prev, open: false }))}
        onApplyTemplateState={handleApplyTemplateState}
        onStartFromScratch={handleRequestReset}
        onTriggerImportJson={() => quickImportInputRef.current?.click()}
        onStatusMessage={msg => setStatusBanner(msg)}
      />

      {/* In-App Confirmation Modal for "Começar do Zero" */}
      {isResetConfirmOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-confirm-title"
          data-testid="reset-confirm-modal"
          onClick={e => {
            if (e.target === e.currentTarget) setIsResetConfirmOpen(false);
          }}
          className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 print:hidden"
        >
          <div className="bg-[#14171a] border border-[#2c3138] rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-4 text-zinc-100">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-950/70 border border-rose-500/40 flex items-center justify-center shrink-0">
                <RotateCcw className="w-5 h-5 text-rose-400" aria-hidden="true" />
              </div>
              <div>
                <h3 id="reset-confirm-title" className="text-base font-bold text-zinc-100">
                  {interfaceLanguage === 'en' ? 'Start from scratch' : 'Começar do Zero'}
                </h3>
                <p className="text-xs sm:text-sm text-zinc-400 mt-1">
                  {interfaceLanguage === 'en' ? 'This will clear all equipment, connections, elements, areas and information from the current rider, and reset its history. This action cannot be undone.' : 'Isso limpará todos os equipamentos, conexões, elementos, áreas e informações do rider atual, reiniciando também o histórico. Esta ação não pode ser desfeita.'}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setIsResetConfirmOpen(false)}
                className="px-4 py-2 rounded-lg border border-[#2c3138] bg-[#1b1f24] hover:bg-[#23282e] text-xs sm:text-sm font-medium text-zinc-200 transition"
              >
                {interfaceLanguage === 'en' ? 'Cancel' : 'Cancelar'}
              </button>
              <button
                type="button"
                data-testid="confirm-reset-button"
                onClick={handleConfirmReset}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs sm:text-sm font-semibold transition"
              >
                {interfaceLanguage === 'en' ? 'Clear everything' : 'Limpar tudo'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Transient Status Toast */}
      {statusBanner && (
        <div
          role="status"
          data-testid="status-toast"
          className="fixed bottom-16 left-1/2 -translate-x-1/2 z-[65] max-w-[92vw] bg-[#14171a] border border-[#1db954]/50 text-zinc-100 rounded-xl px-4 py-2 shadow-2xl flex items-center gap-3 text-xs print:hidden"
        >
          <span className="w-2 h-2 rounded-full bg-[#1db954] shrink-0" aria-hidden="true" />
          <span>{statusBanner}</span>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            aria-label={interfaceLanguage === 'en' ? 'Close notification' : 'Fechar aviso'}
            className="text-zinc-400 hover:text-white"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}


type NavarroArea = 'home' | 'projects' | 'rider' | 'cifralab' | 'settings';

function NavarroGlobalRail({
  activeArea,
  onNavigate,
  language,
  canGoBack,
  canGoForward,
  onBack,
  onForward,
}: {
  activeArea: NavarroArea;
  onNavigate: (area: NavarroArea) => void;
  language: 'pt' | 'en';
  canGoBack: boolean;
  canGoForward: boolean;
  onBack: () => void;
  onForward: () => void;
}) {
  const isHome = activeArea === 'home';
  const items = [
    { id: 'home' as const, label: language === 'en' ? 'Home' : 'Início', Icon: Home },
    { id: 'projects' as const, label: language === 'en' ? 'Projects' : 'Projetos', Icon: FolderKanban },
    { id: 'rider' as const, label: language === 'en' ? 'Stage Plot' : 'Rider Técnico', Icon: SlidersHorizontal },
    { id: 'cifralab' as const, label: 'CifraLab', Icon: Music2 },
    { id: 'settings' as const, label: language === 'en' ? 'Settings' : 'Configurações', Icon: Settings2 },
  ];

  return (
    <aside
      className={isHome
        ? "fixed inset-x-0 bottom-0 top-auto z-[100] flex h-[68px] w-full flex-row items-center border-t border-[var(--nv-border)] bg-[var(--nv-surface-1)] px-2 py-1 text-zinc-100 print:hidden md:inset-y-0 md:left-0 md:bottom-0 md:h-auto md:w-[76px] md:flex-col md:justify-start md:border-r md:border-t-0 md:px-0 md:py-4"
        : "fixed inset-x-0 top-0 z-[100] flex h-[52px] w-full flex-row items-center border-b border-[var(--nv-border)] bg-[var(--nv-surface-1)] px-3 text-zinc-100 print:hidden sm:px-5"}
      data-testid="navarro-global-navigation"
    >
      {isHome && (
        <a href="#navarro-workspaces-heading" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[120] focus:rounded-lg focus:bg-[var(--nv-surface-raised)] focus:px-4 focus:py-3 focus:text-sm focus:text-[var(--nv-text)]">
          {language === 'en' ? 'Skip to content' : 'Pular para o conteúdo'}
        </a>
      )}
      <button
        type="button"
        onClick={() => onNavigate('home')}
        title={language === 'en' ? 'NAVARRO — Home' : 'NAVARRO — Início'}
        aria-label={language === 'en' ? 'NAVARRO — Home' : 'NAVARRO — Início'}
        className={isHome
          ? "mb-0 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--nv-brand-border)] bg-[var(--nv-brand-soft)] font-display text-xl font-bold tracking-[-0.12em] text-[var(--nv-brand)] md:mb-7 md:h-11 md:w-11 md:rounded-xl md:text-2xl"
          : "mr-4 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--nv-brand-border)] bg-[var(--nv-brand-soft)] font-display text-lg font-bold tracking-[-0.12em] text-[var(--nv-brand)]"}
      >
        N
      </button>
      <div className={isHome ? "flex shrink-0 flex-row gap-0.5 md:mb-5 md:flex-col" : "mr-3 flex shrink-0 items-center gap-0.5 border-r border-[var(--nv-border)] pr-3"}>
        <button
          type="button"
          onClick={onBack}
          disabled={!canGoBack}
          data-testid="navarro-history-back"
          title={language === 'en' ? 'Go back' : 'Voltar'}
          aria-label={language === 'en' ? 'Go back' : 'Voltar'}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-300 transition hover:bg-white/[0.07] hover:text-white disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onForward}
          disabled={!canGoForward}
          data-testid="navarro-history-forward"
          title={language === 'en' ? 'Go forward' : 'Avançar'}
          aria-label={language === 'en' ? 'Go forward' : 'Avançar'}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-300 transition hover:bg-white/[0.07] hover:text-white disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent"
        >
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      <nav
        aria-label={language === 'en' ? 'Global navigation' : 'Navegação global'}
        className={isHome
          ? "flex w-full flex-1 flex-row items-center justify-around gap-1 px-1 md:flex-col md:justify-start md:gap-2 md:px-2"
          : "flex h-full min-w-0 flex-1 flex-row items-center justify-start gap-1 overflow-x-auto"}
      >
        {items.map(({ id, label, Icon }) => {
          const active = activeArea === id || (activeArea === 'projects' && id === 'projects');
          return (
            <button
              key={id}
              type="button"
              onClick={() => onNavigate(id)}
              title={label}
              aria-label={label}
              aria-current={active ? 'page' : undefined}
              className={isHome
                ? `group flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-lg px-1 py-2 transition-colors md:w-full md:flex-none md:rounded-xl md:px-1 md:py-3 ${active ? 'bg-[var(--nv-brand-soft)] text-[var(--nv-brand-text)]' : 'text-[var(--nv-text-subtle)] hover:bg-white/[0.05] hover:text-zinc-100'}`
                : `flex h-9 shrink-0 items-center gap-2 rounded-lg px-3 text-xs font-medium transition-colors ${active ? 'bg-[var(--nv-brand-soft)] text-[var(--nv-brand-text)]' : 'text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-100'}`}
            >
              <Icon className={isHome ? "h-[19px] w-[19px]" : "h-4 w-4"} strokeWidth={active ? 2.2 : 1.8} />
              <span className={isHome ? "text-[9px] font-medium leading-none" : "whitespace-nowrap"}>{label}</span>
            </button>
          );
        })}
      </nav>
    </aside>
  );
}

function NavarroSettings({
  language,
  onChangeLanguage,
  themePreference,
  onChangeThemePreference,
}: {
  language: 'pt' | 'en';
  onChangeLanguage: (language: 'pt' | 'en') => void;
  themePreference: 'dark' | 'light' | 'system';
  onChangeThemePreference: (theme: 'dark' | 'light' | 'system') => void;
}) {
  const isEnglish = language === 'en';

  return (
    <main className="mt-[52px] h-[calc(100dvh-52px)] overflow-y-auto bg-[var(--nv-bg)] px-5 py-8 text-[var(--nv-text)] sm:px-8 sm:py-10">
      <div className="mx-auto w-full max-w-3xl">
        <header className="mb-8 border-b border-[var(--nv-border)] pb-5">
          <h1 className="font-display text-3xl font-semibold tracking-[-0.035em]">
            {isEnglish ? 'Settings' : 'Configurações'}
          </h1>
        </header>

        <div className="divide-y divide-[var(--nv-border)]">
          <section className="flex flex-col gap-3 py-5 sm:flex-row sm:items-center sm:justify-between">
            <label htmlFor="navarro-global-language" className="text-sm font-medium">
              {isEnglish ? 'Language' : 'Idioma'}
            </label>
            <select
              id="navarro-global-language"
              value={language}
              onChange={(event) => onChangeLanguage(event.target.value as 'pt' | 'en')}
              className="nv-control min-h-10 w-full rounded-lg px-3 text-sm sm:w-64"
            >
              <option value="pt">Português</option>
              <option value="en">English</option>
            </select>
          </section>

          <section className="flex flex-col gap-3 py-5 sm:flex-row sm:items-center sm:justify-between">
            <label htmlFor="navarro-global-theme" className="text-sm font-medium">
              {isEnglish ? 'Appearance' : 'Aparência'}
            </label>
            <select
              id="navarro-global-theme"
              value={themePreference}
              onChange={(event) => onChangeThemePreference(event.target.value as 'dark' | 'light' | 'system')}
              className="nv-control min-h-10 w-full rounded-lg px-3 text-sm sm:w-64"
            >
              <option value="dark">{isEnglish ? 'Dark' : 'Escuro'}</option>
              <option value="light">{isEnglish ? 'Light' : 'Claro'}</option>
              <option value="system">{isEnglish ? 'System' : 'Automático'}</option>
            </select>
          </section>
        </div>
      </div>
    </main>
  );
}

function NavarroHome({ onNavigate, language }: { onNavigate: (area: NavarroArea) => void; language: 'pt' | 'en' }) {
  const [showWelcome] = useState(() => {
    try { return localStorage.getItem(HOME_WELCOME_SEEN_KEY) !== 'true'; } catch { return true; }
  });

  useEffect(() => {
    if (!showWelcome) return;
    try { localStorage.setItem(HOME_WELCOME_SEEN_KEY, 'true'); } catch { /* Welcome visibility is a convenience. */ }
  }, [showWelcome]);

  return (
    <main className="nv-home ml-0 min-h-screen overflow-x-hidden bg-[var(--nv-bg)] pb-[92px] text-[var(--nv-text)] md:ml-[76px] md:pb-0">
      <div className="mx-auto flex min-h-screen w-full max-w-[1480px] flex-col px-5 py-6 sm:px-8 sm:py-9 xl:px-12">
        <header className="mb-6 flex items-center justify-between gap-4 border-b border-[var(--nv-border)] pb-4 sm:mb-9 sm:pb-5">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--nv-brand-border)] bg-[var(--nv-brand-soft)] font-display text-xl font-bold tracking-[-0.12em] text-[var(--nv-brand)]">N</span>
            <div>
              <p className="font-display text-lg font-bold lowercase leading-none tracking-[-0.04em]">navarro</p>
            </div>
          </div>
        </header>

        {showWelcome && <section aria-labelledby="navarro-home-title" className="grid gap-7 lg:grid-cols-[minmax(0,1.08fr)_minmax(360px,0.92fr)] lg:items-stretch lg:gap-10">
          <div className="flex min-h-[330px] flex-col justify-center py-2 sm:min-h-[390px] lg:py-8">
                <h1 id="navarro-home-title" className="max-w-[760px] font-display text-[clamp(2.45rem,6.1vw,5.9rem)] font-semibold leading-[0.94] tracking-[-0.04em]">
              {language === 'en' ? <>Ideas in motion<span className="text-[var(--nv-brand)]">.</span><br />Music in progress<span className="text-[var(--nv-brand)]">.</span></> : <>Ideias em movimento<span className="text-[var(--nv-brand)]">.</span><br />Música em construção<span className="text-[var(--nv-brand)]">.</span></>}
            </h1>
            <p className="mt-4 max-w-xl text-sm leading-6 text-[var(--nv-text-muted)] sm:mt-6 sm:leading-7 sm:text-base">
              {language === 'en' ? 'A place to write, organize your material, and prepare for the stage.' : 'Um lugar para compor, organizar materiais e preparar o que acontece antes de subir ao palco.'}
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3 sm:mt-8">
              <button type="button" onClick={() => onNavigate('projects')} className="nv-button-primary inline-flex min-h-11 items-center gap-2 rounded-xl px-5 text-sm font-semibold shadow-sm transition hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--nv-brand)]">
                {language === 'en' ? 'Open projects' : 'Abrir projetos'} <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <button type="button" onClick={() => onNavigate('cifralab')} className="nv-button-secondary inline-flex min-h-11 items-center gap-2 rounded-xl px-5 text-sm font-semibold transition hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--nv-brand)]">
                {language === 'en' ? 'Explore tools' : 'Explorar ferramentas'} <Music2 className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="relative min-h-[220px] overflow-hidden rounded-[26px] border border-white/10 bg-[#24292E] p-5 text-[#F0EEE8] sm:min-h-[390px] sm:p-7">
            <div className="absolute inset-0" aria-hidden="true">
              <svg viewBox="0 0 640 520" preserveAspectRatio="xMidYMid slice" className="h-full w-full">                <rect width="640" height="520" fill="#24292E" />
                <path d="M365 -35H670V555H250Z" fill="#B83F3A" />
                <circle cx="560" cy="248" r="100" fill="#6B9E82" />
                <circle cx="560" cy="248" r="60" fill="#24292E" />
                <path d="M0 390L290 90L420 220L250 520H0Z" fill="#191C1E" />
                <path d="M0 0H190L0 190Z" fill="#F0EEE8" opacity=".92" />
                
              </svg>
            </div>
            <div className="relative flex h-full min-h-[180px] flex-col justify-between sm:min-h-[330px]">
              <div className="flex items-start justify-between gap-3">
                <span className="rounded-full border border-white/25 px-3 py-1.5 text-[9px] font-bold uppercase tracking-[0.2em]">NAVARRO / 001</span>
                <span className="font-mono text-[10px] text-[#F0EEE8]">{language === 'en' ? 'MUSIC · TOOLS · STAGE' : 'MÚSICA · FERRAMENTAS · PALCO'}</span>
              </div>
              <div className="max-w-[280px]">
                <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-[#F0EEE8]">{language === 'en' ? 'Independent by nature' : 'Independente por natureza'}</p>
                <p className="mt-2 font-display text-3xl font-semibold leading-[0.92] tracking-[-0.06em] sm:text-4xl lg:text-5xl">{language === 'en' ? <>Make room<br />for the work.</> : <>Abra espaço<br />para criar.</>}</p>
              </div>
            </div>
          </div>
        </section>}

        <section aria-labelledby="navarro-workspaces-heading" className="mt-6 sm:mt-10">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div>
                <h2 id="navarro-workspaces-heading" className="font-display text-lg font-semibold tracking-[-0.04em] sm:text-3xl">{language === 'en' ? 'Tools to make it happen.' : 'Ferramentas para fazer acontecer.'}</h2>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:min-h-[min(66vh,620px)] md:grid-cols-2 md:grid-rows-2 md:items-stretch">
            <button type="button" onClick={() => onNavigate('projects')} className="group flex min-h-[320px] min-w-0 flex-col rounded-[22px] border border-[var(--nv-border)] bg-[var(--nv-surface-1)] p-3 text-left transition duration-200 hover:-translate-y-1 motion-reduce:transform-none motion-reduce:transition-none hover:border-[var(--nv-brand-border)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--nv-brand)] md:row-span-2">
              <div className="relative flex aspect-[1.8/1] flex-col justify-between overflow-hidden rounded-[15px] bg-[#E8E4DA] p-5 text-[#202326] sm:p-6 md:aspect-auto md:min-h-0 md:flex-1">
                <div className="absolute inset-x-0 top-[43%] h-px bg-[#202326]/35" aria-hidden="true" />
                <div className="absolute left-[43%] top-0 h-full w-px bg-[#202326]/35" aria-hidden="true" />
                <div className="absolute right-5 top-5 h-24 w-24 rotate-12 border-[12px] border-[#C94B45] transition-transform duration-500 group-hover:rotate-45 motion-reduce:transition-none motion-reduce:transform-none" aria-hidden="true" />
                <span className="relative text-[9px] font-bold uppercase tracking-[0.22em]">{language === 'en' ? 'THE ARCHIVE' : 'O ARQUIVO'}</span>
                <div className="relative">
                  <p className="font-display text-[clamp(2rem,4vw,3.3rem)] font-bold leading-[0.82] tracking-[-0.04em]">{language === 'en' ? <>KEEP<br />THE THREAD.</> : <>MANTENHA<br />O FIO.</>}</p>
                  <p className="mt-4 font-mono text-[9px] font-bold uppercase tracking-[0.18em]">{language === 'en' ? 'Projects · Library · Ideas' : 'Projetos · Biblioteca · Ideias'}</p>
                </div>
                <span className="absolute bottom-2 right-5 font-display text-8xl font-bold leading-none opacity-10">P</span>
              </div>
              <div className="flex items-end justify-between gap-3 px-2 pb-2 pt-5 md:pt-4">
                <div className="min-w-0">
                  <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-[var(--nv-text-muted)]">{language === 'en' ? 'Organization & continuity' : 'Organização e continuidade'}</p>
                  <h3 className="mt-1 font-display text-xl font-semibold tracking-[-0.04em]">{language === 'en' ? 'Projects' : 'Projetos'}</h3>
                  <p className="mt-1 text-xs leading-5 text-[var(--nv-text-muted)]">{language === 'en' ? 'Bring your work together and find it again.' : 'Reúna e encontre seus materiais de trabalho.'}</p>
                </div>
                <ArrowUpRight className="mb-1 h-5 w-5 shrink-0 text-[var(--nv-text-muted)] transition group-hover:-translate-y-1 group-hover:translate-x-1 group-hover:text-[var(--nv-brand)]" aria-hidden="true" />
              </div>
            </button>

            <button type="button" onClick={() => onNavigate('rider')} className="group flex min-h-[270px] min-w-0 flex-col rounded-[22px] border border-[var(--nv-border)] bg-[var(--nv-surface-1)] p-3 text-left transition duration-200 hover:-translate-y-1 motion-reduce:transform-none motion-reduce:transition-none hover:border-[var(--nv-brand-border)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--nv-brand)] md:min-h-0">
              <div className="relative flex aspect-[2.25/1] flex-col justify-between overflow-hidden rounded-[15px] bg-[#B83F3A] p-5 text-[#F0EEE8] sm:p-6 md:aspect-auto md:min-h-0 md:flex-1">
                <div className="absolute -right-16 -top-12 h-40 w-40 rounded-full border-[20px] border-[#191C1E] opacity-90 transition-transform duration-500 group-hover:rotate-12 motion-reduce:transition-none motion-reduce:transform-none" aria-hidden="true" />
                <div className="absolute bottom-[-38px] left-[78%] h-44 w-16 rotate-[28deg] bg-[#F0EEE8]" aria-hidden="true" />
                <span className="relative text-[9px] font-bold uppercase tracking-[0.22em]">{language === 'en' ? 'LIVE PRODUCTION' : 'PRODUÇÃO AO VIVO'}</span>
                <div className="relative">
                  <p className="font-display text-[clamp(1.7rem,3vw,2.7rem)] font-bold leading-[0.82] tracking-[-0.04em]">{language === 'en' ? <>MAKE IT<br />LIVE.</> : <>FAÇA<br />ACONTECER.</>}</p>
                  <p className="mt-3 font-mono text-[9px] font-bold uppercase tracking-[0.18em]">{language === 'en' ? 'Stage · Signal · Setup' : 'Palco · Sinal · Montagem'}</p>
                </div>
                <span className="absolute right-5 top-1/2 -translate-y-1/2 font-display text-7xl font-bold leading-none opacity-15">R</span>
              </div>
              <div className="flex items-end justify-between gap-3 px-2 pb-2 pt-4">
                <div className="min-w-0">
                  <h3 className="font-display text-lg font-semibold tracking-[-0.04em]">{language === 'en' ? 'Technical Rider' : 'Rider Técnico'}</h3>
                  <p className="mt-1 text-xs leading-5 text-[var(--nv-text-muted)]">{language === 'en' ? 'Plan the stage, equipment, and connections.' : 'Planeje palco, equipamentos e conexões.'}</p>
                </div>
                <ArrowUpRight className="mb-1 h-5 w-5 shrink-0 text-[var(--nv-text-muted)] transition group-hover:-translate-y-1 group-hover:translate-x-1 group-hover:text-[var(--nv-brand)]" aria-hidden="true" />
              </div>
            </button>

            <button type="button" onClick={() => onNavigate('cifralab')} className="group flex min-h-[270px] min-w-0 flex-col rounded-[22px] border border-[var(--nv-border)] bg-[var(--nv-surface-1)] p-3 text-left transition duration-200 hover:-translate-y-1 motion-reduce:transform-none motion-reduce:transition-none hover:border-[var(--nv-brand-border)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--nv-brand)] md:min-h-0">
              <div className="relative flex aspect-[2.25/1] flex-col justify-between overflow-hidden rounded-[15px] bg-[#6B9E82] p-5 text-[#17211B] sm:p-6 md:aspect-auto md:min-h-0 md:flex-1">
                <div className="absolute -right-14 -top-8 h-40 w-40 rounded-full border-[2px] border-[#17211B]/70" aria-hidden="true" />
                <div className="absolute right-0 top-7 h-28 w-28 rounded-full border-[12px] border-[#17211B] transition-transform duration-500 group-hover:scale-105 motion-reduce:transition-none motion-reduce:transform-none" aria-hidden="true" />
                <div className="absolute right-[2.25rem] top-[2.25rem] h-9 w-9 rounded-full bg-[#F0EEE8]" aria-hidden="true" />
                <span className="relative text-[9px] font-bold uppercase tracking-[0.22em]">{language === 'en' ? 'COMPOSITION STUDIO' : 'ESTÚDIO DE COMPOSIÇÃO'}</span>
                <div className="relative">
                  <p className="font-display text-[clamp(1.7rem,3vw,2.7rem)] font-bold leading-[0.82] tracking-[-0.04em]">{language === 'en' ? <>FIND THE<br />TONE.</> : <>ENCONTRE<br />O TOM.</>}</p>
                  <p className="mt-3 font-mono text-[9px] font-bold uppercase tracking-[0.18em]">{language === 'en' ? 'Harmony · Chords · Tabs' : 'Harmonia · Acordes · Tablaturas'}</p>
                </div>
                <span className="absolute bottom-3 right-5 font-display text-7xl font-bold leading-none opacity-15">C</span>
              </div>
              <div className="flex items-end justify-between gap-3 px-2 pb-2 pt-4">
                <div className="min-w-0">
                  <h3 className="font-display text-lg font-semibold tracking-[-0.04em]">CifraLab</h3>
                  <p className="mt-1 text-xs leading-5 text-[var(--nv-text-muted)]">{language === 'en' ? 'Write chord sheets, tablature, and explore harmony.' : 'Escreva cifras, tablaturas e explore harmonias.'}</p>
                </div>
                <ArrowUpRight className="mb-1 h-5 w-5 shrink-0 text-[var(--nv-text-muted)] transition group-hover:-translate-y-1 group-hover:translate-x-1 group-hover:text-[var(--nv-brand)]" aria-hidden="true" />
              </div>
            </button>
          </div>
        </section>

      </div>
    </main>
  );
}

export default function App() {
  const projectsFrameRef = useRef<HTMLIFrameElement | null>(null);
  const [activeArea, setActiveArea] = useState<NavarroArea>('home');
  const [interfaceLanguage, setInterfaceLanguage] = useState<'pt' | 'en'>(() => {
    try { return localStorage.getItem('navarro_interface_language') === 'en' ? 'en' : 'pt'; } catch { return 'pt'; }
  });
  const [themePreference, setThemePreference] = useState<'dark' | 'light' | 'system'>(() => {
    try {
      const saved = localStorage.getItem('navarro_theme_preference');
      return saved === 'light' || saved === 'system' ? saved : 'dark';
    } catch { return 'dark'; }
  });

  useEffect(() => {
    const syncLanguage = (event?: Event) => {
      const detail = event instanceof CustomEvent ? event.detail : null;
      if (detail === 'en' || detail === 'pt') { setInterfaceLanguage(detail); return; }
      try { setInterfaceLanguage(localStorage.getItem('navarro_interface_language') === 'en' ? 'en' : 'pt'); } catch { setInterfaceLanguage('pt'); }
    };
    window.addEventListener('storage', syncLanguage);
    window.addEventListener('navarro:preferences-changed', syncLanguage);
    return () => {
      window.removeEventListener('storage', syncLanguage);
      window.removeEventListener('navarro:preferences-changed', syncLanguage);
    };
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem('navarro_interface_language', interfaceLanguage);
      window.dispatchEvent(new CustomEvent('navarro:preferences-changed', { detail: interfaceLanguage }));
    } catch {
      // The interface remains usable when browser storage is unavailable.
    }
  }, [interfaceLanguage]);

  useEffect(() => {
    try {
      localStorage.setItem('navarro_theme_preference', themePreference);
    } catch {
      // Theme selection is kept in memory if browser storage is unavailable.
    }
    const resolvedTheme = themePreference === 'system'
      ? (window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark')
      : themePreference;
    document.documentElement.dataset.theme = resolvedTheme;
    document.documentElement.classList.toggle('dark', resolvedTheme === 'dark');
    window.dispatchEvent(new CustomEvent('navarro:theme-changed', { detail: resolvedTheme }));
  }, [themePreference]);

  const [activeProjectId, setActiveProjectId] = useState<string | null>(() => {
    try { return localStorage.getItem(ACTIVE_PROJECT_STORAGE_KEY); } catch { return null; }
  });
  type NavigationEntry = { area: NavarroArea; projectId: string | null };
  const initialNavigationEntry: NavigationEntry = { area: 'home', projectId: activeProjectId };
  const navigationEntriesRef = useRef<NavigationEntry[]>([initialNavigationEntry]);
  const navigationIndexRef = useRef(0);
  const [navigationIndex, setNavigationIndex] = useState(0);

  const navigate = useCallback((area: NavarroArea, projectId: string | null = activeProjectId) => {
    const current = navigationEntriesRef.current[navigationIndexRef.current];
    if (current?.area === area && current.projectId === projectId) return;
    const nextEntries = [
      ...navigationEntriesRef.current.slice(0, navigationIndexRef.current + 1),
      { area, projectId },
    ];
    const nextIndex = nextEntries.length - 1;
    navigationEntriesRef.current = nextEntries;
    navigationIndexRef.current = nextIndex;
    setNavigationIndex(nextIndex);
    window.history.pushState(
      { ...(window.history.state ?? {}), navarroNavigation: { index: nextIndex, area, projectId } },
      '',
      window.location.href,
    );
    setActiveArea(area);
    setActiveProjectId(projectId);
  }, [activeProjectId]);

  useEffect(() => {
    window.history.replaceState(
      { ...(window.history.state ?? {}), navarroNavigation: { index: 0, area: activeArea, projectId: activeProjectId } },
      '',
      window.location.href,
    );
    const handlePopState = (event: PopStateEvent) => {
      const entry = event.state?.navarroNavigation as (NavigationEntry & { index?: number }) | undefined;
      if (!entry || !Number.isInteger(entry.index) || !['home', 'projects', 'rider', 'cifralab', 'settings'].includes(entry.area)) return;
      const index = entry.index as number;
      navigationIndexRef.current = index;
      setNavigationIndex(index);
      setActiveArea(entry.area);
      setActiveProjectId(entry.projectId ?? null);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    try {
      if (activeProjectId) localStorage.setItem(ACTIVE_PROJECT_STORAGE_KEY, activeProjectId);
      else localStorage.removeItem(ACTIVE_PROJECT_STORAGE_KEY);
    } catch {
      // Project selection is a navigation convenience; the editors remain usable without it.
    }
  }, [activeProjectId]);

  useEffect(() => {
    const handleModuleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const data = event.data;
      if (!data || typeof data !== 'object') return;
      if (data.type === 'NAVARRO_CIFRALAB_READY') {
        const frameWindow = projectsFrameRef.current?.contentWindow;
        if (!frameWindow || event.source !== frameWindow) return;
        frameWindow.postMessage(
          { type: 'NAVARRO_NAVIGATE', area: activeArea },
          window.location.origin,
        );
        if (activeArea === 'projects' || activeArea === 'cifralab') {
          frameWindow.postMessage(
            { type: 'NAVARRO_PROJECT_CONTEXT', projectId: activeProjectId },
            window.location.origin,
          );
          frameWindow.postMessage(
            { type: 'NAVARRO_RIDER_REFRESH' },
            window.location.origin,
          );
        }
        return;
      }
      if (data.type === 'NAVARRO_SELECT_PROJECT') {
        navigate('projects', typeof data.projectId === 'string' && data.projectId.trim() ? data.projectId : null);
        return;
      }
      if (data.type === 'NAVARRO_OPEN_RIDER' && typeof data.projectId === 'string' && data.projectId.trim()) {
        navigate('rider', data.projectId);
        return;
      }
      if (data.type === 'NAVARRO_OPEN_PROJECTS') {
        const requestedProjectId = typeof data.projectId === 'string' && data.projectId.trim() ? data.projectId : activeProjectId;
        navigate('projects', requestedProjectId);
        return;
      }
      if (data.type === 'NAVARRO_OPEN_CIFRALAB') {
        const requestedProjectId = typeof data.projectId === 'string' && data.projectId.trim() ? data.projectId : activeProjectId;
        navigate('cifralab', requestedProjectId);
      }
    };
    window.addEventListener('message', handleModuleMessage);
    return () => window.removeEventListener('message', handleModuleMessage);
  }, [activeArea, activeProjectId, navigate]);

  useEffect(() => {
    if (activeArea !== 'projects' && activeArea !== 'cifralab') return;
    const frameWindow = projectsFrameRef.current?.contentWindow;
    frameWindow?.postMessage(
      { type: 'NAVARRO_NAVIGATE', area: activeArea },
      window.location.origin,
    );
    if (activeArea === 'projects' || activeArea === 'cifralab') {
      frameWindow?.postMessage(
        { type: 'NAVARRO_PROJECT_CONTEXT', projectId: activeProjectId },
        window.location.origin,
      );
      // The Rider editor lives in the shell, while the Library stays mounted in the iframe.
      // Explicitly refresh the project's Rider material when returning to the Library.
      frameWindow?.postMessage(
        { type: 'NAVARRO_RIDER_REFRESH' },
        window.location.origin,
      );
    }
  }, [activeArea, activeProjectId]);

  const canGoBack = navigationIndex > 0;
  const canGoForward = navigationIndex < navigationEntriesRef.current.length - 1;
  const showGlobalRail = true;
  // Mount the Library before the first postMessage so project context and refresh events cannot race its initialization.
  const projectsUrl = `${import.meta.env.BASE_URL}cifralab/?navarroView=projects`;

  const syncEmbeddedNavigation = () => {
    const frameWindow = projectsFrameRef.current?.contentWindow;
    if (activeArea === 'projects' || activeArea === 'cifralab') {
      frameWindow?.postMessage(
        { type: 'NAVARRO_NAVIGATE', area: activeArea },
        window.location.origin,
      );
      if (activeArea === 'projects' || activeArea === 'cifralab') {
        frameWindow?.postMessage(
          { type: 'NAVARRO_PROJECT_CONTEXT', projectId: activeProjectId },
          window.location.origin,
        );
        frameWindow?.postMessage(
          { type: 'NAVARRO_RIDER_REFRESH' },
          window.location.origin,
        );
      }
    }
  };

  return (
    <div className="min-h-screen bg-[var(--nv-bg)]">
      {showGlobalRail && <NavarroGlobalRail activeArea={activeArea} onNavigate={navigate} language={interfaceLanguage} canGoBack={canGoBack} canGoForward={canGoForward} onBack={() => window.history.back()} onForward={() => window.history.forward()} />}
      {activeArea === 'home' ? (
        <NavarroHome onNavigate={navigate} language={interfaceLanguage} />
      ) : activeArea === 'settings' ? (
        <NavarroSettings
          language={interfaceLanguage}
          onChangeLanguage={setInterfaceLanguage}
          themePreference={themePreference}
          onChangeThemePreference={setThemePreference}
        />
      ) : activeArea === 'rider' ? (
        <RiderWorkspace key={activeProjectId ?? 'rider-default'} projectId={activeProjectId} />
      ) : (
        <main className="mt-[52px] h-[calc(100dvh-52px)] overflow-hidden bg-[var(--nv-bg)]">
          <iframe
            ref={projectsFrameRef}
            title="NAVARRO — Projetos e CifraLab"
            src={projectsUrl}
            onLoad={syncEmbeddedNavigation}
            className="block h-full w-full border-0 bg-[var(--nv-bg)]"
            allow="clipboard-read; clipboard-write"
          />
        </main>
      )}
    </div>
  );
}