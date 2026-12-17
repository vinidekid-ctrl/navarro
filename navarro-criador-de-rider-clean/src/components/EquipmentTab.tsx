import React, { useState } from 'react';
import {
  AcousticGuitarCaptureMethod,
  AcousticGuitarConfig,
  AcousticGuitarStringType,
  CategoryDefinition,
  DrumConfiguration,
  EquipmentItem,
  EquipmentPort,
  EquipmentSymbol,
  PortDirection,
  RiderState,
  SignalType,
} from '../types';
import {
  ensureEquipmentDefaultPorts,
  getEffectiveAcousticGuitarConfig,
  getEffectiveDrumConfig,
  getPowerSocketUsage,
  inferDefaultRequiresPower,
  inferDefaultSymbol,
  isAcousticGuitarEquipment,
  splitEquipmentIntoUnits,
  syncAcousticGuitarPorts,
  syncDrumDynamicPorts,
  syncEquipmentPowerPorts,
  syncPowerOutletSockets,
} from '../utils/connectionLogic';
import { applyAcousticGuitarConfigToRiderState } from '../utils/templateLibrary';
import { EquipmentSymbolSvg, SYMBOL_OPTIONS } from './EquipmentSymbolSvg';
import { Plus, Trash2, Edit3, Copy, X, Layers, Split, Mic, Zap, AlertTriangle } from 'lucide-react';

interface EquipmentTabProps {
  state: RiderState;
  setState: React.Dispatch<React.SetStateAction<RiderState>>;
  language?: 'pt' | 'en';
}

const SIGNAL_OPTIONS: { value: SignalType; label: string }[] = [
  { value: 'audio', label: 'Áudio' },
  { value: 'mic', label: 'Microfone' },
  { value: 'instrument', label: 'Instrumento' },
  { value: 'line', label: 'Linha' },
  { value: 'midi', label: 'MIDI' },
  { value: 'usb', label: 'USB / Dados' },
  { value: 'digital', label: 'Digital / Rede' },
  { value: 'power', label: 'Energia' },
  { value: 'video', label: 'Vídeo' },
  { value: 'other', label: 'Outro' },
  { value: 'nao_especificado', label: 'Não especificado' },
];

const CONNECTOR_OPTIONS = [
  'Não especificado',
  'XLR',
  'P10',
  'P2',
  'RCA',
  'Speakon',
  'MIDI 5-pin',
  'USB-C',
  'USB-B',
  'USB-A',
  'IEC',
  'Tomada 2P+T',
  'PowerCON',
  'RJ45 / EtherCON',
  'HDMI',
  'Outro',
];

const inputCls =
  'w-full px-3 py-2 bg-[#1b1f24] border border-[#2c3138] rounded-lg text-sm text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-[#C94B45]/50 focus:border-[#C94B45]';

export const EquipmentTab: React.FC<EquipmentTabProps> = ({ state, setState, language = 'pt' }) => {
  const label = (pt: string, en: string) => language === 'en' ? en : pt;
  const [filterOwner, setFilterOwner] = useState<'all' | 'artista' | 'casa'>('all');
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [filterGroup, setFilterGroup] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formError, setFormError] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Explicit drum, acoustic guitar, power, and outlet configuration state in modal
  const [drumMicd, setDrumMicd] = useState(false);
  const [drumMicCount, setDrumMicCount] = useState(4);
  const [acousticCfg, setAcousticCfg] = useState<AcousticGuitarConfig>({
    stringType: 'steel',
    captureMethod: 'mic',
    micCount: 1,
    requiresPhantomPower: false,
    useDI: false,
  });
  const [requiresPower, setRequiresPower] = useState(false);
  const [powerCount, setPowerCount] = useState(1);
  const [powerSocketsCount, setPowerSocketsCount] = useState(4);
  const [pendingSyncConfirm, setPendingSyncConfirm] = useState<{
    nextEquipment: EquipmentItem;
    affectedIds: string[];
  } | null>(null);

  const [isCatModalOpen, setIsCatModalOpen] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategorySymbol, setNewCategorySymbol] = useState<EquipmentSymbol>('generic');

  const [formData, setFormData] = useState<Omit<EquipmentItem, 'id'>>({
    name: '',
    category: state.categories[0]?.id || 'instrumentos',
    symbol: 'guitar',
    quantity: 1,
    identification: '',
    group: '',
    owner: 'artista',
    x: 50,
    y: 50,
    scale: 1,
    rotation: 0,
    positioned: true,
    color: '#C94B45',
    ports: [],
    notes: '',
  });

  const existingGroups = Array.from(
    new Set(state.equipments.map(e => (e.group || '').trim()).filter(Boolean))
  );

  const openCreateModal = () => {
    const idx = state.equipments.length;
    setEditingId(null);
    setFormError('');
    setPendingSyncConfirm(null);
    setDrumMicd(false);
    setDrumMicCount(4);
    setAcousticCfg({
      stringType: 'steel',
      captureMethod: 'mic',
      micCount: 1,
      requiresPhantomPower: false,
      useDI: false,
    });
    setRequiresPower(inferDefaultRequiresPower('guitar'));
    setPowerCount(1);
    setPowerSocketsCount(4);
    setFormData({
      name: '',
      category: state.categories[0]?.id || 'instrumentos',
      symbol: 'guitar',
      quantity: 1,
      identification: '',
      group: '',
      owner: 'artista',
      x: 18 + (idx % 4) * 20,
      y: 30 + (Math.floor(idx / 4) % 3) * 24,
      scale: 1,
      rotation: 0,
      positioned: true,
      color: '#C94B45',
      requiresPower: false,
      powerCount: 0,
      ports: [],
      notes: '',
    });
    setIsModalOpen(true);
  };

  const openEditModal = (item: EquipmentItem) => {
    const sym = item.symbol || inferDefaultSymbol(item.name, item.category);
    setEditingId(item.id);
    setFormError('');
    setPendingSyncConfirm(null);

    if (sym === 'drums') {
      const cfg = getEffectiveDrumConfig(item);
      setDrumMicd(cfg.isMicd);
      setDrumMicCount(cfg.isMicd ? cfg.micCount : 4);
      setRequiresPower(cfg.needsPower);
      setPowerCount(cfg.needsPower ? cfg.powerCount : 1);
      setPowerSocketsCount(4);
    } else if (sym === 'power') {
      const usage = getPowerSocketUsage(item, state.connections);
      setDrumMicd(false);
      setDrumMicCount(4);
      setRequiresPower(false);
      setPowerCount(0);
      setPowerSocketsCount(Math.max(1, usage.total || item.powerSocketsCount || 4));
    } else {
      const pwrPorts = item.ports.filter(p => p.signalType === 'power' && p.direction === 'input');
      const hasPwr = item.requiresPower ?? pwrPorts.length > 0;
      setDrumMicd(false);
      setDrumMicCount(4);
      setRequiresPower(hasPwr);
      setPowerCount(hasPwr ? Math.max(1, item.powerCount ?? (pwrPorts.length || 1)) : 1);
      setPowerSocketsCount(4);
    }

    if (isAcousticGuitarEquipment(item)) {
      setAcousticCfg(getEffectiveAcousticGuitarConfig(item));
    } else {
      setAcousticCfg({
        stringType: 'steel',
        captureMethod: 'mic',
        micCount: 1,
        requiresPhantomPower: false,
        useDI: false,
      });
    }

    setFormData({
      name: item.name,
      category: item.category,
      symbol: sym,
      quantity: item.quantity,
      identification: item.identification,
      group: item.group || '',
      owner: item.owner,
      x: item.x,
      y: item.y,
      widthPct: item.widthPct,
      heightPct: item.heightPct,
      scale: item.scale ?? 1,
      rotation: item.rotation ?? 0,
      positioned: item.positioned ?? true,
      color: item.color || '#C94B45',
      requiresPower: item.requiresPower,
      powerCount: item.powerCount,
      powerSocketsCount: item.powerSocketsCount,
      drumConfig: item.drumConfig ? { ...item.drumConfig } : undefined,
      acousticGuitarConfig: item.acousticGuitarConfig
        ? { ...item.acousticGuitarConfig }
        : undefined,
      ports: JSON.parse(JSON.stringify(item.ports)),
      notes: item.notes || '',
    });
    setIsModalOpen(true);
  };

  const handleDuplicate = (item: EquipmentItem) => {
    const newItem: EquipmentItem = {
      ...JSON.parse(JSON.stringify(item)),
      id: 'eq-' + Date.now().toString(36),
      name: `${item.name} (Cópia)`,
      x: Math.min(90, item.x + 6),
      y: Math.min(90, item.y + 6),
      ports: item.ports.map((p, idx) => ({
        ...p,
        id: `p-${Date.now().toString(36)}-${idx}`,
      })),
    };
    setState(prev => ({ ...prev, equipments: [...prev.equipments, newItem] }));
  };

  const handleSplitUnits = (item: EquipmentItem) => {
    if (item.quantity <= 1) return;
    const splitItems = splitEquipmentIntoUnits(item);
    setState(prev => ({
      ...prev,
      equipments: prev.equipments.flatMap(e => (e.id === item.id ? splitItems : [e])),
    }));
  };

  const handleDeleteConfirmed = (itemId: string) => {
    setConfirmDeleteId(null);
    setState(prev => ({
      ...prev,
      equipments: prev.equipments.filter(e => e.id !== itemId),
      connections: prev.connections.filter(
        c => c.sourceEquipmentId !== itemId && c.destEquipmentId !== itemId
      ),
    }));
  };

  const handleAddPort = () => {
    setFormData(prev => ({
      ...prev,
      ports: [
        ...prev.ports,
        {
          id: 'p-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 5),
          name: `Ponto ${prev.ports.length + 1}`,
          direction: 'output',
          signalType: 'nao_especificado',
          connectorType: 'Não especificado',
        },
      ],
    }));
  };

  const syncModalDrumState = (nextNeedsPower: boolean, nextPowerQty: number, nextMicd: boolean, nextMicQty: number) => {
    setRequiresPower(nextNeedsPower);
    setPowerCount(nextPowerQty);
    setDrumMicd(nextMicd);
    setDrumMicCount(nextMicQty);
    setPendingSyncConfirm(null);
    if (editingId || formData.ports.length > 0) {
      const cfg: DrumConfiguration = {
        needsPower: nextNeedsPower,
        powerCount: nextNeedsPower ? nextPowerQty : 0,
        isMicd: nextMicd,
        micCount: nextMicd ? nextMicQty : 0,
      };
      const res = syncDrumDynamicPorts(
        { ...formData, id: editingId || 'draft' },
        cfg,
        state.connections
      );
      setFormData(prev => ({
        ...prev,
        requiresPower: res.equipment.requiresPower,
        powerCount: res.equipment.powerCount,
        drumConfig: res.equipment.drumConfig,
        ports: res.equipment.ports,
      }));
    }
  };

  const syncModalPowerState = (nextRequires: boolean, nextCount: number) => {
    setRequiresPower(nextRequires);
    setPowerCount(nextCount);
    setPendingSyncConfirm(null);
    if (editingId || formData.ports.length > 0) {
      const res = syncEquipmentPowerPorts(
        { ...formData, id: editingId || 'draft' },
        nextRequires,
        nextCount,
        state.connections
      );
      setFormData(prev => ({
        ...prev,
        requiresPower: res.equipment.requiresPower,
        powerCount: res.equipment.powerCount,
        ports: res.equipment.ports,
      }));
    }
  };

  const syncModalOutletSockets = (nextSockets: number) => {
    const safe = Math.max(1, Math.min(24, nextSockets || 1));
    setPowerSocketsCount(safe);
    setPendingSyncConfirm(null);
    if (editingId || formData.ports.length > 0) {
      const res = syncPowerOutletSockets(
        { ...formData, id: editingId || 'draft' },
        safe,
        state.connections
      );
      setFormData(prev => ({
        ...prev,
        requiresPower: false,
        powerCount: 0,
        powerSocketsCount: safe,
        ports: res.equipment.ports,
      }));
    }
  };

  const syncModalAcousticState = (nextCfg: AcousticGuitarConfig) => {
    setAcousticCfg(nextCfg);
    setPendingSyncConfirm(null);
    if (editingId || formData.ports.length > 0) {
      const res = syncAcousticGuitarPorts(
        { ...formData, id: editingId || 'draft' },
        nextCfg,
        state.connections
      );
      setFormData(prev => ({
        ...prev,
        identification: res.equipment.identification,
        acousticGuitarConfig: res.equipment.acousticGuitarConfig,
        ports: res.equipment.ports,
      }));
    } else {
      setFormData(prev => ({
        ...prev,
        acousticGuitarConfig: nextCfg,
      }));
    }
  };

  const handleRemovePort = (portId: string) => {
    setFormData(prev => ({
      ...prev,
      ports: prev.ports.filter(p => p.id !== portId),
    }));
  };

  const handlePortChange = (portId: string, field: keyof EquipmentPort, value: string) => {
    setFormData(prev => ({
      ...prev,
      ports: prev.ports.map(p => (p.id === portId ? { ...p, [field]: value } : p)),
    }));
  };

  const handleSaveEquipment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      setFormError(label('Informe o nome do equipamento.', 'Enter the equipment name.'));
      return;
    }

    const sym = formData.symbol || inferDefaultSymbol(formData.name, formData.category);
    const isAcoustic = isAcousticGuitarEquipment({
      name: formData.name,
      identification: formData.identification,
      symbol: sym,
      category: formData.category,
      acousticGuitarConfig: sym === 'guitar' ? formData.acousticGuitarConfig : undefined,
    });
    const normalizedAcoustic: AcousticGuitarConfig | undefined = isAcoustic
      ? {
          stringType: acousticCfg.stringType === 'nylon' ? 'nylon' : 'steel',
          captureMethod: acousticCfg.captureMethod,
          micCount:
            acousticCfg.captureMethod === 'line'
              ? 0
              : Math.max(1, Math.min(8, acousticCfg.micCount || 1)),
          requiresPhantomPower:
            acousticCfg.captureMethod === 'line'
              ? false
              : Boolean(acousticCfg.requiresPhantomPower),
          useDI:
            acousticCfg.captureMethod === 'mic'
              ? false
              : Boolean(acousticCfg.useDI),
        }
      : undefined;

    const cleanedData: Omit<EquipmentItem, 'id'> = {
      ...formData,
      name: formData.name.trim(),
      identification: formData.identification.trim(),
      group: formData.group?.trim() || '',
      symbol: sym,
      requiresPower: sym === 'power' ? false : requiresPower,
      powerCount: sym === 'power' ? 0 : requiresPower ? Math.max(1, powerCount) : 0,
      powerSocketsCount: sym === 'power' ? Math.max(1, powerSocketsCount) : undefined,
      drumConfig:
        sym === 'drums'
          ? {
              needsPower: requiresPower,
              powerCount: requiresPower ? Math.max(1, powerCount) : 0,
              isMicd: drumMicd,
              micCount: drumMicd ? Math.max(1, drumMicCount) : 0,
            }
          : undefined,
      acousticGuitarConfig: normalizedAcoustic,
    };

    if (editingId) {
      const nextEq: EquipmentItem = { ...cleanedData, id: editingId };
      const keptPortIds = new Set(nextEq.ports.map(p => p.id));
      const originalEq = state.equipments.find(eq => eq.id === editingId);
      const removedPortIds = new Set(
        (originalEq?.ports || []).filter(p => !keptPortIds.has(p.id)).map(p => p.id)
      );
      const affectedConns = state.connections.filter(
        c =>
          (c.sourceEquipmentId === editingId && removedPortIds.has(c.sourcePortId)) ||
          (c.destEquipmentId === editingId && removedPortIds.has(c.destPortId))
      );

      if (affectedConns.length > 0 && !pendingSyncConfirm) {
        setPendingSyncConfirm({
          nextEquipment: nextEq,
          affectedIds: affectedConns.map(c => c.id),
        });
        return;
      }

      const removeSet = new Set(affectedConns.map(c => c.id));
      const acousticChanged =
        normalizedAcoustic &&
        JSON.stringify(originalEq?.acousticGuitarConfig || null) !==
          JSON.stringify(normalizedAcoustic);

      setState(prev => {
        const updatedBase: RiderState = {
          ...prev,
          equipments: prev.equipments.map(eq => (eq.id === editingId ? nextEq : eq)),
          connections: prev.connections.filter(c => !removeSet.has(c.id)),
        };
        if (normalizedAcoustic && acousticChanged) {
          return applyAcousticGuitarConfigToRiderState(
            updatedBase,
            editingId,
            normalizedAcoustic
          ).nextState;
        }
        return updatedBase;
      });
      setPendingSyncConfirm(null);
    } else {
      const newId = 'eq-' + Date.now().toString(36);
      const baseEq: EquipmentItem = {
        ...cleanedData,
        id: newId,
      };
      const ports =
        baseEq.ports.length > 0
          ? baseEq.ports
          : ensureEquipmentDefaultPorts(baseEq, {
              drumMicCount: sym === 'drums' ? (drumMicd ? drumMicCount : 0) : undefined,
              requiresPower: sym === 'power' ? false : requiresPower,
              powerCount: requiresPower ? Math.max(1, powerCount) : 0,
              powerSocketsCount: sym === 'power' ? Math.max(1, powerSocketsCount) : undefined,
              acousticGuitarConfig: normalizedAcoustic,
            });
      const newEq: EquipmentItem = {
        ...baseEq,
        ports,
      };
      setState(prev => ({
        ...prev,
        equipments: [...prev.equipments, newEq],
      }));
    }
    setIsModalOpen(false);
  };

  const handleAddCategory = (e: React.FormEvent) => {
    e.preventDefault();
    const label = newCategoryName.trim();
    if (!label) return;
    const id = label.toLowerCase().replace(/[^a-z0-9]+/g, '_') + '_' + Date.now().toString(36).slice(-3);
    const newCat: CategoryDefinition = { id, label, defaultSymbol: newCategorySymbol };
    setState(prev => ({
      ...prev,
      categories: [...prev.categories, newCat],
    }));
    setNewCategoryName('');
  };

  const handleRenameCategory = (id: string, label: string) => {
    setState(prev => ({
      ...prev,
      categories: prev.categories.map(c => (c.id === id ? { ...c, label } : c)),
    }));
  };

  const handleDeleteCategory = (id: string) => {
    if (state.categories.length <= 1) return;
    setState(prev => ({
      ...prev,
      categories: prev.categories.filter(c => c.id !== id),
    }));
  };

  const getCategoryLabel = (catId: string) => {
    const defaultEnglish: Record<string, string> = {
      instrumentos: 'Instruments',
      microfones: 'Microphones',
      amplificadores: 'Amplifiers',
      pedais: 'Pedals / Pedalboards',
      audio: 'Audio equipment',
      digital: 'Digital equipment',
      teclados: 'Keyboards / Controllers',
      computadores: 'Computers / Playback',
      monitores: 'Monitors / Foldback',
      pa: 'PA / Console / Mixer',
      energia: 'Power / Distribution',
      suportes: 'Stands / Risers',
      outros: 'Other',
    };
    if (language === 'en' && defaultEnglish[catId]) return defaultEnglish[catId];
    return state.categories.find(c => c.id === catId)?.label || catId;
  };

  const filteredEquipments = state.equipments.filter(eq => {
    if (filterOwner !== 'all' && eq.owner !== filterOwner) return false;
    if (filterCategory !== 'all' && eq.category !== filterCategory) return false;
    if (filterGroup !== 'all' && (eq.group || '').trim() !== filterGroup) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        eq.name.toLowerCase().includes(q) ||
        eq.identification.toLowerCase().includes(q) ||
        (eq.group && eq.group.toLowerCase().includes(q)) ||
        (eq.notes && eq.notes.toLowerCase().includes(q))
      );
    }
    return true;
  });

  const isDrumSelected = formData.symbol === 'drums';
  const isAcousticSelected = isAcousticGuitarEquipment({
    name: formData.name,
    identification: formData.identification,
    symbol: formData.symbol,
    category: formData.category,
    acousticGuitarConfig: formData.symbol === 'guitar' ? formData.acousticGuitarConfig : undefined,
  });

  return (
    <div className="max-w-6xl mx-auto space-y-5 text-zinc-100">
      {/* Header */}
      <div className="bg-[#14171a] rounded-xl border border-[#23282e] p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-zinc-100">{label('Equipamentos e pontos de conexão', 'Equipment & connection points')} </h2>
          <p className="text-xs sm:text-sm text-zinc-400 mt-1">
            {label('Separe os equipamentos do artista/banda e os itens da casa, com portas técnicas geradas sob medida.', 'Separate artist/band equipment from venue-provided items, with custom technical ports.')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setIsCatModalOpen(true)}
            className="border border-[#2c3138] bg-[#1b1f24] hover:bg-[#23282e] text-zinc-200 font-medium px-3.5 py-2 rounded-lg text-sm transition flex items-center gap-2 min-h-[40px]"
          >
            <Layers className="w-4 h-4 text-zinc-400" aria-hidden="true" />
            <span>{label('Categorias', 'Categories')} </span>
          </button>

          <button
            type="button"
            onClick={openCreateModal}
            className="bg-[#C94B45] hover:bg-[#D65A53] text-[#FFFFFF] font-semibold px-4 py-2 rounded-lg text-sm transition flex items-center gap-2 min-h-[40px]"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>{label('Adicionar equipamento', 'Add equipment')} </span>
          </button>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="bg-[#14171a] rounded-xl border border-[#23282e] p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-[#0e1012] rounded-lg border border-[#23282e]" role="group" aria-label={label('Filtrar por responsável', 'Filter by owner')}>
          <button
            type="button"
            onClick={() => setFilterOwner('all')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition min-h-[34px] ${
              filterOwner === 'all' ? 'bg-[#1f242b] text-zinc-100' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {language === 'en' ? 'All' : 'Todos'} ({state.equipments.length})
          </button>
          <button
            type="button"
            onClick={() => setFilterOwner('artista')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition min-h-[34px] ${
              filterOwner === 'artista' ? 'bg-[#1f242b] text-zinc-100' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {label('Artista / Banda', 'Artist / Band')}
          </button>
          <button
            type="button"
            onClick={() => setFilterOwner('casa')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition min-h-[34px] ${
              filterOwner === 'casa' ? 'bg-[#1f242b] text-zinc-100' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {label('Fornecido pela casa', 'Provided by venue')}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label={label('Filtrar por categoria', 'Filter by category')}
            value={filterCategory}
            onChange={e => setFilterCategory(e.target.value)}
            className="px-3 py-2 bg-[#1b1f24] border border-[#2c3138] rounded-lg text-xs text-zinc-100 min-h-[38px]"
          >
            <option value="all">{label('Todas as categorias', 'All categories')} </option>
            {state.categories.map(c => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>

          {existingGroups.length > 0 && (
            <select
              aria-label={label('Filtrar por grupo', 'Filter by group')}
              value={filterGroup}
              onChange={e => setFilterGroup(e.target.value)}
              className="px-3 py-2 bg-[#1b1f24] border border-[#2c3138] rounded-lg text-xs text-zinc-100 min-h-[38px]"
            >
              <option value="all">{label('Todos os grupos', 'All groups')} </option>
              {existingGroups.map(g => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          )}

          <input
            type="search"
            aria-label={label('Buscar equipamento', 'Search equipment')}
            placeholder={label('Buscar nome, ID ou grupo...', 'Search name, ID or group...')}
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="px-3 py-2 bg-[#1b1f24] border border-[#2c3138] rounded-lg text-xs text-zinc-100 placeholder:text-zinc-400 w-48 sm:w-56 min-h-[38px]"
          />
        </div>
      </div>

      {/* Equipment List */}
      {filteredEquipments.length === 0 ? (
        <div className="bg-[#14171a] rounded-xl border border-[#23282e] p-12 text-center">
          <h3 className="text-base font-bold text-zinc-100">{label('Nenhum equipamento cadastrado nesta seleção', 'No equipment in this selection')} </h3>
          <p className="text-sm text-zinc-400 mt-1">
            {label('Adicione instrumentos, microfones, amplificadores, sistemas de retorno ou energia.', 'Add instruments, microphones, amplifiers, monitor systems or power items.')}
          </p>
          <button
            type="button"
            onClick={openCreateModal}
            className="mt-4 inline-flex items-center gap-2 bg-[#C94B45] hover:bg-[#D65A53] text-[#FFFFFF] px-4 py-2.5 rounded-lg text-sm font-semibold min-h-[42px]"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>{label('Adicionar primeiro equipamento', 'Add first equipment')} </span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredEquipments.map(eq => {
            const sym = eq.symbol || inferDefaultSymbol(eq.name, eq.category);
            const isConfirming = confirmDeleteId === eq.id;
            return (
              <article
                key={eq.id}
                className="bg-[#14171a] rounded-xl border border-[#23282e] hover:border-[#323842] transition p-4 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-zinc-400 mb-2">
                    <div className="flex items-center gap-1.5 truncate">
                      <span className={eq.owner === 'artista' ? 'text-[var(--nv-brand-text)] font-semibold' : 'text-sky-400 font-semibold'}>
                        {eq.owner === 'artista' ? label('Artista / Banda', 'Artist / Band') : label('Fornecido pela casa', 'Provided by venue')}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{getCategoryLabel(eq.category)}</span>
                      {eq.group && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">{eq.group}</span>
                        </>
                      )}
                    </div>
                    <span className="font-mono tabular-nums font-semibold text-zinc-300 shrink-0">
                      {label('Qtd:', 'Qty:')} {eq.quantity}
                    </span>
                  </div>

                  <div className="flex items-center gap-3 mb-3">
                    <div className="p-1.5 rounded-lg bg-[#1b1f24] border border-[#2c3138] shrink-0">
                      <EquipmentSymbolSvg
                        symbol={sym}
                        color={eq.color || '#C94B45'}
                        darkSurface={true}
                        className="w-12 h-9"
                      />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-zinc-100 truncate">{eq.name}</h3>
                      <p className="text-xs text-zinc-400 truncate">
                        {eq.identification || label('Identificação não informada', 'No identification provided')}
                      </p>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[#23282e]">
                    <p className="text-[11px] font-medium text-zinc-400 mb-1.5">
                      {label('Pontos de conexão', 'Connection points')} ({eq.ports.length})
                    </p>
                    {eq.ports.length > 0 ? (
                      <ul className="space-y-1 max-h-28 overflow-y-auto text-xs">
                        {eq.ports.map(port => (
                          <li key={port.id} className="flex items-center justify-between text-zinc-300 py-0.5">
                            <span className="font-medium truncate">
                              {port.direction === 'output' ? label('Saída', 'Output') : port.direction === 'input' ? label('Entrada', 'Input') : label('Bidirecional', 'Bidirectional')} · {port.name}
                            </span>
                            <span className="font-mono text-[11px] text-zinc-400 shrink-0 ml-2">
                              {port.connectorType || label('Não especificado', 'Unspecified')}
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-xs text-zinc-400">{label('Sem pontos cadastrados', 'No ports registered')} </p>
                    )}
                  </div>

                  {eq.notes && (
                    <p className="text-xs text-zinc-400 mt-3 pt-2.5 border-t border-[#23282e]">
                      {eq.notes}
                    </p>
                  )}
                </div>

                {/* Actions */}
                <div className="flex items-center justify-between gap-2 mt-4 pt-3 border-t border-[#23282e]">
                  {eq.quantity > 1 ? (
                    <button
                      type="button"
                      onClick={() => handleSplitUnits(eq)}
                      className="text-xs font-medium text-[var(--nv-brand-text)] hover:bg-[#321C1B] px-2.5 py-1.5 rounded-lg transition flex items-center gap-1 min-h-[34px]"
                      title={label('Separar quantidade em unidades individuais para posicionar no palco', 'Split quantity into individual units for stage placement')}
                    >
                      <Split className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{label('Separar', 'Split')} ({eq.quantity})</span>
                    </button>
                  ) : (
                    <span />
                  )}

                  {isConfirming ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleDeleteConfirmed(eq.id)}
                        className="px-2.5 py-1 bg-rose-600 hover:bg-rose-500 text-white rounded text-xs font-semibold"
                      >
                        {label('Confirmar', 'Confirm')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-1 bg-[#1b1f24] text-zinc-300 rounded text-xs"
                      >
                        {label('Cancelar', 'Cancel')}
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleDuplicate(eq)}
                        className="p-2 text-zinc-400 hover:text-zinc-100 hover:bg-[#1b1f24] rounded-lg transition min-h-[36px] min-w-[36px] flex items-center justify-center"
                        aria-label={`Duplicar ${eq.name}`}
                        title={label('Duplicar', 'Duplicate')}
                      >
                        <Copy className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(eq)}
                        className="p-2 text-zinc-400 hover:text-[#E06B64] hover:bg-[#1b1f24] rounded-lg transition min-h-[36px] min-w-[36px] flex items-center justify-center"
                        aria-label={`Editar ${eq.name}`}
                        title={label('Editar', 'Edit')}
                      >
                        <Edit3 className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(eq.id)}
                        className="p-2 text-zinc-400 hover:text-rose-400 hover:bg-rose-950/40 rounded-lg transition min-h-[36px] min-w-[36px] flex items-center justify-center"
                        aria-label={`Remover ${eq.name}`}
                        title={label('Remover', 'Remove')}
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Create / Edit Equipment Modal */}
      {isModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="eq-modal-title"
          className="fixed inset-0 bg-black/70 backdrop-blur-sm z-[60] flex items-center justify-center p-4"
        >
          <div className="bg-[#14171a] border border-[#2c3138] rounded-2xl shadow-2xl max-w-2xl w-full max-h-[92vh] flex flex-col overflow-hidden text-zinc-100">
            <div className="px-6 py-4 bg-[#181b1f] border-b border-[#252a30] flex items-center justify-between">
              <h3 id="eq-modal-title" className="text-base font-bold text-zinc-100">
                {editingId ? 'Editar equipamento' : 'Novo equipamento'}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                aria-label={label('Fechar modal', 'Close dialog')}
                className="text-zinc-400 hover:text-white p-1.5 rounded-lg min-h-[36px] min-w-[36px] flex items-center justify-center"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSaveEquipment} className="p-6 overflow-y-auto space-y-5 flex-1">
              {formError && (
                <div role="alert" className="p-3 bg-rose-950/60 border border-rose-500/40 text-rose-200 text-sm rounded-lg">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label htmlFor="eqName" className="block text-xs font-semibold text-zinc-300 mb-1">
                    {label('Nome do equipamento *', 'Equipment name *')}
                  </label>
                  <input
                    id="eqName"
                    type="text"
                    required
                    value={formData.name}
                    onChange={e => {
                      const nextName = e.target.value;
                      const nextSym = editingId
                        ? formData.symbol || 'generic'
                        : inferDefaultSymbol(nextName, formData.category);
                      setFormData(prev => ({
                        ...prev,
                        name: nextName,
                        symbol: editingId ? prev.symbol : nextSym,
                      }));
                      if (!editingId) {
                        setRequiresPower(inferDefaultRequiresPower(nextSym));
                      }
                    }}
                    placeholder={label("Ex.: Teclado, Microfone Vocal, Bateria Acústica...", "E.g. Keyboard, Vocal Microphone, Acoustic Drums...")}
                    className={inputCls}
                  />
                </div>

                <div>
                  <label htmlFor="eqCat" className="block text-xs font-semibold text-zinc-300 mb-1">
                    {label('Categoria', 'Category')}
                  </label>
                  <select
                    id="eqCat"
                    value={formData.category}
                    onChange={e => {
                      const catId = e.target.value;
                      const catObj = state.categories.find(c => c.id === catId);
                      const nextSym = editingId
                        ? formData.symbol || 'generic'
                        : catObj?.defaultSymbol || formData.symbol || 'generic';
                      setFormData(prev => ({
                        ...prev,
                        category: catId,
                        symbol: editingId ? prev.symbol : nextSym,
                      }));
                      if (!editingId) {
                        setRequiresPower(inferDefaultRequiresPower(nextSym));
                      }
                    }}
                    className={inputCls}
                  >
                    {state.categories.map(c => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="eqOwner" className="block text-xs font-semibold text-zinc-300 mb-1">
                    {label('Proprietário / Responsabilidade', 'Owner / Responsibility')}
                  </label>
                  <select
                    id="eqOwner"
                    value={formData.owner}
                    onChange={e => setFormData({ ...formData, owner: e.target.value as 'artista' | 'casa' })}
                    className={inputCls}
                  >
                    <option value="artista">{label('Artista / Banda', 'Artist / Band')} </option>
                    <option value="casa">{label('Fornecido pela casa', 'Provided by venue')} </option>
                  </select>
                </div>

                <div>
                  <label htmlFor="eqId" className="block text-xs font-semibold text-zinc-300 mb-1">
                    {label('Identificação / Numeração / Modelo', 'ID / Number / Model')}
                  </label>
                  <input
                    id="eqId"
                    type="text"
                    value={formData.identification}
                    onChange={e => setFormData({ ...formData, identification: e.target.value })}
                    placeholder={label('Opcional (ex.: Canal 1, Modelo X)', 'Optional (e.g. Channel 1, Model X)')}
                    className={inputCls}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="eqQty" className="block text-xs font-semibold text-zinc-300 mb-1">
                      {label('Quantidade', 'Quantity')}
                    </label>
                    <input
                      id="eqQty"
                      type="number"
                      min={1}
                      value={formData.quantity}
                      onChange={e => setFormData({ ...formData, quantity: Math.max(1, parseInt(e.target.value, 10) || 1) })}
                      className={`${inputCls} tabular-nums`}
                    />
                  </div>
                  <div>
                    <label htmlFor="eqGroup" className="block text-xs font-semibold text-zinc-300 mb-1">
                      {label('Grupo', 'Group')}
                    </label>
                    <input
                      id="eqGroup"
                      type="text"
                      value={formData.group || ''}
                      onChange={e => setFormData({ ...formData, group: e.target.value })}
                      placeholder={label('Ex.: Bateria', 'E.g. Drum kit')}
                      className={inputCls}
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="eqSymbol" className="block text-xs font-semibold text-zinc-300 mb-1">
                    {label('Forma / Símbolo no mapa', 'Shape / Map symbol')}
                  </label>
                  <div className="flex items-center gap-2">
                    <div className="p-1.5 rounded-lg bg-[#1b1f24] border border-[#2c3138] shrink-0">
                      <EquipmentSymbolSvg
                        symbol={formData.symbol || 'generic'}
                        color={formData.color || '#C94B45'}
                        darkSurface={true}
                        className="w-10 h-7"
                      />
                    </div>
                    <select
                      id="eqSymbol"
                      value={formData.symbol || 'generic'}
                      onChange={e => {
                        const nextSym = e.target.value as EquipmentSymbol;
                        setFormData({ ...formData, symbol: nextSym });
                        if (!editingId) {
                          setRequiresPower(inferDefaultRequiresPower(nextSym));
                        }
                      }}
                      className={inputCls}
                    >
                      {SYMBOL_OPTIONS.map(opt => (
                        <option key={opt.id} value={opt.id}>
                          {language === 'en' ? ({ keyboard: 'Keyboard / Piano', guitar: 'Electric / Acoustic Guitar', bass: 'Bass Guitar', drums: 'Drum Kit', microphone: 'Microphone / Stand', amp: 'Amplifier / Speaker', pedalboard: 'Pedalboard / Effects', monitor: 'Floor Monitor', laptop: 'Laptop / Computer', pad: 'Launchpad / Sampler', interface: 'Audio Interface', mixer: 'Mixer / Console', pa: 'PA Speaker', di: 'Direct Box (DI)', power: 'Power Outlet', stand: 'Stand / Riser', musician: 'Musician (Position)', generic: 'Generic (Category)' } as Record<string, string>)[opt.id] || opt.label : opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="eqColor" className="block text-xs font-semibold text-zinc-300 mb-1">
                    {label('Cor de destaque no mapa', 'Map accent color')}
                  </label>
                  <div className="flex items-center gap-3">
                    <input
                      id="eqColor"
                      type="color"
                      value={formData.color || '#C94B45'}
                      onChange={e => setFormData({ ...formData, color: e.target.value })}
                      className="w-10 h-10 rounded-lg border border-[#2c3138] cursor-pointer p-1 bg-[#1b1f24]"
                    />
                    <span className="text-xs text-zinc-400">{label('Aplicada no contorno do símbolo', 'Applied to the symbol outline')} </span>
                  </div>
                </div>
              </div>

              {/* Acoustic Drum Dual Config (Create & Edit): A. Alimentação elétrica + B. Microfonação */}
              {isDrumSelected ? (
                <div
                  data-testid="eqtab-drum-config"
                  className="p-4 rounded-xl border border-[#2c3138] bg-[#181b1f] space-y-3.5"
                >
                  <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-300">
                    {label('Configuração da bateria acústica', 'Acoustic drum kit configuration')}
                  </h4>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {/* A. Alimentação elétrica */}
                    <div className="p-3 rounded-lg bg-[#121417] border border-[#252a30] space-y-2">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                        <Zap className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{label('A. Alimentação elétrica', 'A. Power supply')}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => syncModalDrumState(false, 0, drumMicd, drumMicCount)}
                          className={`flex-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition ${
                            !requiresPower
                              ? 'bg-[#321C1B] border-[#C94B45] text-[#E06B64]'
                              : 'bg-[#181b1f] border-[#2c3138] text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          {label('Não precisa', 'Not required')}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            syncModalDrumState(true, Math.max(1, powerCount || 1), drumMicd, drumMicCount)
                          }
                          className={`flex-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition ${
                            requiresPower
                              ? 'bg-amber-950/60 border-amber-400 text-amber-200'
                              : 'bg-[#181b1f] border-[#2c3138] text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          {label('Sim (AC)', 'Yes (AC)')}
                        </button>
                      </div>
                      {requiresPower && (
                        <div className="flex items-center justify-between gap-2 pt-1">
                          <label htmlFor="eqTabDrumPwrCount" className="text-xs text-zinc-400">
                            {label('Conexões AC:', 'AC connections:')}
                          </label>
                          <input
                            id="eqTabDrumPwrCount"
                            type="number"
                            min={1}
                            max={12}
                            value={powerCount}
                            onChange={e =>
                              syncModalDrumState(
                                true,
                                Math.max(1, Math.min(12, parseInt(e.target.value, 10) || 1)),
                                drumMicd,
                                drumMicCount
                              )
                            }
                            className="w-16 px-2 py-1 bg-[#181b1f] border border-[#2c3138] rounded text-xs text-zinc-100 tabular-nums"
                          />
                        </div>
                      )}
                    </div>

                    {/* B. Microfonação */}
                    <div className="p-3 rounded-lg bg-[#121417] border border-[#252a30] space-y-2">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--nv-brand)]">
                        <Mic className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{label('B. Microfonação', 'B. Microphones')}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => syncModalDrumState(requiresPower, powerCount, false, 0)}
                          className={`flex-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition ${
                            !drumMicd
                              ? 'bg-[#321C1B] border-[#C94B45] text-[#E06B64]'
                              : 'bg-[#181b1f] border-[#2c3138] text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          {label('Não (sem mics)', 'No (no mics)')}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            syncModalDrumState(
                              requiresPower,
                              powerCount,
                              true,
                              Math.max(1, drumMicCount || 4)
                            )
                          }
                          className={`flex-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition ${
                            drumMicd
                              ? 'bg-[#321C1B] border-[#C94B45] text-[#E06B64]'
                              : 'bg-[#181b1f] border-[#2c3138] text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          {label('Sim (XLR)', 'Yes (XLR)')}
                        </button>
                      </div>
                      {drumMicd && (
                        <div className="flex items-center justify-between gap-2 pt-1">
                          <label htmlFor="eqTabDrumMics" className="text-xs text-zinc-400">
                            {label('Qtd. microfones:', 'Microphone count:')}
                          </label>
                          <input
                            id="eqTabDrumMics"
                            type="number"
                            min={1}
                            max={24}
                            value={drumMicCount}
                            onChange={e =>
                              syncModalDrumState(
                                requiresPower,
                                powerCount,
                                true,
                                Math.max(1, Math.min(24, parseInt(e.target.value, 10) || 1))
                              )
                            }
                            className="w-16 px-2 py-1 bg-[#181b1f] border border-[#2c3138] rounded text-xs text-zinc-100 tabular-nums"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ) : formData.symbol === 'power' ? (
                <div
                  data-testid="eqtab-outlet-config"
                  className="p-3.5 rounded-xl border border-amber-500/35 bg-[#181b1f] flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
                    <Zap className="w-4 h-4" aria-hidden="true" />
                    <span>{label('Entradas disponíveis neste ponto de energia', 'Available sockets at this power outlet')} </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <label htmlFor="eqTabOutletSockets" className="text-xs text-zinc-400">
                      {label('Quantidade de entradas:', 'Number of sockets:')}
                    </label>
                    <input
                      id="eqTabOutletSockets"
                      type="number"
                      min={1}
                      max={24}
                      value={powerSocketsCount}
                      onChange={e =>
                        syncModalOutletSockets(
                          Math.max(1, Math.min(24, parseInt(e.target.value, 10) || 1))
                        )
                      }
                      className="w-20 px-2.5 py-1.5 bg-[#121417] border border-[#2c3138] rounded-lg text-xs text-zinc-100 tabular-nums"
                    />
                  </div>
                </div>
              ) : (
                <div
                  data-testid="eqtab-power-config"
                  className="p-3.5 rounded-xl border border-[#2c3138] bg-[#181b1f] flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
                    <Zap className="w-4 h-4" aria-hidden="true" />
                    <span>{label('Precisa de energia elétrica (AC)?', 'Requires AC power?')} </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => syncModalPowerState(false, 0)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition ${
                        !requiresPower
                          ? 'bg-[#321C1B] border-[#C94B45] text-[#E06B64]'
                          : 'bg-[#121417] border-[#2c3138] text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      Não
                    </button>
                    <button
                      type="button"
                      onClick={() => syncModalPowerState(true, Math.max(1, powerCount || 1))}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition ${
                        requiresPower
                          ? 'bg-amber-950/60 border-amber-400 text-amber-200'
                          : 'bg-[#121417] border-[#2c3138] text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      Sim (AC)
                    </button>
                    {requiresPower && (
                      <div className="flex items-center gap-1.5 ml-2">
                        <label htmlFor="eqTabPwrQty" className="text-xs text-zinc-400">
                          {label('Conexões:', 'Connections:')}
                        </label>
                        <input
                          id="eqTabPwrQty"
                          type="number"
                          min={1}
                          max={12}
                          value={powerCount}
                          onChange={e =>
                            syncModalPowerState(
                              true,
                              Math.max(1, Math.min(12, parseInt(e.target.value, 10) || 1))
                            )
                          }
                          className="w-16 px-2 py-1 bg-[#121417] border border-[#2c3138] rounded text-xs text-zinc-100 tabular-nums"
                        />
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Acoustic Guitar Configuration (steel/nylon, mic/line/both, phantom +48V, optional DI) */}
              {isAcousticSelected && (
                <div
                  data-testid="eqtab-acoustic-guitar-config"
                  className="p-4 rounded-xl border border-[#C94B45]/30 bg-[#181b1f] space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[#E06B64]">
                      {label('Configuração do Violão', 'Guitar configuration')}
                    </h4>
                    <span className="text-[11px] text-zinc-400">
                      {label('Tipo de corda e captação independentes', 'Independent string and pickup settings')}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <span className="text-[11px] font-semibold text-zinc-300 block">
                        {label('Tipo de violão', 'Guitar type')}
                      </span>
                      <div className="grid grid-cols-2 gap-1.5">
                        {(
                          [
                            { id: 'steel', label: label('Aço', 'Steel')},
                            { id: 'nylon', label: label('Nylon', 'Nylon')},
                          ] as { id: AcousticGuitarStringType; label: string }[]
                        ).map(opt => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              syncModalAcousticState({ ...acousticCfg, stringType: opt.id })
                            }
                            className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition ${
                              acousticCfg.stringType === opt.id
                                ? 'bg-[#C94B45] border-[#C94B45] text-[#FFFFFF] font-semibold'
                                : 'bg-[#121417] border-[#2c3138] text-zinc-300 hover:text-white'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <span className="text-[11px] font-semibold text-zinc-300 block">
                        {label('Captação', 'Pickup')}
                      </span>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(
                          [
                            { id: 'mic', label: label('Microfone', 'Microphone')},
                            { id: 'line', label: label('Linha P10', 'Direct (1/4-inch)')},
                            { id: 'both', label: label('Ambos', 'Both')},
                          ] as { id: AcousticGuitarCaptureMethod; label: string }[]
                        ).map(opt => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              syncModalAcousticState({
                                ...acousticCfg,
                                captureMethod: opt.id,
                                micCount:
                                  opt.id === 'line' ? 0 : Math.max(1, acousticCfg.micCount || 1),
                              })
                            }
                            className={`px-2 py-1.5 rounded-lg text-xs font-medium border transition ${
                              acousticCfg.captureMethod === opt.id
                                ? 'bg-[#C94B45] border-[#C94B45] text-[#FFFFFF] font-semibold'
                                : 'bg-[#121417] border-[#2c3138] text-zinc-300 hover:text-white'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {(acousticCfg.captureMethod === 'mic' ||
                    acousticCfg.captureMethod === 'both') && (
                    <div className="p-3 rounded-lg bg-[#121417] border border-[#252a30] flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-2">
                        <label htmlFor="eqTabAgMicQty" className="text-zinc-300">
                          {label('Quantidade de microfones:', 'Microphone count:')}
                        </label>
                        <input
                          id="eqTabAgMicQty"
                          type="number"
                          min={1}
                          max={8}
                          value={Math.max(1, acousticCfg.micCount || 1)}
                          onChange={e =>
                            syncModalAcousticState({
                              ...acousticCfg,
                              micCount: Math.max(
                                1,
                                Math.min(8, parseInt(e.target.value, 10) || 1)
                              ),
                            })
                          }
                          className="w-16 px-2 py-1 bg-[#181b1f] border border-[#2c3138] rounded text-xs text-zinc-100 text-center tabular-nums"
                        />
                      </div>
                      <label className="flex items-center gap-2 text-zinc-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(acousticCfg.requiresPhantomPower)}
                          onChange={e =>
                            syncModalAcousticState({
                              ...acousticCfg,
                              requiresPhantomPower: e.target.checked,
                            })
                          }
                          className="accent-[#C94B45]"
                        />
                        <span>{label('Requer Phantom Power (+48V)', 'Requires Phantom Power (+48V)')} </span>
                      </label>
                    </div>
                  )}

                  {(acousticCfg.captureMethod === 'line' ||
                    acousticCfg.captureMethod === 'both') && (
                    <div className="p-3 rounded-lg bg-[#121417] border border-[#252a30] text-xs">
                      <label className="flex items-center gap-2 text-zinc-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(acousticCfg.useDI)}
                          onChange={e =>
                            syncModalAcousticState({
                              ...acousticCfg,
                              useDI: e.target.checked,
                            })
                          }
                          className="accent-[#C94B45]"
                        />
                        <span>{label('Usar Direct Box (DI) na saída P10 (opcional)', 'Use a Direct Box (DI) on the 1/4-inch output (optional)')} </span>
                      </label>
                    </div>
                  )}
                </div>
              )}

              {/* Ports Editor */}
              <div className="pt-4 border-t border-[#23282e]">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div>
                    <h4 className="font-bold text-zinc-100 text-sm">{label('Entradas e saídas', 'Inputs and outputs')} </h4>
                    <p className="text-xs text-zinc-400">
                      {label('Opcional. Gerado sob medida por tipo ou editável manualmente abaixo.', 'Optional. Automatically generated by type or manually editable below.')}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleAddPort}
                      className="text-xs bg-[#321C1B] hover:bg-[#432321] text-[#E06B64] font-semibold px-3 py-2 rounded-lg border border-[#C94B45]/40 transition flex items-center gap-1 shrink-0 min-h-[36px]"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{label('Adicionar ponto', 'Add port')} </span>
                    </button>
                  </div>
                </div>

                <div className="space-y-2.5 max-h-52 overflow-y-auto">
                  {formData.ports.map(port => (
                    <div key={port.id} className="bg-[#181b1f] p-3 rounded-lg border border-[#252a30] grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                      <input
                        type="text"
                        aria-label={label('Nome do ponto', 'Port name')}
                        value={port.name}
                        onChange={e => handlePortChange(port.id, 'name', e.target.value)}
                        placeholder={label('Ex.: Output L, DI Out', 'E.g. Output L, DI Out')}
                        className="sm:col-span-4 px-2.5 py-1.5 bg-[#121417] border border-[#2c3138] rounded-md text-xs text-zinc-100"
                      />

                      <select
                        aria-label={label('Direção', 'Direction')}
                        value={port.direction}
                        onChange={e => handlePortChange(port.id, 'direction', e.target.value as PortDirection)}
                        className="sm:col-span-3 px-2 py-1.5 bg-[#121417] border border-[#2c3138] rounded-md text-xs text-zinc-100"
                      >
                        <option value="output">{label('Saída (Out)', 'Output')} </option>
                        <option value="input">{label('Entrada (In)', 'Input')} </option>
                        <option value="bidirectional">{label('Bidirecional', 'Bidirectional')} </option>
                      </select>

                      <select
                        aria-label={label('Tipo de sinal', 'Signal type')}
                        value={port.signalType}
                        onChange={e => handlePortChange(port.id, 'signalType', e.target.value)}
                        className="sm:col-span-2 px-2 py-1.5 bg-[#121417] border border-[#2c3138] rounded-md text-xs text-zinc-100"
                      >
                        {SIGNAL_OPTIONS.map(s => (
                          <option key={s.value} value={s.value}>
                            {language === 'en' ? ({ audio: 'Audio', mic: 'Microphone', instrument: 'Instrument', line: 'Line', midi: 'MIDI', usb: 'USB / Data', digital: 'Digital / Network', power: 'Power', video: 'Video', other: 'Other', nao_especificado: 'Unspecified' } as Record<string, string>)[s.value] : s.label}
                          </option>
                        ))}
                      </select>

                      <select
                        aria-label={label('Tipo de conector', 'Connector type')}
                        value={CONNECTOR_OPTIONS.includes(port.connectorType) ? port.connectorType : 'Outro'}
                        onChange={e => handlePortChange(port.id, 'connectorType', e.target.value)}
                        className="sm:col-span-2 px-2 py-1.5 bg-[#121417] border border-[#2c3138] rounded-md text-xs text-zinc-100"
                      >
                        {CONNECTOR_OPTIONS.map(c => (
                          <option key={c} value={c}>
                            {language === 'en' && c === 'Não especificado' ? 'Unspecified' : language === 'en' && c === 'Outro' ? 'Other' : c}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        onClick={() => handleRemovePort(port.id)}
                        aria-label={`Remover ponto ${port.name}`}
                        className="sm:col-span-1 p-1.5 text-zinc-400 hover:text-rose-400 hover:bg-rose-950/40 rounded-md transition flex items-center justify-center"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  ))}

                  {formData.ports.length === 0 && (
                    <p className="text-xs text-zinc-400 py-3 text-center bg-[#181b1f] rounded-lg border border-dashed border-[#2c3138]">
                      {label('Nenhum ponto de conexão definido manualmente.', 'No connection ports defined manually.')}
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label htmlFor="eqNotes" className="block text-xs font-semibold text-zinc-300 mb-1">
                  {label('Observações', 'Notes')}
                </label>
                <textarea
                  id="eqNotes"
                  rows={2}
                  value={formData.notes || ''}
                  onChange={e => setFormData({ ...formData, notes: e.target.value })}
                  placeholder={label('Requisitos de posicionamento, alimentação ou suporte...', 'Positioning, power or stand requirements...')}
                  className={inputCls}
                />
              </div>

              {pendingSyncConfirm && (
                <div
                  role="alert"
                  className="p-3 rounded-lg bg-amber-950/70 border border-amber-500/50 text-amber-200 text-xs flex items-start gap-2"
                >
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <span>
                    A alteração nas portas desconectará {pendingSyncConfirm.affectedIds.length} conexão(ões) ativa(s). Clique em &ldquo;Confirmar e salvar&rdquo; para aplicar e remover os cabos afetados.
                  </span>
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#23282e]">
                <button
                  type="button"
                  onClick={() => {
                    setPendingSyncConfirm(null);
                    setIsModalOpen(false);
                  }}
                  className="px-4 py-2 border border-[#2c3138] text-zinc-300 rounded-lg font-medium text-sm hover:bg-[#1b1f24] min-h-[40px]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#C94B45] hover:bg-[#D65A53] text-[#FFFFFF] rounded-lg font-semibold text-sm min-h-[40px]"
                >
                  {pendingSyncConfirm ? 'Confirmar e salvar' : 'Salvar equipamento'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Editable Categories Modal */}
      {isCatModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="cat-modal-title"
          className="fixed inset-0 bg-black/70 backdrop-blur-sm z-[60] flex items-center justify-center p-4"
        >
          <div className="bg-[#14171a] border border-[#2c3138] rounded-2xl shadow-2xl max-w-lg w-full max-h-[85vh] flex flex-col overflow-hidden text-zinc-100">
            <div className="px-6 py-4 bg-[#181b1f] border-b border-[#252a30] flex items-center justify-between">
              <h3 id="cat-modal-title" className="text-base font-bold">
                {label('Gerenciar categorias de equipamentos', 'Manage equipment categories')}
              </h3>
              <button
                type="button"
                onClick={() => setIsCatModalOpen(false)}
                aria-label={label('Fechar modal de categorias', 'Close categories dialog')}
                className="text-zinc-400 hover:text-white p-1.5 rounded-lg"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4">
              <form onSubmit={handleAddCategory} className="flex flex-wrap gap-2">
                <input
                  type="text"
                  aria-label={label('Nome da nova categoria', 'New category name')}
                  value={newCategoryName}
                  onChange={e => setNewCategoryName(e.target.value)}
                  placeholder={label('Nova categoria (ex.: Iluminação)', 'New category (e.g. Lighting)')}
                  className="flex-1 min-w-[160px] px-3 py-2 bg-[#1b1f24] border border-[#2c3138] rounded-lg text-sm text-zinc-100 placeholder:text-zinc-400"
                />
                <select
                  aria-label={label("Símbolo padrão da categoria", "Default category symbol")}
                  value={newCategorySymbol}
                  onChange={e => setNewCategorySymbol(e.target.value as EquipmentSymbol)}
                  className="px-3 py-2 bg-[#1b1f24] border border-[#2c3138] rounded-lg text-sm text-zinc-100"
                >
                  {SYMBOL_OPTIONS.map(s => (
                    <option key={s.id} value={s.id}>
                      {language === 'en' ? ({
                        keyboard: 'Keyboard / Piano',
                        guitar: 'Guitar / Acoustic guitar',
                        bass: 'Bass guitar',
                        drums: 'Drum kit',
                        microphone: 'Microphone / Stand',
                        amp: 'Amplifier / Speaker',
                        pedalboard: 'Pedalboard / Pedals',
                        monitor: 'Floor monitor',
                        laptop: 'Laptop / Computer',
                        pad: 'Launchpad / Sampler',
                        interface: 'Audio interface',
                        mixer: 'Mixing console',
                        pa: 'PA speaker',
                        di: 'Direct Box (DI)',
                        power: 'Power outlet',
                        stand: 'Stand / Riser',
                        musician: 'Musician position',
                        generic: 'Generic category',
                      } as Record<string, string>)[s.id] || s.label : s.label}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="bg-[#C94B45] hover:bg-[#D65A53] text-[#FFFFFF] px-4 py-2 rounded-lg text-sm font-semibold"
                >
                  Adicionar
                </button>
              </form>

              <ul className="divide-y divide-[#23282e] border border-[#252a30] rounded-lg bg-[#181b1f]">
                {state.categories.map(cat => (
                  <li key={cat.id} className="flex items-center gap-2 p-2.5">
                    <input
                      type="text"
                      aria-label={`Renomear categoria ${cat.label}`}
                      value={cat.label}
                      onChange={e => handleRenameCategory(cat.id, e.target.value)}
                      className="flex-1 px-2.5 py-1.5 bg-[#121417] border border-[#2c3138] rounded text-sm text-zinc-100"
                    />
                    <button
                      type="button"
                      disabled={state.categories.length <= 1}
                      onClick={() => handleDeleteCategory(cat.id)}
                      aria-label={`Remover categoria ${cat.label}`}
                      className="p-1.5 text-zinc-400 hover:text-rose-400 disabled:opacity-30 rounded"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
