import React, { useRef } from 'react';
import {
  ConnectionCategoryStyle,
  ConnectionItem,
  EquipmentItem,
  EquipmentPort,
  StageConfig,
  StageElementItem,
} from '../types';
import {
  getDefaultStageLabels,
  getPowerSocketUsage,
  inferConnectionCategory,
  inferDefaultSymbol,
  isConnectionBroken,
  isPowerOutletEquipment,
  isPowerPortOccupied,
} from '../utils/connectionLogic';
import { buildRenderedRoutes } from '../utils/cableRouting';
import { EquipmentSymbolSvg } from './EquipmentSymbolSvg';
import { StageElementSvg } from './StageElementVisual';
import { CanvasToolId } from './CanvasToolbar';
import {
  getEffectiveEquipmentBoxPct,
  isEquipmentLabelsVisible,
  resolveTextPreviewColor,
} from '../utils/canvasTools';
import { blendHexWithWhite } from '../utils/exportCapture';
import { AlertTriangle } from 'lucide-react';

export type ResizeHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

interface StageCanvasViewProps {
  equipments: EquipmentItem[];
  connections: ConnectionItem[];
  connectionStyles: ConnectionCategoryStyle[];
  stageConfig: StageConfig;
  showEquipmentBoxes?: boolean;
  showMapText?: boolean;
  showMapConnections?: boolean;
  stageElements?: StageElementItem[];
  interactive?: boolean;
  activeTool?: CanvasToolId;
  zoom?: number;
  panOffset?: { x: number; y: number };
  onZoomChange?: (zoom: number) => void;
  onPanChange?: (pan: { x: number; y: number }) => void;
  selectedEqId?: string | null;
  selectedEqIds?: string[];
  selectionRect?: { x1: number; y1: number; x2: number; y2: number } | null;
  selectedConnectionId?: string | null;
  selectedLabelId?: string | null;
  selectedElementId?: string | null;
  editingTextElementId?: string | null;
  connectingPointA?: { eqId: string; portId: string } | null;
  connectingPointB?: { eqId: string; portId: string } | null;
  connectingSourceEqId?: string | null;
  stageRef?: React.RefObject<HTMLDivElement | null>;
  onStageClick?: (pctPos?: { x: number; y: number }) => void;
  onBlankPointerDown?: (e: React.PointerEvent<HTMLDivElement>) => void;
  onPointerMove?: (e: React.PointerEvent<HTMLDivElement>) => void;
  onPointerUp?: (e: React.PointerEvent<HTMLDivElement>) => void;
  onEquipmentPointerDown?: (eqId: string, e: React.PointerEvent<HTMLDivElement>) => void;
  onEquipmentClick?: (eqId: string, e: React.MouseEvent) => void;
  onEquipmentResizePointerDown?: (
    eqId: string,
    handle: ResizeHandle,
    e: React.PointerEvent<HTMLDivElement>
  ) => void;
  onPortClick?: (eqId: string, port: EquipmentPort, e: React.MouseEvent) => void;
  onPortPointerDown?: (eqId: string, port: EquipmentPort, e: React.PointerEvent<HTMLButtonElement>) => void;
  onPortPointerUp?: (eqId: string, port: EquipmentPort, e: React.PointerEvent<HTMLButtonElement>) => void;
  onConnectionClick?: (connId: string, e: React.MouseEvent) => void;
  onWaypointPointerDown?: (
    connId: string,
    waypointIndex: number,
    e: React.PointerEvent<SVGGElement>
  ) => void;
  onSegmentAddWaypoint?: (
    connId: string,
    insertIndex: number,
    pctPos: { x: number; y: number },
    e: React.PointerEvent<SVGGElement>
  ) => void;
  selectedAreaId?: string | null;
  onAreaPointerDown?: (areaId: string, e: React.PointerEvent<HTMLDivElement>) => void;
  onAreaClick?: (areaId: string, e: React.MouseEvent) => void;
  onAreaResizePointerDown?: (
    areaId: string,
    handle: ResizeHandle,
    e: React.PointerEvent<HTMLDivElement>
  ) => void;
  onStageLabelPointerDown?: (labelId: string, e: React.PointerEvent<HTMLDivElement>) => void;
  onStageLabelClick?: (labelId: string, e: React.MouseEvent) => void;
  onStageElementPointerDown?: (elemId: string, e: React.PointerEvent<HTMLDivElement>) => void;
  onStageElementClick?: (elemId: string, e: React.MouseEvent) => void;
  onStageElementDoubleClick?: (elemId: string, e: React.MouseEvent) => void;
  onTextElementChange?: (elemId: string, nextText: string) => void;
  onTextElementFinishEdit?: (elemId: string) => void;
  onStageElementResizePointerDown?: (
    elemId: string,
    handle: ResizeHandle,
    e: React.PointerEvent<HTMLDivElement>
  ) => void;
  theme?: 'dark' | 'light';
  language?: 'pt' | 'en';
  showCableLabels?: boolean;
  sheetMode?: boolean;
}

export const StageCanvasView: React.FC<StageCanvasViewProps> = ({
  equipments,
  connections,
  connectionStyles,
  stageConfig,
  showEquipmentBoxes = true,
  showMapText = true,
  showMapConnections = true,
  stageElements = [],
  interactive = false,
  activeTool = 'select',
  zoom = 1,
  panOffset = { x: 0, y: 0 },
  onZoomChange,
  onPanChange,
  selectedEqId = null,
  selectedEqIds = [],
  selectionRect = null,
  selectedConnectionId = null,
  selectedLabelId = null,
  selectedElementId = null,
  editingTextElementId = null,
  connectingPointA = null,
  connectingPointB = null,
  connectingSourceEqId = null,
  stageRef,
  onStageClick,
  onBlankPointerDown,
  onPointerMove,
  onPointerUp,
  onEquipmentPointerDown,
  onEquipmentClick,
  onEquipmentResizePointerDown,
  onPortClick,
  onPortPointerDown,
  onPortPointerUp,
  onConnectionClick,
  onWaypointPointerDown,
  onSegmentAddWaypoint,
  selectedAreaId = null,
  onAreaPointerDown,
  onAreaClick,
  onAreaResizePointerDown,
  onStageLabelPointerDown,
  onStageLabelClick,
  onStageElementPointerDown,
  onStageElementClick,
  onStageElementDoubleClick,
  onTextElementChange,
  onTextElementFinishEdit,
  onStageElementResizePointerDown,
  theme = 'dark',
  language = 'pt',
  showCableLabels,
  sheetMode = false,
}) => {
  const isDark = theme === 'dark';
  const RESIZE_HANDLES: {
    id: ResizeHandle;
    posClass: string;
    cursorClass: string;
  }[] = [
    { id: 'nw', posClass: '-top-1.5 -left-1.5', cursorClass: 'cursor-nwse-resize' },
    { id: 'n', posClass: '-top-1.5 left-1/2 -translate-x-1/2', cursorClass: 'cursor-ns-resize' },
    { id: 'ne', posClass: '-top-1.5 -right-1.5', cursorClass: 'cursor-nesw-resize' },
    { id: 'e', posClass: 'top-1/2 -translate-y-1/2 -right-1.5', cursorClass: 'cursor-ew-resize' },
    { id: 'se', posClass: '-bottom-1.5 -right-1.5', cursorClass: 'cursor-nwse-resize' },
    { id: 's', posClass: '-bottom-1.5 left-1/2 -translate-x-1/2', cursorClass: 'cursor-ns-resize' },
    { id: 'sw', posClass: '-bottom-1.5 -left-1.5', cursorClass: 'cursor-nesw-resize' },
    { id: 'w', posClass: 'top-1/2 -translate-y-1/2 -left-1.5', cursorClass: 'cursor-ew-resize' },
  ];
  const viewportRef = useRef<HTMLDivElement>(null);
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStartRef = useRef<{
    dist: number;
    zoom: number;
    midX: number;
    midY: number;
    panX: number;
    panY: number;
  } | null>(null);
  const isPinchingRef = useRef(false);
  const panDragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startPanX: number;
    startPanY: number;
    moved: boolean;
  } | null>(null);
  const didPanRef = useRef(false);
  const [isPanningActive, setIsPanningActive] = React.useState(false);
  const [viewportWidth, setViewportWidth] = React.useState<number>(0);

  React.useEffect(() => {
    const el = viewportRef.current;
    if (!el || !interactive || sheetMode) {
      setViewportWidth(0);
      return;
    }
    const updateWidth = () => setViewportWidth(el.clientWidth);
    updateWidth();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(entries => {
      for (const entry of entries) {
        setViewportWidth(entry.contentRect.width);
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [interactive, sheetMode]);

  const autoFitScale =
    interactive && !sheetMode && viewportWidth > 0 && viewportWidth < 600
      ? Math.max(0.55, +(viewportWidth / 600).toFixed(3))
      : 1;

  const isEnglish = language === 'en';

  const hasCustomStageLabels = Boolean(stageConfig.stageLabels && stageConfig.stageLabels.length > 0);
  const rawStageLabels = hasCustomStageLabels
    ? stageConfig.stageLabels!
    : getDefaultStageLabels(stageConfig.stageType);
  const defaultStageLabelTranslations: Record<string, string> = {
    'Público (Norte)': 'Audience (North)',
    'Público (Sul)': 'Audience (South)',
    'Público (Oeste)': 'Audience (West)',
    'Público (Leste)': 'Audience (East)',
    'Fundo do Palco': 'Stage rear',
    'Fundo do palco': 'Stage rear',
    'Público (Frente e Laterais em U)': 'Audience (front and U-shaped sides)',
    'Público Esq.': 'Audience left',
    'Público Dir.': 'Audience right',
    'Acesso Norte': 'North access',
    'Acesso Sul': 'South access',
    'Público (Esquerda)': 'Audience (left)',
    'Público (Direita)': 'Audience (right)',
    'Plateia aqui': 'Audience here',
    'Público': 'Audience',
  };
  const effectiveStageLabels = !hasCustomStageLabels && isEnglish
    ? rawStageLabels.map(item => ({ ...item, text: defaultStageLabelTranslations[item.text] || item.text }))
    : rawStageLabels;

  const clampPan = (x: number, y: number) => ({
    x: Math.max(-750, Math.min(750, Math.round(x))),
    y: Math.max(-550, Math.min(550, Math.round(y))),
  });

  const handleContainerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactive || sheetMode) return;
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (activePointersRef.current.size === 2) {
      isPinchingRef.current = true;
      panDragRef.current = null;
      setIsPanningActive(false);
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;
      pinchStartRef.current = {
        dist: Math.max(10, dist),
        zoom,
        midX,
        midY,
        panX: panOffset.x,
        panY: panOffset.y,
      };
      return;
    }

    if (activePointersRef.current.size === 1) {
      const canPanStart =
        activeTool === 'pan' ||
        e.button === 1 ||
        e.button === 0 ||
        e.pointerType !== 'mouse';
      if (canPanStart) {
        didPanRef.current = false;
        panDragRef.current = {
          pointerId: e.pointerId,
          startX: e.clientX,
          startY: e.clientY,
          startPanX: panOffset.x,
          startPanY: panOffset.y,
          moved: false,
        };
        if (activeTool === 'pan' || e.button === 1) {
          setIsPanningActive(true);
        }
      }
    }
  };

  const handleContainerPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (interactive && !sheetMode && activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (activePointersRef.current.size >= 2 && pinchStartRef.current) {
        const pts = Array.from(activePointersRef.current.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const midX = (pts[0].x + pts[1].x) / 2;
        const midY = (pts[0].y + pts[1].y) / 2;
        const start = pinchStartRef.current;
        const nextZoom = Math.max(0.5, Math.min(2.2, +(start.zoom * (dist / start.dist)).toFixed(2)));
        onZoomChange?.(nextZoom);

        if (onPanChange && viewportRef.current) {
          const rect = viewportRef.current.getBoundingClientRect();
          const cx = rect.left + rect.width / 2;
          const cy = rect.top + rect.height / 2;
          const m0x = start.midX - cx;
          const m0y = start.midY - cy;
          const m1x = midX - cx;
          const m1y = midY - cy;
          const ratio = nextZoom / Math.max(0.1, start.zoom);
          onPanChange(
            clampPan(m1x - ratio * (m0x - start.panX), m1y - ratio * (m0y - start.panY))
          );
        }
        return;
      }
    }

    if (panDragRef.current && panDragRef.current.pointerId === e.pointerId && !isPinchingRef.current) {
      const dx = e.clientX - panDragRef.current.startX;
      const dy = e.clientY - panDragRef.current.startY;
      if (Math.hypot(dx, dy) > 4) {
        panDragRef.current.moved = true;
        didPanRef.current = true;
        setIsPanningActive(true);
      }
      if (panDragRef.current.moved) {
        onPanChange?.(clampPan(panDragRef.current.startPanX + dx, panDragRef.current.startPanY + dy));
      }
      return;
    }

    if (!isPinchingRef.current) {
      onPointerMove?.(e);
    }
  };

  const handleContainerPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2) {
      pinchStartRef.current = null;
    }
    if (panDragRef.current && panDragRef.current.pointerId === e.pointerId) {
      if (panDragRef.current.moved) {
        window.setTimeout(() => {
          didPanRef.current = false;
        }, 50);
      }
      panDragRef.current = null;
      setIsPanningActive(false);
    }
    if (activePointersRef.current.size === 0) {
      if (isPinchingRef.current) {
        window.setTimeout(() => {
          isPinchingRef.current = false;
        }, 40);
      }
      onPointerUp?.(e);
    }
  };

  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const panOffsetRef = useRef(panOffset);
  panOffsetRef.current = panOffset;
  const onZoomChangeRef = useRef(onZoomChange);
  onZoomChangeRef.current = onZoomChange;
  const onPanChangeRef = useRef(onPanChange);
  onPanChangeRef.current = onPanChange;

  React.useEffect(() => {
    const el = viewportRef.current;
    if (!el || !interactive || sheetMode) return;
    const onNativeWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const delta = e.deltaY < 0 ? 0.1 : -0.1;
        const nextZoom = Math.max(0.5, Math.min(2.2, +(zoomRef.current + delta).toFixed(2)));
        onZoomChangeRef.current?.(nextZoom);
      } else if (Math.abs(e.deltaX) > 0 || Math.abs(e.deltaY) > 0) {
        e.preventDefault();
        onPanChangeRef.current?.(
          clampPan(panOffsetRef.current.x - e.deltaX, panOffsetRef.current.y - e.deltaY)
        );
      }
    };
    el.addEventListener('wheel', onNativeWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', onNativeWheel);
    };
  }, [interactive, sheetMode]);
  const positionedEquipments = equipments.filter(eq => eq.positioned !== false);
  const shouldShowCableLabels =
    showMapText && (showCableLabels ?? (stageConfig.showCableLabels !== false && !stageConfig.compactMode));
  const shouldShowEquipmentLabels = showMapText && (sheetMode ? showEquipmentBoxes : isEquipmentLabelsVisible(stageConfig));
  const shouldShowEquipmentBoxes = showEquipmentBoxes;
  const shouldShowGroups = stageConfig.showGroupBoxes !== false;

  const renderedRoutes = React.useMemo(
    () => buildRenderedRoutes(
      shouldShowEquipmentBoxes
        ? equipments
        : equipments.map(eq => {
            const hasExplicitSize =
              (typeof eq.widthPct === 'number' && Number.isFinite(eq.widthPct) && eq.widthPct > 0) ||
              (typeof eq.heightPct === 'number' && Number.isFinite(eq.heightPct) && eq.heightPct > 0);
            const iconBox = hasExplicitSize
              ? getEffectiveEquipmentBoxPct(eq, stageConfig.compactMode)
              : { widthPct: 8, heightPct: 8 };
            return { ...eq, ...iconBox };
          }),
      connections,
      stageConfig.compactMode
    ),
    [equipments, connections, stageConfig.compactMode, shouldShowEquipmentBoxes]
  );

  // Compute group bounding boxes when 2+ items share a non-empty group label
  const groupBoxes = React.useMemo(() => {
    if (!shouldShowGroups || !showMapText) return [];
    const byGroup = new Map<string, EquipmentItem[]>();
    for (const eq of positionedEquipments) {
      const grp = eq.group?.trim();
      if (!grp) continue;
      const list = byGroup.get(grp) || [];
      list.push(eq);
      byGroup.set(grp, list);
    }

    const boxes: { name: string; left: number; top: number; width: number; height: number }[] = [];
    byGroup.forEach((items, name) => {
      if (items.length < 2) return;
      const padX = stageConfig.compactMode || sheetMode ? 6 : 7.5;
      const padTop = stageConfig.compactMode || sheetMode ? 5.5 : 7;
      const padBottom = stageConfig.compactMode || sheetMode ? 5 : 6;
      const minX = Math.max(2, Math.min(...items.map(i => i.x)) - padX);
      const maxX = Math.min(98, Math.max(...items.map(i => i.x)) + padX);
      const minY = Math.max(3, Math.min(...items.map(i => i.y)) - padTop);
      const maxY = Math.min(97, Math.max(...items.map(i => i.y)) + padBottom);
      boxes.push({
        name,
        left: minX,
        top: minY,
        width: Math.max(12, maxX - minX),
        height: Math.max(14, maxY - minY),
      });
    });
    return boxes;
  }, [positionedEquipments, shouldShowGroups, showMapText, stageConfig.compactMode, sheetMode]);

  const getConnStyle = (conn: ConnectionItem) => {
    const category = conn.category || inferConnectionCategory(conn.signalType);
    const preset = connectionStyles.find(s => s.category === category);
    const color = conn.color || preset?.color || '#1e3a8a';
    const lineStyle = conn.lineStyle || preset?.lineStyle || 'solid';
    const defaultConnectionLabels: Record<string, { pt: string; en: string }> = {
      audio: { pt: 'Áudio', en: 'Audio' },
      usb_dados: { pt: 'USB / MIDI', en: 'USB / MIDI' },
      energia: { pt: 'Energia', en: 'Power' },
      retorno: { pt: 'Retorno', en: 'Foldback' },
      mic: { pt: 'Microfone / DI', en: 'Microphone / DI' },
      midi: { pt: 'MIDI / Sincronia', en: 'MIDI / Sync' },
      video: { pt: 'Vídeo / Projeção', en: 'Video / Projection' },
      outro: { pt: 'Outros / Personalizado', en: 'Other / Custom' },
    };
    const defaultLabel = defaultConnectionLabels[category];
    const connectionLabel = isEnglish && defaultLabel && preset?.label === defaultLabel.pt
      ? defaultLabel.en
      : preset?.label || category;
    const dashArray =
      lineStyle === 'dashed' ? '8 5' : lineStyle === 'dotted' ? '3 4' : undefined;
    return { color, dashArray, label: connectionLabel };
  };

  const getPortTitle = (eqId: string, port: EquipmentPort) => {
    const dir =
      port.direction === 'output'
        ? (isEnglish ? 'Output' : 'Saída')
        : port.direction === 'input'
        ? (isEnglish ? 'Input' : 'Entrada')
        : (isEnglish ? 'Bidirectional' : 'Bidirecional');
    const powerStatus =
      port.signalType === 'power'
        ? isPowerPortOccupied(eqId, port.id, connections)
          ? (isEnglish ? ' · Occupied' : ' · Ocupada')
          : (isEnglish ? ' · Available' : ' · Livre')
        : '';
    return `${port.name} (${dir} · ${port.connectorType || (isEnglish ? 'Unspecified' : 'Não especificado')}${powerStatus})`;
  };

  const formatShortPortLabel = (port: EquipmentPort, compact: boolean) => {
    if (compact) {
      if (port.signalType === 'power') return 'AC';
      return port.direction === 'output' ? 'OUT' : port.direction === 'input' ? 'IN' : 'I/O';
    }
    if (port.signalType === 'power' && /^Alimenta[çc][ãa]o\s+AC/i.test(port.name)) {
      return port.name.replace(/^Alimenta[çc][ãa]o\s+/i, '').trim();
    }
    const clean = port.name
      .split('·')[0]
      .replace(/\(.*?\)/g, '')
      .replace(/^Tomada\s+/i, 'Tom ')
      .replace(/^Entrada\s+Linha\s+/i, 'Linha ')
      .replace(/^Entrada\s+/i, 'Ent ')
      .trim();
    return clean.length > 11 ? clean.slice(0, 11).trim() : clean;
  };

  const haloColor = isDark ? '#0e1012' : '#ffffff';

  return (
    <div className="w-full h-full min-h-0 flex flex-col">
      {/* Interactive Mode: Top Chrome Bar */}
      {isDark && !sheetMode && (
        <div className="w-full py-1.5 px-4 text-center text-xs font-semibold tracking-wider uppercase rounded-t-xl border border-b-0 bg-[#14171a] border-white/10 text-zinc-300 flex items-center justify-between gap-2">
          <span className="text-[10px] text-zinc-400 tracking-[0.14em]">PALCO / VISTA DO PÚBLICO</span>
          <span className="text-[10px] font-medium tracking-wide text-zinc-400 truncate hidden sm:inline">
            Área delimitada = recorte A4
          </span>
          <span className="text-[10px] text-zinc-400 font-mono tabular-nums">
            {Math.round(zoom * 100)}%
          </span>
        </div>
      )}

      {/* Stage Grid & Surface */}
      <div
        ref={viewportRef}
        onPointerDown={handleContainerPointerDown}
        onPointerMove={handleContainerPointerMove}
        onPointerUp={handleContainerPointerUp}
        onPointerCancel={handleContainerPointerUp}
        style={
          autoFitScale < 1
            ? { height: `${Math.round(337.5 * autoFitScale)}px` }
            : undefined
        }
        className={`relative w-full flex items-center justify-center ${
          sheetMode ? 'h-full overflow-hidden rounded-xl border-2 border-dashed border-slate-300 bg-white' : 'overflow-hidden'
        } ${
          !sheetMode && isDark
            ? 'rounded-b-xl border border-white/10 bg-[#0e1012]'
            : !sheetMode
            ? 'rounded-2xl border-2 border-dashed border-slate-300 bg-white'
            : ''
        } ${
          interactive && !sheetMode
            ? 'flex-1 min-h-0 ' + (isPanningActive ? 'cursor-grabbing' : activeTool === 'pan' ? 'cursor-grab' : activeTool === 'text' ? 'cursor-crosshair' : '')
            : ''
        }`}
      >
        <div
          ref={stageRef}
          data-testid="stage-canvas"
          onPointerDown={e => {
            if (interactive && activeTool === 'select' && e.target === e.currentTarget) {
              onBlankPointerDown?.(e);
            }
          }}
          onClick={e => {
            if (isPinchingRef.current || didPanRef.current || activeTool === 'pan') return;
            const stageEl = stageRef?.current || e.currentTarget;
            const rect = stageEl.getBoundingClientRect();
            const pctPos =
              rect.width > 0 && rect.height > 0
                ? {
                    x: Math.max(3, Math.min(97, ((e.clientX - rect.left) / rect.width) * 100)),
                    y: Math.max(3, Math.min(97, ((e.clientY - rect.top) / rect.height) * 100)),
                  }
                : undefined;
            onStageClick?.(pctPos);
          }}
          className={`relative select-none ${
            sheetMode
              ? 'w-full h-full bg-white'
              : interactive
              ? autoFitScale < 1
                ? 'w-[600px] h-[337.5px] touch-none bg-[#0e1012]'
                 : 'w-[600px] h-[337.5px] touch-none bg-[#0e1012]'
              : `w-full min-w-[600px] aspect-[16/9] ${isDark ? 'bg-[#0e1012]' : 'bg-white'}`
          }`}
          style={{
            transform: sheetMode
              ? undefined
              : `translate(${panOffset.x}px, ${panOffset.y}px) scale(${+(zoom * autoFitScale).toFixed(3)})`,
            transformOrigin: 'center center',
            backgroundImage:
              stageConfig.showGrid && isDark
                ? 'radial-gradient(circle, rgba(255,255,255,0.12) 1px, transparent 1px)'
                : stageConfig.showGrid && !isDark
                ? 'linear-gradient(to right, rgba(15,23,42,0.035) 1px, transparent 1px), linear-gradient(to bottom, rgba(15,23,42,0.035) 1px, transparent 1px)'
                : 'none',
            backgroundSize:
              stageConfig.showGrid && isDark
                ? '20px 20px'
                : `${stageConfig.gridStepPercent || 5}% ${stageConfig.gridStepPercent || 5}%`,
          }}
        >
          {/* Safe A4 Export Margins Guide (Interactive only) */}
          {interactive && !sheetMode && (
            <div
              data-testid="a4-export-guide"
              style={{ left: '4%', right: '4%', top: '4%', bottom: '4%' }}
              className="absolute rounded-xl border border-dashed border-white/15 pointer-events-none z-0"
              aria-hidden="true"
            >
              <span className="absolute -top-0.5 -left-0.5 w-3 h-3 border-t-2 border-l-2 border-[var(--nv-brand)]/60 rounded-tl-xs" />
              <span className="absolute -top-0.5 -right-0.5 w-3 h-3 border-t-2 border-r-2 border-[var(--nv-brand)]/60 rounded-tr-xs" />
              <span className="absolute -bottom-0.5 -left-0.5 w-3 h-3 border-b-2 border-l-2 border-[var(--nv-brand)]/60 rounded-bl-xs" />
              <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 border-b-2 border-r-2 border-[var(--nv-brand)]/60 rounded-br-xs" />
              <span className="absolute bottom-1.5 right-3 text-[9px] font-mono text-zinc-500 select-none">
                Área exportável A4
              </span>
            </div>
          )}

          {/* Arena stage boundary (clean wide margin so center stage stays completely usable) */}
          {showMapText && stageConfig.stageType === 'arena' && (
            <div
              data-testid="arena-stage-guide"
              className={`absolute inset-3 rounded-xl border border-dashed pointer-events-none ${
                isDark
                  ? 'border-[var(--nv-brand)]/35 bg-[var(--nv-brand)]/[0.025]'
                  : 'border-indigo-400/50 bg-indigo-500/[0.03]'
              }`}
            >
              <span
                className={`absolute top-2 left-3 text-[9px] font-bold uppercase tracking-widest px-2 py-0.5 rounded ${
                  isDark
                    ? 'text-[var(--nv-brand)]/80 bg-[#0e1012]/90 border border-[var(--nv-brand)]/25'
                    : 'text-indigo-700 bg-white/90 border border-indigo-200'
                }`}
              >
                Palco Arena (360°)
              </span>
            </div>
          )}

          {/* Movable Stage Orientation Labels (synchronized with Preview & PDF export) */}
          {showMapText && effectiveStageLabels.map(lbl => {
            const isSelected = selectedLabelId === lbl.id;
            return (
              <div
                key={lbl.id}
                data-testid={`stage-label-${lbl.id}`}
                onPointerDown={e => {
                  if (
                    !interactive ||
                    activeTool === 'pan' ||
                    activeTool === 'text' ||
                    isPinchingRef.current ||
                    activePointersRef.current.size >= 2
                  )
                    return;
                  e.stopPropagation();
                  onStageLabelPointerDown?.(lbl.id, e);
                }}
                onClick={e => {
                  if (!interactive || activeTool === 'pan' || activeTool === 'text' || isPinchingRef.current)
                    return;
                  e.stopPropagation();
                  onStageLabelClick?.(lbl.id, e);
                }}
                style={{
                  left: `${lbl.x}%`,
                  top: `${lbl.y}%`,
                }}
                className={`absolute -translate-x-1/2 -translate-y-1/2 z-20 whitespace-nowrap transition-shadow ${
                  interactive
                    ? activeTool === 'pan'
                      ? 'cursor-grab select-none rounded px-2 py-0.5 bg-[#0e1012]/80'
                      : 'cursor-move select-none hover:ring-1 hover:ring-[var(--nv-brand)]/60 rounded px-2 py-0.5 bg-[#0e1012]/80'
                    : 'pointer-events-none'
                } ${
                  isSelected
                    ? 'ring-2 ring-[var(--nv-brand)] bg-[#16191d] rounded px-2 py-0.5 shadow-lg'
                    : ''
                }`}
                title={interactive ? (language === 'en' ? 'Click and drag to reposition this guide label' : 'Clique e arraste para reposicionar este texto de orientação') : undefined}
              >
                <span
                  className={`font-semibold tracking-[0.14em] uppercase ${
                    sheetMode
                      ? 'text-[9.5px] text-slate-500'
                      : isDark
                      ? 'text-[10.5px] text-zinc-400 hover:text-zinc-100'
                      : 'text-[11px] text-slate-600'
                  }`}
                >
                  {lbl.text}
                </span>
              </div>
            );
          })}

          {/* Free Stage Visual Elements (People, Chairs, Props, Shapes, Arrows, Zones, Free Text) */}
          {stageElements.filter(el => showMapText || el.type !== 'text').map(el => {
            const isElemSelected = selectedElementId === el.id;
            const isFreeText = el.type === 'text';
            const isEditingText = isFreeText && editingTextElementId === el.id && interactive && !sheetMode;
            const isBackgroundShape =
              el.type === 'zone' ||
              el.type === 'rectangle' ||
              el.type === 'circle' ||
              el.type === 'triangle';
            const isOut =
              interactive && !sheetMode && (el.x < 4 || el.x > 96 || el.y < 4 || el.y > 96);
            const resolvedFontSize = sheetMode
              ? Math.max(8, Math.round((el.fontSize ?? 14) * 0.72))
              : el.fontSize ?? 14;
            const resolvedTextColor = resolveTextPreviewColor(el.color, isDark && !sheetMode);

            return (
              <div
                key={el.id}
                data-testid={`stage-element-${el.id}`}
                onPointerDown={e => {
                  if (
                    !interactive ||
                    activeTool === 'pan' ||
                    activeTool === 'text' ||
                    isEditingText ||
                    isPinchingRef.current ||
                    activePointersRef.current.size >= 2
                  ) {
                    return;
                  }
                  e.stopPropagation();
                  onStageElementPointerDown?.(el.id, e);
                }}
                onClick={e => {
                  if (!interactive || activeTool === 'pan' || activeTool === 'text' || isPinchingRef.current) {
                    return;
                  }
                  e.stopPropagation();
                  onStageElementClick?.(el.id, e);
                }}
                onDoubleClick={e => {
                  if (!interactive || !isFreeText || activeTool !== 'select') return;
                  e.stopPropagation();
                  onStageElementDoubleClick?.(el.id, e);
                }}
                style={{
                  left: `${el.x}%`,
                  top: `${el.y}%`,
                  width: `${el.widthPct}%`,
                  height: `${el.heightPct}%`,
                }}
                className={`absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center justify-center transition-shadow ${
                  isFreeText ? 'z-[24]' : isBackgroundShape ? 'z-[4]' : 'z-[22]'
                } ${
                  interactive
                    ? activeTool === 'pan'
                      ? 'cursor-grab'
                      : activeTool === 'text'
                      ? 'cursor-crosshair'
                      : isEditingText
                      ? 'cursor-text'
                      : 'cursor-move hover:ring-1 hover:ring-[var(--nv-brand)]/60 rounded-lg'
                    : 'pointer-events-none'
                } ${
                  isElemSelected
                    ? 'ring-2 ring-[var(--nv-brand)] bg-[var(--nv-brand)]/10 rounded-lg shadow-md'
                    : isOut
                    ? 'ring-1 ring-rose-500/80 rounded-lg'
                    : ''
                }`}
                title={isFreeText ? 'Duplo clique para editar texto' : el.label}
              >
                {isFreeText ? (
                  <div
                    className="w-full h-full flex items-center justify-center px-1.5 py-0.5 overflow-hidden"
                    style={{ transform: `rotate(${el.rotation || 0}deg)` }}
                  >
                    {isEditingText ? (
                      <textarea
                        autoFocus
                        data-testid={`stage-text-editor-${el.id}`}
                        aria-label="Editar texto livre no palco"
                        value={el.label}
                        onPointerDown={e => e.stopPropagation()}
                        onClick={e => e.stopPropagation()}
                        onChange={e => onTextElementChange?.(el.id, e.target.value)}
                        onBlur={() => onTextElementFinishEdit?.(el.id)}
                        onKeyDown={e => {
                          if (e.key === 'Escape' || (e.key === 'Enter' && !e.shiftKey)) {
                            e.preventDefault();
                            onTextElementFinishEdit?.(el.id);
                          }
                        }}
                        style={{
                          fontSize: `${resolvedFontSize}px`,
                          textAlign: el.textAlign || 'center',
                          fontWeight: el.fontWeight === 'normal' ? 400 : 700,
                          color: resolvedTextColor,
                        }}
                        className="w-full h-full resize-none bg-[#121417]/90 border border-[var(--nv-brand)] rounded px-1.5 py-0.5 leading-tight focus:outline-none"
                      />
                    ) : (
                      <div
                        data-testid={`stage-text-content-${el.id}`}
                        style={{
                          fontSize: `${resolvedFontSize}px`,
                          textAlign: el.textAlign || 'center',
                          fontWeight: el.fontWeight === 'normal' ? 400 : 700,
                          color: resolvedTextColor,
                        }}
                        className="w-full leading-tight whitespace-pre-wrap break-words select-none"
                      >
                        {el.label.trim() ? el.label : 'Texto'}
                      </div>
                    )}
                  </div>
                ) : (
                  <>
                    <div
                      className="w-full h-full flex items-center justify-center"
                      style={{ transform: `rotate(${el.rotation || 0}deg)` }}
                    >
                      <StageElementSvg
                        type={el.type}
                        color={el.color}
                        opacity={el.opacity}
                        className="w-full h-full"
                      />
                    </div>
                    {showMapText && el.label.trim() && (
                      <span
                        className={`pointer-events-none whitespace-nowrap leading-tight font-semibold px-1.5 py-0.5 rounded ${
                          isBackgroundShape
                            ? 'absolute top-1 left-1/2 -translate-x-1/2'
                            : 'mt-0.5'
                        } ${
                          sheetMode
                            ? 'text-[7.5px] text-slate-700 bg-white/85'
                            : isDark
                            ? 'text-[10px] text-zinc-100 bg-[#14171a]/90 border border-white/10'
                            : 'text-[9.5px] text-slate-800 bg-white/90'
                        }`}
                      >
                        {el.label}
                      </span>
                    )}
                  </>
                )}

                {/* 8 interactive resize handles */}
                {interactive &&
                  !sheetMode &&
                  activeTool === 'select' &&
                  isElemSelected &&
                  !isEditingText && (
                    <>
                      {RESIZE_HANDLES.map(h => (
                        <div
                          key={h.id}
                          role="presentation"
                          data-testid={`resize-element-${el.id}-${h.id}`}
                          title={`Redimensionar (${h.id.toUpperCase()})`}
                          onPointerDown={e => {
                            if (isPinchingRef.current || activePointersRef.current.size >= 2) return;
                            e.stopPropagation();
                            onStageElementResizePointerDown?.(el.id, h.id, e);
                          }}
                          onClick={e => e.stopPropagation()}
                          className={`absolute ${h.posClass} ${h.cursorClass} w-3 h-3 rounded-xs bg-white border-2 border-[#C94B45] shadow-md z-40 hover:scale-125 transition-transform touch-none`}
                        />
                      ))}
                    </>
                  )}
              </div>
            );
          })}

          {/* Optional Group Bounding Containers (e.g. "Mesa de apoio") */}
          {groupBoxes.map(box => (
            <div
              key={box.name}
              style={{
                left: `${box.left}%`,
                top: `${box.top}%`,
                width: `${box.width}%`,
                height: `${box.height}%`,
              }}
              className={`absolute z-0 rounded-xl border border-dashed pointer-events-none ${
                isDark ? 'border-white/15 bg-white/[0.02]' : 'border-slate-300 bg-slate-50/60'
              }`}
            >
              <span
                className={`absolute -top-2.5 left-3 px-1.5 font-medium ${
                  sheetMode ? 'text-[8.5px]' : 'text-[10px]'
                } ${isDark ? 'bg-[#0e1012] text-zinc-400' : 'bg-white text-slate-500'}`}
              >
                {box.name}
              </span>
            </div>
          ))}

          {/* Optional User-Defined Circulation Avoidance / Preferred Corridor Areas */}
          {interactive &&
            (stageConfig.routeAreas || []).map(area => {
              const isAvoid = area.kind === 'avoid';
              const isAreaSelected = selectedAreaId === area.id;
              return (
                <div
                  key={area.id}
                  data-testid={`stage-route-area-${area.id}`}
                  onPointerDown={e => {
                    if (
                      activeTool === 'pan' ||
                      activeTool === 'text' ||
                      isPinchingRef.current ||
                      activePointersRef.current.size >= 2
                    )
                      return;
                    e.stopPropagation();
                    onAreaPointerDown?.(area.id, e);
                  }}
                  onClick={e => {
                    if (activeTool === 'pan' || activeTool === 'text' || isPinchingRef.current) return;
                    e.stopPropagation();
                    onAreaClick?.(area.id, e);
                  }}
                  style={{
                    left: `${area.x}%`,
                    top: `${area.y}%`,
                    width: `${area.width}%`,
                    height: `${area.height}%`,
                  }}
                  className={`absolute z-[5] rounded-lg border-2 border-dashed transition-shadow ${
                    activeTool === 'pan' ? 'cursor-grab' : 'cursor-move'
                  } ${
                    isAvoid
                      ? 'border-amber-400/80 bg-amber-500/12'
                      : 'border-cyan-400/80 bg-cyan-500/10'
                  } ${isAreaSelected ? 'ring-2 ring-[var(--nv-brand)]' : ''}`}
                >
                  {showMapText && <span
                    className={`absolute -top-2.5 left-2 px-1.5 rounded text-[9px] font-semibold whitespace-nowrap ${
                      isAvoid
                        ? 'bg-amber-950 text-amber-200 border border-amber-500/60'
                        : 'bg-cyan-950 text-cyan-200 border border-cyan-500/60'
                    }`}
                  >
                    {area.label || (isAvoid ? 'Circulação / Evitar' : 'Corredor')}
                  </span>}

                  {/* 8 interactive resize handles */}
                  {activeTool === 'select' && isAreaSelected && (
                    <>
                      {RESIZE_HANDLES.map(h => (
                        <div
                          key={h.id}
                          role="presentation"
                          data-testid={`resize-area-${area.id}-${h.id}`}
                          title={`Redimensionar área (${h.id.toUpperCase()})`}
                          onPointerDown={e => {
                            if (isPinchingRef.current || activePointersRef.current.size >= 2) return;
                            e.stopPropagation();
                            onAreaResizePointerDown?.(area.id, h.id, e);
                          }}
                          onClick={e => e.stopPropagation()}
                          className={`absolute ${h.posClass} ${h.cursorClass} w-3 h-3 rounded-xs bg-white border-2 border-[var(--nv-brand)] shadow-md z-40 hover:scale-125 transition-transform`}
                        />
                      ))}
                    </>
                  )}
                </div>
              );
            })}

          {/* SVG Connection Lines Layer (orthogonal corridors + bridge hops + contrast halos) */}
          {showMapConnections && (
          <svg
            viewBox="0 0 1000 600"
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full pointer-events-none z-10"
          >
            <defs>
              {connections.map(conn => {
                const style = getConnStyle(conn);
                const broken = isConnectionBroken(conn, equipments);
                const strokeColor = broken ? '#dc2626' : style.color;
                const markerId = `arrow-${conn.id.replace(/[^a-zA-Z0-9_-]/g, '')}`;
                return (
                  <marker
                    key={markerId}
                    id={markerId}
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="5.2"
                    markerHeight="5.2"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill={strokeColor} />
                  </marker>
                );
              })}
            </defs>

            {connections.map(conn => {
              const geom = renderedRoutes.get(conn.id);
              if (!geom) return null;

              const broken = isConnectionBroken(conn, equipments);
              const style = getConnStyle(conn);
              const isSelected = selectedConnectionId === conn.id;
              const strokeColor = broken ? '#dc2626' : style.color;
              const markerId = `arrow-${conn.id.replace(/[^a-zA-Z0-9_-]/g, '')}`;
              const baseStrokeW = isSelected ? 4.0 : sheetMode ? 2.1 : 2.3;
              const startPt = geom.fullPointsPct[0];

              return (
                <g key={conn.id} data-testid={`conn-line-${conn.id}`}>
                  {interactive && activeTool !== 'pan' && (
                    <path
                      d={geom.svgPath}
                      fill="none"
                      stroke="transparent"
                      strokeWidth="18"
                      className="pointer-events-auto cursor-pointer"
                      onClick={e => {
                        e.stopPropagation();
                        onConnectionClick?.(conn.id, e);
                      }}
                    />
                  )}
                  {/* Subtle contrast halo makes unavoidable crossings cleanly legible */}
                  <path
                    d={geom.svgPath}
                    fill="none"
                    stroke={haloColor}
                    strokeWidth={baseStrokeW + 3}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    opacity={0.9}
                  />
                  <path
                    d={geom.svgPath}
                    fill="none"
                    stroke={strokeColor}
                    strokeWidth={baseStrokeW}
                    strokeDasharray={broken ? '6 4' : style.dashArray}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    markerEnd={`url(#${markerId})`}
                    opacity={isSelected ? 1 : 0.92}
                  />
                  {startPt && (
                    <circle cx={startPt.x * 10} cy={startPt.y * 6} r="3.4" fill={strokeColor} />
                  )}

                  {/* Midpoint badge / cable label */}
                  {showMapText && (isSelected || shouldShowCableLabels) &&
                    (() => {
                      const rawText = broken ? '⚠ Erro' : conn.label || conn.cableType;
                      const badgeText =
                        rawText.length > 15 ? `${rawText.slice(0, 14).trim()}…` : rawText;
                      const badgeWidth = Math.max(
                        54,
                        Math.min(118, Math.round(badgeText.length * 5.8 + 18))
                      );
                      const lx = Math.max(48, Math.min(952, geom.labelPos.x));
                      const ly = Math.max(24, Math.min(576, geom.labelPos.y));
                      return (
                        <g
                          className={interactive && activeTool !== 'pan' ? 'pointer-events-auto cursor-pointer' : ''}
                          onClick={e => {
                            if (!interactive || activeTool === 'pan') return;
                            e.stopPropagation();
                            onConnectionClick?.(conn.id, e);
                          }}
                        >
                          <rect
                            x={lx - badgeWidth / 2}
                            y={ly - 9}
                            width={badgeWidth}
                            height="18"
                            rx="4"
                            fill={isSelected ? strokeColor : isDark ? '#0f172a' : '#ffffff'}
                            stroke={strokeColor}
                            strokeWidth="1.2"
                          />
                          <text
                            x={lx}
                            y={ly + 3.5}
                            textAnchor="middle"
                            fontSize="8.5"
                            fontWeight="600"
                            fill={isSelected ? '#ffffff' : isDark ? '#e2e8f0' : '#0f172a'}
                          >
                            {badgeText}
                          </text>
                        </g>
                      );
                    })()}

                </g>
              );
            })}
          </svg>
          )}

          {/* Selected Connection Manual Waypoint Overlay (z-30 so handles always stay draggable above cards) */}
          {interactive && showMapConnections &&
            selectedConnectionId &&
            (() => {
              const selConn = connections.find(c => c.id === selectedConnectionId);
              const selGeom = selConn ? renderedRoutes.get(selConn.id) : undefined;
              if (!selConn || !selGeom) return null;
              return (
                <svg
                  viewBox="0 0 1000 600"
                  preserveAspectRatio="none"
                  className="absolute inset-0 w-full h-full pointer-events-none z-30"
                >
                  <g>
                    {selGeom.fullPointsPct.slice(0, -1).map((ptA, segIdx) => {
                      const ptB = selGeom.fullPointsPct[segIdx + 1];
                      const dist = Math.hypot((ptB.x - ptA.x) * 10, (ptB.y - ptA.y) * 6);
                      if (dist < 28) return null;
                      const mxPct = (ptA.x + ptB.x) / 2;
                      const myPct = (ptA.y + ptB.y) / 2;
                      const mx = mxPct * 10;
                      const my = myPct * 6;
                      return (
                        <g
                          key={`seg-add-${segIdx}`}
                          data-testid={`conn-add-wp-${selConn.id}-${segIdx}`}
                          className="pointer-events-auto cursor-crosshair"
                          onClick={e => e.stopPropagation()}
                          onPointerDown={e => {
                            e.stopPropagation();
                            onSegmentAddWaypoint?.(selConn.id, segIdx, { x: mxPct, y: myPct }, e);
                          }}
                        >
                          <circle
                            cx={mx}
                            cy={my}
                            r="7"
                            fill="#1e293b"
                            stroke="#fbbf24"
                            strokeWidth="1.5"
                          />
                          <text
                            x={mx}
                            y={my + 3}
                            textAnchor="middle"
                            fontSize="9.5"
                            fontWeight="700"
                            fill="#fbbf24"
                          >
                            +
                          </text>
                        </g>
                      );
                    })}

                    {selGeom.waypointsPct.map((wp, wpIdx) => (
                      <g
                        key={`wp-${wpIdx}`}
                        data-testid={`conn-wp-${selConn.id}-${wpIdx}`}
                        className="pointer-events-auto cursor-move"
                        onClick={e => e.stopPropagation()}
                        onPointerDown={e => {
                          e.stopPropagation();
                          onWaypointPointerDown?.(selConn.id, wpIdx, e);
                        }}
                      >
                        <circle cx={wp.x * 10} cy={wp.y * 6} r="12" fill="transparent" />
                        <circle
                          cx={wp.x * 10}
                          cy={wp.y * 6}
                          r="7"
                          fill="#fbbf24"
                          stroke="#0f172a"
                          strokeWidth="2"
                        />
                      </g>
                    ))}
                  </g>
                </svg>
              );
            })()}

          {/* Equipment Nodes Layer */}
          {positionedEquipments.map(eq => {
            const isSelected = selectedEqId === eq.id || selectedEqIds.includes(eq.id);
            const isConnectingSource = connectingSourceEqId === eq.id;
            const symbol = eq.symbol || inferDefaultSymbol(eq.name, eq.category);
            const hasExplicitW =
              typeof eq.widthPct === 'number' && Number.isFinite(eq.widthPct) && eq.widthPct > 0;
            const hasExplicitH =
              typeof eq.heightPct === 'number' && Number.isFinite(eq.heightPct) && eq.heightPct > 0;
            const hasExplicitSize = hasExplicitW || hasExplicitH;
            const effectiveBox = hasExplicitSize
              ? getEffectiveEquipmentBoxPct(eq, stageConfig.compactMode)
              : null;
            const scale = hasExplicitSize ? 1 : (eq.scale ?? 1) * (sheetMode ? 0.78 : 1);
            const rotation = eq.rotation ?? 0;
            const isCasa = eq.owner === 'casa';
            const accentHex = eq.color || (isCasa ? '#0f766e' : '#2563eb');
            const isPowerNode = isPowerOutletEquipment(eq);
            const socketUsage = isPowerNode ? getPowerSocketUsage(eq, connections) : null;
            const topPorts = eq.ports.filter(
              p => p.direction === 'input' || p.direction === 'bidirectional'
            );
            const bottomPorts = eq.ports.filter(p => p.direction === 'output');

            const isOutOfBounds = interactive && !sheetMode && (eq.x < 3 || eq.x > 97 || eq.y < 3 || eq.y > 97);
            const isNearExportMargin =
              interactive && !sheetMode && !isOutOfBounds && (eq.x < 7 || eq.x > 93 || eq.y < 8 || eq.y > 92);

            return (
              <div
                key={eq.id}
                data-testid={`stage-node-${eq.id}`}
                title={eq.name}
                aria-label={eq.name}
                onPointerDown={e => {
                  if (
                    interactive &&
                    activeTool !== 'pan' &&
                    activeTool !== 'text' &&
                    !isPinchingRef.current &&
                    activePointersRef.current.size < 2
                  ) {
                    onEquipmentPointerDown?.(eq.id, e);
                  }
                }}
                onClick={e => {
                  if (interactive && (activeTool === 'pan' || activeTool === 'text')) return;
                  e.stopPropagation();
                  if (interactive && !isPinchingRef.current) {
                    onEquipmentClick?.(eq.id, e);
                  }
                }}
                style={{
                  left: `${eq.x}%`,
                  top: `${eq.y}%`,
                  ...(!shouldShowEquipmentBoxes
                    ? hasExplicitSize
                      ? {
                          width: `${effectiveBox!.widthPct}%`,
                          height: `${effectiveBox!.heightPct}%`,
                          minWidth: 0,
                          minHeight: 0,
                          transform: 'translate(-50%, -50%)',
                        }
                      : {
                          width: 'max-content',
                          height: 'max-content',
                          minWidth: '44px',
                          minHeight: '32px',
                          transform: 'translate(-50%, -50%)',
                        }
                    : effectiveBox
                    ? {
                        width: `${effectiveBox.widthPct}%`,
                        height: `${effectiveBox.heightPct}%`,
                        transform: 'translate(-50%, -50%)',
                      }
                    : {
                        transform: `translate(-50%, -50%) scale(${scale})`,
                      }),
                  borderStyle: isCasa ? 'dashed' : 'solid',
                  borderColor: isConnectingSource
                    ? '#f59e0b'
                    : isOutOfBounds
                    ? '#f43f5e'
                    : isNearExportMargin
                    ? '#f59e0b'
                    : isSelected
                    ? '#C94B45'
                    : isDark
                    ? isCasa
                      ? 'rgba(45, 212, 191, 0.35)'
                      : 'rgba(255, 255, 255, 0.14)'
                    : accentHex,
                  backgroundColor: shouldShowEquipmentBoxes
            ? isDark ? undefined : blendHexWithWhite(accentHex, 0.07)
            : 'transparent',
                }}
                className={`absolute ${isSelected || isConnectingSource ? 'z-30' : 'z-20'} ${shouldShowEquipmentBoxes ? 'rounded-xl border' : 'rounded-none border-0'} transition-colors transition-shadow flex flex-col items-center ${
                  interactive
                    ? activeTool === 'pan'
                      ? 'cursor-grab'
                      : activeTool === 'text'
                      ? 'cursor-crosshair'
                      : 'cursor-grab active:cursor-grabbing'
                    : ''
                } ${
                  hasExplicitSize
                    ? sheetMode
                      ? 'px-1 py-0.5 justify-between'
                      : 'px-1.5 py-1 justify-between'
                    : sheetMode
                    ? 'px-1.5 py-1 min-w-[74px] max-w-[104px]'
                    : stageConfig.compactMode
                    ? 'px-1.5 py-1 min-w-[82px] max-w-[118px]'
                    : 'px-2 xl:px-3 py-1.5 xl:py-2 min-w-[92px] xl:min-w-[108px] max-w-[146px] xl:max-w-[168px]'
                } ${!shouldShowEquipmentBoxes ? 'px-0 py-0 min-w-0 max-w-none shadow-none' : ''} ${
                  isDark
                    ? shouldShowEquipmentBoxes ? 'bg-[#16191d]/95 text-zinc-100 shadow-lg' : 'bg-transparent text-zinc-100 shadow-none'
                    : shouldShowEquipmentBoxes ? 'bg-white text-slate-900 shadow-xs' : 'bg-transparent text-slate-900 shadow-none'
                } ${
                  isConnectingSource
                    ? 'ring-4 ring-amber-400 ring-offset-2 ring-offset-[#0e1012] shadow-amber-400/40 scale-105'
                    : isSelected
                    ? isDark
                      ? 'ring-2 ring-[#C94B45]/80 bg-[#201b1b] shadow-lg'
                      : 'ring-2 ring-indigo-500 shadow-indigo-500/25'
                    : ''
                }`}
              >
                {/* 8 Free 2D Resize Handles (select mode only) */}
                {interactive &&
                  !sheetMode &&
                  activeTool === 'select' &&
                  isSelected &&
                  !isConnectingSource &&
                  RESIZE_HANDLES.map(h => {
                    const posClass =
                      h.id === 'n' && topPorts.length > 0
                        ? '-top-5 left-1/2 -translate-x-1/2'
                        : h.id === 's' && bottomPorts.length > 0
                        ? '-bottom-5 left-1/2 -translate-x-1/2'
                        : h.posClass;
                    const handleTitle =
                      h.id === 'e' || h.id === 'w'
                        ? 'Arraste para ajustar a largura'
                        : h.id === 'n' || h.id === 's'
                        ? 'Arraste para ajustar a altura'
                        : 'Arraste para ajustar largura e altura livremente';
                    return (
                      <div
                        key={h.id}
                        role="presentation"
                        data-testid={`resize-eq-${eq.id}-${h.id}`}
                        title={handleTitle}
                        style={
                          scale !== 1
                            ? { transform: `scale(${+(1 / scale).toFixed(3)})` }
                            : undefined
                        }
                        onPointerDown={e => {
                          if (isPinchingRef.current || activePointersRef.current.size >= 2) return;
                          e.stopPropagation();
                          e.preventDefault();
                          onEquipmentResizePointerDown?.(eq.id, h.id, e);
                        }}
                        onClick={e => e.stopPropagation()}
                        className={`absolute ${posClass} ${h.cursorClass} w-3.5 h-3.5 rounded-xs bg-white border-2 border-[var(--nv-brand)] shadow-md z-40 hover:scale-125 transition-transform touch-none`}
                      />
                    );
                  })}
                {(isOutOfBounds || isNearExportMargin) && (
                  <span
                    className={`absolute -top-3.5 right-0 font-bold text-[7.5px] px-1.5 py-0.5 rounded-full uppercase tracking-wider z-40 shadow-sm ${
                      isOutOfBounds
                        ? 'bg-rose-600 text-white'
                        : 'bg-amber-400 text-slate-950'
                    }`}
                  >
                    {isOutOfBounds ? 'Fora A4' : 'Borda A4'}
                  </span>
                )}
                {isConnectingSource && (
                  <span className="absolute -top-3.5 bg-amber-400 text-slate-950 font-bold text-[8px] px-1.5 py-0.5 rounded-full uppercase tracking-wider z-40 shadow-sm">
                    Origem
                  </span>
                )}
                {/* Top edge port anchors (Inputs & Bidirectional) */}
                {shouldShowEquipmentBoxes && topPorts.length > 0 && (
                  <div
                    className={`flex flex-wrap items-center justify-center gap-1 max-w-full z-30 ${
                      interactive ? '-mt-3.5 mb-1' : '-mt-1.5 mb-0.5'
                    }`}
                  >
                    {topPorts.map(port => {
                      const isPointA =
                        connectingPointA?.eqId === eq.id && connectingPointA?.portId === port.id;
                      const isPointB =
                        connectingPointB?.eqId === eq.id && connectingPointB?.portId === port.id;
                      if (!interactive) {
                        return (
                          <span
                            key={port.id}
                            title={getPortTitle(eq.id, port)}
                            className={`w-2 h-2 rounded-full border border-white inline-block ${
                              port.signalType === 'power' ? 'bg-amber-500' : 'bg-blue-600'
                            }`}
                          />
                        );
                      }
                      const isPwr = port.signalType === 'power';
                      const isPwrBusy = isPwr && Boolean(isPowerPortOccupied(eq.id, port.id, connections));
                      return (
                        <button
                          key={port.id}
                          type="button"
                          data-port-drop-target="true"
                          data-port-equipment-id={eq.id}
                          data-port-id={port.id}
                          onPointerDown={e => {
                            if (activeTool === 'pan') return;
                            e.stopPropagation();
                            onPortPointerDown?.(eq.id, port, e);
                          }}
                          onPointerUp={e => {
                            if (activeTool === 'pan') return;
                            e.stopPropagation();
                            onPortPointerUp?.(eq.id, port, e);
                          }}
                          onClick={e => {
                            if (activeTool === 'pan') return;
                            e.stopPropagation();
                            onPortClick?.(eq.id, port, e);
                          }}
                          title={getPortTitle(eq.id, port)}
                          aria-label={`${formatShortPortLabel(port, stageConfig.compactMode)} — ${eq.name}: ${getPortTitle(eq.id, port)}`}
                          className={`h-4 min-w-[16px] px-1.5 rounded-sm border text-[8px] font-mono font-semibold flex items-center justify-center transition whitespace-nowrap ${
                            isPointA || isPointB
                              ? 'bg-amber-400 border-amber-200 text-black scale-125'
                              : isDark
                              ? isPwr
                                ? isPwrBusy
                                  ? 'bg-orange-950/70 border-orange-400/70 text-orange-200 hover:bg-orange-400 hover:text-black'
                                  : 'bg-amber-950/60 border-amber-400/55 text-amber-200 hover:bg-amber-400 hover:text-black'
                                : 'bg-[var(--nv-brand-soft)] border-[var(--nv-brand)]/55 text-[var(--nv-brand)] hover:bg-[var(--nv-brand)] hover:text-white'
                              : isPwr
                              ? 'bg-amber-600 border-amber-800 text-slate-950 hover:bg-amber-500'
                              : 'bg-blue-600 border-blue-800 text-white hover:bg-blue-500'
                          }`}
                        >
                          {formatShortPortLabel(port, stageConfig.compactMode)}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Centered Card Content (stays cleanly bounded inside independently resized card) */}
                <div
                    className={`my-auto flex flex-col items-center justify-center ${
                      shouldShowEquipmentBoxes
                        ? 'w-full min-w-0 overflow-hidden'
                        : hasExplicitSize ? 'w-full h-full min-w-0 overflow-visible' : 'w-auto min-w-0 overflow-visible'
                    }`}
                  >
                  {/* Owner & Quantity Header Line (Zero-Pill clean text) */}
                  {shouldShowEquipmentBoxes && <div
                    className={`w-full flex items-center justify-between font-medium tracking-tight gap-1 ${
                      sheetMode && effectiveBox && effectiveBox.heightPct < 13
                        ? 'text-[6.5px] leading-none mb-0'
                        : sheetMode
                        ? 'text-[7.5px] mb-0.5'
                        : 'text-[9px] mb-0.5'
                    }`}
                  >
                    <span
                      className={
                        isCasa
                          ? isDark
                            ? 'text-teal-400 font-semibold'
                            : 'text-teal-700 font-semibold'
                          : isDark
                          ? 'text-zinc-400'
                          : 'text-slate-600'
                      }
                    >
                      {isCasa ? (isEnglish ? 'Venue' : 'Casa') : (isEnglish ? 'Artist' : 'Artista')}
                    </span>
                    {eq.quantity > 1 && (
                      <span className={`font-mono font-bold tabular-nums ${isDark ? "text-amber-400" : "text-amber-700"}`}>
                        ×{eq.quantity}
                      </span>
                    )}
                  </div>}
                  <div
                    style={{ transform: `rotate(${rotation}deg)` }}
                    className={`transition-transform duration-150 shrink-0 ${!shouldShowEquipmentBoxes && hasExplicitSize ? 'w-full h-full' : ''} ${shouldShowEquipmentBoxes ? '' : 'overflow-visible'}`}
                  >
                    <EquipmentSymbolSvg
                      symbol={symbol}
                      color={accentHex}
                      darkSurface={isDark}
                      className={`block shrink-0 ${shouldShowEquipmentBoxes ? '' : 'overflow-visible'} ${
                        !shouldShowEquipmentBoxes && hasExplicitSize
                          ? 'w-full h-full'
                          : sheetMode && effectiveBox
                          ? 'w-[40.7px] h-[29.6px]'
                          : sheetMode && stageConfig.compactMode
                          ? 'w-[43px] h-[28.67px]'
                          : sheetMode
                          ? 'w-[52px] h-[37.8px]'
                          : stageConfig.compactMode
                          ? 'w-9 h-6'
                          : 'w-11 h-8'
                      }`}
                    />
                  </div>

                  {/* Equipment Label (hidden visually when showEquipmentLabels is toggled off on canvas) */}
                  {shouldShowEquipmentLabels && (
                    <>
                      <p
                        data-testid={`stage-node-label-${eq.id}`}
                        className={`font-semibold text-center leading-tight w-full break-words ${
                          sheetMode && effectiveBox && effectiveBox.heightPct < 13
                            ? 'text-[7.5px] leading-none mt-0.5'
                            : sheetMode
                            ? 'text-[8.5px] mt-0.5'
                            : stageConfig.compactMode
                            ? 'text-[10px] mt-0.5'
                            : 'text-[11px] mt-0.5'
                        }`}
                        title={eq.name}
                      >
                        {eq.name}
                      </p>
                      {!stageConfig.compactMode &&
                        eq.identification &&
                        !(sheetMode && effectiveBox && effectiveBox.heightPct < 12) && (
                          <p
                            className={`text-center leading-tight w-full break-words mt-0.5 ${
                              sheetMode && effectiveBox && effectiveBox.widthPct < 10
                                ? 'text-[6.5px] leading-none'
                                : sheetMode
                                ? 'text-[7.5px]'
                                : 'text-[9px]'
                            } ${isDark ? 'text-zinc-400' : 'text-slate-600'}`}
                            title={eq.identification}
                          >
                            {eq.identification}
                          </p>
                        )}
                    </>
                  )}
                  {shouldShowEquipmentBoxes && socketUsage && socketUsage.total > 0 && (
                    <p
                      data-testid={`power-usage-${eq.id}`}
                      className={`text-center leading-tight font-mono tabular-nums mt-0.5 ${
                        sheetMode ? 'text-[7px]' : 'text-[8.5px]'
                      } ${
                        socketUsage.availableCount === 0
                          ? isDark
                            ? 'text-rose-300 font-semibold'
                            : 'text-rose-600 font-semibold'
                          : isDark
                          ? 'text-amber-300'
                          : 'text-amber-700'
                      }`}
                    >
                      {socketUsage.occupiedCount}/{socketUsage.total} oc. · {socketUsage.availableCount} liv.
                    </p>
                  )}
                </div>

                {/* Bottom edge port anchors (Outputs) */}
                {shouldShowEquipmentBoxes && bottomPorts.length > 0 && (
                  <div
                    className={`flex flex-wrap items-center justify-center gap-1 max-w-full z-30 ${
                      interactive ? '-mb-3.5 mt-1' : '-mb-1.5 mt-0.5'
                    }`}
                  >
                    {bottomPorts.map(port => {
                      const isPointA =
                        connectingPointA?.eqId === eq.id && connectingPointA?.portId === port.id;
                      const isPointB =
                        connectingPointB?.eqId === eq.id && connectingPointB?.portId === port.id;
                      if (!interactive) {
                        return (
                          <span
                            key={port.id}
                            title={getPortTitle(eq.id, port)}
                            className={`w-2 h-2 rounded-full border border-white inline-block ${
                              port.signalType === 'power' ? 'bg-amber-500' : 'bg-amber-600'
                            }`}
                          />
                        );
                      }
                      const isPwr = port.signalType === 'power';
                      const isPwrBusy = isPwr && Boolean(isPowerPortOccupied(eq.id, port.id, connections));
                      return (
                        <button
                          key={port.id}
                          type="button"
                          data-port-drop-target="true"
                          data-port-equipment-id={eq.id}
                          data-port-id={port.id}
                          onPointerDown={e => {
                            if (activeTool === 'pan') return;
                            e.stopPropagation();
                            onPortPointerDown?.(eq.id, port, e);
                          }}
                          onPointerUp={e => {
                            if (activeTool === 'pan') return;
                            e.stopPropagation();
                            onPortPointerUp?.(eq.id, port, e);
                          }}
                          onClick={e => {
                            if (activeTool === 'pan') return;
                            e.stopPropagation();
                            onPortClick?.(eq.id, port, e);
                          }}
                          title={getPortTitle(eq.id, port)}
                          aria-label={`${formatShortPortLabel(port, stageConfig.compactMode)} — ${eq.name}: ${getPortTitle(eq.id, port)}`}
                          className={`h-4 min-w-[16px] px-1.5 rounded-sm border text-[8px] font-mono font-semibold flex items-center justify-center transition whitespace-nowrap ${
                            isPointA || isPointB
                              ? 'bg-amber-400 border-amber-200 text-black scale-125'
                              : isDark
                              ? isPwr
                                ? isPwrBusy
                                  ? 'bg-rose-950/70 border-rose-400/70 text-rose-200 hover:bg-rose-500 hover:text-white'
                                  : 'bg-amber-950/60 border-amber-400/60 text-amber-200 hover:bg-amber-400 hover:text-black'
                                : 'bg-[var(--nv-brand-soft)] border-[var(--nv-brand)]/55 text-[var(--nv-brand)] hover:bg-[var(--nv-brand)] hover:text-white'
                              : isPwr
                              ? isPwrBusy
                                ? 'bg-rose-600 border-rose-800 text-white'
                                : 'bg-amber-600 border-amber-800 text-slate-950 hover:bg-amber-500'
                              : 'bg-amber-600 border-amber-800 text-slate-950 hover:bg-amber-500'
                          }`}
                        >
                          {formatShortPortLabel(port, stageConfig.compactMode)}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}

          {positionedEquipments.length === 0 && stageElements.length === 0 && (
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-6 pointer-events-none">
              <AlertTriangle
                className={`w-8 h-8 mb-2 ${isDark ? 'text-zinc-600' : 'text-slate-400'}`}
              />
              <p className={`text-sm font-medium ${isDark ? 'text-zinc-300' : 'text-slate-600'}`}>
                {language === 'en' ? 'No equipment has been positioned on the stage map.' : 'Nenhum equipamento posicionado no mapa de palco.'}
              </p>
              <p className="text-xs mt-1 text-zinc-500">
                {language === 'en' ? 'Use the left sidebar (+ Item or + Element) to build your stage.' : 'Use a barra lateral esquerda (+ Item ou + Elem.) para montar o palco.'}
              </p>
            </div>
          )}
          {interactive && selectionRect && (
            <div
              data-testid="stage-selection-marquee"
              className="absolute z-[80] border border-[var(--nv-brand)] bg-[var(--nv-brand)]/15 pointer-events-none"
              style={{
                left: `${Math.min(selectionRect.x1, selectionRect.x2)}%`,
                top: `${Math.min(selectionRect.y1, selectionRect.y2)}%`,
                width: `${Math.abs(selectionRect.x2 - selectionRect.x1)}%`,
                height: `${Math.abs(selectionRect.y2 - selectionRect.y1)}%`,
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
};
