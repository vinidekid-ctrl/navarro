import React from 'react';
import { RiderState, ShowDetails } from '../types';

interface ShowDetailsTabProps {
  state: RiderState;
  setState: React.Dispatch<React.SetStateAction<RiderState>>;
  language?: 'pt' | 'en';
}

const inputCls =
  'w-full px-3.5 py-2.5 bg-[#1b1f24] border border-[#2c3138] rounded-lg text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[#C94B45]/50 focus:border-[#C94B45]';

export const ShowDetailsTab: React.FC<ShowDetailsTabProps> = ({ state, setState, language = 'pt' }) => {
  const label = (pt: string, en: string) => language === 'en' ? en : pt;
  const handleChange = (field: keyof ShowDetails, value: string | number | null) => {
    setState(prev => ({
      ...prev,
      showDetails: {
        ...prev.showDetails,
        [field]: value,
      },
    }));
  };

  const handleNullableNumber = (field: keyof ShowDetails, raw: string) => {
    if (raw.trim() === '') {
      handleChange(field, null);
    } else {
      const parsed = parseInt(raw, 10);
      handleChange(field, Number.isNaN(parsed) ? null : Math.max(0, parsed));
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-5 text-zinc-100">
      <section className="bg-[#14171a] rounded-xl border border-[#23282e] p-5 sm:p-6">
        <div className="mb-5 pb-4 border-b border-[#23282e]">
          <h2 className="text-lg font-bold text-zinc-100">{label('Dados do show', 'Show details')}</h2>
          <p className="text-xs sm:text-sm text-zinc-400 mt-1">
            {label('Preencha apenas as informações conhecidas. Campos vazios aparecerão como “A definir” ou serão omitidos na pré-visualização.', 'Fill in only known information. Empty fields will appear as “To be defined” or be omitted from the preview.')}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="artistName" className="block text-xs font-semibold text-zinc-300 mb-1.5">
              {label('Nome do artista ou banda', 'Artist or band name')}
            </label>
            <input
              id="artistName"
              type="text"
              value={state.showDetails.artistName}
              onChange={e => handleChange('artistName', e.target.value)}
              placeholder={label('Ex.: Trio Horizonte', 'E.g. Horizon Trio')}
              className={inputCls}
            />
          </div>

          <div>
            <label htmlFor="showName" className="block text-xs font-semibold text-zinc-300 mb-1.5">
              {label('Nome do show ou turnê (opcional)', 'Show or tour name (optional)')}
            </label>
            <input
              id="showName"
              type="text"
              value={state.showDetails.showName}
              onChange={e => handleChange('showName', e.target.value)}
              placeholder={label('Ex.: Turnê Acústica', 'E.g. Acoustic Tour')}
              className={inputCls}
            />
          </div>

          <div>
            <label htmlFor="lineUp" className="block text-xs font-semibold text-zinc-300 mb-1.5">
              {label('Formação no palco', 'Stage lineup')}
            </label>
            <input
              id="lineUp"
              type="text"
              value={state.showDetails.lineUp}
              onChange={e => handleChange('lineUp', e.target.value)}
              placeholder={label('Ex.: Voz, violão e percussão', 'E.g. Vocals, guitar and percussion')}
              className={inputCls}
            />
          </div>

          <div>
            <label htmlFor="musiciansCount" className="block text-xs font-semibold text-zinc-300 mb-1.5">
              {label('Número de músicos', 'Number of musicians')}
            </label>
            <input
              id="musiciansCount"
              type="number"
              min={1}
              value={state.showDetails.musiciansCount ?? ''}
              onChange={e => handleNullableNumber('musiciansCount', e.target.value)}
              placeholder={label('A definir', 'To be defined')}
              className={`${inputCls} tabular-nums`}
            />
          </div>

          <div className="md:col-span-2">
            <label htmlFor="venueOrEvent" className="block text-xs font-semibold text-zinc-300 mb-1.5">
              {label('Local ou evento (opcional)', 'Venue or event (optional)')}
            </label>
            <input
              id="venueOrEvent"
              type="text"
              value={state.showDetails.venueOrEvent}
              onChange={e => handleChange('venueOrEvent', e.target.value)}
              placeholder={label('Ex.: Sesc Pompeia / Festival da Cidade', 'E.g. Sesc Pompeia / City Festival')}
              className={inputCls}
            />
          </div>
        </div>
      </section>

      <section className="bg-[#14171a] rounded-xl border border-[#23282e] p-5 sm:p-6 space-y-5">
        <h3 className="text-base font-bold text-zinc-100">{label('Horários e contato técnico', 'Schedule and technical contact')}</h3>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label htmlFor="durationMinutes" className="block text-xs font-semibold text-zinc-300 mb-1.5">
              {label('Duração do show (min)', 'Show duration (min)')}
            </label>
            <input
              id="durationMinutes"
              type="number"
              min={1}
              value={state.showDetails.durationMinutes ?? ''}
              onChange={e => handleNullableNumber('durationMinutes', e.target.value)}
              placeholder={label('A definir', 'To be defined')}
              className={`${inputCls} tabular-nums`}
            />
          </div>

          <div>
            <label htmlFor="setupTimeMinutes" className="block text-xs font-semibold text-zinc-300 mb-1.5">
              {label('Tempo de montagem (min)', 'Setup time (min)')}
            </label>
            <input
              id="setupTimeMinutes"
              type="number"
              min={1}
              value={state.showDetails.setupTimeMinutes ?? ''}
              onChange={e => handleNullableNumber('setupTimeMinutes', e.target.value)}
              placeholder={label('A definir', 'To be defined')}
              className={`${inputCls} tabular-nums`}
            />
          </div>

          <div>
            <label htmlFor="soundCheckMinutes" className="block text-xs font-semibold text-zinc-300 mb-1.5">
              {label('Passagem de som (min)', 'Soundcheck (min)')}
            </label>
            <input
              id="soundCheckMinutes"
              type="number"
              min={1}
              value={state.showDetails.soundCheckMinutes ?? ''}
              onChange={e => handleNullableNumber('soundCheckMinutes', e.target.value)}
              placeholder={label('A definir', 'To be defined')}
              className={`${inputCls} tabular-nums`}
            />
          </div>
        </div>

        <div>
          <label htmlFor="scheduleNotes" className="block text-xs font-semibold text-zinc-300 mb-1.5">
            {label('Horários e informações de produção (opcional)', 'Production schedule and details (optional)')}
          </label>
          <input
            id="scheduleNotes"
            type="text"
            value={state.showDetails.scheduleNotes || ''}
            onChange={e => handleChange('scheduleNotes', e.target.value)}
            placeholder={label('Ex.: Chegada técnica 16h, abertura da casa 20h, acesso de carga lateral', 'E.g. Technical arrival 4 pm, doors 8 pm, side loading access')}
            className={inputCls}
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 pt-5 border-t border-[#23282e]">
          <div>
            <label htmlFor="contactName" className="block text-xs font-semibold text-zinc-300 mb-1.5">
              {label('Responsável / Contato', 'Contact person')}
            </label>
            <input
              id="contactName"
              type="text"
              value={state.showDetails.contactName}
              onChange={e => handleChange('contactName', e.target.value)}
              placeholder={label('Nome do técnico ou produtor', 'Technician or producer name')}
              className={inputCls}
            />
          </div>

          <div>
            <label htmlFor="contactPhone" className="block text-xs font-semibold text-zinc-300 mb-1.5">
              {label('Telefone / WhatsApp', 'Phone / WhatsApp')}
            </label>
            <input
              id="contactPhone"
              type="text"
              value={state.showDetails.contactPhone}
              onChange={e => handleChange('contactPhone', e.target.value)}
              placeholder={label('Opcional', 'Optional')}
              className={`${inputCls} tabular-nums`}
            />
          </div>

          <div>
            <label htmlFor="contactEmail" className="block text-xs font-semibold text-zinc-300 mb-1.5">
              E-mail
            </label>
            <input
              id="contactEmail"
              type="email"
              value={state.showDetails.contactEmail}
              onChange={e => handleChange('contactEmail', e.target.value)}
              placeholder={label('Opcional', 'Optional')}
              className={inputCls}
            />
          </div>

          <div>
            <label htmlFor="contactSocial" className="block text-xs font-semibold text-zinc-300 mb-1.5">
              {label('Instagram / Site (opcional)', 'Instagram / Website (optional)')}
            </label>
            <input
              id="contactSocial"
              type="text"
              value={state.showDetails.contactSocial || ''}
              onChange={e => handleChange('contactSocial', e.target.value)}
              placeholder={label('Ex.: @seuprojeto', 'E.g. @yourproject')}
              className={inputCls}
            />
          </div>
        </div>

        <div className="pt-5 border-t border-[#23282e] grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="stageDisposition" className="block text-xs font-semibold text-zinc-300 mb-1.5">
              {label('Disposição no palco (opcional)', 'Stage layout (optional)')}
            </label>
            <textarea
              id="stageDisposition"
              rows={3}
              value={state.showDetails.stageDisposition || ''}
              onChange={e => handleChange('stageDisposition', e.target.value)}
              placeholder={label('Ex.: Posição do(s) músico(s), lado dos instrumentos, pedaleira ao chão, amplificadores...', 'E.g. Musician positions, instrument sides, floor pedalboard, amplifiers...')}
              className={inputCls}
            />
          </div>

          <div>
            <label htmlFor="showNotes" className="block text-xs font-semibold text-zinc-300 mb-1.5">
              {label('Observações gerais e cabeamento', 'General notes and cabling')}
            </label>
            <textarea
              id="showNotes"
              rows={3}
              value={state.showDetails.notes}
              onChange={e => handleChange('notes', e.target.value)}
              placeholder={label('Orientações gerais de phantom power, logística, troca de palco ou especificações...', 'General notes on phantom power, logistics, stage changeover or specifications...')}
              className={inputCls}
            />
          </div>
        </div>

        <div className="pt-4 border-t border-[#23282e] flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <label htmlFor="accentColor" className="text-xs font-semibold text-zinc-300">
              {label('Cor de destaque do documento:', 'Document accent color:')}
            </label>
            <input
              id="accentColor"
              type="color"
              value={state.showDetails.accentColor || '#C94B45'}
              onChange={e => handleChange('accentColor', e.target.value)}
              className="w-9 h-9 rounded-lg border border-[#2c3138] cursor-pointer p-0.5 bg-[#1b1f24]"
            />
          </div>
          <span className="text-xs text-zinc-500">
            {label('Aplicada na barra superior da pré-visualização e PDF exportado.', 'Applied to the preview header and exported PDF.')}
          </span>
        </div>
      </section>
    </div>
  );
};
