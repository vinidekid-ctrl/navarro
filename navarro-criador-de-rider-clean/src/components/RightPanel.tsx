import React, { useState } from 'react';
import {
  AcousticGuitarCaptureMethod,
  AcousticGuitarConfig,
  AcousticGuitarStringType,
  DrumConfiguration,
  DetailedDrumComponentItem,
  DrumComponentType,
  CymbalSubtype,
  RiderState,
  EquipmentItem,
  StageConfig,
  StageElementItem,
  StageLabelItem,
  StageRouteArea,
} from '../types';
import {
  getDefaultStageLabels,
  getEffectiveAcousticGuitarConfig,
  getEffectiveDrumConfig,
  getPowerSocketUsage,
  inferDefaultSymbol,
  isAcousticGuitarEquipment,
  isPowerOutletEquipment,
  PortSyncResult,
  splitEquipmentIntoUnits,
  syncAcousticGuitarPorts,
  syncDrumDynamicPorts,
  syncEquipmentPowerPorts,
  syncPowerOutletSockets,
} from '../utils/connectionLogic';
import { applyAcousticGuitarConfigToRiderState } from '../utils/templateLibrary';
import {
  clampEquipmentHeightPct,
  clampEquipmentWidthPct,
  getEffectiveEquipmentBoxPct,
  MAX_EQUIPMENT_HEIGHT_PCT,
  MAX_EQUIPMENT_WIDTH_PCT,
  MAX_FREE_TEXT_FONT_SIZE,
  MIN_EQUIPMENT_HEIGHT_PCT,
  MIN_EQUIPMENT_WIDTH_PCT,
  MIN_FREE_TEXT_FONT_SIZE,
} from '../utils/canvasTools';
import { STAGE_ELEMENT_COLORS } from './StageElementVisual';
import {
  ChevronRight,
  X,
  Copy,
  Trash2,
  RotateCw,
  Split,
  Edit3,
  Plus,
  RotateCcw,
  Zap,
  Mic,
  AlertTriangle,
  AlignLeft,
  AlignCenter,
  AlignRight,
} from 'lucide-react';

interface RightPanelProps {
  language?: 'pt' | 'en';
  state: RiderState;
  setState: React.Dispatch<React.SetStateAction<RiderState>>;
  onToggleCollapse: () => void;
  selectedEquipmentId: string | null;
  selectedConnectionId: string | null;
  selectedAreaId: string | null;
  selectedElementId: string | null;
  selectedLabelId: string | null;
  onSelectEquipment: (id: string | null) => void;
  onSelectConnection: (id: string | null) => void;
  onOpenConnectionEditor: (connId: string) => void;
  onOpenEquipmentsOverlay: () => void;
  onClearSelection: () => void;
  onAddRouteArea: (kind: 'avoid' | 'corridor', customLabel?: string) => void;
}

export const RightPanel: React.FC<RightPanelProps> = ({
  language = 'pt',
  state,
  setState,
  onToggleCollapse,
  selectedEquipmentId,
  selectedConnectionId,
  selectedAreaId,
  selectedElementId,
  selectedLabelId,
  onSelectEquipment,
  onSelectConnection,
  onOpenConnectionEditor,
  onOpenEquipmentsOverlay,
  onClearSelection,
  onAddRouteArea,
}) => {
  const isEnglish = language === 'en';
  const label = (pt: string, en: string) => isEnglish ? en : pt;
  const [newCustomLabelText, setNewCustomLabelText] = useState('');
  const [confirmDeleteConn, setConfirmDeleteConn] = useState(false);
  const [confirmDeleteOutlet, setConfirmDeleteOutlet] = useState(false);
  const [pendingPortSync, setPendingPortSync] = useState<{
    equipmentId: string;
    result: PortSyncResult;
    message: string;
  } | null>(null);
  const [pendingAcousticSync, setPendingAcousticSync] = useState<{
    equipmentId: string;
    config: AcousticGuitarConfig;
    affectedCount: number;
  } | null>(null);

  const selectedEquipment = selectedEquipmentId
    ? state.equipments.find(e => e.id === selectedEquipmentId) || null
    : null;
  const selectedConnection = selectedConnectionId
    ? state.connections.find(c => c.id === selectedConnectionId) || null
    : null;
  const selectedArea = selectedAreaId
    ? (state.stageConfig.routeAreas || []).find(a => a.id === selectedAreaId) || null
    : null;
  const selectedElement = selectedElementId
    ? (state.stageElements || []).find(el => el.id === selectedElementId) || null
    : null;

  const effectiveLabels =
    state.stageConfig.stageLabels && state.stageConfig.stageLabels.length > 0
      ? state.stageConfig.stageLabels
      : getDefaultStageLabels(state.stageConfig.stageType);
  const selectedLabel = selectedLabelId
    ? effectiveLabels.find(l => l.id === selectedLabelId) || null
    : null;

  const stageTypes: { id: NonNullable<StageConfig['stageType']>; label: string }[] = [
    { id: 'italian', label: 'Palco Italiano (Frontal)' },
    { id: 'arena', label: 'Arena (360°)' },
    { id: 'semi_arena', label: 'Semi-Arena (Passarela)' },
    { id: 'traverse', label: 'Traverse (Lados opostos)' },
    { id: 'custom', label: 'Customizado (Livre)' },
  ];

  const updateEquipment = (id: string, patch: Partial<EquipmentItem>) => {
    setState(prev => ({
      ...prev,
      equipments: prev.equipments.map(eq => (eq.id === id ? { ...eq, ...patch } : eq)),
    }));
  };

  const applyPortSyncResult = (result: PortSyncResult, message: string) => {
    if (result.affectedConnections.length > 0) {
      setPendingPortSync({
        equipmentId: result.equipment.id,
        result,
        message,
      });
      return;
    }
    setPendingPortSync(null);
    setState(prev => ({
      ...prev,
      equipments: prev.equipments.map(eq =>
        eq.id === result.equipment.id ? result.equipment : eq
      ),
    }));
  };

  const confirmPendingPortSync = () => {
    if (!pendingPortSync) return;
    const removeSet = new Set(pendingPortSync.result.affectedConnections.map(c => c.id));
    setState(prev => ({
      ...prev,
      equipments: prev.equipments.map(eq =>
        eq.id === pendingPortSync.equipmentId ? pendingPortSync.result.equipment : eq
      ),
      connections: prev.connections.filter(c => !removeSet.has(c.id)),
    }));
    setPendingPortSync(null);
  };

  const duplicateEquipment = (eq: EquipmentItem) => {
    const copy: EquipmentItem = {
      ...JSON.parse(JSON.stringify(eq)),
      id: 'eq-' + Date.now().toString(36),
      name: `${eq.name} (Cópia)`,
      x: Math.min(90, eq.x + 7),
      y: Math.min(90, eq.y + 7),
      ports: eq.ports.map((p, idx) => ({
        ...p,
        id: `p-${Date.now().toString(36)}-${idx}`,
      })),
    };
    setState(prev => ({ ...prev, equipments: [...prev.equipments, copy] }));
    onSelectEquipment(copy.id);
  };

  const splitEquipment = (eq: EquipmentItem) => {
    if (eq.quantity <= 1) return;
    const units = splitEquipmentIntoUnits(eq);
    setState(prev => ({
      ...prev,
      equipments: prev.equipments.flatMap(item => (item.id === eq.id ? units : [item])),
    }));
    onSelectEquipment(units[0]?.id || null);
  };

  const deleteEquipment = (eq: EquipmentItem) => {
    setState(prev => ({
      ...prev,
      equipments: prev.equipments.filter(item => item.id !== eq.id),
      connections: prev.connections.filter(
        c => c.sourceEquipmentId !== eq.id && c.destEquipmentId !== eq.id
      ),
    }));
    onClearSelection();
  };

  const updateArea = (id: string, patch: Partial<StageRouteArea>) => {
    setState(prev => ({
      ...prev,
      stageConfig: {
        ...prev.stageConfig,
        routeAreas: (prev.stageConfig.routeAreas || []).map(a =>
          a.id === id ? { ...a, ...patch } : a
        ),
      },
    }));
  };

  const deleteArea = (id: string) => {
    setState(prev => ({
      ...prev,
      stageConfig: {
        ...prev.stageConfig,
        routeAreas: (prev.stageConfig.routeAreas || []).filter(a => a.id !== id),
      },
    }));
    onClearSelection();
  };

  const updateElement = (id: string, patch: Partial<StageElementItem>) => {
    setState(prev => ({
      ...prev,
      stageElements: (prev.stageElements || []).map(el =>
        el.id === id ? { ...el, ...patch } : el
      ),
    }));
  };

  const duplicateElement = (el: StageElementItem) => {
    const copy: StageElementItem = {
      ...el,
      id: 'el-' + Date.now().toString(36),
      label: el.label ? `${el.label} (Cópia)` : '',
      x: Math.min(92, el.x + 6),
      y: Math.min(92, el.y + 6),
    };
    setState(prev => ({
      ...prev,
      stageElements: [...(prev.stageElements || []), copy],
    }));
  };

  const deleteElement = (id: string) => {
    setState(prev => ({
      ...prev,
      stageElements: (prev.stageElements || []).filter(el => el.id !== id),
    }));
    onClearSelection();
  };

  const updateStageLabel = (id: string, patch: Partial<StageLabelItem>) => {
    setState(prev => {
      const baseLabels =
        prev.stageConfig.stageLabels && prev.stageConfig.stageLabels.length > 0
          ? prev.stageConfig.stageLabels
          : getDefaultStageLabels(prev.stageConfig.stageType);
      return {
        ...prev,
        stageConfig: {
          ...prev.stageConfig,
          stageLabels: baseLabels.map(l => (l.id === id ? { ...l, ...patch } : l)),
        },
      };
    });
  };

  const addStageLabel = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    setState(prev => {
      const baseLabels =
        prev.stageConfig.stageLabels && prev.stageConfig.stageLabels.length > 0
          ? prev.stageConfig.stageLabels
          : getDefaultStageLabels(prev.stageConfig.stageType);
      const idx = baseLabels.length;
      const newLabel: StageLabelItem = {
        id: 'lbl-custom-' + Date.now().toString(36),
        text: trimmed,
        x: 25 + (idx % 3) * 25,
        y: 12 + (Math.floor(idx / 3) % 4) * 22,
        role: 'custom',
      };
      return {
        ...prev,
        stageConfig: {
          ...prev.stageConfig,
          stageLabels: [...baseLabels, newLabel],
        },
      };
    });
    setNewCustomLabelText('');
  };

  const deleteStageLabel = (id: string) => {
    setState(prev => {
      const baseLabels =
        prev.stageConfig.stageLabels && prev.stageConfig.stageLabels.length > 0
          ? prev.stageConfig.stageLabels
          : getDefaultStageLabels(prev.stageConfig.stageType);
      return {
        ...prev,
        stageConfig: {
          ...prev.stageConfig,
          stageLabels: baseLabels.filter(l => l.id !== id),
        },
      };
    });
    onClearSelection();
  };

  const hasSelection = Boolean(
    selectedEquipment || selectedConnection || selectedArea || selectedElement || selectedLabel
  );

  const inspectorEyebrow = selectedEquipment
    ? 'Inspetor / Equipamento'
    : selectedConnection
    ? 'Inspetor / Conexão'
    : selectedArea
    ? 'Inspetor / Área de Rota'
    : selectedElement
    ? 'Inspetor / Elemento'
    : selectedLabel
    ? 'Inspetor / Texto do Palco'
    : 'Palco / Visão Geral';

  const equipmentConnections = selectedEquipment
    ? state.connections.filter(
        c =>
          c.sourceEquipmentId === selectedEquipment.id ||
          c.destEquipmentId === selectedEquipment.id
      )
    : [];

  return (
    <aside
      aria-label={label('Inspetor contextual e configuração de palco', 'Contextual inspector and stage settings')}
      data-testid="right-inspector-panel"
      className="nv-inspector w-64 xl:w-80 max-lg:absolute max-lg:right-0 max-lg:top-0 max-lg:bottom-0 max-lg:w-72 max-lg:max-w-[85vw] max-lg:shadow-2xl bg-[#15191c] border-l border-white/10 flex flex-col shrink-0 h-full overflow-y-auto print:hidden z-30 lg:z-20 text-zinc-100 select-none"
    >
      {/* Inspector Header matching CanvasToolbar */}
      <div className="nv-inspector-header px-4 py-4 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <span className="text-[10px] font-bold uppercase tracking-widest text-[var(--nv-brand-text)] block truncate">
            {inspectorEyebrow}
          </span>
          <h2 className="text-[15px] font-semibold tracking-[-0.025em] text-[var(--nv-text)] truncate">
            {selectedEquipment
              ? selectedEquipment.name
              : selectedConnection
              ? selectedConnection.label || selectedConnection.cableType
              : selectedArea
              ? selectedArea.label
              : selectedElement
              ? selectedElement.label || 'Elemento visual'
              : selectedLabel
              ? selectedLabel.text
              : 'Configuração e Resumo'}
          </h2>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {hasSelection && (
            <button
              type="button"
              onClick={() => {
                setConfirmDeleteConn(false);
                onClearSelection();
              }}
              title={label("Limpar seleção", "Clear selection")}
              aria-label={label("Limpar seleção", "Clear selection")}
              className="p-1.5 rounded-lg bg-[#191c20] hover:bg-white/10 text-zinc-400 hover:text-white transition"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onToggleCollapse}
            title={label("Recolher inspetor", "Collapse inspector")}
            aria-label={label("Recolher inspetor", "Collapse inspector")}
            className="p-1.5 rounded-lg bg-[#191c20] hover:bg-white/10 text-zinc-300 hover:text-white transition min-h-[30px] min-w-[30px] flex items-center justify-center"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="p-4 space-y-5 flex-1">
        {/* 1. SELECTED EQUIPMENT INSPECTOR */}
        {selectedEquipment && (
          <div className="space-y-4" data-testid="inspector-equipment">
            <div className="space-y-3">
              <div>
                <label
                  htmlFor="inspEqName"
                  className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-400 mb-1"
                >
                  {label('Nome', 'Name')}
                </label>
                <input
                  id="inspEqName"
                  data-testid="inspector-equipment-name"
                  type="text"
                  value={selectedEquipment.name}
                  onChange={e => updateEquipment(selectedEquipment.id, { name: e.target.value })}
                  className="w-full px-3 py-2 bg-[#181b1f] border border-white/10 focus:border-[var(--nv-brand)] rounded-lg text-xs text-white focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="inspEqId"
                  className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-400 mb-1"
                >
                  {label('Identificação / Modelo', 'ID / Model')}
                </label>
                <input
                  id="inspEqId"
                  type="text"
                  value={selectedEquipment.identification}
                  onChange={e =>
                    updateEquipment(selectedEquipment.id, { identification: e.target.value })
                  }
                  placeholder={label("Ex.: Canal 1, Suporte, Modelo...", "E.g. Channel 1, Stand, Model...")}
                  className="w-full px-3 py-2 bg-[#181b1f] border border-white/10 focus:border-[var(--nv-brand)] rounded-lg text-xs text-white focus:outline-none"
                />
              </div>

              <div>
                <span className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-400 mb-1">
                  {label('Responsável', 'Owner')}
                </span>
                <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#181b1f] border border-white/10 rounded-lg">
                  <button
                    type="button"
                    onClick={() =>
                      updateEquipment(selectedEquipment.id, {
                        owner: 'artista',
                        color: '#2563eb',
                      })
                    }
                    className={`py-1.5 rounded-md text-xs font-medium transition ${
                      selectedEquipment.owner === 'artista'
                        ? 'bg-[var(--nv-brand)] text-white font-semibold'
                        : 'text-zinc-300 hover:bg-white/5'
                    }`}
                  >
                    {label('Artista / Banda', 'Artist / Band')}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateEquipment(selectedEquipment.id, {
                        owner: 'casa',
                        color: '#0f766e',
                      })
                    }
                    className={`py-1.5 rounded-md text-xs font-medium transition ${
                      selectedEquipment.owner === 'casa'
                        ? 'bg-teal-500 text-black font-semibold'
                        : 'text-zinc-300 hover:bg-white/5'
                    }`}
                  >
                    {label('Casa', 'Venue')}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label
                    htmlFor="inspEqCat"
                    className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-400 mb-1"
                  >
                    {label('Categoria', 'Category')}
                  </label>
                  <select
                    id="inspEqCat"
                    value={selectedEquipment.category}
                    onChange={e => updateEquipment(selectedEquipment.id, { category: e.target.value })}
                    className="w-full px-2.5 py-2 bg-[#181b1f] border border-white/10 rounded-lg text-xs text-zinc-100"
                  >
                    {state.categories.map(cat => (
                      <option key={cat.id} value={cat.id}>
                        {cat.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="inspEqQty"
                    className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-400 mb-1"
                  >
                    {label('Qtd.', 'Qty.')}
                  </label>
                  <input
                    id="inspEqQty"
                    type="number"
                    min={1}
                    value={selectedEquipment.quantity}
                    onChange={e =>
                      updateEquipment(selectedEquipment.id, {
                        quantity: Math.max(1, parseInt(e.target.value, 10) || 1),
                      })
                    }
                    className="w-full px-2.5 py-2 bg-[#181b1f] border border-white/10 rounded-lg text-xs text-zinc-100 tabular-nums"
                  />
                </div>
              </div>
            </div>

            {/* Power / Drum / Outlet Socket Configuration */}
            {(() => {
              const eqSym =
                selectedEquipment.symbol ||
                inferDefaultSymbol(selectedEquipment.name, selectedEquipment.category);
              const isOutlet = isPowerOutletEquipment(selectedEquipment);
              const showSyncWarning =
                pendingPortSync && pendingPortSync.equipmentId === selectedEquipment.id;

              if (isOutlet) {
                const usage = getPowerSocketUsage(selectedEquipment, state.connections);
                return (
                  <div
                    data-testid="inspector-outlet-config"
                    className="pt-3 border-t border-white/10 space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-amber-300 flex items-center gap-1">
                        <Zap className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{label('Entradas da tomada', 'Outlet inputs')}</span>
                      </span>
                      <span className="text-[10px] font-mono text-zinc-400 tabular-nums">
                        {usage.occupiedCount}/{usage.total} oc. · {usage.availableCount} liv.
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 bg-[#181b1f] border border-white/8 rounded-lg px-2.5 py-2 text-xs">
                      <label htmlFor="inspOutletSockets" className="text-zinc-300 font-medium">
                        {label('Qtd. de entradas AC', 'AC sockets')}
                      </label>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            applyPortSyncResult(
                              syncPowerOutletSockets(
                                selectedEquipment,
                                Math.max(1, usage.total - 1),
                                state.connections
                              ),
                              `Reduzir para ${Math.max(1, usage.total - 1)} entrada(s) desconectará cabo(s) ativo(s).`
                            )
                          }
                          aria-label={label('Diminuir entradas', 'Decrease sockets')}
                          className="w-6 h-6 rounded bg-[#121417] hover:bg-white/10 border border-white/10 font-bold"
                        >
                          -
                        </button>
                        <input
                          id="inspOutletSockets"
                          data-testid="inspector-outlet-sockets-input"
                          type="number"
                          min={1}
                          max={24}
                          value={usage.total}
                          onChange={e => {
                            const val = Math.max(1, Math.min(24, parseInt(e.target.value, 10) || 1));
                            applyPortSyncResult(
                              syncPowerOutletSockets(selectedEquipment, val, state.connections),
                              `Reduzir para ${val} entrada(s) desconectará cabo(s) ativo(s).`
                            );
                          }}
                          className="w-12 px-1.5 py-1 bg-[#121417] border border-white/10 rounded text-center font-mono text-xs tabular-nums"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            applyPortSyncResult(
                              syncPowerOutletSockets(
                                selectedEquipment,
                                Math.min(24, usage.total + 1),
                                state.connections
                              ),
                              ''
                            )
                          }
                          aria-label={label('Aumentar entradas', 'Increase sockets')}
                          className="w-6 h-6 rounded bg-[#121417] hover:bg-white/10 border border-white/10 font-bold"
                        >
                          +
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1 max-h-32 overflow-y-auto pr-1">
                      {usage.sockets.map(({ port, occupiedBy }) => {
                        const dst = occupiedBy
                          ? state.equipments.find(e => e.id === occupiedBy.destEquipmentId)
                          : null;
                        return (
                          <div
                            key={port.id}
                            className="flex items-center justify-between gap-2 px-2.5 py-1 rounded-md bg-[#181b1f] border border-white/8 text-[11px]"
                          >
                            <span className="text-zinc-200 truncate">{port.name}</span>
                            <span
                              className={`font-mono text-[10px] px-1.5 py-0.5 rounded shrink-0 ${
                                occupiedBy
                                  ? 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                                  : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                              }`}
                            >
                              {occupiedBy ? `Ocupada · ${dst?.name || 'Eq.'}` : 'Livre'}
                            </span>
                          </div>
                        );
                      })}
                    </div>



                    {showSyncWarning && (
                      <div
                        role="alert"
                        className="p-2.5 rounded-lg bg-amber-950/70 border border-amber-500/45 text-amber-200 text-[11px] space-y-2"
                      >
                        <p className="flex items-start gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                          <span>
                            {pendingPortSync.message} ({pendingPortSync.result.affectedConnections.length} conexão(ões)).
                          </span>
                        </p>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPendingPortSync(null)}
                            className="flex-1 py-1 rounded bg-[#181b1f] border border-white/10 text-zinc-200"
                          >
                            {label('Cancelar', 'Cancel')}
                          </button>
                          <button
                            type="button"
                            onClick={confirmPendingPortSync}
                            className="flex-1 py-1 rounded bg-amber-500 text-black font-semibold"
                          >
                            {label('Aplicar', 'Apply')}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              }

              if (eqSym === 'drums') {
                const drumCfg = getEffectiveDrumConfig(selectedEquipment);
                const applyDrum = (nextCfg: DrumConfiguration) =>
                  applyPortSyncResult(
                    syncDrumDynamicPorts(selectedEquipment, nextCfg, state.connections),
                    'Alterar microfones ou energia da bateria desconectará cabos existentes.'
                  );

                return (
                  <div
                    data-testid="inspector-drum-config"
                    className="pt-3 border-t border-white/10 space-y-3"
                  >
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400 block">
                      {label('Configuração da Bateria', 'Drum kit configuration')}
                    </span>

                    {/* {label('A. Alimentação elétrica', 'A. Power supply')} */}
                    <div className="p-2.5 rounded-lg bg-[#181b1f] border border-white/8 space-y-2 text-xs">
                      <span className="text-[11px] font-semibold text-amber-300 flex items-center gap-1">
                        <Zap className="w-3.5 h-3.5" aria-hidden="true" />
                        A. Alimentação elétrica
                      </span>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            applyDrum({ ...drumCfg, needsPower: false, powerCount: 0 })
                          }
                          className={`py-1 rounded text-[11px] font-medium border transition ${
                            !drumCfg.needsPower
                              ? 'bg-[var(--nv-brand)] border-[var(--nv-brand)] text-white font-semibold'
                              : 'bg-[#121417] border-white/10 text-zinc-300'
                          }`}
                        >
                          {label('Não precisa', 'Not required')}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            applyDrum({
                              ...drumCfg,
                              needsPower: true,
                              powerCount: Math.max(1, drumCfg.powerCount || 1),
                            })
                          }
                          className={`py-1 rounded text-[11px] font-medium border transition ${
                            drumCfg.needsPower
                              ? 'bg-amber-400 border-amber-400 text-black font-semibold'
                              : 'bg-[#121417] border-white/10 text-zinc-300'
                          }`}
                        >
                          {label('Sim (AC)', 'Yes (AC)')}
                        </button>
                      </div>
                      {drumCfg.needsPower && (
                        <div className="flex items-center justify-between gap-2 pt-0.5">
                          <label htmlFor="inspDrumPwrQty" className="text-[11px] text-zinc-400">
                            {label('Qtd. tomadas AC:', 'AC sockets:')}
                          </label>
                          <input
                            id="inspDrumPwrQty"
                            data-testid="inspector-drum-power-count"
                            type="number"
                            min={1}
                            max={12}
                            value={drumCfg.powerCount}
                            onChange={e =>
                              applyDrum({
                                ...drumCfg,
                                needsPower: true,
                                powerCount: Math.max(1, Math.min(12, parseInt(e.target.value, 10) || 1)),
                              })
                            }
                            className="w-14 px-2 py-1 bg-[#121417] border border-white/10 rounded text-xs text-zinc-100 tabular-nums"
                          />
                        </div>
                      )}
                    </div>

                    {/* {label('B. Microfonação', 'B. Microphones')} */}
                    <div className="p-2.5 rounded-lg bg-[#181b1f] border border-white/8 space-y-2 text-xs">
                      <span className="text-[11px] font-semibold text-emerald-300 flex items-center gap-1">
                        <Mic className="w-3.5 h-3.5" aria-hidden="true" />
                        B. Microfonação
                      </span>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => applyDrum({ ...drumCfg, isMicd: false, micCount: 0 })}
                          className={`py-1 rounded text-[11px] font-medium border transition ${
                            !drumCfg.isMicd
                              ? 'bg-[var(--nv-brand)] border-[var(--nv-brand)] text-white font-semibold'
                              : 'bg-[#121417] border-white/10 text-zinc-300'
                          }`}
                        >
                          {label('Não microfonada', 'Not miked')}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            applyDrum({
                              ...drumCfg,
                              isMicd: true,
                              micCount: Math.max(1, drumCfg.micCount || 4),
                            })
                          }
                          className={`py-1 rounded text-[11px] font-medium border transition ${
                            drumCfg.isMicd
                              ? 'bg-[var(--nv-brand)] border-[var(--nv-brand)] text-white font-semibold'
                              : 'bg-[#121417] border-white/10 text-zinc-300'
                          }`}
                        >
                          {label('Sim (XLR)', 'Yes (XLR)')}
                        </button>
                      </div>
                      {drumCfg.isMicd && (
                        <div className="flex items-center justify-between gap-2 pt-0.5">
                          <label htmlFor="inspDrumMicQty" className="text-[11px] text-zinc-400">
                            {label('Qtd. microfones:', 'Microphone count:')}
                          </label>
                          <input
                            id="inspDrumMicQty"
                            data-testid="inspector-drum-mic-count"
                            type="number"
                            min={1}
                            max={24}
                            value={drumCfg.micCount}
                            onChange={e =>
                              applyDrum({
                                ...drumCfg,
                                isMicd: true,
                                micCount: Math.max(1, Math.min(24, parseInt(e.target.value, 10) || 1)),
                              })
                            }
                            className="w-14 px-2 py-1 bg-[#121417] border border-white/10 rounded text-xs text-zinc-100 tabular-nums"
                          />
                        </div>
                      )}
                    </div>

                    {/* C. Configuração física do kit */}
                    {(() => {
                      const detailed = drumCfg.detailedConfig || {
                        kitType: 'acoustic' as const,
                        kickPedal: 'single' as const,
                        components: [] as DetailedDrumComponentItem[],
                      };
                      const updateDetailed = (patch: Partial<typeof detailed>) =>
                        applyDrum({ ...drumCfg, detailedConfig: { ...detailed, ...patch } });
                      const addComponent = (type: DrumComponentType) => {
                        const labels: Record<DrumComponentType, string> = {
                          tom: 'Tom',
                          snare: 'Caixa',
                          kick: 'Bumbo',
                          cymbal: 'Prato',
                          other: 'Outro componente',
                        };
                        const item: DetailedDrumComponentItem = {
                          id: `drum-part-${Date.now().toString(36)}`,
                          type,
                          name: labels[type],
                          ...(type === 'cymbal' ? { subtype: 'crash' as CymbalSubtype } : {}),
                        };
                        updateDetailed({ components: [...detailed.components, item] });
                      };
                      const updateComponent = (id: string, patch: Partial<DetailedDrumComponentItem>) =>
                        updateDetailed({
                          components: detailed.components.map(item => item.id === id ? { ...item, ...patch } : item),
                        });
                      const removeComponent = (id: string) =>
                        updateDetailed({ components: detailed.components.filter(item => item.id !== id) });
                      return (
                        <div data-testid="inspector-drum-detailed-config" className="p-2.5 rounded-lg bg-[#181b1f] border border-white/8 space-y-3 text-xs">
                          <span className="text-[11px] font-semibold text-zinc-200 block">{label('C. Componentes e montagem', 'C. Components & setup')}</span>
                          <div className="grid grid-cols-2 gap-2">
                            <label className="space-y-1">
                              <span className="block text-[10px] text-zinc-400">{label('Tipo de kit', 'Kit type')}</span>
                              <select aria-label={label("Tipo de bateria", "Drum kit type")} value={detailed.kitType} onChange={e => updateDetailed({ kitType: e.target.value as 'acoustic' | 'electronic' })} className="w-full rounded bg-[#121417] border border-white/10 px-2 py-1.5 text-zinc-100">
                                <option value="acoustic">{label("Acústica", "Acoustic")}</option>
                                <option value="electronic">{label("Eletrônica", "Electronic")}</option>
                              </select>
                            </label>
                            <label className="space-y-1">
                              <span className="block text-[10px] text-zinc-400">{label('Pedal do bumbo', 'Kick pedal')}</span>
                              <select aria-label={label("Pedal do bumbo", "Kick pedal")} value={detailed.kickPedal} onChange={e => updateDetailed({ kickPedal: e.target.value as 'single' | 'double' })} className="w-full rounded bg-[#121417] border border-white/10 px-2 py-1.5 text-zinc-100">
                                <option value="single">{label("Simples", "Single")}</option>
                                <option value="double">{label("Duplo", "Double")}</option>
                              </select>
                            </label>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] text-zinc-400">{label('Peças do kit', 'Kit components')} ({detailed.components.length})</span>
                            <div className="flex flex-wrap gap-1">
                              {(['tom', 'snare', 'kick', 'cymbal', 'other'] as DrumComponentType[]).map(type => (
                                <button key={type} type="button" onClick={() => addComponent(type)} className="px-2 py-1 rounded border border-white/10 bg-[#24282d] text-[10px] text-zinc-200 hover:bg-[#30363d]">
                                  + {type === 'tom' ? 'Tom' : type === 'snare' ? 'Caixa' : type === 'kick' ? 'Bumbo' : type === 'cymbal' ? 'Prato' : 'Outro'}
                                </button>
                              ))}
                            </div>
                          </div>
                          {detailed.components.length === 0 ? (
                            <p className="text-[10px] text-[var(--nv-text-subtle)]">{label('Adicione as peças presentes no kit para documentar a montagem.', 'Add the components included in the kit to document the setup.')}</p>
                          ) : (
                            <div className="space-y-2">
                              {detailed.components.map((item, index) => (
                                <div key={item.id} className="rounded border border-white/8 bg-[#121417] p-2 space-y-1.5">
                                  <div className="flex items-center gap-1.5">
                                    <span className="text-[10px] text-[var(--nv-text-subtle)] w-5">{index + 1}.</span>
                                    <input aria-label={`Nome da peça ${index + 1}`} value={item.name} onChange={e => updateComponent(item.id, { name: e.target.value })} className="min-w-0 flex-1 rounded bg-[#202429] border border-white/10 px-2 py-1 text-zinc-100" />
                                    <button type="button" aria-label={label(`Remover peça ${index + 1}`, `Remove component ${index + 1}`)} onClick={() => removeComponent(item.id)} className="p-1 text-zinc-400 hover:text-red-400"><X className="w-3.5 h-3.5" /></button>
                                  </div>
                                  <div className="grid grid-cols-2 gap-1.5">
                                    <select aria-label={`Tipo da peça ${index + 1}`} value={item.type} onChange={e => updateComponent(item.id, { type: e.target.value as DrumComponentType, subtype: e.target.value === 'cymbal' ? 'crash' : undefined })} className="rounded bg-[#202429] border border-white/10 px-2 py-1 text-zinc-200">
                                      <option value="tom">{label("Tom", "Tom")}</option><option value="snare">{label("Caixa", "Snare")}</option><option value="kick">{label("Bumbo", "Kick drum")}</option><option value="cymbal">{label("Prato", "Cymbal")}</option><option value="other">{label("Outro", "Other")}</option>
                                    </select>
                                    <input aria-label={`Tamanho da peça ${index + 1}`} value={item.size || ''} onChange={e => updateComponent(item.id, { size: e.target.value })} placeholder='Tamanho (ex. 10")' className="min-w-0 rounded bg-[#202429] border border-white/10 px-2 py-1 text-zinc-200" />
                                  </div>
                                  {item.type === 'cymbal' && (
                                    <select aria-label={`Tipo de prato ${index + 1}`} value={item.subtype || 'crash'} onChange={e => updateComponent(item.id, { subtype: e.target.value as CymbalSubtype })} className="w-full rounded bg-[#202429] border border-white/10 px-2 py-1 text-zinc-200">
                                      <option value="hihat">Hi-hat</option><option value="crash">Crash</option><option value="ride">Ride</option><option value="splash">Splash</option><option value="china">China</option><option value="custom">{label("Personalizado", "Custom")}</option>
                                    </select>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                          <p className="text-[10px] text-[var(--nv-text-subtle)]">{label('A lista descreve a montagem física; microfonação e energia continuam configuradas separadamente.', 'This list describes the physical setup; microphones and power are configured separately.')}</p>
                        </div>
                      );
                    })()}

                    {showSyncWarning && (
                      <div
                        role="alert"
                        data-testid="inspector-sync-warning"
                        className="p-2.5 rounded-lg bg-amber-950/70 border border-amber-500/45 text-amber-200 text-[11px] space-y-2"
                      >
                        <p className="flex items-start gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                          <span>
                            {pendingPortSync.message} ({pendingPortSync.result.affectedConnections.length} conexão(ões)).
                          </span>
                        </p>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPendingPortSync(null)}
                            className="flex-1 py-1 rounded bg-[#181b1f] border border-white/10 text-zinc-200"
                          >
                            {label('Cancelar', 'Cancel')}
                          </button>
                          <button
                            type="button"
                            onClick={confirmPendingPortSync}
                            className="flex-1 py-1 rounded bg-amber-500 text-black font-semibold"
                          >
                            Aplicar e desconectar
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              }

              const isAcoustic = isAcousticGuitarEquipment(selectedEquipment);
              const acousticCfg = isAcoustic
                ? getEffectiveAcousticGuitarConfig(selectedEquipment)
                : null;
              const applyAcousticChange = (nextCfg: AcousticGuitarConfig) => {
                const check = syncAcousticGuitarPorts(selectedEquipment, nextCfg, state.connections);
                if (check.affectedConnections.length > 0) {
                  setPendingAcousticSync({
                    equipmentId: selectedEquipment.id,
                    config: nextCfg,
                    affectedCount: check.affectedConnections.length,
                  });
                  return;
                }
                setPendingAcousticSync(null);
                setState(prev =>
                  applyAcousticGuitarConfigToRiderState(prev, selectedEquipment.id, nextCfg).nextState
                );
              };

              // Standard non-outlet equipment: Alimentação elétrica
              const powerPortsCount = selectedEquipment.ports.filter(
                p => p.signalType === 'power' && p.direction === 'input'
              ).length;
              const reqPower = selectedEquipment.requiresPower ?? powerPortsCount > 0;
              const pwrQty = reqPower
                ? Math.max(1, selectedEquipment.powerCount ?? (powerPortsCount || 1))
                : 0;

              return (
                <>
                  {isAcoustic && acousticCfg && (
                    <div
                      data-testid="inspector-acoustic-guitar-config"
                      className="pt-3 border-t border-white/10 space-y-2.5"
                    >
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--nv-brand-text)] block">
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
                            data-testid={`inspector-guitar-string-${opt.id}`}
                            onClick={() => applyAcousticChange({ ...acousticCfg, stringType: opt.id })}
                            className={`py-1 rounded text-[11px] font-medium border transition ${
                              acousticCfg.stringType === opt.id
                                ? 'bg-[var(--nv-brand)] border-[var(--nv-brand)] text-white font-semibold'
                                : 'bg-[#181b1f] border-white/10 text-zinc-300'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>

                      <div className="grid grid-cols-3 gap-1">
                        {(
                          [
                            { id: 'mic', label: 'Mic' },
                            { id: 'line', label: 'Linha' },
                            { id: 'both', label: 'Ambos' },
                          ] as { id: AcousticGuitarCaptureMethod; label: string }[]
                        ).map(opt => (
                          <button
                            key={opt.id}
                            type="button"
                            data-testid={`inspector-guitar-capture-${opt.id}`}
                            onClick={() =>
                              applyAcousticChange({
                                ...acousticCfg,
                                captureMethod: opt.id,
                                micCount:
                                  opt.id === 'line' ? 0 : Math.max(1, acousticCfg.micCount || 1),
                              })
                            }
                            className={`py-1 rounded text-[11px] font-medium border transition ${
                              acousticCfg.captureMethod === opt.id
                                ? 'bg-[var(--nv-brand)] border-[var(--nv-brand)] text-white font-semibold'
                                : 'bg-[#181b1f] border-white/10 text-zinc-300'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>

                      {(acousticCfg.captureMethod === 'mic' ||
                        acousticCfg.captureMethod === 'both') && (
                        <div className="p-2 rounded-lg bg-[#181b1f] border border-white/8 space-y-2 text-[11px]">
                          <div className="flex items-center justify-between gap-2">
                            <label htmlFor="inspAgMicQty" className="text-zinc-300">
                              Qtd. microfones:
                            </label>
                            <input
                              id="inspAgMicQty"
                              data-testid="inspector-guitar-mic-count"
                              type="number"
                              min={1}
                              max={8}
                              value={Math.max(1, acousticCfg.micCount || 1)}
                              onChange={e =>
                                applyAcousticChange({
                                  ...acousticCfg,
                                  micCount: Math.max(1, Math.min(8, parseInt(e.target.value, 10) || 1)),
                                })
                              }
                              className="w-14 px-2 py-1 bg-[#121417] border border-white/10 rounded text-xs text-white text-center tabular-nums"
                            />
                          </div>
                          <label className="flex items-center gap-1.5 text-zinc-300 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(acousticCfg.requiresPhantomPower)}
                              onChange={e =>
                                applyAcousticChange({
                                  ...acousticCfg,
                                  requiresPhantomPower: e.target.checked,
                                })
                              }
                              className="accent-[var(--nv-brand)]"
                            />
                            <span>{label("Requer Phantom Power (+48V)", "Requires Phantom Power (+48V)")}</span>
                          </label>
                        </div>
                      )}

                      {(acousticCfg.captureMethod === 'line' ||
                        acousticCfg.captureMethod === 'both') && (
                        <div className="p-2 rounded-lg bg-[#181b1f] border border-white/8 text-[11px]">
                          <label className="flex items-center gap-1.5 text-zinc-300 cursor-pointer">
                            <input
                              type="checkbox"
                              data-testid="inspector-guitar-use-di"
                              checked={Boolean(acousticCfg.useDI)}
                              onChange={e =>
                                applyAcousticChange({
                                  ...acousticCfg,
                                  useDI: e.target.checked,
                                })
                              }
                              className="accent-[var(--nv-brand)]"
                            />
                            <span>{label("Usar Direct Box (DI) na saída P10", "Use a Direct Box (DI) on the 1/4-inch output")}</span>
                          </label>
                        </div>
                      )}

                      {pendingAcousticSync &&
                        pendingAcousticSync.equipmentId === selectedEquipment.id && (
                          <div
                            role="alert"
                            data-testid="inspector-acoustic-sync-warning"
                            className="p-2.5 rounded-lg bg-amber-950/70 border border-amber-500/45 text-amber-200 text-[11px] space-y-2"
                          >
                            <p className="flex items-start gap-1.5">
                              <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                              <span>
                                Essa alteração removerá {pendingAcousticSync.affectedCount} porta(s) com cabo conectado e atualizará a tabela de cabos.
                              </span>
                            </p>
                            <div className="flex gap-1.5">
                              <button
                                type="button"
                                onClick={() => setPendingAcousticSync(null)}
                                className="flex-1 py-1 rounded bg-[#181b1f] border border-white/10 text-zinc-200"
                              >
                                Cancelar
                              </button>
                              <button
                                type="button"
                                data-testid="confirm-inspector-acoustic-sync"
                                onClick={() => {
                                  const pending = pendingAcousticSync;
                                  setPendingAcousticSync(null);
                                  setState(prev =>
                                    applyAcousticGuitarConfigToRiderState(
                                      prev,
                                      pending.equipmentId,
                                      pending.config
                                    ).nextState
                                  );
                                }}
                                className="flex-1 py-1 rounded bg-amber-500 text-black font-semibold"
                              >
                                Aplicar e atualizar
                              </button>
                            </div>
                          </div>
                        )}
                    </div>
                  )}
                <div
                  data-testid="inspector-power-config"
                  className="pt-3 border-t border-white/10 space-y-2"
                >
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-amber-300 flex items-center gap-1">
                    <Zap className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{label("Alimentação elétrica", "Power supply")}</span>
                  </span>
                  <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#181b1f] border border-white/10 rounded-lg">
                    <button
                      type="button"
                      onClick={() =>
                        applyPortSyncResult(
                          syncEquipmentPowerPorts(selectedEquipment, false, 0, state.connections),
                          'Remover alimentação elétrica desconectará cabo(s) de energia ativos.'
                        )
                      }
                      className={`py-1 rounded text-[11px] font-medium transition ${
                        !reqPower
                          ? 'bg-[var(--nv-brand)] text-white font-semibold'
                          : 'text-zinc-300 hover:bg-white/5'
                      }`}
                    >
                      Não precisa
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        applyPortSyncResult(
                          syncEquipmentPowerPorts(
                            selectedEquipment,
                            true,
                            Math.max(1, pwrQty || 1),
                            state.connections
                          ),
                          ''
                        )
                      }
                      className={`py-1 rounded text-[11px] font-medium transition ${
                        reqPower
                          ? 'bg-amber-400 text-black font-semibold'
                          : 'text-zinc-300 hover:bg-white/5'
                      }`}
                    >
                      Precisa (AC)
                    </button>
                  </div>
                  {reqPower && (
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <label htmlFor="inspEqPwrCount" className="text-[11px] text-zinc-400">
                        {label('Conexões de energia:', 'Power connections:')}
                      </label>
                      <input
                        id="inspEqPwrCount"
                        data-testid="inspector-power-count"
                        type="number"
                        min={1}
                        max={12}
                        value={pwrQty}
                        onChange={e => {
                          const nextVal = Math.max(
                            1,
                            Math.min(12, parseInt(e.target.value, 10) || 1)
                          );
                          applyPortSyncResult(
                            syncEquipmentPowerPorts(
                              selectedEquipment,
                              true,
                              nextVal,
                              state.connections
                            ),
                            `Reduzir para ${nextVal} entrada(s) AC desconectará cabo(s) ativos.`
                          );
                        }}
                        className="w-16 px-2 py-1 bg-[#181b1f] border border-white/10 rounded text-xs text-zinc-100 tabular-nums"
                      />
                    </div>
                  )}
                  {showSyncWarning && (
                    <div
                      role="alert"
                      data-testid="inspector-sync-warning"
                      className="p-2.5 rounded-lg bg-amber-950/70 border border-amber-500/45 text-amber-200 text-[11px] space-y-2"
                    >
                      <p className="flex items-start gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                        <span>
                          {pendingPortSync.message} ({pendingPortSync.result.affectedConnections.length} conexão(ões)).
                        </span>
                      </p>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPendingPortSync(null)}
                          className="flex-1 py-1 rounded bg-[#181b1f] border border-white/10 text-zinc-200"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          onClick={confirmPendingPortSync}
                          className="flex-1 py-1 rounded bg-amber-500 text-black font-semibold"
                        >
                          Aplicar e desconectar
                        </button>
                      </div>
                    </div>
                  )}
                </div>
                </>
              );
            })()}

            {/* Available Ports */}
            <div className="pt-3 border-t border-white/10 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                  Portas disponíveis ({selectedEquipment.ports.length})
                </span>
                <button
                  type="button"
                  onClick={onOpenEquipmentsOverlay}
                  className="text-[11px] text-[var(--nv-brand-text)] hover:underline font-medium"
                >
                  {label('Gerenciar portas', 'Manage ports')}
                </button>
              </div>
              {selectedEquipment.ports.length > 0 ? (
                <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                  {selectedEquipment.ports.map(port => (
                    <div
                      key={port.id}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#181b1f] border border-white/8 text-[11px]"
                    >
                      <span className="text-zinc-200 font-medium truncate">
                        {port.direction === 'output'
                          ? 'SAÍDA'
                          : port.direction === 'input'
                          ? 'ENTRADA'
                          : 'I/O'}{' '}
                        · {port.name}
                      </span>
                      <span
                        className={`font-mono text-[10px] px-1.5 py-0.5 rounded border shrink-0 ${
                          port.signalType === 'power'
                            ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                            : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                        }`}
                      >
                        {port.connectorType || 'N/E'}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-[var(--nv-text-subtle)] bg-[#181b1f] border border-white/5 rounded-lg px-3 py-2">
                  {label('Sem portas elétricas/áudio cadastradas.', 'No power/audio ports registered.')}
                </p>
              )}
            </div>

            {/* Linked Connections */}
            <div className="pt-3 border-t border-white/10 space-y-2">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                Conexões ({equipmentConnections.length})
              </span>
              {equipmentConnections.length > 0 ? (
                <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                  {equipmentConnections.map(conn => {
                    const src = state.equipments.find(e => e.id === conn.sourceEquipmentId);
                    const dst = state.equipments.find(e => e.id === conn.destEquipmentId);
                    return (
                      <button
                        key={conn.id}
                        type="button"
                        onClick={() => onSelectConnection(conn.id)}
                        className="w-full text-left px-2.5 py-2 rounded-lg bg-[#181b1f] hover:bg-[#20242a] border border-white/8 transition space-y-0.5"
                      >
                        <div className="text-xs font-semibold text-zinc-100 truncate">
                          {src?.name || label('Origem', 'Source')} → {dst?.name || label('Destino', 'Destination')}
                        </div>
                        <div className="text-[10px] text-zinc-400 truncate">
                          {conn.cableType}
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="text-[11px] text-[var(--nv-text-subtle)]">{label('Nenhuma conexão neste item.', 'No connections for this item.')}</p>
              )}
            </div>

            {/* Independent Width & Height, Rotation & Actions */}
            <div className="pt-3 border-t border-white/10 space-y-2.5">
              {(() => {
                const effectiveBox = getEffectiveEquipmentBoxPct(
                  selectedEquipment,
                  state.stageConfig.compactMode
                );
                const hasCustomDims =
                  selectedEquipment.widthPct != null ||
                  selectedEquipment.heightPct != null ||
                  (selectedEquipment.scale ?? 1) !== 1;
                return (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-zinc-400">{label('Dimensões livres', 'Free dimensions')}</span>
                      {hasCustomDims && (
                        <button
                          type="button"
                          data-testid="inspector-dimensions-reset"
                          onClick={() =>
                            updateEquipment(selectedEquipment.id, {
                              widthPct: undefined,
                              heightPct: undefined,
                              scale: undefined,
                            })
                          }
                          className="text-[10px] font-medium text-emerald-400 hover:text-emerald-300 transition"
                        >
                          {label('Padrão', 'Default')}
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-zinc-400">{label('Largura', 'Width')}</span>
                          <span
                            data-testid="inspector-equipment-width-value"
                            className="font-mono tabular-nums text-zinc-200"
                          >
                            {effectiveBox.widthPct.toFixed(1)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          aria-label={label('Largura do equipamento', 'Equipment width')}
                          data-testid="inspector-width-slider"
                          min={MIN_EQUIPMENT_WIDTH_PCT}
                          max={MAX_EQUIPMENT_WIDTH_PCT}
                          step={0.5}
                          value={effectiveBox.widthPct}
                          onChange={e =>
                            updateEquipment(selectedEquipment.id, {
                              widthPct: clampEquipmentWidthPct(Number(e.target.value)),
                              heightPct: selectedEquipment.heightPct ?? effectiveBox.heightPct,
                              scale: undefined,
                            })
                          }
                          className="w-full accent-[var(--nv-brand)]"
                        />
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            data-testid="inspector-width-dec"
                            onClick={() =>
                              updateEquipment(selectedEquipment.id, {
                                widthPct: clampEquipmentWidthPct(effectiveBox.widthPct - 2),
                                heightPct: selectedEquipment.heightPct ?? effectiveBox.heightPct,
                                scale: undefined,
                              })
                            }
                            className="w-6 h-5 rounded bg-[#181b1f] hover:bg-white/10 border border-white/10 font-bold text-[11px] leading-none"
                          >
                            -
                          </button>
                          <button
                            type="button"
                            data-testid="inspector-width-inc"
                            onClick={() =>
                              updateEquipment(selectedEquipment.id, {
                                widthPct: clampEquipmentWidthPct(effectiveBox.widthPct + 2),
                                heightPct: selectedEquipment.heightPct ?? effectiveBox.heightPct,
                                scale: undefined,
                              })
                            }
                            className="w-6 h-5 rounded bg-[#181b1f] hover:bg-white/10 border border-white/10 font-bold text-[11px] leading-none"
                          >
                            +
                          </button>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-zinc-400">{label('Altura', 'Height')}</span>
                          <span
                            data-testid="inspector-equipment-height-value"
                            className="font-mono tabular-nums text-zinc-200"
                          >
                            {effectiveBox.heightPct.toFixed(1)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          aria-label={label('Altura do equipamento', 'Equipment height')}
                          data-testid="inspector-height-slider"
                          min={MIN_EQUIPMENT_HEIGHT_PCT}
                          max={MAX_EQUIPMENT_HEIGHT_PCT}
                          step={0.5}
                          value={effectiveBox.heightPct}
                          onChange={e =>
                            updateEquipment(selectedEquipment.id, {
                              widthPct: selectedEquipment.widthPct ?? effectiveBox.widthPct,
                              heightPct: clampEquipmentHeightPct(Number(e.target.value)),
                              scale: undefined,
                            })
                          }
                          className="w-full accent-[var(--nv-brand)]"
                        />
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            data-testid="inspector-height-dec"
                            onClick={() =>
                              updateEquipment(selectedEquipment.id, {
                                widthPct: selectedEquipment.widthPct ?? effectiveBox.widthPct,
                                heightPct: clampEquipmentHeightPct(effectiveBox.heightPct - 2),
                                scale: undefined,
                              })
                            }
                            className="w-6 h-5 rounded bg-[#181b1f] hover:bg-white/10 border border-white/10 font-bold text-[11px] leading-none"
                          >
                            -
                          </button>
                          <button
                            type="button"
                            data-testid="inspector-height-inc"
                            onClick={() =>
                              updateEquipment(selectedEquipment.id, {
                                widthPct: selectedEquipment.widthPct ?? effectiveBox.widthPct,
                                heightPct: clampEquipmentHeightPct(effectiveBox.heightPct + 2),
                                scale: undefined,
                              })
                            }
                            className="w-6 h-5 rounded bg-[#181b1f] hover:bg-white/10 border border-white/10 font-bold text-[11px] leading-none"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}

              <div className="flex items-center justify-between text-xs">
                <span className="text-zinc-400">{label('Rotação', 'Rotation')}</span>
                <button
                  type="button"
                  onClick={() =>
                    updateEquipment(selectedEquipment.id, {
                      rotation: ((selectedEquipment.rotation ?? 0) + 90) % 360,
                    })
                  }
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#181b1f] hover:bg-white/10 border border-white/10 text-[11px] font-mono tabular-nums"
                >
                  <RotateCw className="w-3 h-3" />
                  <span>{selectedEquipment.rotation ?? 0}°</span>
                </button>
              </div>

              <div className="flex items-center gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => duplicateEquipment(selectedEquipment)}
                  className="flex-1 py-2 px-2.5 rounded-lg bg-[#181b1f] hover:bg-white/10 border border-white/10 text-xs font-medium flex items-center justify-center gap-1.5"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>{label('Duplicar', 'Duplicate')}</span>
                </button>
                {selectedEquipment.quantity > 1 && (
                  <button
                    type="button"
                    onClick={() => splitEquipment(selectedEquipment)}
                    className="py-2 px-2.5 rounded-lg bg-emerald-500/12 hover:bg-emerald-500/20 border border-emerald-500/35 text-emerald-300 text-xs font-medium flex items-center justify-center gap-1"
                    title={label("Separar unidades no palco", "Split units on stage")}
                  >
                    <Split className="w-3.5 h-3.5" />
                    <span>{selectedEquipment.quantity}×</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (
                      isPowerOutletEquipment(selectedEquipment) &&
                      equipmentConnections.length > 0 &&
                      !confirmDeleteOutlet
                    ) {
                      setConfirmDeleteOutlet(true);
                      return;
                    }
                    setConfirmDeleteOutlet(false);
                    deleteEquipment(selectedEquipment);
                  }}
                  aria-label={label("Excluir equipamento", "Delete equipment")}
                  title={label("Excluir equipamento", "Delete equipment")}
                  className="py-2 px-2.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 text-xs font-medium flex items-center justify-center"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>

              {confirmDeleteOutlet && (
                <div
                  role="alert"
                  className="p-2.5 rounded-lg bg-rose-950/70 border border-rose-500/40 text-rose-200 text-[11px] space-y-2"
                >
                  <p>
                    Esta tomada alimenta {equipmentConnections.length} equipamento(s). Excluir mesmo assim?
                  </p>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteOutlet(false)}
                      className="flex-1 py-1 rounded bg-[#181b1f] border border-white/10 text-zinc-200"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmDeleteOutlet(false);
                        deleteEquipment(selectedEquipment);
                      }}
                      className="flex-1 py-1 rounded bg-rose-600 text-white font-semibold"
                    >
                      {label('Excluir tomada', 'Delete outlet')}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* 2. SELECTED CONNECTION INSPECTOR */}
        {selectedConnection && (
          <div className="space-y-4" data-testid="inspector-connection">
            {(() => {
              const srcEq = state.equipments.find(e => e.id === selectedConnection.sourceEquipmentId);
              const dstEq = state.equipments.find(e => e.id === selectedConnection.destEquipmentId);
              const srcPort = srcEq?.ports.find(p => p.id === selectedConnection.sourcePortId);
              const dstPort = dstEq?.ports.find(p => p.id === selectedConnection.destPortId);
              return (
                <div className="space-y-3">
                  <div className="p-3 rounded-xl bg-[#181b1f] border border-white/10 space-y-2 text-xs">
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-[var(--nv-text-subtle)] block">
                        Origem
                      </span>
                      <span className="font-semibold text-white">
                        {srcEq?.name || 'Removido'}
                      </span>
                      {srcPort && (
                        <span className="text-zinc-400 block text-[11px]">
                          {srcPort.name} ({srcPort.connectorType})
                        </span>
                      )}
                    </div>
                    <div className="border-t border-white/8 pt-2">
                      <span className="text-[10px] uppercase tracking-wider text-[var(--nv-text-subtle)] block">
                        Destino
                      </span>
                      <span className="font-semibold text-white">
                        {dstEq?.name || 'Removido'}
                      </span>
                      {dstPort && (
                        <span className="text-zinc-400 block text-[11px]">
                          {dstPort.name} ({dstPort.connectorType})
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="space-y-1.5 text-xs">
                    <div className="flex justify-between py-1.5 border-b border-white/8">
                      <span className="text-zinc-400">{label('Cabo:', 'Cable:')}</span>
                      <span className="text-zinc-100 font-medium text-right">
                        {selectedConnection.cableType}
                      </span>
                    </div>
                    <div className="flex justify-between py-1.5 border-b border-white/8">
                      <span className="text-zinc-400">{label('Sinal:', 'Signal:')}</span>
                      <span className="font-mono text-emerald-300 uppercase">
                        {selectedConnection.signalType}
                      </span>
                    </div>
                    {selectedConnection.length && (
                      <div className="flex justify-between py-1.5 border-b border-white/8">
                        <span className="text-zinc-400">{label('Comprimento:', 'Length:')}</span>
                        <span className="text-zinc-100">{selectedConnection.length}</span>
                      </div>
                    )}
                    {selectedConnection.notes && (
                      <div className="py-1.5">
                        <span className="text-zinc-400 block mb-0.5">{label('Observações:', 'Notes:')}</span>
                        <p className="text-zinc-200 text-[11px]">{selectedConnection.notes}</p>
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenConnectionEditor(selectedConnection.id)}
                    className="w-full py-2.5 px-3 rounded-lg bg-[var(--nv-brand)] hover:bg-[var(--nv-brand-hover)] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>{label('Editar conexão e validar', 'Edit connection & validate')}</span>
                  </button>

                  {selectedConnection.waypoints && selectedConnection.waypoints.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setState(prev => ({
                          ...prev,
                          connections: prev.connections.map(c =>
                            c.id === selectedConnection.id
                              ? { ...c, waypoints: undefined, routeMode: 'auto' }
                              : c
                          ),
                        }))
                      }
                      className="w-full py-2 px-3 rounded-lg bg-[#181b1f] hover:bg-white/10 border border-white/10 text-zinc-200 text-xs font-medium"
                    >
                      {label('Restaurar trajeto automático', 'Restore automatic route')}
                    </button>
                  )}

                  {!confirmDeleteConn ? (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteConn(true)}
                      className="w-full py-2 px-3 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 text-xs font-medium flex items-center justify-center gap-1.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{label('Excluir conexão', 'Delete connection')}</span>
                    </button>
                  ) : (
                    <div className="p-2.5 rounded-lg bg-rose-950/60 border border-rose-500/40 space-y-2 text-xs">
                      <p className="text-rose-200 font-medium">{label('Confirmar exclusão do cabo?', 'Confirm cable deletion?')}</p>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteConn(false)}
                          className="flex-1 py-1.5 rounded bg-[#181b1f] border border-white/10 text-zinc-200"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setState(prev => ({
                              ...prev,
                              connections: prev.connections.filter(
                                c => c.id !== selectedConnection.id
                              ),
                            }));
                            setConfirmDeleteConn(false);
                            onClearSelection();
                          }}
                          className="flex-1 py-1.5 rounded bg-rose-600 hover:bg-rose-500 text-white font-semibold"
                        >
                          Excluir
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        )}

        {/* 3. SELECTED ROUTE AREA INSPECTOR (Evitar / Corredor) */}
        {selectedArea && (
          <div className="space-y-4" data-testid="inspector-route-area">
            <div>
              <label
                htmlFor="inspAreaLabel"
                className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-400 mb-1"
              >
                Nome da área no mapa
              </label>
              <input
                id="inspAreaLabel"
                data-testid="inspector-area-label"
                type="text"
                value={selectedArea.label}
                onChange={e => updateArea(selectedArea.id, { label: e.target.value })}
                placeholder={label("Ex.: Passagem de músicos, Área reservada...", "E.g. Musician access, Reserved area...")}
                className="w-full px-3 py-2 bg-[#181b1f] border border-white/10 focus:border-[var(--nv-brand)] rounded-lg text-xs text-white focus:outline-none"
              />
            </div>

            <div>
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-400 mb-1">
                Função de roteamento
              </span>
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#181b1f] border border-white/10 rounded-lg">
                <button
                  type="button"
                  onClick={() => updateArea(selectedArea.id, { kind: 'avoid' })}
                  className={`py-1.5 rounded-md text-xs font-medium transition ${
                    selectedArea.kind === 'avoid'
                      ? 'bg-amber-400 text-black font-semibold'
                      : 'text-zinc-300 hover:bg-white/5'
                  }`}
                >
                  Evitar cabos
                </button>
                <button
                  type="button"
                  onClick={() => updateArea(selectedArea.id, { kind: 'corridor' })}
                  className={`py-1.5 rounded-md text-xs font-medium transition ${
                    selectedArea.kind === 'corridor'
                      ? 'bg-cyan-400 text-black font-semibold'
                      : 'text-zinc-300 hover:bg-white/5'
                  }`}
                >
                  Corredor
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div>
                <label className="block text-[10px] text-zinc-400 mb-1">
                  Largura ({Math.round(selectedArea.width)}%)
                </label>
                <input
                  type="range"
                  min={5}
                  max={70}
                  value={selectedArea.width}
                  onChange={e =>
                    updateArea(selectedArea.id, {
                      width: Math.min(96 - selectedArea.x, Number(e.target.value)),
                    })
                  }
                  className="w-full accent-[var(--nv-brand)]"
                />
              </div>
              <div>
                <label className="block text-[10px] text-zinc-400 mb-1">
                  Altura ({Math.round(selectedArea.height)}%)
                </label>
                <input
                  type="range"
                  min={5}
                  max={70}
                  value={selectedArea.height}
                  onChange={e =>
                    updateArea(selectedArea.id, {
                      height: Math.min(96 - selectedArea.y, Number(e.target.value)),
                    })
                  }
                  className="w-full accent-[var(--nv-brand)]"
                />
              </div>
            </div>

            <p className="text-[11px] text-zinc-400">
              {label('Arraste as alças na borda da área no mapa para redimensionar livremente em qualquer direção.', 'Drag the handles on the area border in the map to resize freely in any direction.')}
            </p>

            <button
              type="button"
              onClick={() => deleteArea(selectedArea.id)}
              className="w-full py-2 px-3 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 text-xs font-medium flex items-center justify-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{label('Remover área', 'Remove area')}</span>
            </button>
          </div>
        )}

        {/* 4. SELECTED STAGE ELEMENT INSPECTOR */}
        {selectedElement && (
          <div className="space-y-4" data-testid="inspector-stage-element">
            {selectedElement.type === 'text' ? (
              <>
                <div>
                  <label
                    htmlFor="inspElemFreeText"
                    className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-400 mb-1"
                  >
                    Texto livre
                  </label>
                  <textarea
                    id="inspElemFreeText"
                    data-testid="inspector-free-text-input"
                    rows={3}
                    value={selectedElement.label}
                    onChange={e => updateElement(selectedElement.id, { label: e.target.value })}
                    placeholder={label("Digite o texto para o palco...", "Enter text for the stage...")}
                    className="w-full px-3 py-2 bg-[#181b1f] border border-white/10 focus:border-[var(--nv-brand)] rounded-lg text-xs text-white focus:outline-none resize-y"
                  />
                </div>

                <div>
                  <label
                    htmlFor="inspFreeTextSize"
                    className="block text-[10px] text-zinc-400 mb-1"
                  >
                    Tamanho da fonte ({selectedElement.fontSize ?? 14}px)
                  </label>
                  <input
                    id="inspFreeTextSize"
                    data-testid="inspector-free-text-size"
                    type="range"
                    min={MIN_FREE_TEXT_FONT_SIZE}
                    max={MAX_FREE_TEXT_FONT_SIZE}
                    value={selectedElement.fontSize ?? 14}
                    onChange={e =>
                      updateElement(selectedElement.id, { fontSize: Number(e.target.value) })
                    }
                    className="w-full accent-[var(--nv-brand)]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <span className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-400 mb-1">
                      Alinhamento
                    </span>
                    <div className="grid grid-cols-3 gap-1 p-1 bg-[#181b1f] border border-white/10 rounded-lg">
                      {(
                        [
                          { id: 'left', label: 'Esquerda', icon: AlignLeft },
                          { id: 'center', label: 'Centro', icon: AlignCenter },
                          { id: 'right', label: 'Direita', icon: AlignRight },
                        ] as const
                      ).map(opt => {
                        const AlignIcon = opt.icon;
                        const active = (selectedElement.textAlign || 'center') === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            data-testid={`inspector-free-text-align-${opt.id}`}
                            aria-label={`Alinhar à ${opt.label.toLowerCase()}`}
                            onClick={() =>
                              updateElement(selectedElement.id, { textAlign: opt.id })
                            }
                            className={`py-1.5 rounded flex items-center justify-center transition ${
                              active
                                ? 'bg-[var(--nv-brand)] text-white'
                                : 'text-zinc-300 hover:bg-white/5'
                            }`}
                          >
                            <AlignIcon className="w-3.5 h-3.5" />
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <span className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-400 mb-1">
                      Estilo
                    </span>
                    <div className="grid grid-cols-2 gap-1 p-1 bg-[#181b1f] border border-white/10 rounded-lg">
                      <button
                        type="button"
                        data-testid="inspector-free-text-weight-normal"
                        onClick={() =>
                          updateElement(selectedElement.id, { fontWeight: 'normal' })
                        }
                        className={`py-1 rounded text-[11px] transition ${
                          selectedElement.fontWeight === 'normal'
                            ? 'bg-[var(--nv-brand)] text-white font-semibold'
                            : 'text-zinc-300 hover:bg-white/5'
                        }`}
                      >
                        Normal
                      </button>
                      <button
                        type="button"
                        data-testid="inspector-free-text-weight-bold"
                        onClick={() =>
                          updateElement(selectedElement.id, { fontWeight: 'bold' })
                        }
                        className={`py-1 rounded text-[11px] font-bold transition ${
                          (selectedElement.fontWeight || 'bold') === 'bold'
                            ? 'bg-[var(--nv-brand)] text-white'
                            : 'text-zinc-300 hover:bg-white/5'
                        }`}
                      >
                        Negrito
                      </button>
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <div>
                <label
                  htmlFor="inspElemLabel"
                  className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-400 mb-1"
                >
                  Rótulo do elemento
                </label>
                <input
                  id="inspElemLabel"
                  data-testid="inspector-element-label"
                  type="text"
                  value={selectedElement.label}
                  onChange={e => updateElement(selectedElement.id, { label: e.target.value })}
                  placeholder={label("Sem rótulo (opcional)", "No label (optional)")}
                  className="w-full px-3 py-2 bg-[#181b1f] border border-white/10 focus:border-[var(--nv-brand)] rounded-lg text-xs text-white focus:outline-none"
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div>
                <label className="block text-[10px] text-zinc-400 mb-1">
                  {selectedElement.type === 'text' ? 'Largura caixa' : 'Largura'} (
                  {Math.round(selectedElement.widthPct)}%)
                </label>
                <input
                  type="range"
                  min={3}
                  max={65}
                  value={selectedElement.widthPct}
                  onChange={e =>
                    updateElement(selectedElement.id, { widthPct: Number(e.target.value) })
                  }
                  className="w-full accent-[var(--nv-brand)]"
                />
              </div>
              <div>
                <label className="block text-[10px] text-zinc-400 mb-1">
                  Altura ({Math.round(selectedElement.heightPct)}%)
                </label>
                <input
                  type="range"
                  min={3}
                  max={65}
                  value={selectedElement.heightPct}
                  onChange={e =>
                    updateElement(selectedElement.id, { heightPct: Number(e.target.value) })
                  }
                  className="w-full accent-[var(--nv-brand)]"
                />
              </div>
            </div>

            <div className="flex items-center justify-between text-xs">
              <span className="text-zinc-400">{label("Rotação", "Rotation")}</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    updateElement(selectedElement.id, {
                      rotation: (selectedElement.rotation + 315) % 360,
                    })
                  }
                  className="px-2 py-1 rounded bg-[#181b1f] border border-white/10 hover:bg-white/10 text-[11px]"
                >
                  -45°
                </button>
                <span className="font-mono text-[11px] w-9 text-center tabular-nums">
                  {selectedElement.rotation}°
                </span>
                <button
                  type="button"
                  onClick={() =>
                    updateElement(selectedElement.id, {
                      rotation: (selectedElement.rotation + 45) % 360,
                    })
                  }
                  className="px-2 py-1 rounded bg-[#181b1f] border border-white/10 hover:bg-white/10 text-[11px]"
                >
                  +45°
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                Cor
              </span>
              <div className="flex items-center gap-1.5 flex-wrap">
                {STAGE_ELEMENT_COLORS.map(hex => (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`Cor ${hex}`}
                    onClick={() => updateElement(selectedElement.id, { color: hex })}
                    style={{ backgroundColor: hex }}
                    className={`w-5 h-5 rounded-full border-2 transition ${
                      selectedElement.color.toLowerCase() === hex.toLowerCase()
                        ? 'border-white scale-110'
                        : 'border-transparent'
                    }`}
                  />
                ))}
                <input
                  type="color"
                  aria-label="Cor personalizada"
                  value={selectedElement.color}
                  onChange={e => updateElement(selectedElement.id, { color: e.target.value })}
                  className="w-6 h-6 rounded border border-white/20 cursor-pointer p-0 bg-[#181b1f]"
                />
              </div>
            </div>

            <div className="flex items-center gap-1.5 pt-2 border-t border-white/10">
              <button
                type="button"
                onClick={() => duplicateElement(selectedElement)}
                className="flex-1 py-2 px-2.5 rounded-lg bg-[#181b1f] hover:bg-white/10 border border-white/10 text-xs font-medium flex items-center justify-center gap-1.5"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{label("Duplicar", "Duplicate")}</span>
              </button>
              <button
                type="button"
                onClick={() => deleteElement(selectedElement.id)}
                className="py-2 px-2.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 text-xs font-medium flex items-center justify-center"
                aria-label="Excluir elemento"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* 5. SELECTED STAGE LABEL INSPECTOR */}
        {selectedLabel && (
          <div className="space-y-4" data-testid="inspector-stage-label">
            <div>
              <label
                htmlFor="inspLabelText"
                className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-400 mb-1"
              >
                Texto de disposição / área
              </label>
              <input
                id="inspLabelText"
                data-testid="inspector-stage-label-text"
                type="text"
                value={selectedLabel.text}
                onChange={e => updateStageLabel(selectedLabel.id, { text: e.target.value })}
                className="w-full px-3 py-2 bg-[#181b1f] border border-white/10 focus:border-[var(--nv-brand)] rounded-lg text-xs text-white focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-between text-[11px] font-mono text-zinc-400 tabular-nums">
              <span>X: {Math.round(selectedLabel.x)}%</span>
              <span>Y: {Math.round(selectedLabel.y)}%</span>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setState(prev => ({
                    ...prev,
                    stageConfig: { ...prev.stageConfig, stageLabels: undefined },
                  }));
                  onClearSelection();
                }}
                className="flex-1 py-2 px-2.5 rounded-lg bg-[#181b1f] hover:bg-white/10 border border-white/10 text-zinc-200 text-xs font-medium flex items-center justify-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{label('Padrão', 'Default')}</span>
              </button>
              {effectiveLabels.length > 1 && (
                <button
                  type="button"
                  onClick={() => deleteStageLabel(selectedLabel.id)}
                  className="py-2 px-3 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 text-xs font-medium"
                >
                  Remover
                </button>
              )}
            </div>
          </div>
        )}

        {/* 6. DEFAULT STAGE & PROJECT OVERVIEW (when nothing selected) */}
        {!hasSelection && (
          <div className="space-y-5">
            {/* Stage Format & Custom Areas */}
            <div className="space-y-3">
              <label
                htmlFor="inspStageType"
                className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-400"
              >
                Formato do palco
              </label>
              <select
                id="inspStageType"
                data-testid="stage-type-select"
                value={state.stageConfig.stageType || 'italian'}
                onChange={e =>
                  setState(prev => ({
                    ...prev,
                    stageConfig: {
                      ...prev.stageConfig,
                      stageType: e.target.value as StageConfig['stageType'],
                      stageLabels: undefined,
                    },
                  }))
                }
                className="w-full px-3 py-2 bg-[#181b1f] border border-white/10 focus:border-[var(--nv-brand)] rounded-lg text-xs text-white focus:outline-none"
              >
                {stageTypes.map(st => (
                  <option key={st.id} value={st.id}>
                    {st.label}
                  </option>
                ))}
              </select>

              {/* Custom & Movable Stage Labels Manager */}
              <div className="pt-2 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                    Textos e regiões ({effectiveLabels.length})
                  </span>
                </div>

                <div className="flex gap-1.5">
                  <input
                    type="text"
                    aria-label={label("Novo texto de área ou plateia", "New area or audience label")}
                    data-testid="custom-stage-label-input"
                    value={newCustomLabelText}
                    onChange={e => setNewCustomLabelText(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addStageLabel(newCustomLabelText);
                      }
                    }}
                    placeholder="Ex.: Plateia lateral, Fundo..."
                    className="flex-1 min-w-0 px-2.5 py-1.5 bg-[#181b1f] border border-white/10 focus:border-[var(--nv-brand)] rounded-lg text-xs text-white focus:outline-none"
                  />
                  <button
                    type="button"
                    data-testid="add-custom-stage-label-btn"
                    onClick={() => addStageLabel(newCustomLabelText)}
                    className="px-2.5 py-1.5 rounded-lg bg-[var(--nv-brand)] hover:bg-[var(--nv-brand-hover)] text-white text-xs font-semibold flex items-center gap-1 shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{label('Texto', 'Text')}</span>
                  </button>
                </div>

                {state.stageConfig.stageType === 'custom' && (
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {['Plateia aqui', 'Área reservada', 'Circulação'].map(preset => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() =>
                          preset === 'Circulação'
                            ? onAddRouteArea('avoid', 'Área de circulação')
                            : addStageLabel(preset)
                        }
                        className="text-[10px] px-2 py-1 rounded-md bg-[#181b1f] hover:bg-[#22262b] border border-white/10 text-zinc-300"
                      >
                        + {preset}
                      </button>
                    ))}
                  </div>
                )}

                <div className="space-y-1 max-h-32 overflow-y-auto pr-1">
                  {effectiveLabels.map(lbl => (
                    <div
                      key={lbl.id}
                      className="flex items-center gap-1.5 bg-[#181b1f] border border-white/8 rounded-lg px-2 py-1"
                    >
                      <input
                        type="text"
                        aria-label={`Editar texto ${lbl.text}`}
                        value={lbl.text}
                        onChange={e => updateStageLabel(lbl.id, { text: e.target.value })}
                        className="flex-1 min-w-0 bg-transparent text-[11px] text-zinc-200 focus:outline-none"
                      />
                      {effectiveLabels.length > 1 && (
                        <button
                          type="button"
                          onClick={() => deleteStageLabel(lbl.id)}
                          aria-label={`Remover ${lbl.text}`}
                          className="text-[var(--nv-text-subtle)] hover:text-rose-400 p-0.5"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Project Summary */}
            <div className="pt-4 border-t border-white/10 space-y-2.5">
              <h3 className="text-[10px] font-semibold text-zinc-400 uppercase tracking-widest">
                Resumo do Projeto
              </h3>
              <div className="space-y-2 text-xs text-zinc-300">
                <div className="flex justify-between py-1.5 border-b border-white/8">
                  <span className="text-zinc-400">{label('Artista / Banda', 'Artist / Band')}</span>
                  <strong className="text-white truncate max-w-[140px]">
                    {state.showDetails.artistName || 'Não definido'}
                  </strong>
                </div>
                <div className="flex justify-between py-1.5 border-b border-white/8">
                  <span className="text-zinc-400">{label('Equipamentos no palco', 'Equipment on stage')}</span>
                  <strong className="font-mono text-white tabular-nums">
                    {state.equipments.filter(e => e.positioned !== false).length} /{' '}
                    {state.equipments.length}
                  </strong>
                </div>
                <div className="flex justify-between py-1.5 border-b border-white/8">
                  <span className="text-zinc-400">{label('Conexões de cabos', 'Cable connections')}</span>
                  <strong className="font-mono text-white tabular-nums">
                    {state.connections.length}
                  </strong>
                </div>
                <div className="flex justify-between py-1.5">
                  <span className="text-zinc-400">{label('Elementos & áreas', 'Elements & areas')}</span>
                  <strong className="font-mono text-white tabular-nums">
                    {(state.stageElements?.length || 0) + (state.stageConfig.routeAreas?.length || 0)}
                  </strong>
                </div>
              </div>

              <p className="text-[11px] text-[var(--nv-text-subtle)] leading-relaxed pt-1">
                {label('Clique em qualquer equipamento, cabo, área ou texto no palco para editar suas propriedades aqui.', 'Select any equipment, cable, area or text on the stage to edit its properties here.')}
              </p>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
