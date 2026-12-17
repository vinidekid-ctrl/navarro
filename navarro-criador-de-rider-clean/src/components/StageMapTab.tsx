import React, { useState, useRef, useEffect } from 'react';
import {
  AcousticGuitarCaptureMethod,
  AcousticGuitarConfig,
  AcousticGuitarStringType,
  ConnectionCategory,
  ConnectionItem,
  EquipmentItem,
  EquipmentPort,
  EquipmentSymbol,
  RiderState,
  SignalType,
  StageElementItem,
  StageLabelItem,
  StageRouteArea,
} from '../types';
import {
  diagnoseIncompatibleEquipments,
  ensureEquipmentDefaultPorts,
  evaluateConnectionCompatibility,
  findCompatiblePortPairs,
  formatAcousticGuitarIdentification,
  getDefaultStageLabels,
  PortPairCandidate,
  inferConnectionCategory,
  inferDefaultRequiresPower,
  inferDefaultSymbol,
  isAcousticGuitarEquipment,
  isPowerPortOccupied,
  splitEquipmentIntoUnits,
  suggestNextPowerOutletName,
  validateConnectionEdit,
} from '../utils/connectionLogic';
import {
  adjustWaypointsAfterEquipmentMove,
  organizeCableRoutesWithReport,
} from '../utils/cableRouting';
import { SYMBOL_OPTIONS } from './EquipmentSymbolSvg';
import { StageCanvasView, ResizeHandle } from './StageCanvasView';
import { CanvasToolId } from './CanvasToolbar';
import {
  clampEquipmentHeightPct,
  clampEquipmentWidthPct,
  computeFreeEquipmentResize,
  createFreeTextElement,
  duplicateEquipmentItem,
  duplicateStageElementItem,
  getEffectiveEquipmentBoxPct,
} from '../utils/canvasTools';
import {
  STAGE_ELEMENT_COLORS,
  STAGE_ELEMENT_PRESETS,
  StageElementPreset,
  StageElementSvg,
} from './StageElementVisual';
import {
  Trash2,
  AlertTriangle,
  CheckCircle2,
  X,
  Maximize2,
  ZoomIn,
  ZoomOut,
  Edit3,
  PanelRightOpen,
  LayoutTemplate,
  FilePlus2,
  Upload,
} from 'lucide-react';

interface StageMapTabProps {
  state: RiderState;
  theme?: 'dark' | 'light';
  language?: 'pt' | 'en';
  showEquipmentBoxes: boolean;
  showMapText: boolean;
  setShowMapText: (value: boolean) => void;
  showMapConnections: boolean;
  setShowMapConnections: (value: boolean) => void;
  setState: React.Dispatch<React.SetStateAction<RiderState>>;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onBeginDragBatch?: () => void;
  onEndDragBatch?: () => void;
  zoom: number;
  setZoom: React.Dispatch<React.SetStateAction<number>>;
  activeTool: CanvasToolId;
  setActiveTool: (tool: CanvasToolId) => void;
  triggerQuickAdd?: number;
  triggerAddElement?: number;
  triggerOrganizeCables?: number;
  triggerAddRouteArea?: { kind: 'avoid' | 'corridor'; customLabel?: string } | null;
  onRouteAreaHandled?: () => void;
  selectedEqId: string | null;
  setSelectedEqId: (id: string | null) => void;
  selectedConnId: string | null;
  setSelectedConnId: (id: string | null) => void;
  selectedAreaId: string | null;
  setSelectedAreaId: (id: string | null) => void;
  selectedLabelId: string | null;
  setSelectedLabelId: (id: string | null) => void;
  selectedElementId: string | null;
  setSelectedElementId: (id: string | null) => void;
  openConnEditorSignal?: { connId: string; nonce: number } | null;
  isRightBarCollapsed?: boolean;
  onOpenRightPanel?: () => void;
  resetVersion?: number;
  onOpenTemplates?: () => void;
  onTriggerImportJson?: () => void;
  keyboardShortcutsEnabled?: boolean;
}

export const StageMapTab: React.FC<StageMapTabProps> = ({
  state,
  theme = 'dark',
  language = 'pt',
  showEquipmentBoxes,
  showMapText,
  setShowMapText,
  showMapConnections,
  setShowMapConnections,
  setState,
  onBeginDragBatch,
  onEndDragBatch,
  zoom,
  setZoom,
  activeTool,
  setActiveTool,
  triggerQuickAdd,
  triggerAddElement,
  triggerOrganizeCables,
  triggerAddRouteArea,
  onRouteAreaHandled,
  selectedEqId,
  setSelectedEqId,
  selectedConnId,
  setSelectedConnId,
  selectedAreaId,
  setSelectedAreaId,
  selectedLabelId,
  setSelectedLabelId,
  selectedElementId,
  setSelectedElementId,
  openConnEditorSignal,
  isRightBarCollapsed = false,
  onOpenRightPanel,
  resetVersion = 0,
  onOpenTemplates,
  onTriggerImportJson,
  keyboardShortcutsEnabled = true,
}) => {
  const label = (pt: string, en: string) => language === 'en' ? en : pt;
  const diagnoseConnectionIssue = (eqA: EquipmentItem, eqB: EquipmentItem) => {
    const message = diagnoseIncompatibleEquipments(eqA, eqB, state.connections);
    if (language !== 'en') return message;
    return message
      .replace(/^Todas as entradas de energia de (.+) \((\d+)\/(\d+)\) já estão ocupadas\. Aumente o número de entradas ou adicione outra tomada\.$/, 'All power outputs on $1 ($2/$3) are already in use. Increase the number of outputs or add another power outlet.')
      .replace(/^A entrada de energia de (.+) já está alimentada por outra tomada\.$/, 'The power input on $1 is already supplied by another outlet.')
      .replace(/^As portas compatíveis entre (.+) e (.+) já estão conectadas\.$/, 'The compatible ports between $1 and $2 are already connected.')
      .replace(/^Incompatível: (.+) e (.+) possuem apenas portas de ENTRADA\. Conecte uma saída a uma entrada\.$/, 'Incompatible: $1 and $2 only have INPUT ports. Connect an output to an input.')
      .replace(/^Incompatível pela direção do sinal entre (.+) e (.+): ligue sempre uma saída a uma entrada\.$/, 'Incompatible signal direction between $1 and $2: always connect an output to an input.')
      .replace(/^Não há portas livres compatíveis entre (.+) e (.+)\. Edite as portas manualmente se precisar de um adaptador específico\.$/, 'There are no free compatible ports between $1 and $2. Edit the ports manually if you need a specific adapter.')
      .replace(/^Atenção: ambos os pontos \("(.+)" e "(.+)"\) são SAÍDAS \(Output\)\. Conecte uma saída a uma entrada ou ponto bidirecional\.$/, 'Warning: both ports ("$1" and "$2") are OUTPUTS. Connect an output to an input or bidirectional port.')
      .replace(/^Atenção: ambos os pontos \("(.+)" e "(.+)"\) são ENTRADAS \(Input\)\. Verifique a direção do fluxo de sinal\.$/, 'Warning: both ports ("$1" and "$2") are INPUTS. Check the signal flow direction.')
      .replace(/^Incompatibilidade crítica: você está tentando conectar um ponto de energia elétrica \(AC\) a um ponto de sinal de áudio\/dados\.$/, 'Critical incompatibility: you are trying to connect an AC power port to an audio/data signal port.')
      .replace(/^Os tipos de sinal diferem \((.+) -> (.+)\)\. Confirme se há conversor ou interface intermediária\.$/, 'Signal types differ ($1 -> $2). Check whether a converter or intermediate interface is available.')
      .replace(/^Um dos pontos de conexão não foi encontrado ou especificado\. Você pode registrar o cabo manualmente\.$/, 'One of the connection points was not found or specified. You can record the cable manually.')
      .replace(/^Um ou ambos os pontos possuem conector ou sinal "Não especificado"\. A compatibilidade técnica não pôde ser confirmada automaticamente; registre ou edite o cabo manualmente\.$/, 'One or both ports have an unspecified connector or signal. Technical compatibility could not be confirmed automatically; record or edit the cable manually.')
      .replace(/^Conectores diferentes \((.+) para (.+)\)\. Verifique se o cabo híbrido ou adaptador é adequado\.$/, 'Different connectors ($1 to $2). Check whether a hybrid cable or adapter is suitable.');
  };
  const [panOffset, setPanOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [selectedEqIds, setSelectedEqIds] = useState<string[]>([]);
  const [selectionRect, setSelectionRect] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const groupDragRef = useRef<{
    ids: string[];
    startClientX: number;
    startClientY: number;
    origins: Record<string, { x: number; y: number }>;
  } | null>(null);
  const [contextualAnchor, setContextualAnchor] = useState<{ xPct: number; yPct: number } | null>(null);

  // 2-click connection source
  const [connectingSourceEqId, setConnectingSourceEqId] = useState<string | null>(null);
  const [draggingPortSource, setDraggingPortSource] = useState<{ eqId: string; portId: string } | null>(null);
  const portDragRef = useRef<{ eqId: string; portId: string } | null>(null);

  // Multi-candidate port choice popup
  const [pendingConnectionChoice, setPendingConnectionChoice] = useState<{
    eqA: EquipmentItem;
    eqB: EquipmentItem;
    candidates: PortPairCandidate[];
  } | null>(null);

  // Contextual {label('Editar conexão', 'Edit connection')} compact popup state
  const [isConnEditorOpen, setIsConnEditorOpen] = useState(false);
  const [draftSrcEqId, setDraftSrcEqId] = useState('');
  const [draftSrcPortId, setDraftSrcPortId] = useState('');
  const [draftDstEqId, setDraftDstEqId] = useState('');
  const [draftDstPortId, setDraftDstPortId] = useState('');
  const [draftSignalType, setDraftSignalType] = useState<SignalType>('audio');
  const [draftCategory, setDraftCategory] = useState<ConnectionCategory>('audio');
  const [draftCableType, setDraftCableType] = useState('');
  const [draftLength, setDraftLength] = useState('');
  const [draftNotes, setDraftNotes] = useState('');
  const [confirmDeleteConn, setConfirmDeleteConn] = useState(false);

  // Quick-add equipment popup
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);
  const [quickAddName, setQuickAddName] = useState('');
  const [quickAddOwner, setQuickAddOwner] = useState<'artista' | 'casa'>('artista');
  const [quickAddCat, setQuickAddCat] = useState(state.categories[0]?.id || 'instrumentos');
  const [quickAddSymbol, setQuickAddSymbol] = useState<EquipmentSymbol>('guitar');
  const [quickAddRequiresPower, setQuickAddRequiresPower] = useState(false);
  const [quickAddPowerCount, setQuickAddPowerCount] = useState(1);
  const [quickAddPowerSockets, setQuickAddPowerSockets] = useState(4);
  const [quickAddDrumsMicd, setQuickAddDrumsMicd] = useState(false);
  const [quickAddDrumsMicCount, setQuickAddDrumsMicCount] = useState(4);
  const [quickAddAcousticCfg, setQuickAddAcousticCfg] = useState<AcousticGuitarConfig>({
    stringType: 'steel',
    captureMethod: 'mic',
    micCount: 1,
    requiresPhantomPower: false,
    useDI: false,
  });
  const [dismissedEmptyChooser, setDismissedEmptyChooser] = useState(false);

  // Free stage elements library popup & free text placement/inline editing
  const [isElementLibraryOpen, setIsElementLibraryOpen] = useState(false);
  const [customElementLabel, setCustomElementLabel] = useState('');
  const [pendingFreeTextInitial, setPendingFreeTextInitial] = useState('');
  const [editingTextElementId, setEditingTextElementId] = useState<string | null>(null);

  // Dragging & resizing state
  const [draggingEqId, setDraggingEqId] = useState<string | null>(null);
  const [draggingAreaId, setDraggingAreaId] = useState<string | null>(null);
  const [draggingLabelId, setDraggingLabelId] = useState<string | null>(null);
  const [draggingElementId, setDraggingElementId] = useState<string | null>(null);
  const [draggingWaypoint, setDraggingWaypoint] = useState<{ connId: string; wpIdx: number } | null>(null);
  const [resizingEquipment, setResizingEquipment] = useState<{
    eqId: string;
    handle: ResizeHandle;
    startWidthPct: number;
    startHeightPct: number;
    startClientX: number;
    startClientY: number;
  } | null>(null);
  const [resizingElement, setResizingElement] = useState<{
    elemId: string;
    handle: ResizeHandle;
    startClientX: number;
    startClientY: number;
    startX: number;
    startY: number;
    startW: number;
    startH: number;
  } | null>(null);
  const [resizingArea, setResizingArea] = useState<{
    areaId: string;
    handle: ResizeHandle;
    startClientX: number;
    startClientY: number;
    startX: number;
    startY: number;
    startW: number;
    startH: number;
  } | null>(null);

  // Status & Feedback banners
  const [cableStatusMessage, setCableStatusMessage] = useState<string | null>(null);
  const [cableWarningMessage, setCableWarningMessage] = useState<string | null>(null);

  const stageRef = useRef<HTMLDivElement>(null);
  const didDragRef = useRef(false);
  const canvasClipboardRef = useRef<
    | { kind: 'equipment'; item: EquipmentItem }
    | { kind: 'stageElement'; item: StageElementItem }
    | null
  >(null);

  const stageElements = state.stageElements || [];
  const selectedEquipment = state.equipments.find(e => e.id === selectedEqId) || null;
  const selectedConnection = state.connections.find(c => c.id === selectedConnId) || null;
  const selectedArea = (state.stageConfig.routeAreas || []).find(a => a.id === selectedAreaId) || null;
  const selectedElement = stageElements.find(el => el.id === selectedElementId) || null;
  const effectiveStageLabels =
    state.stageConfig.stageLabels && state.stageConfig.stageLabels.length > 0
      ? state.stageConfig.stageLabels
      : getDefaultStageLabels(state.stageConfig.stageType);
  const selectedLabel = effectiveStageLabels.find(l => l.id === selectedLabelId) || null;
  const sourceEquipment = state.equipments.find(e => e.id === connectingSourceEqId) || null;

  // Reset transient canvas state when parent resets the rider
  const lastResetVersionRef = useRef<number>(resetVersion);
  useEffect(() => {
    if (resetVersion !== lastResetVersionRef.current) {
      lastResetVersionRef.current = resetVersion;
      setPanOffset({ x: 0, y: 0 });
      setConnectingSourceEqId(null);
      setPendingConnectionChoice(null);
      setIsConnEditorOpen(false);
      setIsQuickAddOpen(false);
      setIsElementLibraryOpen(false);
      setEditingTextElementId(null);
      setPendingFreeTextInitial('');
      setResizingEquipment(null);
      setCableStatusMessage(null);
      setCableWarningMessage(null);
      setDismissedEmptyChooser(false);
    }
  }, [resetVersion]);

  // Triggers from CanvasToolbar (only react to new increments, not remounts)
  const lastTriggerQuickAddRef = useRef<number>(triggerQuickAdd || 0);
  const lastTriggerAddElementRef = useRef<number>(triggerAddElement || 0);
  const lastTriggerOrganizeRef = useRef<number>(triggerOrganizeCables || 0);

  useEffect(() => {
    const val = triggerQuickAdd || 0;
    if (val !== lastTriggerQuickAddRef.current) {
      lastTriggerQuickAddRef.current = val;
      if (val > 0) setIsQuickAddOpen(true);
    }
  }, [triggerQuickAdd]);

  useEffect(() => {
    const val = triggerAddElement || 0;
    if (val !== lastTriggerAddElementRef.current) {
      lastTriggerAddElementRef.current = val;
      if (val > 0) {
        setCustomElementLabel('');
        setIsElementLibraryOpen(true);
      }
    }
  }, [triggerAddElement]);

  useEffect(() => {
    const val = triggerOrganizeCables || 0;
    if (val !== lastTriggerOrganizeRef.current) {
      lastTriggerOrganizeRef.current = val;
      if (val > 0) handleOrganizeCables(false);
    }
  }, [triggerOrganizeCables]);

  useEffect(() => {
    if (triggerAddRouteArea) {
      handleAddRouteArea(triggerAddRouteArea.kind, triggerAddRouteArea.customLabel);
      onRouteAreaHandled?.();
    }
  }, [triggerAddRouteArea, onRouteAreaHandled]);

  const updateStageConfig = (patch: Partial<RiderState['stageConfig']>) => {
    setState(prev => ({
      ...prev,
      stageConfig: { ...prev.stageConfig, ...patch },
    }));
  };

  const handleOrganizeCables = (includeManual = false) => {
    if (state.connections.length === 0) return;
    const { connections: organized, report } = organizeCableRoutesWithReport(
      state.equipments,
      state.connections,
      state.stageConfig.compactMode,
      undefined,
      {
        preserveManual: !includeManual,
        routeAreas: state.stageConfig.routeAreas,
      }
    );

    setState(prev => ({ ...prev, connections: organized }));

    if (includeManual) {
      setCableStatusMessage(
        label(
          `${report.routedCount} cabo(s) reorganizados automaticamente (incluindo rotas manuais).`,
          `${report.routedCount} cable(s) automatically reorganized (including manual routes).`
        )
      );
    } else if (report.preservedManualCount > 0) {
      setCableStatusMessage(
        label(
          `${report.routedCount} cabo(s) organizados; ${report.preservedManualCount} trajeto(s) manual(is) preservado(s).`,
          `${report.routedCount} cable(s) organized; ${report.preservedManualCount} manual route(s) preserved.`
        )
      );
    } else {
      setCableStatusMessage(
        label(
          `${report.routedCount} cabo(s) organizados em rotas limpas.`,
          `${report.routedCount} cable(s) organized into clean routes.`
        )
      );
    }

    if (report.compromisedConnectionIds.length > 0 || report.avoidedAreaViolationIds.length > 0) {
      setCableWarningMessage(label('Alguns cabos precisaram de desvio mínimo devido a obstáculos próximos.', 'Some cables needed a small detour to avoid nearby obstacles.'));
    } else {
      setCableWarningMessage(null);
    }
  };

  const handleAddRouteArea = (kind: 'avoid' | 'corridor', customLabel?: string) => {
    const existing = state.stageConfig.routeAreas || [];
    const offset = (existing.length % 4) * 4;
    const newArea: StageRouteArea = {
      id: 'area-' + Date.now().toString(36),
      label: customLabel?.trim() || (kind === 'avoid' ? 'Circulação / Evitar' : 'Corredor de cabos'),
      kind,
      x: (kind === 'avoid' ? 42 : 28) + offset,
      y: (kind === 'avoid' ? 54 : 74) + (existing.length % 2) * 3,
      width: kind === 'avoid' ? 16 : 28,
      height: kind === 'avoid' ? 16 : 10,
    };
    updateStageConfig({ routeAreas: [...existing, newArea] });
    setSelectedAreaId(newArea.id);
    setSelectedEqId(null);
            setSelectedEqIds([]);
    setSelectedConnId(null);
    setSelectedLabelId(null);
    setSelectedElementId(null);
  };

  // Pointer dragging (equipment, area, stage labels, stage elements, waypoints)
  const handleBlankPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activeTool !== 'select' || (e.button !== 0 && e.pointerType === 'mouse') || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
    e.preventDefault();
    e.stopPropagation();
    didDragRef.current = false;
    groupDragRef.current = null;
    setDraggingEqId(null);
    setSelectionRect({ x1: x, y1: y, x2: x, y2: y });
    setSelectedEqIds([]);
    setSelectedEqId(null);
    setSelectedConnId(null);
    setSelectedAreaId(null);
    setSelectedLabelId(null);
    setSelectedElementId(null);
    setIsConnEditorOpen(false);
  };

  const handlePointerDown = (eqId: string, e: React.PointerEvent<HTMLDivElement>) => {
    if (activeTool === 'cable' || activeTool === 'pan' || activeTool === 'text') return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.stopPropagation();
    didDragRef.current = false;
    const currentSelection = selectedEqIds.length > 0 ? selectedEqIds : selectedEqId ? [selectedEqId] : [];
    if (e.shiftKey && currentSelection.includes(eqId)) {
      const nextSelection = currentSelection.filter(id => id !== eqId);
      setSelectedEqIds(nextSelection);
      setSelectedEqId(nextSelection[0] || null);
      groupDragRef.current = null;
      return;
    }
    onBeginDragBatch?.();
    const nextSelection = e.shiftKey ? [...currentSelection, eqId] : [eqId];
    setSelectedEqIds(nextSelection);
    setDraggingEqId(eqId);
    groupDragRef.current = nextSelection.length > 1
      ? {
          ids: nextSelection,
          startClientX: e.clientX,
          startClientY: e.clientY,
          origins: Object.fromEntries(
            state.equipments
              .filter(item => nextSelection.includes(item.id))
              .map(item => [item.id, { x: item.x, y: item.y }])
          ),
        }
      : null;
    setDraggingAreaId(null);
    setDraggingLabelId(null);
    setDraggingElementId(null);
    setDraggingWaypoint(null);
    setResizingEquipment(null);
    setEditingTextElementId(null);
    setSelectedEqId(eqId);
    setSelectedConnId(null);
    setIsConnEditorOpen(false);
    setSelectedAreaId(null);
    setSelectedLabelId(null);
    setSelectedElementId(null);
  };

  const handleLabelPointerDown = (labelId: string, e: React.PointerEvent<HTMLDivElement>) => {
    if (activeTool === 'cable' || activeTool === 'pan' || activeTool === 'text') return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.stopPropagation();
    didDragRef.current = false;
    onBeginDragBatch?.();
    setDraggingLabelId(labelId);
    setDraggingEqId(null);
    groupDragRef.current = null;
    setDraggingAreaId(null);
    setDraggingElementId(null);
    setDraggingWaypoint(null);
    setResizingEquipment(null);
    setEditingTextElementId(null);
    setSelectedLabelId(labelId);
    setSelectedEqId(null);
            setSelectedEqIds([]);
    setSelectedConnId(null);
    setIsConnEditorOpen(false);
    setSelectedAreaId(null);
    setSelectedElementId(null);
  };

  const handleElementPointerDown = (elemId: string, e: React.PointerEvent<HTMLDivElement>) => {
    if (activeTool === 'cable' || activeTool === 'pan' || activeTool === 'text') return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.stopPropagation();
    didDragRef.current = false;
    onBeginDragBatch?.();
    setDraggingElementId(elemId);
    setDraggingEqId(null);
    setDraggingAreaId(null);
    setDraggingLabelId(null);
    setDraggingWaypoint(null);
    setResizingEquipment(null);
    if (editingTextElementId && editingTextElementId !== elemId) {
      setEditingTextElementId(null);
    }
    setSelectedElementId(elemId);
    setSelectedEqId(null);
            setSelectedEqIds([]);
    setSelectedConnId(null);
    setIsConnEditorOpen(false);
    setSelectedAreaId(null);
    setSelectedLabelId(null);
  };

  const handleAreaPointerDown = (areaId: string, e: React.PointerEvent<HTMLDivElement>) => {
    if (activeTool === 'pan' || activeTool === 'text') return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.stopPropagation();
    didDragRef.current = false;
    onBeginDragBatch?.();
    setDraggingAreaId(areaId);
    setDraggingEqId(null);
    setDraggingLabelId(null);
    setDraggingElementId(null);
    setDraggingWaypoint(null);
    setResizingEquipment(null);
    setEditingTextElementId(null);
    setSelectedAreaId(areaId);
    setSelectedEqId(null);
            setSelectedEqIds([]);
    setSelectedConnId(null);
    setIsConnEditorOpen(false);
    setSelectedLabelId(null);
    setSelectedElementId(null);
  };

  const handleWaypointPointerDown = (
    connId: string,
    wpIdx: number,
    e: React.PointerEvent<SVGGElement>
  ) => {
    if (activeTool === 'pan') return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.stopPropagation();
    didDragRef.current = false;
    onBeginDragBatch?.();
    setDraggingWaypoint({ connId, wpIdx });
    setDraggingEqId(null);
    setDraggingElementId(null);
  };

  const handleSegmentAddWaypoint = (
    connId: string,
    insertIdx: number,
    pctPos: { x: number; y: number },
    e: React.PointerEvent<SVGGElement>
  ) => {
    if (activeTool === 'pan') return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.stopPropagation();
    onBeginDragBatch?.();
    setState(prev => ({
      ...prev,
      connections: prev.connections.map(c => {
        if (c.id !== connId) return c;
        const current = c.waypoints ? [...c.waypoints] : [];
        const safeIdx = Math.max(0, Math.min(current.length, insertIdx));
        current.splice(safeIdx, 0, {
          x: +pctPos.x.toFixed(2),
          y: +pctPos.y.toFixed(2),
        });
        return { ...c, waypoints: current, routeMode: 'manual' };
      }),
    }));
    setDraggingWaypoint({ connId, wpIdx: insertIdx });
    setDraggingEqId(null);
  };

  const handleEquipmentResizePointerDown = (
    eqId: string,
    handle: ResizeHandle,
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    if (activeTool !== 'select' || (e.button !== 0 && e.pointerType === 'mouse')) return;
    if (!stageRef.current) return;
    const eq = state.equipments.find(item => item.id === eqId);
    if (!eq) return;

    const stageRect = stageRef.current.getBoundingClientRect();
    const cardEl = e.currentTarget.parentElement as HTMLElement | null;
    const cardRect = cardEl?.getBoundingClientRect();
    const fallbackBox = getEffectiveEquipmentBoxPct(eq, state.stageConfig.compactMode);
    const startWidthPct =
      typeof eq.widthPct === 'number' && Number.isFinite(eq.widthPct) && eq.widthPct > 0
        ? clampEquipmentWidthPct(eq.widthPct, fallbackBox.widthPct)
        : cardRect && stageRect.width > 0
        ? clampEquipmentWidthPct((cardRect.width / stageRect.width) * 100, fallbackBox.widthPct)
        : fallbackBox.widthPct;
    const startHeightPct =
      typeof eq.heightPct === 'number' && Number.isFinite(eq.heightPct) && eq.heightPct > 0
        ? clampEquipmentHeightPct(eq.heightPct, fallbackBox.heightPct)
        : cardRect && stageRect.height > 0
        ? clampEquipmentHeightPct((cardRect.height / stageRect.height) * 100, fallbackBox.heightPct)
        : fallbackBox.heightPct;

    e.stopPropagation();
    didDragRef.current = false;
    onBeginDragBatch?.();
    setResizingEquipment({
      eqId,
      handle,
      startWidthPct,
      startHeightPct,
      startClientX: e.clientX,
      startClientY: e.clientY,
    });
    setResizingElement(null);
    setResizingArea(null);
    setDraggingElementId(null);
    setDraggingAreaId(null);
    setDraggingEqId(null);
    setDraggingLabelId(null);
    setDraggingWaypoint(null);
  };

  const handleElementResizePointerDown = (
    elemId: string,
    handle: ResizeHandle,
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    if (activeTool !== 'select' || (e.button !== 0 && e.pointerType === 'mouse')) return;
    const elem = stageElements.find(item => item.id === elemId);
    if (!elem) return;
    e.stopPropagation();
    didDragRef.current = false;
    onBeginDragBatch?.();
    setResizingElement({
      elemId,
      handle,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startX: elem.x,
      startY: elem.y,
      startW: elem.widthPct,
      startH: elem.heightPct,
    });
    setResizingEquipment(null);
    setResizingArea(null);
    setDraggingElementId(null);
    setDraggingAreaId(null);
    setDraggingEqId(null);
    setDraggingLabelId(null);
    setDraggingWaypoint(null);
  };

  const handleAreaResizePointerDown = (
    areaId: string,
    handle: ResizeHandle,
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    if (activeTool !== 'select' || (e.button !== 0 && e.pointerType === 'mouse')) return;
    const area = (state.stageConfig.routeAreas || []).find(item => item.id === areaId);
    if (!area) return;
    e.stopPropagation();
    didDragRef.current = false;
    onBeginDragBatch?.();
    setResizingArea({
      areaId,
      handle,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startX: area.x,
      startY: area.y,
      startW: area.width,
      startH: area.height,
    });
    setResizingEquipment(null);
    setResizingElement(null);
    setDraggingElementId(null);
    setDraggingAreaId(null);
    setDraggingEqId(null);
    setDraggingLabelId(null);
    setDraggingWaypoint(null);
  };

  const isPointerInteractionActive = Boolean(
    draggingEqId ||
      selectionRect ||
      draggingWaypoint ||
      draggingAreaId ||
      draggingLabelId ||
      draggingElementId ||
      resizingEquipment ||
      resizingElement ||
      resizingArea
  );

  const processPointerMove = (clientX: number, clientY: number) => {
    if (!isPointerInteractionActive || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();

    if (selectionRect) {
      didDragRef.current = true;
      const x = Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
      const y = Math.max(0, Math.min(100, ((clientY - rect.top) / rect.height) * 100));
      setSelectionRect(prev => prev ? { ...prev, x2: x, y2: y } : null);
      return;
    }

    if (resizingEquipment) {
      didDragRef.current = true;
      const dxPct = ((clientX - resizingEquipment.startClientX) / rect.width) * 100;
      const dyPct = ((clientY - resizingEquipment.startClientY) / rect.height) * 100;
      const { widthPct, heightPct } = computeFreeEquipmentResize({
        handle: resizingEquipment.handle,
        startWidthPct: resizingEquipment.startWidthPct,
        startHeightPct: resizingEquipment.startHeightPct,
        dxPct,
        dyPct,
      });
      setState(prev => ({
        ...prev,
        equipments: prev.equipments.map(eq =>
          eq.id === resizingEquipment.eqId
            ? { ...eq, widthPct, heightPct, scale: undefined }
            : eq
        ),
      }));
      return;
    }

    if (resizingElement) {
      didDragRef.current = true;
      const dxPct = ((clientX - resizingElement.startClientX) / rect.width) * 100;
      const dyPct = ((clientY - resizingElement.startClientY) / rect.height) * 100;
      const minSize = 3;
      let left = resizingElement.startX - resizingElement.startW / 2;
      let right = resizingElement.startX + resizingElement.startW / 2;
      let top = resizingElement.startY - resizingElement.startH / 2;
      let bottom = resizingElement.startY + resizingElement.startH / 2;

      if (resizingElement.handle.includes('e')) {
        right = Math.min(99, Math.max(left + minSize, right + dxPct));
      }
      if (resizingElement.handle.includes('w')) {
        left = Math.max(1, Math.min(right - minSize, left + dxPct));
      }
      if (resizingElement.handle.includes('s')) {
        bottom = Math.min(99, Math.max(top + minSize, bottom + dyPct));
      }
      if (resizingElement.handle.includes('n')) {
        top = Math.max(1, Math.min(bottom - minSize, top + dyPct));
      }

      const nextX = +((left + right) / 2).toFixed(1);
      const nextY = +((top + bottom) / 2).toFixed(1);
      const nextW = +(right - left).toFixed(1);
      const nextH = +(bottom - top).toFixed(1);

      setState(prev => ({
        ...prev,
        stageElements: (prev.stageElements || []).map(el =>
          el.id === resizingElement.elemId
            ? { ...el, x: nextX, y: nextY, widthPct: nextW, heightPct: nextH }
            : el
        ),
      }));
      return;
    }

    if (resizingArea) {
      didDragRef.current = true;
      const dxPct = ((clientX - resizingArea.startClientX) / rect.width) * 100;
      const dyPct = ((clientY - resizingArea.startClientY) / rect.height) * 100;
      const minSize = 4;
      let left = resizingArea.startX;
      let right = resizingArea.startX + resizingArea.startW;
      let top = resizingArea.startY;
      let bottom = resizingArea.startY + resizingArea.startH;

      if (resizingArea.handle.includes('e')) {
        right = Math.min(99, Math.max(left + minSize, right + dxPct));
      }
      if (resizingArea.handle.includes('w')) {
        left = Math.max(1, Math.min(right - minSize, left + dxPct));
      }
      if (resizingArea.handle.includes('s')) {
        bottom = Math.min(99, Math.max(top + minSize, bottom + dyPct));
      }
      if (resizingArea.handle.includes('n')) {
        top = Math.max(1, Math.min(bottom - minSize, top + dyPct));
      }

      const nextX = +left.toFixed(1);
      const nextY = +top.toFixed(1);
      const nextW = +(right - left).toFixed(1);
      const nextH = +(bottom - top).toFixed(1);

      setState(prev => ({
        ...prev,
        stageConfig: {
          ...prev.stageConfig,
          routeAreas: (prev.stageConfig.routeAreas || []).map(a =>
            a.id === resizingArea.areaId
              ? { ...a, x: nextX, y: nextY, width: nextW, height: nextH }
              : a
          ),
        },
      }));
      return;
    }

    const xPx = clientX - rect.left;
    const yPx = clientY - rect.top;

    if (draggingElementId) {
      didDragRef.current = true;
      let ex = Math.max(2, Math.min(98, (xPx / rect.width) * 100));
      let ey = Math.max(2, Math.min(98, (yPx / rect.height) * 100));
      if (state.stageConfig.snapToGrid) {
        const step = Math.max(2.5, (state.stageConfig.gridStepPercent || 5) / 2);
        ex = Math.round(ex / step) * step;
        ey = Math.round(ey / step) * step;
      }
      setState(prev => ({
        ...prev,
        stageElements: (prev.stageElements || []).map(el =>
          el.id === draggingElementId ? { ...el, x: +ex.toFixed(1), y: +ey.toFixed(1) } : el
        ),
      }));
      return;
    }

    if (draggingLabelId) {
      didDragRef.current = true;
      let lx = Math.max(4, Math.min(96, (xPx / rect.width) * 100));
      let ly = Math.max(3.5, Math.min(96.5, (yPx / rect.height) * 100));
      if (state.stageConfig.snapToGrid) {
        const step = Math.max(2.5, (state.stageConfig.gridStepPercent || 5) / 2);
        lx = Math.round(lx / step) * step;
        ly = Math.round(ly / step) * step;
      }
      setState(prev => {
        const baseLabels =
          prev.stageConfig.stageLabels && prev.stageConfig.stageLabels.length > 0
            ? prev.stageConfig.stageLabels
            : getDefaultStageLabels(prev.stageConfig.stageType);
        return {
          ...prev,
          stageConfig: {
            ...prev.stageConfig,
            stageLabels: baseLabels.map(l =>
              l.id === draggingLabelId ? { ...l, x: +lx.toFixed(1), y: +ly.toFixed(1) } : l
            ),
          },
        };
      });
      return;
    }

    if (draggingWaypoint) {
      didDragRef.current = true;
      let wx = Math.max(2.5, Math.min(97.5, (xPx / rect.width) * 100));
      let wy = Math.max(5, Math.min(95, (yPx / rect.height) * 100));
      if (state.stageConfig.snapToGrid) {
        const step = Math.max(2.5, (state.stageConfig.gridStepPercent || 5) / 2);
        wx = Math.round(wx / step) * step;
        wy = Math.round(wy / step) * step;
      }
      setState(prev => ({
        ...prev,
        connections: prev.connections.map(c => {
          if (c.id !== draggingWaypoint.connId || !c.waypoints) return c;
          const nextWps = c.waypoints.map((wp, idx) =>
            idx === draggingWaypoint.wpIdx ? { x: +wx.toFixed(2), y: +wy.toFixed(2) } : wp
          );
          return { ...c, waypoints: nextWps, routeMode: 'manual' };
        }),
      }));
      return;
    }

    if (draggingAreaId) {
      didDragRef.current = true;
      setState(prev => {
        const areas = prev.stageConfig.routeAreas || [];
        const target = areas.find(a => a.id === draggingAreaId);
        if (!target) return prev;
        let ax = (xPx / rect.width) * 100 - target.width / 2;
        let ay = (yPx / rect.height) * 100 - target.height / 2;
        if (prev.stageConfig.snapToGrid) {
          const step = Math.max(2.5, (prev.stageConfig.gridStepPercent || 5) / 2);
          ax = Math.round(ax / step) * step;
          ay = Math.round(ay / step) * step;
        }
        ax = Math.max(2, Math.min(98 - target.width, ax));
        ay = Math.max(4, Math.min(96 - target.height, ay));
        return {
          ...prev,
          stageConfig: {
            ...prev.stageConfig,
            routeAreas: areas.map(a =>
              a.id === draggingAreaId ? { ...a, x: +ax.toFixed(1), y: +ay.toFixed(1) } : a
            ),
          },
        };
      });
      return;
    }

    if (!draggingEqId) return;
    didDragRef.current = true;

    const groupDrag = groupDragRef.current;
    if (groupDrag && groupDrag.ids.length > 1) {
      let dxPct = ((clientX - groupDrag.startClientX) / rect.width) * 100;
      let dyPct = ((clientY - groupDrag.startClientY) / rect.height) * 100;
      if (state.stageConfig.snapToGrid) {
        const step = state.stageConfig.gridStepPercent || 5;
        dxPct = Math.round(dxPct / step) * step;
        dyPct = Math.round(dyPct / step) * step;
      }
      setState(prev => {
        const movedIds = new Set(groupDrag.ids);
        const updatedEquipments = prev.equipments.map(eq => {
          const origin = groupDrag.origins[eq.id];
          return origin
            ? { ...eq, x: Math.max(2, Math.min(98, +(origin.x + dxPct).toFixed(2))), y: Math.max(2, Math.min(98, +(origin.y + dyPct).toFixed(2))), positioned: true }
            : eq;
        });
        let updatedConnections = prev.connections;
        for (const movedId of movedIds) {
          const movedEq = updatedEquipments.find(eq => eq.id === movedId);
          if (!movedEq) continue;
          updatedConnections = updatedConnections.map(conn =>
            conn.sourceEquipmentId === movedId || conn.destEquipmentId === movedId
              ? adjustWaypointsAfterEquipmentMove(conn, movedEq, updatedEquipments, prev.stageConfig.compactMode)
              : conn
          );
        }
        return { ...prev, equipments: updatedEquipments, connections: updatedConnections };
      });
      return;
    }

    let xPct = Math.max(2, Math.min(98, (xPx / rect.width) * 100));
    let yPct = Math.max(2, Math.min(98, (yPx / rect.height) * 100));

    if (state.stageConfig.snapToGrid) {
      const step = state.stageConfig.gridStepPercent || 5;
      xPct = Math.max(2, Math.min(98, Math.round(xPct / step) * step));
      yPct = Math.max(2, Math.min(98, Math.round(yPct / step) * step));
    }

    setState(prev => {
      const updatedEquipments = prev.equipments.map(eq =>
        eq.id === draggingEqId ? { ...eq, x: xPct, y: yPct, positioned: true } : eq
      );
      const movedEq = updatedEquipments.find(eq => eq.id === draggingEqId);
      const updatedConnections = movedEq
        ? prev.connections.map(conn =>
            conn.sourceEquipmentId === draggingEqId || conn.destEquipmentId === draggingEqId
              ? adjustWaypointsAfterEquipmentMove(
                  conn,
                  movedEq,
                  updatedEquipments,
                  prev.stageConfig.compactMode
                )
              : conn
          )
        : prev.connections;
      return {
        ...prev,
        equipments: updatedEquipments,
        connections: updatedConnections,
      };
    });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    processPointerMove(e.clientX, e.clientY);
  };

  const handlePointerUp = () => {
    if (isPointerInteractionActive) {
      onEndDragBatch?.();
    }
    if (selectionRect && stageRef.current) {
      const minX = Math.min(selectionRect.x1, selectionRect.x2);
      const maxX = Math.max(selectionRect.x1, selectionRect.x2);
      const minY = Math.min(selectionRect.y1, selectionRect.y2);
      const maxY = Math.max(selectionRect.y1, selectionRect.y2);
      const ids = state.equipments.filter(eq => {
        const size = getEffectiveEquipmentBoxPct(eq, state.stageConfig.compactMode);
        const left = eq.x - size.widthPct / 2;
        const right = eq.x + size.widthPct / 2;
        const top = eq.y - size.heightPct / 2;
        const bottom = eq.y + size.heightPct / 2;
        return right >= minX && left <= maxX && bottom >= minY && top <= maxY;
      }).map(eq => eq.id);
      setSelectedEqIds(ids);
      setSelectedEqId(ids[0] || null);
      setSelectedConnId(null);
      setSelectedAreaId(null);
      setSelectedLabelId(null);
      setSelectedElementId(null);
      setIsConnEditorOpen(false);
      setSelectionRect(null);
    }
    setDraggingEqId(null);
    setDraggingAreaId(null);
    setDraggingLabelId(null);
    setDraggingElementId(null);
    setDraggingWaypoint(null);
    setResizingEquipment(null);
    setResizingElement(null);
    setResizingArea(null);
    if (didDragRef.current) {
      window.setTimeout(() => {
        didDragRef.current = false;
      }, 0);
    }
  };

  useEffect(() => {
    if (!isPointerInteractionActive) return;
    const onWindowMove = (e: PointerEvent) => processPointerMove(e.clientX, e.clientY);
    const onWindowUp = () => handlePointerUp();
    window.addEventListener('pointermove', onWindowMove);
    window.addEventListener('pointerup', onWindowUp);
    window.addEventListener('pointercancel', onWindowUp);
    return () => {
      window.removeEventListener('pointermove', onWindowMove);
      window.removeEventListener('pointerup', onWindowUp);
      window.removeEventListener('pointercancel', onWindowUp);
    };
  });

  useEffect(() => {
    if (!keyboardShortcutsEnabled) return;

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTypingTarget =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isTypingTarget || editingTextElementId) return;

      const isMod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (!isMod && !e.altKey && (e.key === 'Delete' || e.key === 'Backspace')) {
        const hasSelection = Boolean(
          selectedEqIds.length > 0 || selectedEqId || selectedConnId || selectedAreaId || selectedLabelId || selectedElementId
        );
        if (!hasSelection) return;

        e.preventDefault();
        if (selectedEqIds.length > 1 || selectedEqId) {
          const ids = new Set(selectedEqIds.length > 1 ? selectedEqIds : selectedEqId ? [selectedEqId] : []);
          setState(prev => ({
            ...prev,
            equipments: prev.equipments.filter(eq => !ids.has(eq.id)),
            connections: prev.connections.filter(
              conn => !ids.has(conn.sourceEquipmentId) && !ids.has(conn.destEquipmentId)
            ),
          }));
        } else if (selectedConnId) {
          setState(prev => ({
            ...prev,
            connections: prev.connections.filter(conn => conn.id !== selectedConnId),
          }));
        } else if (selectedAreaId) {
          setState(prev => ({
            ...prev,
            stageConfig: {
              ...prev.stageConfig,
              routeAreas: (prev.stageConfig.routeAreas || []).filter(area => area.id !== selectedAreaId),
            },
          }));
        } else if (selectedLabelId) {
          setState(prev => ({
            ...prev,
            stageConfig: {
              ...prev.stageConfig,
              stageLabels: effectiveStageLabels.filter(label => label.id !== selectedLabelId),
            },
          }));
        } else if (selectedElementId) {
          setState(prev => ({
            ...prev,
            stageElements: (prev.stageElements || []).filter(el => el.id !== selectedElementId),
          }));
        }

        setSelectedEqId(null);
        setSelectedEqIds([]);
        setSelectedConnId(null);
        setSelectedAreaId(null);
        setSelectedLabelId(null);
        setSelectedElementId(null);
        setIsConnEditorOpen(false);
        setConfirmDeleteConn(false);
        return;
      }

      if (!isMod || e.altKey) return;

      const duplicateCurrentSelection = () => {
        const equipment = state.equipments.find(eq => eq.id === selectedEqId);
        if (equipment) {
          const duplicate = duplicateEquipmentItem(equipment);
          setState(prev => ({ ...prev, equipments: [...prev.equipments, duplicate] }));
          setSelectedEqId(duplicate.id);
          setSelectedConnId(null);
          setSelectedAreaId(null);
          setSelectedLabelId(null);
          setSelectedElementId(null);
          return true;
        }

        const element = stageElements.find(item => item.id === selectedElementId);
        if (element) {
          const duplicate = duplicateStageElementItem(element);
          setState(prev => ({
            ...prev,
            stageElements: [...(prev.stageElements || []), duplicate],
          }));
          setSelectedElementId(duplicate.id);
          setSelectedEqId(null);
            setSelectedEqIds([]);
          setSelectedConnId(null);
          setSelectedAreaId(null);
          setSelectedLabelId(null);
          return true;
        }
        return false;
      };

      if (key === 'c') {
        const equipment = state.equipments.find(eq => eq.id === selectedEqId);
        const element = stageElements.find(item => item.id === selectedElementId);
        if (equipment) {
          canvasClipboardRef.current = {
            kind: 'equipment',
            item: JSON.parse(JSON.stringify(equipment)),
          };
          e.preventDefault();
        } else if (element) {
          canvasClipboardRef.current = {
            kind: 'stageElement',
            item: JSON.parse(JSON.stringify(element)),
          };
          e.preventDefault();
        }
      } else if (key === 'v') {
        const clipboard = canvasClipboardRef.current;
        if (!clipboard) return;
        e.preventDefault();
        if (clipboard.kind === 'equipment') {
          const duplicate = duplicateEquipmentItem(clipboard.item);
          setState(prev => ({ ...prev, equipments: [...prev.equipments, duplicate] }));
          setSelectedEqId(duplicate.id);
          setSelectedConnId(null);
          setSelectedAreaId(null);
          setSelectedLabelId(null);
          setSelectedElementId(null);
        } else {
          const duplicate = duplicateStageElementItem(clipboard.item);
          setState(prev => ({
            ...prev,
            stageElements: [...(prev.stageElements || []), duplicate],
          }));
          setSelectedElementId(duplicate.id);
          setSelectedEqId(null);
            setSelectedEqIds([]);
          setSelectedConnId(null);
          setSelectedAreaId(null);
          setSelectedLabelId(null);
        }
      } else if (key === 'd') {
        if (duplicateCurrentSelection()) e.preventDefault();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    keyboardShortcutsEnabled,
    editingTextElementId,
    selectedEqId,
    selectedConnId,
    selectedAreaId,
    selectedLabelId,
    selectedElementId,
    state,
    stageElements,
    effectiveStageLabels,
    setState,
    setSelectedEqId,
    setSelectedConnId,
    setSelectedAreaId,
    setSelectedLabelId,
    setSelectedElementId,
  ]);

  const openConnectionEditor = (conn: ConnectionItem) => {
    setDraftSrcEqId(conn.sourceEquipmentId);
    setDraftSrcPortId(conn.sourcePortId);
    setDraftDstEqId(conn.destEquipmentId);
    setDraftDstPortId(conn.destPortId);
    setDraftSignalType(conn.signalType);
    setDraftCategory(conn.category || inferConnectionCategory(conn.signalType));
    setDraftCableType(conn.cableType);
    setDraftLength(conn.length || '');
    setDraftNotes(conn.notes || '');
    setConfirmDeleteConn(false);
    setIsConnEditorOpen(true);
  };

  const lastConnEditorNonceRef = useRef<number>(openConnEditorSignal?.nonce || 0);
  useEffect(() => {
    if (openConnEditorSignal && openConnEditorSignal.nonce !== lastConnEditorNonceRef.current) {
      lastConnEditorNonceRef.current = openConnEditorSignal.nonce;
      const conn = state.connections.find(c => c.id === openConnEditorSignal.connId);
      if (conn) {
        setSelectedConnId(conn.id);
        openConnectionEditor(conn);
      }
    }
  }, [openConnEditorSignal, state.connections, setSelectedConnId]);

  const commitCreatedConnection = (cand: PortPairCandidate) => {
    const newConn: ConnectionItem = {
      id: 'conn-' + Date.now().toString(36),
      label: `${cand.sourceEq.name.split(' ')[0]} → ${cand.destEq.name.split(' ')[0]}`,
      sourceEquipmentId: cand.sourceEq.id,
      sourcePortId: cand.sourcePort.id,
      destEquipmentId: cand.destEq.id,
      destPortId: cand.destPort.id,
      signalType: cand.compatibility.suggestedSignalType,
      category: cand.compatibility.suggestedCategory,
      cableType: cand.compatibility.suggestedCables[0] || 'Cabo não especificado',
      routeMode: 'auto',
    };

    const srcDefaultPorts = ensureEquipmentDefaultPorts(cand.sourceEq);
    const dstDefaultPorts = ensureEquipmentDefaultPorts(cand.destEq);

    setState(prev => ({
      ...prev,
      equipments: prev.equipments.map(eq => {
        if (eq.id === cand.sourceEq.id && (!eq.ports || eq.ports.length === 0)) {
          return { ...eq, ports: srcDefaultPorts };
        }
        if (eq.id === cand.destEq.id && (!eq.ports || eq.ports.length === 0)) {
          return { ...eq, ports: dstDefaultPorts };
        }
        return eq;
      }),
      connections: [...prev.connections, newConn],
    }));

    setCableStatusMessage(
      label(
        `Cabo conectado: ${cand.sourceEq.name} (${cand.sourcePort.name}) → ${cand.destEq.name} (${cand.destPort.name})`,
        `Cable connected: ${cand.sourceEq.name} (${cand.sourcePort.name}) → ${cand.destEq.name} (${cand.destPort.name})`
      )
    );
    setCableWarningMessage(null);
    setContextualAnchor({
      xPct: (cand.sourceEq.x + cand.destEq.x) / 2,
      yPct: (cand.sourceEq.y + cand.destEq.y) / 2,
    });
    setSelectedConnId(newConn.id);
    setSelectedEqId(null);
            setSelectedEqIds([]);
    setSelectedAreaId(null);
    setSelectedLabelId(null);
    setSelectedElementId(null);
    setPendingConnectionChoice(null);
    setConnectingSourceEqId(null);
    openConnectionEditor(newConn);
  };

  const handlePortPointerDown = (eqId: string, port: EquipmentPort, e: React.PointerEvent<HTMLButtonElement>) => {
    if (activeTool !== 'cable') return;
    portDragRef.current = { eqId, portId: port.id };
    setDraggingPortSource({ eqId, portId: port.id });
  };

  const handlePortPointerUp = (eqId: string, port: EquipmentPort, e: React.PointerEvent<HTMLButtonElement>) => {
    const origin = portDragRef.current;
    portDragRef.current = null;
    setDraggingPortSource(null);
    if (!origin) return;
    const hit = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-port-drop-target="true"]') as HTMLElement | null;
    const targetEqId = hit?.dataset.portEquipmentId || eqId;
    const targetPortId = hit?.dataset.portId || port.id;
    if (origin.eqId === targetEqId && origin.portId === targetPortId) return;
    const originEq = state.equipments.find(item => item.id === origin.eqId);
    const targetEq = state.equipments.find(item => item.id === targetEqId);
    const targetPort = targetEq?.ports.find(item => item.id === targetPortId);
    if (!originEq || !targetEq || !targetPort) return;
    const candidates = [
      ...findCompatiblePortPairs(originEq, targetEq, state.connections),
      ...findCompatiblePortPairs(targetEq, originEq, state.connections),
    ];
    const candidate = candidates.find(item =>
      (item.sourceEq.id === origin.eqId && item.sourcePort.id === origin.portId && item.destEq.id === targetEqId && item.destPort.id === targetPortId) ||
      (item.sourceEq.id === targetEqId && item.sourcePort.id === targetPortId && item.destEq.id === origin.eqId && item.destPort.id === origin.portId)
    );
    if (candidate) {
      e.preventDefault();
      commitCreatedConnection(candidate);
    } else {
      setCableWarningMessage(diagnoseConnectionIssue(originEq, targetEq));
    }
  };

  // 2-CLICK DIRECT CABLE CONNECTION FLOW
  const handleEquipmentClick = (eqId: string) => {
    if (activeTool === 'pan') return;
    if (activeTool === 'cable') {
      if (!connectingSourceEqId) {
        setConnectingSourceEqId(eqId);
        setSelectedEqId(eqId);
        setSelectedConnId(null);
        setIsConnEditorOpen(false);
        setSelectedLabelId(null);
        setSelectedElementId(null);
        setCableStatusMessage(null);
        setCableWarningMessage(null);
        return;
      }

      if (connectingSourceEqId === eqId) {
        setConnectingSourceEqId(null);
        return;
      }

      const eqA = state.equipments.find(e => e.id === connectingSourceEqId);
      const eqB = state.equipments.find(e => e.id === eqId);
      if (!eqA || !eqB) {
        setConnectingSourceEqId(null);
        return;
      }

      const candidates = findCompatiblePortPairs(eqA, eqB, state.connections);

      if (candidates.length === 1) {
        commitCreatedConnection(candidates[0]);
      } else if (candidates.length > 1) {
        setPendingConnectionChoice({ eqA, eqB, candidates });
      } else {
        setCableWarningMessage(diagnoseConnectionIssue(eqA, eqB));
        setConnectingSourceEqId(null);
      }
      return;
    }

    // Default select tool
    setSelectedEqId(eqId);
    setSelectedConnId(null);
    setIsConnEditorOpen(false);
    setSelectedAreaId(null);
    setSelectedLabelId(null);
    setSelectedElementId(null);
  };

  const handleCreateConnectionFromCandidate = (cand: PortPairCandidate) => {
    commitCreatedConnection(cand);
  };

  const handleDeleteSelectedConnection = (connId: string) => {
    setState(prev => ({
      ...prev,
      connections: prev.connections.filter(c => c.id !== connId),
    }));
    if (selectedConnId === connId) {
      setSelectedConnId(null);
      setIsConnEditorOpen(false);
      setConfirmDeleteConn(false);
    }
  };

  const handleQuickAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickAddName.trim()) return;
    const newId = 'eq-' + Date.now().toString(36);
    const idx = state.equipments.length;
    const isOutlet = quickAddSymbol === 'power';
    const isDrums = quickAddSymbol === 'drums';
    const isAcousticGuitar = isAcousticGuitarEquipment({
      name: quickAddName,
      identification: '',
      symbol: quickAddSymbol,
      category: quickAddCat,
    });
    const socketsCount = isOutlet
      ? Math.max(1, Math.min(24, Math.floor(quickAddPowerSockets || 4)))
      : undefined;
    const needsPower = !isOutlet && quickAddRequiresPower;
    const powerCount = needsPower ? Math.max(1, Math.min(12, Math.floor(quickAddPowerCount || 1))) : 0;
    const drumMicCount = isDrums
      ? quickAddDrumsMicd
        ? Math.max(1, Math.min(24, Math.floor(quickAddDrumsMicCount || 4)))
        : 0
      : undefined;

    const normalizedAcousticCfg: AcousticGuitarConfig | undefined = isAcousticGuitar
      ? {
          ...quickAddAcousticCfg,
          micCount:
            quickAddAcousticCfg.captureMethod === 'line'
              ? 0
              : Math.max(1, Math.min(8, quickAddAcousticCfg.micCount || 1)),
          requiresPhantomPower:
            quickAddAcousticCfg.captureMethod === 'line'
              ? false
              : Boolean(quickAddAcousticCfg.requiresPhantomPower),
          useDI:
            quickAddAcousticCfg.captureMethod === 'mic'
              ? false
              : Boolean(quickAddAcousticCfg.useDI),
        }
      : undefined;

    const baseEq: EquipmentItem = {
      id: newId,
      name: quickAddName.trim(),
      category: quickAddCat,
      symbol: quickAddSymbol,
      quantity: 1,
      identification: isOutlet
        ? `${socketsCount} entradas AC`
        : normalizedAcousticCfg
        ? formatAcousticGuitarIdentification(normalizedAcousticCfg)
        : '',
      owner: quickAddOwner,
      x: 15 + (idx % 4) * 23,
      y: 30 + (Math.floor(idx / 4) % 3) * 24,
      scale: isOutlet ? 0.95 : 1,
      rotation: 0,
      positioned: true,
      color: isOutlet
        ? quickAddOwner === 'casa'
          ? '#dc2626'
          : '#f97316'
        : quickAddOwner === 'casa'
        ? '#0f766e'
        : '#2563eb',
      requiresPower: needsPower,
      powerCount,
      powerSocketsCount: socketsCount,
      drumConfig: isDrums
        ? {
            needsPower,
            powerCount,
            isMicd: quickAddDrumsMicd,
            micCount: drumMicCount || 0,
          }
        : undefined,
      acousticGuitarConfig: normalizedAcousticCfg,
      ports: [],
    };

    const newEq: EquipmentItem = {
      ...baseEq,
      ports: ensureEquipmentDefaultPorts(baseEq, {
        drumMicCount,
        requiresPower: needsPower,
        powerCount,
        powerSocketsCount: socketsCount,
        acousticGuitarConfig: normalizedAcousticCfg,
      }),
    };
    setState(prev => ({ ...prev, equipments: [...prev.equipments, newEq] }));
    setSelectedEqId(newEq.id);
    setSelectedConnId(null);
    setSelectedAreaId(null);
    setSelectedLabelId(null);
    setSelectedElementId(null);
    setQuickAddName('');
    setQuickAddSymbol('guitar');
    setQuickAddRequiresPower(false);
    setQuickAddPowerCount(1);
    setQuickAddPowerSockets(4);
    setQuickAddDrumsMicd(false);
    setQuickAddDrumsMicCount(4);
    setQuickAddAcousticCfg({
      stringType: 'steel',
      captureMethod: 'mic',
      micCount: 1,
      requiresPhantomPower: false,
      useDI: false,
    });
    setIsQuickAddOpen(false);
  };

  const handleAddStageElement = (preset: StageElementPreset) => {
    if (preset.type === 'text') {
      setPendingFreeTextInitial(customElementLabel.trim());
      setIsElementLibraryOpen(false);
      setCustomElementLabel('');
      setActiveTool('text');
      return;
    }
    const idx = stageElements.length;
    const newElem: StageElementItem = {
      id: 'el-' + Date.now().toString(36) + '-' + idx,
      type: preset.type,
      label: customElementLabel.trim() || preset.label.split(' / ')[0],
      x: 22 + (idx % 4) * 18,
      y: 32 + (Math.floor(idx / 4) % 3) * 20,
      widthPct: preset.defaultWidthPct,
      heightPct: preset.defaultHeightPct,
      rotation: 0,
      color: preset.defaultColor,
      opacity: preset.defaultOpacity,
    };
    setState(prev => ({
      ...prev,
      stageElements: [...(prev.stageElements || []), newElem],
    }));
    setSelectedElementId(newElem.id);
    setSelectedEqId(null);
            setSelectedEqIds([]);
    setSelectedConnId(null);
    setIsConnEditorOpen(false);
    setSelectedLabelId(null);
    setSelectedAreaId(null);
    setIsElementLibraryOpen(false);
    setCustomElementLabel('');
  };

  const alignSelectedEquipment = (mode: 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom' | 'distribute-x' | 'distribute-y') => {
    const ids = selectedEqIds;
    if (ids.length < 2) return;
    setState(prev => {
      const selected = prev.equipments.filter(eq => ids.includes(eq.id));
      if (selected.length < 2) return prev;
      const boxes = selected.map(eq => {
        const size = getEffectiveEquipmentBoxPct(eq, prev.stageConfig.compactMode);
        return { eq, left: eq.x - size.widthPct / 2, right: eq.x + size.widthPct / 2, top: eq.y - size.heightPct / 2, bottom: eq.y + size.heightPct / 2, width: size.widthPct, height: size.heightPct };
      });
      const minLeft = Math.min(...boxes.map(b => b.left));
      const maxRight = Math.max(...boxes.map(b => b.right));
      const minTop = Math.min(...boxes.map(b => b.top));
      const maxBottom = Math.max(...boxes.map(b => b.bottom));
      const sortedX = [...boxes].sort((a, b) => a.eq.x - b.eq.x);
      const sortedY = [...boxes].sort((a, b) => a.eq.y - b.eq.y);
      const totalWidth = boxes.reduce((sum, b) => sum + b.width, 0);
      const totalHeight = boxes.reduce((sum, b) => sum + b.height, 0);
      const gapX = (maxRight - minLeft - totalWidth) / (boxes.length - 1);
      const gapY = (maxBottom - minTop - totalHeight) / (boxes.length - 1);
      const positions = new Map<string, { x: number; y: number }>();
      for (const b of boxes) {
        let x = b.eq.x;
        let y = b.eq.y;
        if (mode === 'left') x = minLeft + b.width / 2;
        if (mode === 'center') x = (minLeft + maxRight) / 2;
        if (mode === 'right') x = maxRight - b.width / 2;
        if (mode === 'top') y = minTop + b.height / 2;
        if (mode === 'middle') y = (minTop + maxBottom) / 2;
        if (mode === 'bottom') y = maxBottom - b.height / 2;
        positions.set(b.eq.id, { x, y });
      }
      if (mode === 'distribute-x') {
        let cursor = minLeft;
        for (const b of sortedX) {
          positions.set(b.eq.id, { x: cursor + b.width / 2, y: b.eq.y });
          cursor += b.width + gapX;
        }
      }
      if (mode === 'distribute-y') {
        let cursor = minTop;
        for (const b of sortedY) {
          positions.set(b.eq.id, { x: b.eq.x, y: cursor + b.height / 2 });
          cursor += b.height + gapY;
        }
      }
      const updatedEquipments = prev.equipments.map(eq => {
        const pos = positions.get(eq.id);
        return pos ? { ...eq, x: Math.max(2, Math.min(98, +pos.x.toFixed(2))), y: Math.max(2, Math.min(98, +pos.y.toFixed(2))), positioned: true } : eq;
      });
      let updatedConnections = prev.connections;
      for (const id of ids) {
        const movedEq = updatedEquipments.find(eq => eq.id === id);
        if (!movedEq) continue;
        updatedConnections = updatedConnections.map(conn =>
          conn.sourceEquipmentId === id || conn.destEquipmentId === id
            ? adjustWaypointsAfterEquipmentMove(conn, movedEq, updatedEquipments, prev.stageConfig.compactMode)
            : conn
        );
      }
      return { ...prev, equipments: updatedEquipments, connections: updatedConnections };
    });
  };

  return (
    <div className={`w-full h-full flex flex-col relative select-none ${theme === 'dark' ? 'bg-[#0b0d0e]' : 'bg-[#F2F1EE]'}`}>
      {/* Active Tool Floating Action Banner */}
      {activeTool === 'cable' && (
        <div className="absolute top-1.5 left-1/2 -translate-x-1/2 z-30 max-w-[94%] bg-[#14171a]/95 border border-[var(--nv-brand)] text-zinc-100 rounded-lg px-3 py-1 flex items-center gap-2.5 shadow-2xl backdrop-blur-md">
          <div className="w-2 h-2 rounded-full bg-[var(--nv-brand)] animate-ping shrink-0" />
          <span className="text-[11px] font-semibold truncate">
            {sourceEquipment
              ? `Origem: ${sourceEquipment.name}. Clique no equipamento de destino.`
              : 'Ferramenta Cabos: Clique na origem e depois no destino para conectar.'}
          </span>
          <button
            type="button"
            onClick={() => {
              setActiveTool('select');
              setConnectingSourceEqId(null);
            }}
            className="bg-[#1e2227] hover:bg-white/10 text-[11px] px-2 py-0.5 rounded-md text-zinc-200 ml-1 font-medium shrink-0 whitespace-nowrap"
          >
            {label('Voltar para Mover', 'Back to Select')}
          </button>
        </div>
      )}

      {activeTool === 'pan' && (
        <div className="absolute top-1.5 left-1/2 -translate-x-1/2 z-30 max-w-[94%] bg-[#14171a]/95 border border-amber-500 text-zinc-100 rounded-lg px-3 py-1 flex items-center gap-2.5 shadow-2xl backdrop-blur-md">
          <span className="text-[11px] font-semibold truncate">
            {label('Ferramenta Mão: Arraste qualquer área do mapa para deslocar a visualização.', 'Hand tool: Drag anywhere on the stage to pan the view.')}
          </span>
          <button
            type="button"
            onClick={() => setActiveTool('select')}
            className="bg-[#1e2227] hover:bg-white/10 text-[11px] px-2 py-0.5 rounded-md text-zinc-200 ml-1 font-medium shrink-0 whitespace-nowrap"
          >
            Voltar para Mover
          </button>
        </div>
      )}

      {activeTool === 'text' && (
        <div
          data-testid="text-tool-banner"
          className="absolute top-1.5 left-1/2 -translate-x-1/2 z-30 max-w-[94%] bg-[#14171a]/95 border border-[var(--nv-brand)] text-zinc-100 rounded-lg px-3 py-1 flex items-center gap-2.5 shadow-2xl backdrop-blur-md"
        >
          <span className="text-[11px] font-semibold truncate">
            {label('Ferramenta Texto: Clique em qualquer ponto do palco para inserir um texto livre.', 'Text tool: Click anywhere on the stage to add a free text annotation.')}
          </span>
          <button
            type="button"
            onClick={() => {
              setActiveTool('select');
              setPendingFreeTextInitial('');
            }}
            className="bg-[#1e2227] hover:bg-white/10 text-[11px] px-2 py-0.5 rounded-md text-zinc-200 ml-1 font-medium shrink-0 whitespace-nowrap"
          >
            Voltar para Mover
          </button>
        </div>
      )}

      {/* Cable status / warning toasts (bottom-right corner so they never obstruct stage labels) */}
      {cableStatusMessage && (
        <div
          role="status"
          className="absolute bottom-3 right-3 z-30 max-w-md bg-emerald-950/95 border border-emerald-500/60 text-emerald-200 rounded-xl px-4 py-2 flex items-center gap-2 text-xs shadow-xl"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
          <span>{cableStatusMessage}</span>
          <button
            type="button"
            aria-label={label("Fechar mensagem de conexão", "Close connection message")}
            onClick={() => setCableStatusMessage(null)}
            className="text-emerald-400 hover:text-white ml-2"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {cableWarningMessage && (
        <div
          role="alert"
          className="absolute bottom-3 right-3 z-30 max-w-md bg-amber-950/95 border border-amber-500 text-amber-200 rounded-xl px-4 py-2 flex items-center gap-2 text-xs shadow-xl"
        >
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
          <span>{cableWarningMessage}</span>
          <button
            type="button"
            aria-label={label("Fechar alerta de conexão", "Close connection alert")}
            onClick={() => setCableWarningMessage(null)}
            className="text-amber-400 hover:text-white ml-2"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Unobstructed Central Canvas */}
      <div className="w-full flex-1 min-h-0 relative overflow-hidden flex flex-col">
        {selectedEqIds.length > 1 && (
          <div data-testid="multi-equipment-toolbar" className="absolute top-2 left-1/2 -translate-x-1/2 z-40 flex flex-wrap items-center justify-center gap-1 rounded-xl border border-white/10 bg-[#15191d]/95 px-2 py-1.5 shadow-xl backdrop-blur">
            <span className="px-1.5 text-[10px] text-zinc-400">{selectedEqIds.length} {label('itens', 'items')}</span>
            {([
              ['left', 'Esq.'], ['center', 'Centro H'], ['right', 'Dir.'],
              ['top', 'Topo'], ['middle', 'Centro V'], ['bottom', 'Base'],
              ['distribute-x', 'Distribuir H'], ['distribute-y', 'Distribuir V'],
            ] as const).map(([mode, label]) => (
              <button key={mode} type="button" onClick={() => alignSelectedEquipment(mode)} title={label} className="rounded-md border border-white/10 bg-[#242a30] px-2 py-1 text-[10px] text-zinc-200 hover:bg-[#343c44]">
                {label}
              </button>
            ))}
            <button type="button" onClick={() => { setSelectedEqIds([]); setSelectedEqId(null); }} title={label("Limpar seleção múltipla", "Clear multi-selection")} className="rounded-md p-1 text-zinc-400 hover:text-white"><X className="h-3.5 w-3.5" /></button>
          </div>
        )}
        <StageCanvasView
          equipments={state.equipments}
          connections={state.connections}
          connectionStyles={state.connectionStyles}
          stageConfig={state.stageConfig}
          theme={theme}
          language={language}
          showEquipmentBoxes={showEquipmentBoxes}
          showMapText={showMapText}
          showMapConnections={showMapConnections}
          stageElements={stageElements}
          interactive
          activeTool={activeTool}
          zoom={zoom}
          panOffset={panOffset}
          onZoomChange={setZoom}
          onPanChange={setPanOffset}
          selectedEqId={selectedEqId}
          selectedEqIds={selectedEqIds}
          selectionRect={selectionRect}
          selectedConnectionId={selectedConnId}
          selectedAreaId={selectedAreaId}
          selectedLabelId={selectedLabelId}
          selectedElementId={selectedElementId}
          editingTextElementId={editingTextElementId}
          connectingSourceEqId={connectingSourceEqId}
          connectingPointA={draggingPortSource}
          onPortPointerDown={handlePortPointerDown}
          onPortPointerUp={handlePortPointerUp}
          stageRef={stageRef}
          onStageClick={pctPos => {
            if (didDragRef.current) {
              didDragRef.current = false;
              return;
            }
            if (editingTextElementId) {
              setEditingTextElementId(null);
            }
            if (activeTool === 'text' && pctPos) {
              const newElem = createFreeTextElement({
                xPct: pctPos.x,
                yPct: pctPos.y,
                text: pendingFreeTextInitial || undefined,
              });
              setState(prev => ({
                ...prev,
                stageElements: [...(prev.stageElements || []), newElem],
              }));
              setSelectedElementId(newElem.id);
              setSelectedEqId(null);
            setSelectedEqIds([]);
              setSelectedConnId(null);
              setIsConnEditorOpen(false);
              setConfirmDeleteConn(false);
              setSelectedAreaId(null);
              setSelectedLabelId(null);
              setPendingFreeTextInitial('');
              setEditingTextElementId(newElem.id);
              setActiveTool('select');
              return;
            }
            setSelectedEqId(null);
            setSelectedEqIds([]);
            setSelectedConnId(null);
            setIsConnEditorOpen(false);
            setConfirmDeleteConn(false);
            setSelectedAreaId(null);
            setSelectedLabelId(null);
            setSelectedElementId(null);
            if (activeTool === 'cable') {
              setConnectingSourceEqId(null);
            }
          }}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onBlankPointerDown={handleBlankPointerDown}
          onEquipmentPointerDown={handlePointerDown}
          onEquipmentResizePointerDown={handleEquipmentResizePointerDown}
          onEquipmentClick={(eqId, e) => { if (!e.shiftKey) handleEquipmentClick(eqId); }}
          onAreaPointerDown={handleAreaPointerDown}
          onAreaResizePointerDown={handleAreaResizePointerDown}
          onAreaClick={areaId => {
            setSelectedAreaId(areaId);
            setSelectedEqId(null);
            setSelectedEqIds([]);
            setSelectedConnId(null);
            setIsConnEditorOpen(false);
            setSelectedLabelId(null);
            setSelectedElementId(null);
          }}
          onStageLabelPointerDown={handleLabelPointerDown}
          onStageLabelClick={labelId => {
            setSelectedLabelId(labelId);
            setSelectedEqId(null);
            setSelectedEqIds([]);
            setSelectedConnId(null);
            setIsConnEditorOpen(false);
            setSelectedAreaId(null);
            setSelectedElementId(null);
          }}
          onStageElementPointerDown={handleElementPointerDown}
          onStageElementResizePointerDown={handleElementResizePointerDown}
          onStageElementClick={elemId => {
            setSelectedElementId(elemId);
            setSelectedEqId(null);
            setSelectedEqIds([]);
            setSelectedConnId(null);
            setIsConnEditorOpen(false);
            setSelectedAreaId(null);
            setSelectedLabelId(null);
          }}
          onStageElementDoubleClick={elemId => {
            setSelectedElementId(elemId);
            setSelectedEqId(null);
            setSelectedEqIds([]);
            setSelectedConnId(null);
            setIsConnEditorOpen(false);
            setSelectedAreaId(null);
            setSelectedLabelId(null);
            setEditingTextElementId(elemId);
          }}
          onTextElementChange={(elemId, nextText) => {
            setState(prev => ({
              ...prev,
              stageElements: (prev.stageElements || []).map(el =>
                el.id === elemId ? { ...el, label: nextText } : el
              ),
            }));
          }}
          onTextElementFinishEdit={() => setEditingTextElementId(null)}
          onConnectionClick={connId => {
            const conn = state.connections.find(c => c.id === connId);
            if (conn) {
              const sEq = state.equipments.find(e => e.id === conn.sourceEquipmentId);
              const dEq = state.equipments.find(e => e.id === conn.destEquipmentId);
              if (sEq && dEq) {
                setContextualAnchor({ xPct: (sEq.x + dEq.x) / 2, yPct: (sEq.y + dEq.y) / 2 });
              }
            }
            setSelectedConnId(connId);
            setIsConnEditorOpen(false);
            setConfirmDeleteConn(false);
            setSelectedEqId(null);
            setSelectedEqIds([]);
            setSelectedAreaId(null);
            setSelectedLabelId(null);
            setSelectedElementId(null);
          }}
          onWaypointPointerDown={handleWaypointPointerDown}
          onSegmentAddWaypoint={handleSegmentAddWaypoint}
        />

        {/* Non-blocking 3-way Start Chooser when canvas is empty */}
        {state.equipments.length === 0 &&
          stageElements.length === 0 &&
          !dismissedEmptyChooser && (
            <div
              data-testid="empty-start-chooser"
              className="absolute inset-0 z-20 flex items-center justify-center p-4 pointer-events-none"
            >
              <div className="pointer-events-auto max-h-[calc(100%_-_8rem)] overflow-y-auto overscroll-contain bg-[#121417]/95 border border-white/12 rounded-2xl shadow-2xl max-w-2xl w-full p-5 sm:p-6 space-y-4 backdrop-blur-md">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-widest text-[var(--nv-brand-text)]">
                      {language === 'en' ? 'NEW STAGE PROJECT' : 'NOVO PROJETO DE PALCO'}
                    </p>
                    <h3 className="text-base sm:text-lg font-bold text-[var(--nv-text)] mt-0.5">
                      {label('Escolha como começar seu rider técnico', 'Choose how to start your technical rider')}
                    </h3>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      {label('Carregue uma formação pronta editável, comece com o palco livre ou importe seu próprio arquivo.', 'Load an editable lineup, start with a blank stage, or import your own file.')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDismissedEmptyChooser(true)}
                    aria-label={label("Fechar opções iniciais", "Close start options")}
                    className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 transition"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <button
                    type="button"
                    data-testid="start-choice-templates"
                    onClick={() => onOpenTemplates?.()}
                    className="text-left p-4 rounded-xl bg-[var(--nv-brand-soft)]/70 hover:bg-[var(--nv-surface-3)] border border-[var(--nv-brand)]/50 transition space-y-2 group"
                  >
                    <div className="w-9 h-9 rounded-lg bg-[var(--nv-brand)] text-white flex items-center justify-center">
                      <LayoutTemplate className="w-4.5 h-4.5" aria-hidden="true" />
                    </div>
                    <div className="text-sm font-bold text-[var(--nv-brand-text)]">{label('Biblioteca de modelos', 'Template library')} </div>
                    <p className="text-[11px] text-zinc-300 leading-relaxed">
                      20 formações prontas (solo, rock, eletrônica e mais) ou seus modelos salvos.
                    </p>
                  </button>

                  <button
                    type="button"
                    data-testid="start-choice-scratch"
                    onClick={() => setDismissedEmptyChooser(true)}
                    className="text-left p-4 rounded-xl bg-[#181b1f] hover:bg-[#20242a] border border-white/10 hover:border-white/25 transition space-y-2"
                  >
                    <div className="w-9 h-9 rounded-lg bg-[#232830] text-zinc-100 flex items-center justify-center">
                      <FilePlus2 className="w-4.5 h-4.5" aria-hidden="true" />
                    </div>
                    <div className="text-sm font-bold text-[var(--nv-text)]">{label('Começar do zero', 'Start from scratch')} </div>
                    <p className="text-[11px] text-zinc-400 leading-relaxed">
                      {label('Palco em branco para adicionar instrumentos, tomadas e cabos manualmente.', 'Start with a blank stage and add instruments, outlets and cables manually.')}
                    </p>
                  </button>

                  <button
                    type="button"
                    data-testid="start-choice-import"
                    onClick={() => onTriggerImportJson?.()}
                    className="text-left p-4 rounded-xl bg-[#181b1f] hover:bg-[#20242a] border border-white/10 hover:border-white/25 transition space-y-2"
                  >
                    <div className="w-9 h-9 rounded-lg bg-[#232830] text-sky-400 flex items-center justify-center">
                      <Upload className="w-4.5 h-4.5" aria-hidden="true" />
                    </div>
                    <div className="text-sm font-bold text-[var(--nv-text)]">{label('Importar meu modelo', 'Import my template')} </div>
                    <p className="text-[11px] text-zinc-400 leading-relaxed">
                      {label('Abra um rider ou modelo JSON salvo anteriormente no seu computador.', 'Open a rider or JSON template previously saved on your computer.')}
                    </p>
                  </button>
                </div>
              </div>
            </div>
          )}

        {/* Visible Viewport Zoom & Reset Controls */}
        <div
          data-testid="canvas-zoom-controls"
          className="absolute left-3 bottom-3 z-20 flex items-center gap-1 bg-[#14171a]/95 border border-white/10 rounded-xl px-2 py-1 shadow-xl backdrop-blur-sm"
        >
          <button
            type="button"
            onClick={() => setZoom(z => Math.max(0.5, +(z - 0.1).toFixed(2)))}
            aria-label={label('Reduzir zoom do mapa', 'Zoom out of stage map')}
            title={label('Reduzir zoom', 'Zoom out')}
            className="p-1.5 rounded-lg text-zinc-300 hover:text-white hover:bg-white/10 transition"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="text-[11px] font-mono font-semibold text-zinc-200 min-w-[42px] text-center tabular-nums">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom(z => Math.min(2.2, +(z + 0.1).toFixed(2)))}
            aria-label={label('Aumentar zoom do mapa', 'Zoom in on stage map')}
            title={label('Aumentar zoom', 'Zoom in')}
            className="p-1.5 rounded-lg text-zinc-300 hover:text-white hover:bg-white/10 transition"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <div className="w-px h-4 bg-white/10 mx-0.5" />
          <button
            type="button"
            data-testid="canvas-reset-view"
            onClick={() => {
              setZoom(1);
              setPanOffset({ x: 0, y: 0 });
            }}
            className="px-2 py-1 rounded-lg text-[11px] font-medium text-[var(--nv-brand-text)] hover:text-white hover:bg-white/10 transition flex items-center gap-1"
            title={label('Ajustar zoom e centralizar palco', 'Fit zoom and center stage')}
          >
            <Maximize2 className="w-3 h-3" />
            <span>{label('Ajustar', 'Fit')} </span>
          </button>
          <label className="flex items-center gap-1.5 px-2 py-1 text-[10px] text-zinc-300 cursor-pointer" title={label("Mostrar ou ocultar textos e rótulos do mapa", "Show or hide map text and labels")}>
            <input type="checkbox" checked={showMapText} onChange={e => setShowMapText(e.target.checked)} className="accent-[#C94B45]" />
            <span>{label('Textos', 'Labels')} </span>
          </label>
          <label className="flex items-center gap-1.5 px-2 py-1 text-[10px] text-zinc-300 cursor-pointer" title={label('Mostrar ou ocultar os cabos no mapa', 'Show or hide cables on the map')}>
            <input type="checkbox" checked={showMapConnections} onChange={e => setShowMapConnections(e.target.checked)} className="accent-[#C94B45]" />
            <span>{label('Conexões', 'Connections')} </span>
          </label>
        </div>

        {/* Compact pill when right inspector is collapsed & item is selected */}
        {isRightBarCollapsed && (selectedEquipment || selectedElement || selectedLabel || selectedArea) && (
          <button
            type="button"
            onClick={onOpenRightPanel}
            className="absolute right-12 top-11 z-30 bg-[#14171a]/95 hover:bg-[#1c2026] border border-[var(--nv-brand)]/50 text-zinc-100 rounded-lg px-3 py-1.5 text-xs font-medium flex items-center gap-1.5 shadow-xl"
          >
            <PanelRightOpen className="w-3.5 h-3.5 text-[var(--nv-brand-text)]" />
            <span>
              {selectedEquipment?.name ||
                selectedArea?.label ||
                selectedElement?.label ||
                selectedLabel?.text ||
                'Selecionado'}{' '}
              · Abrir Inspetor
            </span>
          </button>
        )}

        {/* Contextual Selection Bar when a cable is selected (shows {label('Editar conexão', 'Edit connection')}) */}
        {selectedConnection && (
          <div
            data-testid="selected-connection-bar"
            className="absolute top-10 left-1/2 -translate-x-1/2 z-30 bg-[#14171a]/95 border border-[var(--nv-brand)]/60 text-zinc-100 rounded-xl px-3 py-1.5 flex items-center gap-2.5 shadow-2xl backdrop-blur-md max-w-[92%]"
          >
            <span className="text-[11px] font-medium text-zinc-200 truncate">
              {state.equipments.find(e => e.id === selectedConnection.sourceEquipmentId)?.name || 'Origem'} →{' '}
              {state.equipments.find(e => e.id === selectedConnection.destEquipmentId)?.name || 'Destino'}
            </span>
            <button
              type="button"
              data-testid="edit-connection-button"
              onClick={() => openConnectionEditor(selectedConnection)}
              className="bg-[var(--nv-brand)] hover:bg-[var(--nv-brand-hover)] text-white text-[11px] font-semibold px-2.5 py-1 rounded-lg flex items-center gap-1.5 transition shrink-0 whitespace-nowrap"
            >
              <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{label('Editar conexão', 'Edit connection')} </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedConnId(null);
                setIsConnEditorOpen(false);
                setConfirmDeleteConn(false);
              }}
              aria-label={label("Limpar seleção da conexão", "Clear connection selection")}
              className="text-zinc-400 hover:text-white p-0.5 rounded"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Contextual Floating Stage Popup: Edit Selected/Created Connection (Validated & Non-Blocking) */}
        {selectedConnection && isConnEditorOpen && (() => {
          const srcEq = state.equipments.find(e => e.id === draftSrcEqId);
          const dstEq = state.equipments.find(e => e.id === draftDstEqId);
          const srcPorts = srcEq ? ensureEquipmentDefaultPorts(srcEq) : [];
          const dstPorts = dstEq ? ensureEquipmentDefaultPorts(dstEq) : [];
          const srcPort = srcPorts.find(p => p.id === draftSrcPortId);
          const dstPort = dstPorts.find(p => p.id === draftDstPortId);
          const validation = validateConnectionEdit(srcEq, srcPort, dstEq, dstPort, {
            signalType: draftSignalType,
            category: draftCategory,
            cableType: draftCableType,
            existingConnections: state.connections,
            editingConnectionId: selectedConnection.id,
          });
          const placeLeft = contextualAnchor ? contextualAnchor.xPct > 58 : false;

          const handleDraftSourceEqChange = (newSrcEqId: string) => {
            setDraftSrcEqId(newSrcEqId);
            const nextSrc = state.equipments.find(e => e.id === newSrcEqId);
            if (!nextSrc) {
              setDraftSrcPortId('');
              return;
            }
            const nextPorts = ensureEquipmentDefaultPorts(nextSrc);
            const bestOut =
              nextPorts.find(p => p.direction === 'output' || p.direction === 'bidirectional') ||
              nextPorts[0];
            setDraftSrcPortId(bestOut?.id || '');
            if (bestOut && dstPort) {
              const nextCompat = evaluateConnectionCompatibility(bestOut, dstPort);
              setDraftSignalType(nextCompat.suggestedSignalType);
              setDraftCategory(nextCompat.suggestedCategory);
              if (nextCompat.suggestedCables[0]) setDraftCableType(nextCompat.suggestedCables[0]);
            }
          };

          const handleDraftDestEqChange = (newDstEqId: string) => {
            setDraftDstEqId(newDstEqId);
            const nextDst = state.equipments.find(e => e.id === newDstEqId);
            if (!nextDst) {
              setDraftDstPortId('');
              return;
            }
            const nextPorts = ensureEquipmentDefaultPorts(nextDst);
            const bestIn =
              nextPorts.find(p => p.direction === 'input' || p.direction === 'bidirectional') ||
              nextPorts[0];
            setDraftDstPortId(bestIn?.id || '');
            if (srcPort && bestIn) {
              const nextCompat = evaluateConnectionCompatibility(srcPort, bestIn);
              setDraftSignalType(nextCompat.suggestedSignalType);
              setDraftCategory(nextCompat.suggestedCategory);
              if (nextCompat.suggestedCables[0]) setDraftCableType(nextCompat.suggestedCables[0]);
            }
          };

          const handleSaveEditedConnection = (e: React.FormEvent) => {
            e.preventDefault();
            if (!validation.valid || !srcEq || !dstEq || !srcPort || !dstPort) return;
            const ensuredSrcPorts = ensureEquipmentDefaultPorts(srcEq);
            const ensuredDstPorts = ensureEquipmentDefaultPorts(dstEq);

            setState(prev => ({
              ...prev,
              equipments: prev.equipments.map(eq => {
                if (eq.id === srcEq.id && (!eq.ports || eq.ports.length === 0)) {
                  return { ...eq, ports: ensuredSrcPorts };
                }
                if (eq.id === dstEq.id && (!eq.ports || eq.ports.length === 0)) {
                  return { ...eq, ports: ensuredDstPorts };
                }
                return eq;
              }),
              connections: prev.connections.map(c =>
                c.id === selectedConnection.id
                  ? {
                      ...c,
                      label: `${srcEq.name.split(' ')[0]} → ${dstEq.name.split(' ')[0]}`,
                      sourceEquipmentId: srcEq.id,
                      sourcePortId: srcPort.id,
                      destEquipmentId: dstEq.id,
                      destPortId: dstPort.id,
                      signalType: draftSignalType,
                      category: draftCategory,
                      cableType: draftCableType.trim() || validation.compatibility.suggestedCables[0] || 'Cabo não especificado',
                      length: draftLength.trim(),
                      notes: draftNotes.trim(),
                    }
                  : c
              ),
            }));
            setIsConnEditorOpen(false);
            setConfirmDeleteConn(false);
            setCableStatusMessage(label(`Conexão atualizada: ${srcEq.name} → ${dstEq.name}`, `Connection updated: ${srcEq.name} → ${dstEq.name}`));
          };

          return (
            <form
              onSubmit={handleSaveEditedConnection}
              role="dialog"
              aria-label={label('Editar conexão', 'Edit connection')}
              data-testid="contextual-connection-popup"
              className={`absolute top-20 z-30 w-80 sm:w-[350px] bg-[#14171a] rounded-xl border border-white/15 shadow-2xl p-4 text-zinc-100 space-y-2.5 max-h-[78%] overflow-y-auto ${
                placeLeft ? 'left-4' : 'right-4'
              }`}
            >
              <div className="flex items-center justify-between border-b border-white/10 pb-2">
                <div className="min-w-0">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--nv-brand-text)] block">
                    {label('Editar conexão', 'Edit connection')}
                  </span>
                  <h4 className="font-bold text-xs text-white truncate">
                    {srcEq?.name || 'Origem'} → {dstEq?.name || 'Destino'}
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIsConnEditorOpen(false);
                    setConfirmDeleteConn(false);
                  }}
                  aria-label={label("Fechar edição de conexão", "Close connection editor")}
                  className="text-zinc-400 hover:text-white p-1 rounded-lg hover:bg-white/10"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Equipment selectors */}
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div>
                  <label htmlFor="editConnSrcEq" className="block font-semibold text-zinc-300 mb-0.5">
                    {label('Equipamento origem', 'Source equipment')}
                  </label>
                  <select
                    id="editConnSrcEq"
                    value={draftSrcEqId}
                    onChange={e => handleDraftSourceEqChange(e.target.value)}
                    className="w-full px-2 py-1.5 border border-white/15 rounded-lg bg-[#1b1f24] text-zinc-100 text-[11px]"
                  >
                    {state.equipments.map(eq => (
                      <option key={eq.id} value={eq.id}>
                        {eq.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="editConnDstEq" className="block font-semibold text-zinc-300 mb-0.5">
                    {label('Equipamento destino', 'Destination equipment')}
                  </label>
                  <select
                    id="editConnDstEq"
                    value={draftDstEqId}
                    onChange={e => handleDraftDestEqChange(e.target.value)}
                    className="w-full px-2 py-1.5 border border-white/15 rounded-lg bg-[#1b1f24] text-zinc-100 text-[11px]"
                  >
                    {state.equipments.map(eq => (
                      <option key={eq.id} value={eq.id}>
                        {eq.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Port selectors */}
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div>
                  <label htmlFor="editConnSrcPort" className="block font-semibold text-zinc-300 mb-0.5">
                    {label('Porta de saída', 'Output port')}
                  </label>
                  <select
                    id="editConnSrcPort"
                    aria-label={label('Porta de origem', 'Source port')}
                    value={draftSrcPortId}
                    onChange={e => setDraftSrcPortId(e.target.value)}
                    className="w-full px-2 py-1.5 border border-white/15 rounded-lg bg-[#1b1f24] text-zinc-100 text-[11px]"
                  >
                    {srcPorts.map(p => {
                      const occ =
                        srcEq && p.signalType === 'power'
                          ? isPowerPortOccupied(srcEq.id, p.id, state.connections, selectedConnection.id)
                          : undefined;
                      return (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.direction === 'output' ? label('Saída', 'Output') : p.direction === 'input' ? label('Entrada', 'Input') : 'I/O'} · {p.connectorType}
                          {p.signalType === 'power' ? (occ ? (language === 'en' ? ' · Occupied' : ' · Ocupada') : (language === 'en' ? ' · Available' : ' · Livre')) : ''})
                        </option>
                      );
                    })}
                  </select>
                </div>
                <div>
                  <label htmlFor="editConnDstPort" className="block font-semibold text-zinc-300 mb-0.5">
                    {label('Porta de entrada', 'Input port')}
                  </label>
                  <select
                    id="editConnDstPort"
                    aria-label={label('Porta de destino', 'Destination port')}
                    value={draftDstPortId}
                    onChange={e => setDraftDstPortId(e.target.value)}
                    className="w-full px-2 py-1.5 border border-white/15 rounded-lg bg-[#1b1f24] text-zinc-100 text-[11px]"
                  >
                    {dstPorts.map(p => {
                      const occ =
                        dstEq && p.signalType === 'power'
                          ? isPowerPortOccupied(dstEq.id, p.id, state.connections, selectedConnection.id)
                          : undefined;
                      return (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.direction === 'output' ? 'Saída' : p.direction === 'input' ? 'Entrada' : 'I/O'} · {p.connectorType}
                          {p.signalType === 'power' ? (occ ? ' · Ocupada' : ' · Livre') : ''})
                        </option>
                      );
                    })}
                  </select>
                </div>
              </div>

              {/* Validation Feedback */}
              {!validation.valid ? (
                <div
                  role="alert"
                  data-testid="connection-edit-error"
                  className="p-2.5 rounded-lg border bg-rose-950/70 border-rose-500/40 text-rose-200 text-[11px] leading-snug flex items-start gap-1.5"
                >
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{validation.reason}</span>
                </div>
              ) : validation.compatibility.status === 'unconfirmed' ? (
                <div
                  role="status"
                  data-testid="connection-edit-unconfirmed"
                  className="p-2.5 rounded-lg border bg-amber-950/70 border-amber-500/40 text-amber-200 text-[11px] leading-snug flex items-start gap-1.5"
                >
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <span>{validation.reason}</span>
                </div>
              ) : (
                <div
                  data-testid="connection-edit-compatible"
                  className="p-2 rounded-lg border bg-emerald-950/60 border-emerald-500/35 text-emerald-200 text-[11px] leading-snug"
                >
                  {validation.reason}
                </div>
              )}

              {/* Signal/Connector type + Category */}
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div>
                  <label htmlFor="editConnSignal" className="block font-semibold text-zinc-300 mb-0.5">
                    {label('Tipo de sinal / conector', 'Signal / connector type')}
                  </label>
                  <select
                    id="editConnSignal"
                    value={draftSignalType}
                    onChange={e => {
                      const nextSig = e.target.value as SignalType;
                      setDraftSignalType(nextSig);
                      setDraftCategory(inferConnectionCategory(nextSig));
                    }}
                    className="w-full px-2 py-1.5 border border-white/15 rounded-lg bg-[#1b1f24] text-zinc-100 text-[11px]"
                  >
                    <option value="instrument">{label('Instrumento (P10)', 'Instrument (1/4 in)')} </option>
                    <option value="line">{label('Linha (P10 / XLR)', 'Line (1/4 in / XLR)')} </option>
                    <option value="audio">{label('Áudio Geral', 'General audio')} </option>
                    <option value="mic">{label('Microfone (XLR)', 'Microphone (XLR)')} </option>
                    <option value="midi">MIDI</option>
                    <option value="usb">{label('USB / Dados', 'USB / Data')} </option>
                    <option value="digital">Digital</option>
                    <option value="power">{label('Energia (AC)', 'Power (AC)')} </option>
                    <option value="video">{label('Vídeo', 'Video')} </option>
                    <option value="other">{label("Outro", "Other")}</option>
                    <option value="nao_especificado">{label('Não especificado', 'Unspecified')} </option>
                  </select>
                </div>
                <div>
                  <label htmlFor="ctxCategory" className="block font-semibold text-zinc-300 mb-0.5">
                    {label('Categoria no mapa', 'Map category')}
                  </label>
                  <select
                    id="ctxCategory"
                    value={draftCategory}
                    onChange={e => setDraftCategory(e.target.value as ConnectionCategory)}
                    className="w-full px-2 py-1.5 border border-white/15 rounded-lg bg-[#1b1f24] text-zinc-100 text-[11px]"
                  >
                    {state.connectionStyles.map(s => (
                      <option key={s.category} value={s.category}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Cable type + quick suggestions */}
              <div className="space-y-1">
                <label htmlFor="ctxCableType" className="block text-[11px] font-semibold text-zinc-300">
                  {label('Tipo de cabo', 'Cable type')}
                </label>
                <input
                  id="ctxCableType"
                  type="text"
                  value={draftCableType}
                  onChange={e => setDraftCableType(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-[#1b1f24] border border-white/15 rounded-lg text-xs text-white"
                />
                {validation.compatibility.suggestedCables.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {validation.compatibility.suggestedCables.slice(0, 2).map((sug, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setDraftCableType(sug)}
                        className="text-[10px] px-2 py-0.5 rounded border border-emerald-500/35 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20 truncate max-w-full"
                      >
                        {sug}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Length & Notes */}
              <div className="grid grid-cols-3 gap-2 text-[11px]">
                <div>
                  <label htmlFor="ctxLength" className="block font-semibold text-zinc-300 mb-0.5">
                    {label('Comprimento', 'Length')}
                  </label>
                  <input
                    id="ctxLength"
                    type="text"
                    value={draftLength}
                    onChange={e => setDraftLength(e.target.value)}
                    placeholder={label('Ex.: 5m', 'E.g. 5 m')}
                    className="w-full px-2 py-1.5 bg-[#1b1f24] border border-white/15 rounded-lg text-[11px] text-white"
                  />
                </div>
                <div className="col-span-2">
                  <label htmlFor="ctxNotes" className="block font-semibold text-zinc-300 mb-0.5">
                    {label('Observações', 'Notes')}
                  </label>
                  <input
                    id="ctxNotes"
                    type="text"
                    value={draftNotes}
                    onChange={e => setDraftNotes(e.target.value)}
                    placeholder={label('Ex.: Via Direct Box / Ch 1', 'E.g. Via Direct Box / Ch 1')}
                    className="w-full px-2 py-1.5 bg-[#1b1f24] border border-white/15 rounded-lg text-[11px] text-white"
                  />
                </div>
              </div>

              {/* Actions: Separated Protected Delete vs Save */}
              <div className="pt-2.5 border-t border-white/10 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsConnEditorOpen(false);
                      setConfirmDeleteConn(false);
                    }}
                    className="py-1.5 px-3 border border-white/15 hover:bg-white/10 text-zinc-200 rounded-lg text-[11px] font-medium"
                  >
                    {label('Cancelar', 'Cancel')}
                  </button>
                  <button
                    type="submit"
                    disabled={!validation.valid}
                    className="py-1.5 px-3.5 bg-[var(--nv-brand)] hover:bg-[var(--nv-brand-hover)] disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-lg text-[11px] font-semibold"
                  >
                    {label('Salvar alterações', 'Save changes')}
                  </button>
                </div>

                <div className="pt-2 border-t border-dashed border-rose-500/30 flex items-center justify-between gap-2">
                  {!confirmDeleteConn ? (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteConn(true)}
                      className="text-[11px] font-medium text-rose-400 hover:text-rose-300 flex items-center gap-1 py-1 px-2 rounded hover:bg-rose-500/10"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{label('Excluir conexão', 'Delete connection')} </span>
                    </button>
                  ) : (
                    <div className="w-full flex items-center justify-between gap-2 bg-rose-950/60 border border-rose-500/40 rounded-lg p-1.5">
                      <span className="text-[10px] font-semibold text-rose-200">
                        {label('Confirmar exclusão?', 'Confirm deletion?')}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteConn(false)}
                          className="px-2 py-1 rounded text-[10px] bg-[#1b1f24] border border-white/10 text-zinc-200"
                        >
                          Não
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteSelectedConnection(selectedConnection.id)}
                          className="px-2 py-1 rounded text-[10px] bg-rose-600 hover:bg-rose-500 text-white font-semibold"
                        >
                          {label('Sim, excluir', 'Yes, delete')}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </form>
          );
        })()}
      </div>

      {/* Popup: Multiple Compatible Port Choice Modal */}
      {pendingConnectionChoice && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4"
        >
          <div className="bg-[#14171a] rounded-2xl border border-white/15 shadow-2xl p-5 max-w-md w-full text-zinc-100 space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
              <div>
                <h4 className="font-bold text-sm text-white">
                  Conectar {pendingConnectionChoice.eqA.name} → {pendingConnectionChoice.eqB.name}
                </h4>
                <p className="text-xs text-zinc-400">
                  {pendingConnectionChoice.candidates.length} portas compatíveis encontradas. Escolha a desejada:
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPendingConnectionChoice(null)}
                aria-label={label("Fechar seleção de portas", "Close port selection")}
                className="p-1 hover:bg-white/10 rounded-lg text-zinc-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2 max-h-60 overflow-y-auto">
              {pendingConnectionChoice.candidates.map((cand, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleCreateConnectionFromCandidate(cand)}
                  className="w-full text-left p-3 rounded-xl bg-[#191d22] border border-white/10 hover:border-[var(--nv-brand)] hover:bg-[var(--nv-brand-soft)] transition group flex flex-col gap-1 min-h-[44px]"
                >
                  <div className="flex items-center justify-between text-xs font-semibold text-white">
                    <span>{cand.sourcePort.name} ({cand.sourcePort.connectorType})</span>
                    <span className="text-[var(--nv-brand-text)] group-hover:translate-x-1 transition-transform">→</span>
                    <span>{cand.destPort.name} ({cand.destPort.connectorType})</span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-zinc-400">
                    <span>{label('Cabo:', 'Cable:')} {cand.compatibility.suggestedCables[0] || label('Padrão', 'Default')}</span>
                    <span className="font-mono text-[10px] bg-white/10 px-1.5 py-0.5 rounded text-zinc-200">
                      {cand.compatibility.suggestedSignalType}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Quick Add Equipment Modal */}
      {isQuickAddOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={label('Adicionar equipamento ao palco', 'Add equipment to stage')}
          data-testid="quickadd-equipment-dialog"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4"
        >
          <div className="bg-[#14171a] rounded-2xl border border-white/15 shadow-2xl p-5 sm:p-6 max-w-3xl w-full text-zinc-100 space-y-4 max-h-[88vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
              <h4 className="font-bold text-sm text-white">{label('Adicionar equipamento ao palco', 'Add equipment to stage')} </h4>
              <button
                type="button"
                onClick={() => setIsQuickAddOpen(false)}
                aria-label={label('Fechar modal de equipamento', 'Close equipment dialog')}
                className="p-1 hover:bg-white/10 rounded-lg text-zinc-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleQuickAddSubmit} className="space-y-3.5 text-xs">
              <div>
                <label htmlFor="qaName" className="block font-semibold text-zinc-300 mb-1">
                  {label('Nome do equipamento *', 'Equipment name *')}
                </label>
                <input
                  id="qaName"
                  type="text"
                  required
                  value={quickAddName}
                  onChange={e => {
                    const val = e.target.value;
                    const nextSym = inferDefaultSymbol(val, quickAddCat);
                    setQuickAddName(val);
                    setQuickAddSymbol(nextSym);
                    setQuickAddRequiresPower(inferDefaultRequiresPower(nextSym, val, quickAddCat));
                  }}
                  placeholder={label("Ex.: Guitarra, Bateria, Amplificador, Tomada C...", "E.g. Guitar, Drums, Amplifier, Outlet C...")}
                  className="w-full px-3 py-2 bg-[#1b1f24] border border-white/15 focus:border-[var(--nv-brand)] rounded-lg text-sm text-white focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="qaOwner" className="block font-semibold text-zinc-300 mb-1">
                    {label('Responsável', 'Owner')}
                  </label>
                  <select
                    id="qaOwner"
                    value={quickAddOwner}
                    onChange={e => setQuickAddOwner(e.target.value as 'artista' | 'casa')}
                    className="w-full px-2.5 py-2 bg-[#1b1f24] border border-white/15 rounded-lg text-zinc-100"
                  >
                    <option value="artista">{label('Artista / Banda', 'Artist / Band')} </option>
                    <option value="casa">{label('Fornecido pela casa', 'Provided by venue')} </option>
                  </select>
                </div>

                <div>
                  <label htmlFor="qaCat" className="block font-semibold text-zinc-300 mb-1">
                    Categoria
                  </label>
                  <select
                    id="qaCat"
                    value={quickAddCat}
                    onChange={e => {
                      const nextCat = e.target.value;
                      setQuickAddCat(nextCat);
                      if (nextCat === 'energia') {
                        setQuickAddSymbol('power');
                        setQuickAddRequiresPower(false);
                        if (!quickAddName.trim()) {
                          setQuickAddName(suggestNextPowerOutletName(state.equipments));
                        }
                        setQuickAddOwner('casa');
                      }
                    }}
                    className="w-full px-2.5 py-2 bg-[#1b1f24] border border-white/15 rounded-lg text-zinc-100"
                  >
                    {state.categories.map(c => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="qaSymbol" className="block font-semibold text-zinc-300 mb-1">
                  {label('Símbolo visual', 'Visual symbol')}
                </label>
                <select
                  id="qaSymbol"
                  value={quickAddSymbol}
                  onChange={e => {
                    const nextSym = e.target.value as EquipmentSymbol;
                    setQuickAddSymbol(nextSym);
                    setQuickAddRequiresPower(inferDefaultRequiresPower(nextSym, quickAddName, quickAddCat));
                    if (nextSym === 'power') {
                      setQuickAddCat('energia');
                      setQuickAddOwner('casa');
                      if (!quickAddName.trim()) {
                        setQuickAddName(suggestNextPowerOutletName(state.equipments));
                      }
                    }
                  }}
                  className="w-full px-2.5 py-2 bg-[#1b1f24] border border-white/15 rounded-lg text-zinc-100"
                >
                  {SYMBOL_OPTIONS.map(s => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Power Outlet Configuration */}
              {quickAddSymbol === 'power' && (
                <div
                  data-testid="quickadd-power-outlet-config"
                  className="p-3 rounded-xl bg-[#181c20] border border-amber-500/35 space-y-2"
                >
                  <span className="block font-semibold text-amber-300">
                    {label('Ponto de energia elétrica (Tomada / Régua AC)', 'Power outlet (socket / power strip)')}
                  </span>
                  <div>
                    <label htmlFor="qaPowerSockets" className="block text-[11px] text-zinc-300 mb-1">
                      {label('Quantidade de entradas (tomadas 2P+T)', 'Number of sockets (2P+T)')}
                    </label>
                    <input
                      id="qaPowerSockets"
                      type="number"
                      min={1}
                      max={24}
                      value={quickAddPowerSockets}
                      onChange={e =>
                        setQuickAddPowerSockets(Math.max(1, Math.min(24, parseInt(e.target.value, 10) || 1)))
                      }
                      className="w-full px-2.5 py-1.5 bg-[#121417] border border-white/15 rounded-lg text-white text-xs tabular-nums"
                    />
                  </div>
                </div>
              )}

              {/* Acoustic Drum Dual A/B Config */}
              {quickAddSymbol === 'drums' && (
                <div data-testid="quickadd-drum-config" className="space-y-2.5">
                  <div className="p-3 rounded-xl bg-[#181c20] border border-amber-500/30 space-y-2">
                    <span className="block font-semibold text-white">
                      {label('A. Alimentação elétrica da bateria', 'A. Drum kit power supply')}
                    </span>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setQuickAddRequiresPower(false)}
                        className={`py-1.5 px-2 rounded-lg text-xs font-medium border transition ${
                          !quickAddRequiresPower
                            ? 'bg-amber-400 border-amber-400 text-white font-semibold'
                            : 'bg-[#121417] border-white/10 text-zinc-300'
                        }`}
                      >
                        {label('Não precisa', 'Not required')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setQuickAddRequiresPower(true)}
                        className={`py-1.5 px-2 rounded-lg text-xs font-medium border transition ${
                          quickAddRequiresPower
                            ? 'bg-amber-400 border-amber-400 text-white font-semibold'
                            : 'bg-[#121417] border-white/10 text-zinc-300'
                        }`}
                      >
                        {label('Sim (AC)', 'Yes (AC)')}
                      </button>
                    </div>
                    {quickAddRequiresPower && (
                      <div>
                        <label htmlFor="qaDrumPowerCount" className="block text-[11px] text-zinc-300 mb-1">
                          {label('Quantidade de pontos de energia (AC)', 'Number of AC power points')}
                        </label>
                        <input
                          id="qaDrumPowerCount"
                          type="number"
                          min={1}
                          max={12}
                          value={quickAddPowerCount}
                          onChange={e =>
                            setQuickAddPowerCount(Math.max(1, Math.min(12, parseInt(e.target.value, 10) || 1)))
                          }
                          className="w-full px-2.5 py-1.5 bg-[#121417] border border-white/15 rounded-lg text-white text-xs tabular-nums"
                        />
                      </div>
                    )}
                  </div>

                  <div
                    data-testid="quickadd-drum-mic-prompt"
                    className="p-3 rounded-xl bg-[#181c20] border border-[var(--nv-brand)]/35 space-y-2"
                  >
                    <span className="block font-semibold text-white">
                      {label('B. A bateria será microfonada?', 'B. Will the drums be miked?')}
                    </span>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setQuickAddDrumsMicd(false)}
                        className={`py-1.5 px-2 rounded-lg text-xs font-medium border transition ${
                          !quickAddDrumsMicd
                            ? 'bg-[var(--nv-brand)] border-[var(--nv-brand)] text-white font-semibold'
                            : 'bg-[#121417] border-white/10 text-zinc-300'
                        }`}
                      >
                        {label('Não (sem mics)', 'No (no mics)')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setQuickAddDrumsMicd(true)}
                        className={`py-1.5 px-2 rounded-lg text-xs font-medium border transition ${
                          quickAddDrumsMicd
                            ? 'bg-[var(--nv-brand)] border-[var(--nv-brand)] text-white font-semibold'
                            : 'bg-[#121417] border-white/10 text-zinc-300'
                        }`}
                      >
                        Sim (XLR)
                      </button>
                    </div>
                    {quickAddDrumsMicd && (
                      <div>
                        <label htmlFor="qaDrumsMics" className="block text-[11px] text-zinc-300 mb-1">
                          {label('Quantidade de microfones (saídas XLR)', 'Microphone count (XLR outputs)')}
                        </label>
                        <input
                          id="qaDrumsMics"
                          type="number"
                          min={1}
                          max={24}
                          value={quickAddDrumsMicCount}
                          onChange={e =>
                            setQuickAddDrumsMicCount(Math.max(1, Math.min(24, parseInt(e.target.value, 10) || 1)))
                          }
                          className="w-full px-2.5 py-1.5 bg-[#121417] border border-white/15 rounded-lg text-white text-xs tabular-nums"
                        />
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Acoustic Guitar Config in Quick Add */}
              {isAcousticGuitarEquipment({
                name: quickAddName,
                identification: '',
                symbol: quickAddSymbol,
                category: quickAddCat,
              }) && (
                <div
                  data-testid="quickadd-acoustic-guitar-config"
                  className="p-3 rounded-xl bg-[#181c20] border border-[var(--nv-brand)]/35 space-y-2.5"
                >
                  <span className="block font-semibold text-white">
                    {label('Configuração do Violão', 'Guitar configuration')}
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { id: 'steel', label: 'Aço' },
                        { id: 'nylon', label: 'Nylon' },
                      ] as { id: AcousticGuitarStringType; label: string }[]
                    ).map(opt => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          setQuickAddAcousticCfg(prev => ({ ...prev, stringType: opt.id }))
                        }
                        className={`py-1 rounded-md text-[11px] font-medium border ${
                          quickAddAcousticCfg.stringType === opt.id
                            ? 'bg-[var(--nv-brand)] border-[var(--nv-brand)] text-white font-semibold'
                            : 'bg-[#121417] border-white/10 text-zinc-300'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'mic', label: 'Mic' },
                        { id: 'line', label: 'Linha P10' },
                        { id: 'both', label: 'Ambos' },
                      ] as { id: AcousticGuitarCaptureMethod; label: string }[]
                    ).map(opt => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          setQuickAddAcousticCfg(prev => ({
                            ...prev,
                            captureMethod: opt.id,
                            micCount: opt.id === 'line' ? 0 : Math.max(1, prev.micCount || 1),
                          }))
                        }
                        className={`py-1 rounded-md text-[11px] font-medium border ${
                          quickAddAcousticCfg.captureMethod === opt.id
                            ? 'bg-[var(--nv-brand)] border-[var(--nv-brand)] text-white font-semibold'
                            : 'bg-[#121417] border-white/10 text-zinc-300'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  {(quickAddAcousticCfg.captureMethod === 'mic' ||
                    quickAddAcousticCfg.captureMethod === 'both') && (
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="qaAgMics" className="text-[11px] text-zinc-300">
                        {label('Microfones (XLR):', 'Microphones (XLR):')}
                      </label>
                      <input
                        id="qaAgMics"
                        type="number"
                        min={1}
                        max={6}
                        value={Math.max(1, quickAddAcousticCfg.micCount || 1)}
                        onChange={e =>
                          setQuickAddAcousticCfg(prev => ({
                            ...prev,
                            micCount: Math.max(1, Math.min(6, parseInt(e.target.value, 10) || 1)),
                          }))
                        }
                        className="w-16 px-2 py-1 bg-[#121417] border border-white/15 rounded text-xs text-white tabular-nums"
                      />
                    </div>
                  )}
                </div>
              )}

              {/* General Equipment AC Power Option */}
              {quickAddSymbol !== 'drums' && quickAddSymbol !== 'power' && (
                <div
                  data-testid="quickadd-power-config"
                  className="p-3 rounded-xl bg-[#181c20] border border-white/10 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-zinc-200">
                      {label('Precisa de energia elétrica (AC)?', 'Requires AC power?')}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setQuickAddRequiresPower(false)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-medium border ${
                          !quickAddRequiresPower
                            ? 'bg-zinc-200 text-white border-zinc-200 font-semibold'
                            : 'bg-[#121417] text-zinc-400 border-white/10'
                        }`}
                      >
                        Não
                      </button>
                      <button
                        type="button"
                        onClick={() => setQuickAddRequiresPower(true)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-medium border ${
                          quickAddRequiresPower
                            ? 'bg-amber-400 text-white border-amber-400 font-semibold'
                            : 'bg-[#121417] text-zinc-400 border-white/10'
                        }`}
                      >
                        Sim (AC)
                      </button>
                    </div>
                  </div>
                  {quickAddRequiresPower && (
                    <div>
                      <label htmlFor="qaPowerCount" className="block text-[11px] text-zinc-300 mb-1">
                        {label('Portas de energia (AC)', 'Power ports (AC)')}
                      </label>
                      <input
                        id="qaPowerCount"
                        type="number"
                        min={1}
                        max={12}
                        value={quickAddPowerCount}
                        onChange={e =>
                          setQuickAddPowerCount(Math.max(1, Math.min(12, parseInt(e.target.value, 10) || 1)))
                        }
                        className="w-full px-2.5 py-1.5 bg-[#121417] border border-white/15 rounded-lg text-white text-xs tabular-nums"
                      />
                    </div>
                  )}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setIsQuickAddOpen(false)}
                  className="px-4 py-2 border border-white/15 text-zinc-300 rounded-lg font-medium hover:bg-white/10"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[var(--nv-brand)] hover:bg-[var(--nv-brand-hover)] text-white rounded-lg font-semibold"
                >
                  {label('Adicionar ao palco', 'Add to stage')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Free Stage Element Library Modal */}
      {isElementLibraryOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={label('Biblioteca de elementos visuais do palco', 'Stage elements library')}
          data-testid="stage-element-library-dialog"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4"
        >
          <div className="bg-[#14171a] rounded-2xl border border-white/15 shadow-2xl max-w-xl w-full text-zinc-100 overflow-hidden">
            <div className="px-5 py-3.5 bg-[#101215] border-b border-white/10 flex items-center justify-between">
              <div>
                <h4 className="font-bold text-sm text-white">+ {label('Adicionar elemento visual ao palco', 'Add visual element to stage')}</h4>
                <p className="text-[11px] text-zinc-400">
                  {label('Objetos cênicos, pessoas, marcas, setas e formas livres (sem portas de áudio/cabos).', 'Stage objects, people, logos, arrows and free shapes (without audio/cable ports).')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsElementLibraryOpen(false)}
                aria-label={label('Fechar biblioteca de elementos', 'Close stage elements library')}
                className="p-1 hover:bg-white/10 rounded-lg text-zinc-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 space-y-3">
              <div>
                <label htmlFor="elemCustomLabel" className="block text-xs font-semibold text-zinc-300 mb-1">
                  {label('Rótulo inicial (opcional)', 'Initial label (optional)')}
                </label>
                <input
                  id="elemCustomLabel"
                  type="text"
                  value={customElementLabel}
                  onChange={e => setCustomElementLabel(e.target.value)}
                  placeholder={label('Ex.: Vocalista, Mesa de Apoio, Entrada Esquerda...', 'E.g. Vocalist, Utility Table, Left Entrance...')}
                  className="w-full px-3 py-2 bg-[#1b1f24] border border-white/15 rounded-lg text-xs text-white"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-[340px] overflow-y-auto pr-1">
                {STAGE_ELEMENT_PRESETS.map(preset => (
                  <button
                    key={preset.type}
                    type="button"
                    onClick={() => handleAddStageElement(preset)}
                    className="p-2.5 rounded-xl bg-[#191d22] border border-white/10 hover:border-[var(--nv-brand)] hover:bg-[var(--nv-brand-soft)] transition flex flex-col items-center text-center gap-1.5 group"
                  >
                    <div className="w-11 h-9 flex items-center justify-center">
                      <StageElementSvg
                        type={preset.type}
                        color={preset.defaultColor}
                        opacity={preset.defaultOpacity}
                        className="w-full h-full"
                      />
                    </div>
                    <span className="text-xs font-semibold text-white group-hover:text-[var(--nv-brand-text)]">
                      {preset.label}
                    </span>
                    <span className="text-[10px] text-zinc-400 leading-tight">
                      {preset.description}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
