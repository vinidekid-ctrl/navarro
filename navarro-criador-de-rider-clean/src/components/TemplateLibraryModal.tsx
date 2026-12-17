import React, { useMemo, useState, useEffect } from 'react';
import {
  AcousticGuitarCaptureMethod,
  AcousticGuitarConfig,
  AcousticGuitarStringType,
  RiderState,
  RiderTemplate,
  TemplateCategory,
  TemplateComplexity,
} from '../types';
import { OFFICIAL_RIDER_TEMPLATES } from '../data/officialTemplates';
import {
  createPersonalTemplateFromRider,
  deletePersonalTemplate,
  filterTemplates,
  FormationSizeFilter,
  hasInProgressRiderContent,
  instantiateTemplateToRider,
  loadPersonalTemplates,
  savePersonalTemplate,
  TEMPLATE_CATEGORY_META,
  TEMPLATE_COMPLEXITY_LABELS,
  updatePersonalTemplateMeta,
} from '../utils/templateLibrary';
import {
  formatAcousticGuitarIdentification,
  getEffectiveAcousticGuitarConfig,
  isAcousticGuitarEquipment,
} from '../utils/connectionLogic';
import { StageCanvasView } from './StageCanvasView';
import {
  X,
  Search,
  Sparkles,
  BookmarkPlus,
  Trash2,
  Edit3,
  Check,
  AlertTriangle,
  Users,
  Cable,
  Zap,
  Music,
  Upload,
  FilePlus2,
} from 'lucide-react';

interface TemplateLibraryModalProps {
  isOpen: boolean;
  initialMode?: 'browse' | 'save';
  currentState: RiderState;
  onClose: () => void;
  onApplyTemplateState: (nextState: RiderState, templateName: string) => void;
  onStartFromScratch?: () => void;
  onTriggerImportJson?: () => void;
  onStatusMessage?: (msg: string) => void;
  language?: 'pt' | 'en';
}

export const TemplateLibraryModal: React.FC<TemplateLibraryModalProps> = ({
  isOpen,
  initialMode = 'browse',
  currentState,
  onClose,
  onApplyTemplateState,
  onStartFromScratch,
  onTriggerImportJson,
  onStatusMessage,
  language = 'pt',
}) => {
  const label = (pt: string, en: string) => language === 'en' ? en : pt;
  const [activeTab, setActiveTab] = useState<'official' | 'personal'>('official');
  const [personalTemplates, setPersonalTemplates] = useState<RiderTemplate[]>(() =>
    loadPersonalTemplates()
  );

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<TemplateCategory | 'all'>('all');
  const [sizeFilter, setSizeFilter] = useState<FormationSizeFilter>('all');
  const [complexityFilter, setComplexityFilter] = useState<TemplateComplexity | 'all'>('all');

  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(
    OFFICIAL_RIDER_TEMPLATES[0]?.id || ''
  );

  // Acoustic guitar customizer state when previewing Voz e Violão / acoustic templates
  const [guitarWizardConfig, setGuitarWizardConfig] = useState<AcousticGuitarConfig>({
    stringType: 'steel',
    captureMethod: 'mic',
    micCount: 1,
    requiresPhantomPower: false,
    useDI: false,
  });

  // Save current rider as personal template form
  const [isSaveFormOpen, setIsSaveFormOpen] = useState(initialMode === 'save');
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);
  const [saveName, setSaveName] = useState('');
  const [saveCategory, setSaveCategory] = useState<TemplateCategory>('rock_bandas');
  const [saveComplexity, setSaveComplexity] = useState<TemplateComplexity>('intermediario');
  const [saveMusiciansCount, setSaveMusiciansCount] = useState<number>(1);
  const [saveDescription, setSaveDescription] = useState('');

  // Overwrite protection dialog & personal delete inline confirmation
  const [pendingLoadTemplate, setPendingLoadTemplate] = useState<RiderTemplate | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setPersonalTemplates(loadPersonalTemplates());
    setPendingLoadTemplate(null);
    setConfirmDeleteId(null);

    if (initialMode === 'save') {
      setEditingTemplateId(null);
      setSaveName(
        currentState.showDetails.showName.trim() ||
          currentState.showDetails.artistName.trim() ||
          'Meu modelo de palco'
      );
      setSaveMusiciansCount(Math.max(1, currentState.showDetails.musiciansCount || 1));
      setSaveDescription(currentState.showDetails.lineUp.trim() || '');
      setIsSaveFormOpen(true);
    } else {
      setIsSaveFormOpen(false);
    }
  }, [isOpen, initialMode, currentState]);

  const sourceList = activeTab === 'official' ? OFFICIAL_RIDER_TEMPLATES : personalTemplates;

  const filteredTemplates = useMemo(
    () =>
      filterTemplates(sourceList, {
        query: searchQuery,
        category: categoryFilter,
        size: sizeFilter,
        complexity: complexityFilter,
      }),
    [sourceList, searchQuery, categoryFilter, sizeFilter, complexityFilter]
  );

  const selectedTemplate = useMemo(() => {
    const inFiltered = filteredTemplates.find(t => t.id === selectedTemplateId);
    if (inFiltered) return inFiltered;
    return filteredTemplates[0] || sourceList[0] || null;
  }, [filteredTemplates, sourceList, selectedTemplateId]);

  // Sync acoustic guitar wizard defaults whenever the selected template changes
  useEffect(() => {
    if (!selectedTemplate) return;
    const acousticEq = selectedTemplate.state.equipments.find(isAcousticGuitarEquipment);
    if (acousticEq) {
      setGuitarWizardConfig(getEffectiveAcousticGuitarConfig(acousticEq));
    }
  }, [selectedTemplate]);

  const hasAcousticWizard = Boolean(
    selectedTemplate &&
      (selectedTemplate.supportsAcousticGuitarWizard ||
        selectedTemplate.state.equipments.some(isAcousticGuitarEquipment))
  );

  const previewState = useMemo(() => {
    if (!selectedTemplate) return null;
    return instantiateTemplateToRider(
      selectedTemplate,
      hasAcousticWizard ? { acousticGuitarConfig: guitarWizardConfig } : undefined
    );
  }, [selectedTemplate, hasAcousticWizard, guitarWizardConfig]);

  if (!isOpen) return null;

  const openSaveCurrentForm = () => {
    setEditingTemplateId(null);
    setSaveName(
      currentState.showDetails.showName.trim() ||
        currentState.showDetails.artistName.trim() ||
        'Meu modelo de palco'
    );
    setSaveMusiciansCount(Math.max(1, currentState.showDetails.musiciansCount || 1));
    setSaveDescription(currentState.showDetails.lineUp.trim() || '');
    setIsSaveFormOpen(true);
  };

  const openEditPersonalMeta = (tpl: RiderTemplate) => {
    setEditingTemplateId(tpl.id);
    setSaveName(tpl.name);
    setSaveCategory(tpl.category);
    setSaveComplexity(tpl.complexity);
    setSaveMusiciansCount(tpl.musiciansCount);
    setSaveDescription(tpl.formationDescription);
    setIsSaveFormOpen(true);
  };

  const handleSaveTemplateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!saveName.trim()) return;

    if (editingTemplateId) {
      const updated = updatePersonalTemplateMeta(editingTemplateId, {
        name: saveName.trim(),
        category: saveCategory,
        complexity: saveComplexity,
        musiciansCount: Math.max(1, saveMusiciansCount || 1),
        formationDescription: saveDescription.trim() || `${saveMusiciansCount} integrante(s)`,
      });
      setPersonalTemplates(updated);
      setActiveTab('personal');
      setSelectedTemplateId(editingTemplateId);
      setIsSaveFormOpen(false);
      setEditingTemplateId(null);
      onStatusMessage?.(label(`Modelo "${saveName.trim()}" atualizado em Meus modelos.`, `Template "${saveName.trim()}" updated in My Templates.`));
      return;
    }

    const newTpl = createPersonalTemplateFromRider({
      state: currentState,
      name: saveName.trim(),
      category: saveCategory,
      complexity: saveComplexity,
      musiciansCount: Math.max(1, saveMusiciansCount || 1),
      formationDescription: saveDescription.trim() || undefined,
    });
    const nextList = savePersonalTemplate(newTpl);
    setPersonalTemplates(nextList);
    setActiveTab('personal');
    setSelectedTemplateId(newTpl.id);
    setIsSaveFormOpen(false);
    onStatusMessage?.(label(`Modelo "${newTpl.name}" salvo em Meus modelos sem alterar o rider atual.`, `Template "${newTpl.name}" saved to My Templates without changing the current rider.`));
  };

  const executeLoadTemplate = (tpl: RiderTemplate) => {
    const next = instantiateTemplateToRider(
      tpl,
      tpl.supportsAcousticGuitarWizard || tpl.state.equipments.some(isAcousticGuitarEquipment)
        ? { acousticGuitarConfig: guitarWizardConfig }
        : undefined
    );
    setPendingLoadTemplate(null);
    onApplyTemplateState(next, tpl.name);
    onClose();
  };

  const handleRequestUseTemplate = (tpl: RiderTemplate) => {
    if (hasInProgressRiderContent(currentState)) {
      setPendingLoadTemplate(tpl);
      return;
    }
    executeLoadTemplate(tpl);
  };

  const handleSaveCurrentThenLoad = () => {
    if (!pendingLoadTemplate) return;
    const autoName =
      currentState.showDetails.showName.trim() ||
      currentState.showDetails.artistName.trim() ||
      `Backup ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
    const backup = createPersonalTemplateFromRider({
      state: currentState,
      name: autoName,
      category: 'outras',
      complexity: 'intermediario',
    });
    const nextList = savePersonalTemplate(backup);
    setPersonalTemplates(nextList);
    executeLoadTemplate(pendingLoadTemplate);
  };

  const handleDeletePersonalConfirmed = (id: string) => {
    const updated = deletePersonalTemplate(id);
    setPersonalTemplates(updated);
    setConfirmDeleteId(null);
    if (selectedTemplateId === id) {
      setSelectedTemplateId(updated[0]?.id || '');
    }
    onStatusMessage?.(label('Modelo pessoal removido.', 'Personal template deleted.'));
  };

  const powerOutletsCount = previewState
    ? previewState.equipments.filter(e => e.symbol === 'power').length
    : 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="template-library-title"
      data-testid="template-library-modal"
      onClick={e => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm flex items-center justify-center p-2 sm:p-5 print:hidden"
    >
      <div className="bg-[#0e1012] border border-white/12 rounded-2xl shadow-2xl w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden text-zinc-100">
        {/* Header */}
        <div className="px-4 sm:px-6 py-3.5 bg-[#121417] border-b border-white/10 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-widest text-[var(--nv-brand)]">
              {language === 'en' ? 'TEMPLATE / LINEUP LIBRARY' : 'BIBLIOTECA DE MODELOS / FORMAÇÕES'}
            </p>
            <h2 id="template-library-title" className="text-base sm:text-lg font-bold text-white truncate">
              {label('Modelos de Palco e Rider Técnico', 'Stage Plot & Technical Rider Templates')}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="save-current-template-open"
              onClick={openSaveCurrentForm}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#191d22] hover:bg-white/10 border border-[var(--nv-brand)]/40 text-[var(--nv-brand)] text-xs font-semibold transition whitespace-nowrap"
            >
              <BookmarkPlus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{label('Salvar rider atual como modelo', 'Save current rider as template')} </span>
            </button>

            {onTriggerImportJson && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onTriggerImportJson();
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#191d22] hover:bg-white/10 border border-white/10 text-zinc-200 text-xs font-medium transition whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{label('Importar arquivo', 'Import file')} </span>
              </button>
            )}

            {onStartFromScratch && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onStartFromScratch();
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#191d22] hover:bg-white/10 border border-white/10 text-zinc-300 text-xs font-medium transition whitespace-nowrap"
              >
                <FilePlus2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{label('Começar do zero', 'Start from scratch')} </span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label={label('Fechar biblioteca de modelos', 'Close template library')}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 transition"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Save / Edit Personal Template Inline Form */}
        {isSaveFormOpen && (
          <form
            data-testid="save-template-dialog"
            onSubmit={handleSaveTemplateSubmit}
            className="px-4 sm:px-6 py-4 bg-[#14181d] border-b border-emerald-500/30 space-y-3 shrink-0"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <BookmarkPlus className="w-4 h-4 text-[var(--nv-brand)]" aria-hidden="true" />
                <span>
                  {editingTemplateId ? 'Editar informações do modelo' : 'Salvar rider atual em "Meus modelos"'}
                </span>
              </h3>
              <button
                type="button"
                onClick={() => {
                  setIsSaveFormOpen(false);
                  setEditingTemplateId(null);
                }}
                className="text-xs text-zinc-400 hover:text-white"
              >
                {label('Fechar formulário', 'Close form')}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 text-xs">
              <div className="sm:col-span-4">
                <label htmlFor="saveTplName" className="block font-semibold text-zinc-300 mb-1">{label('Nome do modelo *', 'Template name *')}
                </label>
                <input
                  id="saveTplName"
                  data-testid="save-template-name-input"
                  type="text"
                  required
                  value={saveName}
                  onChange={e => setSaveName(e.target.value)}
                  placeholder={label('Ex.: Minha Banda — Sesc', 'E.g. My Band — Sesc')}
                  className="w-full px-3 py-2 bg-[#1b1f24] border border-white/15 rounded-lg text-white"
                />
              </div>

              <div className="sm:col-span-3">
                <label htmlFor="saveTplCat" className="block font-semibold text-zinc-300 mb-1">{label('Categoria', 'Category')}
                </label>
                <select
                  id="saveTplCat"
                  value={saveCategory}
                  onChange={e => setSaveCategory(e.target.value as TemplateCategory)}
                  className="w-full px-2.5 py-2 bg-[#1b1f24] border border-white/15 rounded-lg text-zinc-100"
                >
                  {(Object.keys(TEMPLATE_CATEGORY_META) as TemplateCategory[]).map(cat => (
                    <option key={cat} value={cat}>
                      {TEMPLATE_CATEGORY_META[cat].label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="saveTplComplex" className="block font-semibold text-zinc-300 mb-1">{label('Complexidade', 'Complexity')}
                </label>
                <select
                  id="saveTplComplex"
                  value={saveComplexity}
                  onChange={e => setSaveComplexity(e.target.value as TemplateComplexity)}
                  className="w-full px-2.5 py-2 bg-[#1b1f24] border border-white/15 rounded-lg text-zinc-100"
                >
                  <option value="basico">{label('Básico', 'Basic')} </option>
                  <option value="intermediario">{label('Intermediário', 'Intermediate')} </option>
                  <option value="avancado">{label('Avançado', 'Advanced')} </option>
                </select>
              </div>

              <div className="sm:col-span-1">
                <label htmlFor="saveTplMusicians" className="block font-semibold text-zinc-300 mb-1">{label('Número de integrantes', 'Number of members')}
                  {label('Músicos', 'Musicians')}
                </label>
                <input
                  id="saveTplMusicians"
                  type="number"
                  min={1}
                  max={40}
                  value={saveMusiciansCount}
                  onChange={e => setSaveMusiciansCount(Math.max(1, parseInt(e.target.value, 10) || 1))}
                  className="w-full px-2.5 py-2 bg-[#1b1f24] border border-white/15 rounded-lg text-white tabular-nums"
                />
              </div>

              <div className="sm:col-span-2 flex items-end">
                <button
                  type="submit"
                  data-testid="save-template-submit"
                  className="w-full py-2 px-3 bg-[var(--nv-brand)] hover:bg-[var(--nv-brand-hover)] text-white font-semibold rounded-lg transition"
                >
                  {editingTemplateId ? 'Atualizar' : 'Salvar modelo'}
                </button>
              </div>

              <div className="sm:col-span-12">
                <label htmlFor="saveTplDesc" className="block font-semibold text-zinc-300 mb-1">{label('Descrição', 'Description')}
                  {label('Descrição da formação (opcional)', 'Lineup description (optional)')}
                </label>
                <input
                  id="saveTplDesc"
                  type="text"
                  value={saveDescription}
                  onChange={e => setSaveDescription(e.target.value)}
                  placeholder={label("Ex.: Voz, violão, baixo e bateria com 4 retornos", "E.g. Vocals, guitar, bass and drums with 4 monitors")}
                  className="w-full px-3 py-1.5 bg-[#1b1f24] border border-white/15 rounded-lg text-white"
                />
              </div>
            </div>
          </form>
        )}

        {/* Tabs & Search / Filter Toolbar */}
        <div className="px-4 sm:px-6 py-3 bg-[#101215] border-b border-white/10 flex flex-col lg:flex-row lg:items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-1 p-1 bg-[#16191d] border border-white/10 rounded-lg self-start" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'official'}
              data-testid="template-tab-official"
              onClick={() => {
                setActiveTab('official');
                setSelectedTemplateId(OFFICIAL_RIDER_TEMPLATES[0]?.id || '');
              }}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition whitespace-nowrap ${
                activeTab === 'official'
                  ? 'bg-[var(--nv-brand)] text-white'
                  : 'text-zinc-300 hover:text-white'
              }`}
            >
              Modelos oficiais ({OFFICIAL_RIDER_TEMPLATES.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'personal'}
              data-testid="template-tab-personal"
              onClick={() => {
                setActiveTab('personal');
                if (personalTemplates[0]) setSelectedTemplateId(personalTemplates[0].id);
              }}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition whitespace-nowrap ${
                activeTab === 'personal'
                  ? 'bg-[var(--nv-brand)] text-white'
                  : 'text-zinc-300 hover:text-white'
              }`}
            >
              Meus modelos ({personalTemplates.length})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                type="search"
                data-testid="template-search-input"
                aria-label={label('Buscar modelo de palco', 'Search stage template')}
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder={label('Buscar formação ou instrumento...', 'Search lineup or instrument...')}
                className="w-full pl-8 pr-3 py-1.5 bg-[#191c20] border border-white/10 rounded-lg text-xs text-zinc-100 placeholder:text-zinc-500 min-h-[34px]"
              />
            </div>

            <select
              aria-label={label('Filtrar por categoria', 'Filter by category')}
              data-testid="template-filter-category"
              value={categoryFilter}
              onChange={e => setCategoryFilter(e.target.value as TemplateCategory | 'all')}
              className="px-2.5 py-1.5 bg-[#191c20] border border-white/10 rounded-lg text-xs text-zinc-100 min-h-[34px]"
            >
              <option value="all">{label('Todas categorias', 'All categories')} </option>
              {(Object.keys(TEMPLATE_CATEGORY_META) as TemplateCategory[]).map(cat => (
                <option key={cat} value={cat}>
                  {TEMPLATE_CATEGORY_META[cat].label}
                </option>
              ))}
            </select>

            <select
              aria-label={label("Filtrar por porte da formação", "Filter by lineup size")}
              data-testid="template-filter-size"
              value={sizeFilter}
              onChange={e => setSizeFilter(e.target.value as FormationSizeFilter)}
              className="px-2.5 py-1.5 bg-[#191c20] border border-white/10 rounded-lg text-xs text-zinc-100 min-h-[34px]"
            >
              <option value="all">{label('Qualquer porte', 'Any size')} </option>
              <option value="1">{label('Solo (1 integrante)', 'Solo (1 member)')} </option>
              <option value="2-3">{label('Duo / Trio (2–3)', 'Duo / Trio (2–3)')} </option>
              <option value="4+">{label('Banda (4+ integrantes)', 'Band (4+ members)')} </option>
            </select>

            <select
              aria-label={label('Filtrar por complexidade', 'Filter by complexity')}
              data-testid="template-filter-complexity"
              value={complexityFilter}
              onChange={e => setComplexityFilter(e.target.value as TemplateComplexity | 'all')}
              className="px-2.5 py-1.5 bg-[#191c20] border border-white/10 rounded-lg text-xs text-zinc-100 min-h-[34px]"
            >
              <option value="all">{label('Qualquer nível', 'Any level')} </option>
              <option value="basico">{label('Básico', 'Basic')} </option>
              <option value="intermediario">{label('Intermediário', 'Intermediate')} </option>
              <option value="avancado">{label('Avançado', 'Advanced')} </option>
            </select>
          </div>
        </div>

        {/* Main Split Body */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          {/* Left: Template Cards List */}
          <div className="lg:col-span-6 border-b lg:border-b-0 lg:border-r border-white/10 overflow-y-auto p-4 space-y-2.5">
            {filteredTemplates.length === 0 ? (
              <div className="p-8 text-center rounded-xl border border-dashed border-white/10 bg-[#121417] space-y-2">
                <p className="text-sm font-semibold text-zinc-200">
                  {activeTab === 'personal' && personalTemplates.length === 0
                    ? 'Você ainda não salvou nenhum modelo pessoal'
                    : 'Nenhum modelo encontrado com esses filtros'}
                </p>
                <p className="text-xs text-zinc-400">
                  {activeTab === 'personal' && personalTemplates.length === 0
                    ? label('Monte um palco e salve o rider atual como modelo para reutilizá-lo sempre que quiser.', 'Build a stage plot and save it as a template to reuse it whenever you like.')
                    : label('Limpe a busca ou troque os filtros para explorar todas as formações.', 'Clear the search or change filters to explore all lineups.')}
                </p>
                {activeTab === 'personal' && personalTemplates.length === 0 ? (
                  <button
                    type="button"
                    onClick={openSaveCurrentForm}
                    className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--nv-brand)] text-white text-xs font-semibold"
                  >
                    <BookmarkPlus className="w-3.5 h-3.5" />
                    <span>{label('Salvar rider atual', 'Save current rider')} </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setCategoryFilter('all');
                      setSizeFilter('all');
                      setComplexityFilter('all');
                    }}
                    className="mt-2 px-3 py-1.5 rounded-lg bg-[#191d22] border border-white/10 text-xs text-zinc-200"
                  >
                    {label('Limpar filtros', 'Clear filters')}
                  </button>
                )}
              </div>
            ) : (
              filteredTemplates.map(tpl => {
                const isSelected = selectedTemplate?.id === tpl.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    data-testid={`template-card-${tpl.id}`}
                    onClick={() => {
                      setSelectedTemplateId(tpl.id);
                      setConfirmDeleteId(null);
                    }}
                    className={`w-full text-left p-3.5 rounded-xl border transition space-y-1.5 ${
                      isSelected
                        ? 'bg-[var(--nv-brand-soft)] border-[var(--nv-brand)]'
                        : 'bg-[#14171a] border-white/8 hover:border-white/20 hover:bg-[#171b1f]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-sm font-bold text-white leading-snug">
                        {tpl.name}
                      </span>
                      <span
                        className={`text-[10px] font-semibold uppercase tracking-wider shrink-0 ${
                          tpl.isOfficial ? 'text-[var(--nv-brand)]' : 'text-sky-400'
                        }`}
                      >
                        {tpl.isOfficial ? 'Oficial' : 'Meu modelo'}
                      </span>
                    </div>

                    <div className="text-[11px] text-zinc-400 flex flex-wrap items-center gap-1.5">
                      <span>{language === 'en' ? ({ solo_acustico: 'Solo & acoustic artists', rock_bandas: 'Rock & bands', eletronica: 'Electronic music', outras: 'Other lineups' } as Record<string, string>)[tpl.category] || TEMPLATE_CATEGORY_META[tpl.category]?.label : TEMPLATE_CATEGORY_META[tpl.category]?.label}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums font-medium text-zinc-300">
                        {tpl.musiciansCount} {language === 'en' ? (tpl.musiciansCount === 1 ? 'member' : 'members') : (tpl.musiciansCount === 1 ? 'integrante' : 'integrantes')}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{language === 'en' ? ({ basico: 'Basic', intermediario: 'Intermediate', avancado: 'Advanced' } as Record<string, string>)[tpl.complexity] || TEMPLATE_COMPLEXITY_LABELS[tpl.complexity] : TEMPLATE_COMPLEXITY_LABELS[tpl.complexity]}</span>
                    </div>

                    <p className="text-xs text-zinc-300 leading-relaxed">
                      {tpl.formationDescription}
                    </p>
                    <p className="text-[11px] text-zinc-500">
                      {tpl.configuredSummary}
                    </p>
                  </button>
                );
              })
            )}
          </div>

          {/* Right: Live Detail, Acoustic Wizard & Visual Preview Pane */}
          <div
            data-testid="template-preview-pane"
            className="lg:col-span-6 overflow-y-auto p-4 sm:p-5 bg-[#111316] space-y-4"
          >
            {selectedTemplate && previewState ? (
              <>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-medium text-[var(--nv-brand)]">
                      {language === 'en' ? ({ solo_acustico: 'Solo & acoustic artists', rock_bandas: 'Rock & bands', eletronica: 'Electronic music', outras: 'Other lineups' } as Record<string, string>)[selectedTemplate.category] || TEMPLATE_CATEGORY_META[selectedTemplate.category]?.label : TEMPLATE_CATEGORY_META[selectedTemplate.category]?.label}
                      {' · '}
                      {selectedTemplate.isOfficial ? label('Modelo oficial (editável após carregar)', 'Official template (editable after loading)') : label('Modelo pessoal', 'Personal template')}
                    </div>
                    <h3 className="text-base sm:text-lg font-bold text-white mt-0.5">
                      {selectedTemplate.name}
                    </h3>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      {selectedTemplate.formationDescription}
                    </p>
                  </div>

                  {!selectedTemplate.isOfficial && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditPersonalMeta(selectedTemplate)}
                        aria-label={`Editar modelo ${selectedTemplate.name}`}
                        className="p-2 rounded-lg bg-[#191d22] hover:bg-white/10 border border-white/10 text-zinc-300"
                        title={label("Editar título e ficha do modelo", "Edit template title and details")}
                      >
                        <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      {confirmDeleteId === selectedTemplate.id ? (
                        <div className="flex items-center gap-1 bg-rose-950/70 border border-rose-500/40 rounded-lg px-2 py-1">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="text-[11px] text-zinc-300 px-1.5"
                          >
                            Não
                          </button>
                          <button
                            type="button"
                            data-testid="confirm-delete-personal-template"
                            onClick={() => handleDeletePersonalConfirmed(selectedTemplate.id)}
                            className="text-[11px] font-semibold text-white bg-rose-600 px-2 py-0.5 rounded"
                          >
                            {label('Excluir', 'Delete')}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(selectedTemplate.id)}
                          aria-label={`Excluir modelo ${selectedTemplate.name}`}
                          className="p-2 rounded-lg bg-[#191d22] hover:bg-rose-950/60 border border-white/10 text-zinc-400 hover:text-rose-300"
                          title={label('Excluir modelo pessoal', 'Delete personal template')}
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Live Stage Map Mini Preview */}
                <div className="rounded-xl border border-white/10 bg-[#0b0d0e] overflow-hidden">
                  <div className="px-3 py-1.5 bg-[#15181c] border-b border-white/10 flex items-center justify-between text-[11px] text-zinc-400">
                    <span className="font-semibold text-zinc-300">{label('Pré-visualização do mapa de palco', 'Stage plot preview')} </span>
                    <span className="tabular-nums font-mono text-[10px]">
                      {previewState.equipments.length} itens · {previewState.connections.length} cabos
                    </span>
                  </div>
                  <div className="relative h-[220px] w-full overflow-hidden bg-[#0e1012]">
                    <div
                      className="origin-top-left pointer-events-none"
                      style={{
                        width: '740px',
                        transform: 'scale(0.42)',
                      }}
                    >
                      <StageCanvasView
                        equipments={previewState.equipments}
                        connections={previewState.connections}
                        connectionStyles={previewState.connectionStyles}
                        stageConfig={previewState.stageConfig}
                        stageElements={previewState.stageElements}
                        interactive={false}
                        theme="dark"
                        language={language}
                        showCableLabels={false}
                      />
                    </div>
                  </div>
                </div>

                {/* Quick Summary Stats */}
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div className="p-2.5 rounded-lg bg-[#16191d] border border-white/8 flex items-center gap-2">
                    <Users className="w-4 h-4 text-[var(--nv-brand)] shrink-0" aria-hidden="true" />
                    <div className="min-w-0">
                      <div className="text-[10px] text-zinc-400">{label('Integrantes', 'Members')} </div>
                      <div className="font-bold text-white tabular-nums">{selectedTemplate.musiciansCount}</div>
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#16191d] border border-white/8 flex items-center gap-2">
                    <Cable className="w-4 h-4 text-sky-400 shrink-0" aria-hidden="true" />
                    <div className="min-w-0">
                      <div className="text-[10px] text-zinc-400">{label('Conexões', 'Connections')} </div>
                      <div className="font-bold text-white tabular-nums">{previewState.connections.length} cabos</div>
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#16191d] border border-white/8 flex items-center gap-2">
                    <Zap className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
                    <div className="min-w-0">
                      <div className="text-[10px] text-zinc-400">{label('Energia', 'Power')} </div>
                      <div className="font-bold text-white tabular-nums">{powerOutletsCount} tomada(s)</div>
                    </div>
                  </div>
                </div>

                {/* Interactive Acoustic Guitar (Voz e Violão) Configurator */}
                {hasAcousticWizard && (
                  <div
                    data-testid="acoustic-wizard-panel"
                    className="p-3.5 rounded-xl bg-[#15191e] border border-[var(--nv-brand)]/35 space-y-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-white flex items-center gap-1.5">
                        <Music className="w-3.5 h-3.5 text-[var(--nv-brand)]" aria-hidden="true" />
                        {label('Configuração específica do violão', 'Guitar-specific configuration')}
                      </span>
                      <span className="text-[11px] text-[var(--nv-brand)]">
                        {formatAcousticGuitarIdentification(guitarWizardConfig)}
                      </span>
                    </div>

                    {/* {label('Tipo de violão', 'Guitar type')}: Aço vs Nylon */}
                    <div className="space-y-1">
                      <span className="text-[11px] font-semibold text-zinc-300 block">
                        Tipo de violão
                      </span>
                      <div className="grid grid-cols-2 gap-1.5">
                        {(
                          [
                            { id: 'steel', label: label('Violão de aço', 'Steel-string guitar') },
                            { id: 'nylon', label: label('Violão de nylon', 'Nylon-string guitar') },
                          ] as { id: AcousticGuitarStringType; label: string }[]
                        ).map(opt => (
                          <button
                            key={opt.id}
                            type="button"
                            data-testid={`wizard-guitar-string-${opt.id}`}
                            onClick={() =>
                              setGuitarWizardConfig(prev => ({ ...prev, stringType: opt.id }))
                            }
                            className={`py-1.5 px-2.5 rounded-lg text-xs font-medium border transition ${
                              guitarWizardConfig.stringType === opt.id
                                ? 'bg-[var(--nv-brand)] border-[var(--nv-brand)] text-white font-semibold'
                                : 'bg-[#101215] border-white/10 text-zinc-300 hover:border-white/25'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* {label('Método de captação', 'Pickup method')} */}
                    <div className="space-y-1">
                      <span className="text-[11px] font-semibold text-zinc-300 block">
                        Método de captação
                      </span>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(
                          [
                            { id: 'mic', label: label('Microfonado', 'Microphone') },
                            { id: 'line', label: label('Por linha (P10)', 'Direct (1/4-inch)') },
                            { id: 'both', label: label('Mic + Linha', 'Mic + Direct') },
                          ] as { id: AcousticGuitarCaptureMethod; label: string }[]
                        ).map(opt => (
                          <button
                            key={opt.id}
                            type="button"
                            data-testid={`wizard-guitar-capture-${opt.id}`}
                            onClick={() =>
                              setGuitarWizardConfig(prev => ({
                                ...prev,
                                captureMethod: opt.id,
                                micCount: opt.id === 'line' ? 0 : Math.max(1, prev.micCount || 1),
                              }))
                            }
                            className={`py-1.5 px-2 rounded-lg text-[11px] font-medium border transition ${
                              guitarWizardConfig.captureMethod === opt.id
                                ? 'bg-[var(--nv-brand)] border-[var(--nv-brand)] text-white font-semibold'
                                : 'bg-[#101215] border-white/10 text-zinc-300 hover:border-white/25'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Quando microfonado */}
                    {(guitarWizardConfig.captureMethod === 'mic' ||
                      guitarWizardConfig.captureMethod === 'both') && (
                      <div className="p-2.5 rounded-lg bg-[#101215] border border-white/10 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <label htmlFor="wizardMicCount" className="text-[11px] text-zinc-300 font-medium">
                            {label('Quantidade de microfones no violão:', 'Guitar microphone count:')}
                          </label>
                          <input
                            id="wizardMicCount"
                            data-testid="wizard-guitar-mic-count"
                            type="number"
                            min={1}
                            max={6}
                            value={Math.max(1, guitarWizardConfig.micCount || 1)}
                            onChange={e =>
                              setGuitarWizardConfig(prev => ({
                                ...prev,
                                micCount: Math.max(1, Math.min(6, parseInt(e.target.value, 10) || 1)),
                              }))
                            }
                            className="w-16 px-2 py-1 bg-[#181b1f] border border-white/15 rounded text-xs text-white text-center tabular-nums"
                          />
                        </div>
                        <label className="flex items-center gap-2 text-[11px] text-zinc-300 cursor-pointer">
                          <input
                            type="checkbox"
                            data-testid="wizard-guitar-phantom"
                            checked={Boolean(guitarWizardConfig.requiresPhantomPower)}
                            onChange={e =>
                              setGuitarWizardConfig(prev => ({
                                ...prev,
                                requiresPhantomPower: e.target.checked,
                              }))
                            }
                            className="rounded border-white/20 accent-[var(--nv-brand)]"
                          />
                          <span>{label('Microfone condensador (indicar necessidade de Phantom +48V)', 'Condenser microphone (specify Phantom +48V requirement)')}</span>
                        </label>
                      </div>
                    )}

                    {/* Quando por linha */}
                    {(guitarWizardConfig.captureMethod === 'line' ||
                      guitarWizardConfig.captureMethod === 'both') && (
                      <div className="p-2.5 rounded-lg bg-[#101215] border border-white/10 space-y-1.5">
                        <label className="flex items-center gap-2 text-[11px] text-zinc-300 cursor-pointer">
                          <input
                            type="checkbox"
                            data-testid="wizard-guitar-use-di"
                            checked={Boolean(guitarWizardConfig.useDI)}
                            onChange={e =>
                              setGuitarWizardConfig(prev => ({
                                ...prev,
                                useDI: e.target.checked,
                              }))
                            }
                            className="rounded border-white/20 accent-[var(--nv-brand)]"
                          />
                          <span>{label('Usar Direct Box (DI) entre saída P10 do violão e a mesa', 'Use a Direct Box (DI) between the guitar 1/4-inch output and the console')}</span>
                        </label>
                        <p className="text-[10px] text-zinc-500">
                          {guitarWizardConfig.useDI
                            ? (language === 'en' ? 'Routing created: Guitar (1/4-inch) → Direct Box → Console (XLR).' : 'Roteamento criado: Violão (P10) → Direct Box → Mesa (XLR).')
                            : (language === 'en' ? 'Direct 1/4-inch connection (or via preamp/pedalboard), no DI required.' : 'Conexão direta P10 (ou via pré-amplificador/pedaleira), sem exigir DI.')}
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {/* Included Equipments & Channels List */}
                <div className="p-3 rounded-xl bg-[#16191d] border border-white/8 space-y-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 block">
                    {label('Equipamentos e conexões pré-configuradas', 'Preconfigured equipment and connections')}
                  </span>
                  <div className="text-xs text-zinc-300 leading-relaxed">
                    {previewState.equipments.map(e => e.name).join(' · ')}
                  </div>
                </div>

                {/* Primary Use Template CTA */}
                <div className="pt-1 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    data-testid="use-template-button"
                    onClick={() => handleRequestUseTemplate(selectedTemplate)}
                    className="w-full sm:w-auto flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--nv-brand)] hover:bg-[var(--nv-brand-hover)] text-white font-bold text-sm transition"
                  >
                    <Check className="w-4 h-4" aria-hidden="true" />
                    <span>{label('Usar este modelo no editor', 'Use this template in the editor')} </span>
                  </button>
                </div>
              </>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-center p-8 text-zinc-400 space-y-2">
                <Sparkles className="w-7 h-7 text-zinc-600" aria-hidden="true" />
                <p className="text-sm font-medium text-zinc-300">{label('Selecione um modelo ao lado', 'Select a template')} </p>
                <p className="text-xs text-zinc-500">
                  {label('Visualize o mapa de palco, equipamentos e configure opções antes de carregar.', 'Preview the stage plot and equipment, and configure options before loading.')}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Overwrite Confirmation Dialog inside Template Library */}
        {pendingLoadTemplate && (
          <div
            role="dialog"
            aria-modal="true"
            data-testid="template-overwrite-confirm"
            className="fixed inset-0 z-[80] bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <div className="bg-[#14171a] border border-amber-500/40 rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/35 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-4.5 h-4.5 text-amber-400" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">{label('Substituir rider atual?', 'Replace current rider?')} </h3>
                  <p className="text-xs text-zinc-300 mt-1 leading-relaxed">
                    {label('O palco atual já possui alterações. Carregar', 'The current stage has changes. Loading')}{' '}
                    <strong className="text-white">{pendingLoadTemplate.name}</strong> {label('substituirá o rider aberto no momento.', 'will replace the currently open rider.')}
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  data-testid="confirm-overwrite-save-first"
                  onClick={handleSaveCurrentThenLoad}
                  className="w-full py-2 px-3 rounded-lg bg-[#191d22] hover:bg-white/10 border border-[var(--nv-brand)]/40 text-[var(--nv-brand)] text-xs font-semibold transition"
                >
                  {label('Salvar atual em “Meus modelos” e carregar novo', 'Save current to “My templates” and load new')}
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPendingLoadTemplate(null)}
                    className="flex-1 py-2 px-3 rounded-lg border border-white/15 bg-[#1b1f24] hover:bg-[#23282e] text-xs font-medium text-zinc-200"
                  >
                    {label('Cancelar', 'Cancel')}
                  </button>
                  <button
                    type="button"
                    data-testid="confirm-overwrite-replace"
                    onClick={() => executeLoadTemplate(pendingLoadTemplate)}
                    className="flex-1 py-2 px-3 rounded-lg bg-[var(--nv-brand)] hover:bg-[var(--nv-brand-hover)] text-white text-xs font-bold"
                  >
                    {label('Substituir agora', 'Replace now')}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
