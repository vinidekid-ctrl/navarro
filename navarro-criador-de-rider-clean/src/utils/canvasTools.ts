import { EquipmentItem, RiderState, StageElementItem } from '../types';

export type EquipmentResizeHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

export const MIN_EQUIPMENT_WIDTH_PCT = 7;
export const MAX_EQUIPMENT_WIDTH_PCT = 48;
export const MIN_EQUIPMENT_HEIGHT_PCT = 9;
export const MAX_EQUIPMENT_HEIGHT_PCT = 45;

export const MIN_EQUIPMENT_SCALE = 0.7;
export const MAX_EQUIPMENT_SCALE = 1.6;
export const MIN_FREE_TEXT_FONT_SIZE = 10;
export const MAX_FREE_TEXT_FONT_SIZE = 32;

export function clampEquipmentWidthPct(widthPct: number, fallback = 12): number {
  if (!Number.isFinite(widthPct)) return fallback;
  return Math.max(MIN_EQUIPMENT_WIDTH_PCT, Math.min(MAX_EQUIPMENT_WIDTH_PCT, +widthPct.toFixed(1)));
}

export function clampEquipmentHeightPct(heightPct: number, fallback = 11): number {
  if (!Number.isFinite(heightPct)) return fallback;
  return Math.max(MIN_EQUIPMENT_HEIGHT_PCT, Math.min(MAX_EQUIPMENT_HEIGHT_PCT, +heightPct.toFixed(1)));
}

export function getDefaultEquipmentBoxPct(
  eq: Pick<EquipmentItem, 'name' | 'identification' | 'scale'>,
  compactMode = false
): { widthPct: number; heightPct: number } {
  const scale = typeof eq.scale === 'number' && Number.isFinite(eq.scale) && eq.scale > 0 ? eq.scale : 1;
  const extraNameLines = eq.name.length > 18 ? 1.3 : 0;
  const hasSub = !compactMode && Boolean(eq.identification?.trim());
  const baseW = (compactMode ? 9.6 : 11.8) * scale;
  const baseH = ((compactMode ? 8.2 : 9.8) + extraNameLines + (hasSub ? 1.1 : 0)) * scale;
  return {
    widthPct: clampEquipmentWidthPct(baseW),
    heightPct: clampEquipmentHeightPct(baseH),
  };
}

export function getEffectiveEquipmentBoxPct(
  eq: Pick<EquipmentItem, 'name' | 'identification' | 'scale' | 'widthPct' | 'heightPct'>,
  compactMode = false
): { widthPct: number; heightPct: number } {
  const defaults = getDefaultEquipmentBoxPct(eq, compactMode);
  const hasW = typeof eq.widthPct === 'number' && Number.isFinite(eq.widthPct) && eq.widthPct > 0;
  const hasH = typeof eq.heightPct === 'number' && Number.isFinite(eq.heightPct) && eq.heightPct > 0;
  return {
    widthPct: hasW ? clampEquipmentWidthPct(eq.widthPct!, defaults.widthPct) : defaults.widthPct,
    heightPct: hasH ? clampEquipmentHeightPct(eq.heightPct!, defaults.heightPct) : defaults.heightPct,
  };
}

/**
 * Computes independent 2D equipment widthPct and heightPct from any of the 8 handles.
 * Keeps center (x, y) stationary: side handles adjust only one axis, corner handles adjust
 * both axes freely without locking aspect ratio.
 */
export function computeFreeEquipmentResize(params: {
  handle: EquipmentResizeHandle;
  startWidthPct: number;
  startHeightPct: number;
  dxPct: number;
  dyPct: number;
}): { widthPct: number; heightPct: number } {
  const safeStartW = clampEquipmentWidthPct(params.startWidthPct);
  const safeStartH = clampEquipmentHeightPct(params.startHeightPct);
  const dx = Number.isFinite(params.dxPct) ? params.dxPct : 0;
  const dy = Number.isFinite(params.dyPct) ? params.dyPct : 0;

  let nextW = safeStartW;
  let nextH = safeStartH;

  if (params.handle.includes('e')) {
    nextW = clampEquipmentWidthPct(safeStartW + dx * 2, safeStartW);
  } else if (params.handle.includes('w')) {
    nextW = clampEquipmentWidthPct(safeStartW - dx * 2, safeStartW);
  }

  if (params.handle.includes('s')) {
    nextH = clampEquipmentHeightPct(safeStartH + dy * 2, safeStartH);
  } else if (params.handle.includes('n')) {
    nextH = clampEquipmentHeightPct(safeStartH - dy * 2, safeStartH);
  }

  return { widthPct: nextW, heightPct: nextH };
}

export function createFreeTextElement(params: {
  xPct: number;
  yPct: number;
  text?: string;
  color?: string;
  fontSize?: number;
  textAlign?: 'left' | 'center' | 'right';
  fontWeight?: 'normal' | 'bold';
  idSuffix?: string;
}): StageElementItem {
  const clampedX = Math.max(6, Math.min(94, +params.xPct.toFixed(1)));
  const clampedY = Math.max(6, Math.min(94, +params.yPct.toFixed(1)));
  const fontSize = Math.max(
    MIN_FREE_TEXT_FONT_SIZE,
    Math.min(MAX_FREE_TEXT_FONT_SIZE, Math.round(params.fontSize ?? 14))
  );

  return {
    id:
      'txt-' +
      Date.now().toString(36) +
      (params.idSuffix ? `-${params.idSuffix}` : `-${Math.random().toString(36).slice(2, 5)}`),
    type: 'text',
    label: params.text?.trim() ? params.text : 'Novo texto',
    x: clampedX,
    y: clampedY,
    widthPct: 18,
    heightPct: 7,
    rotation: 0,
    color: params.color || '#f4f4f5',
    opacity: 1,
    fontSize,
    textAlign: params.textAlign || 'center',
    fontWeight: params.fontWeight || 'bold',
  };
}

/**
 * Ensures bright text colors drawn on the dark canvas remain crisp and readable
 * when rendered onto the white A4 preview/export sheet.
 */
export function resolveTextPreviewColor(color: string, isDark: boolean): string {
  if (isDark) return color || '#f4f4f5';
  const hex = (color || '').trim();
  const match = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex);
  if (!match) return '#0f172a';
  const raw =
    match[1].length === 3
      ? match[1]
          .split('')
          .map(ch => ch + ch)
          .join('')
      : match[1];
  const r = parseInt(raw.slice(0, 2), 16) / 255;
  const g = parseInt(raw.slice(2, 4), 16) / 255;
  const b = parseInt(raw.slice(4, 6), 16) / 255;
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.72 ? '#0f172a' : hex;
}

export function isEquipmentLabelsVisible(stageConfig: RiderState['stageConfig']): boolean {
  return stageConfig.showEquipmentLabels !== false;
}

export function toggleStageEquipmentLabels(state: RiderState): RiderState {
  const nextVisible = !isEquipmentLabelsVisible(state.stageConfig);
  return {
    ...state,
    stageConfig: {
      ...state.stageConfig,
      showEquipmentLabels: nextVisible,
    },
  };
}


/** Toggle the visual grid and magnetic snapping as one coherent canvas setting. */
export function toggleStageGrid(state: RiderState): RiderState {
  const enabled = !state.stageConfig.showGrid;
  return {
    ...state,
    stageConfig: {
      ...state.stageConfig,
      showGrid: enabled,
      snapToGrid: enabled,
    },
  };
}

function createDuplicateId(prefix: string): string {
  return prefix + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
}

function offsetStageCoordinate(value: number, offset: number): number {
  return +Math.max(2, Math.min(98, value + offset)).toFixed(1);
}

/** Duplicate an equipment card without copying its connections or reusing port IDs. */
export function duplicateEquipmentItem(item: EquipmentItem, offset = 4): EquipmentItem {
  const id = createDuplicateId('eq');
  return {
    ...item,
    id,
    x: offsetStageCoordinate(item.x, offset),
    y: offsetStageCoordinate(item.y, offset),
    positioned: true,
    ports: (item.ports || []).map((port, index) => ({
      ...port,
      id: id + '-port-' + (index + 1),
    })),
  };
}

/** Duplicate a free canvas element with a small, bounded positional offset. */
export function duplicateStageElementItem(item: StageElementItem, offset = 4): StageElementItem {
  return {
    ...item,
    id: createDuplicateId('element'),
    x: offsetStageCoordinate(item.x, offset),
    y: offsetStageCoordinate(item.y, offset),
  };
}
