import React, { useState, useEffect } from 'react';
import { RiderState } from '../types';
import { FileText, Cpu, MapPin, Network, Building2, Printer, ChevronLeft, ChevronRight } from 'lucide-react';

interface SidebarProps {
  activeTab: RiderState['activeTab'];
  onSelectTab: (tab: RiderState['activeTab']) => void;
  equipmentsCount: number;
  connectionsCount: number;
}

const SIDEBAR_COLLAPSED_KEY = 'tecnica_rider_sidebar_collapsed';

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelectTab,
  equipmentsCount,
  connectionsCount,
}) => {
  const [isCollapsed, setIsCollapsed] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(SIDEBAR_COLLAPSED_KEY);
      return saved ? JSON.parse(saved) : false;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_COLLAPSED_KEY, JSON.stringify(isCollapsed));
    } catch (e) {
      console.error('Erro ao salvar estado do menu lateral:', e);
    }
  }, [isCollapsed]);

  const navItems = [
    { id: 'mapa' as const, label: 'Mapa de palco', num: '3', icon: MapPin },
    { id: 'dados' as const, label: 'Dados do show', num: '1', icon: FileText },
    { id: 'equipamentos' as const, label: 'Equipamentos', num: '2', count: equipmentsCount, icon: Cpu },
    { id: 'cabos' as const, label: 'Conexões e cabos', num: '4', count: connectionsCount, icon: Network },
    { id: 'infra' as const, label: 'Infraestrutura', num: '5', icon: Building2 },
    { id: 'previa' as const, label: 'Prévia e exportação', num: '6', icon: Printer },
  ];

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        aria-label="Menu de navegação lateral"
        className={`hidden md:flex flex-col bg-white border-r border-slate-200 shrink-0 transition-all duration-200 print:hidden sticky top-[57px] h-[calc(100vh-57px)] z-30 ${
          isCollapsed ? 'w-20' : 'w-64'
        }`}
      >
        <div className="p-3 border-b border-slate-100 flex items-center justify-between">
          {!isCollapsed && (
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400 px-2">
              Etapas do Rider
            </span>
          )}
          <button
            type="button"
            onClick={() => setIsCollapsed(prev => !prev)}
            aria-label={isCollapsed ? 'Expandir menu lateral' : 'Recolher menu lateral'}
            title={isCollapsed ? 'Expandir menu' : 'Recolher menu'}
            className="p-2 rounded-lg hover:bg-slate-100 text-slate-600 transition min-h-[38px] min-w-[38px] flex items-center justify-center mx-auto"
          >
            {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        <nav className="p-2.5 space-y-1.5 flex-1 overflow-y-auto">
          {navItems.map(item => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                title={`${item.num}. ${item.label}`}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl font-medium text-xs transition relative group min-h-[44px] ${
                  active
                    ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-500/20'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <div className="relative shrink-0 flex items-center justify-center">
                  <Icon className="w-5 h-5" aria-hidden="true" />
                  {isCollapsed && item.count !== undefined && item.count > 0 && (
                    <span className="absolute -top-1 -right-1.5 bg-amber-500 text-slate-950 font-mono font-bold text-[9px] px-1 rounded-full">
                      {item.count}
                    </span>
                  )}
                </div>

                {!isCollapsed && (
                  <div className="flex-1 text-left min-w-0 flex items-center justify-between gap-1">
                    <span className="truncate">
                      <strong className="font-mono text-[11px] opacity-75 mr-1.5">{item.num}.</strong>
                      {item.label}
                    </span>
                    {item.count !== undefined && item.count > 0 && (
                      <span
                        className={`font-mono text-[10px] px-1.5 py-0.5 rounded-md shrink-0 ${
                          active ? 'bg-indigo-700 text-white' : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {item.count}
                      </span>
                    )}
                  </div>
                )}
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Mobile / Tablet Bottom Bar */}
      <nav
        aria-label="Etapas do rider técnico (mobile)"
        className="md:hidden fixed bottom-0 left-0 right-0 bg-slate-900 border-t border-slate-800 z-40 px-2 py-1 flex items-center justify-around print:hidden"
      >
        {navItems.map(item => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              aria-label={item.label}
              className={`flex flex-col items-center justify-center px-2 py-1.5 rounded-lg text-[10px] font-medium transition min-h-[44px] min-w-[44px] relative ${
                active ? 'text-indigo-400 bg-slate-800' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span className="truncate max-w-[56px]">{item.label.split(' ')[0]}</span>
              {item.count !== undefined && item.count > 0 && (
                <span className="absolute top-1 right-1 bg-amber-500 text-slate-950 font-mono font-bold text-[8px] px-1 rounded-full">
                  {item.count}
                </span>
              )}
            </button>
          );
        })}
      </nav>
    </>
  );
};
