import React, { useRef, useState } from 'react';
import { RiderState } from '../types';
import { isEquipmentLabelsVisible, toggleStageEquipmentLabels, toggleStageGrid } from '../utils/canvasTools';
import {
  MousePointer,
  Hand,
  Plus,
  Shapes,
  Route,
  Grid,
  ZoomIn,
  ZoomOut,
  ChevronLeft,
  Link2,
  Type,
  Ban,
  Waypoints,
  Eye,
  EyeOff,
  Scan,
  Box,
} from 'lucide-react';

export type CanvasToolId = 'select' | 'pan' | 'cable' | 'text';

interface CanvasToolbarProps {
  state: RiderState;
  setState: React.Dispatch<React.SetStateAction<RiderState>>;
  showEquipmentBoxes: boolean;
  onToggleEquipmentBoxes: () => void;
  activeTool: CanvasToolId;
  setActiveTool: (tool: CanvasToolId) => void;
  onQuickAdd: () => void;
  onOpenElementLibrary: () => void;
  onOrganizeCables: () => void;
  onAddRouteArea: (kind: 'avoid' | 'corridor') => void;
  zoom: number;
  setZoom: React.Dispatch<React.SetStateAction<number>>;
  onToggleCollapse: () => void;
  language?: 'pt' | 'en';
}

interface ToolbarTooltipState {
  title: string;
  description: string;
  x: number;
  y: number;
}

export const CanvasToolbar: React.FC<CanvasToolbarProps> = ({
  state,
  setState,
  showEquipmentBoxes,
  onToggleEquipmentBoxes,
  activeTool,
  setActiveTool,
  onQuickAdd,
  onOpenElementLibrary,
  onOrganizeCables,
  onAddRouteArea,
  zoom,
  setZoom,
  onToggleCollapse,
  language = 'pt',
}) => {
  const isEnglish = language === 'en';
  const stageConfig = state.stageConfig;
  const labelsVisible = isEquipmentLabelsVisible(stageConfig);
  const [tooltip, setTooltip] = useState<ToolbarTooltipState | null>(null);
  const longPressTimerRef = useRef<number | null>(null);

  const toggleGrid = () => {
    setState((prev: RiderState) => toggleStageGrid(prev));
  };

  const toggleEquipmentLabels = () => {
    setState(prev => toggleStageEquipmentLabels(prev));
  };

  const equipmentBoxesVisible = showEquipmentBoxes;

  const clearLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const showTooltip = (el: HTMLElement, title: string, description: string) => {
    const rect = el.getBoundingClientRect();
    const x = Math.min(window.innerWidth - 220, rect.right + 10);
    const y = Math.max(24, Math.min(window.innerHeight - 52, rect.top + rect.height / 2));
    setTooltip({ title, description, x, y });
  };

  const bindTooltip = (title: string, description: string) => {
    const translations: Record<string, [string, string]> = {
      'Recolher barra': ['Collapse toolbar', 'Hide the canvas toolbar'],
      'Mover (V)': ['Select (V)', 'Select, move and resize stage items'],
      'Mão / Navegar (H)': ['Pan / Navigate (H)', 'Drag to move around the stage'],
      'Cabos (C)': ['Cables (C)', 'Select two pieces of equipment to connect them'],
      'Texto livre (T)': ['Free text (T)', 'Click the stage to add a text annotation'],
      'Adicionar item': ['Add item', 'Insert an instrument or piece of equipment'],
      'Elementos visuais': ['Stage elements', 'Insert a person, furniture, shape or free text'],
      'Organizar cabos': ['Organize cables', 'Recalculate automatic routes without moving items'],
      'Área de circulação': ['Walkway area', 'Add a zone where cables should not pass'],
      'Corredor de cabos': ['Cable corridor', 'Add a preferred routing zone for cables'],
      'Ocultar nomes (L)': ['Hide labels (L)', 'Hide instrument and equipment labels on stage'],
      'Mostrar nomes (L)': ['Show labels (L)', 'Show instrument and equipment labels on stage'],
      'Ocultar caixas': ['Hide boxes', 'Switch to symbols without frames'],
      'Mostrar caixas': ['Show boxes', 'Switch to equipment cards'],
      'Grade do palco': ['Stage grid', 'Toggle the visual grid and snap-to-grid'],
      'Aumentar zoom': ['Zoom in', 'Current zoom'],
      'Resetar zoom (100%)': ['Reset zoom (100%)', 'Current zoom'],
      'Diminuir zoom': ['Zoom out', 'Current zoom'],
    };
    const [displayTitle, displayDescription] = isEnglish && translations[title]
      ? translations[title]
      : [title, description];
    return {
    title: `${displayTitle} — ${displayDescription}`,
    'aria-label': `${displayTitle}: ${displayDescription}`,
    onMouseEnter: (e: React.MouseEvent<HTMLButtonElement>) =>
      showTooltip(e.currentTarget, displayTitle, displayDescription),
    onMouseLeave: () => {
      clearLongPress();
      setTooltip(null);
    },
    onFocus: (e: React.FocusEvent<HTMLButtonElement>) =>
      showTooltip(e.currentTarget, title, description),
    onBlur: () => {
      clearLongPress();
      setTooltip(null);
    },
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      if (e.pointerType === 'mouse') return;
      clearLongPress();
      const target = e.currentTarget;
      longPressTimerRef.current = window.setTimeout(() => {
        showTooltip(target, displayTitle, displayDescription);
      }, 420);
    },
    onPointerUp: clearLongPress,
    onPointerCancel: clearLongPress,
    };
  };

  const handleActionClick = (fn: () => void) => {
    clearLongPress();
    setTooltip(null);
    fn();
  };

  const iconBtnBase =
    'w-11 h-11 rounded-xl flex items-center justify-center transition border shrink-0';

  return (
    <aside
      aria-label={isEnglish ? 'Canvas toolbar' : 'Barra de ferramentas do canvas'}
      data-testid="canvas-toolbar"
      className="w-[66px] nv-toolbar nv-panel border-r flex flex-col items-center py-3 gap-2.5 shrink-0 select-none z-20 print:hidden overflow-y-auto"
    >
      {/* Collapse button */}
      <div className="w-full flex items-center justify-center pb-3 border-b border-white/10">
        <button
          type="button"
          onClick={() => handleActionClick(onToggleCollapse)}
          {...bindTooltip('Recolher barra', 'Ocultar barra de ferramentas')}
          className="w-9 h-8 rounded-lg nv-button nv-button-secondary text-zinc-300 hover:text-white transition flex items-center justify-center"
        >
          <ChevronLeft className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Primary Editing Tools */}
      <div className="flex flex-col items-center gap-2 w-full px-2">
        <button
          type="button"
          data-testid="tool-select"
          aria-pressed={activeTool === 'select'}
          onClick={() => handleActionClick(() => setActiveTool('select'))}
          {...bindTooltip('Mover (V)', 'Selecionar, mover e redimensionar itens no palco')}
          className={`${iconBtnBase} ${
            activeTool === 'select'
              ? 'nv-button-primary shadow-sm'
              : 'nv-button-secondary hover:bg-[var(--nv-surface-3)] text-zinc-300 border-transparent'
          }`}
        >
          <MousePointer className="w-4 h-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          data-testid="tool-pan"
          aria-pressed={activeTool === 'pan'}
          onClick={() => handleActionClick(() => setActiveTool('pan'))}
          {...bindTooltip('Mão / Navegar (H)', 'Arraste para deslocar a visão do palco')}
          className={`${iconBtnBase} ${
            activeTool === 'pan'
              ? 'bg-amber-400 text-black border-amber-400 shadow-sm'
              : 'bg-[#181b1f] hover:bg-[#20242a] text-zinc-300 border-white/5'
          }`}
        >
          <Hand className="w-4 h-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          data-testid="tool-cable"
          aria-pressed={activeTool === 'cable'}
          onClick={() => handleActionClick(() => setActiveTool('cable'))}
          {...bindTooltip('Cabos (C)', 'Clique em 2 equipamentos para conectar cabos')}
          className={`${iconBtnBase} ${
            activeTool === 'cable'
              ? 'nv-button-primary shadow-sm'
              : 'bg-[#181b1f] hover:bg-[#20242a] text-zinc-300 border-white/5'
          }`}
        >
          <Link2 className="w-4 h-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          data-testid="tool-text"
          aria-pressed={activeTool === 'text'}
          onClick={() => handleActionClick(() => setActiveTool('text'))}
          {...bindTooltip('Texto livre (T)', 'Clique no palco para adicionar anotação de texto')}
          className={`${iconBtnBase} ${
            activeTool === 'text'
              ? 'nv-button-primary shadow-sm'
              : 'bg-[#181b1f] hover:bg-[#20242a] text-zinc-300 border-white/5'
          }`}
        >
          <Type className="w-4 h-4" aria-hidden="true" />
        </button>

        <div className="w-7 h-px bg-white/10 my-0.5" />

        <button
          type="button"
          data-testid="toolbar-quick-add"
          onClick={() => handleActionClick(onQuickAdd)}
          {...bindTooltip('Adicionar item', 'Inserir instrumento ou equipamento no palco')}
          className={`${iconBtnBase} bg-[#181b1f] hover:bg-[#20242a] border-white/5 text-zinc-200`}
        >
          <Plus className="w-4 h-4 text-[#C94B45]" aria-hidden="true" />
        </button>

        <button
          type="button"
          data-testid="toolbar-elements"
          onClick={() => handleActionClick(onOpenElementLibrary)}
          {...bindTooltip('Elementos visuais', 'Inserir pessoa, mobília, forma ou texto livre')}
          className={`${iconBtnBase} bg-[#181b1f] hover:bg-[#20242a] border-white/5 text-zinc-300 hover:text-white`}
        >
          <Shapes className="w-4 h-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          data-testid="toolbar-organize-cables"
          onClick={() => handleActionClick(onOrganizeCables)}
          disabled={state.connections.length === 0}
          {...bindTooltip('Organizar cabos', 'Recalcular rotas automáticas sem mover itens')}
          className={`${iconBtnBase} bg-[#181b1f] hover:bg-[#20242a] border-white/5 disabled:opacity-35 text-sky-400`}
        >
          <Route className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      <div className="w-7 h-px bg-white/10" />

      {/* Route Areas */}
      <div className="flex flex-col items-center gap-1.5 w-full px-1.5">
        <button
          type="button"
          data-testid="toolbar-add-avoid"
          onClick={() => handleActionClick(() => onAddRouteArea('avoid'))}
          {...bindTooltip('Área de circulação', 'Adicionar zona para evitar passagem de cabos')}
          className="w-10 h-9 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/35 text-amber-300 flex items-center justify-center transition"
        >
          <Ban className="w-4 h-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          data-testid="toolbar-add-corridor"
          onClick={() => handleActionClick(() => onAddRouteArea('corridor'))}
          {...bindTooltip('Corredor de cabos', 'Adicionar faixa preferencial para cabos')}
          className="w-10 h-9 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/35 text-cyan-300 flex items-center justify-center transition"
        >
          <Waypoints className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Viewport / Labels / Grid / Zoom */}
      <div className="flex flex-col items-center gap-1.5 w-full px-1.5 mt-auto pt-1">
        <button
          type="button"
          data-testid="toggle-equipment-labels"
          aria-pressed={!labelsVisible}
          onClick={() => handleActionClick(toggleEquipmentLabels)}
          {...bindTooltip(
            labelsVisible ? 'Ocultar nomes (L)' : 'Mostrar nomes (L)',
            labelsVisible
              ? 'Ocultar legendas de instrumentos e equipamentos no palco'
              : 'Exibir legendas de instrumentos e equipamentos no palco'
          )}
          className={`w-10 h-9 rounded-xl flex items-center justify-center transition border ${
            !labelsVisible
              ? 'bg-amber-500/15 text-amber-300 border-amber-500/45'
              : 'bg-[#181b1f] text-zinc-300 border-white/5 hover:text-white'
          }`}
        >
          {labelsVisible ? (
            <Eye className="w-4 h-4" aria-hidden="true" />
          ) : (
            <EyeOff className="w-4 h-4" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          data-testid="toggle-equipment-boxes"
          aria-pressed={equipmentBoxesVisible}
          onClick={() => handleActionClick(onToggleEquipmentBoxes)}
          {...bindTooltip(
            equipmentBoxesVisible ? 'Ocultar caixas' : 'Mostrar caixas',
            'Alternar entre equipamentos em cartões e símbolos sem moldura'
          )}
          className={`w-10 h-9 rounded-xl flex items-center justify-center transition border ${
            equipmentBoxesVisible
              ? 'bg-[#C94B45]/15 text-[#F0EEE8] border-[#C94B45]/45'
              : 'bg-[#181b1f] text-zinc-400 border-white/5 hover:text-zinc-200'
          }`}
        >
          <Box className="w-4 h-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          data-testid="toggle-grid"
          aria-pressed={Boolean(stageConfig.showGrid)}
          onClick={() => handleActionClick(toggleGrid)}
          {...bindTooltip('Grade do palco', 'Alternar grade visual e encaixe magnético')}
          className={`w-10 h-9 rounded-xl flex items-center justify-center transition border ${
            stageConfig.showGrid
              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
              : 'bg-[#181b1f] text-zinc-400 border-white/5 hover:text-zinc-200'
          }`}
        >
          <Grid className="w-4 h-4" aria-hidden="true" />
        </button>

        <div className="flex flex-col items-center bg-[#181b1f] border border-white/5 rounded-xl p-1 gap-0.5 w-10">
          <button
            type="button"
            onClick={() =>
              handleActionClick(() => setZoom((prev: number) => Math.min(2.2, +(prev + 0.1).toFixed(1))))
            }
            {...bindTooltip('Aumentar zoom', `Zoom atual: ${Math.round(zoom * 100)}%`)}
            className="w-8 h-7 hover:bg-white/10 rounded-lg text-zinc-300 hover:text-white flex items-center justify-center"
          >
            <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => handleActionClick(() => setZoom(1))}
            {...bindTooltip('Resetar zoom (100%)', `Zoom atual: ${Math.round(zoom * 100)}%`)}
            className="w-8 h-7 hover:bg-white/10 rounded-lg text-zinc-300 hover:text-white flex items-center justify-center"
          >
            <Scan className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() =>
              handleActionClick(() => setZoom((prev: number) => Math.max(0.5, +(prev - 0.1).toFixed(1))))
            }
            {...bindTooltip('Diminuir zoom', `Zoom atual: ${Math.round(zoom * 100)}%`)}
            className="w-8 h-7 hover:bg-white/10 rounded-lg text-zinc-300 hover:text-white flex items-center justify-center"
          >
            <ZoomOut className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {tooltip && (
        <div
          role="tooltip"
          style={{ left: tooltip.x, top: tooltip.y }}
          className="fixed -translate-y-1/2 z-[80] pointer-events-none bg-[#181b20] border border-white/15 text-zinc-100 rounded-lg px-2.5 py-1.5 shadow-2xl max-w-[210px]"
        >
          <div className="text-[11px] font-semibold text-white leading-tight">{tooltip.title}</div>
          <div className="text-[10px] text-zinc-400 leading-snug mt-0.5">{tooltip.description}</div>
        </div>
      )}
    </aside>
  );
};
