import React from 'react';
import { RiderState } from '../types';
import { RiderWarning } from '../utils/connectionLogic';
import type { OverlaySectionId } from './TopNavCards';
import {
  FileText,
  Cpu,
  Network,
  Building2,
  Printer,
  ArrowLeft,
  RotateCcw,
  Download,
  Upload,
  AlertTriangle,
  BookOpen,
  Undo2,
  Redo2,
  LayoutTemplate,
  BookmarkPlus,
  MoreHorizontal,
  Save,
} from 'lucide-react';

interface NavbarProps {
  state: RiderState;
  activeOverlay: OverlaySectionId | null;
  onSelectOverlay: (section: OverlaySectionId) => void;
  showSectionNavigation: boolean;
  equipmentsCount: number;
  connectionsCount: number;
  saveStatus: 'saving' | 'saved' | 'error';
  onSave: () => void;
  projectLinked: boolean;
  warnings: RiderWarning[];
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onReset: () => void;
  onLoadDemo: () => void;
  onOpenTemplates: () => void;
  onSaveAsTemplate: () => void;
  onExportJson: () => void;
  onImportJson: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onToggleWarnings: () => void;
  onTogglePreview: () => void;
  language?: 'pt' | 'en';
}

export const Navbar: React.FC<NavbarProps> = ({
  state,
  activeOverlay,
  onSelectOverlay,
  showSectionNavigation,
  equipmentsCount,
  connectionsCount,
  saveStatus,
  onSave,
  projectLinked,
  warnings,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onReset,
  onLoadDemo,
  onOpenTemplates,
  onSaveAsTemplate,
  onExportJson,
  onImportJson,
  onToggleWarnings,
  onTogglePreview,
  language = 'pt',
}) => {
  const isEnglish = language === 'en';
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const warningCount = warnings.filter(w => w.severity === 'warning').length;
  const isInPreview = state.activeTab === 'previa';
  const saveStatusPresentation = {
    saving: {
      label: projectLinked ? (isEnglish ? 'Syncing' : 'Sincronizando') : (isEnglish ? 'Saving' : 'Salvando'),
      title: projectLinked
        ? (isEnglish ? 'Saving this Rider and synchronizing it with its Library project' : 'Salvando este Rider e sincronizando com o projeto correspondente na Biblioteca')
        : (isEnglish ? 'Saving changes in this browser' : 'Salvando alterações no navegador'),
      dotClass: 'bg-amber-400',
    },
    saved: {
      label: projectLinked ? (isEnglish ? 'Synced' : 'Sincronizado') : (isEnglish ? 'Saved' : 'Salvo'),
      title: projectLinked
        ? (isEnglish ? 'Saved in its own project record and synchronized with the Library' : 'Salvo no registro próprio deste projeto e sincronizado com a Biblioteca')
        : (isEnglish ? 'Changes saved automatically in this browser' : 'Alterações salvas automaticamente no navegador'),
      dotClass: 'bg-emerald-400',
    },
    error: {
      label: projectLinked ? (isEnglish ? 'Sync failed' : 'Falha na sincronização') : (isEnglish ? 'Save failed' : 'Falha ao salvar'),
      title: projectLinked
        ? (isEnglish ? 'Could not save and synchronize this project Rider. Export a JSON backup.' : 'Não foi possível salvar e sincronizar o Rider deste projeto. Exporte um backup JSON.')
        : (isEnglish ? 'Could not save. Export a JSON backup to avoid losing changes.' : 'Não foi possível salvar. Exporte um backup JSON para evitar perder alterações.'),
      dotClass: 'bg-red-400',
    },
  }[saveStatus];

  return (
    <header className="nv-app-header sticky top-0 z-40 border-b print:hidden">
      <div className="flex w-full flex-wrap items-center gap-2 px-3 py-2 sm:px-5">
        {showSectionNavigation && (
          <nav
            aria-label={isEnglish ? 'Rider sections' : 'Áreas do Rider'}
            data-testid="rider-section-navigation"
            className="flex min-w-0 flex-1 basis-full items-center gap-1 overflow-x-auto sm:basis-auto sm:gap-1.5"
          >
            {([
              { id: 'dados', label: isEnglish ? 'Details' : 'Dados', Icon: FileText },
              { id: 'equipamentos', label: isEnglish ? 'Equipment' : 'Equipamentos', Icon: Cpu, count: equipmentsCount },
              { id: 'cabos', label: isEnglish ? 'Connections' : 'Conexões', Icon: Network, count: connectionsCount },
              { id: 'infra', label: isEnglish ? 'Infrastructure' : 'Infraestrutura', Icon: Building2 },
            ] as const).map(item => {
              const active = activeOverlay === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`nav-card-${item.id}`}
                  aria-pressed={active}
                  onClick={() => onSelectOverlay(item.id)}
                  className={`inline-flex min-h-9 shrink-0 items-center gap-2 rounded-lg border px-3 py-1.5 text-[11px] font-semibold whitespace-nowrap transition ${
                    active
                      ? 'bg-[var(--nv-brand)] border-[var(--nv-brand)] text-white'
                      : 'bg-white/[0.025] border-white/[0.055] text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.07] hover:border-white/[0.12]'
                  }`}
                >
                  <item.Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{item.label}</span>
                  {'count' in item && item.count !== undefined && (
                    <span className="font-mono text-[9px] tabular-nums text-white">{item.count}</span>
                  )}
                </button>
              );
            })}
          </nav>
        )}

        <div className="ml-auto flex shrink-0 items-center justify-end gap-1">
          <button
            type="button"
            data-testid="save-rider-button"
            onClick={onSave}
            disabled={saveStatus === 'saving'}
            aria-label={projectLinked ? (isEnglish ? 'Save Rider to Library' : 'Salvar Rider na Biblioteca') : (isEnglish ? 'Save Rider' : 'Salvar Rider')}
            title={projectLinked ? (isEnglish ? 'Save Rider to Library' : 'Salvar Rider na Biblioteca') : (isEnglish ? 'Save Rider in this browser' : 'Salvar Rider neste navegador')}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-[var(--nv-brand-border)] bg-[var(--nv-brand-soft)] px-3 text-xs font-semibold text-[var(--nv-brand-text)] transition hover:bg-[var(--nv-brand)] hover:text-white disabled:cursor-wait disabled:opacity-60"
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            <span>{isEnglish ? 'Save' : 'Salvar'}</span>
          </button>

          <span
            data-testid="save-status-badge"
            role="status"
            aria-live="polite"
            title={saveStatusPresentation.title}
            aria-label={saveStatusPresentation.label}
            className="inline-flex h-8 w-6 items-center justify-center"
          >
            <span className={`h-1.5 w-1.5 rounded-full ${saveStatusPresentation.dotClass}`} aria-hidden="true" />
            <span className="sr-only">{saveStatusPresentation.label}</span>
          </span>

          {warnings.length > 0 && (
            <button
              type="button"
              data-testid="toggle-rider-warnings"
              onClick={onToggleWarnings}
              aria-label={isEnglish ? `View ${warnings.length} rider warnings` : `Ver ${warnings.length} avisos do rider`}
              title={isEnglish ? 'View rider validation warnings' : 'Ver avisos de validação do rider'}
              className={`inline-flex h-9 min-w-9 items-center justify-center gap-1 rounded-lg border px-2 text-xs font-medium transition ${
                warningCount > 0
                  ? 'bg-amber-500/12 text-amber-300 border-amber-500/35 hover:bg-amber-500/20'
                  : 'border-white/10 text-zinc-300 hover:bg-white/10'
              }`}
            >
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="tabular-nums">{warnings.length}</span>
            </button>
          )}

          <div className="inline-flex items-center gap-0.5 rounded-lg border border-white/10 bg-white/[0.025] p-0.5">
            <button
              type="button"
              data-testid="undo-button"
              onClick={onUndo}
              disabled={!canUndo}
              title={isEnglish ? 'Undo (Ctrl+Z)' : 'Desfazer (Ctrl+Z)'}
              aria-label={isEnglish ? 'Undo last action' : 'Desfazer última ação'}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-zinc-200 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent"
            >
              <Undo2 className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              data-testid="redo-button"
              onClick={onRedo}
              disabled={!canRedo}
              title={isEnglish ? 'Redo (Ctrl+Shift+Z)' : 'Refazer (Ctrl+Shift+Z)'}
              aria-label={isEnglish ? 'Redo action' : 'Refazer ação desfeita'}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-zinc-200 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent"
            >
              <Redo2 className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <button
            type="button"
            data-testid="open-templates-button"
            onClick={onOpenTemplates}
            aria-label={isEnglish ? 'Open template library' : 'Abrir biblioteca de modelos'}
            title={isEnglish ? 'Open official and personal template library' : 'Abrir biblioteca de modelos oficiais e pessoais'}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-zinc-200 transition hover:border-[var(--nv-brand-border)] hover:bg-white/[0.06]"
          >
            <LayoutTemplate className="h-4 w-4" aria-hidden="true" />
          </button>

          <details className="group relative">
            <summary
              aria-label={isEnglish ? 'More project actions' : 'Mais ações do projeto'}
              title={isEnglish ? 'More project actions' : 'Mais ações do projeto'}
              className="flex h-9 w-9 cursor-pointer list-none items-center justify-center rounded-lg border border-white/10 bg-[#191c20] text-zinc-200 transition hover:bg-white/10 [&::-webkit-details-marker]:hidden"
            >
              <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
            </summary>
            <div className="absolute right-0 top-full z-[60] mt-2 grid w-56 gap-1 rounded-xl border border-[var(--nv-border-strong)] bg-[var(--nv-surface-raised)] p-2 shadow-2xl">
              <button type="button" data-testid="quick-save-template-button" onClick={onSaveAsTemplate} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-zinc-200 transition hover:bg-white/[0.06]">
                <BookmarkPlus className="h-4 w-4 text-[var(--nv-brand)]" aria-hidden="true" />
                {isEnglish ? 'Save as template' : 'Salvar como modelo'}
              </button>
              {!state.demoLoaded && (
                <button type="button" data-testid="load-demo-button" onClick={onLoadDemo} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-zinc-200 transition hover:bg-white/[0.06]">
                  <BookOpen className="h-4 w-4 text-[var(--nv-text-muted)]" aria-hidden="true" />
                  {isEnglish ? 'Load editable example' : 'Carregar exemplo editável'}
                </button>
              )}
              <button type="button" data-testid="reset-project-button" onClick={onReset} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-[var(--nv-danger)] transition hover:bg-red-500/10">
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                {isEnglish ? 'Start from scratch' : 'Começar do zero'}
              </button>
              <div className="my-1 border-t border-[var(--nv-border)]" />
              <button type="button" onClick={onExportJson} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-zinc-200 transition hover:bg-white/[0.06]">
                <Download className="h-4 w-4" aria-hidden="true" />
                {isEnglish ? 'Export JSON backup' : 'Exportar backup JSON'}
              </button>
              <button type="button" onClick={() => fileInputRef.current?.click()} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-zinc-200 transition hover:bg-white/[0.06]">
                <Upload className="h-4 w-4" aria-hidden="true" />
                {isEnglish ? 'Import JSON backup' : 'Importar backup JSON'}
              </button>
              <input type="file" ref={fileInputRef} onChange={onImportJson} accept=".json" aria-label={isEnglish ? 'Choose JSON file to import' : 'Selecionar arquivo JSON para importar'} className="hidden" />
            </div>
          </details>

          <button
            type="button"
            data-testid="preview-export-nav-button"
            onClick={onTogglePreview}
            aria-label={isInPreview ? (isEnglish ? 'Back to map' : 'Voltar ao mapa') : (isEnglish ? 'Preview and export' : 'Prévia e exportação')}
            title={isInPreview ? (isEnglish ? 'Back to map' : 'Voltar ao mapa') : (isEnglish ? 'Preview and export' : 'Prévia e exportação')}
            className={`inline-flex h-9 w-9 items-center justify-center rounded-lg transition ${
              isInPreview
                ? 'bg-white text-zinc-950 hover:bg-zinc-200'
                : 'nv-button-primary shadow-sm'
            }`}
          >
            {isInPreview ? <ArrowLeft className="h-4 w-4" aria-hidden="true" /> : <Printer className="h-4 w-4" aria-hidden="true" />}
          </button>
        </div>
      </div>
    </header>
  );
};
