import React, { useState } from 'react';
import {
  ConnectionCategory,
  ConnectionItem,
  RiderState,
  SignalType,
} from '../types';
import {
  ConnectionEditValidation,
  ensureEquipmentDefaultPorts,
  evaluateConnectionCompatibility,
  inferConnectionCategory,
  isConnectionBroken,
  isPowerPortOccupied,
  validateConnectionEdit,
} from '../utils/connectionLogic';
import { Plus, Trash2, Edit3, X, AlertTriangle, CheckCircle2, Info, Sliders } from 'lucide-react';

interface CablingTabProps {
  state: RiderState;
  setState: React.Dispatch<React.SetStateAction<RiderState>>;
  language?: 'pt' | 'en';
}

const inputCls =
  'w-full px-3 py-2 bg-[#1b1f24] border border-[#2c3138] rounded-lg text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[var(--nv-brand)]/50 focus:border-[var(--nv-brand)]';

export const CablingTab: React.FC<CablingTabProps> = ({ state, setState, language = 'pt' }) => {
  const label = (pt: string, en: string) => language === 'en' ? en : pt;
  const connectionCategoryLabel = (category: ConnectionCategory, currentLabel?: string) => {
    const defaults: Record<ConnectionCategory, { pt: string; en: string }> = {
      audio: { pt: 'Áudio', en: 'Audio' },
      usb_dados: { pt: 'USB / MIDI', en: 'USB / MIDI' },
      energia: { pt: 'Energia', en: 'Power' },
      retorno: { pt: 'Retorno', en: 'Foldback' },
      mic: { pt: 'Microfone / DI', en: 'Microphone / DI' },
      midi: { pt: 'MIDI / Sincronia', en: 'MIDI / Sync' },
      video: { pt: 'Vídeo / Projeção', en: 'Video / Projection' },
      outro: { pt: 'Outros / Personalizado', en: 'Other / Custom' },
    };
    const entry = defaults[category];
    return language === 'en' && entry && (!currentLabel || currentLabel === entry.pt)
      ? entry.en
      : currentLabel || category;
  };
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showLegendEditor, setShowLegendEditor] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [formData, setFormData] = useState<Omit<ConnectionItem, 'id'>>({
    label: '',
    sourceEquipmentId: '',
    sourcePortId: '',
    destEquipmentId: '',
    destPortId: '',
    signalType: 'audio',
    category: 'audio',
    cableType: '',
    quantity: 1,
    length: '',
    notes: '',
  });

  const getEquipment = (id: string) => state.equipments.find(e => e.id === id);

  const getValidationForForm = (): ConnectionEditValidation => {
    const srcEq = getEquipment(formData.sourceEquipmentId);
    const dstEq = getEquipment(formData.destEquipmentId);
    const srcPortsList = srcEq ? ensureEquipmentDefaultPorts(srcEq) : [];
    const dstPortsList = dstEq ? ensureEquipmentDefaultPorts(dstEq) : [];
    const srcPort = srcPortsList.find(p => p.id === formData.sourcePortId);
    const dstPort = dstPortsList.find(p => p.id === formData.destPortId);
    return validateConnectionEdit(srcEq, srcPort, dstEq, dstPort, {
      signalType: formData.signalType,
      category: formData.category,
      cableType: formData.cableType,
      existingConnections: state.connections,
      editingConnectionId: editingId || undefined,
    });
  };

  const openCreateModal = () => {
    const srcEq = state.equipments[0];
    const dstEq = state.equipments[1] || state.equipments[0];
    const srcPortsList = srcEq ? ensureEquipmentDefaultPorts(srcEq) : [];
    const dstPortsList = dstEq ? ensureEquipmentDefaultPorts(dstEq) : [];
    const srcPort = srcPortsList.find(p => p.direction === 'output' || p.direction === 'bidirectional') || srcPortsList[0];
    const dstPort = dstPortsList.find(p => p.direction === 'input' || p.direction === 'bidirectional') || dstPortsList[0];
    const compat = evaluateConnectionCompatibility(srcPort, dstPort);

    setEditingId(null);
    setFormData({
      label: '',
      sourceEquipmentId: srcEq?.id || '',
      sourcePortId: srcPort?.id || '',
      destEquipmentId: dstEq?.id || '',
      destPortId: dstPort?.id || '',
      signalType: compat.suggestedSignalType,
      category: compat.suggestedCategory,
      cableType: compat.suggestedCables[0] || '',
      quantity: 1,
      length: '',
      notes: '',
    });
    setIsModalOpen(true);
  };

  const openEditModal = (conn: ConnectionItem) => {
    setEditingId(conn.id);
    setFormData({
      label: conn.label || '',
      sourceEquipmentId: conn.sourceEquipmentId,
      sourcePortId: conn.sourcePortId,
      destEquipmentId: conn.destEquipmentId,
      destPortId: conn.destPortId,
      signalType: conn.signalType,
      category: conn.category || inferConnectionCategory(conn.signalType),
      cableType: conn.cableType,
      quantity: conn.quantity ?? 1,
      length: conn.length || '',
      notes: conn.notes || '',
    });
    setIsModalOpen(true);
  };

  const handleDeleteConfirmed = (connId: string) => {
    setConfirmDeleteId(null);
    setState(prev => ({
      ...prev,
      connections: prev.connections.filter(c => c.id !== connId),
    }));
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const validation = getValidationForForm();
    if (!validation.valid || !formData.sourceEquipmentId || !formData.destEquipmentId) return;

    const srcEq = getEquipment(formData.sourceEquipmentId);
    const dstEq = getEquipment(formData.destEquipmentId);
    const ensuredSrcPorts = srcEq ? ensureEquipmentDefaultPorts(srcEq) : [];
    const ensuredDstPorts = dstEq ? ensureEquipmentDefaultPorts(dstEq) : [];

    const normalized: Omit<ConnectionItem, 'id'> = {
      ...formData,
      cableType:
        formData.cableType.trim() ||
        validation.compatibility.suggestedCables[0] ||
        'Cabo não especificado',
    };

    if (editingId) {
      setState(prev => ({
        ...prev,
        equipments: prev.equipments.map(eq => {
          if (eq.id === srcEq?.id && (!eq.ports || eq.ports.length === 0)) {
            return { ...eq, ports: ensuredSrcPorts };
          }
          if (eq.id === dstEq?.id && (!eq.ports || eq.ports.length === 0)) {
            return { ...eq, ports: ensuredDstPorts };
          }
          return eq;
        }),
        connections: prev.connections.map(c => (c.id === editingId ? { ...normalized, id: editingId } : c)),
      }));
    } else {
      const newConn: ConnectionItem = {
        ...normalized,
        id: 'conn-' + Date.now().toString(36),
      };
      setState(prev => ({
        ...prev,
        equipments: prev.equipments.map(eq => {
          if (eq.id === srcEq?.id && (!eq.ports || eq.ports.length === 0)) {
            return { ...eq, ports: ensuredSrcPorts };
          }
          if (eq.id === dstEq?.id && (!eq.ports || eq.ports.length === 0)) {
            return { ...eq, ports: ensuredDstPorts };
          }
          return eq;
        }),
        connections: [...prev.connections, newConn],
      }));
    }
    setIsModalOpen(false);
  };

  const handleUpdateLegendStyle = (
    category: ConnectionCategory,
    patch: Partial<{ label: string; color: string; lineStyle: 'solid' | 'dashed' | 'dotted' }>
  ) => {
    setState(prev => ({
      ...prev,
      connectionStyles: prev.connectionStyles.map(s =>
        s.category === category ? { ...s, ...patch } : s
      ),
    }));
  };

  const srcEqForForm = getEquipment(formData.sourceEquipmentId);
  const dstEqForForm = getEquipment(formData.destEquipmentId);
  const srcPorts = srcEqForForm ? ensureEquipmentDefaultPorts(srcEqForForm) : [];
  const dstPorts = dstEqForForm ? ensureEquipmentDefaultPorts(dstEqForForm) : [];
  const modalValidation = isModalOpen ? getValidationForForm() : null;
  const modalCompat = modalValidation?.compatibility || null;

  return (
    <div className="max-w-6xl mx-auto space-y-5 text-zinc-100">
      {/* Header */}
      <div className="bg-[#14171a] rounded-xl border border-[#23282e] p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-zinc-100">{label('Conexões e tabela de cabeamento', 'Connections & cabling table')} </h2>
          <p className="text-xs sm:text-sm text-zinc-400 mt-1">
            {label('Sincronizada em tempo real com o mapa de palco. Edite ligações, cabos e estilos de legenda em um só lugar.', 'Synchronized with the stage plot in real time. Edit connections, cables and legend styles in one place.')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowLegendEditor(prev => !prev)}
            className="border border-[#2c3138] bg-[#1b1f24] hover:bg-[#23282e] text-zinc-200 font-medium px-3.5 py-2 rounded-lg text-sm transition flex items-center gap-2 min-h-[40px]"
          >
            <Sliders className="w-4 h-4 text-zinc-400" aria-hidden="true" />
            <span>{label('Personalizar legenda', 'Customize legend')} </span>
          </button>

          <button
            type="button"
            disabled={state.equipments.length < 2}
            onClick={openCreateModal}
            className="bg-[var(--nv-brand)] hover:bg-[var(--nv-brand-hover)] disabled:opacity-40 text-white font-semibold px-4 py-2 rounded-lg text-sm transition flex items-center gap-2 min-h-[40px]"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>{label('Nova conexão', 'New connection')} </span>
          </button>
        </div>
      </div>

      {/* Customizable Category Legend Panel */}
      {showLegendEditor && (
        <section className="bg-[#14171a] rounded-xl border border-[#23282e] p-5 space-y-3">
          <h3 className="text-sm font-bold text-zinc-100">{label('Estilos de linha e legenda por categoria', 'Line styles and category legend')} </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {state.connectionStyles.map(style => (
              <div key={style.category} className="p-3 rounded-lg border border-[#252a30] bg-[#181b1f] flex items-center gap-2">
                <input
                  type="color"
                  aria-label={label(`Cor para ${style.label}`, `Color for ${style.label}`)}
                  value={style.color}
                  onChange={e => handleUpdateLegendStyle(style.category, { color: e.target.value })}
                  className="w-8 h-8 rounded border border-[#2c3138] cursor-pointer p-0.5 bg-[#121417] shrink-0"
                />
                <input
                  type="text"
                  aria-label={label(`Rótulo da categoria ${style.category}`, `Label for ${style.category} category`)}
                  value={style.label}
                  onChange={e => handleUpdateLegendStyle(style.category, { label: e.target.value })}
                  className="flex-1 min-w-0 px-2 py-1 bg-[#121417] border border-[#2c3138] rounded text-xs text-zinc-100"
                />
                <select
                  aria-label={label(`Estilo de linha para ${style.label}`, `Line style for ${style.label}`)}
                  value={style.lineStyle}
                  onChange={e =>
                    handleUpdateLegendStyle(style.category, {
                      lineStyle: e.target.value as 'solid' | 'dashed' | 'dotted',
                    })
                  }
                  className="px-2 py-1 bg-[#121417] border border-[#2c3138] rounded text-xs text-zinc-100"
                >
                  <option value="solid">{label('Contínua', 'Solid')} </option>
                  <option value="dashed">{label('Tracejada', 'Dashed')} </option>
                  <option value="dotted">{label('Pontilhada', 'Dotted')} </option>
                </select>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Table */}
      <div className="bg-[#14171a] rounded-xl border border-[#23282e] overflow-hidden">
        {state.connections.length === 0 ? (
          <div className="p-12 text-center">
            <h3 className="text-base font-bold text-zinc-100">{label('Nenhuma conexão registrada', 'No connections recorded')} </h3>
            <p className="text-sm text-zinc-400 mt-1">
              {state.equipments.length < 2
                ? 'Cadastre pelo menos dois equipamentos antes de criar conexões.'
                : 'Conecte equipamentos diretamente pelo Mapa de Palco ou adicione uma ligação aqui.'}
            </p>
            {state.equipments.length >= 2 && (
              <button
                type="button"
                onClick={openCreateModal}
                className="mt-4 inline-flex items-center gap-2 bg-[var(--nv-brand)] hover:bg-[var(--nv-brand-hover)] text-white px-4 py-2.5 rounded-lg text-sm font-semibold min-h-[42px]"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>{label('Criar primeira conexão', 'Create first connection')} </span>
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#181b1f] border-b border-[#252a30] text-zinc-400 text-xs font-semibold">
                  <th className="py-3 px-4">{label('Origem', 'Source')} </th>
                  <th className="py-3 px-4">{label('Ponto de saída', 'Output port')} </th>
                  <th className="py-3 px-4">{label('Destino', 'Destination')} </th>
                  <th className="py-3 px-4">{label('Ponto de entrada', 'Input port')} </th>
                  <th className="py-3 px-4">{label('Categoria / Sinal', 'Category / Signal')} </th>
                  <th className="py-3 px-4">{label('Cabo / Conector', 'Cable / Connector')} </th>
                  <th className="py-3 px-4">{label('Qtd · Comp. · Obs.', 'Qty · Length · Notes')} </th>
                  <th className="py-3 px-4 text-right">{label('Ações', 'Actions')} </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#23282e] text-sm">
                {state.connections.map(conn => {
                  const srcEq = getEquipment(conn.sourceEquipmentId);
                  const dstEq = getEquipment(conn.destEquipmentId);
                  const srcPort = srcEq?.ports.find(p => p.id === conn.sourcePortId);
                  const dstPort = dstEq?.ports.find(p => p.id === conn.destPortId);
                  const broken = isConnectionBroken(conn, state.equipments);
                  const rowValidation = !broken
                    ? validateConnectionEdit(srcEq, srcPort, dstEq, dstPort, {
                        signalType: conn.signalType,
                        category: conn.category,
                        cableType: conn.cableType,
                        existingConnections: state.connections,
                        editingConnectionId: conn.id,
                      })
                    : null;

                  const cat = conn.category || inferConnectionCategory(conn.signalType);
                  const style = state.connectionStyles.find(s => s.category === cat);
                  const isConfirming = confirmDeleteId === conn.id;

                  return (
                    <tr key={conn.id} className={broken ? 'bg-rose-950/25' : 'hover:bg-[#181b1f]'}>
                      <td className="py-3 px-4 font-semibold text-zinc-100">
                        {srcEq ? srcEq.name : <span className="text-rose-400">{label('Equipamento removido', 'Equipment removed')} </span>}
                      </td>
                      <td className="py-3 px-4 text-xs text-zinc-300">
                        {srcPort ? (
                          <span>
                            {srcPort.name}{' '}
                            <span className="font-mono text-zinc-500">({srcPort.connectorType || 'Não esp.'})</span>
                          </span>
                        ) : (
                          <span className="text-rose-400 font-semibold">{label('Ponto ausente', 'Missing port')} </span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-semibold text-zinc-100">
                        {dstEq ? dstEq.name : <span className="text-rose-400">{label('Equipamento removido', 'Equipment removed')} </span>}
                      </td>
                      <td className="py-3 px-4 text-xs text-zinc-300">
                        {dstPort ? (
                          <span>
                            {dstPort.name}{' '}
                            <span className="font-mono text-zinc-500">({dstPort.connectorType || 'Não esp.'})</span>
                          </span>
                        ) : (
                          <span className="text-rose-400 font-semibold">{label('Ponto ausente', 'Missing port')} </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <div className="flex items-center gap-2">
                          <svg width="20" height="8" aria-hidden="true" className="shrink-0">
                            <line
                              x1="0"
                              y1="4"
                              x2="20"
                              y2="4"
                              stroke={style?.color || '#1db954'}
                              strokeWidth="2.5"
                              strokeDasharray={
                                style?.lineStyle === 'dashed'
                                  ? '5 3'
                                  : style?.lineStyle === 'dotted'
                                  ? '2 3'
                                  : undefined
                              }
                            />
                          </svg>
                          <span className="text-zinc-300 font-medium">{connectionCategoryLabel(cat, style?.label)}</span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs font-medium text-zinc-100">
                        <div>{conn.cableType}</div>
                        {broken && (
                          <div className="text-rose-400 flex items-center gap-1 mt-0.5 font-semibold">
                            <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{label('Revisar pontos removidos', 'Review removed ports')} </span>
                          </div>
                        )}
                        {!broken && rowValidation && !rowValidation.valid && (
                          <div className="text-rose-400 flex items-center gap-1 mt-0.5 font-medium" title={rowValidation.reason}>
                            <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{label('Alerta de compatibilidade', 'Compatibility warning')} </span>
                          </div>
                        )}
                        {!broken && rowValidation?.valid && rowValidation.compatibility.status === 'unconfirmed' && (
                          <div className="text-amber-400 flex items-center gap-1 mt-0.5" title={rowValidation.reason}>
                            <Info className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{label('Compatibilidade não confirmada', 'Compatibility not confirmed')} </span>
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-zinc-400 tabular-nums">
                        {[
                          conn.quantity && conn.quantity > 1 ? `${conn.quantity}x` : null,
                          conn.length || null,
                          conn.notes || null,
                        ]
                          .filter(Boolean)
                          .join(' · ') || '—'}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {isConfirming ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleDeleteConfirmed(conn.id)}
                              className="px-2 py-1 bg-rose-600 hover:bg-rose-500 text-white rounded text-xs font-semibold"
                            >
                              {label('Excluir', 'Delete')}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 bg-[#1b1f24] text-zinc-300 rounded text-xs"
                            >
                              Não
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditModal(conn)}
                              aria-label={`Editar conexão ${conn.cableType}`}
                              className="p-2 text-zinc-400 hover:text-[var(--nv-brand)] hover:bg-[#1b1f24] rounded-lg transition min-h-[36px] min-w-[36px] flex items-center justify-center"
                            >
                              <Edit3 className="w-4 h-4" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(conn.id)}
                              aria-label={`Excluir conexão ${conn.cableType}`}
                              className="p-2 text-zinc-400 hover:text-rose-400 hover:bg-rose-950/40 rounded-lg transition min-h-[36px] min-w-[36px] flex items-center justify-center"
                            >
                              <Trash2 className="w-4 h-4" aria-hidden="true" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create / Edit Modal */}
      {isModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="cabling-modal-title"
          className="fixed inset-0 bg-black/70 backdrop-blur-sm z-[60] flex items-center justify-center p-4"
        >
          <div className="bg-[#14171a] border border-[#2c3138] rounded-2xl shadow-2xl max-w-xl w-full max-h-[92vh] flex flex-col overflow-hidden text-zinc-100">
            <div className="px-6 py-4 bg-[#181b1f] border-b border-[#252a30] flex items-center justify-between">
              <h3 id="cabling-modal-title" className="text-base font-bold text-zinc-100">
                {editingId ? 'Editar conexão' : 'Nova conexão na tabela'}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                aria-label={label('Fechar modal', 'Close dialog')}
                className="text-zinc-400 hover:text-white p-1 rounded"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 overflow-y-auto space-y-4 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="srcEqSel" className="block text-xs font-semibold text-zinc-300 mb-1">{label('Equipamento de origem', 'Source equipment')}
                  </label>
                  <select
                    id="srcEqSel"
                    value={formData.sourceEquipmentId}
                    onChange={e => {
                      const eq = getEquipment(e.target.value);
                      const nextPorts = eq ? ensureEquipmentDefaultPorts(eq) : [];
                      const firstPort =
                        nextPorts.find(p => p.direction === 'output' || p.direction === 'bidirectional') ||
                        nextPorts[0];
                      const currentDstPort = dstPorts.find(p => p.id === formData.destPortId);
                      const nextCompat =
                        firstPort && currentDstPort
                          ? evaluateConnectionCompatibility(firstPort, currentDstPort)
                          : null;
                      setFormData(prev => ({
                        ...prev,
                        sourceEquipmentId: e.target.value,
                        sourcePortId: firstPort?.id || '',
                        signalType: nextCompat ? nextCompat.suggestedSignalType : prev.signalType,
                        category: nextCompat ? nextCompat.suggestedCategory : prev.category,
                        cableType: nextCompat?.suggestedCables[0] || prev.cableType,
                      }));
                    }}
                    className={inputCls}
                  >
                    {state.equipments.map(eq => (
                      <option key={eq.id} value={eq.id}>
                        {eq.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="srcPortSel" className="block text-xs font-semibold text-zinc-300 mb-1">{label('Ponto de saída (origem)', 'Output port (source)')}
                  </label>
                  <select
                    id="srcPortSel"
                    value={formData.sourcePortId}
                    onChange={e => setFormData(prev => ({ ...prev, sourcePortId: e.target.value }))}
                    className={inputCls}
                  >
                    <option value="">{label('Selecionar ponto...', 'Select port...')} </option>
                    {srcPorts.map(p => {
                      const occ =
                        srcEqForForm && p.signalType === 'power'
                          ? isPowerPortOccupied(srcEqForForm.id, p.id, state.connections, editingId || undefined)
                          : undefined;
                      return (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.direction} · {p.connectorType}
                          {p.signalType === 'power' ? (occ ? ' · Ocupada' : ' · Livre') : ''})
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div>
                  <label htmlFor="dstEqSel" className="block text-xs font-semibold text-zinc-300 mb-1">{label('Equipamento de destino', 'Destination equipment')}
                  </label>
                  <select
                    id="dstEqSel"
                    value={formData.destEquipmentId}
                    onChange={e => {
                      const eq = getEquipment(e.target.value);
                      const nextPorts = eq ? ensureEquipmentDefaultPorts(eq) : [];
                      const firstPort =
                        nextPorts.find(p => p.direction === 'input' || p.direction === 'bidirectional') ||
                        nextPorts[0];
                      const currentSrcPort = srcPorts.find(p => p.id === formData.sourcePortId);
                      const nextCompat =
                        currentSrcPort && firstPort
                          ? evaluateConnectionCompatibility(currentSrcPort, firstPort)
                          : null;
                      setFormData(prev => ({
                        ...prev,
                        destEquipmentId: e.target.value,
                        destPortId: firstPort?.id || '',
                        signalType: nextCompat ? nextCompat.suggestedSignalType : prev.signalType,
                        category: nextCompat ? nextCompat.suggestedCategory : prev.category,
                        cableType: nextCompat?.suggestedCables[0] || prev.cableType,
                      }));
                    }}
                    className={inputCls}
                  >
                    {state.equipments.map(eq => (
                      <option key={eq.id} value={eq.id}>
                        {eq.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="dstPortSel" className="block text-xs font-semibold text-zinc-300 mb-1">{label('Ponto de entrada (destino)', 'Input port (destination)')}
                  </label>
                  <select
                    id="dstPortSel"
                    value={formData.destPortId}
                    onChange={e => setFormData(prev => ({ ...prev, destPortId: e.target.value }))}
                    className={inputCls}
                  >
                    <option value="">{label('Selecionar ponto...', 'Select port...')} </option>
                    {dstPorts.map(p => {
                      const occ =
                        dstEqForForm && p.signalType === 'power'
                          ? isPowerPortOccupied(dstEqForForm.id, p.id, state.connections, editingId || undefined)
                          : undefined;
                      return (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.direction} · {p.connectorType}
                          {p.signalType === 'power' ? (occ ? ' · Ocupada' : ' · Livre') : ''})
                        </option>
                      );
                    })}
                  </select>
                </div>
              </div>

              {modalValidation && modalCompat && (
                <div
                  role={!modalValidation.valid ? 'alert' : 'status'}
                  data-testid={
                    !modalValidation.valid
                      ? 'cabling-modal-error'
                      : modalCompat.status === 'unconfirmed'
                      ? 'cabling-modal-unconfirmed'
                      : 'cabling-modal-compatible'
                  }
                  className={`p-3 rounded-lg border text-xs flex items-start gap-2 ${
                    !modalValidation.valid
                      ? 'bg-rose-950/60 border-rose-500/40 text-rose-200'
                      : modalCompat.status === 'compatible'
                      ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-200'
                      : 'bg-amber-950/50 border-amber-500/40 text-amber-200'
                  }`}
                >
                  {!modalValidation.valid ? (
                    <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
                  ) : modalCompat.status === 'compatible' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" aria-hidden="true" />
                  ) : (
                    <Info className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
                  )}
                  <div>
                    <p>{modalValidation.reason}</p>
                    {modalValidation.valid && modalCompat.suggestedCables.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mt-2">
                        {modalCompat.suggestedCables.map(sug => (
                          <button
                            key={sug}
                            type="button"
                            onClick={() => setFormData(prev => ({ ...prev, cableType: sug }))}
                            className="px-2 py-1 rounded bg-[#181b1f] border border-[#2c3138] text-zinc-200 hover:border-[var(--nv-brand)] text-[11px]"
                          >
                            Usar: {sug}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="tblCat" className="block text-xs font-semibold text-zinc-300 mb-1">
                    {label('Categoria da conexão', 'Connection category')}
                  </label>
                  <select
                    id="tblCat"
                    value={formData.category || 'audio'}
                    onChange={e =>
                      setFormData(prev => ({ ...prev, category: e.target.value as ConnectionCategory }))
                    }
                    className={inputCls}
                  >
                    {state.connectionStyles.map(s => (
                      <option key={s.category} value={s.category}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="tblSignal" className="block text-xs font-semibold text-zinc-300 mb-1">
                    {label('Tipo de sinal', 'Signal type')}
                  </label>
                  <select
                    id="tblSignal"
                    value={formData.signalType}
                    onChange={e => {
                      const nextSig = e.target.value as SignalType;
                      setFormData(prev => ({
                        ...prev,
                        signalType: nextSig,
                        category: inferConnectionCategory(nextSig),
                      }));
                    }}
                    className={inputCls}
                  >
                    <option value="audio">{label('Áudio', 'Audio')} </option>
                    <option value="mic">{label('Microfone', 'Microphone')} </option>
                    <option value="instrument">{label('Instrumento', 'Instrument')} </option>
                    <option value="line">{label('Linha', 'Line')} </option>
                    <option value="midi">MIDI</option>
                    <option value="usb">{label('USB / Dados', 'USB / Data')} </option>
                    <option value="digital">{label('Digital', 'Digital')}</option>
                    <option value="power">{label('Energia', 'Power')} </option>
                    <option value="video">{label('Vídeo', 'Video')} </option>
                    <option value="other">{label('Outro', 'Other')} </option>
                    <option value="nao_especificado">{label('Não especificado', 'Unspecified')} </option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="tblCable" className="block text-xs font-semibold text-zinc-300 mb-1">{label('Tipo de cabo', 'Cable type')}
                  {label('Cabo / Conector *', 'Cable / Connector *')}
                </label>
                <input
                  id="tblCable"
                  type="text"
                  required
                  value={formData.cableType}
                  onChange={e => setFormData(prev => ({ ...prev, cableType: e.target.value }))}
                  placeholder={label('Ex.: Cabo XLR - XLR balanceado', 'E.g. XLR cable - balanced XLR')}
                  className={inputCls}
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label htmlFor="tblQty" className="block text-xs font-semibold text-zinc-300 mb-1">{label('Quantidade', 'Quantity')}
                  </label>
                  <input
                    id="tblQty"
                    type="number"
                    min={1}
                    value={formData.quantity ?? 1}
                    onChange={e =>
                      setFormData(prev => ({ ...prev, quantity: Math.max(1, parseInt(e.target.value, 10) || 1) }))
                    }
                    className={`${inputCls} tabular-nums`}
                  />
                </div>
                <div>
                  <label htmlFor="tblLen" className="block text-xs font-semibold text-zinc-300 mb-1">{label('Comprimento', 'Length')}
                  </label>
                  <input
                    id="tblLen"
                    type="text"
                    value={formData.length || ''}
                    onChange={e => setFormData(prev => ({ ...prev, length: e.target.value }))}
                    placeholder={label('Ex.: 5m', 'E.g. 5 m')}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label htmlFor="tblLabel" className="block text-xs font-semibold text-zinc-300 mb-1">{label('Identificação', 'Label')}
                    {label('Rótulo no mapa', 'Map label')}
                  </label>
                  <input
                    id="tblLabel"
                    type="text"
                    value={formData.label || ''}
                    onChange={e => setFormData(prev => ({ ...prev, label: e.target.value }))}
                    placeholder={label('Ex.: Ch 1', 'E.g. Ch 1')}
                    className={inputCls}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="tblNotes" className="block text-xs font-semibold text-zinc-300 mb-1">{label('Observações', 'Notes')}
                </label>
                <input
                  id="tblNotes"
                  type="text"
                  value={formData.notes || ''}
                  onChange={e => setFormData(prev => ({ ...prev, notes: e.target.value }))}
                  placeholder={label('Opcional', 'Optional')}
                  className={inputCls}
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#23282e]">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 border border-[#2c3138] text-zinc-300 rounded-lg text-sm font-medium hover:bg-[#1b1f24]"
                >
                  {label('Cancelar', 'Cancel')}
                </button>
                <button
                  type="submit"
                  disabled={!modalValidation?.valid}
                  className="px-5 py-2 bg-[var(--nv-brand)] hover:bg-[var(--nv-brand-hover)] disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-lg text-sm font-semibold"
                >
                  {label('Salvar conexão', 'Save connection')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
