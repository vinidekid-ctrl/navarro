import React, { useState } from 'react';
import { EquipmentItem, HouseInfrastructure, HouseRequirementItem, RiderState } from '../types';
import {
  createPowerOutletEquipment,
  getPowerSocketUsage,
  isPowerOutletEquipment,
  suggestNextPowerOutletName,
  syncPowerOutletSockets,
} from '../utils/connectionLogic';
import { AlertTriangle, Plus, Trash2, Zap } from 'lucide-react';

interface HouseInfraTabProps {
  state: RiderState;
  setState: React.Dispatch<React.SetStateAction<RiderState>>;
  language?: 'pt' | 'en';
}

const inputCls =
  'w-full px-3.5 py-2.5 bg-[#1b1f24] border border-[#2c3138] rounded-lg text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[var(--nv-brand)]/50 focus:border-[var(--nv-brand)]';

export const HouseInfraTab: React.FC<HouseInfraTabProps> = ({ state, setState, language = 'pt' }) => {
  const label = (pt: string, en: string) => language === 'en' ? en : pt;
  const infra = state.houseInfra;
  const powerOutlets = state.equipments.filter(isPowerOutletEquipment);

  const [newOutletName, setNewOutletName] = useState('');
  const [newOutletSockets, setNewOutletSockets] = useState(4);
  const [newOutletOwner, setNewOutletOwner] = useState<'casa' | 'artista'>('casa');
  const [pendingShrinkOutlet, setPendingShrinkOutlet] = useState<{
    outletId: string;
    targetSockets: number;
    affectedIds: string[];
  } | null>(null);
  const [confirmDeleteOutletId, setConfirmDeleteOutletId] = useState<string | null>(null);

  const handleAddPowerOutlet = (e: React.FormEvent) => {
    e.preventDefault();
    const nextOutlet = createPowerOutletEquipment({
      name: newOutletName.trim() || undefined,
      socketsCount: newOutletSockets,
      owner: newOutletOwner,
      existingEquipments: state.equipments,
    });
    setState(prev => ({
      ...prev,
      equipments: [...prev.equipments, nextOutlet],
    }));
    setNewOutletName('');
    setNewOutletSockets(4);
  };

  const handleRenameOutlet = (outletId: string, name: string) => {
    setState(prev => ({
      ...prev,
      equipments: prev.equipments.map(eq => (eq.id === outletId ? { ...eq, name } : eq)),
    }));
  };

  const handleChangeOutletOwner = (outletId: string, owner: 'casa' | 'artista') => {
    setState(prev => ({
      ...prev,
      equipments: prev.equipments.map(eq =>
        eq.id === outletId
          ? { ...eq, owner, color: owner === 'casa' ? '#dc2626' : '#f97316' }
          : eq
      ),
    }));
  };

  const handleOutletSocketsChange = (outlet: EquipmentItem, nextCount: number) => {
    const safeCount = Math.max(1, Math.min(24, nextCount || 1));
    const res = syncPowerOutletSockets(outlet, safeCount, state.connections);
    if (res.affectedConnections.length > 0) {
      setPendingShrinkOutlet({
        outletId: outlet.id,
        targetSockets: safeCount,
        affectedIds: res.affectedConnections.map(c => c.id),
      });
      return;
    }
    setPendingShrinkOutlet(null);
    setState(prev => ({
      ...prev,
      equipments: prev.equipments.map(eq => (eq.id === outlet.id ? res.equipment : eq)),
    }));
  };

  const handleConfirmShrinkOutlet = () => {
    if (!pendingShrinkOutlet) return;
    const outlet = state.equipments.find(e => e.id === pendingShrinkOutlet.outletId);
    if (!outlet) {
      setPendingShrinkOutlet(null);
      return;
    }
    const res = syncPowerOutletSockets(outlet, pendingShrinkOutlet.targetSockets, state.connections);
    const removeSet = new Set(res.affectedConnections.map(c => c.id));
    setState(prev => ({
      ...prev,
      equipments: prev.equipments.map(eq => (eq.id === outlet.id ? res.equipment : eq)),
      connections: prev.connections.filter(c => !removeSet.has(c.id)),
    }));
    setPendingShrinkOutlet(null);
  };

  const handleDeleteOutlet = (outletId: string) => {
    const activeConns = state.connections.filter(
      c => c.sourceEquipmentId === outletId || c.destEquipmentId === outletId
    );
    if (activeConns.length > 0 && confirmDeleteOutletId !== outletId) {
      setConfirmDeleteOutletId(outletId);
      return;
    }
    setConfirmDeleteOutletId(null);
    setState(prev => ({
      ...prev,
      equipments: prev.equipments.filter(eq => eq.id !== outletId),
      connections: prev.connections.filter(
        c => c.sourceEquipmentId !== outletId && c.destEquipmentId !== outletId
      ),
    }));
  };

  const handleChange = (field: keyof HouseInfrastructure, value: string | number | null) => {
    setState(prev => ({
      ...prev,
      houseInfra: {
        ...prev.houseInfra,
        [field]: value,
      },
    }));
  };

  const handleNullableNumber = (field: keyof HouseInfrastructure, raw: string) => {
    if (raw.trim() === '') {
      handleChange(field, null);
    } else {
      const parsed = parseInt(raw, 10);
      handleChange(field, Number.isNaN(parsed) ? null : Math.max(0, parsed));
    }
  };

  const handleAddCustomReq = () => {
    const newItem: HouseRequirementItem = {
      id: 'req-' + Date.now().toString(36),
      category: 'Geral',
      title: '',
      description: '',
      quantity: 1,
      notes: '',
    };
    setState(prev => ({
      ...prev,
      houseInfra: {
        ...prev.houseInfra,
        customRequirements: [...prev.houseInfra.customRequirements, newItem],
      },
    }));
  };

  const handleUpdateCustomReq = (id: string, field: keyof HouseRequirementItem, value: string | number) => {
    setState(prev => ({
      ...prev,
      houseInfra: {
        ...prev.houseInfra,
        customRequirements: prev.houseInfra.customRequirements.map(req =>
          req.id === id ? { ...req, [field]: value } : req
        ),
      },
    }));
  };

  const handleDeleteCustomReq = (id: string) => {
    setState(prev => ({
      ...prev,
      houseInfra: {
        ...prev.houseInfra,
        customRequirements: prev.houseInfra.customRequirements.filter(req => req.id !== id),
      },
    }));
  };

  return (
    <div className="max-w-4xl mx-auto space-y-5 text-zinc-100">
      {/* Stage Power Distribution Manager */}
      <section
        data-testid="house-power-outlets-section"
        className="bg-[#14171a] rounded-xl border border-[#23282e] p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#23282e]">
          <div>
            <h2 className="text-lg font-bold text-zinc-100 flex items-center gap-2">
              <Zap className="w-4 h-4 text-amber-400" aria-hidden="true" />
              <span>{label('Distribuição de tomadas no palco', 'Stage power distribution')} </span>
            </h2>
            <p className="text-xs sm:text-sm text-zinc-400 mt-1">
              {label('Adicione quantos pontos de energia precisar (Tomada A, B, C, D...) com quantidade independente de entradas e acompanhe o uso em tempo real.', 'Add as many power outlets as needed (Outlet A, B, C, D...) with independent socket counts and monitor usage in real time.')}
            </p>
          </div>
          <span className="text-xs font-mono text-zinc-300 bg-[#1b1f24] border border-[#2c3138] px-2.5 py-1 rounded-lg tabular-nums">
            {powerOutlets.length} {label('ponto', 'outlet')}{powerOutlets.length === 1 ? '' : (language === 'en' ? 's' : 's')} {label('no mapa', 'on the map')}
          </span>
        </div>

        {/* Add new outlet form */}
        <form
          onSubmit={handleAddPowerOutlet}
          className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end bg-[#181b1f] border border-[#252a30] rounded-xl p-3.5"
        >
          <div className="sm:col-span-4">
            <label htmlFor="newOutletName" className="block text-xs font-semibold text-zinc-300 mb-1">{label('Nome do ponto de energia', 'Power outlet name')}
            </label>
            <input
              id="newOutletName"
              data-testid="new-outlet-name-input"
              type="text"
              value={newOutletName}
              onChange={e => setNewOutletName(e.target.value)}
              placeholder={suggestNextPowerOutletName(state.equipments)}
              className="w-full px-3 py-2 bg-[#121417] border border-[#2c3138] rounded-lg text-sm text-zinc-100 placeholder:text-zinc-500"
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="newOutletSockets" className="block text-xs font-semibold text-zinc-300 mb-1">{label('Entradas AC', 'AC sockets')}
            </label>
            <input
              id="newOutletSockets"
              data-testid="new-outlet-sockets-input"
              type="number"
              min={1}
              max={24}
              value={newOutletSockets}
              onChange={e =>
                setNewOutletSockets(Math.max(1, Math.min(24, parseInt(e.target.value, 10) || 1)))
              }
              className="w-full px-3 py-2 bg-[#121417] border border-[#2c3138] rounded-lg text-sm text-zinc-100 tabular-nums"
            />
          </div>

          <div className="sm:col-span-3">
            <label htmlFor="newOutletOwner" className="block text-xs font-semibold text-zinc-300 mb-1">{label('Responsável', 'Owner')}
            </label>
            <select
              id="newOutletOwner"
              value={newOutletOwner}
              onChange={e => setNewOutletOwner(e.target.value as 'casa' | 'artista')}
              className="w-full px-3 py-2 bg-[#121417] border border-[#2c3138] rounded-lg text-sm text-zinc-100"
            >
              <option value="casa">{label('Fornecido pela casa', 'Provided by venue')} </option>
              <option value="artista">{label('Artista / Banda', 'Artist / Band')} </option>
            </select>
          </div>

          <div className="sm:col-span-3">
            <button
              type="submit"
              data-testid="add-power-outlet-btn"
              className="w-full bg-[var(--nv-brand)] hover:bg-[var(--nv-brand-hover)] text-white font-semibold px-3.5 py-2 rounded-lg text-sm transition flex items-center justify-center gap-1.5 min-h-[38px]"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>{label('Adicionar tomada', 'Add outlet')} </span>
            </button>
          </div>
        </form>

        {/* Existing power points */}
        {powerOutlets.length > 0 ? (
          <div className="space-y-3">
            {powerOutlets.map(outlet => {
              const usage = getPowerSocketUsage(outlet, state.connections);
              const isPendingShrink = pendingShrinkOutlet?.outletId === outlet.id;
              const isConfirmDelete = confirmDeleteOutletId === outlet.id;
              const activeCount = state.connections.filter(
                c => c.sourceEquipmentId === outlet.id || c.destEquipmentId === outlet.id
              ).length;

              return (
                <div
                  key={outlet.id}
                  data-testid={`power-outlet-card-${outlet.id}`}
                  className="bg-[#181b1f] border border-[#252a30] rounded-xl p-3.5 space-y-2.5"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
                    <div className="sm:col-span-4">
                      <label className="sr-only" htmlFor={`outlet-name-${outlet.id}`}>
                        {label('Nome da tomada', 'Outlet name')}
                      </label>
                      <input
                        id={`outlet-name-${outlet.id}`}
                        type="text"
                        value={outlet.name}
                        onChange={e => handleRenameOutlet(outlet.id, e.target.value)}
                        className="w-full px-3 py-1.5 bg-[#121417] border border-[#2c3138] rounded-lg text-sm font-semibold text-zinc-100"
                      />
                    </div>

                    <div className="sm:col-span-3">
                      <select
                        aria-label={label(`Responsável por ${outlet.name}`, `Owner for ${outlet.name}`)}
                        value={outlet.owner}
                        onChange={e =>
                          handleChangeOutletOwner(outlet.id, e.target.value as 'casa' | 'artista')
                        }
                        className="w-full px-2.5 py-1.5 bg-[#121417] border border-[#2c3138] rounded-lg text-xs text-zinc-100"
                      >
                        <option value="casa">{label('Fornecido pela casa', 'Provided by venue')} </option>
                        <option value="artista">{label('Artista / Banda', 'Artist / Band')} </option>
                      </select>
                    </div>

                    <div className="sm:col-span-2 flex items-center gap-1.5">
                      <label
                        htmlFor={`outlet-socks-${outlet.id}`}
                        className="text-xs text-zinc-400 shrink-0"
                      >
                        {label('Entradas:', 'Sockets:')}
                      </label>
                      <input
                        id={`outlet-socks-${outlet.id}`}
                        data-testid={`outlet-sockets-input-${outlet.id}`}
                        type="number"
                        min={1}
                        max={24}
                        value={usage.total}
                        onChange={e =>
                          handleOutletSocketsChange(
                            outlet,
                            Math.max(1, Math.min(24, parseInt(e.target.value, 10) || 1))
                          )
                        }
                        className="w-16 px-2 py-1.5 bg-[#121417] border border-[#2c3138] rounded-lg text-xs text-zinc-100 tabular-nums"
                      />
                    </div>

                    <div className="sm:col-span-2 text-xs font-mono tabular-nums text-right">
                      <span
                        className={
                          usage.availableCount === 0
                            ? 'text-rose-300 font-semibold'
                            : 'text-amber-300'
                        }
                      >
                        {usage.occupiedCount}/{usage.total} oc. · {usage.availableCount} liv.
                      </span>
                    </div>

                    <div className="sm:col-span-1 flex justify-end">
                      <button
                        type="button"
                        onClick={() => handleDeleteOutlet(outlet.id)}
                        aria-label={label(`Remover ${outlet.name}`, `Remove ${outlet.name}`)}
                        className="p-1.5 text-zinc-400 hover:text-rose-400 hover:bg-rose-950/40 rounded-lg transition"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {/* Socket occupancy summary */}
                  <div className="flex flex-wrap gap-1.5 text-[11px]">
                    {usage.sockets.map(({ port, occupiedBy }) => {
                      const dstEq = occupiedBy
                        ? state.equipments.find(e => e.id === occupiedBy.destEquipmentId)
                        : null;
                      return (
                        <span
                          key={port.id}
                          className={`px-2 py-0.5 rounded border font-mono ${
                            occupiedBy
                              ? 'bg-rose-950/50 border-rose-500/40 text-rose-200'
                              : 'bg-emerald-950/40 border-emerald-500/35 text-emerald-300'
                          }`}
                        >
                          {port.name}: {occupiedBy ? `Ocupada (${dstEq?.name || 'Equip.'})` : 'Livre'}
                        </span>
                      );
                    })}
                  </div>

                  {/* Shrink warning */}
                  {isPendingShrink && (
                    <div
                      role="alert"
                      className="p-2.5 rounded-lg bg-amber-950/70 border border-amber-500/50 text-amber-200 text-xs flex flex-wrap items-center justify-between gap-2"
                    >
                      <span className="flex items-center gap-1.5">
                        <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                        Reduzir para {pendingShrinkOutlet.targetSockets} entrada(s) desconectará{' '}
                        {pendingShrinkOutlet.affectedIds.length} equipamento(s).
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPendingShrinkOutlet(null)}
                          className="px-2.5 py-1 rounded bg-[#121417] border border-[#2c3138] text-zinc-200"
                        >
                          {label('Cancelar', 'Cancel')}
                        </button>
                        <button
                          type="button"
                          onClick={handleConfirmShrinkOutlet}
                          className="px-2.5 py-1 rounded bg-amber-500 text-black font-semibold"
                        >
                          {label('Aplicar e desconectar', 'Apply and disconnect')}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Delete outlet warning */}
                  {isConfirmDelete && (
                    <div
                      role="alert"
                      className="p-2.5 rounded-lg bg-rose-950/70 border border-rose-500/50 text-rose-200 text-xs flex flex-wrap items-center justify-between gap-2"
                    >
                      <span>
                        {label(`Este ponto de energia possui ${activeCount} conexão(ões) ativa(s). Remover mesmo assim?`, `This outlet has ${activeCount} active connection(s). Remove anyway?`)}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteOutletId(null)}
                          className="px-2.5 py-1 rounded bg-[#121417] border border-[#2c3138] text-zinc-200"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteOutlet(outlet.id)}
                          className="px-2.5 py-1 rounded bg-rose-600 text-white font-semibold"
                        >
                          {label('Sim, remover', 'Yes, remove')}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-xs text-zinc-400 bg-[#181b1f] border border-dashed border-[#2c3138] rounded-xl p-4 text-center">
            {label('Nenhum ponto de energia cadastrado no mapa. Adicione Tomada A, B, C... acima para gerenciar a distribuição elétrica do palco.', 'No power outlets on the map. Add Outlet A, B, C... above to manage stage power distribution.')}
          </p>
        )}
      </section>

      <section className="bg-[#14171a] rounded-xl border border-[#23282e] p-5 sm:p-6">
        <div className="mb-5 pb-4 border-b border-[#23282e]">
          <h2 className="text-lg font-bold text-zinc-100">{label('Infraestrutura solicitada à casa', 'Infrastructure requested from venue')} </h2>
          <p className="text-xs sm:text-sm text-zinc-400 mt-1">
            {label('Especifique apenas os recursos que o local deve fornecer. Deixe em branco o que não se aplicar ou estiver a definir.', 'Specify only the resources the venue must provide. Leave fields blank when not applicable or undecided.')}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="paChannels" className="block text-xs font-semibold text-zinc-300 mb-1.5">
              {label('Canais necessários no PA / Mesa', 'Required FOH / console channels')}
            </label>
            <input
              id="paChannels"
              type="number"
              min={0}
              value={infra.paChannelsRequired ?? ''}
              onChange={e => handleNullableNumber('paChannelsRequired', e.target.value)}
              placeholder={label('A definir', 'To be defined')}
              className={`${inputCls} tabular-nums`}
            />
          </div>

          <div>
            <label htmlFor="paDesc" className="block text-xs font-semibold text-zinc-300 mb-1.5">
              {label('Especificação de PA / Console', 'PA / console specification')}
            </label>
            <input
              id="paDesc"
              type="text"
              value={infra.paDescription}
              onChange={e => handleChange('paDescription', e.target.value)}
              placeholder={label('Ex.: Sistema estéreo compatível com o local', 'E.g. Stereo system compatible with the venue')}
              className={inputCls}
            />
          </div>

          <div>
            <label htmlFor="monitorsReq" className="block text-xs font-semibold text-zinc-300 mb-1.5">
              {label('Quantidade de monitores / cunhas', 'Number of monitors / wedges')}
            </label>
            <input
              id="monitorsReq"
              type="number"
              min={0}
              value={infra.monitorsRequired ?? ''}
              onChange={e => handleNullableNumber('monitorsRequired', e.target.value)}
              placeholder={label('A definir', 'To be defined')}
              className={`${inputCls} tabular-nums`}
            />
          </div>

          <div>
            <label htmlFor="monitorMixes" className="block text-xs font-semibold text-zinc-300 mb-1.5">
              {label('Vias / Envios de monitor (auxiliares)', 'Monitor mixes / aux sends')}
            </label>
            <input
              id="monitorMixes"
              type="number"
              min={0}
              value={infra.monitorMixesCount ?? ''}
              onChange={e => handleNullableNumber('monitorMixesCount', e.target.value)}
              placeholder={label('A definir', 'To be defined')}
              className={`${inputCls} tabular-nums`}
            />
          </div>

          <div className="md:col-span-2">
            <label htmlFor="monitorsDesc" className="block text-xs font-semibold text-zinc-300 mb-1.5">
              {label('Observações sobre monitoração / retorno', 'Monitoring / foldback notes')}
            </label>
            <input
              id="monitorsDesc"
              type="text"
              value={infra.monitorsDescription}
              onChange={e => handleChange('monitorsDescription', e.target.value)}
              placeholder={label('Ex.: In-ear, monitores de chão, amplificador de fone...', 'E.g. In-ear, floor monitors, headphone amp...')}
              className={inputCls}
            />
          </div>

          <div>
            <label htmlFor="stageDim" className="block text-xs font-semibold text-zinc-300 mb-1.5">
              {label('Dimensões mínimas / características do palco', 'Minimum stage dimensions / features')}
            </label>
            <input
              id="stageDim"
              type="text"
              value={infra.stageDimensions}
              onChange={e => handleChange('stageDimensions', e.target.value)}
              placeholder={label('Ex.: 6m x 4m (ou A definir)', 'E.g. 6 m x 4 m (or to be defined)')}
              className={inputCls}
            />
          </div>

          <div>
            <label htmlFor="stageNotes" className="block text-xs font-semibold text-zinc-300 mb-1.5">
              {label('Condições do palco', 'Stage conditions')}
            </label>
            <input
              id="stageNotes"
              type="text"
              value={infra.stageNotes}
              onChange={e => handleChange('stageNotes', e.target.value)}
              placeholder={label('Ex.: Coberto, nivelado, tapete...', 'E.g. Covered, level, carpet...')}
              className={inputCls}
            />
          </div>

          <div>
            <label htmlFor="powerDrops" className="block text-xs font-semibold text-zinc-300 mb-1.5">
              {label('Pontos de energia e distribuição', 'Power outlets and distribution')}
            </label>
            <input
              id="powerDrops"
              type="text"
              value={infra.powerDrops}
              onChange={e => handleChange('powerDrops', e.target.value)}
              placeholder={label('Ex.: 2 pontos próximos ao centro e lateral', 'E.g. Two points near center and side')}
              className={inputCls}
            />
          </div>

          <div>
            <label htmlFor="powerVoltage" className="block text-xs font-semibold text-zinc-300 mb-1.5">
              {label('Voltagem necessária', 'Required voltage')}
            </label>
            <input
              id="powerVoltage"
              type="text"
              value={infra.powerVoltage}
              onChange={e => handleChange('powerVoltage', e.target.value)}
              placeholder={label('Ex.: 110V, 220V ou Bivolt', 'E.g. 110V, 220V or dual voltage')}
              className={inputCls}
            />
          </div>

          <div>
            <label htmlFor="risersDim" className="block text-xs font-semibold text-zinc-300 mb-1.5">
              {label('Praticáveis (quantidade e medidas)', 'Risers (quantity and dimensions)')}
            </label>
            <input
              id="risersDim"
              type="text"
              value={infra.risersDimensions}
              onChange={e => handleChange('risersDimensions', e.target.value)}
              placeholder={label('Opcional', 'Optional')}
              className={inputCls}
            />
          </div>

          <div>
            <label htmlFor="standsCount" className="block text-xs font-semibold text-zinc-300 mb-1.5">
              {label('Pedestais e suportes (quantidade)', 'Stands and supports (quantity)')}
            </label>
            <input
              id="standsCount"
              type="number"
              min={0}
              value={infra.standsCount ?? ''}
              onChange={e => handleNullableNumber('standsCount', e.target.value)}
              placeholder={label('A definir', 'To be defined')}
              className={`${inputCls} tabular-nums`}
            />
          </div>

          <div className="md:col-span-2">
            <label htmlFor="additionalRequests" className="block text-xs font-semibold text-zinc-300 mb-1.5">
              {label('Outras solicitações técnicas à casa (opcional)', 'Other technical requests for the venue (optional)')}
            </label>
            <input
              id="additionalRequests"
              type="text"
              value={infra.additionalRequests || ''}
              onChange={e => handleChange('additionalRequests', e.target.value)}
              placeholder={label("Ex.: Tapete para bateria, mesa de apoio, direct boxes extras...", "E.g. Drum rug, utility table, extra Direct Boxes...")}
              className={inputCls}
            />
          </div>
        </div>
      </section>

      <section className="bg-[#14171a] rounded-xl border border-[#23282e] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-base font-bold text-zinc-100">{label('Outros itens solicitados à casa', 'Other items requested from venue')} </h3>
            <p className="text-xs text-zinc-400">
              {label('Mesas de apoio, direct boxes, cadeiras, equipe técnica local, cabos extras, etc.', 'Utility tables, Direct Boxes, chairs, local technical crew, extra cables, etc.')}
            </p>
          </div>
          <button
            type="button"
            onClick={handleAddCustomReq}
            className="text-xs bg-[var(--nv-brand-soft)] hover:bg-[var(--nv-surface-3)] text-[var(--nv-brand)] font-semibold px-3.5 py-2 rounded-lg border border-[var(--nv-brand)]/40 transition flex items-center gap-1.5 min-h-[38px]"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>{label('Adicionar item', 'Add item')} </span>
          </button>
        </div>

        <div className="space-y-3">
          {infra.customRequirements.map(req => (
            <div
              key={req.id}
              className="bg-[#181b1f] p-3 rounded-lg border border-[#252a30] grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center"
            >
              <input
                type="text"
                aria-label={label('Categoria do item', 'Item category')}
                value={req.category}
                onChange={e => handleUpdateCustomReq(req.id, 'category', e.target.value)}
                placeholder={label('Categoria', 'Category')}
                className="sm:col-span-2 px-3 py-2 bg-[#121417] border border-[#2c3138] rounded-lg text-xs text-zinc-100 placeholder:text-zinc-500"
              />
              <input
                type="text"
                aria-label={label('Nome do item', 'Item name')}
                value={req.title}
                onChange={e => handleUpdateCustomReq(req.id, 'title', e.target.value)}
                placeholder={label('Nome do item (ex.: Direct Box)', 'Item name (e.g. Direct Box)')}
                className="sm:col-span-3 px-3 py-2 bg-[#121417] border border-[#2c3138] rounded-lg text-sm font-medium text-zinc-100 placeholder:text-zinc-500"
              />
              <input
                type="text"
                aria-label={label('Especificação do item', 'Item specification')}
                value={req.description}
                onChange={e => handleUpdateCustomReq(req.id, 'description', e.target.value)}
                placeholder={label('Especificação ou observação', 'Specification or note')}
                className="sm:col-span-4 px-3 py-2 bg-[#121417] border border-[#2c3138] rounded-lg text-sm text-zinc-100 placeholder:text-zinc-500"
              />
              <input
                type="number"
                aria-label={label('Quantidade do item', 'Item quantity')}
                min={1}
                value={req.quantity}
                onChange={e => handleUpdateCustomReq(req.id, 'quantity', Math.max(1, parseInt(e.target.value, 10) || 1))}
                className="sm:col-span-2 px-3 py-2 bg-[#121417] border border-[#2c3138] rounded-lg text-sm text-zinc-100 tabular-nums"
              />
              <button
                type="button"
                onClick={() => handleDeleteCustomReq(req.id)}
                aria-label={`Remover item ${req.title || 'adicional'}`}
                className="sm:col-span-1 p-2 text-zinc-400 hover:text-rose-400 hover:bg-rose-950/50 rounded-lg transition flex items-center justify-center min-h-[38px]"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          ))}

          {infra.customRequirements.length === 0 && (
            <p className="text-xs sm:text-sm text-zinc-500 text-center py-6 bg-[#181b1f] rounded-lg border border-dashed border-[#2c3138]">
              {label('Nenhum item adicional solicitado à casa.', 'No additional items requested from the venue.')}
            </p>
          )}
        </div>
      </section>
    </div>
  );
};
