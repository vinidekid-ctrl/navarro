import test from 'node:test';
import assert from 'node:assert/strict';
import {
  adjustWaypointsAfterEquipmentMove,
  buildRenderedRoutes,
  estimateEquipmentRect,
  isMicdAcousticDrum,
  measurePolylineLength,
  organizeCableRoutes,
  organizeCableRoutesWithReport,
  Point2D,
  segmentIntersectsRect,
  shouldPreferPeripheral,
  STAGE_CENTRAL_BOUNDS,
  StageRect,
} from './cableRouting';
import { createPowerOutletEquipment, ensureEquipmentDefaultPorts, getSmartConnectionAnchors } from './connectionLogic';
import { ConnectionItem, DrumConfiguration, EquipmentItem, EquipmentPort, EquipmentSymbol, StageRouteArea } from '../types';
import { defaultDemoRider } from '../data/defaultDemo';

function getFullRoute(
  eqs: EquipmentItem[],
  conn: ConnectionItem,
  compactMode = false
) {
  const sEq = eqs.find(e => e.id === conn.sourceEquipmentId)!;
  const dEq = eqs.find(e => e.id === conn.destEquipmentId)!;
  const anchors = getSmartConnectionAnchors(sEq, dEq, conn, compactMode);
  return [anchors.source.point, ...(conn.waypoints || []), anchors.dest.point];
}

test('Scenario 1: two nearby equipments connect via short direct route without unnecessary loops', () => {
  const equipments: EquipmentItem[] = [
    {
      id: 'bass',
      name: 'Baixo',
      category: 'instrumentos',
      quantity: 1,
      identification: '',
      owner: 'artista',
      x: 78,
      y: 26,
      positioned: true,
      ports: [{ id: 'out', name: 'Out', direction: 'output', signalType: 'instrument', connectorType: 'P10' }],
    },
    {
      id: 'pedal',
      name: 'Pedaleira',
      category: 'pedais',
      quantity: 1,
      identification: '',
      owner: 'artista',
      x: 74,
      y: 52,
      positioned: true,
      ports: [{ id: 'in', name: 'In', direction: 'input', signalType: 'instrument', connectorType: 'P10' }],
    },
  ];

  const connections: ConnectionItem[] = [
    {
      id: 'c-close',
      label: 'Baixo -> Pedal',
      sourceEquipmentId: 'bass',
      sourcePortId: 'out',
      destEquipmentId: 'pedal',
      destPortId: 'in',
      signalType: 'instrument',
      cableType: 'P10',
    },
  ];

  const organized = organizeCableRoutes(equipments, connections);
  const full = getFullRoute(equipments, organized[0]);
  const sA = full[0];
  const dA = full[full.length - 1];
  const manhattan = Math.abs(dA.x - sA.x) + Math.abs(dA.y - sA.y);
  const routeLen = measurePolylineLength(full);

  assert.ok(
    routeLen <= manhattan + 6,
    `Expected direct route near Manhattan (${manhattan.toFixed(1)}), got ${routeLen.toFixed(1)}`
  );
});

test('Scenario 2: intermediate blocker equipment triggers shortest clean detour without crossing card', () => {
  const equipments: EquipmentItem[] = [
    {
      id: 'src',
      name: 'Microfone',
      category: 'microfones',
      quantity: 1,
      identification: '',
      owner: 'artista',
      x: 20,
      y: 25,
      positioned: true,
      ports: [{ id: 'p-out', name: 'XLR Out', direction: 'output', signalType: 'mic', connectorType: 'XLR' }],
    },
    {
      id: 'blocker',
      name: 'Teclado Bloqueando',
      category: 'teclados',
      quantity: 1,
      identification: '',
      owner: 'artista',
      x: 50,
      y: 50,
      positioned: true,
      ports: [],
    },
    {
      id: 'dst',
      name: 'Mesa de Som',
      category: 'pa',
      quantity: 1,
      identification: '',
      owner: 'casa',
      x: 80,
      y: 75,
      positioned: true,
      ports: [{ id: 'p-in', name: 'Ch 1', direction: 'input', signalType: 'mic', connectorType: 'XLR' }],
    },
  ];

  const connections: ConnectionItem[] = [
    {
      id: 'c1',
      label: 'Mic -> Mesa',
      sourceEquipmentId: 'src',
      sourcePortId: 'p-out',
      destEquipmentId: 'dst',
      destPortId: 'p-in',
      signalType: 'mic',
      category: 'audio',
      cableType: 'XLR',
      color: '#1e3a8a',
    },
  ];

  const organized = organizeCableRoutes(equipments, connections);
  assert.equal(organized.length, 1);
  assert.equal(organized[0].color, '#1e3a8a');
  assert.equal(organized[0].routeMode, 'auto');

  const blockerRect = estimateEquipmentRect(equipments[1], false, 0.2);
  const full = getFullRoute(equipments, organized[0]);
  for (let i = 0; i < full.length - 1; i++) {
    assert.equal(
      segmentIntersectsRect(full[i], full[i + 1], blockerRect),
      false,
      'cable corridor should route around intermediate equipment card'
    );
  }
});

test('Scenario 3: nearby crossing/parallel cables stay short without huge perimeter detours', () => {
  const equipments: EquipmentItem[] = [
    {
      id: 'a1',
      name: 'Synth 1',
      category: 'teclados',
      quantity: 1,
      identification: '',
      owner: 'artista',
      x: 25,
      y: 30,
      positioned: true,
      ports: [{ id: 'o1', name: 'Out', direction: 'output', signalType: 'line', connectorType: 'P10' }],
    },
    {
      id: 'a2',
      name: 'Synth 2',
      category: 'teclados',
      quantity: 1,
      identification: '',
      owner: 'artista',
      x: 75,
      y: 30,
      positioned: true,
      ports: [{ id: 'o2', name: 'Out', direction: 'output', signalType: 'line', connectorType: 'P10' }],
    },
    {
      id: 'b1',
      name: 'DI Left',
      category: 'audio',
      quantity: 1,
      identification: '',
      owner: 'casa',
      x: 75,
      y: 72,
      positioned: true,
      ports: [{ id: 'i1', name: 'In', direction: 'input', signalType: 'line', connectorType: 'P10' }],
    },
    {
      id: 'b2',
      name: 'DI Right',
      category: 'audio',
      quantity: 1,
      identification: '',
      owner: 'casa',
      x: 25,
      y: 72,
      positioned: true,
      ports: [{ id: 'i2', name: 'In', direction: 'input', signalType: 'line', connectorType: 'P10' }],
    },
  ];

  const connections: ConnectionItem[] = [
    {
      id: 'cross-1',
      label: 'Synth 1 -> DI Left',
      sourceEquipmentId: 'a1',
      sourcePortId: 'o1',
      destEquipmentId: 'b1',
      destPortId: 'i1',
      signalType: 'line',
      cableType: 'P10',
    },
    {
      id: 'cross-2',
      label: 'Synth 2 -> DI Right',
      sourceEquipmentId: 'a2',
      sourcePortId: 'o2',
      destEquipmentId: 'b2',
      destPortId: 'i2',
      signalType: 'line',
      cableType: 'P10',
    },
  ];

  const organized = organizeCableRoutes(equipments, connections);
  for (const conn of organized) {
    const full = getFullRoute(equipments, conn);
    const sA = full[0];
    const dA = full[full.length - 1];
    const manhattan = Math.abs(dA.x - sA.x) + Math.abs(dA.y - sA.y);
    const len = measurePolylineLength(full);
    assert.ok(
      len <= manhattan * 1.35 + 6,
      `Crossing cable ${conn.id} inflated too much: len=${len.toFixed(1)} vs manhattan=${manhattan.toFixed(1)}`
    );
  }
});

test('Scenario 4: demo rider produces realistic compact routes without giant perimeter loops', () => {
  const { connections: organized, report } = organizeCableRoutesWithReport(
    defaultDemoRider.equipments,
    defaultDemoRider.connections
  );
  assert.equal(organized.length, defaultDemoRider.connections.length);
  assert.equal(report.compromisedConnectionIds.length, 0);

  for (const conn of organized) {
    assert.equal(conn.routeMode, 'auto');
    assert.ok(Array.isArray(conn.waypoints));

    // Verify no connection passes through unrelated equipment cards
    const full = getFullRoute(defaultDemoRider.equipments, conn);
    const inner = full.length >= 4 ? full.slice(1, -1) : full;
    for (const eq of defaultDemoRider.equipments) {
      if (eq.id === conn.sourceEquipmentId || eq.id === conn.destEquipmentId) continue;
      const rect = estimateEquipmentRect(eq, false, 0.2);
      for (let i = 0; i < inner.length - 1; i++) {
        assert.equal(
          segmentIntersectsRect(inner[i], inner[i + 1], rect),
          false,
          `Connection ${conn.label} crossed unrelated equipment ${eq.name}`
        );
      }
    }
  }

  // Specifically ensure Baixo -> Pedal and DI Amp -> P.A. take practical direct routes
  const bassToPedal = organized.find(c => c.id === 'conn-demo-2')!;
  const bassRoute = getFullRoute(defaultDemoRider.equipments, bassToPedal);
  const bassLen = measurePolylineLength(bassRoute);
  assert.ok(
    bassLen < 72,
    `Baixo -> Pedal route should be practical and direct (<72% stage), got ${bassLen.toFixed(1)}%`
  );

  const diToPa = organized.find(c => c.id === 'conn-demo-4')!;
  const diRoute = getFullRoute(defaultDemoRider.equipments, diToPa);
  const diLen = measurePolylineLength(diRoute);
  assert.ok(
    diLen < 95,
    `DI Amp -> P.A. route should stay in front/mid corridor (<95% stage), got ${diLen.toFixed(1)}%; route=${JSON.stringify(diRoute)}`
  );

  const rendered = buildRenderedRoutes(defaultDemoRider.equipments, organized);
  assert.equal(rendered.size, defaultDemoRider.connections.length);
  for (const geom of rendered.values()) {
    assert.ok(geom.svgPath.startsWith('M '));
  }
});

test('Scenario 5: vertical cards anchor directly facing borders without unnecessary wrap-around detours', () => {
  // Even when a port logically is an input/output, visual cable anchoring selects top/bottom facing borders
  const equipments: EquipmentItem[] = [
    {
      id: 'source-below',
      name: 'Pedaleira',
      category: 'pedais',
      quantity: 1,
      identification: '',
      owner: 'artista',
      x: 50,
      y: 74,
      positioned: true,
      ports: [{ id: 'out', name: 'Out', direction: 'output', signalType: 'instrument', connectorType: 'P10' }],
    },
    {
      id: 'target-above',
      name: 'Amp',
      category: 'amplificadores',
      quantity: 1,
      identification: '',
      owner: 'artista',
      x: 50,
      y: 35,
      positioned: true,
      ports: [{ id: 'in-top', name: 'Top In', direction: 'input', signalType: 'instrument', connectorType: 'P10' }],
    },
  ];

  const connections: ConnectionItem[] = [
    {
      id: 'direct-vert',
      sourceEquipmentId: 'source-below',
      sourcePortId: 'out',
      destEquipmentId: 'target-above',
      destPortId: 'in-top',
      signalType: 'instrument',
      cableType: 'P10',
    },
  ];

  const anchors = getSmartConnectionAnchors(equipments[0], equipments[1], connections[0]);
  assert.equal(anchors.source.side, 'top');
  assert.equal(anchors.dest.side, 'bottom');

  const organized = organizeCableRoutes(equipments, connections);
  const full = getFullRoute(equipments, organized[0]);
  const straightLen = Math.hypot(full[full.length - 1].x - full[0].x, full[full.length - 1].y - full[0].y);
  const routeLen = measurePolylineLength(full);
  assert.ok(routeLen <= straightLen + 4, `Expected direct facing vertical route, got ${routeLen.toFixed(1)} vs ${straightLen.toFixed(1)}`);
});

test('Scenario 6: manual routes are preserved by default and only recalculated when explicitly requested', () => {
  const equipments: EquipmentItem[] = [
    {
      id: 'e1',
      name: 'Teclado',
      category: 'teclados',
      quantity: 1,
      identification: '',
      owner: 'artista',
      x: 25,
      y: 35,
      positioned: true,
      ports: [{ id: 'o1', name: 'Out', direction: 'output', signalType: 'line', connectorType: 'P10' }],
    },
    {
      id: 'e2',
      name: 'Interface',
      category: 'audio',
      quantity: 1,
      identification: '',
      owner: 'artista',
      x: 75,
      y: 65,
      positioned: true,
      ports: [{ id: 'i1', name: 'In', direction: 'input', signalType: 'line', connectorType: 'P10' }],
    },
  ];

  const manualWaypoints = [
    { x: 25, y: 20 },
    { x: 75, y: 20 },
  ];

  const connections: ConnectionItem[] = [
    {
      id: 'manual-c',
      label: 'Manual Line',
      sourceEquipmentId: 'e1',
      sourcePortId: 'o1',
      destEquipmentId: 'e2',
      destPortId: 'i1',
      signalType: 'line',
      cableType: 'P10',
      waypoints: manualWaypoints,
      routeMode: 'manual',
    },
    {
      id: 'auto-c',
      label: 'Auto Line',
      sourceEquipmentId: 'e1',
      sourcePortId: 'o1',
      destEquipmentId: 'e2',
      destPortId: 'i1',
      signalType: 'line',
      cableType: 'P10',
      routeMode: 'auto',
    },
  ];

  // Default preserveManual = true
  const preservedRes = organizeCableRoutesWithReport(equipments, connections);
  assert.equal(preservedRes.report.preservedManualCount, 1);
  assert.equal(preservedRes.report.routedCount, 1);
  const keptManual = preservedRes.connections.find(c => c.id === 'manual-c')!;
  assert.equal(keptManual.routeMode, 'manual');
  assert.deepEqual(keptManual.waypoints, manualWaypoints);

  // Explicit overwrite preserveManual = false
  const overwriteRes = organizeCableRoutesWithReport(
    equipments,
    connections,
    false,
    undefined,
    { preserveManual: false }
  );
  assert.equal(overwriteRes.report.preservedManualCount, 0);
  assert.equal(overwriteRes.report.routedCount, 2);
  const recalculated = overwriteRes.connections.find(c => c.id === 'manual-c')!;
  assert.equal(recalculated.routeMode, 'auto');
  assert.notDeepEqual(recalculated.waypoints, manualWaypoints);
});

test('Scenario 7: moving equipment keeps technical data and manual route intact across subsequent auto-organize', () => {
  const eqs: EquipmentItem[] = [
    {
      id: 'e1',
      name: 'Mic',
      category: 'microfones',
      quantity: 1,
      identification: '',
      owner: 'artista',
      x: 35,
      y: 30,
      positioned: true,
      ports: [{ id: 'p1', name: 'Out', direction: 'output', signalType: 'mic', connectorType: 'XLR' }],
    },
    {
      id: 'e2',
      name: 'Mesa',
      category: 'pa',
      quantity: 1,
      identification: '',
      owner: 'casa',
      x: 70,
      y: 70,
      positioned: true,
      ports: [{ id: 'p2', name: 'In', direction: 'input', signalType: 'mic', connectorType: 'XLR' }],
    },
  ];

  const manualConn: ConnectionItem = {
    id: 'c1',
    label: 'Voz -> Mesa',
    sourceEquipmentId: 'e1',
    sourcePortId: 'p1',
    destEquipmentId: 'e2',
    destPortId: 'p2',
    signalType: 'mic',
    cableType: 'XLR',
    length: '5m',
    waypoints: [
      { x: 20, y: 45 },
      { x: 70, y: 45 },
    ],
    routeMode: 'manual',
  };

  const adjusted = adjustWaypointsAfterEquipmentMove(manualConn, eqs[0], eqs);
  assert.equal(adjusted.waypoints![0].x, 35);
  assert.equal(adjusted.waypoints![0].y, 45);
  assert.equal(adjusted.waypoints![1].x, 70);
  assert.equal(adjusted.routeMode, 'manual');
  assert.equal(adjusted.cableType, 'XLR');
  assert.equal(adjusted.length, '5m');

  const reorg = organizeCableRoutesWithReport(eqs, [adjusted]);
  assert.equal(reorg.report.preservedManualCount, 1);
  assert.deepEqual(reorg.connections[0].waypoints, adjusted.waypoints);
});

test('Scenario 8: avoid areas steer cables away and constrained unavoidable paths are reported cleanly', () => {
  const equipments: EquipmentItem[] = [
    {
      id: 'src',
      name: 'Origem',
      category: 'audio',
      quantity: 1,
      identification: '',
      owner: 'artista',
      x: 20,
      y: 50,
      positioned: true,
      ports: [{ id: 'o', name: 'Out', direction: 'output', signalType: 'audio', connectorType: 'XLR' }],
    },
    {
      id: 'dst',
      name: 'Destino',
      category: 'pa',
      quantity: 1,
      identification: '',
      owner: 'casa',
      x: 80,
      y: 50,
      positioned: true,
      ports: [{ id: 'i', name: 'In', direction: 'input', signalType: 'audio', connectorType: 'XLR' }],
    },
  ];

  const conn: ConnectionItem = {
    id: 'c-avoid',
    label: 'Linha Principal',
    sourceEquipmentId: 'src',
    sourcePortId: 'o',
    destEquipmentId: 'dst',
    destPortId: 'i',
    signalType: 'audio',
    cableType: 'XLR',
  };

  // Case A: Mid-stage circulation zone should steer cable around it
  const avoidMid: StageRouteArea[] = [
    {
      id: 'area-mid',
      label: 'Circulação',
      kind: 'avoid',
      x: 38,
      y: 35,
      width: 24,
      height: 30,
    },
  ];

  const routedAround = organizeCableRoutesWithReport(equipments, [conn], false, undefined, {
    routeAreas: avoidMid,
  });
  assert.equal(routedAround.report.avoidedAreaViolationIds.length, 0);

  // Case B: Full-height wall of avoid area forces unavoidable crossing -> still returns valid route and reports violation
  const fullWall: StageRouteArea[] = [
    {
      id: 'area-wall',
      label: 'Parede',
      kind: 'avoid',
      x: 45,
      y: 0,
      width: 10,
      height: 100,
    },
  ];

  const constrained = organizeCableRoutesWithReport(equipments, [conn], false, undefined, {
    routeAreas: fullWall,
  });
  assert.equal(constrained.connections.length, 1);
  assert.ok(Array.isArray(constrained.connections[0].waypoints));
  assert.ok(
    constrained.report.avoidedAreaViolationIds.includes('c-avoid'),
    'Constrained route crossing full avoid wall must be flagged in report'
  );
});

test('buildRenderedRoutes inserts bridge jump arc when vertical and horizontal segments cross', () => {
  const equipments: EquipmentItem[] = [
    {
      id: 'top',
      name: 'Top',
      category: 'audio',
      quantity: 1,
      identification: '',
      owner: 'artista',
      x: 50,
      y: 15,
      positioned: true,
      ports: [{ id: 'o1', name: 'Out', direction: 'output', signalType: 'audio', connectorType: 'XLR' }],
    },
    {
      id: 'bottom',
      name: 'Bottom',
      category: 'pa',
      quantity: 1,
      identification: '',
      owner: 'casa',
      x: 50,
      y: 85,
      positioned: true,
      ports: [{ id: 'i1', name: 'In', direction: 'input', signalType: 'audio', connectorType: 'XLR' }],
    },
    {
      id: 'left',
      name: 'Left',
      category: 'audio',
      quantity: 1,
      identification: '',
      owner: 'artista',
      x: 15,
      y: 50,
      positioned: true,
      ports: [{ id: 'o2', name: 'Out', direction: 'output', signalType: 'audio', connectorType: 'XLR' }],
    },
    {
      id: 'right',
      name: 'Right',
      category: 'pa',
      quantity: 1,
      identification: '',
      owner: 'casa',
      x: 85,
      y: 50,
      positioned: true,
      ports: [{ id: 'i2', name: 'In', direction: 'input', signalType: 'audio', connectorType: 'XLR' }],
    },
  ];

  const connections: ConnectionItem[] = [
    {
      id: 'v-conn',
      sourceEquipmentId: 'top',
      sourcePortId: 'o1',
      destEquipmentId: 'bottom',
      destPortId: 'i1',
      signalType: 'audio',
      cableType: 'XLR',
      waypoints: [
        { x: 50, y: 26 },
        { x: 50, y: 74 },
      ],
    },
    {
      id: 'h-conn',
      sourceEquipmentId: 'left',
      sourcePortId: 'o2',
      destEquipmentId: 'right',
      destPortId: 'i2',
      signalType: 'audio',
      cableType: 'XLR',
      waypoints: [
        { x: 15, y: 50 },
        { x: 85, y: 50 },
      ],
    },
  ];

  const rendered = buildRenderedRoutes(equipments, connections);
  const vGeom = rendered.get('v-conn')!;
  assert.ok(vGeom.crossingCount >= 1);
  assert.ok(vGeom.svgPath.includes(' A '), 'vertical wire crossing horizontal wire should emit bridge arc');
});

test('Scenario 9: horizontal side-by-side equipments anchor right-to-left directly and switch sides dynamically on move', () => {
  const guitar: EquipmentItem = {
    id: 'g1',
    name: 'Guitarra',
    category: 'instrumentos',
    symbol: 'guitar',
    quantity: 1,
    identification: '',
    owner: 'artista',
    x: 25,
    y: 55,
    positioned: true,
    ports: [{ id: 'g-out', name: 'Saída P10', direction: 'output', signalType: 'instrument', connectorType: 'P10' }],
  };
  const pedal: EquipmentItem = {
    id: 'p1',
    name: 'Pedaleira',
    category: 'pedais',
    symbol: 'pedalboard',
    quantity: 1,
    identification: '',
    owner: 'artista',
    x: 65,
    y: 55,
    positioned: true,
    ports: [{ id: 'p-in', name: 'Entrada P10', direction: 'input', signalType: 'instrument', connectorType: 'P10' }],
  };
  const conn: ConnectionItem = {
    id: 'c-gp',
    sourceEquipmentId: 'g1',
    sourcePortId: 'g-out',
    destEquipmentId: 'p1',
    destPortId: 'p-in',
    signalType: 'instrument',
    cableType: 'P10',
  };

  const horizAnchors = getSmartConnectionAnchors(guitar, pedal, conn);
  assert.equal(horizAnchors.source.side, 'right');
  assert.equal(horizAnchors.dest.side, 'left');

  // Move guitar directly above pedal -> anchors dynamically flip to bottom -> top without mutating port IDs
  const movedGuitar = { ...guitar, x: 65, y: 20 };
  const vertAnchors = getSmartConnectionAnchors(movedGuitar, pedal, conn);
  assert.equal(vertAnchors.source.side, 'bottom');
  assert.equal(vertAnchors.dest.side, 'top');
  assert.equal(conn.sourcePortId, 'g-out');
  assert.equal(conn.destPortId, 'p-in');
});

test('Scenario 10: multiple power cables from a multi-socket outlet distribute cleanly along shared border', () => {
  const outlet = createPowerOutletEquipment({
    id: 'tom-a',
    name: 'Tomada A',
    socketsCount: 4,
    x: 50,
    y: 20,
  });
  const makePowered = (id: string, name: string, x: number): EquipmentItem => ({
    id,
    name,
    category: 'amplificadores',
    symbol: 'amp',
    quantity: 1,
    identification: '',
    owner: 'casa',
    x,
    y: 65,
    positioned: true,
    ports: ensureEquipmentDefaultPorts({
      id, name, category: 'amplificadores', symbol: 'amp', quantity: 1, identification: '', owner: 'casa', x, y: 65, ports: [],
    }),
  });
  const eq1 = makePowered('e1', 'Amp 1', 25);
  const eq2 = makePowered('e2', 'Amp 2', 50);
  const eq3 = makePowered('e3', 'Amp 3', 75);

  const conns: ConnectionItem[] = [eq1, eq2, eq3].map((eq, idx) => ({
    id: `pwr-${idx + 1}`,
    sourceEquipmentId: outlet.id,
    sourcePortId: outlet.ports[idx].id,
    destEquipmentId: eq.id,
    destPortId: eq.ports.find(p => p.signalType === 'power')!.id,
    signalType: 'power',
    category: 'energia',
    cableType: 'Cabo de força AC',
  }));

  const rendered = buildRenderedRoutes([outlet, eq1, eq2, eq3], conns);
  const outletPoints = conns.map(c => rendered.get(c.id)!.fullPointsPct[0]);
  // All three leave from the bottom border of Tomada A with distinct spread X coordinates
  assert.ok(outletPoints.every(pt => pt.y > outlet.y));
  const uniqueX = new Set(outletPoints.map(pt => pt.x));
  assert.equal(uniqueX.size, 3, 'Expected 3 distinct anchor points along shared bottom border of Tomada A');
});

// Core center of musician performance zone inside STAGE_CENTRAL_BOUNDS (x: 28..72, y: 28..98),
// positioned clear of front-center card entry stubs (y >= 60)
const CENTRAL_CORE_RECT: StageRect = {
  left: 36,
  top: 32,
  right: 56,
  bottom: 58,
};

function routeIntersectsRect(pts: Point2D[], rect: StageRect): boolean {
  for (let i = 0; i < pts.length - 1; i++) {
    if (segmentIntersectsRect(pts[i], pts[i + 1], rect)) {
      return true;
    }
  }
  return false;
}

function hasPeripheralPoint(pts: Point2D[]): boolean {
  return pts.some(
    p =>
      p.x <= STAGE_CENTRAL_BOUNDS.left ||
      p.x >= STAGE_CENTRAL_BOUNDS.right ||
      p.y <= STAGE_CENTRAL_BOUNDS.top
  );
}

function hasSideCorridorPoint(pts: Point2D[]): boolean {
  return pts.some(
    p => p.x <= STAGE_CENTRAL_BOUNDS.left || p.x >= STAGE_CENTRAL_BOUNDS.right
  );
}

function makeTestEquipment(params: {
  id: string;
  name: string;
  category: string;
  symbol: EquipmentSymbol;
  x: number;
  y: number;
  ports?: EquipmentPort[];
  drumConfig?: DrumConfiguration;
}): EquipmentItem {
  return {
    id: params.id,
    name: params.name,
    category: params.category,
    symbol: params.symbol,
    quantity: 1,
    identification: '',
    owner: 'artista',
    x: params.x,
    y: params.y,
    positioned: true,
    ports:
      params.ports && params.ports.length > 0
        ? params.ports
        : [
            {
              id: `${params.id}-out`,
              name: 'Out',
              direction: 'output',
              signalType: 'audio',
              connectorType: 'XLR',
            },
            {
              id: `${params.id}-in`,
              name: 'In',
              direction: 'input',
              signalType: 'audio',
              connectorType: 'XLR',
            },
          ],
    drumConfig: params.drumConfig,
  };
}

test('Spatial Priority — isMicdAcousticDrum respects drumConfig.isMicd, consistency checks, and legacy mic-only ports', () => {
  // 1. Explicit drumConfig.isMicd === true with micCount > 0
  const micdDrum = makeTestEquipment({
    id: 'd-micd',
    name: 'Bateria Acústica',
    category: 'instrumentos',
    symbol: 'drums',
    x: 50,
    y: 16,
    drumConfig: { isMicd: true, micCount: 5, needsPower: false, powerCount: 0 },
  });
  assert.equal(isMicdAcousticDrum(micdDrum), true);

  // 2. drumConfig.isMicd === false MUST stay false even with inconsistent micCount > 0 and mic port
  const inconsistentOffDrum = makeTestEquipment({
    id: 'd-off-inconsistent',
    name: 'Bateria Acústica Desligada',
    category: 'instrumentos',
    symbol: 'drums',
    x: 50,
    y: 16,
    ports: [{ id: 'm1', name: 'Mic 1', direction: 'output', signalType: 'mic', connectorType: 'XLR' }],
    drumConfig: { isMicd: false, micCount: 4, needsPower: false, powerCount: 0 },
  });
  assert.equal(isMicdAcousticDrum(inconsistentOffDrum), false);

  // 3. drumConfig.isMicd === true with 0 mics and only generic audio port (inconsistent) -> false
  const inconsistentZeroMicDrum = makeTestEquipment({
    id: 'd-zero-mic',
    name: 'Bateria Sem Mics',
    category: 'instrumentos',
    symbol: 'drums',
    x: 50,
    y: 16,
    ports: [{ id: 'a1', name: 'Audio', direction: 'output', signalType: 'audio', connectorType: 'P10' }],
    drumConfig: { isMicd: true, micCount: 0, needsPower: false, powerCount: 0 },
  });
  assert.equal(isMicdAcousticDrum(inconsistentZeroMicDrum), false);

  // 4. Legacy record without drumConfig having only generic 'audio' port -> false
  const legacyAudioOnlyDrum = makeTestEquipment({
    id: 'd-legacy-audio',
    name: 'Bateria Antiga',
    category: 'instrumentos',
    symbol: 'drums',
    x: 50,
    y: 16,
    ports: [{ id: 'a1', name: 'Saída Áudio', direction: 'output', signalType: 'audio', connectorType: 'P10' }],
  });
  assert.equal(isMicdAcousticDrum(legacyAudioOnlyDrum), false);

  // 5. Legacy record without drumConfig having explicit 'mic' port -> true
  const legacyMicDrum = makeTestEquipment({
    id: 'd-legacy-mic',
    name: 'Bateria Antiga Microfonada',
    category: 'instrumentos',
    symbol: 'drums',
    x: 50,
    y: 16,
    ports: [{ id: 'm1', name: 'Bumbo', direction: 'output', signalType: 'mic', connectorType: 'XLR' }],
  });
  assert.equal(isMicdAcousticDrum(legacyMicDrum), true);

  // 6. Electronic pad must NOT be classified as mic'd acoustic drum even if named "Pad de Bateria"
  const electronicPad = makeTestEquipment({
    id: 'pad-1',
    name: 'Pad de Bateria Eletrônica',
    category: 'digital',
    symbol: 'pad',
    x: 20,
    y: 50,
    ports: [{ id: 'm1', name: 'Mic', direction: 'output', signalType: 'mic', connectorType: 'XLR' }],
  });
  assert.equal(isMicdAcousticDrum(electronicPad), false);
});

test('Spatial Priority (Power): center instrument and regular equipment power cables geometrically route via periphery', () => {
  // Case A: Center musical instrument (x=50, y=68) powered from back-center outlet (x=50, y=16)
  // Without peripheral priority, (50,16)->(50,68) drops straight down x=50 through CENTRAL_CORE_RECT.
  // With power peripheral priority, route must detour around the side corridor (x<=28 or x>=72) avoiding CENTRAL_CORE_RECT.
  const outletBack = createPowerOutletEquipment({
    id: 'tom-back',
    name: 'Tomada Fundo',
    socketsCount: 2,
    x: 50,
    y: 16,
  });
  const centerKbd = makeTestEquipment({
    id: 'kbd-center',
    name: 'Teclado Centro',
    category: 'teclados',
    symbol: 'keyboard',
    x: 50,
    y: 68,
    ports: [{ id: 'kbd-pwr', name: 'AC', direction: 'input', signalType: 'power', connectorType: 'Tomada 2P+T' }],
  });
  const connInstPwr: ConnectionItem = {
    id: 'pwr-inst',
    sourceEquipmentId: outletBack.id,
    sourcePortId: outletBack.ports[0].id,
    destEquipmentId: centerKbd.id,
    destPortId: 'kbd-pwr',
    signalType: 'power',
    category: 'energia',
    cableType: 'Cabo de força AC',
  };
  assert.equal(shouldPreferPeripheral(connInstPwr, outletBack, centerKbd), true);

  const [routedInstPwr] = organizeCableRoutes([outletBack, centerKbd], [connInstPwr]);
  const fullInstPwr = getFullRoute([outletBack, centerKbd], routedInstPwr);
  assert.equal(
    hasSideCorridorPoint(fullInstPwr),
    true,
    `Power cable to center instrument should route via side corridor (x<=28 or x>=72), got ${JSON.stringify(fullInstPwr)}`
  );
  assert.equal(
    routeIntersectsRect(fullInstPwr, CENTRAL_CORE_RECT),
    false,
    `Power cable to center instrument should avoid CENTRAL_CORE_RECT, got ${JSON.stringify(fullInstPwr)}`
  );

  // Case B: Regular equipment power cable crossing stage left (18, 55) -> right (82, 55) must detour via back (y<=28)
  const outletLeft = createPowerOutletEquipment({
    id: 'tom-left',
    name: 'Tomada Esquerda',
    socketsCount: 2,
    x: 18,
    y: 55,
  });
  const ampRight = makeTestEquipment({
    id: 'amp-right',
    name: 'Amplificador Direito',
    category: 'amplificadores',
    symbol: 'amp',
    x: 82,
    y: 55,
    ports: [{ id: 'amp-pwr', name: 'AC', direction: 'input', signalType: 'power', connectorType: 'Tomada 2P+T' }],
  });
  const connEqPwr: ConnectionItem = {
    id: 'pwr-eq',
    sourceEquipmentId: outletLeft.id,
    sourcePortId: outletLeft.ports[0].id,
    destEquipmentId: ampRight.id,
    destPortId: 'amp-pwr',
    signalType: 'power',
    category: 'energia',
    cableType: 'Cabo de força AC',
  };
  const [routedEqPwr] = organizeCableRoutes([outletLeft, ampRight], [connEqPwr]);
  const fullEqPwr = getFullRoute([outletLeft, ampRight], routedEqPwr);
  assert.equal(
    fullEqPwr.some(p => p.y <= STAGE_CENTRAL_BOUNDS.top),
    true,
    `Side-to-side power cable should route via stage back (y<=28), got ${JSON.stringify(fullEqPwr)}`
  );
  assert.equal(
    routeIntersectsRect(fullEqPwr, CENTRAL_CORE_RECT),
    false,
    `Side-to-side power cable should not cut through CENTRAL_CORE_RECT, got ${JSON.stringify(fullEqPwr)}`
  );
});

test('Spatial Priority (Non-Instruments): back and side non-musical equipment audio connections geometrically avoid central core', () => {
  // Case A: Non-musical equipment at BACK (50, 15) -> center-front destination (50, 72)
  const backMixer = makeTestEquipment({
    id: 'mixer-back',
    name: 'Mesa Fundo',
    category: 'pa',
    symbol: 'mixer',
    x: 50,
    y: 15,
  });
  const centerSnake = makeTestEquipment({
    id: 'snake-center',
    name: 'Medusa Centro',
    category: 'audio',
    symbol: 'interface',
    x: 50,
    y: 72,
  });
  const backAudioConn: ConnectionItem = {
    id: 'c-back-audio',
    sourceEquipmentId: backMixer.id,
    sourcePortId: 'mixer-back-out',
    destEquipmentId: centerSnake.id,
    destPortId: 'snake-center-in',
    signalType: 'audio',
    category: 'audio',
    cableType: 'XLR',
  };
  assert.equal(shouldPreferPeripheral(backAudioConn, backMixer, centerSnake), true);

  const [routedBack] = organizeCableRoutes([backMixer, centerSnake], [backAudioConn]);
  const fullBack = getFullRoute([backMixer, centerSnake], routedBack);
  assert.equal(
    hasSideCorridorPoint(fullBack),
    true,
    `Back non-instrument audio route should detour via side corridor (x<=28 or x>=72), got ${JSON.stringify(fullBack)}`
  );
  assert.equal(
    routeIntersectsRect(fullBack, CENTRAL_CORE_RECT),
    false,
    `Back non-instrument audio route should avoid CENTRAL_CORE_RECT, got ${JSON.stringify(fullBack)}`
  );

  // Case B: Non-musical equipment on SIDE (18, 38) -> center equipment (66, 38)
  // Destination x=66 is in center (33..67) and y=38 >= 33 (not back), so ONLY the side position triggers peripheral preference.
  // Route must detour via stage back (y<=28) avoiding CENTRAL_CORE_RECT instead of cutting horizontally across y=38.
  const sideInterface = makeTestEquipment({
    id: 'iface-side',
    name: 'Interface Lateral',
    category: 'audio',
    symbol: 'interface',
    x: 18,
    y: 38,
  });
  const centerMonitor = makeTestEquipment({
    id: 'mon-center',
    name: 'Monitor Centro',
    category: 'monitores',
    symbol: 'monitor',
    x: 66,
    y: 38,
  });
  const sideAudioConn: ConnectionItem = {
    id: 'c-side-audio',
    sourceEquipmentId: sideInterface.id,
    sourcePortId: 'iface-side-out',
    destEquipmentId: centerMonitor.id,
    destPortId: 'mon-center-in',
    signalType: 'audio',
    category: 'audio',
    cableType: 'XLR',
  };
  assert.equal(shouldPreferPeripheral(sideAudioConn, sideInterface, centerMonitor), true);

  const [routedSide] = organizeCableRoutes([sideInterface, centerMonitor], [sideAudioConn]);
  const fullSide = getFullRoute([sideInterface, centerMonitor], routedSide);
  assert.equal(
    fullSide.some(p => p.y <= STAGE_CENTRAL_BOUNDS.top),
    true,
    `Side non-instrument audio route to center should detour via stage back (y<=28), got ${JSON.stringify(fullSide)}`
  );
  assert.equal(
    routeIntersectsRect(fullSide, CENTRAL_CORE_RECT),
    false,
    `Side non-instrument audio route should avoid CENTRAL_CORE_RECT, got ${JSON.stringify(fullSide)}`
  );

  // Verify "Amp de baixo" (contains instrument word "baixo" in name, but category='amplificadores', symbol='amp')
  // is properly recognized as non-instrument and receives peripheral preference when placed at back/side
  const bassAmpBack = makeTestEquipment({
    id: 'amp-baixo',
    name: 'Amp de baixo',
    category: 'amplificadores',
    symbol: 'amp',
    x: 50,
    y: 15,
  });
  assert.equal(shouldPreferPeripheral(backAudioConn, bassAmpBack, centerSnake), true);
});

test('Spatial Priority (Musical Instruments): guitar, bass, and keyboard on periphery take direct central routes across all non-power signals', () => {
  // Destination stays in center/front-center (x=50, y=72) so destination NEVER triggers peripheral preference itself.
  const centerReceiver = makeTestEquipment({
    id: 'center-di',
    name: 'Stage Box Centro',
    category: 'audio',
    symbol: 'interface',
    x: 50,
    y: 72,
    ports: [
      { id: 'in-audio', name: 'Audio', direction: 'input', signalType: 'audio', connectorType: 'P10' },
      { id: 'in-mic', name: 'Mic', direction: 'input', signalType: 'mic', connectorType: 'XLR' },
      { id: 'in-usb', name: 'USB', direction: 'input', signalType: 'usb', connectorType: 'USB' },
      { id: 'in-video', name: 'Video', direction: 'input', signalType: 'video', connectorType: 'HDMI' },
      { id: 'in-other', name: 'Other', direction: 'input', signalType: 'other', connectorType: 'P10' },
      { id: 'in-nao', name: 'Nao', direction: 'input', signalType: 'nao_especificado', connectorType: 'Livre' },
    ],
  });

  const instrumentConfigs: Array<{ id: string; name: string; cat: string; sym: EquipmentSymbol; x: number; y: number }> = [
    { id: 'inst-guit-back', name: 'Guitarra Fundo', cat: 'instrumentos', sym: 'guitar', x: 50, y: 15 },
    { id: 'inst-bass-back', name: 'Baixo Fundo', cat: 'instrumentos', sym: 'bass', x: 50, y: 15 },
    { id: 'inst-kbd-back', name: 'Teclado Fundo', cat: 'teclados', sym: 'keyboard', x: 50, y: 15 },
  ];

  const signalTypes = ['audio', 'mic', 'usb', 'video', 'other', 'nao_especificado'] as const;

  for (const instCfg of instrumentConfigs) {
    for (const sig of signalTypes) {
      const inst = makeTestEquipment({
        id: instCfg.id,
        name: instCfg.name,
        category: instCfg.cat,
        symbol: instCfg.sym,
        x: instCfg.x,
        y: instCfg.y,
        ports: [{ id: `out-${sig}`, name: sig, direction: 'output', signalType: sig, connectorType: 'Cabo' }],
      });
      const conn: ConnectionItem = {
        id: `c-${instCfg.id}-${sig}`,
        sourceEquipmentId: inst.id,
        sourcePortId: `out-${sig}`,
        destEquipmentId: centerReceiver.id,
        destPortId: `in-${sig}`,
        signalType: sig,
        cableType: 'Cabo',
      };

      assert.equal(
        shouldPreferPeripheral(conn, inst, centerReceiver),
        false,
        `${instCfg.name} with signalType=${sig} must NOT receive peripheral preference`
      );

      const [routed] = organizeCableRoutes([inst, centerReceiver], [conn]);
      const full = getFullRoute([inst, centerReceiver], routed);
      assert.equal(
        hasSideCorridorPoint(full),
        false,
        `${instCfg.name} (${sig}) should take direct route without detouring to side corridors, got ${JSON.stringify(full)}`
      );
      assert.equal(
        routeIntersectsRect(full, CENTRAL_CORE_RECT),
        true,
        `${instCfg.name} (${sig}) direct route from (50,15) to (50,72) should pass straight through central axis, got ${JSON.stringify(full)}`
      );
    }
  }

  // Also test side-placed guitar (18, 38) -> center laptop (66, 38) vs side non-instrument (above)
  const sideGuitar = makeTestEquipment({
    id: 'guit-side',
    name: 'Guitarra Lateral',
    category: 'instrumentos',
    symbol: 'guitar',
    x: 18,
    y: 38,
    ports: [{ id: 'g-usb', name: 'USB', direction: 'output', signalType: 'usb', connectorType: 'USB' }],
  });
  const centerLaptop = makeTestEquipment({
    id: 'laptop-center',
    name: 'Laptop Centro',
    category: 'computadores',
    symbol: 'laptop',
    x: 66,
    y: 38,
    ports: [{ id: 'l-usb', name: 'USB', direction: 'input', signalType: 'usb', connectorType: 'USB' }],
  });
  const sideGuitConn: ConnectionItem = {
    id: 'c-guit-side-usb',
    sourceEquipmentId: sideGuitar.id,
    sourcePortId: 'g-usb',
    destEquipmentId: centerLaptop.id,
    destPortId: 'l-usb',
    signalType: 'usb',
    category: 'usb_dados',
    cableType: 'USB',
  };
  assert.equal(shouldPreferPeripheral(sideGuitConn, sideGuitar, centerLaptop), false);
  const [routedSideGuit] = organizeCableRoutes([sideGuitar, centerLaptop], [sideGuitConn]);
  const fullSideGuit = getFullRoute([sideGuitar, centerLaptop], routedSideGuit);
  assert.equal(
    fullSideGuit.some(p => p.y <= STAGE_CENTRAL_BOUNDS.top),
    false,
    `Side guitar USB route to center should NOT detour via back, got ${JSON.stringify(fullSideGuit)}`
  );
  assert.equal(
    routeIntersectsRect(fullSideGuit, CENTRAL_CORE_RECT),
    true,
    `Side guitar USB route to center should go directly across CENTRAL_CORE_RECT, got ${JSON.stringify(fullSideGuit)}`
  );
});

test('Spatial Priority (Acoustic Drums): isolated geometric tests for micd back/side, micd center, non-micd back, and drum power', () => {
  const centerMesa = makeTestEquipment({
    id: 'mesa-center',
    name: 'Mesa Centro',
    category: 'pa',
    symbol: 'mixer',
    x: 50,
    y: 72,
    ports: [
      { id: 'm-in1', name: 'Ch 1', direction: 'input', signalType: 'mic', connectorType: 'XLR' },
      { id: 'm-in2', name: 'Ch 2', direction: 'input', signalType: 'mic', connectorType: 'XLR' },
      { id: 'm-aud', name: 'Line', direction: 'input', signalType: 'audio', connectorType: 'P10' },
    ],
  });

  // 1. Mic'd acoustic drum at BACK (50, 15) with dynamic mic count (e.g. 6 mics) -> peripheral route avoiding central core
  const micdDrumBack = makeTestEquipment({
    id: 'drum-back-micd',
    name: 'Bateria Acústica',
    category: 'instrumentos',
    symbol: 'drums',
    x: 50,
    y: 15,
    ports: [
      { id: 'kick', name: 'Bumbo', direction: 'output', signalType: 'mic', connectorType: 'XLR' },
      { id: 'snare', name: 'Caixa', direction: 'output', signalType: 'mic', connectorType: 'XLR' },
    ],
    drumConfig: { isMicd: true, micCount: 6, needsPower: false, powerCount: 0 },
  });
  const backDrumConn: ConnectionItem = {
    id: 'c-drum-back',
    sourceEquipmentId: micdDrumBack.id,
    sourcePortId: 'kick',
    destEquipmentId: centerMesa.id,
    destPortId: 'm-in1',
    signalType: 'mic',
    category: 'mic',
    cableType: 'XLR',
  };
  assert.equal(shouldPreferPeripheral(backDrumConn, micdDrumBack, centerMesa), true);
  const [routedBackDrum] = organizeCableRoutes([micdDrumBack, centerMesa], [backDrumConn]);
  const fullBackDrum = getFullRoute([micdDrumBack, centerMesa], routedBackDrum);
  assert.equal(
    hasSideCorridorPoint(fullBackDrum),
    true,
    `Mic'd drum at back should detour via side corridor (x<=28 or x>=72), got ${JSON.stringify(fullBackDrum)}`
  );
  assert.equal(
    routeIntersectsRect(fullBackDrum, CENTRAL_CORE_RECT),
    false,
    `Mic'd drum at back should avoid CENTRAL_CORE_RECT, got ${JSON.stringify(fullBackDrum)}`
  );

  // 2. Mic'd acoustic drum on SIDE (18, 38) -> center destination (66, 38): peripheral detour via back (y<=28) avoiding CENTRAL_CORE_RECT
  const micdDrumSide = makeTestEquipment({
    id: 'drum-side-micd',
    name: 'Bateria Lateral',
    category: 'instrumentos',
    symbol: 'drums',
    x: 18,
    y: 38,
    ports: [{ id: 'kick-s', name: 'Bumbo', direction: 'output', signalType: 'mic', connectorType: 'XLR' }],
    drumConfig: { isMicd: true, micCount: 4, needsPower: false, powerCount: 0 },
  });
  const centerMesaMid = { ...centerMesa, x: 66, y: 38 };
  const sideDrumConn: ConnectionItem = {
    id: 'c-drum-side',
    sourceEquipmentId: micdDrumSide.id,
    sourcePortId: 'kick-s',
    destEquipmentId: centerMesaMid.id,
    destPortId: 'm-in1',
    signalType: 'mic',
    category: 'mic',
    cableType: 'XLR',
  };
  assert.equal(shouldPreferPeripheral(sideDrumConn, micdDrumSide, centerMesaMid), true);
  const [routedSideDrum] = organizeCableRoutes([micdDrumSide, centerMesaMid], [sideDrumConn]);
  const fullSideDrum = getFullRoute([micdDrumSide, centerMesaMid], routedSideDrum);
  assert.equal(
    fullSideDrum.some(p => p.y <= STAGE_CENTRAL_BOUNDS.top),
    true,
    `Mic'd drum on side should detour via stage back (y<=28), got ${JSON.stringify(fullSideDrum)}`
  );
  assert.equal(
    routeIntersectsRect(fullSideDrum, CENTRAL_CORE_RECT),
    false,
    `Mic'd drum on side should avoid CENTRAL_CORE_RECT, got ${JSON.stringify(fullSideDrum)}`
  );

  // 3. Mic'd acoustic drum in CENTER (50, 38) -> center destination (50, 74): NO peripheral preference, direct path
  const micdDrumCenter = makeTestEquipment({
    id: 'drum-center-micd',
    name: 'Bateria Centro',
    category: 'instrumentos',
    symbol: 'drums',
    x: 50,
    y: 38,
    ports: [{ id: 'kick-c', name: 'Bumbo', direction: 'output', signalType: 'mic', connectorType: 'XLR' }],
    drumConfig: { isMicd: true, micCount: 5, needsPower: false, powerCount: 0 },
  });
  const centerDrumConn: ConnectionItem = {
    id: 'c-drum-center',
    sourceEquipmentId: micdDrumCenter.id,
    sourcePortId: 'kick-c',
    destEquipmentId: centerMesa.id,
    destPortId: 'm-in1',
    signalType: 'mic',
    category: 'mic',
    cableType: 'XLR',
  };
  assert.equal(shouldPreferPeripheral(centerDrumConn, micdDrumCenter, centerMesa), false);
  const [routedCenterDrum] = organizeCableRoutes([micdDrumCenter, centerMesa], [centerDrumConn]);
  const fullCenterDrum = getFullRoute([micdDrumCenter, centerMesa], routedCenterDrum);
  assert.equal(
    hasPeripheralPoint(fullCenterDrum),
    false,
    `Mic'd drum in center connecting to center should NOT detour to periphery, got ${JSON.stringify(fullCenterDrum)}`
  );

  // 4. NON-mic'd acoustic drum at BACK (50, 15) -> center destination (50, 72) with real audio connection:
  // Must NOT receive peripheral preference (even if micCount is inconsistently > 0 while isMicd is false).
  const unmicdDrumBack = makeTestEquipment({
    id: 'drum-back-dry',
    name: 'Bateria Acústica Seca',
    category: 'instrumentos',
    symbol: 'drums',
    x: 50,
    y: 15,
    ports: [{ id: 'aud-dry', name: 'Áudio', direction: 'output', signalType: 'audio', connectorType: 'P10' }],
    drumConfig: { isMicd: false, micCount: 3, needsPower: false, powerCount: 0 },
  });
  const dryDrumConn: ConnectionItem = {
    id: 'c-drum-dry',
    sourceEquipmentId: unmicdDrumBack.id,
    sourcePortId: 'aud-dry',
    destEquipmentId: centerMesa.id,
    destPortId: 'm-aud',
    signalType: 'audio',
    category: 'audio',
    cableType: 'P10',
  };
  assert.equal(shouldPreferPeripheral(dryDrumConn, unmicdDrumBack, centerMesa), false);
  const [routedDryDrum] = organizeCableRoutes([unmicdDrumBack, centerMesa], [dryDrumConn]);
  const fullDryDrum = getFullRoute([unmicdDrumBack, centerMesa], routedDryDrum);
  assert.equal(
    hasSideCorridorPoint(fullDryDrum),
    false,
    `Non-mic'd drum at back must take direct route instead of side detour, got ${JSON.stringify(fullDryDrum)}`
  );
  assert.equal(
    routeIntersectsRect(fullDryDrum, CENTRAL_CORE_RECT),
    true,
    `Non-mic'd drum at back should go straight through central axis, got ${JSON.stringify(fullDryDrum)}`
  );

  // 5. Acoustic drum POWER cable (even on non-mic'd drum at center) MUST still receive peripheral priority
  const outletBack = createPowerOutletEquipment({
    id: 'tom-drum-pwr',
    name: 'Tomada Fundo',
    socketsCount: 2,
    x: 50,
    y: 16,
  });
  const dryDrumCenter = makeTestEquipment({
    id: 'drum-center-dry-pwr',
    name: 'Bateria Centro AC',
    category: 'instrumentos',
    symbol: 'drums',
    x: 50,
    y: 68,
    ports: [{ id: 'd-pwr', name: 'AC', direction: 'input', signalType: 'power', connectorType: 'Tomada 2P+T' }],
    drumConfig: { isMicd: false, micCount: 0, needsPower: true, powerCount: 1 },
  });
  const drumPowerConn: ConnectionItem = {
    id: 'c-drum-pwr',
    sourceEquipmentId: outletBack.id,
    sourcePortId: outletBack.ports[0].id,
    destEquipmentId: dryDrumCenter.id,
    destPortId: 'd-pwr',
    signalType: 'power',
    category: 'energia',
    cableType: 'Cabo de força AC',
  };
  assert.equal(shouldPreferPeripheral(drumPowerConn, outletBack, dryDrumCenter), true);
  const [routedDrumPwr] = organizeCableRoutes([outletBack, dryDrumCenter], [drumPowerConn]);
  const fullDrumPwr = getFullRoute([outletBack, dryDrumCenter], routedDrumPwr);
  assert.equal(
    hasSideCorridorPoint(fullDrumPwr),
    true,
    `Power cable to non-mic'd drum should still route via peripheral side corridor, got ${JSON.stringify(fullDrumPwr)}`
  );
  assert.equal(
    routeIntersectsRect(fullDrumPwr, CENTRAL_CORE_RECT),
    false,
    `Power cable to drum should avoid CENTRAL_CORE_RECT, got ${JSON.stringify(fullDrumPwr)}`
  );
});

test('Spatial Priority (Fallback & Preservation): blocked periphery falls back cleanly, manual routes stay intact, and nearby center nodes avoid exaggerated detours', () => {
  const outlet = createPowerOutletEquipment({
    id: 'tom-fb',
    name: 'Tomada Fundo',
    socketsCount: 2,
    x: 50,
    y: 16,
  });
  const destCenter = makeTestEquipment({
    id: 'amp-fb',
    name: 'Amp Centro',
    category: 'amplificadores',
    symbol: 'amp',
    x: 50,
    y: 72,
    ports: [{ id: 'ac-in', name: 'AC', direction: 'input', signalType: 'power', connectorType: 'Tomada 2P+T' }],
  });
  const pwrConn: ConnectionItem = {
    id: 'c-fb-pwr',
    sourceEquipmentId: outlet.id,
    sourcePortId: outlet.ports[0].id,
    destEquipmentId: destCenter.id,
    destPortId: 'ac-in',
    signalType: 'power',
    category: 'energia',
    cableType: 'Cabo de força AC',
  };

  // Block both left and right peripheral corridors completely with avoid areas -> router must fall back to center cleanly
  const blockedSides: StageRouteArea[] = [
    { id: 'blk-l', label: 'Bloq Esq', kind: 'avoid', x: 0, y: 0, width: 32, height: 100 },
    { id: 'blk-r', label: 'Bloq Dir', kind: 'avoid', x: 68, y: 0, width: 32, height: 100 },
  ];
  const fallbackRes = organizeCableRoutesWithReport([outlet, destCenter], [pwrConn], false, undefined, {
    routeAreas: blockedSides,
  });
  assert.equal(fallbackRes.connections.length, 1);
  assert.equal(fallbackRes.report.routedCount, 1);
  assert.equal(fallbackRes.report.compromisedConnectionIds.length, 0);
  const fullFallback = getFullRoute([outlet, destCenter], fallbackRes.connections[0]);
  assert.equal(
    hasSideCorridorPoint(fullFallback),
    false,
    `When side corridors are blocked, power cable must fall back cleanly through available center, got ${JSON.stringify(fullFallback)}`
  );

  // Manual route must remain completely preserved when preserveManual is default (true)
  const manualWaypoints = [{ x: 50, y: 44 }, { x: 42, y: 44 }, { x: 42, y: 60 }];
  const manualPwrConn: ConnectionItem = {
    ...pwrConn,
    id: 'c-manual-pwr',
    waypoints: manualWaypoints,
    routeMode: 'manual',
  };
  const manualRes = organizeCableRoutesWithReport([outlet, destCenter], [manualPwrConn]);
  assert.equal(manualRes.report.preservedManualCount, 1);
  assert.deepEqual(manualRes.connections[0].waypoints, manualWaypoints);
  assert.equal(manualRes.connections[0].routeMode, 'manual');

  // Adjacent center equipment on power must NOT take an exaggerated stage-wide perimeter loop
  const closeA = createPowerOutletEquipment({ id: 'close-a', name: 'Tomada A', socketsCount: 2, x: 38, y: 50 });
  const closeB = makeTestEquipment({
    id: 'close-b',
    name: 'Pedal Centro',
    category: 'pedais',
    symbol: 'pedalboard',
    x: 58,
    y: 50,
    ports: [{ id: 'ac', name: 'AC', direction: 'input', signalType: 'power', connectorType: 'AC' }],
  });
  const closeConn: ConnectionItem = {
    id: 'c-close-pwr',
    sourceEquipmentId: closeA.id,
    sourcePortId: closeA.ports[0].id,
    destEquipmentId: closeB.id,
    destPortId: 'ac',
    signalType: 'power',
    category: 'energia',
    cableType: 'Cabo de força AC',
  };
  const [routedClose] = organizeCableRoutes([closeA, closeB], [closeConn]);
  const fullClose = getFullRoute([closeA, closeB], routedClose);
  const closeLen = measurePolylineLength(fullClose);
  assert.ok(
    closeLen < 35,
    `Adjacent center equipment power cable must avoid exaggerated perimeter loops (got length ${closeLen.toFixed(1)}, pts=${JSON.stringify(fullClose)})`
  );
});

function assertAllSegmentsOrthogonal(pts: Point2D[], context: string) {
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const dx = Math.abs(b.x - a.x);
    const dy = Math.abs(b.y - a.y);
    assert.ok(
      dx < 0.25 || dy < 0.25,
      `${context}: segment ${i} (${JSON.stringify(a)} -> ${JSON.stringify(b)}) must be orthogonal, got dx=${dx.toFixed(2)}, dy=${dy.toFixed(2)}`
    );
  }
}

function countSegmentCrossings(routes: Point2D[][]): number {
  let crossings = 0;
  for (let i = 0; i < routes.length; i++) {
    for (let j = i + 1; j < routes.length; j++) {
      const rA = routes[i];
      const rB = routes[j];
      for (let sa = 0; sa < rA.length - 1; sa++) {
        const a1 = rA[sa];
        const a2 = rA[sa + 1];
        const aHoriz = Math.abs(a1.y - a2.y) < 0.25;
        for (let sb = 0; sb < rB.length - 1; sb++) {
          const b1 = rB[sb];
          const b2 = rB[sb + 1];
          const bHoriz = Math.abs(b1.y - b2.y) < 0.25;
          if (aHoriz === bHoriz) continue;
          const h1 = aHoriz ? a1 : b1;
          const h2 = aHoriz ? a2 : b2;
          const v1 = aHoriz ? b1 : a1;
          const v2 = aHoriz ? b2 : a2;
          const hxMin = Math.min(h1.x, h2.x) + 0.1;
          const hxMax = Math.max(h1.x, h2.x) - 0.1;
          const hy = (h1.y + h2.y) / 2;
          const vyMin = Math.min(v1.y, v2.y) + 0.1;
          const vyMax = Math.max(v1.y, v2.y) - 0.1;
          const vx = (v1.x + v2.x) / 2;
          if (vx >= hxMin && vx <= hxMax && hy >= vyMin && hy <= vyMax) {
            crossings += 1;
          }
        }
      }
    }
  }
  return crossings;
}

function hasCollinearSegmentOverlap(rA: Point2D[], rB: Point2D[]): boolean {
  for (let sa = 0; sa < rA.length - 1; sa++) {
    const a1 = rA[sa];
    const a2 = rA[sa + 1];
    const aHoriz = Math.abs(a1.y - a2.y) < 0.25;
    const aVert = Math.abs(a1.x - a2.x) < 0.25;
    for (let sb = 0; sb < rB.length - 1; sb++) {
      const b1 = rB[sb];
      const b2 = rB[sb + 1];
      if (aHoriz && Math.abs(b1.y - b2.y) < 0.25 && Math.abs(a1.y - b1.y) < 0.35) {
        const minO = Math.max(Math.min(a1.x, a2.x), Math.min(b1.x, b2.x));
        const maxO = Math.min(Math.max(a1.x, a2.x), Math.max(b1.x, b2.x));
        if (maxO - minO > 1.2) return true;
      }
      if (aVert && Math.abs(b1.x - b2.x) < 0.25 && Math.abs(a1.x - b1.x) < 0.35) {
        const minO = Math.max(Math.min(a1.y, a2.y), Math.min(b1.y, b2.y));
        const maxO = Math.min(Math.max(a1.y, a2.y), Math.max(b1.y, b2.y));
        if (maxO - minO > 1.2) return true;
      }
    }
  }
  return false;
}

test('Dynamic Exit Points: back/side/blocked equipment exits through sides or back instead of forcing front exits', () => {
  // 1. Back-stage equipment (mixer at 50,15) connecting to center-front (50,72):
  // Dynamic selection must exit from left, right, or top — NEVER drop straight out the front ('bottom') border.
  const backMixer = makeTestEquipment({
    id: 'dyn-mixer',
    name: 'Mesa Fundo',
    category: 'pa',
    symbol: 'mixer',
    x: 50,
    y: 15,
  });
  const frontSnake = makeTestEquipment({
    id: 'dyn-snake',
    name: 'Medusa Frente',
    category: 'audio',
    symbol: 'interface',
    x: 50,
    y: 72,
  });
  const mixerConn: ConnectionItem = {
    id: 'c-dyn-mixer',
    sourceEquipmentId: backMixer.id,
    sourcePortId: 'dyn-mixer-out',
    destEquipmentId: frontSnake.id,
    destPortId: 'dyn-snake-in',
    signalType: 'audio',
    category: 'audio',
    cableType: 'XLR',
  };
  const [routedMixer] = organizeCableRoutes([backMixer, frontSnake], [mixerConn]);
  const mixerAnchors = getSmartConnectionAnchors(backMixer, frontSnake, routedMixer);
  assert.notEqual(
    mixerAnchors.source.side,
    'bottom',
    `Back-stage mixer routing peripherally should exit side or top instead of front ('bottom'), got ${mixerAnchors.source.side} with waypoints ${JSON.stringify(routedMixer.waypoints)}`
  );
  assertAllSegmentsOrthogonal(getFullRoute([backMixer, frontSnake], routedMixer), 'Back mixer route');

  // 2. Side-stage non-instrument (18, 38) -> center monitor (66, 38) should exit top/left/bottom instead of right toward center
  const sideIface = makeTestEquipment({
    id: 'dyn-iface',
    name: 'Interface Lateral',
    category: 'audio',
    symbol: 'interface',
    x: 18,
    y: 38,
  });
  const midMonitor = makeTestEquipment({
    id: 'dyn-mon',
    name: 'Monitor Meio',
    category: 'monitores',
    symbol: 'monitor',
    x: 66,
    y: 38,
  });
  const sideConn: ConnectionItem = {
    id: 'c-dyn-side',
    sourceEquipmentId: sideIface.id,
    sourcePortId: 'dyn-iface-out',
    destEquipmentId: midMonitor.id,
    destPortId: 'dyn-mon-in',
    signalType: 'audio',
    category: 'audio',
    cableType: 'XLR',
  };
  const [routedSide] = organizeCableRoutes([sideIface, midMonitor], [sideConn]);
  const sideAnchors = getSmartConnectionAnchors(sideIface, midMonitor, routedSide);
  assert.notEqual(
    sideAnchors.source.side,
    'right',
    `Side equipment routing via back corridor should not force center-facing ('right') exit, got ${sideAnchors.source.side}`
  );
  assertAllSegmentsOrthogonal(getFullRoute([sideIface, midMonitor], routedSide), 'Side interface route');

  // 3. Center instrument with an avoid/obstacle directly in front of its bottom face picks a clean side exit
  const centerAmp = makeTestEquipment({
    id: 'dyn-amp',
    name: 'Amp Guitarra',
    category: 'amplificadores',
    symbol: 'amp',
    x: 50,
    y: 44,
    widthPct: 20, // wide resized amp
    heightPct: 10,
  } as any);
  // Note: make sure explicit widthPct/heightPct works on resized cards
  const resizedAmp: EquipmentItem = { ...centerAmp, widthPct: 22, heightPct: 10 };
  const frontDest = makeTestEquipment({
    id: 'dyn-front-pa',
    name: 'PA Frente',
    category: 'pa',
    symbol: 'pa',
    x: 50,
    y: 80,
  });
  const blockerAhead: StageRouteArea[] = [
    { id: 'blk-front', label: 'Cantor', kind: 'avoid', x: 40, y: 51, width: 20, height: 18 },
  ];
  const ampConn: ConnectionItem = {
    id: 'c-dyn-amp',
    sourceEquipmentId: resizedAmp.id,
    sourcePortId: 'dyn-amp-out',
    destEquipmentId: frontDest.id,
    destPortId: 'dyn-front-pa-in',
    signalType: 'audio',
    category: 'audio',
    cableType: 'XLR',
  };
  const [routedAmp] = organizeCableRoutes([resizedAmp, frontDest], [ampConn], false, undefined, {
    routeAreas: blockerAhead,
  });
  const ampAnchors = getSmartConnectionAnchors(resizedAmp, frontDest, routedAmp);
  assert.ok(
    ampAnchors.source.side === 'left' || ampAnchors.source.side === 'right',
    `Amp with obstacle directly ahead should exit via side border, got ${ampAnchors.source.side}`
  );
  assertAllSegmentsOrthogonal(getFullRoute([resizedAmp, frontDest], routedAmp), 'Blocked front amp');

  // 4. Close direct musical instruments with clear sightline still choose facing borders cleanly
  const guitar = makeTestEquipment({
    id: 'dyn-guit',
    name: 'Guitarra',
    category: 'instrumentos',
    symbol: 'guitar',
    x: 36,
    y: 62,
  });
  const pedal = makeTestEquipment({
    id: 'dyn-pedal',
    name: 'Pedaleira',
    category: 'pedais',
    symbol: 'pedalboard',
    x: 56,
    y: 62,
  });
  const gpConn: ConnectionItem = {
    id: 'c-dyn-gp',
    sourceEquipmentId: guitar.id,
    sourcePortId: 'dyn-guit-out',
    destEquipmentId: pedal.id,
    destPortId: 'dyn-pedal-in',
    signalType: 'instrument',
    cableType: 'P10',
  };
  const [routedGP] = organizeCableRoutes([guitar, pedal], [gpConn]);
  const gpAnchors = getSmartConnectionAnchors(guitar, pedal, routedGP);
  assert.equal(gpAnchors.source.side, 'right');
  assert.equal(gpAnchors.dest.side, 'left');
});


test('Signal Fan-out: one mixer routes four outputs to destinations in different stage regions without merging cable paths', () => {
  const mixer = makeTestEquipment({
    id: 'fanout-mixer',
    name: 'Mesa de Som',
    category: 'pa',
    symbol: 'mixer',
    x: 50,
    y: 48,
    ports: [
      { id: 'out-nw', name: 'Out NW', direction: 'output', signalType: 'audio', connectorType: 'XLR' },
      { id: 'out-ne', name: 'Out NE', direction: 'output', signalType: 'audio', connectorType: 'XLR' },
      { id: 'out-sw', name: 'Out SW', direction: 'output', signalType: 'audio', connectorType: 'XLR' },
      { id: 'out-se', name: 'Out SE', direction: 'output', signalType: 'audio', connectorType: 'XLR' },
    ],
  });
  const destinations = [
    makeTestEquipment({
      id: 'fanout-nw', name: 'Snake Fundo Esq', category: 'audio', symbol: 'interface', x: 15, y: 18,
      ports: [{ id: 'in', name: 'In', direction: 'input', signalType: 'audio', connectorType: 'XLR' }],
    }),
    makeTestEquipment({
      id: 'fanout-ne', name: 'Amplificador Fundo Dir', category: 'amplificadores', symbol: 'amp', x: 85, y: 18,
      ports: [{ id: 'in', name: 'In', direction: 'input', signalType: 'audio', connectorType: 'XLR' }],
    }),
    makeTestEquipment({
      id: 'fanout-sw', name: 'Monitor Frente Esq', category: 'monitores', symbol: 'monitor', x: 15, y: 78,
      ports: [{ id: 'in', name: 'In', direction: 'input', signalType: 'audio', connectorType: 'XLR' }],
    }),
    makeTestEquipment({
      id: 'fanout-se', name: 'Monitor Frente Dir', category: 'monitores', symbol: 'monitor', x: 85, y: 78,
      ports: [{ id: 'in', name: 'In', direction: 'input', signalType: 'audio', connectorType: 'XLR' }],
    }),
  ];
  const equipments = [mixer, ...destinations];
  const connections: ConnectionItem[] = destinations.map((dest, idx) => ({
    id: `fanout-signal-${idx + 1}`,
    label: `Saída ${idx + 1}`,
    sourceEquipmentId: mixer.id,
    sourcePortId: mixer.ports[idx].id,
    destEquipmentId: dest.id,
    destPortId: 'in',
    signalType: 'audio',
    category: 'audio',
    cableType: 'XLR',
    color: ['#10b981', '#06b6d4', '#3b82f6', '#8b5cf6'][idx],
  }));

  const { connections: organized, report } = organizeCableRoutesWithReport(equipments, connections);
  assert.equal(report.routedCount, 4, 'All four mixer outputs must receive an automatic route');
  assert.equal(report.compromisedConnectionIds.length, 0, 'Fan-out routes should not intersect equipment obstacles');
  assert.deepEqual(
    organized.map(conn => conn.id).sort(),
    connections.map(conn => conn.id).sort(),
    'Every cable must remain a distinct connection'
  );

  const rendered = buildRenderedRoutes(equipments, organized);
  const routes = connections.map(conn => rendered.get(conn.id)!.fullPointsPct);

  routes.forEach((route, idx) => {
    assert.ok(route.length >= 2, `Fan-out cable ${idx + 1} must have a complete route`);
    assertAllSegmentsOrthogonal(route, `Fan-out cable ${idx + 1}`);
  });

  const sourceAnchors = new Set(routes.map(route => `${route[0].x.toFixed(2)},${route[0].y.toFixed(2)}`));
  const destinationAnchors = new Set(routes.map(route => {
    const point = route[route.length - 1];
    return `${point.x.toFixed(2)},${point.y.toFixed(2)}`;
  }));
  assert.equal(sourceAnchors.size, 4, 'All four mixer outputs must use distinct source anchor points');
  assert.equal(destinationAnchors.size, 4, 'All four destinations must use distinct input anchor points');

  for (let i = 0; i < routes.length; i++) {
    for (let j = i + 1; j < routes.length; j++) {
      assert.equal(
        hasCollinearSegmentOverlap(routes[i], routes[j]),
        false,
        `Fan-out cables ${i + 1} and ${j + 1} must not merge into a shared line: ${JSON.stringify(routes[i])} vs ${JSON.stringify(routes[j])}`
      );
    }
  }

  assert.equal(
    countSegmentCrossings(routes),
    0,
    `Four-way signal fan-out should avoid geometric crossings: ${JSON.stringify(routes)}`
  );

  // Move the mixer and all destinations, then force a fresh automatic organization.
  const movedEquipments = equipments.map(eq => {
    const movedPositions: Record<string, { x: number; y: number }> = {
      'fanout-mixer': { x: 48, y: 54 },
      'fanout-nw': { x: 10, y: 24 },
      'fanout-ne': { x: 90, y: 30 },
      'fanout-sw': { x: 22, y: 84 },
      'fanout-se': { x: 78, y: 82 },
    };
    return { ...eq, ...movedPositions[eq.id] };
  });
  const movedResult = organizeCableRoutesWithReport(
    movedEquipments,
    organized,
    false,
    undefined,
    { preserveManual: false }
  );
  assert.equal(movedResult.report.routedCount, 4, 'All four cables must reroute after equipment moves');
  assert.equal(movedResult.report.compromisedConnectionIds.length, 0);
  assert.deepEqual(
    movedResult.connections.map(conn => conn.id).sort(),
    connections.map(conn => conn.id).sort(),
    'Moving equipment must not change cable identities'
  );

  const movedRendered = buildRenderedRoutes(movedEquipments, movedResult.connections);
  const movedRoutes = connections.map(conn => movedRendered.get(conn.id)!.fullPointsPct);
  movedRoutes.forEach((route, idx) => {
    assert.ok(route.length >= 2, `Moved fan-out cable ${idx + 1} must keep a complete route`);
    assertAllSegmentsOrthogonal(route, `Moved fan-out cable ${idx + 1}`);
  });

  const movedSourceAnchors = new Set(movedRoutes.map(route => `${route[0].x.toFixed(2)},${route[0].y.toFixed(2)}`));
  assert.equal(movedSourceAnchors.size, 4, 'Moved mixer outputs must remain on distinct source anchors');
  for (let i = 0; i < movedRoutes.length; i++) {
    for (let j = i + 1; j < movedRoutes.length; j++) {
      assert.equal(
        hasCollinearSegmentOverlap(movedRoutes[i], movedRoutes[j]),
        false,
        `Moved fan-out cables ${i + 1} and ${j + 1} must not overlap collinearly`
      );
    }
  }
  assert.equal(
    countSegmentCrossings(movedRoutes),
    0,
    `Moved fan-out should remain crossing-free: ${JSON.stringify(movedRoutes)}`
  );
});

test('Parallel Cable Organization: 4 drum mic cables form non-overlapping, zero-crossing parallel tracks with consistent spacing', () => {
  const micdDrumBack = makeTestEquipment({
    id: 'par-drum',
    name: 'Bateria Acústica',
    category: 'instrumentos',
    symbol: 'drums',
    x: 50,
    y: 15,
    ports: [
      { id: 'm1', name: 'Bumbo', direction: 'output', signalType: 'mic', connectorType: 'XLR' },
      { id: 'm2', name: 'Caixa', direction: 'output', signalType: 'mic', connectorType: 'XLR' },
      { id: 'm3', name: 'Over L', direction: 'output', signalType: 'mic', connectorType: 'XLR' },
      { id: 'm4', name: 'Over R', direction: 'output', signalType: 'mic', connectorType: 'XLR' },
    ],
    drumConfig: { isMicd: true, micCount: 4, needsPower: false, powerCount: 0 },
  });
  const centerMixer = makeTestEquipment({
    id: 'par-mixer',
    name: 'Mesa de Som',
    category: 'pa',
    symbol: 'mixer',
    x: 50,
    y: 74,
    ports: [
      { id: 'in1', name: 'Ch 1', direction: 'input', signalType: 'mic', connectorType: 'XLR' },
      { id: 'in2', name: 'Ch 2', direction: 'input', signalType: 'mic', connectorType: 'XLR' },
      { id: 'in3', name: 'Ch 3', direction: 'input', signalType: 'mic', connectorType: 'XLR' },
      { id: 'in4', name: 'Ch 4', direction: 'input', signalType: 'mic', connectorType: 'XLR' },
    ],
  });

  const conns: ConnectionItem[] = [1, 2, 3, 4].map(i => ({
    id: `drum-mic-${i}`,
    label: `Mic ${i}`,
    sourceEquipmentId: micdDrumBack.id,
    sourcePortId: `m${i}`,
    destEquipmentId: centerMixer.id,
    destPortId: `in${i}`,
    signalType: 'mic',
    category: 'mic',
    cableType: 'XLR',
    color: ['#10b981', '#06b6d4', '#3b82f6', '#8b5cf6'][i - 1],
  }));

  const { connections: organized, report } = organizeCableRoutesWithReport(
    [micdDrumBack, centerMixer],
    conns
  );
  assert.equal(report.routedCount, 4);
  assert.equal(report.compromisedConnectionIds.length, 0);

  const rendered = buildRenderedRoutes([micdDrumBack, centerMixer], organized);
  const routes = organized.map(c => rendered.get(c.id)!.fullPointsPct);

  // 1. All routes remain peripheral (avoid central performance core), strictly orthogonal, and preserve visual identity
  routes.forEach((full, idx) => {
    assertAllSegmentsOrthogonal(full, `Drum mic ${idx + 1}`);
    assert.equal(
      routeIntersectsRect(full, CENTRAL_CORE_RECT),
      false,
      `Parallel drum mic ${idx + 1} must still avoid CENTRAL_CORE_RECT: ${JSON.stringify(full)}`
    );
    assert.equal(organized[idx].color, conns[idx].color);
    assert.equal(organized[idx].category, 'mic');
  });

  // 2. Distinct anchors on source and destination (never merged onto a single line)
  const srcPoints = new Set(routes.map(r => `${r[0].x},${r[0].y}`));
  const dstPoints = new Set(routes.map(r => `${r[r.length - 1].x},${r[r.length - 1].y}`));
  assert.equal(srcPoints.size, 4, 'All 4 drum mics must exit at distinct border anchor points');
  assert.equal(dstPoints.size, 4, 'All 4 drum mics must enter at distinct mixer anchor points');

  // 3. Zero full collinear overlaps between any pair of routes
  for (let i = 0; i < routes.length; i++) {
    for (let j = i + 1; j < routes.length; j++) {
      assert.equal(
        hasCollinearSegmentOverlap(routes[i], routes[j]),
        false,
        `Drum mics ${i + 1} and ${j + 1} overlapped collinearly: ${JSON.stringify(routes[i])} vs ${JSON.stringify(routes[j])}`
      );
    }
  }

  // 4. Zero geometric crossings across the parallel bundle
  const geomCrossings = countSegmentCrossings(routes);
  assert.equal(
    geomCrossings,
    0,
    `4 parallel drum mics between same source and mixer should have 0 crossings, got ${geomCrossings}: ${JSON.stringify(routes)}`
  );
  let renderedCrossings = 0;
  rendered.forEach(g => {
    renderedCrossings += g.crossingCount;
  });
  assert.equal(renderedCrossings, 0);

  // 5. Consistent small parallel track spacing along vertical side corridors (all 4 share same corridor wing, spaced ~1.25% apart)
  const verticalTrunkXs = routes
    .map(r => {
      let longestLen = -1;
      let trunkX = 0;
      for (let k = 0; k < r.length - 1; k++) {
        if (Math.abs(r[k].x - r[k + 1].x) < 0.25) {
          const dy = Math.abs(r[k + 1].y - r[k].y);
          if (dy > longestLen) {
            longestLen = dy;
            trunkX = r[k].x;
          }
        }
      }
      return trunkX;
    })
    .sort((a, b) => a - b);

  for (let i = 0; i < verticalTrunkXs.length - 1; i++) {
    const gap = verticalTrunkXs[i + 1] - verticalTrunkXs[i];
    assert.ok(
      gap >= 1.0 && gap <= 3.75,
      `Adjacent parallel trunks should have small consistent spacing (1.0..3.75%), got gap=${gap.toFixed(2)} in [${verticalTrunkXs.join(', ')}]`
    );
  }
});

test('Parallel Cable Organization: power cables share peripheral corridor in neat parallel bundle and peel smoothly to diverging destinations', () => {
  const outlet = createPowerOutletEquipment({
    id: 'par-tom',
    name: 'Tomada Fundo Esq',
    socketsCount: 4,
    x: 16,
    y: 20,
  });
  const makeGear = (id: string, name: string, x: number, y: number): EquipmentItem => ({
    ...makeTestEquipment({ id, name, category: 'amplificadores', symbol: 'amp', x, y }),
    ports: [{ id: `${id}-ac`, name: 'AC', direction: 'input', signalType: 'power', connectorType: 'AC' }],
  });

  const ampMid = makeGear('p-amp-1', 'Amp Back', 72, 16);
  const ampRight = makeGear('p-amp-2', 'Amp Dir', 86, 26);
  const wedgeRight = makeGear('p-mon-3', 'Monitor Dir', 86, 48);

  const eqs = [outlet, ampMid, ampRight, wedgeRight];
  const conns: ConnectionItem[] = [ampMid, ampRight, wedgeRight].map((dst, idx) => ({
    id: `pwr-bundle-${idx + 1}`,
    label: `AC ${idx + 1}`,
    sourceEquipmentId: outlet.id,
    sourcePortId: outlet.ports[idx].id,
    destEquipmentId: dst.id,
    destPortId: `${dst.id}-ac`,
    signalType: 'power',
    category: 'energia',
    cableType: 'Cabo de força AC',
  }));

  const organized = organizeCableRoutes(eqs, conns);
  const rendered = buildRenderedRoutes(eqs, organized);
  const routes = organized.map(c => rendered.get(c.id)!.fullPointsPct);

  // Verify orthogonality, zero central core invasion, and zero collinear overlaps
  routes.forEach((full, idx) => {
    assertAllSegmentsOrthogonal(full, `Power bundle ${idx + 1}`);
    assert.equal(routeIntersectsRect(full, CENTRAL_CORE_RECT), false);
  });

  for (let i = 0; i < routes.length; i++) {
    for (let j = i + 1; j < routes.length; j++) {
      assert.equal(
        hasCollinearSegmentOverlap(routes[i], routes[j]),
        false,
        `Power routes ${i + 1} and ${j + 1} overlapped collinearly`
      );
    }
  }

  // Verify horizontal corridor tracks along the back run neatly in parallel with small bounded gap
  const backRunYs = routes.map(r => {
    let bestLen = -1;
    let bestY = 0;
    for (let k = 0; k < r.length - 1; k++) {
      if (Math.abs(r[k].y - r[k + 1].y) < 0.25) {
        const dx = Math.abs(r[k + 1].x - r[k].x);
        if (dx > bestLen) {
          bestLen = dx;
          bestY = r[k].y;
        }
      }
    }
    return bestY;
  }).sort((a, b) => a - b);

  const totalBundleSpread = backRunYs[backRunYs.length - 1] - backRunYs[0];
  assert.ok(
    totalBundleSpread >= 2.0 && totalBundleSpread <= 12.0,
    `3 shared-corridor power cables should bundle tightly within 2..12% stage height, got ${totalBundleSpread.toFixed(2)} ([${backRunYs.join(', ')}])`
  );
});
