import React from 'react';
import { EquipmentSymbol } from '../types';

export const SYMBOL_OPTIONS: { id: EquipmentSymbol; label: string }[] = [
  { id: 'keyboard', label: 'Teclado / Piano' },
  { id: 'guitar', label: 'Guitarra / Violão' },
  { id: 'bass', label: 'Contrabaixo' },
  { id: 'drums', label: 'Bateria' },
  { id: 'microphone', label: 'Microfone / Pedestal' },
  { id: 'amp', label: 'Amplificador / Caixa' },
  { id: 'pedalboard', label: 'Pedaleira / Pedais' },
  { id: 'monitor', label: 'Monitor de Chão' },
  { id: 'laptop', label: 'Notebook / Computador' },
  { id: 'pad', label: 'Launchpad / Sampler' },
  { id: 'interface', label: 'Interface de Áudio' },
  { id: 'mixer', label: 'Mesa de Som / Console' },
  { id: 'pa', label: 'Caixa de PA' },
  { id: 'di', label: 'Direct Box (DI)' },
  { id: 'power', label: 'Ponto de Energia' },
  { id: 'stand', label: 'Suporte / Praticável' },
  { id: 'musician', label: 'Músico (Posição)' },
  { id: 'generic', label: 'Genérico (Categoria)' },
];

interface EquipmentSymbolSvgProps {
  symbol: EquipmentSymbol;
  color?: string;
  className?: string;
  darkSurface?: boolean;
}

export const EquipmentSymbolSvg: React.FC<EquipmentSymbolSvgProps> = ({
  symbol,
  color = '#3b82f6',
  className = 'w-12 h-9',
  darkSurface = true,
}) => {
  const stroke = darkSurface ? '#f8fafc' : '#0f172a';
  const fillBg = darkSurface ? '#1e293b' : '#f1f5f9';
  const muted = darkSurface ? '#94a3b8' : '#64748b';

  switch (symbol) {
    case 'keyboard':
      return (
        <svg viewBox="0 0 64 44" className={className} aria-hidden="true">
          <rect x="4" y="10" width="56" height="24" rx="3" fill={fillBg} stroke={color} strokeWidth="2" />
          <rect x="7" y="17" width="50" height="14" rx="1" fill="#ffffff" stroke={stroke} strokeWidth="1" />
          {/* White key dividers */}
          <line x1="14" y1="17" x2="14" y2="31" stroke="#cbd5e1" strokeWidth="1" />
          <line x1="21" y1="17" x2="21" y2="31" stroke="#cbd5e1" strokeWidth="1" />
          <line x1="28" y1="17" x2="28" y2="31" stroke="#cbd5e1" strokeWidth="1" />
          <line x1="35" y1="17" x2="35" y2="31" stroke="#cbd5e1" strokeWidth="1" />
          <line x1="42" y1="17" x2="42" y2="31" stroke="#cbd5e1" strokeWidth="1" />
          <line x1="49" y1="17" x2="49" y2="31" stroke="#cbd5e1" strokeWidth="1" />
          {/* Black keys */}
          <rect x="12" y="17" width="4" height="8.5" rx="0.5" fill="#0f172a" />
          <rect x="19" y="17" width="4" height="8.5" rx="0.5" fill="#0f172a" />
          <rect x="33" y="17" width="4" height="8.5" rx="0.5" fill="#0f172a" />
          <rect x="40" y="17" width="4" height="8.5" rx="0.5" fill="#0f172a" />
          <rect x="47" y="17" width="4" height="8.5" rx="0.5" fill="#0f172a" />
          {/* Top panel knobs */}
          <circle cx="11" cy="13.5" r="1.3" fill={color} />
          <circle cx="16" cy="13.5" r="1.3" fill={muted} />
          <rect x="42" y="12.5" width="12" height="2" rx="1" fill={color} opacity="0.8" />
        </svg>
      );

    case 'guitar':
      return (
        <svg viewBox="0 0 64 44" className={className} aria-hidden="true">
          {/* Neck & Headstock */}
          <rect x="30" y="14" width="24" height="4.5" rx="1" fill={fillBg} stroke={stroke} strokeWidth="1.4" transform="rotate(-18 32 22)" />
          <rect x="52" y="12" width="7" height="6.5" rx="1.5" fill={color} stroke={stroke} strokeWidth="1.2" transform="rotate(-18 32 22)" />
          {/* Body */}
          <path
            d="M12 22 C12 14, 21 13, 25 17 C27 19, 30 17, 34 18 C39 19, 40 27, 34 30 C30 31, 27 29, 24 31 C19 35, 11 32, 12 22 Z"
            fill={fillBg}
            stroke={color}
            strokeWidth="2"
          />
          <circle cx="23" cy="24" r="4" fill="none" stroke={stroke} strokeWidth="1.4" />
          <rect x="29" y="21.5" width="2.5" height="5" rx="0.8" fill={color} />
        </svg>
      );

    case 'bass':
      return (
        <svg viewBox="0 0 64 44" className={className} aria-hidden="true">
          {/* Long neck */}
          <rect x="28" y="15" width="28" height="4" rx="1" fill={fillBg} stroke={stroke} strokeWidth="1.4" transform="rotate(-14 32 22)" />
          <circle cx="57" cy="14" r="3.5" fill={color} stroke={stroke} strokeWidth="1.2" />
          {/* Sculpted bass body */}
          <path
            d="M9 23 C9 15, 18 14, 23 18 C26 19, 31 15, 34 19 C36 22, 35 28, 30 30 C26 32, 23 30, 19 32 C13 35, 9 30, 9 23 Z"
            fill={fillBg}
            stroke={color}
            strokeWidth="2"
          />
          <rect x="21" y="21" width="3" height="6" rx="1" fill={stroke} opacity="0.85" />
          <rect x="26" y="21" width="3" height="6" rx="1" fill={color} />
        </svg>
      );

    case 'drums':
      return (
        <svg viewBox="0 0 64 44" className={className} aria-hidden="true">
          {/* Cymbals */}
          <circle cx="14" cy="14" r="7.5" fill={fillBg} stroke="#eab308" strokeWidth="1.6" />
          <circle cx="14" cy="14" r="1.5" fill="#eab308" />
          <circle cx="50" cy="14" r="7.5" fill={fillBg} stroke="#eab308" strokeWidth="1.6" />
          <circle cx="50" cy="14" r="1.5" fill="#eab308" />
          {/* Bass drum */}
          <rect x="23" y="10" width="18" height="14" rx="3" fill={fillBg} stroke={color} strokeWidth="2.2" />
          {/* Toms */}
          <circle cx="25" cy="23" r="5.5" fill={fillBg} stroke={stroke} strokeWidth="1.6" />
          <circle cx="39" cy="23" r="5.5" fill={fillBg} stroke={stroke} strokeWidth="1.6" />
          {/* Snare & Floor tom */}
          <circle cx="20" cy="33" r="6" fill={fillBg} stroke={color} strokeWidth="1.8" />
          <circle cx="44" cy="31" r="7" fill={fillBg} stroke={stroke} strokeWidth="1.8" />
          {/* Throne */}
          <circle cx="32" cy="37" r="4" fill={muted} opacity="0.5" stroke={stroke} strokeWidth="1.2" />
        </svg>
      );

    case 'microphone':
      return (
        <svg viewBox="0 0 64 44" className={className} aria-hidden="true">
          {/* Stand Tripod Base */}
          <line x1="32" y1="23" x2="32" y2="38" stroke={stroke} strokeWidth="2" />
          <line x1="32" y1="36" x2="21" y2="41" stroke={stroke} strokeWidth="2" strokeLinecap="round" />
          <line x1="32" y1="36" x2="43" y2="41" stroke={stroke} strokeWidth="2" strokeLinecap="round" />
          {/* Mic Capsule */}
          <rect x="27" y="5" width="10" height="14" rx="5" fill={fillBg} stroke={color} strokeWidth="2" />
          <line x1="27" y1="12" x2="37" y2="12" stroke={color} strokeWidth="1.5" />
          <rect x="29.5" y="19" width="5" height="5" rx="1" fill={color} />
        </svg>
      );

    case 'amp':
      return (
        <svg viewBox="0 0 64 44" className={className} aria-hidden="true">
          {/* Handle */}
          <path d="M24 7 C24 4, 40 4, 40 7" fill="none" stroke={stroke} strokeWidth="2" />
          {/* Cabinet */}
          <rect x="12" y="7" width="40" height="32" rx="3" fill={fillBg} stroke={color} strokeWidth="2" />
          {/* Top control strip */}
          <rect x="15" y="10" width="34" height="5" rx="1" fill={color} opacity="0.25" stroke={color} strokeWidth="1" />
          <circle cx="19" cy="12.5" r="1.2" fill={stroke} />
          <circle cx="24" cy="12.5" r="1.2" fill={stroke} />
          <circle cx="29" cy="12.5" r="1.2" fill={stroke} />
          {/* Speaker cone */}
          <circle cx="32" cy="27" r="9" fill="none" stroke={stroke} strokeWidth="1.8" />
          <circle cx="32" cy="27" r="3" fill={color} />
        </svg>
      );

    case 'pedalboard':
      return (
        <svg viewBox="0 0 64 44" className={className} aria-hidden="true">
          <rect x="6" y="10" width="52" height="26" rx="3" fill={fillBg} stroke={color} strokeWidth="2" />
          {/* 4 Stomp pedals */}
          <rect x="10" y="14" width="9" height="18" rx="1.5" fill="none" stroke={stroke} strokeWidth="1.4" />
          <circle cx="14.5" cy="27" r="1.8" fill={color} />
          <rect x="22" y="14" width="9" height="18" rx="1.5" fill="none" stroke={stroke} strokeWidth="1.4" />
          <circle cx="26.5" cy="27" r="1.8" fill="#10b981" />
          <rect x="34" y="14" width="9" height="18" rx="1.5" fill="none" stroke={stroke} strokeWidth="1.4" />
          <circle cx="38.5" cy="27" r="1.8" fill={color} />
          {/* Expression pedal */}
          <rect x="46" y="13" width="8" height="20" rx="1.5" fill={color} opacity="0.25" stroke={stroke} strokeWidth="1.4" />
        </svg>
      );

    case 'monitor':
      return (
        <svg viewBox="0 0 64 44" className={className} aria-hidden="true">
          {/* Wedge trapezoid */}
          <polygon points="14,12 50,12 56,34 8,34" fill={fillBg} stroke={color} strokeWidth="2" strokeLinejoin="round" />
          <circle cx="25" cy="23" r="6" fill="none" stroke={stroke} strokeWidth="1.6" />
          <circle cx="25" cy="23" r="2" fill={color} />
          <rect x="38" y="18" width="10" height="10" rx="2" fill="none" stroke={stroke} strokeWidth="1.4" />
        </svg>
      );

    case 'laptop':
      return (
        <svg viewBox="0 0 64 44" className={className} aria-hidden="true">
          {/* Screen */}
          <rect x="13" y="6" width="38" height="22" rx="2.5" fill={fillBg} stroke={color} strokeWidth="2" />
          <rect x="17" y="10" width="30" height="14" rx="1" fill={color} opacity="0.2" />
          <path d="M20 18 L25 14 L30 19 L36 13 L43 18" fill="none" stroke={stroke} strokeWidth="1.5" strokeLinecap="round" />
          {/* Base / Keyboard */}
          <polygon points="10,29 54,29 58,38 6,38" fill={fillBg} stroke={stroke} strokeWidth="1.8" strokeLinejoin="round" />
          <rect x="26" y="33.5" width="12" height="3" rx="0.8" fill={muted} opacity="0.6" />
        </svg>
      );

    case 'interface':
      return (
        <svg viewBox="0 0 64 44" className={className} aria-hidden="true">
          <rect x="8" y="12" width="48" height="20" rx="3" fill={fillBg} stroke={color} strokeWidth="2" />
          {/* XLR Combo Jacks */}
          <circle cx="17" cy="22" r="4.5" fill="none" stroke={stroke} strokeWidth="1.6" />
          <circle cx="17" cy="22" r="1.5" fill={color} />
          <circle cx="29" cy="22" r="4.5" fill="none" stroke={stroke} strokeWidth="1.6" />
          <circle cx="29" cy="22" r="1.5" fill={color} />
          {/* Gain Knobs */}
          <circle cx="40" cy="18" r="2.2" fill={stroke} />
          <circle cx="48" cy="18" r="2.2" fill={stroke} />
          <circle cx="44" cy="26" r="3" fill={color} />
        </svg>
      );

    case 'mixer':
      return (
        <svg viewBox="0 0 64 44" className={className} aria-hidden="true">
          <rect x="6" y="7" width="52" height="30" rx="3" fill={fillBg} stroke={color} strokeWidth="2" />
          {/* Channel strips */}
          {[14, 22, 30, 38, 46].map((x, idx) => (
            <g key={x}>
              <circle cx={x} cy="13" r="1.6" fill={muted} />
              <line x1={x} y1="18" x2={x} y2="33" stroke={muted} strokeWidth="1.4" strokeLinecap="round" />
              <rect x={x - 2} y={20 + (idx % 3) * 3.5} width="4" height="3" rx="0.8" fill={idx === 4 ? color : stroke} />
            </g>
          ))}
          {/* Master Meter */}
          <rect x="51" y="12" width="3" height="20" rx="1" fill={color} opacity="0.6" />
        </svg>
      );

    case 'pa':
      return (
        <svg viewBox="0 0 64 44" className={className} aria-hidden="true">
          {/* Top trap enclosure */}
          <polygon points="18,6 46,6 42,24 22,24" fill={fillBg} stroke={color} strokeWidth="2" strokeLinejoin="round" />
          <circle cx="32" cy="16" r="5" fill="none" stroke={stroke} strokeWidth="1.5" />
          {/* Subwoofer base */}
          <rect x="16" y="25" width="32" height="14" rx="2" fill={fillBg} stroke={stroke} strokeWidth="1.8" />
          <circle cx="32" cy="32" r="4.5" fill={color} opacity="0.8" />
        </svg>
      );

    case 'di':
      return (
        <svg viewBox="0 0 64 44" className={className} aria-hidden="true">
          <rect x="14" y="10" width="36" height="24" rx="3" fill={fillBg} stroke={color} strokeWidth="2" />
          <circle cx="23" cy="22" r="3.5" fill="none" stroke={stroke} strokeWidth="1.6" />
          <circle cx="41" cy="22" r="3.5" fill="none" stroke={stroke} strokeWidth="1.6" />
          <rect x="29" y="15" width="6" height="4" rx="1" fill={color} />
          <text x="32" y="30" textAnchor="middle" fontSize="6" fontWeight="bold" fill={stroke}>DI</text>
        </svg>
      );

    case 'power':
      return (
        <svg viewBox="0 0 64 44" className={className} aria-hidden="true">
          <rect x="10" y="12" width="44" height="20" rx="3" fill={fillBg} stroke={color} strokeWidth="2" />
          {/* Lightning bolt */}
          <polygon points="21,15 16,23 20,23 18,29 25,21 21,21" fill={color} />
          {/* Outlets */}
          <circle cx="35" cy="22" r="4.5" fill="none" stroke={stroke} strokeWidth="1.5" />
          <circle cx="33.5" cy="22" r="0.9" fill={stroke} />
          <circle cx="36.5" cy="22" r="0.9" fill={stroke} />
          <circle cx="46" cy="22" r="4.5" fill="none" stroke={stroke} strokeWidth="1.5" />
          <circle cx="44.5" cy="22" r="0.9" fill={stroke} />
          <circle cx="47.5" cy="22" r="0.9" fill={stroke} />
        </svg>
      );

    case 'stand':
      return (
        <svg viewBox="0 0 64 44" className={className} aria-hidden="true">
          <rect x="12" y="12" width="40" height="8" rx="2" fill={fillBg} stroke={color} strokeWidth="2" />
          <line x1="20" y1="20" x2="14" y2="38" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" />
          <line x1="44" y1="20" x2="50" y2="38" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" />
          <line x1="17" y1="30" x2="47" y2="30" stroke={muted} strokeWidth="1.5" />
        </svg>
      );

    case 'pad':
      return (
        <svg viewBox="0 0 64 44" className={className} aria-hidden="true">
          <rect x="12" y="6" width="40" height="32" rx="3" fill={fillBg} stroke={color} strokeWidth="2" />
          {[0, 1, 2, 3].map(row =>
            [0, 1, 2, 3].map(col => (
              <rect
                key={`${row}-${col}`}
                x={16 + col * 8.5}
                y={10 + row * 6.5}
                width="6.5"
                height="4.8"
                rx="1"
                fill={(row + col) % 3 === 0 ? color : stroke}
                opacity={(row + col) % 3 === 0 ? 0.85 : 0.25}
              />
            ))
          )}
        </svg>
      );

    case 'musician':
      return (
        <svg viewBox="0 0 64 44" className={className} aria-hidden="true">
          <circle cx="32" cy="14" r="7" fill={fillBg} stroke={color} strokeWidth="2" />
          <path
            d="M17 37 C17 26, 47 26, 47 37"
            fill={fillBg}
            stroke={color}
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      );

    default:
      return (
        <svg viewBox="0 0 64 44" className={className} aria-hidden="true">
          <rect x="10" y="9" width="44" height="26" rx="4" fill={fillBg} stroke={color} strokeWidth="2" />
          <circle cx="24" cy="22" r="5" fill="none" stroke={stroke} strokeWidth="1.6" />
          <rect x="34" y="17" width="14" height="3.5" rx="1" fill={color} />
          <rect x="34" y="23.5" width="10" height="3.5" rx="1" fill={muted} />
        </svg>
      );
  }
};
