import { CableWaypoint, ConnectionItem, EquipmentItem, StageRouteArea } from '../types';
import {
  CardBorderSide,
  chooseSmartBorderSide,
  getEquipmentCardHalfSize,
  getSmartAnchorForSide,
  getSmartConnectionAnchors,
  SmartAnchorResult,
} from './connectionLogic';

export interface StageRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface Point2D {
  x: number;
  y: number;
}

export interface RenderedConnectionGeometry {
  connectionId: string;
  svgPath: string;
  labelPos: Point2D;
  isPolyline: boolean;
  fullPointsPct: Point2D[]; // [srcAnchor, ...waypoints, dstAnchor] in stage %
  waypointsPct: CableWaypoint[];
  crossingCount: number;
}

export interface OrganizeCableOptions {
  preserveManual?: boolean;
  routeAreas?: StageRouteArea[];
}

export interface OrganizeCableReport {
  totalConnections: number;
  routedCount: number;
  preservedManualCount: number;
  compromisedConnectionIds: string[];
  avoidedAreaViolationIds: string[];
  unpositionedConnectionIds: string[];
}

export interface OrganizeCableRoutesResult {
  connections: ConnectionItem[];
  report: OrganizeCableReport;
}

const GRID_STEP = 1.25; // Fine % stage grid (~77 x 77 cells) for compact corridors
const GRID_MIN_X = 2.0;
const GRID_MAX_X = 98.0;
const GRID_MIN_Y = 2.5;
const GRID_MAX_Y = 97.5;

const GRID_COLS = Math.floor((GRID_MAX_X - GRID_MIN_X) / GRID_STEP) + 1;
const GRID_ROWS = Math.floor((GRID_MAX_Y - GRID_MIN_Y) / GRID_STEP) + 1;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function toGridX(xPct: number): number {
  return clamp(Math.round((xPct - GRID_MIN_X) / GRID_STEP), 0, GRID_COLS - 1);
}

function toGridY(yPct: number): number {
  return clamp(Math.round((yPct - GRID_MIN_Y) / GRID_STEP), 0, GRID_ROWS - 1);
}

function fromGridX(col: number): number {
  return +(GRID_MIN_X + col * GRID_STEP).toFixed(2);
}

function fromGridY(row: number): number {
  return +(GRID_MIN_Y + row * GRID_STEP).toFixed(2);
}

/**
 * Estimates the visual bounding box of an equipment node in stage % (0..100).
 */
export function estimateEquipmentRect(
  eq: EquipmentItem,
  compactMode = false,
  paddingPct = 1.2
): StageRect {
  const scale = eq.scale ?? 1;
  const extraNameLines = eq.name.length > 18 ? 0.85 : 0;
  const hasSub = !compactMode && Boolean(eq.identification?.trim());
  const ports = eq.ports || [];
  const topPortCount = ports.filter(p => p.direction !== 'output').length;
  const botPortCount = ports.filter(p => p.direction === 'output').length;
  const maxEdgePorts = Math.max(topPortCount, botPortCount);
  const extraPortW = maxEdgePorts >= 4 ? (compactMode ? 1.1 : 1.7) : 0;
  const extraPortRows = Math.min(
    4,
    Math.max(0, Math.ceil(topPortCount / 2) - 1) + Math.max(0, Math.ceil(botPortCount / 3) - 1)
  );
  const extraPortH = extraPortRows * (compactMode ? 0.85 : 1.35);
  const hasExplicitW = typeof eq.widthPct === 'number' && Number.isFinite(eq.widthPct) && eq.widthPct > 0;
  const hasExplicitH = typeof eq.heightPct === 'number' && Number.isFinite(eq.heightPct) && eq.heightPct > 0;
  const halfW =
    (hasExplicitW ? eq.widthPct! / 2 : Math.max(5.8, ((compactMode ? 5.0 : 6.2) + extraPortW) * scale)) +
    paddingPct;
  const halfH =
    (hasExplicitH
      ? eq.heightPct! / 2
      : Math.max(5.5, ((compactMode ? 4.4 : 5.4) + extraNameLines + (hasSub ? 0.8 : 0) + extraPortH) * scale)) +
    paddingPct;

  return {
    left: clamp(eq.x - halfW, 0, 100),
    right: clamp(eq.x + halfW, 0, 100),
    top: clamp(eq.y - halfH, 0, 100),
    bottom: clamp(eq.y + halfH, 0, 100),
  };
}

export function pointInsideRect(p: Point2D, r: StageRect): boolean {
  return p.x >= r.left && p.x <= r.right && p.y >= r.top && p.y <= r.bottom;
}

export function segmentIntersectsRect(a: Point2D, b: Point2D, r: StageRect): boolean {
  const minX = Math.min(a.x, b.x);
  const maxX = Math.max(a.x, b.x);
  const minY = Math.min(a.y, b.y);
  const maxY = Math.max(a.y, b.y);
  if (maxX < r.left || minX > r.right || maxY < r.top || minY > r.bottom) {
    return false;
  }
  if (Math.abs(a.x - b.x) < 0.05 || Math.abs(a.y - b.y) < 0.05) {
    return true;
  }
  for (let t = 0.1; t <= 0.9; t += 0.2) {
    const px = a.x + (b.x - a.x) * t;
    const py = a.y + (b.y - a.y) * t;
    if (pointInsideRect({ x: px, y: py }, r)) return true;
  }
  return false;
}

export function measurePolylineLength(pts: Point2D[]): number {
  let len = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    len += Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
  }
  return len;
}

function countPolylineBends(pts: Point2D[]): number {
  if (pts.length <= 2) return 0;
  let bends = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const dx1 = pts[i].x - pts[i - 1].x;
    const dy1 = pts[i].y - pts[i - 1].y;
    const dx2 = pts[i + 1].x - pts[i].x;
    const dy2 = pts[i + 1].y - pts[i].y;
    const h1 = Math.abs(dx1) >= Math.abs(dy1);
    const h2 = Math.abs(dx2) >= Math.abs(dy2);
    if (h1 !== h2) bends += 1;
  }
  return bends;
}

function isMusicianEquipment(eq: EquipmentItem): boolean {
  if (eq.symbol === 'musician') return true;
  return /\b(m[úu]sic[oa]|vocalista|cantor|baixista|guitarrista|baterista|tecladista|performer)\b/i.test(
    eq.name
  );
}

const INSTRUMENT_SYMBOLS = new Set(['guitar', 'bass', 'keyboard', 'drums', 'pad']);
const NON_INSTRUMENT_SYMBOLS = new Set([
  'microphone',
  'amp',
  'pedalboard',
  'monitor',
  'laptop',
  'interface',
  'mixer',
  'pa',
  'power',
  'stand',
  'di',
  'musician',
]);
const NON_INSTRUMENT_CATEGORIES = new Set([
  'microfones',
  'amplificadores',
  'pedais',
  'audio',
  'computadores',
  'monitores',
  'pa',
  'energia',
  'suportes',
]);

export const STAGE_CENTRAL_BOUNDS: StageRect = {
  left: 28,
  top: 28,
  right: 72,
  bottom: 98,
};

function isPeripheralStagePosition(eq: EquipmentItem): boolean {
  return eq.x < 33 || eq.x > 67 || eq.y < 33;
}

function isAcousticDrum(eq: EquipmentItem): boolean {
  if (eq.symbol === 'pad') return false;
  if (eq.symbol && NON_INSTRUMENT_SYMBOLS.has(eq.symbol)) return false;
  if (eq.category && NON_INSTRUMENT_CATEGORIES.has(eq.category)) return false;
  if (eq.symbol === 'drums') return true;
  if (
    (eq.category === 'instrumentos' || !eq.category || eq.category === 'outros') &&
    /\b(bateria|drum)\b/i.test(eq.name) &&
    !/\b(eletr[oô]nic[ao]|v-drums?)\b/i.test(eq.name)
  ) {
    return true;
  }
  return false;
}

export function isMicdAcousticDrum(eq: EquipmentItem): boolean {
  if (!isAcousticDrum(eq)) return false;
  const hasExplicitMicPort = (eq.ports || []).some(p => p.signalType === 'mic');

  if (eq.drumConfig) {
    if (eq.drumConfig.isMicd !== true) {
      return false;
    }
    const declaredMicCount =
      typeof eq.drumConfig.micCount === 'number' ? eq.drumConfig.micCount : 0;
    return declaredMicCount > 0 || hasExplicitMicPort;
  }

  // Legacy records without drumConfig require explicit mic port evidence (generic audio is insufficient)
  return hasExplicitMicPort;
}

function isGeneralMusicalInstrument(eq: EquipmentItem): boolean {
  if (isMicdAcousticDrum(eq)) return false;
  if (eq.symbol && INSTRUMENT_SYMBOLS.has(eq.symbol)) return true;
  if (eq.category === 'instrumentos' || eq.category === 'teclados') return true;
  if (eq.symbol && NON_INSTRUMENT_SYMBOLS.has(eq.symbol)) return false;
  if (eq.category && NON_INSTRUMENT_CATEGORIES.has(eq.category)) return false;
  if (
    /\b(guitarra|baixo|viol[aã]o|teclado|bateria|piano|synth|synthesizer|percuss[aã]o|violino|sax|trompete)\b/i.test(
      eq.name
    )
  ) {
    return true;
  }
  return false;
}

function isAudioOrMicConnection(conn: ConnectionItem): boolean {
  return (
    conn.signalType === 'audio' ||
    conn.signalType === 'mic' ||
    conn.signalType === 'line' ||
    conn.signalType === 'instrument' ||
    conn.category === 'audio' ||
    conn.category === 'mic' ||
    conn.category === 'retorno'
  );
}

export function shouldPreferPeripheral(
  conn: ConnectionItem,
  sEq?: EquipmentItem,
  dEq?: EquipmentItem
): boolean {
  // 1. Power always receives peripheral preference
  if (conn.signalType === 'power' || conn.category === 'energia') {
    return true;
  }
  if (!sEq || !dEq) return false;

  // 3. Other musical instruments never receive peripheral preference for non-power signals
  if (isGeneralMusicalInstrument(sEq) || isGeneralMusicalInstrument(dEq)) {
    return false;
  }

  // Opposite-side endpoints need to cross the stage. Forcing both ends around
  // the central bounds creates a full perimeter loop instead of a direct route.
  const spansOppositeWings =
    (sEq.x < 33 && dEq.x > 67) || (sEq.x > 67 && dEq.x < 33);
  if (spansOppositeWings) return false;

  // 2 & 4. Mic'd acoustic drums qualify only for audio/mic connections when peripherally placed;
  // non-instrument equipment qualifies for all connections when peripherally placed
  const sourceMicdDrum = isMicdAcousticDrum(sEq);
  const destMicdDrum = isMicdAcousticDrum(dEq);
  const audioConn = isAudioOrMicConnection(conn);

  const sourceQualifies = sourceMicdDrum
    ? audioConn && isPeripheralStagePosition(sEq)
    : isPeripheralStagePosition(sEq);
  const destQualifies = destMicdDrum
    ? audioConn && isPeripheralStagePosition(dEq)
    : isPeripheralStagePosition(dEq);

  return sourceQualifies || destQualifies;
}


function buildConnectionAnchorMap(
  connections: ConnectionItem[],
  eqMap: Map<string, EquipmentItem>,
  compactMode = false
): Map<string, { source: SmartAnchorResult; dest: SmartAnchorResult }> {
  interface SideMember {
    connId: string;
    role: 'source' | 'dest';
    otherX: number;
    otherY: number;
    side: CardBorderSide;
    hasWaypoints: boolean;
    dirSign: number;
    runDist: number;
    fallbackCoord: number;
  }

  const sideBuckets = new Map<string, SideMember[]>();

  for (const conn of connections) {
    const sEq = eqMap.get(conn.sourceEquipmentId);
    const dEq = eqMap.get(conn.destEquipmentId);
    if (!sEq || !dEq) continue;

    const anchors = getSmartConnectionAnchors(sEq, dEq, conn, compactMode);
    const waypoints = Array.isArray(conn.waypoints) ? conn.waypoints : [];
    const hasWaypoints = waypoints.length > 0;

    const sTarget = hasWaypoints ? waypoints[0] : { x: dEq.x, y: dEq.y };
    const dTarget = hasWaypoints ? waypoints[waypoints.length - 1] : { x: sEq.x, y: sEq.y };

    const computeMemberMeta = (
      eq: EquipmentItem,
      otherEq: EquipmentItem,
      side: CardBorderSide,
      wpList: Point2D[],
      fromStart: boolean
    ) => {
      const isHorizBorder = side === 'top' || side === 'bottom';
      const eqCoord = isHorizBorder ? eq.x : eq.y;
      const eqOrthoCoord = isHorizBorder ? eq.y : eq.x;
      const { halfW, halfH } = getEquipmentCardHalfSize(eq, compactMode);
      const axisSpan = isHorizBorder ? halfW : halfH;

      // Find the corridor turn segment where the cable bends parallel to this border
      let corridorPt: Point2D | undefined = fromStart ? wpList[0] : wpList[wpList.length - 1];
      let nextPt: Point2D | undefined =
        wpList.length >= 2
          ? fromStart
            ? wpList[1]
            : wpList[wpList.length - 2]
          : undefined;

      for (let step = 0; step < wpList.length - 1; step++) {
        const a = fromStart ? wpList[step] : wpList[wpList.length - 1 - step];
        const b = fromStart ? wpList[step + 1] : wpList[wpList.length - 2 - step];
        const isTurnParallelToBorder = isHorizBorder
          ? Math.abs(b.y - a.y) < 0.25 && Math.abs(b.x - a.x) > 0.3
          : Math.abs(b.x - a.x) < 0.25 && Math.abs(b.y - a.y) > 0.3;
        if (isTurnParallelToBorder) {
          corridorPt = a;
          nextPt = b;
          break;
        }
      }

      let turnTarget = isHorizBorder ? otherEq.x : otherEq.y;
      if (nextPt) {
        const candCoord = isHorizBorder ? nextPt.x : nextPt.y;
        if (Math.abs(candCoord - eqCoord) > 0.3) {
          turnTarget = candCoord;
        }
      } else if (wpList.length >= 2) {
        for (let step = 1; step < wpList.length; step++) {
          const candPt = fromStart ? wpList[step] : wpList[wpList.length - 1 - step];
          const candCoord = isHorizBorder ? candPt.x : candPt.y;
          if (Math.abs(candCoord - eqCoord) > axisSpan * 0.85) {
            turnTarget = candCoord;
            break;
          }
        }
      }

      const turnDelta = turnTarget - eqCoord;
      const runDist = corridorPt
        ? Math.abs((isHorizBorder ? corridorPt.y : corridorPt.x) - eqOrthoCoord)
        : 0;
      return {
        dirSign: Math.abs(turnDelta) > 0.3 ? Math.sign(turnDelta) : 0,
        runDist,
        fallbackCoord: turnTarget,
      };
    };

    const sMeta = computeMemberMeta(sEq, dEq, anchors.source.side, waypoints, true);
    const sKey = `${sEq.id}:${anchors.source.side}`;
    const sBucket = sideBuckets.get(sKey) || [];
    sBucket.push({
      connId: conn.id,
      role: 'source',
      otherX: sTarget.x,
      otherY: sTarget.y,
      side: anchors.source.side,
      hasWaypoints,
      ...sMeta,
    });
    sideBuckets.set(sKey, sBucket);

    const dMeta = computeMemberMeta(dEq, sEq, anchors.dest.side, waypoints, false);
    const dKey = `${dEq.id}:${anchors.dest.side}`;
    const dBucket = sideBuckets.get(dKey) || [];
    dBucket.push({
      connId: conn.id,
      role: 'dest',
      otherX: dTarget.x,
      otherY: dTarget.y,
      side: anchors.dest.side,
      hasWaypoints,
      ...dMeta,
    });
    sideBuckets.set(dKey, dBucket);
  }

  const laneLookup = new Map<string, { idx: number; total: number }>();
  sideBuckets.forEach(members => {
    if (members.length <= 1) return;
    const side = members[0].side;
    const isHorizBorder = side === 'top' || side === 'bottom';
    members.sort((a, b) => {
      if (a.hasWaypoints && b.hasWaypoints) {
        if (a.dirSign !== b.dirSign) return a.dirSign - b.dirSign;
        if (a.dirSign !== 0) {
          const distDiff = a.runDist - b.runDist;
          if (Math.abs(distDiff) > 0.25) {
            return a.dirSign < 0 ? distDiff : -distDiff;
          }
        }
        const fbDiff = a.fallbackCoord - b.fallbackCoord;
        if (Math.abs(fbDiff) > 0.25) return fbDiff;
      }
      const primaryDiff = isHorizBorder ? a.otherX - b.otherX : a.otherY - b.otherY;
      if (Math.abs(primaryDiff) > 0.25) return primaryDiff;
      return a.connId.localeCompare(b.connId);
    });
    members.forEach((m, idx) => {
      laneLookup.set(`${m.connId}:${m.role}`, { idx, total: members.length });
    });
  });

  const finalMap = new Map<string, { source: SmartAnchorResult; dest: SmartAnchorResult }>();
  for (const conn of connections) {
    const sEq = eqMap.get(conn.sourceEquipmentId);
    const dEq = eqMap.get(conn.destEquipmentId);
    if (!sEq || !dEq) continue;
    const sLane = laneLookup.get(`${conn.id}:source`);
    const dLane = laneLookup.get(`${conn.id}:dest`);
    finalMap.set(
      conn.id,
      getSmartConnectionAnchors(sEq, dEq, conn, compactMode, {
        srcLaneIndex: sLane?.idx ?? 0,
        srcLaneTotal: sLane?.total ?? 1,
        dstLaneIndex: dLane?.idx ?? 0,
        dstLaneTotal: dLane?.total ?? 1,
      })
    );
  }

  return finalMap;
}

class MinHeap {
  private items: { idx: number; f: number }[] = [];

  get size(): number {
    return this.items.length;
  }

  peekF(): number {
    return this.items.length > 0 ? this.items[0].f : Infinity;
  }

  push(idx: number, f: number): void {
    this.items.push({ idx, f });
    let i = this.items.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.items[p].f <= this.items[i].f) break;
      const tmp = this.items[p];
      this.items[p] = this.items[i];
      this.items[i] = tmp;
      i = p;
    }
  }

  pop(): number {
    const top = this.items[0].idx;
    const last = this.items.pop()!;
    if (this.items.length > 0) {
      this.items[0] = last;
      let i = 0;
      const n = this.items.length;
      while (true) {
        const l = i * 2 + 1;
        const r = l + 1;
        let smallest = i;
        if (l < n && this.items[l].f < this.items[smallest].f) smallest = l;
        if (r < n && this.items[r].f < this.items[smallest].f) smallest = r;
        if (smallest === i) break;
        const tmp = this.items[i];
        this.items[i] = this.items[smallest];
        this.items[smallest] = tmp;
        i = smallest;
      }
    }
    return top;
  }
}

function simplifyOrthogonalPoints(pts: Point2D[]): Point2D[] {
  if (pts.length <= 2) return pts;
  const deduped: Point2D[] = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const prev = deduped[deduped.length - 1];
    if (Math.hypot(pts[i].x - prev.x, pts[i].y - prev.y) > 0.04) {
      deduped.push(pts[i]);
    }
  }
  if (deduped.length <= 2) return deduped;

  const out: Point2D[] = [deduped[0]];
  for (let i = 1; i < deduped.length - 1; i++) {
    const a = out[out.length - 1];
    const b = deduped[i];
    const c = deduped[i + 1];
    const sameX = Math.abs(a.x - b.x) < 0.05 && Math.abs(b.x - c.x) < 0.05;
    const sameY = Math.abs(a.y - b.y) < 0.05 && Math.abs(b.y - c.y) < 0.05;
    if (sameX || sameY) continue;
    out.push(b);
  }
  out.push(deduped[deduped.length - 1]);
  return out;
}

function orthogonalizeSequence(pts: Point2D[], preferFirstHorizontal = false): Point2D[] {
  if (pts.length <= 1) return pts;
  const res: Point2D[] = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const prev = res[res.length - 1];
    const curr = pts[i];
    const dx = Math.abs(curr.x - prev.x);
    const dy = Math.abs(curr.y - prev.y);
    if (dx > 0.25 && dy > 0.25) {
      if (preferFirstHorizontal) {
        res.push({ x: curr.x, y: prev.y });
      } else {
        res.push({ x: prev.x, y: curr.y });
      }
    }
    res.push(curr);
  }
  return simplifyOrthogonalPoints(res);
}

function countSegmentOverlapWithUsed(
  a: Point2D,
  b: Point2D,
  hUsed?: Uint16Array,
  vUsed?: Uint16Array
): number {
  if (!hUsed || !vUsed) return 0;
  const c1 = toGridX(a.x);
  const r1 = toGridY(a.y);
  const c2 = toGridX(b.x);
  const r2 = toGridY(b.y);
  let hits = 0;
  if (Math.abs(a.y - b.y) <= Math.abs(a.x - b.x)) {
    const step = c2 >= c1 ? 1 : -1;
    for (let c = c1; ; c += step) {
      if (hUsed[r1 * GRID_COLS + c] > 0) hits += 1;
      if (c === c2) break;
    }
  } else {
    const step = r2 >= r1 ? 1 : -1;
    for (let r = r1; ; r += step) {
      if (vUsed[r * GRID_COLS + c1] > 0) hits += 1;
      if (r === r2) break;
    }
  }
  return hits;
}

/**
 * Collapses redundant intermediate Z-jogs when a cleaner 1-elbow corner does not cross
 * any obstacle, avoidance zone, or push a parallel cable onto an occupied lane.
 */
function pruneUnnecessaryJogs(
  pts: Point2D[],
  innerObstacles: StageRect[],
  avoidRects: StageRect[],
  hUsed?: Uint16Array,
  vUsed?: Uint16Array
): Point2D[] {
  let current = simplifyOrthogonalPoints(pts);
  let changed = true;
  let guard = 0;

  while (changed && current.length >= 5 && guard < 8) {
    changed = false;
    guard += 1;
    // Keep current[0]->current[1] and current[len-2]->current[len-1] port stubs intact;
    // only collapse interior jogs (i >= 2 and i < current.length - 3)
    for (let i = 2; i < current.length - 3; i++) {
      const p0 = current[i - 1];
      const p3 = current[i + 2];
      const oldOverlap =
        countSegmentOverlapWithUsed(p0, current[i], hUsed, vUsed) +
        countSegmentOverlapWithUsed(current[i], current[i + 1], hUsed, vUsed) +
        countSegmentOverlapWithUsed(current[i + 1], p3, hUsed, vUsed);

      const candidates: Point2D[] = [
        { x: p0.x, y: p3.y },
        { x: p3.x, y: p0.y },
      ];
      for (const elbow of candidates) {
        const s1Clear =
          !innerObstacles.some(r => segmentIntersectsRect(p0, elbow, r)) &&
          !avoidRects.some(r => segmentIntersectsRect(p0, elbow, r));
        const s2Clear =
          !innerObstacles.some(r => segmentIntersectsRect(elbow, p3, r)) &&
          !avoidRects.some(r => segmentIntersectsRect(elbow, p3, r));
        if (s1Clear && s2Clear) {
          const newOverlap =
            countSegmentOverlapWithUsed(p0, elbow, hUsed, vUsed) +
            countSegmentOverlapWithUsed(elbow, p3, hUsed, vUsed);
          if (newOverlap > oldOverlap) continue;

          const oldLen =
            Math.hypot(current[i].x - p0.x, current[i].y - p0.y) +
            Math.hypot(current[i + 1].x - current[i].x, current[i + 1].y - current[i].y) +
            Math.hypot(p3.x - current[i + 1].x, p3.y - current[i + 1].y);
          const newLen =
            Math.hypot(elbow.x - p0.x, elbow.y - p0.y) +
            Math.hypot(p3.x - elbow.x, p3.y - elbow.y);
          if (newLen <= oldLen + 0.3) {
            current = simplifyOrthogonalPoints([
              ...current.slice(0, i),
              elbow,
              ...current.slice(i + 2),
            ]);
            changed = true;
            break;
          }
        }
      }
      if (changed) break;
    }
  }
  return current;
}

interface AStarWeights {
  bend: number;
  overlap: number;
  crossing: number;
  near: number;
  avoid: number;
  corridorFactor: number;
  parallelBonus: number;
  peripheralAvoid?: number;
}

/**
 * Backward-compatible wrapper returning updated connections directly.
 */
export function organizeCableRoutes(
  equipments: EquipmentItem[],
  connections: ConnectionItem[],
  compactMode = false,
  targetIds?: Set<string>,
  options?: OrganizeCableOptions
): ConnectionItem[] {
  return organizeCableRoutesWithReport(
    equipments,
    connections,
    compactMode,
    targetIds,
    options
  ).connections;
}

/**
 * Computes practical, short, obstacle-free orthogonal routes with bounded anti-detour
 * crossing penalties, circulation avoidance, manual-route preservation, and diagnostics.
 */
export function organizeCableRoutesWithReport(
  equipments: EquipmentItem[],
  connections: ConnectionItem[],
  compactMode = false,
  targetIds?: Set<string>,
  options: OrganizeCableOptions = {}
): OrganizeCableRoutesResult {
  const preserveManual = options.preserveManual !== false;
  const routeAreas = options.routeAreas || [];

  const positioned = equipments.filter(e => e.positioned !== false);
  const eqMap = new Map(positioned.map(e => [e.id, e]));

  // Strict inner bounds vs soft comfort clearance bounds
  const innerRects = new Map<string, StageRect>();
  const comfortRects = new Map<string, StageRect>();
  const musicianRects: { eqId: string; rect: StageRect }[] = [];

  for (const eq of positioned) {
    innerRects.set(eq.id, estimateEquipmentRect(eq, compactMode, 0.7));
    comfortRects.set(eq.id, estimateEquipmentRect(eq, compactMode, 1.8));
    if (isMusicianEquipment(eq)) {
      const mRect = estimateEquipmentRect(eq, compactMode, 3.8);
      musicianRects.push({ eqId: eq.id, rect: mRect });
    }
  }

  const userAvoidRects: StageRect[] = routeAreas
    .filter(a => a.kind === 'avoid')
    .map(a => ({
      left: clamp(a.x, 0, 100),
      top: clamp(a.y, 0, 100),
      right: clamp(a.x + a.width, 0, 100),
      bottom: clamp(a.y + a.height, 0, 100),
    }));

  const userCorridorRects: StageRect[] = routeAreas
    .filter(a => a.kind === 'corridor')
    .map(a => ({
      left: clamp(a.x, 0, 100),
      top: clamp(a.y, 0, 100),
      right: clamp(a.x + a.width, 0, 100),
      bottom: clamp(a.y + a.height, 0, 100),
    }));

  // Grid occupancy layers shared across all connections
  const cellHardBlocked = new Uint8Array(GRID_ROWS * GRID_COLS);
  const cellNearObstacle = new Uint8Array(GRID_ROWS * GRID_COLS);
  const cellAvoidZone = new Uint8Array(GRID_ROWS * GRID_COLS);
  const cellCorridorZone = new Uint8Array(GRID_ROWS * GRID_COLS);

  for (let r = 0; r < GRID_ROWS; r++) {
    const y = fromGridY(r);
    for (let c = 0; c < GRID_COLS; c++) {
      const x = fromGridX(c);
      const p = { x, y };
      const idx = r * GRID_COLS + c;

      for (const rect of innerRects.values()) {
        if (pointInsideRect(p, rect)) {
          cellHardBlocked[idx] = 1;
          break;
        }
      }
      if (!cellHardBlocked[idx]) {
        for (const rect of comfortRects.values()) {
          if (pointInsideRect(p, rect)) {
            cellNearObstacle[idx] = 1;
            break;
          }
        }
      }
      for (const mr of musicianRects) {
        if (pointInsideRect(p, mr.rect)) {
          cellAvoidZone[idx] = 1;
          break;
        }
      }
      if (!cellAvoidZone[idx]) {
        for (const ar of userAvoidRects) {
          if (pointInsideRect(p, ar)) {
            cellAvoidZone[idx] = 1;
            break;
          }
        }
      }
      for (const cr of userCorridorRects) {
        if (pointInsideRect(p, cr)) {
          cellCorridorZone[idx] = 1;
          break;
        }
      }
    }
  }

  const hUsed = new Uint16Array(GRID_ROWS * GRID_COLS);
  const vUsed = new Uint16Array(GRID_ROWS * GRID_COLS);

  const shouldRouteConnection = (conn: ConnectionItem): boolean => {
    if (targetIds && targetIds.size > 0) {
      return targetIds.has(conn.id);
    }
    if (preserveManual && conn.routeMode === 'manual') {
      return false;
    }
    return true;
  };

  let preservedManualCount = 0;
  const unpositionedConnectionIds: string[] = [];

  // Compute smart anchors for connections that stay fixed (manual or out-of-target)
  const effectiveForAnchors = connections.map(conn =>
    shouldRouteConnection(conn) ? { ...conn, routeMode: 'auto' as const, waypoints: undefined } : conn
  );
  const baselineAnchorMap = buildConnectionAnchorMap(effectiveForAnchors, eqMap, compactMode);

  // Seed already-preserved trajectories (manual routes or non-targeted cables) on grid
  for (const conn of connections) {
    const sEq = eqMap.get(conn.sourceEquipmentId);
    const dEq = eqMap.get(conn.destEquipmentId);
    if (!sEq || !dEq) {
      unpositionedConnectionIds.push(conn.id);
      continue;
    }
    if (!shouldRouteConnection(conn)) {
      if (conn.routeMode === 'manual') preservedManualCount += 1;
      if (conn.waypoints && conn.waypoints.length > 0) {
        const anchors = baselineAnchorMap.get(conn.id)!;
        markPolylineOnGrid([anchors.source.point, ...conn.waypoints, anchors.dest.point], hUsed, vUsed);
      }
    }
  }

  // Sort automatic cables: shortest direct span first so close pairs get clean inner lanes
  const routable = connections
    .map((conn, idx) => {
      const sEq = eqMap.get(conn.sourceEquipmentId);
      const dEq = eqMap.get(conn.destEquipmentId);
      if (!sEq || !dEq || !shouldRouteConnection(conn)) {
        return { conn, idx, dist: Infinity, routable: false };
      }
      return {
        conn,
        idx,
        dist: Math.hypot(dEq.x - sEq.x, dEq.y - sEq.y),
        routable: true,
      };
    })
    .sort((a, b) => a.dist - b.dist || a.idx - b.idx);

  const routedWaypoints = new Map<string, CableWaypoint[]>();
  const routedChosenSides = new Map<string, { sSide: CardBorderSide; dSide: CardBorderSide }>();
  const compromisedConnectionIds: string[] = [];
  const avoidedAreaViolationIds: string[] = [];

  for (const item of routable) {
    if (!item.routable) continue;
    const { conn } = item;
    const sEq = eqMap.get(conn.sourceEquipmentId)!;
    const dEq = eqMap.get(conn.destEquipmentId)!;

    const preferPeripheral = shouldPreferPeripheral(conn, sEq, dEq);

    const startCandidates = buildEndpointCandidates(
      sEq,
      dEq,
      preferPeripheral,
      compactMode,
      innerRects,
      cellHardBlocked,
      cellNearObstacle,
      cellAvoidZone,
      hUsed,
      vUsed
    );
    const goalCandidates = buildEndpointCandidates(
      dEq,
      sEq,
      preferPeripheral,
      compactMode,
      innerRects,
      cellHardBlocked,
      cellNearObstacle,
      cellAvoidZone,
      hUsed,
      vUsed
    );

    // Obstacle boxes: full inner rects for intermediate items, core body for endpoint items
    const intermediateInnerRects: StageRect[] = [];
    innerRects.forEach((r, eqId) => {
      if (eqId !== sEq.id && eqId !== dEq.id) intermediateInnerRects.push(r);
    });
    const allPolishingObstacles: StageRect[] = [
      ...intermediateInnerRects,
      estimateEquipmentRect(sEq, compactMode, -0.6),
      estimateEquipmentRect(dEq, compactMode, -0.6),
    ];
    const endpointAvoidRects: StageRect[] = [
      ...userAvoidRects,
      ...musicianRects
        .filter(m => m.eqId !== sEq.id && m.eqId !== dEq.id)
        .map(m => m.rect),
    ];

    const polishingAvoidRects: StageRect[] = preferPeripheral
      ? [...endpointAvoidRects, STAGE_CENTRAL_BOUNDS]
      : endpointAvoidRects;

    const evaluateCandidate = (
      res: MultiAStarResult,
      usedCheck?: { hUsed: Uint16Array; vUsed: Uint16Array }
    ) => {
      const pts = assembleAndPolishPolyline(
        res.startCand.anchor,
        res.goalCand.anchor,
        res.startCand.normal,
        res.goalCand.normal,
        res.gridPts,
        allPolishingObstacles,
        polishingAvoidRects,
        usedCheck?.hUsed,
        usedCheck?.vUsed
      );
      const length = measurePolylineLength(pts);
      const bends = countPolylineBends(pts);
      const innerPts = pts.length >= 4 ? pts.slice(1, -1) : pts;
      const obstacleRects = pts.length >= 4 ? allPolishingObstacles : intermediateInnerRects;
      let obstacleHits = 0;
      for (let i = 0; i < innerPts.length - 1; i++) {
        for (const r of obstacleRects) {
          if (segmentIntersectsRect(innerPts[i], innerPts[i + 1], r)) {
            obstacleHits += 1;
          }
        }
      }
      let avoidHits = 0;
      for (let i = 0; i < innerPts.length - 1; i++) {
        for (const ar of endpointAvoidRects) {
          if (segmentIntersectsRect(innerPts[i], innerPts[i + 1], ar)) {
            avoidHits += 1;
          }
        }
      }
      return {
        pts,
        sSide: res.startCand.side,
        dSide: res.goalCand.side,
        length,
        bends,
        obstacleHits,
        avoidHits,
      };
    };

    // Candidate 1: Practical short baseline around obstacles (evaluates all 4 sides at each endpoint)
    const shortWeights: AStarWeights = {
      bend: 1.8,
      overlap: 2.0,
      crossing: 1.5,
      near: 1.5,
      avoid: 38,
      corridorFactor: 0.7,
      parallelBonus: 0,
      peripheralAvoid: preferPeripheral ? 3.6 : 0,
    };
    const shortRes = runOrthogonalAStarMulti(
      startCandidates,
      goalCandidates,
      cellHardBlocked,
      cellNearObstacle,
      cellAvoidZone,
      cellCorridorZone,
      hUsed,
      vUsed,
      shortWeights,
      preferPeripheral
    );
    const shortEval = evaluateCandidate(shortRes);

    // Candidate 2: Visually separated route with parallel bundling & crossing avoidance
    const cleanWeights: AStarWeights = {
      bend: 2.2,
      overlap: 14.0,
      crossing: 7.0,
      near: 2.5,
      avoid: 42,
      corridorFactor: 0.65,
      parallelBonus: 0.22,
      peripheralAvoid: preferPeripheral ? 3.8 : 0,
    };
    const cleanRes = runOrthogonalAStarMulti(
      startCandidates,
      goalCandidates,
      cellHardBlocked,
      cellNearObstacle,
      cellAvoidZone,
      cellCorridorZone,
      hUsed,
      vUsed,
      cleanWeights,
      preferPeripheral
    );
    const cleanEval = evaluateCandidate(cleanRes, { hUsed, vUsed });

    // Priority hierarchy enforcement:
    // 1) Never choose a candidate that hits more obstacles;
    // 2) Do not allow crossing avoidance to inflate path length > 1.28x (or +12%) above short baseline
    const maxDetourLen = Math.max(shortEval.length * 1.28, shortEval.length + 12);

    let chosen = cleanEval;
    if (
      cleanEval.obstacleHits > shortEval.obstacleHits ||
      cleanEval.avoidHits > shortEval.avoidHits
    ) {
      chosen = shortEval;
    } else if (cleanEval.length > maxDetourLen) {
      const balancedWeights: AStarWeights = {
        bend: 2.0,
        overlap: 7.5,
        crossing: 3.2,
        near: 2.0,
        avoid: 40,
        corridorFactor: 0.68,
        parallelBonus: 0.18,
        peripheralAvoid: preferPeripheral ? 3.7 : 0,
      };
      const balancedRes = runOrthogonalAStarMulti(
        startCandidates,
        goalCandidates,
        cellHardBlocked,
        cellNearObstacle,
        cellAvoidZone,
        cellCorridorZone,
        hUsed,
        vUsed,
        balancedWeights,
        preferPeripheral
      );
      const balancedEval = evaluateCandidate(balancedRes, { hUsed, vUsed });
      if (
        balancedEval.obstacleHits <= shortEval.obstacleHits &&
        balancedEval.avoidHits <= shortEval.avoidHits &&
        balancedEval.length <= maxDetourLen
      ) {
        chosen = balancedEval;
      } else {
        chosen = shortEval;
      }
    }

    if (chosen.obstacleHits > 0) {
      compromisedConnectionIds.push(conn.id);
    }
    if (chosen.avoidHits > 0) {
      avoidedAreaViolationIds.push(conn.id);
    }

    markPolylineOnGrid(chosen.pts, hUsed, vUsed);

    const inner = chosen.pts.slice(1, -1).map(p => ({
      x: +p.x.toFixed(2),
      y: +p.y.toFixed(2),
    }));

    routedWaypoints.set(conn.id, inner);
    routedChosenSides.set(conn.id, { sSide: chosen.sSide, dSide: chosen.dSide });
  }

  let routedCount = 0;
  let updatedConnections = connections.map(conn => {
    const wp = routedWaypoints.get(conn.id);
    if (!wp) return conn;
    routedCount += 1;
    return {
      ...conn,
      waypoints: wp,
      routeMode: 'auto' as const,
    };
  });

  // Post-routing pass: distribute shared border anchors in non-crossing waterfall order
  // and keep every routed connection's first/last stub strictly orthogonal to its border.
  for (let pass = 0; pass < 2; pass++) {
    const passAnchorMap = buildConnectionAnchorMap(updatedConnections, eqMap, compactMode);
    updatedConnections = updatedConnections.map(conn => {
      const chosenSides = routedChosenSides.get(conn.id);
      if (!chosenSides) return conn;
      const anchors = passAnchorMap.get(conn.id);
      if (!anchors) return conn;
      const sEq = eqMap.get(conn.sourceEquipmentId);
      const dEq = eqMap.get(conn.destEquipmentId);
      if (!sEq || !dEq) return conn;

      const alignedWp = alignRoutedStubsToAnchors(
        conn.waypoints || [],
        anchors.source,
        anchors.dest,
        sEq,
        dEq,
        compactMode
      );
      return {
        ...conn,
        waypoints: alignedWp,
      };
    });
  }

  return {
    connections: updatedConnections,
    report: {
      totalConnections: connections.length,
      routedCount,
      preservedManualCount,
      compromisedConnectionIds,
      avoidedAreaViolationIds,
      unpositionedConnectionIds,
    },
  };
}

const ALL_BORDER_SIDES: CardBorderSide[] = ['top', 'right', 'bottom', 'left'];

interface EndpointCellCandidate {
  side: CardBorderSide;
  anchor: Point2D;
  normal: Point2D;
  col: number;
  row: number;
  exitDir: 0 | 1; // 0 = horizontal ('left' | 'right'), 1 = vertical ('top' | 'bottom')
  biasCost: number;
}

function computeSideBiasCost(
  eq: EquipmentItem,
  otherEq: EquipmentItem,
  side: CardBorderSide,
  preferPeripheral: boolean
): number {
  if (!preferPeripheral) return 0;

  // Keep the established soft penalties only for peripheral equipment.
  // A general directional bias can push opposite-wing connections into
  // unnecessarily long perimeter loops (for example DI Amp -> P.A.).
  let bias = 0;
  if (eq.y < 35 && side === 'bottom') bias += 2.6;
  if (eq.x < 33 && otherEq.x > eq.x + 14 && side === 'right') bias += 2.2;
  if (eq.x > 67 && otherEq.x < eq.x - 14 && side === 'left') bias += 2.2;
  return bias;
}

function buildEndpointCandidates(
  eq: EquipmentItem,
  otherEq: EquipmentItem,
  preferPeripheral: boolean,
  compactMode: boolean,
  innerRects: Map<string, StageRect>,
  blocked: Uint8Array,
  nearObstacle: Uint8Array,
  avoidZone: Uint8Array,
  hUsed: Uint16Array,
  vUsed: Uint16Array
): EndpointCellCandidate[] {
  const otherRects = [...innerRects.entries()]
    .filter(([id]) => id !== eq.id)
    .map(([, r]) => r);
  const { halfW, halfH } = getEquipmentCardHalfSize(eq, compactMode);

  const validCandidates: EndpointCellCandidate[] = [];
  const fallbackCandidates: EndpointCellCandidate[] = [];
  const seenKeys = new Set<string>();

  // Offer center + parallel lane offsets along each border so bundled cables exit cleanly side-by-side
  const laneFractions = [0, -0.34, 0.34, -0.62, 0.62];

  for (const side of ALL_BORDER_SIDES) {
    const isHorizBorder = side === 'top' || side === 'bottom';
    const exitDir: 0 | 1 = isHorizBorder ? 1 : 0;
    const span = isHorizBorder ? halfW : halfH;
    const sideBias = computeSideBiasCost(eq, otherEq, side, preferPeripheral);

    for (let fIdx = 0; fIdx < laneFractions.length; fIdx++) {
      const frac = laneFractions[fIdx];
      const baseRes = getSmartAnchorForSide(eq, side, compactMode, 0, 1);
      const tangentOffset = frac * span * 0.68;
      const rawAnchor: Point2D = isHorizBorder
        ? {
            x: clamp(+(baseRes.point.x + tangentOffset).toFixed(2), 1.5, 98.5),
            y: baseRes.point.y,
          }
        : {
            x: baseRes.point.x,
            y: clamp(+(baseRes.point.y + tangentOffset).toFixed(2), 1.5, 98.5),
          };
      const norm = baseRes.normal;

      const exitRes = findCleanPortExit(eq, rawAnchor, norm, otherRects, blocked);
      const exitPt = exitRes.pt;
      const cell = findNearestPassableCell(toGridX(exitPt.x), toGridY(exitPt.y), blocked);
      const key = `${side}:${cell.col},${cell.row}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);

      // Align anchor tangent to exact grid coordinate within the border span so port exit stays 100% straight
      const anchor: Point2D = isHorizBorder
        ? {
            x: clamp(fromGridX(cell.col), eq.x - span * 0.68, eq.x + span * 0.68),
            y: baseRes.point.y,
          }
        : {
            x: baseRes.point.x,
            y: clamp(fromGridY(cell.row), eq.y - span * 0.68, eq.y + span * 0.68),
          };

      const cellPt = { x: fromGridX(cell.col), y: fromGridY(cell.row) };
      const cellIdx = cell.row * GRID_COLS + cell.col;
      const hitsOtherRect =
        !exitRes.directClear ||
        otherRects.some(
          r => pointInsideRect(exitPt, r) || segmentIntersectsRect(anchor, cellPt, r)
        );
      const usedPenalty =
        exitDir === 0 ? hUsed[cellIdx] * 1.4 : vUsed[cellIdx] * 1.4;
      const envPenalty =
        (nearObstacle[cellIdx] ? 1.2 : 0) +
        (avoidZone[cellIdx] ? 6.0 : 0) +
        (fIdx === 0 ? 0 : 0.12) +
        (hitsOtherRect ? 24 : 0);

      const cand: EndpointCellCandidate = {
        side,
        anchor,
        normal: norm,
        col: cell.col,
        row: cell.row,
        exitDir,
        biasCost: sideBias + usedPenalty + envPenalty,
      };

      if (!blocked[cellIdx] && !hitsOtherRect) {
        validCandidates.push(cand);
      } else {
        fallbackCandidates.push(cand);
      }
    }
  }

  return validCandidates.length > 0 ? validCandidates : fallbackCandidates;
}

function alignRoutedStubsToAnchors(
  waypoints: CableWaypoint[],
  sAnchorRes: SmartAnchorResult,
  dAnchorRes: SmartAnchorResult,
  sEq: EquipmentItem,
  dEq: EquipmentItem,
  compactMode: boolean
): CableWaypoint[] {
  const sA = sAnchorRes.point;
  const dA = dAnchorRes.point;
  const sVert = sAnchorRes.side === 'top' || sAnchorRes.side === 'bottom';
  const dVert = dAnchorRes.side === 'top' || dAnchorRes.side === 'bottom';

  if (waypoints.length === 0) {
    if (sVert && dVert && Math.abs(sA.x - dA.x) > 0.35) {
      const midY = +((sA.y + dA.y) / 2).toFixed(2);
      return [
        { x: sA.x, y: midY },
        { x: dA.x, y: midY },
      ];
    }
    if (!sVert && !dVert && Math.abs(sA.y - dA.y) > 0.35) {
      const midX = +((sA.x + dA.x) / 2).toFixed(2);
      return [
        { x: midX, y: sA.y },
        { x: midX, y: dA.y },
      ];
    }
    if (sVert && !dVert) return [{ x: sA.x, y: dA.y }];
    if (!sVert && dVert) return [{ x: dA.x, y: sA.y }];
    return [];
  }

  let next: Point2D[];
  if (waypoints.length === 1) {
    const p = waypoints[0];
    if (sVert && !dVert) {
      next = [{ x: sA.x, y: dA.y }];
    } else if (!sVert && dVert) {
      next = [{ x: dA.x, y: sA.y }];
    } else if (sVert && dVert) {
      next = Math.abs(sA.x - dA.x) > 0.35 ? [{ x: sA.x, y: p.y }, { x: dA.x, y: p.y }] : [{ x: sA.x, y: p.y }];
    } else {
      next = Math.abs(sA.y - dA.y) > 0.35 ? [{ x: p.x, y: sA.y }, { x: p.x, y: dA.y }] : [{ x: p.x, y: sA.y }];
    }
  } else {
    const wp0 = waypoints[0];
    const wpLast = waypoints[waypoints.length - 1];
    const sExitCorner: Point2D = sVert ? { x: sA.x, y: wp0.y } : { x: wp0.x, y: sA.y };
    const dEntryCorner: Point2D = dVert ? { x: dA.x, y: wpLast.y } : { x: wpLast.x, y: dA.y };
    const fullOrtho = simplifyOrthogonalPoints([
      sA,
      sExitCorner,
      ...waypoints,
      dEntryCorner,
      dA,
    ]);
    next = fullOrtho.slice(1, -1);
  }

  if (next.length > 0 && chooseSmartBorderSide(sEq, next[0], compactMode) !== sAnchorRes.side) {
    const pushOut = 2.0;
    const pushed = {
      x: clamp(+(sA.x + sAnchorRes.normal.x * pushOut).toFixed(2), 1.5, 98.5),
      y: clamp(+(sA.y + sAnchorRes.normal.y * pushOut).toFixed(2), 1.5, 98.5),
    };
    const joinCorner: Point2D = sVert
      ? { x: pushed.x, y: next[0].y }
      : { x: next[0].x, y: pushed.y };
    next = simplifyOrthogonalPoints([sA, pushed, joinCorner, ...next, dA]).slice(1, -1);
  }
  const lastIdx = next.length - 1;
  if (lastIdx >= 0 && chooseSmartBorderSide(dEq, next[lastIdx], compactMode) !== dAnchorRes.side) {
    const pushOut = 2.0;
    const pushed = {
      x: clamp(+(dA.x + dAnchorRes.normal.x * pushOut).toFixed(2), 1.5, 98.5),
      y: clamp(+(dA.y + dAnchorRes.normal.y * pushOut).toFixed(2), 1.5, 98.5),
    };
    const joinCorner: Point2D = dVert
      ? { x: pushed.x, y: next[lastIdx].y }
      : { x: next[lastIdx].x, y: pushed.y };
    next = simplifyOrthogonalPoints([sA, ...next, joinCorner, pushed, dA]).slice(1, -1);
  }

  return next.map(p => ({ x: +p.x.toFixed(2), y: +p.y.toFixed(2) }));
}

function findCleanPortExit(
  _eq: EquipmentItem,
  anchor: Point2D,
  norm: Point2D,
  otherRects: StageRect[],
  blocked: Uint8Array
): { pt: Point2D; directClear: boolean } {
  const baseSteps = [1.5, 2.5, 3.75, 5.0];
  for (const dist of baseSteps) {
    const cand = {
      x: clamp(anchor.x + norm.x * dist, GRID_MIN_X, GRID_MAX_X),
      y: clamp(anchor.y + norm.y * dist, GRID_MIN_Y, GRID_MAX_Y),
    };
    const col = toGridX(cand.x);
    const row = toGridY(cand.y);
    if (
      !blocked[row * GRID_COLS + col] &&
      !otherRects.some(r => pointInsideRect(cand, r) || segmentIntersectsRect(anchor, cand, r))
    ) {
      return { pt: cand, directClear: true };
    }
  }

  const perp = { x: -norm.y, y: norm.x };
  for (const side of [3.5, -3.5, 6.0, -6.0, 8.5, -8.5]) {
    const cand = {
      x: clamp(anchor.x + norm.x * 2.8 + perp.x * side, GRID_MIN_X, GRID_MAX_X),
      y: clamp(anchor.y + norm.y * 2.8 + perp.y * side, GRID_MIN_Y, GRID_MAX_Y),
    };
    const col = toGridX(cand.x);
    const row = toGridY(cand.y);
    if (!blocked[row * GRID_COLS + col] && !otherRects.some(r => pointInsideRect(cand, r))) {
      return { pt: cand, directClear: false };
    }
  }

  return {
    pt: {
      x: clamp(anchor.x + norm.x * 2.8, GRID_MIN_X, GRID_MAX_X),
      y: clamp(anchor.y + norm.y * 2.8, GRID_MIN_Y, GRID_MAX_Y),
    },
    directClear: false,
  };
}

function assembleAndPolishPolyline(
  sAnchor: Point2D,
  dAnchor: Point2D,
  sNorm: Point2D,
  dNorm: Point2D,
  gridPts: Point2D[],
  intermediateInnerRects: StageRect[],
  avoidRects: StageRect[],
  hUsed?: Uint16Array,
  vUsed?: Uint16Array
): Point2D[] {
  const sFirstCorner: Point2D =
    Math.abs(sNorm.y) >= Math.abs(sNorm.x)
      ? { x: sAnchor.x, y: gridPts[0].y }
      : { x: gridPts[0].x, y: sAnchor.y };
  const dLastCorner: Point2D =
    Math.abs(dNorm.y) >= Math.abs(dNorm.x)
      ? { x: dAnchor.x, y: gridPts[gridPts.length - 1].y }
      : { x: gridPts[gridPts.length - 1].x, y: dAnchor.y };

  const ortho = orthogonalizeSequence([
    sAnchor,
    sFirstCorner,
    ...gridPts,
    dLastCorner,
    dAnchor,
  ]);
  return pruneUnnecessaryJogs(ortho, intermediateInnerRects, avoidRects, hUsed, vUsed);
}

function findNearestPassableCell(
  col: number,
  row: number,
  blocked: Uint8Array
): { col: number; row: number } {
  if (!blocked[row * GRID_COLS + col]) return { col, row };
  for (let radius = 1; radius <= 12; radius++) {
    for (let dr = -radius; dr <= radius; dr++) {
      for (let dc = -radius; dc <= radius; dc++) {
        if (Math.abs(dr) !== radius && Math.abs(dc) !== radius) continue;
        const nr = row + dr;
        const nc = col + dc;
        if (nr < 0 || nr >= GRID_ROWS || nc < 0 || nc >= GRID_COLS) continue;
        if (!blocked[nr * GRID_COLS + nc]) {
          return { col: nc, row: nr };
        }
      }
    }
  }
  return { col, row };
}

function markPolylineOnGrid(
  pts: Point2D[],
  hUsed: Uint16Array,
  vUsed: Uint16Array
): void {
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const c1 = toGridX(a.x);
    const r1 = toGridY(a.y);
    const c2 = toGridX(b.x);
    const r2 = toGridY(b.y);
    if (Math.abs(a.y - b.y) <= Math.abs(a.x - b.x)) {
      const step = c2 >= c1 ? 1 : -1;
      for (let c = c1; ; c += step) {
        hUsed[r1 * GRID_COLS + c] += 1;
        if (c === c2) break;
      }
    } else {
      const step = r2 >= r1 ? 1 : -1;
      for (let r = r1; ; r += step) {
        vUsed[r * GRID_COLS + c1] += 1;
        if (r === r2) break;
      }
    }
  }
}

interface MultiAStarResult {
  startCand: EndpointCellCandidate;
  goalCand: EndpointCellCandidate;
  gridPts: Point2D[];
}

function runOrthogonalAStarMulti(
  starts: EndpointCellCandidate[],
  goals: EndpointCellCandidate[],
  blocked: Uint8Array,
  nearObstacle: Uint8Array,
  avoidZone: Uint8Array,
  corridorZone: Uint8Array,
  hUsed: Uint16Array,
  vUsed: Uint16Array,
  weights: AStarWeights,
  preferPeripheral = false
): MultiAStarResult {
  const goalMap = new Map<number, EndpointCellCandidate[]>();
  for (const g of goals) {
    const cellIdx = g.row * GRID_COLS + g.col;
    const arr = goalMap.get(cellIdx) || [];
    arr.push(g);
    goalMap.set(cellIdx, arr);
  }

  const minManhattanToGoals = (col: number, row: number): number => {
    let best = Infinity;
    for (let i = 0; i < goals.length; i++) {
      const d = Math.abs(goals[i].col - col) + Math.abs(goals[i].row - row);
      if (d < best) best = d;
    }
    return best;
  };

  const totalStates = GRID_ROWS * GRID_COLS * 2;
  const gScore = new Float64Array(totalStates);
  gScore.fill(Infinity);
  const parent = new Int32Array(totalStates);
  parent.fill(-1);
  const startIdxOf = new Int32Array(totalStates);
  startIdxOf.fill(-1);
  const closed = new Uint8Array(totalStates);

  const heap = new MinHeap();
  // Heuristic factor 0.48 stays strictly admissible beneath min step cost (0.55)
  const H_FACTOR = 0.48;

  for (let sIdxPos = 0; sIdxPos < starts.length; sIdxPos++) {
    const sc = starts[sIdxPos];
    const h0 = minManhattanToGoals(sc.col, sc.row) * H_FACTOR;
    for (let d = 0; d < 2; d++) {
      const initG = sc.biasCost + (d === sc.exitDir ? 0 : weights.bend);
      const st = (sc.row * GRID_COLS + sc.col) * 2 + d;
      if (initG < gScore[st]) {
        gScore[st] = initG;
        startIdxOf[st] = sIdxPos;
        heap.push(st, initG + h0);
      }
    }
  }

  const dirs = [
    { dc: 1, dr: 0, dir: 0 },
    { dc: -1, dr: 0, dir: 0 },
    { dc: 0, dr: 1, dir: 1 },
    { dc: 0, dr: -1, dir: 1 },
  ];

  let bestState = -1;
  let bestGoal: EndpointCellCandidate | null = null;
  let bestTotalCost = Infinity;

  while (heap.size > 0) {
    if (bestTotalCost < Infinity && heap.peekF() >= bestTotalCost) {
      break;
    }

    const curState = heap.pop();
    if (closed[curState]) continue;
    closed[curState] = 1;

    const curG = gScore[curState];
    if (curG >= bestTotalCost) continue;

    const curDir = curState & 1;
    const cellIdx = curState >> 1;
    const r = Math.floor(cellIdx / GRID_COLS);
    const c = cellIdx % GRID_COLS;

    const matchingGoals = goalMap.get(cellIdx);
    if (matchingGoals) {
      for (const gCand of matchingGoals) {
        const entryBend = curDir !== gCand.exitDir ? weights.bend : 0;
        const total = curG + gCand.biasCost + entryBend;
        if (total < bestTotalCost) {
          bestTotalCost = total;
          bestState = curState;
          bestGoal = gCand;
        }
      }
    }

    for (const d of dirs) {
      const nc = c + d.dc;
      const nr = r + d.dr;
      if (nc < 0 || nc >= GRID_COLS || nr < 0 || nr >= GRID_ROWS) continue;

      const nCell = nr * GRID_COLS + nc;
      const nState = nCell * 2 + d.dir;
      if (closed[nState]) continue;

      let stepCost = corridorZone[nCell] && !blocked[nCell] ? weights.corridorFactor : 1.0;

      if (curDir !== d.dir) {
        stepCost += weights.bend;
      }

      let isCentral = false;
      if (preferPeripheral) {
        const x = fromGridX(nc);
        const y = fromGridY(nr);
        isCentral =
          x > STAGE_CENTRAL_BOUNDS.left &&
          x < STAGE_CENTRAL_BOUNDS.right &&
          y > STAGE_CENTRAL_BOUNDS.top;
        if (isCentral) {
          const basePenalty = weights.peripheralAvoid ?? 3.5;
          const isInnerCore = x > 34 && x < 66 && y > 32 && y < 78;
          stepCost += isInnerCore ? basePenalty * 1.65 : basePenalty * 0.9;
        }
      }

      // Priority 1: Physical equipment obstacles (strict avoidance)
      if (blocked[nCell]) {
        stepCost += 12000;
      } else if (nearObstacle[nCell]) {
        stepCost += weights.near;
      }

      // Priority 2: Musician / stage circulation avoidance zones
      if (avoidZone[nCell]) {
        stepCost += weights.avoid;
      }

      // Priority 4 & 5: Collinear overlap penalty, crossing avoidance, and neat parallel bundling
      if (d.dir === 0) {
        if (hUsed[nCell] > 0) stepCost += weights.overlap * hUsed[nCell];
        if (vUsed[nCell] > 0) stepCost += weights.crossing * vUsed[nCell];
        if (
          weights.parallelBonus > 0 &&
          !isCentral &&
          hUsed[nCell] === 0 &&
          vUsed[nCell] === 0 &&
          !blocked[nCell] &&
          !nearObstacle[nCell] &&
          !avoidZone[nCell]
        ) {
          const adjUp = nr > 0 && hUsed[(nr - 1) * GRID_COLS + nc] > 0 ? 1 : 0;
          const adjDown = nr < GRID_ROWS - 1 && hUsed[(nr + 1) * GRID_COLS + nc] > 0 ? 1 : 0;
          const adjCount = adjUp + adjDown;
          if (adjCount === 1) {
            stepCost = Math.max(0.55, stepCost - weights.parallelBonus);
          } else if (adjCount === 2) {
            stepCost = Math.max(0.62, stepCost - weights.parallelBonus * 0.45);
          }
        }
      } else {
        if (vUsed[nCell] > 0) stepCost += weights.overlap * vUsed[nCell];
        if (hUsed[nCell] > 0) stepCost += weights.crossing * hUsed[nCell];
        if (
          weights.parallelBonus > 0 &&
          !isCentral &&
          vUsed[nCell] === 0 &&
          hUsed[nCell] === 0 &&
          !blocked[nCell] &&
          !nearObstacle[nCell] &&
          !avoidZone[nCell]
        ) {
          const adjLeft = nc > 0 && vUsed[nr * GRID_COLS + (nc - 1)] > 0 ? 1 : 0;
          const adjRight = nc < GRID_COLS - 1 && vUsed[nr * GRID_COLS + (nc + 1)] > 0 ? 1 : 0;
          const adjCount = adjLeft + adjRight;
          if (adjCount === 1) {
            stepCost = Math.max(0.55, stepCost - weights.parallelBonus);
          } else if (adjCount === 2) {
            stepCost = Math.max(0.62, stepCost - weights.parallelBonus * 0.45);
          }
        }
      }

      const nextG = curG + stepCost;
      if (nextG < gScore[nState]) {
        gScore[nState] = nextG;
        parent[nState] = curState;
        startIdxOf[nState] = startIdxOf[curState];
        const heuristic = minManhattanToGoals(nc, nr) * H_FACTOR;
        heap.push(nState, nextG + heuristic);
      }
    }
  }

  if (bestState === -1 || !bestGoal) {
    const s0 = starts[0];
    const g0 = goals[0];
    return {
      startCand: s0,
      goalCand: g0,
      gridPts: [
        { x: fromGridX(s0.col), y: fromGridY(s0.row) },
        { x: fromGridX(s0.col), y: fromGridY(g0.row) },
        { x: fromGridX(g0.col), y: fromGridY(g0.row) },
      ],
    };
  }

  const chosenStartIdx = Math.max(0, startIdxOf[bestState]);
  const startCand = starts[chosenStartIdx] || starts[0];

  const rawPoints: Point2D[] = [];
  let trace = bestState;
  while (trace !== -1) {
    const cellIdx = trace >> 1;
    const r = Math.floor(cellIdx / GRID_COLS);
    const c = cellIdx % GRID_COLS;
    rawPoints.push({ x: fromGridX(c), y: fromGridY(r) });
    trace = parent[trace];
  }
  rawPoints.reverse();
  return {
    startCand,
    goalCand: bestGoal,
    gridPts: simplifyOrthogonalPoints(rawPoints),
  };
}

interface SvgSegment {
  connId: string;
  p1: Point2D;
  p2: Point2D;
  isHoriz: boolean;
  isVert: boolean;
}

/**
 * Builds SVG path strings (in 1000x600 viewBox), bridge jump arcs at crossing intersections,
 * and smart unobstructed cable label anchor points for all active connections.
 */
export function buildRenderedRoutes(
  equipments: EquipmentItem[],
  connections: ConnectionItem[],
  compactMode = false
): Map<string, RenderedConnectionGeometry> {
  const positioned = equipments.filter(e => e.positioned !== false);
  const eqMap = new Map(positioned.map(e => [e.id, e]));
  const obstacleRectsSvg: StageRect[] = positioned.map(eq => {
    const r = estimateEquipmentRect(eq, compactMode, 2.2);
    return {
      left: r.left * 10,
      right: r.right * 10,
      top: r.top * 6,
      bottom: r.bottom * 6,
    };
  });

  const allHorizSegs: SvgSegment[] = [];
  const prelimData: {
    conn: ConnectionItem;
    idx: number;
    fullPct: Point2D[];
    svgPts: Point2D[];
    isPolyline: boolean;
  }[] = [];

  const anchorMap = buildConnectionAnchorMap(connections, eqMap, compactMode);

  connections.forEach((conn, idx) => {
    const sEq = eqMap.get(conn.sourceEquipmentId);
    const dEq = eqMap.get(conn.destEquipmentId);
    if (!sEq || !dEq) return;

    const anchors = anchorMap.get(conn.id)!;
    const sA = anchors.source.point;
    const dA = anchors.dest.point;
    const hasWaypoints = Array.isArray(conn.waypoints);
    const waypoints = conn.waypoints ?? [];
    const fullPct = [sA, ...waypoints, dA];
    const svgPts = fullPct.map(p => ({ x: p.x * 10, y: p.y * 6 }));

    if (hasWaypoints) {
      for (let i = 0; i < svgPts.length - 1; i++) {
        const p1 = svgPts[i];
        const p2 = svgPts[i + 1];
        const dx = Math.abs(p2.x - p1.x);
        const dy = Math.abs(p2.y - p1.y);
        if (dy < 1.5 && dx >= 8) {
          allHorizSegs.push({ connId: conn.id, p1, p2, isHoriz: true, isVert: false });
        }
      }
    }

    prelimData.push({ conn, idx, fullPct, svgPts, isPolyline: hasWaypoints });
  });

  const result = new Map<string, RenderedConnectionGeometry>();

  for (const item of prelimData) {
    const { conn, idx, fullPct, svgPts, isPolyline } = item;

    if (!isPolyline) {
      const x1 = svgPts[0].x;
      const y1 = svgPts[0].y;
      const x2 = svgPts[svgPts.length - 1].x;
      const y2 = svgPts[svgPts.length - 1].y;
      const midX = (x1 + x2) / 2;
      const midY = (y1 + y2) / 2;
      const dx = x2 - x1;
      const dy = y2 - y1;
      const dist = Math.hypot(dx, dy) || 1;
      const curveOffset = ((idx % 3) - 1) * 16;
      const cx = midX - (dy / dist) * curveOffset;
      const cy = midY + (dx / dist) * curveOffset;
      result.set(conn.id, {
        connectionId: conn.id,
        svgPath: `M ${x1.toFixed(1)} ${y1.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`,
        labelPos: { x: cx, y: cy },
        isPolyline: false,
        fullPointsPct: fullPct,
        waypointsPct: [],
        crossingCount: 0,
      });
      continue;
    }

    let crossingCount = 0;
    const { d, labelPos } = buildRoundedOrthogonalSvgPath(
      conn.id,
      svgPts,
      allHorizSegs,
      obstacleRectsSvg,
      () => {
        crossingCount += 1;
      }
    );

    result.set(conn.id, {
      connectionId: conn.id,
      svgPath: d,
      labelPos,
      isPolyline: true,
      fullPointsPct: fullPct,
      waypointsPct: conn.waypoints || [],
      crossingCount,
    });
  }

  return result;
}

function buildRoundedOrthogonalSvgPath(
  connId: string,
  pts: Point2D[],
  allHorizSegs: SvgSegment[],
  obstacleRectsSvg: StageRect[],
  onCrossing: () => void
): { d: string; labelPos: Point2D } {
  if (pts.length < 2) {
    const p = pts[0] || { x: 0, y: 0 };
    return { d: `M ${p.x} ${p.y}`, labelPos: p };
  }

  if (pts.length === 2) {
    const a = pts[0];
    const b = pts[1];
    return {
      d: `M ${a.x.toFixed(1)} ${a.y.toFixed(1)} L ${b.x.toFixed(1)} ${b.y.toFixed(1)}`,
      labelPos: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
    };
  }

  const parts: string[] = [`M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`];
  const cornerRadius = 8;
  const bridgeRadius = 5.5;

  let bestLabelPos: Point2D = {
    x: (pts[0].x + pts[1].x) / 2,
    y: (pts[0].y + pts[1].y) / 2,
  };
  let bestLabelScore = -Infinity;

  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const segLen = Math.hypot(dx, dy) || 1;
    const ux = dx / segLen;
    const uy = dy / segLen;

    let trimStart = 0;
    if (i > 0) {
      const prevLen = Math.hypot(a.x - pts[i - 1].x, a.y - pts[i - 1].y);
      trimStart = Math.min(cornerRadius, segLen * 0.36, prevLen * 0.36);
    }
    let trimEnd = 0;
    if (i < pts.length - 2) {
      const nextLen = Math.hypot(pts[i + 2].x - b.x, pts[i + 2].y - b.y);
      trimEnd = Math.min(cornerRadius, segLen * 0.36, nextLen * 0.36);
    }

    const segStart = { x: a.x + ux * trimStart, y: a.y + uy * trimStart };
    const segEnd = { x: b.x - ux * trimEnd, y: b.y - uy * trimEnd };

    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const badgeTouchesObstacle = obstacleRectsSvg.some(
      r =>
        mid.x + 36 >= r.left &&
        mid.x - 36 <= r.right &&
        mid.y + 10 >= r.top &&
        mid.y - 10 <= r.bottom
    );
    const labelScore =
      segLen - (badgeTouchesObstacle ? 800 : 0) + (i > 0 && i < pts.length - 2 ? 35 : 0);
    if (labelScore > bestLabelScore) {
      bestLabelScore = labelScore;
      bestLabelPos = mid;
    }

    const isVert = Math.abs(dx) < 1.5 && Math.abs(dy) >= 14;
    if (isVert) {
      const minY = Math.min(segStart.y, segEnd.y) + bridgeRadius + 2;
      const maxY = Math.max(segStart.y, segEnd.y) - bridgeRadius - 2;
      const crossYs: number[] = [];

      for (const hSeg of allHorizSegs) {
        if (hSeg.connId === connId) continue;
        const hxMin = Math.min(hSeg.p1.x, hSeg.p2.x) + 4;
        const hxMax = Math.max(hSeg.p1.x, hSeg.p2.x) - 4;
        const hy = (hSeg.p1.y + hSeg.p2.y) / 2;
        if (segStart.x >= hxMin && segStart.x <= hxMax && hy >= minY && hy <= maxY) {
          crossYs.push(hy);
        }
      }

      if (crossYs.length > 0) {
        crossYs.sort((u, v) => (dy > 0 ? u - v : v - u));
        let lastY = segStart.y;
        for (const cy of crossYs) {
          if (Math.abs(cy - lastY) < bridgeRadius * 2.4) continue;
          const dirSign = dy > 0 ? 1 : -1;
          const enterY = cy - dirSign * bridgeRadius;
          const exitY = cy + dirSign * bridgeRadius;
          parts.push(`L ${segStart.x.toFixed(1)} ${enterY.toFixed(1)}`);
          const sweep = dirSign > 0 ? 1 : 0;
          parts.push(
            `A ${bridgeRadius} ${bridgeRadius} 0 0 ${sweep} ${segStart.x.toFixed(1)} ${exitY.toFixed(1)}`
          );
          lastY = exitY;
          onCrossing();
        }
      }
    }

    parts.push(`L ${segEnd.x.toFixed(1)} ${segEnd.y.toFixed(1)}`);

    if (i < pts.length - 2) {
      const c = pts[i + 2];
      const nextDx = c.x - b.x;
      const nextDy = c.y - b.y;
      const nextLen = Math.hypot(nextDx, nextDy) || 1;
      const nextTrim = Math.min(cornerRadius, segLen * 0.36, nextLen * 0.36);
      const nextStart = {
        x: b.x + (nextDx / nextLen) * nextTrim,
        y: b.y + (nextDy / nextLen) * nextTrim,
      };
      parts.push(
        `Q ${b.x.toFixed(1)} ${b.y.toFixed(1)} ${nextStart.x.toFixed(1)} ${nextStart.y.toFixed(1)}`
      );
    }
  }

  return { d: parts.join(' '), labelPos: bestLabelPos };
}

/**
 * Updates an equipment-connected polyline minimally when an equipment node is dragged
 * so connected ports remain attached cleanly without losing manual bends or technical data.
 */
export function adjustWaypointsAfterEquipmentMove(
  conn: ConnectionItem,
  movedEquipment: EquipmentItem,
  allEquipments: EquipmentItem[],
  compactMode = false
): ConnectionItem {
  if (!conn.waypoints || conn.waypoints.length === 0) return conn;
  const sEq = allEquipments.find(e => e.id === conn.sourceEquipmentId);
  const dEq = allEquipments.find(e => e.id === conn.destEquipmentId);
  if (!sEq || !dEq) return conn;

  const nextWaypoints = conn.waypoints.map(p => ({ ...p }));
  const anchors = getSmartConnectionAnchors(sEq, dEq, conn, compactMode);

  if (movedEquipment.id === conn.sourceEquipmentId) {
    const sAnchor = anchors.source.point;
    const sNorm = anchors.source.normal;
    if (Math.abs(sNorm.y) >= Math.abs(sNorm.x)) {
      nextWaypoints[0] = { x: +sAnchor.x.toFixed(2), y: nextWaypoints[0].y };
    } else {
      nextWaypoints[0] = { x: nextWaypoints[0].x, y: +sAnchor.y.toFixed(2) };
    }
  }

  if (movedEquipment.id === conn.destEquipmentId) {
    const dAnchor = anchors.dest.point;
    const dNorm = anchors.dest.normal;
    const lastIdx = nextWaypoints.length - 1;
    if (Math.abs(dNorm.y) >= Math.abs(dNorm.x)) {
      nextWaypoints[lastIdx] = { x: +dAnchor.x.toFixed(2), y: nextWaypoints[lastIdx].y };
    } else {
      nextWaypoints[lastIdx] = { x: nextWaypoints[lastIdx].x, y: +dAnchor.y.toFixed(2) };
    }
  }

  return { ...conn, waypoints: nextWaypoints };
}
