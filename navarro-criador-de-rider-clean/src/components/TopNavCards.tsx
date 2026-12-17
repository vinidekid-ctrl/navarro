import React, { useRef, useState } from 'react';
import { FileText, Cpu, Network, Building2 } from 'lucide-react';

export type OverlaySectionId = 'dados' | 'equipamentos' | 'cabos' | 'infra';

interface TopNavCardsProps {
  activeOverlay: OverlaySectionId | null;
  onSelectOverlay: (section: OverlaySectionId) => void;
  equipmentsCount: number;
  connectionsCount: number;
  artistName: string;
  language?: 'pt' | 'en';
}

interface TooltipState {
  title: string;
  subtitle: string;
  count?: number;
  x: number;
  y: number;
}

export const TopNavCards: React.FC<TopNavCardsProps> = ({
  activeOverlay,
  onSelectOverlay,
  equipmentsCount,
  connectionsCount,
  artistName,
  language = 'pt',
}) => {
  const isEnglish = language === 'en';
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);
  const longPressTimerRef = useRef<number | null>(null);

  const cards: {
    id: OverlaySectionId;
    title: string;
    subtitle: string;
    count?: number;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    {
      id: 'dados',
      title: isEnglish ? 'Show details' : 'Dados do show',
      subtitle: artistName.trim() ? artistName.trim() : (isEnglish ? 'Venue & crew' : 'Local e equipe'),
      icon: FileText,
    },
    {
      id: 'equipamentos',
      title: isEnglish ? 'Equipment' : 'Equipamentos',
      subtitle: isEnglish ? 'Backline & instruments' : 'Backline e instrumentos',
      count: equipmentsCount,
      icon: Cpu,
    },
    {
      id: 'cabos',
      title: isEnglish ? 'Connections & cables' : 'Conexões e cabos',
      subtitle: isEnglish ? 'Routing & compatibility' : 'Rotas e compatibilidade',
      count: connectionsCount,
      icon: Network,
    },
    {
      id: 'infra',
      title: isEnglish ? 'Infrastructure' : 'Infraestrutura',
      subtitle: isEnglish ? 'Stage & technical areas' : 'Palco e áreas técnicas',
      icon: Building2,
    },
  ];

  const clearLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const showTooltipForElement = (
    el: HTMLElement,
    card: (typeof cards)[number]
  ) => {
    const rect = el.getBoundingClientRect();
    const x = Math.max(88, Math.min(window.innerWidth - 88, rect.left + rect.width / 2));
    const y = Math.min(window.innerHeight - 60, rect.bottom + 8);
    setTooltip({
      title: card.title,
      subtitle: card.subtitle,
      count: card.count,
      x,
      y,
    });
  };

  return (
    <nav
      aria-label={isEnglish ? "Rider setup sections" : "Seções de configuração do rider"}
      data-testid="top-nav-cards"
      className="px-3 sm:px-5 py-2 bg-[#0b0d0e] border-b border-white/5 flex items-center justify-center gap-2.5 sm:gap-3 shrink-0 print:hidden"
    >
      {cards.map(card => {
        const Icon = card.icon;
        const isActive = activeOverlay === card.id;
        const ariaLabel =
          card.count !== undefined
            ? `${card.title} (${card.count}) — ${card.subtitle}`
            : `${card.title} — ${card.subtitle}`;

        return (
          <button
            key={card.id}
            type="button"
            data-testid={`nav-card-${card.id}`}
            aria-pressed={isActive}
            aria-label={ariaLabel}
            title={ariaLabel}
            onClick={() => {
              clearLongPress();
              setTooltip(null);
              onSelectOverlay(card.id);
            }}
            onMouseEnter={e => showTooltipForElement(e.currentTarget, card)}
            onMouseLeave={() => {
              clearLongPress();
              setTooltip(null);
            }}
            onFocus={e => showTooltipForElement(e.currentTarget, card)}
            onBlur={() => {
              clearLongPress();
              setTooltip(null);
            }}
            onPointerDown={e => {
              if (e.pointerType === 'mouse') return;
              clearLongPress();
              const target = e.currentTarget;
              longPressTimerRef.current = window.setTimeout(() => {
                showTooltipForElement(target, card);
              }, 420);
            }}
            onPointerUp={clearLongPress}
            onPointerCancel={clearLongPress}
            className={`group rounded-xl min-h-[44px] min-w-[52px] sm:min-w-[60px] px-3.5 py-2 border transition flex items-center justify-center ${
              isActive
                ? 'bg-[var(--nv-brand-soft)] border-[var(--nv-brand)] text-[var(--nv-brand-text)] shadow-sm ring-1 ring-[var(--nv-brand)]/30'
                : 'bg-[#14171a] hover:bg-[#1b1f24] border-white/10 text-zinc-300 hover:text-white hover:border-white/20'
            }`}
          >
            <Icon className="w-[18px] h-[18px]" aria-hidden="true" />
          </button>
        );
      })}

      {tooltip && (
        <div
          role="tooltip"
          style={{ left: tooltip.x, top: tooltip.y }}
          className="fixed -translate-x-1/2 z-[80] pointer-events-none bg-[#181b20] border border-white/15 text-zinc-100 rounded-lg px-3 py-1.5 shadow-2xl text-center max-w-[240px]"
        >
          <div className="text-[11px] font-semibold text-white flex items-center justify-center gap-1.5 whitespace-nowrap">
            <span>{tooltip.title}</span>
            {tooltip.count !== undefined && (
              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-white/10 text-[var(--nv-brand-text)] tabular-nums">
                {tooltip.count}
              </span>
            )}
          </div>
          <div className="text-[10px] text-zinc-400 truncate">{tooltip.subtitle}</div>
        </div>
      )}
    </nav>
  );
};
