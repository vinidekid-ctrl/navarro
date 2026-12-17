import React from 'react';
import { StageElementType } from '../types';

export interface StageElementPreset {
  type: StageElementType;
  label: string;
  description: string;
  defaultWidthPct: number;
  defaultHeightPct: number;
  defaultColor: string;
  defaultOpacity?: number;
}

export const STAGE_ELEMENT_PRESETS: StageElementPreset[] = [
  {
    type: 'person',
    label: 'Pessoa / Performer',
    description: 'Músico, ator, apresentador ou equipe',
    defaultWidthPct: 7,
    defaultHeightPct: 9,
    defaultColor: '#38bdf8',
  },
  {
    type: 'chair',
    label: 'Cadeira / Banqueta',
    description: 'Assento ou banqueta cênica',
    defaultWidthPct: 6,
    defaultHeightPct: 7,
    defaultColor: '#f59e0b',
  },
  {
    type: 'table',
    label: 'Mesa / Aparador',
    description: 'Mesa de apoio ou objeto cênico',
    defaultWidthPct: 12,
    defaultHeightPct: 8,
    defaultColor: '#d97706',
  },
  {
    type: 'prop',
    label: 'Objeto de Cenário',
    description: 'Elemento cênico, adereço ou peça visual',
    defaultWidthPct: 10,
    defaultHeightPct: 9,
    defaultColor: '#a855f7',
  },
  {
    type: 'marker',
    label: 'Marca de Posição',
    description: 'Marcação X no piso (fita / spike)',
    defaultWidthPct: 5,
    defaultHeightPct: 6,
    defaultColor: '#f43f5e',
  },
  {
    type: 'arrow',
    label: 'Seta / Fluxo',
    description: 'Indicador de direção, entrada ou fluxo',
    defaultWidthPct: 11,
    defaultHeightPct: 6,
    defaultColor: '#22d3ee',
  },
  {
    type: 'circle',
    label: 'Círculo',
    description: 'Forma circular livre ou tapete redondo',
    defaultWidthPct: 12,
    defaultHeightPct: 15,
    defaultColor: '#6366f1',
    defaultOpacity: 0.28,
  },
  {
    type: 'rectangle',
    label: 'Retângulo',
    description: 'Área, tapete ou plataforma visual',
    defaultWidthPct: 16,
    defaultHeightPct: 12,
    defaultColor: '#3b82f6',
    defaultOpacity: 0.25,
  },
  {
    type: 'triangle',
    label: 'Triângulo',
    description: 'Forma triangular ou cunha visual',
    defaultWidthPct: 11,
    defaultHeightPct: 12,
    defaultColor: '#10b981',
    defaultOpacity: 0.3,
  },
  {
    type: 'zone',
    label: 'Área Delimitada',
    description: 'Zona de circulação ou área reservada',
    defaultWidthPct: 22,
    defaultHeightPct: 16,
    defaultColor: '#14b8a6',
    defaultOpacity: 0.18,
  },
  {
    type: 'text',
    label: 'Texto Livre',
    description: 'Texto independente posicionável com clique no palco',
    defaultWidthPct: 18,
    defaultHeightPct: 7,
    defaultColor: '#f4f4f5',
    defaultOpacity: 1,
  },
];

export const STAGE_ELEMENT_COLORS = [
  '#f4f4f5',
  '#38bdf8',
  '#6366f1',
  '#3b82f6',
  '#14b8a6',
  '#10b981',
  '#f59e0b',
  '#f43f5e',
  '#a855f7',
  '#64748b',
];

interface StageElementSvgProps {
  type: StageElementType;
  color: string;
  opacity?: number;
  className?: string;
}

export const StageElementSvg: React.FC<StageElementSvgProps> = ({
  type,
  color,
  opacity,
  className = 'w-full h-full',
}) => {
  const fillAlpha = opacity ?? 0.25;

  switch (type) {
    case 'person':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <circle cx="24" cy="13" r="6.5" fill={color} fillOpacity="0.22" stroke={color} strokeWidth="2.4" />
          <path
            d="M11 40c0-7.5 5.8-12 13-12s13 4.5 13 12"
            fill={color}
            fillOpacity="0.18"
            stroke={color}
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'chair':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <path
            d="M15 8h18v15H15z"
            fill={color}
            fillOpacity="0.22"
            stroke={color}
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path
            d="M12 24h24v6H12z"
            fill={color}
            fillOpacity="0.32"
            stroke={color}
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path d="M15 30v11M33 30v11" stroke={color} strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );

    case 'table':
      return (
        <svg viewBox="0 0 64 40" fill="none" className={className} aria-hidden="true">
          <rect
            x="4"
            y="6"
            width="56"
            height="28"
            rx="4"
            fill={color}
            fillOpacity={fillAlpha}
            stroke={color}
            strokeWidth="2.4"
          />
          <line x1="12" y1="12" x2="52" y2="12" stroke={color} strokeWidth="1.4" strokeOpacity="0.55" />
        </svg>
      );

    case 'prop':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <path
            d="M24 6l15 8.5v19L24 42 9 33.5v-19L24 6z"
            fill={color}
            fillOpacity="0.2"
            stroke={color}
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path d="M9 14.5L24 23l15-8.5M24 23v19" stroke={color} strokeWidth="1.8" strokeLinejoin="round" />
        </svg>
      );

    case 'marker':
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
          <circle cx="20" cy="20" r="15" stroke={color} strokeWidth="1.6" strokeDasharray="3 3" strokeOpacity="0.65" />
          <path d="M10 10l20 20M30 10L10 30" stroke={color} strokeWidth="3.2" strokeLinecap="round" />
        </svg>
      );

    case 'arrow':
      return (
        <svg viewBox="0 0 64 32" fill="none" className={className} aria-hidden="true">
          <line x1="6" y1="16" x2="46" y2="16" stroke={color} strokeWidth="3.5" strokeLinecap="round" />
          <path
            d="M40 6l16 10-16 10"
            fill="none"
            stroke={color}
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'circle':
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} preserveAspectRatio="none" aria-hidden="true">
          <ellipse
            cx="32"
            cy="32"
            rx="28"
            ry="28"
            fill={color}
            fillOpacity={fillAlpha}
            stroke={color}
            strokeWidth="2.4"
          />
        </svg>
      );

    case 'rectangle':
      return (
        <svg viewBox="0 0 64 48" fill="none" className={className} preserveAspectRatio="none" aria-hidden="true">
          <rect
            x="3"
            y="3"
            width="58"
            height="42"
            rx="5"
            fill={color}
            fillOpacity={fillAlpha}
            stroke={color}
            strokeWidth="2.4"
          />
        </svg>
      );

    case 'triangle':
      return (
        <svg viewBox="0 0 64 56" fill="none" className={className} preserveAspectRatio="none" aria-hidden="true">
          <polygon
            points="32,4 60,52 4,52"
            fill={color}
            fillOpacity={fillAlpha}
            stroke={color}
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'zone':
      return (
        <svg viewBox="0 0 80 56" fill="none" className={className} preserveAspectRatio="none" aria-hidden="true">
          <rect
            x="2.5"
            y="2.5"
            width="75"
            height="51"
            rx="8"
            fill={color}
            fillOpacity={opacity ?? 0.16}
            stroke={color}
            strokeWidth="2.2"
            strokeDasharray="6 4"
          />
        </svg>
      );

    case 'text':
      return (
        <svg viewBox="0 0 48 36" fill="none" className={className} aria-hidden="true">
          <rect
            x="3"
            y="3"
            width="42"
            height="30"
            rx="5"
            fill={color}
            fillOpacity="0.1"
            stroke={color}
            strokeWidth="1.6"
            strokeDasharray="3 3"
          />
          <path
            d="M14 11h20M24 11v15M20 26h8"
            stroke={color}
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
  }
};
