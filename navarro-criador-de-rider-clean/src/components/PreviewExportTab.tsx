import React, { useEffect, useMemo, useRef, useState } from 'react';
import { HouseInfrastructure, HouseRequirementItem, RiderState, ShowDetails } from '../types';
import {
  inferConnectionCategory,
  isConnectionBroken,
  RiderWarning,
} from '../utils/connectionLogic';
import { organizeCableRoutes } from '../utils/cableRouting';
import { planRiderPages } from '../utils/riderPagination';
import { StageCanvasView } from './StageCanvasView';
import {
  Printer,
  Download,
  AlertTriangle,
  Image as ImageIcon,
  Route,
  Info,
  Plus,
  Trash2,
  ChevronDown,
  ChevronUp,
  Users,
  Clock,
  Building2,
  FileText,
  ClipboardCheck,
} from 'lucide-react';
import { canvasToBlob, captureElementToCanvas, triggerBlobDownload } from '../utils/exportCapture';
import jsPDF from 'jspdf';

interface PreviewExportTabProps {
  state: RiderState;
  setState: React.Dispatch<React.SetStateAction<RiderState>>;
  warnings: RiderWarning[];
  onNavigateTab: (tab: RiderState['activeTab']) => void;
  showEquipmentBoxes?: boolean;
  language?: 'pt' | 'en';
}

const A4_SHEET_WIDTH_PX = 1122;
const A4_SHEET_HEIGHT_PX = 794;

export const PreviewExportTab: React.FC<PreviewExportTabProps> = ({
  state,
  setState,
  warnings,
  onNavigateTab,
  showEquipmentBoxes = true,
  language = 'pt',
}) => {
  const label = (pt: string, en: string) => language === 'en' ? en : pt;
  const connectionStyleLabel = (style: RiderState['connectionStyles'][number]) => {
    const defaults: Record<string, { pt: string; en: string }> = {
      audio: { pt: 'Áudio', en: 'Audio' },
      usb_dados: { pt: 'USB / MIDI', en: 'USB / MIDI' },
      energia: { pt: 'Energia', en: 'Power' },
      retorno: { pt: 'Retorno', en: 'Foldback' },
      mic: { pt: 'Microfone / DI', en: 'Microphone / DI' },
      midi: { pt: 'MIDI / Sincronia', en: 'MIDI / Sync' },
      video: { pt: 'Vídeo / Projeção', en: 'Video / Projection' },
      outro: { pt: 'Outros / Personalizado', en: 'Other / Custom' },
    };
    const entry = defaults[style.category];
    return language === 'en' && entry && style.label === entry.pt ? entry.en : style.label;
  };
  const pageRefs = useRef<(HTMLDivElement | null)[]>([]);
  const previewContainerRef = useRef<HTMLDivElement>(null);
  const [previewScale, setPreviewScale] = useState(1);

  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportScale, setExportScale] = useState<2 | 3>(2);
  const [compactMapInPreview, setCompactMapInPreview] = useState(state.stageConfig.compactMode);
  const [showCableLabelsInPreview, setShowCableLabelsInPreview] = useState(false);
  const [showMapTextInPreview, setShowMapTextInPreview] = useState(true);
  const [showMapConnectionsInPreview, setShowMapConnectionsInPreview] = useState(true);
  const [isDocFormOpen, setIsDocFormOpen] = useState(true);

  const show = state.showDetails;
  const infra = state.houseInfra;
  const casaOnStage = state.equipments.filter(e => e.owner === 'casa');
  const accentColor = show.accentColor && show.accentColor !== '#ec4899' ? show.accentColor : '#C94B45';
  const autoOrganizeOnExport = Boolean(state.stageConfig.autoOrganizeOnExport);

  const handleShowChange = (field: keyof ShowDetails, value: string | number | null) => {
    setState(prev => ({
      ...prev,
      showDetails: {
        ...prev.showDetails,
        [field]: value,
      },
    }));
  };

  const handlePdfLogoUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setExportError(label('Use uma imagem PNG, JPEG ou WebP para o logo.', 'Use a PNG, JPEG, or WebP image for the logo.'));
      event.target.value = '';
      return;
    }
    if (file.size > 1.5 * 1024 * 1024) {
      setExportError(label('O logo deve ter até 1,5 MB para manter o projeto leve.', 'The logo must be 1.5 MB or smaller to keep the project lightweight.'));
      event.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      setState(prev => ({ ...prev, showDetails: { ...prev.showDetails, pdfLogoDataUrl: dataUrl } }));
      setExportError(null);
    };
    reader.onerror = () => setExportError(label('Não foi possível ler o arquivo de logo.', 'Could not read the logo file.'));
    reader.readAsDataURL(file);
    event.target.value = '';
  };

  const handleShowNullableNumber = (field: keyof ShowDetails, raw: string) => {
    if (raw.trim() === '') {
      handleShowChange(field, null);
    } else {
      const parsed = parseInt(raw, 10);
      handleShowChange(field, Number.isNaN(parsed) ? null : Math.max(0, parsed));
    }
  };

  const handleInfraChange = (field: keyof HouseInfrastructure, value: string | number | null) => {
    setState(prev => ({
      ...prev,
      houseInfra: {
        ...prev.houseInfra,
        [field]: value,
      },
    }));
  };

  const handleInfraNullableNumber = (field: keyof HouseInfrastructure, raw: string) => {
    if (raw.trim() === '') {
      handleInfraChange(field, null);
    } else {
      const parsed = parseInt(raw, 10);
      handleInfraChange(field, Number.isNaN(parsed) ? null : Math.max(0, parsed));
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

  const handleUpdateCustomReq = (
    id: string,
    field: keyof HouseRequirementItem,
    value: string | number
  ) => {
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

  const plan = useMemo(() => planRiderPages(state), [state]);

  useEffect(() => {
    const container = previewContainerRef.current;
    if (!container) return;

    const updateScale = () => {
      const avail = Math.max(280, container.clientWidth - 16);
      setPreviewScale(Math.min(1, avail / A4_SHEET_WIDTH_PX));
    };

    updateScale();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(updateScale);
      ro.observe(container);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', updateScale);
    return () => window.removeEventListener('resize', updateScale);
  }, []);

  const safeFileSlug = (show.artistName.trim() || 'rider-tecnico')
    .toLowerCase()
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/^-|-$/g, '');

  const getEquipment = (id: string) => state.equipments.find(e => e.id === id);

  const musiciansLabel =
    show.musiciansCount !== null && show.musiciansCount !== undefined
      ? `${show.musiciansCount} ${show.musiciansCount === 1 ? 'músico' : 'músicos'}`
      : show.lineUp.trim() || 'Formação a definir';

  const headerTypeLabel = show.showName.trim()
    ? show.showName.trim().toUpperCase()
    : show.musiciansCount === 1
    ? 'SHOW SOLO'
    : 'MAPA E CABEAMENTO';

  const usedCategories = new Set(
    state.connections.map(c => c.category || inferConnectionCategory(c.signalType))
  );
  const legendStyles =
    usedCategories.size > 0
      ? state.connectionStyles.filter(s => usedCategories.has(s.category))
      : state.connectionStyles.slice(0, 4);

  const dispositionText = show.stageDisposition?.trim() || state.houseInfra.stageNotes.trim() || '';

  const runOptionalPreExportOrganize = async () => {
    if (!autoOrganizeOnExport || state.connections.length === 0) return;
    const organized = organizeCableRoutes(
      state.equipments,
      state.connections,
      compactMapInPreview,
      undefined,
      {
        preserveManual: true,
        routeAreas: state.stageConfig.routeAreas,
      }
    );
    setState(prev => ({ ...prev, connections: organized }));
    await new Promise<void>(resolve => {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
    });
  };

  const handleOrganizeNow = () => {
    if (state.connections.length === 0) return;
    const organized = organizeCableRoutes(
      state.equipments,
      state.connections,
      compactMapInPreview,
      undefined,
      {
        preserveManual: true,
        routeAreas: state.stageConfig.routeAreas,
      }
    );
    setState(prev => ({ ...prev, connections: organized }));
  };

  const captureSheetPages = async (): Promise<HTMLCanvasElement[]> => {
    await runOptionalPreExportOrganize();
    const activeSheets = pageRefs.current
      .slice(0, plan.pages.length)
      .filter((el): el is HTMLDivElement => el !== null);

    const canvases: HTMLCanvasElement[] = [];
    for (const sheetEl of activeSheets) {
      const canvas = await captureElementToCanvas(sheetEl, {
        scale: exportScale,
        width: A4_SHEET_WIDTH_PX,
        height: A4_SHEET_HEIGHT_PX,
      });
      canvases.push(canvas);
    }
    return canvases;
  };

  const handlePrint = async () => {
    await runOptionalPreExportOrganize();
    window.print();
  };

  const handleExportPDF = async () => {
    setIsExporting(true);
    setExportError(null);

    try {
      const canvases = await captureSheetPages();
      if (canvases.length === 0) return;

      const pdf = new jsPDF({
        orientation: 'landscape',
        unit: 'mm',
        format: 'a4',
      });
      const pageWidth = pdf.internal.pageSize.getWidth(); // 297mm
      const pageHeight = pdf.internal.pageSize.getHeight(); // 210mm

      canvases.forEach((canvas, idx) => {
        if (idx > 0) pdf.addPage('a4', 'landscape');
        const imgData = canvas.toDataURL('image/jpeg', 0.96);
        pdf.addImage(imgData, 'JPEG', 0, 0, pageWidth, pageHeight);
      });

      const pdfBlob = pdf.output('blob');
      triggerBlobDownload(pdfBlob, `rider-tecnico-${safeFileSlug || 'projeto'}.pdf`);
    } catch (err) {
      console.error('Erro ao gerar PDF:', err);
      setExportError(
        label('Não foi possível gerar o PDF automaticamente. Use o botão "Imprimir" para salvar como PDF.', 'Could not generate the PDF automatically. Use the "Print" button to save as PDF.')
      );
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportImages = async (format: 'png' | 'jpeg') => {
    setIsExporting(true);
    setExportError(null);

    try {
      const canvases = await captureSheetPages();
      if (canvases.length === 0) return;

      const mime = format === 'png' ? 'image/png' : 'image/jpeg';
      const ext = format === 'png' ? 'png' : 'jpg';
      const total = canvases.length;

      for (let i = 0; i < total; i++) {
        const blob = await canvasToBlob(canvases[i], mime, 0.95);
        const suffix = total > 1 ? `-pagina-${i + 1}` : '';
        triggerBlobDownload(
          blob,
          `rider-tecnico-${safeFileSlug || 'projeto'}${suffix}.${ext}`
        );
      }
    } catch (err) {
      console.error(`Erro ao gerar ${format.toUpperCase()}:`, err);
      setExportError(
        label(`Ocorreu um erro ao exportar em ${format.toUpperCase()}. Tente novamente em resolução 2x.`, `An error occurred while exporting as ${format.toUpperCase()}. Please try again at 2x resolution.`)
      );
    } finally {
      setIsExporting(false);
    }
  };

  const renderCablingTable = (connections: RiderState['connections']) => (
    <div className="space-y-1.5">
      <h2 style={{ color: accentColor }} className="text-[12px] font-bold text-[#C94B45] leading-tight">
        {label('Cabeamento', 'Cabling')} {state.connections.length > 0 ? `(${state.connections.length})` : ''}
      </h2>
      {connections.length > 0 ? (
        <div className="border border-slate-200 rounded-md overflow-hidden">
          <table className="w-full text-left text-[9.5px] border-collapse leading-tight">
            <thead className="bg-[#292E30] text-white font-semibold">
              <tr>
                <th className="py-1.5 px-2">{label('De', 'From')}</th>
                <th className="py-1.5 px-2">{label('Para', 'To')}</th>
                <th className="py-1.5 px-2">{label('Cabo', 'Cable')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {connections.map(conn => {
                const srcEq = getEquipment(conn.sourceEquipmentId);
                const dstEq = getEquipment(conn.destEquipmentId);
                const srcPort = srcEq?.ports.find(p => p.id === conn.sourcePortId);
                const dstPort = dstEq?.ports.find(p => p.id === conn.destPortId);
                const broken = isConnectionBroken(conn, state.equipments);
                const extraDetails = [
                  conn.quantity && conn.quantity > 1 ? `${conn.quantity}x` : '',
                  conn.length || '',
                  conn.notes || '',
                ]
                  .filter(Boolean)
                  .join(' · ');

                return (
                  <tr
                    key={conn.id}
                    className={broken ? 'bg-rose-50' : 'odd:bg-white even:bg-slate-50/80'}
                  >
                    <td className="py-[3px] px-2 text-slate-900 align-top">
                      <span className="font-semibold">{srcEq?.name || label('Removido', 'Removed')}</span>
                      {srcPort ? (
                        <span className="text-slate-500">, {srcPort.name}</span>
                      ) : (
                        <span className="text-rose-700">{label(' (ponto ausente)', ' (missing port)')}</span>
                      )}
                    </td>
                    <td className="py-[3px] px-2 text-slate-900 align-top">
                      <span className="font-semibold">{dstEq?.name || label('Removido', 'Removed')}</span>
                      {dstPort ? (
                        <span className="text-slate-500">, {dstPort.name}</span>
                      ) : (
                        <span className="text-rose-700"> (ponto ausente)</span>
                      )}
                    </td>
                    <td className="py-[3px] px-2 text-slate-800 align-top">
                      <span className="font-medium">{conn.cableType}</span>
                      {extraDetails && (
                        <span className="block text-[8.5px] text-slate-500 tabular-nums mt-0.5">
                          {extraDetails}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-[10px] text-slate-500 border border-dashed border-slate-200 rounded-md p-3">
          {label('Nenhuma conexão registrada até o momento.', 'No connections have been recorded yet.')}
        </p>
      )}
    </div>
  );

  const renderEquipmentCardList = (
    title: string,
    items: RiderState['equipments'],
    emptyMessage: string
  ) => (
    <div className="space-y-1 min-w-0">
      <h3 style={{ color: accentColor }} className="text-[11px] font-bold text-[#C94B45] leading-tight">{title}</h3>
      {items.length > 0 ? (
        <ul className="divide-y divide-slate-200 border border-slate-200 rounded-md text-[9.5px] leading-tight">
          {items.map(eq => {
            const drumDetail = eq.drumConfig?.detailedConfig;
            const drumParts = drumDetail?.components || [];
            return (
              <li key={eq.id} className="px-2 py-[3px] flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <span className="font-semibold text-slate-900">{eq.name}</span>
                  {eq.identification && (
                    <span className="text-slate-600"> · {eq.identification}</span>
                  )}
                  {drumDetail && drumParts.length > 0 && (
                    <p className="text-slate-500 text-[8.5px] mt-0.5">
                      {drumDetail.kitType === 'electronic' ? 'Bateria eletrônica' : 'Bateria acústica'}
                      {drumDetail.kickPedal === 'double' ? ' · pedal duplo' : ' · pedal simples'}
                      {' · '}
                      {drumParts.map(part => `${part.name}${part.size ? ` (${part.size})` : ''}`).join(', ')}
                    </p>
                  )}
                </div>
                <span className="font-mono text-slate-500 tabular-nums shrink-0">
                  ×{eq.quantity}
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-[9.5px] text-slate-500">{emptyMessage}</p>
      )}
    </div>
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-5 text-zinc-100 print:max-w-none print:p-0 print:m-0 print:space-y-0 print:text-slate-900">
      {/* Export Control Bar */}
      <section className="bg-[#14171a] rounded-xl border border-[#23282e] p-5 space-y-4 print:hidden">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-zinc-100">{label('Pré-visualização e exportação', 'Preview & Export')}</h2>
            <p className="text-xs sm:text-sm text-zinc-400 mt-1">
              {label('Composição unificada em formato A4 horizontal (paisagem). PDF, PNG, JPEG e impressão reproduzem exatamente esta folha clara.','Unified A4 landscape layout. PDF, PNG, JPEG and print reproduce this exact sheet.')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handlePrint}
              disabled={isExporting}
              className="border border-[#2c3138] bg-[#1b1f24] hover:bg-[#23282e] text-zinc-200 px-3.5 py-2.5 rounded-lg text-sm font-medium transition flex items-center gap-2 min-h-[42px] whitespace-nowrap shrink-0"
            >
              <Printer className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{label('Imprimir', 'Print')}</span>
            </button>

            <button
              type="button"
              onClick={handleExportPDF}
              disabled={isExporting}
              className="bg-[var(--nv-brand)] hover:bg-[var(--nv-brand-hover)] disabled:opacity-50 text-white px-4 py-2.5 rounded-lg text-sm font-semibold transition flex items-center gap-2 min-h-[42px] whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{isExporting ? label('Gerando...', 'Generating...') : label('Exportar PDF', 'Export PDF')}</span>
            </button>

            <button
              type="button"
              onClick={() => handleExportImages('png')}
              disabled={isExporting}
              className="bg-[#181b1f] hover:bg-[#23282e] border border-[#2c3138] disabled:opacity-50 text-zinc-100 px-3.5 py-2.5 rounded-lg text-sm font-medium transition flex items-center gap-2 min-h-[42px] whitespace-nowrap shrink-0"
            >
              <ImageIcon className="w-4 h-4 shrink-0 text-[var(--nv-brand)]" aria-hidden="true" />
              <span>{isExporting ? label('Gerando...', 'Generating...') : label('Exportar PNG', 'Export PNG')}</span>
            </button>

            <button
              type="button"
              onClick={() => handleExportImages('jpeg')}
              disabled={isExporting}
              className="bg-[#181b1f] hover:bg-[#23282e] border border-[#2c3138] disabled:opacity-50 text-zinc-100 px-3.5 py-2.5 rounded-lg text-sm font-medium transition flex items-center gap-2 min-h-[42px] whitespace-nowrap shrink-0"
            >
              <ImageIcon className="w-4 h-4 shrink-0 text-sky-400" aria-hidden="true" />
              <span>{isExporting ? label('Gerando...', 'Generating...') : label('Exportar JPEG', 'Export JPEG')}</span>
            </button>
          </div>
        </div>

        {/* Export & Layout Settings */}
        <div className="pt-3.5 border-t border-[#23282e] flex flex-wrap items-center gap-4 text-xs text-zinc-300">
          <label className="flex items-center gap-2 cursor-pointer font-medium text-zinc-200">
            <input
              type="checkbox"
              checked={autoOrganizeOnExport}
              onChange={e =>
                setState(prev => ({
                  ...prev,
                  stageConfig: { ...prev.stageConfig, autoOrganizeOnExport: e.target.checked },
                }))
              }
              className="rounded border-[#2c3138] bg-[#1b1f24] accent-[var(--nv-brand)]"
            />
            <span>{label('Organizar cabos automaticamente antes de exportar', 'Automatically organize cables before export')}</span>
          </label>

          {state.connections.length > 0 && (
            <button
              type="button"
              onClick={handleOrganizeNow}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[var(--nv-brand)]/40 bg-[var(--nv-brand-soft)] text-[var(--nv-brand)] hover:bg-[var(--nv-surface-3)] font-medium transition"
            >
              <Route className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{label('Organizar cabos agora', 'Organize cables now')}</span>
            </button>
          )}

          <label className="flex items-center gap-2">
            <span className="font-semibold text-zinc-300">{label('Resolução:', 'Resolution:')}</span>
            <select
              value={exportScale}
              onChange={e => setExportScale(Number(e.target.value) as 2 | 3)}
              className="px-2.5 py-1.5 border border-[#2c3138] rounded-md bg-[#1b1f24] text-zinc-100"
            >
              <option value={2}>{label('2x Alta (2244×1588px)', '2x High (2244×1588px)')}</option>
              <option value={3}>{label('3x Impressão (3366×2382px)', '3x Print (3366×2382px)')}</option>
            </select>
          </label>

          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2 cursor-pointer rounded-md border border-[#2c3138] bg-[#1b1f24] px-3 py-1.5 text-zinc-200">
              <span className="font-semibold">{label('Logo do artista', 'Artist logo')}</span>
              <input type="file" accept="image/png,image/jpeg,image/webp" aria-label={label('Enviar logo do artista', 'Upload artist logo')} onChange={handlePdfLogoUpload} className="max-w-[190px] text-[10px] text-zinc-400 file:mr-2 file:rounded file:border-0 file:bg-[#30363d] file:px-2 file:py-1 file:text-zinc-100" />
            </label>
            {show.pdfLogoDataUrl && (
              <button type="button" onClick={() => setState(prev => ({ ...prev, showDetails: { ...prev.showDetails, pdfLogoDataUrl: undefined } }))} className="rounded-md border border-rose-500/30 px-2.5 py-1.5 text-[11px] text-rose-300 hover:bg-rose-500/10">
                {label('Remover logo', 'Remove logo')}
              </button>
            )}
          </div>

          <label className="flex items-center gap-2 cursor-pointer">
            <span className="font-semibold text-zinc-300">{label('Cor de destaque do PDF:', 'PDF accent color:')}</span>
            <input type="color" aria-label={label('Cor de destaque do PDF', 'PDF accent color')} value={accentColor} onChange={e => handleShowChange('accentColor', e.target.value)} className="h-8 w-10 cursor-pointer rounded border border-[#2c3138] bg-transparent p-0.5" />
            <span className="font-mono text-[10px] text-zinc-400">{accentColor.toUpperCase()}</span>
          </label>

          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[#2c3138] bg-[#171b20] px-3 py-2">
            <label className="flex items-center gap-2 cursor-pointer text-zinc-200">
              <input
                type="checkbox"
                checked={Boolean(show.pdfWatermarkEnabled)}
                onChange={e => setState(prev => ({ ...prev, showDetails: { ...prev.showDetails, pdfWatermarkEnabled: e.target.checked } }))}
                className="accent-[#C94B45]"
              />
              <span className="font-semibold">{label("Marca-d'água", 'Watermark')}</span>
            </label>
            <input
              type="text"
              aria-label={label("Texto da marca-d'água", 'Watermark text')}
              value={show.pdfWatermarkText ?? 'NAVARRO'}
              onChange={e => handleShowChange('pdfWatermarkText', e.target.value)}
              placeholder="NAVARRO"
              className="min-w-[120px] flex-1 rounded border border-[#2c3138] bg-[#1b1f24] px-2 py-1.5 text-zinc-100"
            />
            <label className="flex items-center gap-2 text-[11px] text-zinc-400">
              {label('Opacidade', 'Opacity')}
              <input
                type="range"
                min={0.04}
                max={0.24}
                step={0.02}
                value={show.pdfWatermarkOpacity ?? 0.12}
                onChange={e => handleShowChange('pdfWatermarkOpacity', Number(e.target.value))}
                className="w-20 accent-[#C94B45]"
              />
            </label>
          </div>

          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={compactMapInPreview}
              onChange={e => setCompactMapInPreview(e.target.checked)}
              className="rounded border-[#2c3138] bg-[#1b1f24] accent-[var(--nv-brand)]"
            />
            <span>{label('Mapa compacto', 'Compact map')}</span>
          </label>

          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={showMapTextInPreview} onChange={e => setShowMapTextInPreview(e.target.checked)} className="rounded border-[#2c3138] bg-[#1b1f24] accent-[#C94B45]" />
            <span>{label('Textos do mapa', 'Map labels')}</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={showMapConnectionsInPreview} onChange={e => setShowMapConnectionsInPreview(e.target.checked)} className="rounded border-[#2c3138] bg-[#1b1f24] accent-[#C94B45]" />
            <span>{label('Linhas de conexão', 'Connection lines')}</span>
          </label>

          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={showCableLabelsInPreview}
              onChange={e => setShowCableLabelsInPreview(e.target.checked)}
              className="rounded border-[#2c3138] bg-[#1b1f24] accent-[var(--nv-brand)]"
            />
            <span>{label('Rótulos de cabos no mapa', 'Cable labels on map')}</span>
          </label>
        </div>

        {exportError && (
          <div
            role="alert"
            className="p-3 rounded-lg bg-rose-950/60 border border-rose-500/40 text-xs text-rose-200"
          >
            {exportError}
          </div>
        )}

        {/* Multi-page Overflow Notice (only shown if rider is exceptionally long) */}
        {plan.hasOverflow && (
          <div
            role="status"
            className="p-3.5 rounded-lg bg-sky-950/50 border border-sky-500/40 text-xs text-sky-200 flex items-start gap-2.5"
          >
            <Info className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-bold">
                Rider extenso distribuído em {plan.pages.length} páginas A4 horizontais
              </p>
              <p className="mt-0.5 text-sky-300/90">
                {label('Para evitar textos ilegíveis ou cortes em tabelas, o conteúdo excedente foi organizado automaticamente na página seguinte. A exportação em PDF, PNG e JPEG incluirá todas as páginas.', 'To avoid unreadable text or clipped tables, overflow content was automatically moved to the next page. PDF, PNG and JPEG exports include all pages.')}
              </p>
            </div>
          </div>
        )}

        {/* Non-blocking Warnings Summary */}
        {warnings.length > 0 && (
          <div className="p-3.5 rounded-lg bg-amber-950/50 border border-amber-500/40 text-xs text-amber-200 space-y-1.5">
            <div className="font-bold flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-amber-400" aria-hidden="true" />
              <span>{label('Avisos antes de enviar', 'Pre-export warnings')} ({warnings.length}) — {label('não impedem a exportação', 'do not block export')}</span>
            </div>
            <ul className="list-disc pl-5 space-y-0.5">
              {warnings.slice(0, 4).map(w => (
                <li key={w.id}>
                  <button
                    type="button"
                    onClick={() => onNavigateTab(w.tab)}
                    className="underline hover:text-white text-left"
                  >
                    {language === 'en' && w.id === 'warn-artist-name' ? 'Artist/band name not provided' : w.title}
                  </button>
                </li>
              ))}
              {warnings.length > 4 && <li>{language === 'en' ? `...and ${warnings.length - 4} more warning(s).` : `... e mais ${warnings.length - 4} aviso(s).`}</li>}
            </ul>
          </div>
        )}
      </section>

      {/* Documentary Forms directly inside Pré-visualização e Exportação */}
      <section
        data-testid="documentary-form-section"
        className="bg-[#14171a] rounded-xl border border-[#23282e] overflow-hidden print:hidden"
      >
        <div className="px-5 py-3.5 bg-[#181b1f] border-b border-[#23282e] flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-zinc-100">
              {label('Formulário documental do rider (atualização ao vivo na folha A4)', 'Rider document form (live updates on the A4 sheet)')}
            </h3>
            <p className="text-xs text-zinc-400">
              {label('Preencha contatos, horários de produção, solicitações à casa, observações técnicas e burocracias diretamente aqui. Os dados permanecem sincronizados com todo o projeto.','Enter contacts, production schedule, venue requirements, technical notes and administrative details here. The data stays synchronized across the project.')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setIsDocFormOpen(o => !o)}
            className="px-3 py-1.5 rounded-lg border border-[#2c3138] bg-[#1b1f24] hover:bg-[#23282e] text-xs font-medium text-zinc-200 flex items-center gap-1.5 shrink-0"
          >
            <span>{isDocFormOpen ? label('Recolher campos', 'Collapse fields') : label('Editar informações', 'Edit details')}</span>
            {isDocFormOpen ? (
              <ChevronUp className="w-4 h-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        </div>

        {isDocFormOpen && (
          <div className="p-5 grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Group 1: Contatos */}
            <fieldset
              data-testid="doc-group-contatos"
              className="rounded-xl border border-[#252a30] p-4 space-y-3 bg-[#181b1f]/60"
            >
              <legend className="px-2 text-xs font-bold uppercase tracking-wider text-[var(--nv-brand)] flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{label('Contatos', 'Contacts')}</span>
              </legend>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label htmlFor="prevContactName" className="block font-semibold text-zinc-300 mb-1">
                    {label('Nome dos responsáveis', 'Responsible persons')}
                  </label>
                  <input
                    id="prevContactName"
                    type="text"
                    value={show.contactName}
                    onChange={e => handleShowChange('contactName', e.target.value)}
                    placeholder={label('Produtor / Técnico responsável', 'Producer / Technical contact')}
                    className="w-full px-3 py-2 bg-[#121417] border border-[#2c3138] rounded-lg text-xs text-zinc-100 placeholder:text-zinc-500"
                  />
                </div>
                <div>
                  <label htmlFor="prevContactPhone" className="block font-semibold text-zinc-300 mb-1">
                    {label('Telefone / WhatsApp', 'Phone / WhatsApp')}
                  </label>
                  <input
                    id="prevContactPhone"
                    type="text"
                    value={show.contactPhone}
                    onChange={e => handleShowChange('contactPhone', e.target.value)}
                    placeholder="(11) 99999-9999"
                    className="w-full px-3 py-2 bg-[#121417] border border-[#2c3138] rounded-lg text-xs text-zinc-100 placeholder:text-zinc-500 tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="prevContactEmail" className="block font-semibold text-zinc-300 mb-1">
                    E-mail
                  </label>
                  <input
                    id="prevContactEmail"
                    type="email"
                    value={show.contactEmail}
                    onChange={e => handleShowChange('contactEmail', e.target.value)}
                    placeholder="contato@banda.com"
                    className="w-full px-3 py-2 bg-[#121417] border border-[#2c3138] rounded-lg text-xs text-zinc-100 placeholder:text-zinc-500"
                  />
                </div>
                <div>
                  <label htmlFor="prevContactSocial" className="block font-semibold text-zinc-300 mb-1">
                    {label('Outros meios de contato', 'Other contact methods')}
                  </label>
                  <input
                    id="prevContactSocial"
                    type="text"
                    value={show.contactSocial || ''}
                    onChange={e => handleShowChange('contactSocial', e.target.value)}
                    placeholder={label('Instagram, site ou segundo contato', 'Instagram, website or alternate contact')}
                    className="w-full px-3 py-2 bg-[#121417] border border-[#2c3138] rounded-lg text-xs text-zinc-100 placeholder:text-zinc-500"
                  />
                </div>
              </div>
            </fieldset>

            {/* Group 2: Produção e logística */}
            <fieldset
              data-testid="doc-group-producao"
              className="rounded-xl border border-[#252a30] p-4 space-y-3 bg-[#181b1f]/60"
            >
              <legend className="px-2 text-xs font-bold uppercase tracking-wider text-[var(--nv-brand)] flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{label('Produção e logística', 'Production & logistics')}</span>
              </legend>
              <div className="grid grid-cols-3 gap-3 text-xs">
                <div>
                  <label htmlFor="prevSetupMin" className="block font-semibold text-zinc-300 mb-1">
                    {label('Montagem (min)', 'Setup (min)')}
                  </label>
                  <input
                    id="prevSetupMin"
                    type="number"
                    min={0}
                    value={show.setupTimeMinutes ?? ''}
                    onChange={e => handleShowNullableNumber('setupTimeMinutes', e.target.value)}
                    placeholder="Ex.: 20"
                    className="w-full px-3 py-2 bg-[#121417] border border-[#2c3138] rounded-lg text-xs text-zinc-100 placeholder:text-zinc-500 tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="prevSoundCheckMin" className="block font-semibold text-zinc-300 mb-1">
                    {label('Passagem de som (min)', 'Soundcheck (min)')}
                  </label>
                  <input
                    id="prevSoundCheckMin"
                    type="number"
                    min={0}
                    value={show.soundCheckMinutes ?? ''}
                    onChange={e => handleShowNullableNumber('soundCheckMinutes', e.target.value)}
                    placeholder="Ex.: 40"
                    className="w-full px-3 py-2 bg-[#121417] border border-[#2c3138] rounded-lg text-xs text-zinc-100 placeholder:text-zinc-500 tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="prevDurationMin" className="block font-semibold text-zinc-300 mb-1">
                    {label('Duração prevista (min)', 'Expected duration (min)')}
                  </label>
                  <input
                    id="prevDurationMin"
                    type="number"
                    min={0}
                    value={show.durationMinutes ?? ''}
                    onChange={e => handleShowNullableNumber('durationMinutes', e.target.value)}
                    placeholder="Ex.: 90"
                    className="w-full px-3 py-2 bg-[#121417] border border-[#2c3138] rounded-lg text-xs text-zinc-100 placeholder:text-zinc-500 tabular-nums"
                  />
                </div>
              </div>
              <div className="text-xs">
                <label htmlFor="prevScheduleNotes" className="block font-semibold text-zinc-300 mb-1">
                  {label('Horários e informações para a produção', 'Production schedule and details')}
                </label>
                <input
                  id="prevScheduleNotes"
                  type="text"
                  value={show.scheduleNotes || ''}
                  onChange={e => handleShowChange('scheduleNotes', e.target.value)}
                  placeholder="Ex.: Chegada 16h, passagem 17h30, acesso de carga pela doca lateral..."
                  className="w-full px-3 py-2 bg-[#121417] border border-[#2c3138] rounded-lg text-xs text-zinc-100 placeholder:text-zinc-500"
                />
              </div>
            </fieldset>

            {/* Group 3: Solicitações à casa */}
            <fieldset
              data-testid="doc-group-solicitacoes"
              className="rounded-xl border border-[#252a30] p-4 space-y-3 bg-[#181b1f]/60"
            >
              <legend className="px-2 text-xs font-bold uppercase tracking-wider text-sky-400 flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{label('Solicitações à casa', 'Venue requirements')}</span>
              </legend>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label htmlFor="prevPaChannels" className="block font-semibold text-zinc-300 mb-1">
                    {label('Canais no PA / Mesa', 'FOH / console channels')}
                  </label>
                  <input
                    id="prevPaChannels"
                    type="number"
                    min={0}
                    value={infra.paChannelsRequired ?? ''}
                    onChange={e => handleInfraNullableNumber('paChannelsRequired', e.target.value)}
                    placeholder={label('A definir', 'To be defined')}
                    className="w-full px-3 py-2 bg-[#121417] border border-[#2c3138] rounded-lg text-xs text-zinc-100 placeholder:text-zinc-500 tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="prevPaDesc" className="block font-semibold text-zinc-300 mb-1">
                    {label('Infraestrutura / PA necessário', 'Required PA / infrastructure')}
                  </label>
                  <input
                    id="prevPaDesc"
                    type="text"
                    value={infra.paDescription}
                    onChange={e => handleInfraChange('paDescription', e.target.value)}
                    placeholder={label("Ex.: PA estéreo com subgrave", "E.g. Stereo PA with subwoofer")}
                    className="w-full px-3 py-2 bg-[#121417] border border-[#2c3138] rounded-lg text-xs text-zinc-100 placeholder:text-zinc-500"
                  />
                </div>
                <div>
                  <label htmlFor="prevMonitorsReq" className="block font-semibold text-zinc-300 mb-1">
                    {label('Retornos / Monitores (qtd.)', 'Monitors (quantity)')}
                  </label>
                  <input
                    id="prevMonitorsReq"
                    type="number"
                    min={0}
                    value={infra.monitorsRequired ?? ''}
                    onChange={e => handleInfraNullableNumber('monitorsRequired', e.target.value)}
                    placeholder="A definir"
                    className="w-full px-3 py-2 bg-[#121417] border border-[#2c3138] rounded-lg text-xs text-zinc-100 placeholder:text-zinc-500 tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="prevMonitorMixes" className="block font-semibold text-zinc-300 mb-1">
                    {label('Vias de retorno (auxiliares)', 'Monitor mixes (aux sends)')}
                  </label>
                  <input
                    id="prevMonitorMixes"
                    type="number"
                    min={0}
                    value={infra.monitorMixesCount ?? ''}
                    onChange={e => handleInfraNullableNumber('monitorMixesCount', e.target.value)}
                    placeholder="A definir"
                    className="w-full px-3 py-2 bg-[#121417] border border-[#2c3138] rounded-lg text-xs text-zinc-100 placeholder:text-zinc-500 tabular-nums"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="prevMonitorsDesc" className="block font-semibold text-zinc-300 mb-1">
                    {label('Detalhes dos retornos / monitoração', 'Monitor details')}
                  </label>
                  <input
                    id="prevMonitorsDesc"
                    type="text"
                    value={infra.monitorsDescription}
                    onChange={e => handleInfraChange('monitorsDescription', e.target.value)}
                    placeholder="Ex.: 2 cunhas na frente + ponto de fone"
                    className="w-full px-3 py-2 bg-[#121417] border border-[#2c3138] rounded-lg text-xs text-zinc-100 placeholder:text-zinc-500"
                  />
                </div>
                <div>
                  <label htmlFor="prevPowerDrops" className="block font-semibold text-zinc-300 mb-1">
                    {label('Necessidades de energia', 'Power requirements')}
                  </label>
                  <input
                    id="prevPowerDrops"
                    type="text"
                    value={infra.powerDrops}
                    onChange={e => handleInfraChange('powerDrops', e.target.value)}
                    placeholder="Ex.: 2 pontos aterrados 2P+T"
                    className="w-full px-3 py-2 bg-[#121417] border border-[#2c3138] rounded-lg text-xs text-zinc-100 placeholder:text-zinc-500"
                  />
                </div>
                <div>
                  <label htmlFor="prevPowerVolt" className="block font-semibold text-zinc-300 mb-1">
                    {label('Voltagem', 'Voltage')}
                  </label>
                  <input
                    id="prevPowerVolt"
                    type="text"
                    value={infra.powerVoltage}
                    onChange={e => handleInfraChange('powerVoltage', e.target.value)}
                    placeholder="Ex.: 110V / 220V"
                    className="w-full px-3 py-2 bg-[#121417] border border-[#2c3138] rounded-lg text-xs text-zinc-100 placeholder:text-zinc-500"
                  />
                </div>
                <div>
                  <label htmlFor="prevStandsCount" className="block font-semibold text-zinc-300 mb-1">
                    {label('Suportes e pedestais (qtd.)', 'Stands (quantity)')}
                  </label>
                  <input
                    id="prevStandsCount"
                    type="number"
                    min={0}
                    value={infra.standsCount ?? ''}
                    onChange={e => handleInfraNullableNumber('standsCount', e.target.value)}
                    placeholder="Ex.: 4"
                    className="w-full px-3 py-2 bg-[#121417] border border-[#2c3138] rounded-lg text-xs text-zinc-100 placeholder:text-zinc-500 tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="prevRisersDim" className="block font-semibold text-zinc-300 mb-1">
                    {label('Mesas / Praticáveis', 'Tables / risers')}
                  </label>
                  <input
                    id="prevRisersDim"
                    type="text"
                    value={infra.risersDimensions}
                    onChange={e => handleInfraChange('risersDimensions', e.target.value)}
                    placeholder={label("Ex.: 1 mesa de apoio + praticável 2x2m", "E.g. One utility table + 2×2 m riser")}
                    className="w-full px-3 py-2 bg-[#121417] border border-[#2c3138] rounded-lg text-xs text-zinc-100 placeholder:text-zinc-500"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="prevAdditionalReq" className="block font-semibold text-zinc-300 mb-1">
                    {label('Outras solicitações técnicas / equipamentos que a casa deve fornecer', 'Other technical requirements / equipment to be provided by the venue')}
                  </label>
                  <input
                    id="prevAdditionalReq"
                    type="text"
                    value={infra.additionalRequests || ''}
                    onChange={e => handleInfraChange('additionalRequests', e.target.value)}
                    placeholder={label("Ex.: Tapete para bateria, 2 Direct Boxes passivos, banquetas sem braço...", "E.g. Drum rug, two passive Direct Boxes, armless stools...")}
                    className="w-full px-3 py-2 bg-[#121417] border border-[#2c3138] rounded-lg text-xs text-zinc-100 placeholder:text-zinc-500"
                  />
                </div>
              </div>

              {casaOnStage.length > 0 && (
                <div className="rounded-lg bg-sky-950/50 border border-sky-500/30 px-3 py-2 text-[11px] text-sky-200">
                  <span className="font-semibold">
                    {label('Itens da casa já no mapa de palco (sincronizados automaticamente):', 'Venue items already on the stage plot (automatically synchronized):')}
                  </span>{' '}
                  {casaOnStage.map(e => `${e.quantity > 1 ? `${e.quantity}x ` : ''}${e.name}`).join(', ')}.
                </div>
              )}
            </fieldset>

            {/* Group 4: Observações e campos personalizados */}
            <fieldset
              data-testid="doc-group-observacoes"
              className="rounded-xl border border-[#252a30] p-4 space-y-3 bg-[#181b1f]/60"
            >
              <legend className="px-2 text-xs font-bold uppercase tracking-wider text-[var(--nv-brand)] flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{label('Observações', 'Notes')}</span>
              </legend>

              <div className="text-xs">
                <label htmlFor="prevStageDisp" className="block font-semibold text-zinc-300 mb-1">
                  {label('Disposição geral no palco', 'Overall stage layout')}
                </label>
                <input
                  id="prevStageDisp"
                  type="text"
                  value={show.stageDisposition || ''}
                  onChange={e => handleShowChange('stageDisposition', e.target.value)}
                  placeholder="Ex.: Voz ao centro, bateria ao fundo, amplificadores laterais..."
                  className="w-full px-3 py-2 bg-[#121417] border border-[#2c3138] rounded-lg text-xs text-zinc-100 placeholder:text-zinc-500"
                />
              </div>

              <div className="text-xs">
                <label htmlFor="prevShowNotes" className="block font-semibold text-zinc-300 mb-1">
                  {label('Instruções adicionais para a equipe da casa', 'Additional instructions for venue crew')}
                </label>
                <textarea
                  id="prevShowNotes"
                  rows={3}
                  value={show.notes}
                  onChange={e => handleShowChange('notes', e.target.value)}
                  placeholder={label("Orientações sobre phantom power, troca de palco, iluminação ou logística...", "Notes on phantom power, stage changeover, lighting or logistics...")}
                  className="w-full px-3 py-2 bg-[#121417] border border-[#2c3138] rounded-lg text-xs text-zinc-100 placeholder:text-zinc-500"
                />
              </div>

              <div className="pt-2 border-t border-[#252a30] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-zinc-200">
                    Campos personalizados ({infra.customRequirements.length})
                  </span>
                  <button
                    type="button"
                    data-testid="add-custom-req-button"
                    onClick={handleAddCustomReq}
                    className="text-[11px] bg-[var(--nv-brand-soft)] hover:bg-[var(--nv-surface-3)] text-[var(--nv-brand)] font-semibold px-2.5 py-1.5 rounded-lg border border-[var(--nv-brand)]/40 transition flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{label('Adicionar campo', 'Add field')}</span>
                  </button>
                </div>

                {infra.customRequirements.length > 0 ? (
                  <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
                    {infra.customRequirements.map(req => (
                      <div
                        key={req.id}
                        className="bg-[#14171a] p-2 rounded-lg border border-[#252a30] grid grid-cols-12 gap-1.5 items-center text-xs"
                      >
                        <input
                          type="text"
                          aria-label={label('Título da solicitação personalizada', 'Custom request title')}
                          value={req.title}
                          onChange={e => handleUpdateCustomReq(req.id, 'title', e.target.value)}
                          placeholder={label('Solicitação (ex.: Camarim)', 'Request (e.g. dressing room)')}
                          className="col-span-4 px-2 py-1.5 bg-[#121417] border border-[#2c3138] rounded text-xs font-medium text-zinc-100 placeholder:text-zinc-500"
                        />
                        <input
                          type="text"
                          aria-label={label('Detalhe da solicitação personalizada', 'Custom request details')}
                          value={req.description}
                          onChange={e =>
                            handleUpdateCustomReq(req.id, 'description', e.target.value)
                          }
                          placeholder={label('Detalhes / especificação', 'Details / specification')}
                          className="col-span-5 px-2 py-1.5 bg-[#121417] border border-[#2c3138] rounded text-xs text-zinc-100 placeholder:text-zinc-500"
                        />
                        <input
                          type="number"
                          aria-label={label('Quantidade da solicitação personalizada', 'Custom request quantity')}
                          min={1}
                          value={req.quantity}
                          onChange={e =>
                            handleUpdateCustomReq(
                              req.id,
                              'quantity',
                              Math.max(1, parseInt(e.target.value, 10) || 1)
                            )
                          }
                          className="col-span-2 px-2 py-1.5 bg-[#121417] border border-[#2c3138] rounded text-xs text-zinc-100 tabular-nums"
                        />
                        <button
                          type="button"
                          onClick={() => handleDeleteCustomReq(req.id)}
                          aria-label={`Remover campo ${req.title || 'personalizado'}`}
                          className="col-span-1 p-1.5 text-zinc-400 hover:text-rose-400 rounded flex items-center justify-center"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-zinc-500">
                    Use &ldquo;Adicionar campo&rdquo; para incluir solicitações extras fora dos campos padrão.
                  </p>
                )}
              </div>
            </fieldset>

            {/* Group 5: Burocracias e documentação */}
            <fieldset
              data-testid="doc-group-burocracias"
              className="lg:col-span-2 rounded-xl border border-[#252a30] p-4 space-y-2.5 bg-[#181b1f]/60"
            >
              <legend className="px-2 text-xs font-bold uppercase tracking-wider text-[var(--nv-brand)] flex items-center gap-1.5">
                <ClipboardCheck className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{label('Burocracias e documentação', 'Administrative details')}</span>
              </legend>

              <div className="text-xs">
                <label htmlFor="prevBureaucracyNotes" className="block font-semibold text-zinc-300 mb-1">
                  {label('Documentos, autorizações, exigências administrativas e pendências de produção (opcional)', 'Documents, permits, administrative requirements and production matters (optional)')}
                </label>
                <textarea
                  id="prevBureaucracyNotes"
                  rows={3}
                  value={show.bureaucracyNotes || ''}
                  onChange={e => handleShowChange('bureaucracyNotes', e.target.value)}
                  placeholder={label("Ex.: Envio de lista de equipe (RG/CPF) até 48h antes, liberação ECAD/alvará, seguro de equipamentos, emissão de nota fiscal ou pendências administrativas...", "E.g. Submit crew list 48h in advance, ECAD/permit clearance, equipment insurance, invoice or administrative requirements...")}
                  className="w-full px-3 py-2 bg-[#121417] border border-[#2c3138] rounded-lg text-xs text-zinc-100 placeholder:text-zinc-500"
                />
                <p className="text-[11px] text-zinc-500 mt-1">
                  {label('Campo opcional: quando preenchido, aparece na prévia A4 e nas exportações (PDF/PNG/JPEG); quando vazio, não ocupa espaço no rider.', 'Optional field: when filled in, it appears in the A4 preview and exports (PDF/PNG/JPEG); when empty, it takes no space in the rider.')}
                </p>
              </div>
            </fieldset>
          </div>
        )}
      </section>

      {/* Unified A4 Landscape Preview & Export Sheets */}
      <div
        ref={previewContainerRef}
        className="w-full flex flex-col items-center gap-6 print:block print:gap-0"
      >
        {plan.pages.map((page, pageIdx) => (
          <div
            key={page.pageNumber}
            style={{
              width: Math.round(A4_SHEET_WIDTH_PX * previewScale),
              height: Math.round(A4_SHEET_HEIGHT_PX * previewScale),
            }}
            className="relative shrink-0 print:w-[297mm]! print:h-[210mm]!"
          >
            <div
              data-a4-scale-wrapper
              className="a4-scale-wrapper origin-top-left"
              style={{
                width: A4_SHEET_WIDTH_PX,
                height: A4_SHEET_HEIGHT_PX,
                transform: `scale(${previewScale})`,
              }}
            >
              <div
                ref={el => {
                  pageRefs.current[pageIdx] = el;
                }}
                data-testid={`a4-sheet-page-${page.pageNumber}`}
                style={{
                  width: A4_SHEET_WIDTH_PX,
                  height: A4_SHEET_HEIGHT_PX,
                  padding: '20px 24px',
                }}
                className="a4-sheet-page relative bg-white rounded-lg border border-slate-200 shadow-sm text-slate-900 flex flex-col justify-between overflow-hidden"
              >
                {show.pdfWatermarkEnabled && (show.pdfWatermarkText || 'NAVARRO').trim() && (
                  <div
                    aria-hidden="true"
                    data-testid="pdf-watermark"
                    className="absolute inset-0 z-0 pointer-events-none flex items-center justify-center overflow-hidden"
                  >
                    <span
                      className="font-black uppercase tracking-[0.22em] whitespace-nowrap"
                      style={{
                        color: accentColor,
                        opacity: Math.max(0.03, Math.min(0.3, show.pdfWatermarkOpacity ?? 0.12)),
                        fontSize: '46px',
                        transform: 'rotate(-28deg)',
                      }}
                    >
                      {(show.pdfWatermarkText || 'NAVARRO').trim()}
                    </span>
                  </div>
                )}
                {/* Page Header */}
                <header className="relative z-10 border-b border-slate-200 pb-2.5 shrink-0">
                  {page.isFirstPage ? (
                    <>
                      <div
                        className="w-14 h-1.5 rounded-xs mb-1.5"
                        style={{ backgroundColor: accentColor }}
                      />
                      <div className="flex items-end justify-between gap-4">
                        <div className="min-w-0 flex items-center gap-3">
                          {show.pdfLogoDataUrl && (
                            <img src={show.pdfLogoDataUrl} alt="Logo do artista" className="h-12 w-12 shrink-0 object-contain" />
                          )}
                          <div className="min-w-0">
                            <h1 style={{ color: accentColor }} className="text-[21px] font-extrabold text-[#C94B45] tracking-tight leading-tight">
                              {show.artistName.trim() || (language === 'en' ? 'Artist / Band to be defined' : 'Artista / Banda a definir')}
                            </h1>
                            {(show.venueOrEvent.trim() || show.lineUp.trim()) && (
                              <p className="text-[10.5px] text-slate-500 mt-0.5 leading-snug">
                                {[show.lineUp.trim(), show.venueOrEvent.trim()]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <p className="text-[12px] font-extrabold tracking-wide text-slate-900 uppercase">
                            {label('RIDER TÉCNICO', 'TECHNICAL RIDER')} · {headerTypeLabel}
                          </p>
                          <p className="text-[10.5px] text-slate-500 mt-0.5 tabular-nums">
                            {musiciansLabel} · {label('mapa de palco e cabeamento', 'stage plot and cabling')}
                          </p>
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="flex items-center justify-between gap-4">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="w-8 h-1.5 rounded-xs inline-block"
                          style={{ backgroundColor: accentColor }}
                        />
                        <h1 style={{ color: accentColor }} className="text-[16px] font-extrabold text-[#C94B45] tracking-tight">
                          {show.artistName.trim() || (language === 'en' ? 'Artist / Band to be defined' : 'Artista / Banda a definir')}
                        </h1>
                        <span className="text-[10.5px] text-slate-500">
                          · {label('Continuação do rider técnico', 'Technical rider continuation')}
                        </span>
                      </div>
                      <p className="text-[10.5px] font-semibold text-slate-600 uppercase">
                        {label('Página', 'Page')} {page.pageNumber} {label('de', 'of')} {plan.pages.length}
                      </p>
                    </div>
                  )}
                </header>

                {/* Page Body */}
                {page.isFirstPage ? (
                  <div className="relative z-10 flex-1 grid grid-cols-[556px_1fr] gap-5 pt-2 pb-1 min-h-0 overflow-hidden">
                    {/* Left Column: Dominant Stage Map + Legend + Equipments + Notes */}
                    <div className="flex flex-col gap-2 min-h-0 overflow-hidden">
                      <div className="h-[326px] shrink-0">
                        <StageCanvasView
                          equipments={state.equipments}
                          connections={state.connections}
                          connectionStyles={state.connectionStyles}
                          stageConfig={{
                            ...state.stageConfig,
                            compactMode: compactMapInPreview,
                          }}
                          showEquipmentBoxes={showEquipmentBoxes}
                          showMapText={showMapTextInPreview}
                          showMapConnections={showMapConnectionsInPreview}
                          stageElements={state.stageElements || []}
                          interactive={false}
                          showCableLabels={showCableLabelsInPreview}
                          theme="light"
                          language={language}
                          sheetMode
                        />
                      </div>

                      {/* Centered Clean Legend Bar */}
                      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[9.5px] text-slate-700 shrink-0 pb-0.5">
                        <span className="flex items-center gap-1.5">
                          <span className="w-3.5 h-2.5 border-2 border-slate-800 rounded-xs inline-block bg-white" />
                          <span>{label('Artista / Banda', 'Artist / Band')}</span>
                        </span>
                        <span className="flex items-center gap-1.5">
                          <span className="w-3.5 h-2.5 border-2 border-dashed border-teal-700 rounded-xs inline-block bg-teal-50/40" />
                          <span>{label('Fornecido pela casa', 'Provided by venue')}</span>
                        </span>
                        {legendStyles.map(style => (
                          <span key={style.category} className="flex items-center gap-1.5">
                            <svg width="18" height="6" aria-hidden="true">
                              <line
                                x1="0"
                                y1="3"
                                x2="18"
                                y2="3"
                                stroke={style.color}
                                strokeWidth="2.2"
                                strokeDasharray={
                                  style.lineStyle === 'dashed'
                                    ? '4 2.5'
                                    : style.lineStyle === 'dotted'
                                    ? '2 2'
                                    : undefined
                                }
                              />
                            </svg>
                            <span>{connectionStyleLabel(style)}</span>
                          </span>
                        ))}
                      </div>

                      {/* Equipment Summary & Technical Notes below Stage Map */}
                      <div className="flex-1 min-h-0 flex flex-col gap-1.5 pt-1 border-t border-slate-200">
                        {state.equipments.length > 0 && (
                          <div className="grid grid-cols-2 gap-3 items-start">
                            {renderEquipmentCardList(
                              label(`Equipamentos do artista / banda (${state.equipments.filter(e => e.owner === 'artista').length})`, `Artist / band equipment (${state.equipments.filter(e => e.owner === 'artista').length})`),
                              page.artistEquipments,
                              label('Nenhum equipamento do artista.', 'No artist equipment.')
                            )}
                            {renderEquipmentCardList(
                              label(`Equipamentos da casa no palco (${state.equipments.filter(e => e.owner === 'casa').length})`, `Venue-provided equipment on stage (${state.equipments.filter(e => e.owner === 'casa').length})`),
                              page.casaEquipments,
                              label('Nenhum item específico da casa no mapa.', 'No venue-specific items on the map.')
                            )}
                          </div>
                        )}

                        {page.showNotes && show.notes.trim() && (
                          <div className="text-[9.5px] text-slate-600 leading-[1.3] whitespace-pre-line border-t border-slate-100 pt-1">
                            <strong className="text-slate-800">{label('Observações técnicas: ', 'Technical notes: ')}</strong>
                            {show.notes}
                          </div>
                        )}

                        {page.showBureaucracy && show.bureaucracyNotes?.trim() && (
                          <div
                            data-testid="a4-bureaucracy-section"
                            className="text-[9.5px] text-slate-600 leading-[1.3] whitespace-pre-line border-t border-slate-100 pt-1"
                          >
                            <strong className="text-slate-800">{label('Burocracias e documentação: ', 'Administrative notes and documentation: ')}</strong>
                            {show.bureaucracyNotes.trim()}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Right Column: Cabeamento Table + {label('Disposição', 'Stage layout')} + {label('A casa fornece', 'Venue provides')} + {label('Tempos e contato', 'Schedule and contact')} */}
                    <div className="flex flex-col gap-1.5 min-h-0 pb-1">
                      {renderCablingTable(page.connections)}

                      {page.showDisposition && (
                        <div className="space-y-0.5">
                          <h2 style={{ color: accentColor }} className="text-[11.5px] font-bold text-[#C94B45] leading-tight">
                            {label('Disposição', 'Stage layout')}
                          </h2>
                          <p className="text-[9.5px] text-slate-700 leading-[1.3] whitespace-pre-line">
                            {dispositionText || label('A definir conforme dimensões e layout do palco.', 'To be defined according to stage dimensions and layout.')}
                          </p>
                        </div>
                      )}

                      <div className="space-y-0.5">
                        <h2 style={{ color: accentColor }} className="text-[11.5px] font-bold text-[#C94B45] leading-tight">
                          {label('A casa fornece', 'Venue provides')}
                        </h2>
                        {page.houseBullets.length > 0 ? (
                          <ul className="space-y-0.5 text-[9.5px] text-slate-700 leading-[1.3]">
                            {page.houseBullets.map((item, idx) => (
                              <li key={idx} className="flex items-start gap-1.5">
                                <span className="text-blue-600 font-bold shrink-0" aria-hidden="true">
                                  •
                                </span>
                                <span>{item}</span>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="text-[9.5px] text-slate-500">
                            {label('Itens de infraestrutura da casa a definir.', 'Venue infrastructure items to be confirmed.')}
                          </p>
                        )}
                      </div>

                      {page.showTimesAndContact && (
                        <div className="space-y-0.5 mt-auto pt-1 border-t border-slate-100">
                          <h2 style={{ color: accentColor }} className="text-[11.5px] font-bold text-[#C94B45] leading-tight">
                            {label('Tempos e contato', 'Schedule and contact')}
                          </h2>
                          <div className="text-[9.5px] text-slate-700 space-y-0.5 tabular-nums leading-[1.3]">
                            <p>
                              <strong className="text-slate-900">{label('Passagem de som:', 'Soundcheck:')}</strong>{' '}
                              {show.soundCheckMinutes !== null
                                ? `${show.soundCheckMinutes} min`
                                : '______ min'}
                              {' · '}
                              <strong className="text-slate-900">{label('Montagem:', 'Setup:')}</strong>{' '}
                              {show.setupTimeMinutes !== null
                                ? `${show.setupTimeMinutes} min`
                                : '______ min'}
                              {' · '}
                              <strong className="text-slate-900">{label('Show:', 'Performance:')}</strong>{' '}
                              {show.durationMinutes !== null
                                ? `${show.durationMinutes} min`
                                : '______ min'}
                            </p>
                            <p>
                              <strong className="text-slate-900">{label('Contato:', 'Contact:')}</strong>{' '}
                              {show.contactName.trim() || '______________________'}
                              {show.contactPhone.trim() ? ` · ${show.contactPhone.trim()}` : ''}
                              {show.contactEmail.trim() ? ` · ${show.contactEmail.trim()}` : ''}
                            </p>
                            {show.scheduleNotes?.trim() && (
                              <p>
                                <strong className="text-slate-900">{label('Produção / Horários:', 'Production / Schedule:')}</strong>{' '}
                                {show.scheduleNotes.trim()}
                              </p>
                            )}
                            {show.contactSocial?.trim() && (
                              <p>
                                <strong className="text-slate-900">{label('Rede / Canal:', 'Social / Channel:')}</strong>{' '}
                                {show.contactSocial.trim()}
                              </p>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  /* Continuation Page (only for exceptionally large riders) */
                  <div className="relative z-10 flex-1 grid grid-cols-12 gap-6 pt-3 pb-2 min-h-0 overflow-hidden">
                    <div className="col-span-6 space-y-3 min-h-0">
                      {page.connections.length > 0 && renderCablingTable(page.connections)}
                      {page.houseBullets.length > 0 && (
                        <div className="space-y-1.5">
                          <h2 style={{ color: accentColor }} className="text-[12px] font-bold text-[#C94B45]">
                            {label('A casa fornece', 'Venue provides')} (continuação)
                          </h2>
                          <ul className="space-y-1 text-[10px] text-slate-700 list-disc pl-4 marker:text-blue-600 leading-[1.35]">
                            {page.houseBullets.map((item, idx) => (
                              <li key={idx}>{item}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>

                    <div className="col-span-6 space-y-3 min-h-0">
                      {(page.artistEquipments.length > 0 || page.casaEquipments.length > 0) && (
                        <div className="grid grid-cols-2 gap-3 items-start">
                          {page.artistEquipments.length > 0 &&
                            renderEquipmentCardList(
                              label('Equipamentos do artista (cont.)', 'Artist equipment (cont.)'),
                              page.artistEquipments,
                              ''
                            )}
                          {page.casaEquipments.length > 0 &&
                            renderEquipmentCardList(
                              label('Equipamentos da casa (cont.)', 'Venue equipment (cont.)'),
                              page.casaEquipments,
                              ''
                            )}
                        </div>
                      )}

                      {page.showNotes && show.notes.trim() && (
                        <div className="space-y-1 pt-2 border-t border-slate-200">
                          <h2 style={{ color: accentColor }} className="text-[12px] font-bold text-[#C94B45]">
                            {label('Observações técnicas', 'Technical notes')}
                          </h2>
                          <p className="text-[10px] text-slate-700 leading-relaxed whitespace-pre-line">
                            {show.notes}
                          </p>
                        </div>
                      )}

                      {page.showBureaucracy && show.bureaucracyNotes?.trim() && (
                        <div
                          data-testid="a4-bureaucracy-section"
                          className="space-y-1 pt-2 border-t border-slate-200"
                        >
                          <h2 style={{ color: accentColor }} className="text-[12px] font-bold text-[#C94B45]">
                            Burocracias e documentação
                          </h2>
                          <p className="text-[10px] text-slate-700 leading-relaxed whitespace-pre-line">
                            {show.bureaucracyNotes.trim()}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Page Footer */}
                <footer className="relative z-10 pt-1.5 border-t border-slate-200 text-[9.5px] text-slate-500 flex items-center justify-between gap-2 shrink-0">
                  <span>
                    {label('Confirme medidas, entradas disponíveis e voltagem com a casa antes do show.', 'Confirm dimensions, available inputs and power requirements with the venue before the show.')}
                  </span>
                  <span className="tabular-nums">
                    {[
                      show.venueOrEvent.trim(),
                      plan.pages.length > 1 ? `Página ${page.pageNumber}/${plan.pages.length}` : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </footer>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
