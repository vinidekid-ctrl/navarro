import {
  AcousticGuitarConfig,
  ConnectionCategory,
  ConnectionItem,
  DrumConfiguration,
  EquipmentItem,
  EquipmentPort,
  EquipmentSymbol,
  HouseInfrastructure,
  RiderState,
  RiderTemplate,
  ShowDetails,
  SignalType,
} from '../types';
import { DEFAULT_CATEGORIES, DEFAULT_CONNECTION_STYLES } from './defaults';
import {
  createAcousticGuitarPorts,
  createDrumMicPorts,
  createPowerInputPorts,
  createPowerOutletSockets,
  formatAcousticGuitarIdentification,
} from '../utils/connectionLogic';
import { organizeCableRoutesWithReport } from '../utils/cableRouting';

interface SimpleEqSpec {
  id: string;
  name: string;
  category: string;
  symbol: EquipmentSymbol;
  owner: 'artista' | 'casa';
  x: number;
  y: number;
  identification?: string;
  group?: string;
  scale?: number;
  color?: string;
  requiresPower?: boolean;
  powerCount?: number;
  powerSocketsCount?: number;
  drumConfig?: DrumConfiguration;
  acousticGuitarConfig?: AcousticGuitarConfig;
  ports?: EquipmentPort[];
  notes?: string;
}

function makeEq(spec: SimpleEqSpec): EquipmentItem {
  const ports: EquipmentPort[] = spec.ports ? spec.ports.map(p => ({ ...p })) : [];

  if (ports.length === 0) {
    if (spec.symbol === 'power') {
      ports.push(...createPowerOutletSockets(spec.id, spec.powerSocketsCount ?? 4));
    } else if (spec.symbol === 'drums') {
      const dCfg = spec.drumConfig ?? { needsPower: false, powerCount: 0, isMicd: true, micCount: 4 };
      if (dCfg.isMicd && dCfg.micCount > 0) {
        ports.push(...createDrumMicPorts(spec.id, dCfg.micCount));
      }
      if (dCfg.needsPower && dCfg.powerCount > 0) {
        ports.push(...createPowerInputPorts(spec.id, dCfg.powerCount));
      }
    } else if (spec.symbol === 'guitar' && spec.acousticGuitarConfig) {
      ports.push(...createAcousticGuitarPorts(spec.id, spec.acousticGuitarConfig));
    } else if (spec.symbol === 'guitar' || spec.symbol === 'bass') {
      ports.push({
        id: `p-${spec.id}-out`,
        name: 'Saída P10',
        direction: 'output',
        signalType: 'instrument',
        connectorType: 'P10',
      });
    } else if (spec.symbol === 'microphone') {
      ports.push({
        id: `p-${spec.id}-out`,
        name: 'XLR Out',
        direction: 'output',
        signalType: 'mic',
        connectorType: 'XLR',
      });
    } else if (spec.symbol === 'pedalboard') {
      ports.push(
        { id: `p-${spec.id}-in`, name: 'Entrada P10', direction: 'input', signalType: 'instrument', connectorType: 'P10' },
        { id: `p-${spec.id}-out`, name: 'Saída P10', direction: 'output', signalType: 'instrument', connectorType: 'P10' }
      );
    } else if (spec.symbol === 'amp') {
      ports.push(
        { id: `p-${spec.id}-in`, name: 'Entrada P10', direction: 'input', signalType: 'instrument', connectorType: 'P10' },
        { id: `p-${spec.id}-di`, name: 'Saída DI (XLR)', direction: 'output', signalType: 'mic', connectorType: 'XLR' }
      );
    } else if (spec.symbol === 'di') {
      ports.push(
        { id: `p-${spec.id}-in`, name: 'Entrada P10', direction: 'input', signalType: 'instrument', connectorType: 'P10' },
        { id: `p-${spec.id}-out`, name: 'Saída XLR', direction: 'output', signalType: 'mic', connectorType: 'XLR' }
      );
    } else if (spec.symbol === 'keyboard') {
      ports.push(
        { id: `p-${spec.id}-out`, name: 'Saída L/R', direction: 'output', signalType: 'line', connectorType: 'P10' },
        { id: `p-${spec.id}-usb`, name: 'USB MIDI', direction: 'output', signalType: 'usb', connectorType: 'USB-B' }
      );
    } else if (spec.symbol === 'laptop') {
      ports.push(
        { id: `p-${spec.id}-usb`, name: 'USB Host', direction: 'input', signalType: 'usb', connectorType: 'USB-C' },
        { id: `p-${spec.id}-out`, name: 'Saída P2 / USB', direction: 'output', signalType: 'usb', connectorType: 'USB-C' }
      );
    } else if (spec.symbol === 'pad') {
      ports.push(
        { id: `p-${spec.id}-usb`, name: 'USB Out', direction: 'output', signalType: 'usb', connectorType: 'USB-B' },
        { id: `p-${spec.id}-out`, name: 'Saída L/R', direction: 'output', signalType: 'line', connectorType: 'P10' }
      );
    } else if (spec.symbol === 'interface') {
      ports.push(
        { id: `p-${spec.id}-in`, name: 'USB Host', direction: 'input', signalType: 'usb', connectorType: 'USB-C' },
        { id: `p-${spec.id}-mic`, name: 'In Mic/Linha', direction: 'input', signalType: 'mic', connectorType: 'XLR' },
        { id: `p-${spec.id}-out`, name: 'Master Out L/R', direction: 'output', signalType: 'line', connectorType: 'P10' }
      );
    } else if (spec.symbol === 'monitor') {
      ports.push({
        id: `p-${spec.id}-in`,
        name: 'Mix In',
        direction: 'input',
        signalType: 'line',
        connectorType: 'XLR',
      });
    }

    if (spec.requiresPower && spec.symbol !== 'power' && spec.symbol !== 'drums') {
      ports.push(...createPowerInputPorts(spec.id, spec.powerCount ?? 1));
    }
  }

  const defaultColor =
    spec.color ||
    (spec.symbol === 'power'
      ? spec.owner === 'casa'
        ? '#dc2626'
        : '#f97316'
      : spec.owner === 'casa'
      ? '#0f766e'
      : '#2563eb');

  return {
    id: spec.id,
    name: spec.name,
    category: spec.category,
    symbol: spec.symbol,
    quantity: 1,
    identification:
      spec.identification ??
      (spec.acousticGuitarConfig
        ? formatAcousticGuitarIdentification(spec.acousticGuitarConfig)
        : spec.symbol === 'power'
        ? `${spec.powerSocketsCount ?? 4} entradas AC`
        : ''),
    group: spec.group,
    owner: spec.owner,
    x: spec.x,
    y: spec.y,
    scale: spec.scale ?? 0.9,
    rotation: 0,
    positioned: true,
    color: defaultColor,
    requiresPower: spec.symbol === 'power' ? false : Boolean(spec.requiresPower),
    powerCount: spec.symbol === 'power' ? 0 : spec.requiresPower ? (spec.powerCount ?? 1) : 0,
    powerSocketsCount: spec.symbol === 'power' ? (spec.powerSocketsCount ?? 4) : undefined,
    drumConfig: spec.drumConfig,
    acousticGuitarConfig: spec.acousticGuitarConfig,
    ports,
    notes: spec.notes,
  };
}

function makeMixer(
  id: string,
  name: string,
  x: number,
  y: number,
  xlrChannels: number,
  lineP10Channels: number,
  auxReturns: number,
  identification: string
): EquipmentItem {
  const ports: EquipmentPort[] = [];
  for (let i = 1; i <= xlrChannels; i++) {
    ports.push({
      id: `p-${id}-xlr-${i}`,
      name: `Ch ${i} XLR`,
      direction: 'input',
      signalType: 'mic',
      connectorType: 'XLR',
    });
  }
  for (let i = 1; i <= lineP10Channels; i++) {
    ports.push({
      id: `p-${id}-line-${i}`,
      name: `Linha P10 ${i}`,
      direction: 'input',
      signalType: 'line',
      connectorType: 'P10',
    });
  }
  for (let i = 1; i <= auxReturns; i++) {
    ports.push({
      id: `p-${id}-aux-${i}`,
      name: auxReturns === 1 ? 'Envio Retorno' : `Aux ${i}`,
      direction: 'output',
      signalType: 'line',
      connectorType: 'XLR',
    });
  }
  ports.push(...createPowerInputPorts(id, 1));

  return makeEq({
    id,
    name,
    category: 'pa',
    symbol: 'mixer',
    owner: 'casa',
    x,
    y,
    scale: 0.95,
    identification,
    requiresPower: true,
    powerCount: 1,
    ports,
  });
}

function makeConn(
  id: string,
  src: EquipmentItem,
  srcPortId: string,
  dst: EquipmentItem,
  dstPortId: string,
  signalType: SignalType,
  category: ConnectionCategory,
  cableType: string,
  notes?: string
): ConnectionItem {
  return {
    id,
    label: `${src.name.split(' ')[0]} → ${dst.name.split(' ')[0]}`,
    sourceEquipmentId: src.id,
    sourcePortId: srcPortId,
    destEquipmentId: dst.id,
    destPortId: dstPortId,
    signalType,
    category,
    cableType,
    notes,
  };
}

function buildState(params: {
  showDetails: Partial<ShowDetails> & { artistName: string; showName: string; lineUp: string; musiciansCount: number };
  equipments: EquipmentItem[];
  connections: ConnectionItem[];
  houseInfra: Partial<HouseInfrastructure>;
}): RiderState {
  const routed = organizeCableRoutesWithReport(params.equipments, params.connections, false);
  return {
    showDetails: {
      artistName: params.showDetails.artistName,
      showName: params.showDetails.showName,
      lineUp: params.showDetails.lineUp,
      musiciansCount: params.showDetails.musiciansCount,
      venueOrEvent: params.showDetails.venueOrEvent ?? 'Palco Principal / Evento',
      contactName: params.showDetails.contactName ?? 'Produção Técnica',
      contactPhone: params.showDetails.contactPhone ?? '',
      contactEmail: params.showDetails.contactEmail ?? '',
      contactSocial: params.showDetails.contactSocial ?? '',
      durationMinutes: params.showDetails.durationMinutes ?? 75,
      setupTimeMinutes: params.showDetails.setupTimeMinutes ?? 25,
      soundCheckMinutes: params.showDetails.soundCheckMinutes ?? 35,
      scheduleNotes: params.showDetails.scheduleNotes ?? '',
      stageDisposition: params.showDetails.stageDisposition ?? '',
      accentColor: params.showDetails.accentColor ?? '#1db954',
      notes: params.showDetails.notes ?? '',
      bureaucracyNotes: params.showDetails.bureaucracyNotes ?? '',
    },
    categories: DEFAULT_CATEGORIES.map(c => ({ ...c })),
    equipments: params.equipments,
    connections: routed.connections,
    connectionStyles: DEFAULT_CONNECTION_STYLES.map(s => ({ ...s })),
    houseInfra: {
      paChannelsRequired: params.houseInfra.paChannelsRequired ?? 4,
      paDescription: params.houseInfra.paDescription ?? '',
      monitorsRequired: params.houseInfra.monitorsRequired ?? 1,
      monitorMixesCount: params.houseInfra.monitorMixesCount ?? 1,
      monitorsDescription: params.houseInfra.monitorsDescription ?? '',
      stageDimensions: params.houseInfra.stageDimensions ?? '6m x 4m (mínimo sugerido)',
      stageNotes: params.houseInfra.stageNotes ?? '',
      powerDrops: params.houseInfra.powerDrops ?? 'Pontos de energia 110V/220V aterrados próximos ao equipamento.',
      powerVoltage: params.houseInfra.powerVoltage ?? 'confirmar voltagem no local',
      risersCount: params.houseInfra.risersCount ?? null,
      risersDimensions: params.houseInfra.risersDimensions ?? '',
      standsCount: params.houseInfra.standsCount ?? 2,
      additionalRequests: params.houseInfra.additionalRequests ?? '',
      customRequirements: params.houseInfra.customRequirements ?? [],
    },
    stageConfig: {
      showGrid: true,
      snapToGrid: true,
      gridStepPercent: 5,
      compactMode: false,
      showGroupBoxes: true,
      showCableLabels: true,
    },
    stageElements: [],
    activeTab: 'mapa',
    demoLoaded: false,
  };
}

function buildAcousticSoloTemplate(opts: {
  id: string;
  name: string;
  complexity: RiderTemplate['complexity'];
  formationDescription: string;
  configuredSummary: string;
  guitarConfig: AcousticGuitarConfig;
}): RiderTemplate {
  const cfg = opts.guitarConfig;
  const mic = makeEq({
    id: 'eq-mic-voz',
    name: 'Microfone Voz',
    category: 'microfones',
    symbol: 'microphone',
    owner: 'artista',
    x: 42,
    y: 44,
    identification: 'Pedestal girafa',
  });
  const violao = makeEq({
    id: 'eq-violao',
    name: 'Violão',
    category: 'instrumentos',
    symbol: 'guitar',
    owner: 'artista',
    x: 58,
    y: 44,
    acousticGuitarConfig: cfg,
  });
  const mon = makeEq({
    id: 'eq-mon-1',
    name: 'Retorno de palco',
    category: 'monitores',
    symbol: 'monitor',
    owner: 'casa',
    x: 50,
    y: 72,
    identification: 'Cunha frontal',
    requiresPower: true,
    powerCount: 1,
  });
  const outlet = makeEq({
    id: 'eq-tomada-a',
    name: 'Tomada A',
    category: 'energia',
    symbol: 'power',
    owner: 'casa',
    x: 18,
    y: 26,
    powerSocketsCount: 3,
  });

  const needsDi = (cfg.captureMethod === 'line' || cfg.captureMethod === 'both') && Boolean(cfg.useDI);
  const diBox = needsDi
    ? makeEq({
        id: `eq-ag-di-${violao.id}`,
        name: 'Direct Box (DI) — Violão',
        category: 'audio',
        symbol: 'di',
        owner: 'casa',
        x: 68,
        y: 56,
        identification: 'Passivo / Ativo',
      })
    : null;

  const micPorts = violao.ports.filter(p => p.signalType === 'mic');
  const linePort = violao.ports.find(p => p.signalType === 'instrument');
  const xlrNeeded = 1 + micPorts.length + (needsDi ? 1 : 0);
  const p10Needed = !needsDi && linePort ? 1 : 0;

  const mesa = makeMixer(
    'eq-mesa',
    'Mesa de Som / P.A.',
    22,
    72,
    Math.max(2, xlrNeeded),
    Math.max(1, p10Needed),
    1,
    `${xlrNeeded + p10Needed} ch · 1 envio aux`
  );

  const conns: ConnectionItem[] = [
    makeConn('c-voz', mic, mic.ports[0].id, mesa, `p-${mesa.id}-xlr-1`, 'mic', 'mic', 'XLR - XLR'),
  ];

  let nextXlrIdx = 2;
  micPorts.forEach((mp, idx) => {
    const chId = `p-${mesa.id}-xlr-${nextXlrIdx++}`;
    conns.push(
      makeConn(
        `c-ag-mic-${idx + 1}`,
        violao,
        mp.id,
        mesa,
        chId,
        'mic',
        'mic',
        'XLR - XLR',
        cfg.requiresPhantomPower ? 'Phantom power (+48V) necessário' : 'Microfonação do violão'
      )
    );
  });

  if (linePort) {
    if (diBox) {
      conns.push(
        makeConn('c-ag-to-di', violao, linePort.id, diBox, diBox.ports[0].id, 'instrument', 'audio', 'Cabo P10 (TS)'),
        makeConn('c-di-to-mesa', diBox, diBox.ports[1].id, mesa, `p-${mesa.id}-xlr-${nextXlrIdx++}`, 'mic', 'audio', 'Cabo XLR - XLR')
      );
    } else {
      conns.push(
        makeConn('c-ag-line', violao, linePort.id, mesa, `p-${mesa.id}-line-1`, 'instrument', 'audio', 'Cabo P10 - P10 (TS/TRS)')
      );
    }
  }

  const auxPort = mesa.ports.find(p => p.direction === 'output' && p.signalType === 'line')!;
  conns.push(
    makeConn('c-aux', mesa, auxPort.id, mon, mon.ports[0].id, 'line', 'retorno', 'XLR - XLR'),
    makeConn('c-pwr-mon', outlet, outlet.ports[0].id, mon, mon.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo de força AC'),
    makeConn('c-pwr-mesa', outlet, outlet.ports[1].id, mesa, mesa.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo de força AC')
  );

  const equipments = diBox ? [mic, violao, diBox, mon, outlet, mesa] : [mic, violao, mon, outlet, mesa];
  const channelsTotal = 1 + micPorts.length + (linePort ? 1 : 0);

  return {
    id: opts.id,
    name: opts.name,
    category: 'solo_acustico',
    complexity: opts.complexity,
    musiciansCount: 1,
    formationDescription: opts.formationDescription,
    includedInstruments: ['Microfone Voz', 'Violão', ...(diBox ? ['Direct Box (DI)'] : []), 'Retorno de palco', 'Mesa de Som', 'Tomada A'],
    configuredSummary: opts.configuredSummary,
    isOfficial: true,
    supportsAcousticGuitarWizard: true,
    state: buildState({
      showDetails: {
        artistName: opts.name,
        showName: 'Formato Acústico',
        lineUp: 'Voz e Violão',
        musiciansCount: 1,
        stageDisposition: 'Banqueta ou posição em pé no centro do palco, com retorno frontal.',
        notes: cfg.requiresPhantomPower
          ? 'Microfone do violão requer Phantom Power +48V.'
          : 'Sem exigência automática de Phantom Power, salvo solicitação do técnico do artista.',
      },
      equipments,
      connections: conns,
      houseInfra: {
        paChannelsRequired: channelsTotal,
        paDescription: `${channelsTotal} canais (voz + violão), 1 via de retorno frontal.`,
        monitorsRequired: 1,
        monitorMixesCount: 1,
        monitorsDescription: '1 monitor de chão frontal na linha do artista.',
        powerDrops: '1 ponto de energia aterrado próximo ao palco e mesa.',
        standsCount: 2,
      },
    }),
  };
}

// ============================================================================
// 20 OFFICIAL TEMPLATES (4 CATEGORIES)
// ============================================================================

const t01_vozViolaoBase = buildAcousticSoloTemplate({
  id: 'tpl-voz-violao-base',
  name: 'Voz e violão',
  complexity: 'basico',
  formationDescription: '1 integrante · Voz + violão configurável (aço/nylon, mic ou linha)',
  configuredSummary: '1 voz + violão configurável, 1 retorno frontal e tomada A',
  guitarConfig: {
    stringType: 'steel',
    captureMethod: 'mic',
    micCount: 1,
    requiresPhantomPower: false,
    useDI: false,
  },
});

const t02_vozViolaoMic = buildAcousticSoloTemplate({
  id: 'tpl-voz-violao-mic',
  name: 'Voz e violão com violão microfonado',
  complexity: 'basico',
  formationDescription: '1 integrante · Voz + violão captado por microfone',
  configuredSummary: 'Voz (XLR) + violão microfonado (XLR), 1 retorno e tomada A',
  guitarConfig: {
    stringType: 'nylon',
    captureMethod: 'mic',
    micCount: 1,
    requiresPhantomPower: false,
    useDI: false,
  },
});

const t03_vozViolaoLinha = buildAcousticSoloTemplate({
  id: 'tpl-voz-violao-linha',
  name: 'Voz e violão com conexão direta por linha',
  complexity: 'basico',
  formationDescription: '1 integrante · Voz + violão ligado em linha P10',
  configuredSummary: 'Voz (XLR) + violão em linha P10, 1 retorno e tomada A',
  guitarConfig: {
    stringType: 'steel',
    captureMethod: 'line',
    micCount: 0,
    requiresPhantomPower: false,
    useDI: false,
  },
});

const t04_vozViolaoBoth = buildAcousticSoloTemplate({
  id: 'tpl-voz-violao-mic-linha',
  name: 'Voz e violão com microfone e linha simultaneamente',
  complexity: 'intermediario',
  formationDescription: '1 integrante · Voz + violão em mic XLR e linha P10 simultâneos',
  configuredSummary: 'Voz + violão com 2 vias (mic XLR + linha P10 via DI), 1 retorno',
  guitarConfig: {
    stringType: 'steel',
    captureMethod: 'both',
    micCount: 1,
    requiresPhantomPower: false,
    useDI: true,
  },
});

function buildSoloTeclado(): RiderTemplate {
  const mic = makeEq({ id: 'eq-mic', name: 'Microfone Voz', category: 'microfones', symbol: 'microphone', owner: 'artista', x: 52, y: 52, identification: 'Pedestal girafa' });
  const kbd = makeEq({ id: 'eq-kbd', name: 'Teclado / Piano', category: 'teclados', symbol: 'keyboard', owner: 'artista', x: 42, y: 36, identification: 'Suporte X / Z', requiresPower: true, powerCount: 1 });
  const mon = makeEq({ id: 'eq-mon', name: 'Retorno de palco', category: 'monitores', symbol: 'monitor', owner: 'casa', x: 50, y: 74, identification: 'Cunha frontal', requiresPower: true, powerCount: 1 });
  const outlet = makeEq({ id: 'eq-pwr', name: 'Tomada A', category: 'energia', symbol: 'power', owner: 'casa', x: 18, y: 24, powerSocketsCount: 4 });
  const mesa = makeMixer('eq-mesa', 'Mesa de Som / P.A.', 20, 74, 2, 1, 1, '3 ch · 1 envio aux');

  const conns: ConnectionItem[] = [
    makeConn('c1', mic, mic.ports[0].id, mesa, `p-${mesa.id}-xlr-1`, 'mic', 'mic', 'XLR - XLR'),
    makeConn('c2', kbd, kbd.ports[0].id, mesa, `p-${mesa.id}-line-1`, 'line', 'audio', '2x Cabo P10 - P10'),
    makeConn('c3', mesa, mesa.ports.find(p => p.direction === 'output')!.id, mon, mon.ports[0].id, 'line', 'retorno', 'XLR - XLR'),
    makeConn('c4', outlet, outlet.ports[0].id, kbd, kbd.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('c5', outlet, outlet.ports[1].id, mon, mon.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('c6', outlet, outlet.ports[2].id, mesa, mesa.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
  ];

  return {
    id: 'tpl-solo-teclado',
    name: 'Artista solo com teclado',
    category: 'solo_acustico',
    complexity: 'basico',
    musiciansCount: 1,
    formationDescription: '1 integrante · Voz + teclado estéreo',
    includedInstruments: ['Microfone Voz', 'Teclado / Piano', 'Retorno de palco', 'Mesa de Som', 'Tomada A'],
    configuredSummary: 'Voz XLR + teclado L/R, 1 retorno frontal e energia AC',
    isOfficial: true,
    state: buildState({
      showDetails: { artistName: 'Artista Solo — Teclado', showName: 'Show Voz e Teclado', lineUp: 'Voz e Teclado', musiciansCount: 1 },
      equipments: [mic, kbd, mon, outlet, mesa],
      connections: conns,
      houseInfra: { paChannelsRequired: 3, paDescription: '1 mic vocal + L/R teclado', monitorsRequired: 1, monitorMixesCount: 1 },
    }),
  };
}

function buildDuoAcustico(): RiderTemplate {
  const mic1 = makeEq({ id: 'eq-mic1', name: 'Microfone Voz 1', category: 'microfones', symbol: 'microphone', owner: 'artista', x: 36, y: 50, identification: 'Voz principal' });
  const mic2 = makeEq({ id: 'eq-mic2', name: 'Microfone Voz 2', category: 'microfones', symbol: 'microphone', owner: 'artista', x: 64, y: 50, identification: 'Segunda voz' });
  const violao = makeEq({
    id: 'eq-violao',
    name: 'Violão',
    category: 'instrumentos',
    symbol: 'guitar',
    owner: 'artista',
    x: 34,
    y: 34,
    acousticGuitarConfig: { stringType: 'steel', captureMethod: 'line', micCount: 0, useDI: true },
  });
  const di = makeEq({ id: 'eq-di', name: 'Direct Box (DI)', category: 'audio', symbol: 'di', owner: 'casa', x: 24, y: 46, identification: 'Violão' });
  const cajon = makeEq({
    id: 'eq-cajon',
    name: 'Percussão / Cajón',
    category: 'bateria',
    symbol: 'drums',
    owner: 'artista',
    x: 68,
    y: 34,
    identification: '2 mics (grave + frente)',
    drumConfig: { needsPower: false, powerCount: 0, isMicd: true, micCount: 2 },
  });
  const mon1 = makeEq({ id: 'eq-mon1', name: 'Retorno Esq.', category: 'monitores', symbol: 'monitor', owner: 'casa', x: 36, y: 74, requiresPower: true, powerCount: 1 });
  const mon2 = makeEq({ id: 'eq-mon2', name: 'Retorno Dir.', category: 'monitores', symbol: 'monitor', owner: 'casa', x: 64, y: 74, requiresPower: true, powerCount: 1 });
  const outlet = makeEq({ id: 'eq-pwr', name: 'Tomada A', category: 'energia', symbol: 'power', owner: 'casa', x: 16, y: 24, powerSocketsCount: 4 });
  const mesa = makeMixer('eq-mesa', 'Mesa de Som / P.A.', 18, 74, 5, 1, 2, '5 ch · 2 auxiliares');

  const conns: ConnectionItem[] = [
    makeConn('c1', mic1, mic1.ports[0].id, mesa, `p-${mesa.id}-xlr-1`, 'mic', 'mic', 'XLR - XLR'),
    makeConn('c2', mic2, mic2.ports[0].id, mesa, `p-${mesa.id}-xlr-2`, 'mic', 'mic', 'XLR - XLR'),
    makeConn('c3', violao, violao.ports[0].id, di, di.ports[0].id, 'instrument', 'audio', 'Cabo P10 (TS)'),
    makeConn('c4', di, di.ports[1].id, mesa, `p-${mesa.id}-xlr-3`, 'mic', 'audio', 'XLR - XLR'),
    makeConn('c5', cajon, cajon.ports[0].id, mesa, `p-${mesa.id}-xlr-4`, 'mic', 'mic', 'XLR - XLR', 'Grave / bumbo'),
    makeConn('c6', cajon, cajon.ports[1].id, mesa, `p-${mesa.id}-xlr-5`, 'mic', 'mic', 'XLR - XLR', 'Esteira / frente'),
    makeConn('c7', mesa, `p-${mesa.id}-aux-1`, mon1, mon1.ports[0].id, 'line', 'retorno', 'XLR - XLR'),
    makeConn('c8', mesa, `p-${mesa.id}-aux-2`, mon2, mon2.ports[0].id, 'line', 'retorno', 'XLR - XLR'),
    makeConn('c9', outlet, outlet.ports[0].id, mon1, mon1.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('c10', outlet, outlet.ports[1].id, mon2, mon2.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('c11', outlet, outlet.ports[2].id, mesa, mesa.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
  ];

  return {
    id: 'tpl-duo-acustico',
    name: 'Duo acústico',
    category: 'solo_acustico',
    complexity: 'basico',
    musiciansCount: 2,
    formationDescription: '2 integrantes · Voz + violão + percussão/cajón + backing vocal',
    includedInstruments: ['Voz 1', 'Voz 2', 'Violão', 'Direct Box (DI)', 'Percussão / Cajón', '2 Retornos', 'Mesa de Som'],
    configuredSummary: '5 canais de entrada (2 vozes, violão c/ DI, 2 mics percussão) e 2 retornos',
    isOfficial: true,
    supportsAcousticGuitarWizard: true,
    state: buildState({
      showDetails: { artistName: 'Duo Acústico', showName: 'Show Duo Acústico', lineUp: 'Voz e Violão + Percussão e Voz', musiciansCount: 2 },
      equipments: [mic1, mic2, violao, di, cajon, mon1, mon2, outlet, mesa],
      connections: conns,
      houseInfra: { paChannelsRequired: 5, monitorsRequired: 2, monitorMixesCount: 2 },
    }),
  };
}

function buildTrioAcustico(): RiderTemplate {
  const mic1 = makeEq({ id: 'eq-mic1', name: 'Microfone Voz 1', category: 'microfones', symbol: 'microphone', owner: 'artista', x: 50, y: 54 });
  const violao = makeEq({
    id: 'eq-violao',
    name: 'Violão',
    category: 'instrumentos',
    symbol: 'guitar',
    owner: 'artista',
    x: 34,
    y: 44,
    acousticGuitarConfig: { stringType: 'nylon', captureMethod: 'mic', micCount: 1, requiresPhantomPower: false, useDI: false },
  });
  const baixo = makeEq({ id: 'eq-baixo', name: 'Baixo', category: 'instrumentos', symbol: 'bass', owner: 'artista', x: 74, y: 44, identification: 'Baixo elétrico / acústico' });
  const di = makeEq({ id: 'eq-di-bx', name: 'Direct Box (DI) — Baixo', category: 'audio', symbol: 'di', owner: 'casa', x: 82, y: 56 });
  const perc = makeEq({
    id: 'eq-perc',
    name: 'Percussão / Cajón',
    category: 'bateria',
    symbol: 'drums',
    owner: 'artista',
    x: 50,
    y: 26,
    identification: '2 mics',
    drumConfig: { needsPower: false, powerCount: 0, isMicd: true, micCount: 2 },
  });
  const mon1 = makeEq({ id: 'eq-mon1', name: 'Retorno Esq.', category: 'monitores', symbol: 'monitor', owner: 'casa', x: 32, y: 74, requiresPower: true, powerCount: 1 });
  const mon2 = makeEq({ id: 'eq-mon2', name: 'Retorno Centro', category: 'monitores', symbol: 'monitor', owner: 'casa', x: 52, y: 74, requiresPower: true, powerCount: 1 });
  const mon3 = makeEq({ id: 'eq-mon3', name: 'Retorno Dir.', category: 'monitores', symbol: 'monitor', owner: 'casa', x: 74, y: 74, requiresPower: true, powerCount: 1 });
  const outlet = makeEq({ id: 'eq-pwr', name: 'Tomada A', category: 'energia', symbol: 'power', owner: 'casa', x: 16, y: 24, powerSocketsCount: 5 });
  const mesa = makeMixer('eq-mesa', 'Mesa de Som / P.A.', 16, 74, 5, 1, 3, '5 ch · 3 aux');

  const conns: ConnectionItem[] = [
    makeConn('c1', mic1, mic1.ports[0].id, mesa, `p-${mesa.id}-xlr-1`, 'mic', 'mic', 'XLR - XLR'),
    makeConn('c2', violao, violao.ports[0].id, mesa, `p-${mesa.id}-xlr-2`, 'mic', 'mic', 'XLR - XLR'),
    makeConn('c3', baixo, baixo.ports[0].id, di, di.ports[0].id, 'instrument', 'audio', 'Cabo P10 (TS)'),
    makeConn('c4', di, di.ports[1].id, mesa, `p-${mesa.id}-xlr-3`, 'mic', 'audio', 'XLR - XLR'),
    makeConn('c5', perc, perc.ports[0].id, mesa, `p-${mesa.id}-xlr-4`, 'mic', 'mic', 'XLR - XLR'),
    makeConn('c6', perc, perc.ports[1].id, mesa, `p-${mesa.id}-xlr-5`, 'mic', 'mic', 'XLR - XLR'),
    makeConn('c7', mesa, `p-${mesa.id}-aux-1`, mon1, mon1.ports[0].id, 'line', 'retorno', 'XLR - XLR'),
    makeConn('c8', mesa, `p-${mesa.id}-aux-2`, mon2, mon2.ports[0].id, 'line', 'retorno', 'XLR - XLR'),
    makeConn('c9', mesa, `p-${mesa.id}-aux-3`, mon3, mon3.ports[0].id, 'line', 'retorno', 'XLR - XLR'),
    makeConn('c10', outlet, outlet.ports[0].id, mon1, mon1.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('c11', outlet, outlet.ports[1].id, mon2, mon2.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('c12', outlet, outlet.ports[2].id, mon3, mon3.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('c13', outlet, outlet.ports[3].id, mesa, mesa.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
  ];

  return {
    id: 'tpl-trio-acustico',
    name: 'Trio acústico',
    category: 'solo_acustico',
    complexity: 'intermediario',
    musiciansCount: 3,
    formationDescription: '3 integrantes · Voz e violão, baixo e percussão',
    includedInstruments: ['Voz', 'Violão', 'Baixo', 'DI Baixo', 'Percussão', '3 Retornos', 'Mesa de Som'],
    configuredSummary: '5 canais de entrada, 3 vias de retorno individuais e tomadas AC',
    isOfficial: true,
    supportsAcousticGuitarWizard: true,
    state: buildState({
      showDetails: { artistName: 'Trio Acústico', showName: 'Turnê Acústica', lineUp: 'Voz/Violão, Baixo, Percussão', musiciansCount: 3 },
      equipments: [mic1, violao, baixo, di, perc, mon1, mon2, mon3, outlet, mesa],
      connections: conns,
      houseInfra: { paChannelsRequired: 5, monitorsRequired: 3, monitorMixesCount: 3 },
    }),
  };
}

function buildRockTrio(): RiderTemplate {
  const guit = makeEq({ id: 'eq-guit', name: 'Guitarra', category: 'instrumentos', symbol: 'guitar', owner: 'artista', x: 76, y: 54 });
  const ped = makeEq({ id: 'eq-ped', name: 'Pedaleira Guitarra', category: 'pedais', symbol: 'pedalboard', owner: 'artista', x: 72, y: 68, requiresPower: true, powerCount: 1 });
  const ampG = makeEq({ id: 'eq-amp-g', name: 'Amp Guitarra', category: 'amplificadores', symbol: 'amp', owner: 'casa', x: 84, y: 34, requiresPower: true, powerCount: 1 });
  const baixo = makeEq({ id: 'eq-baixo', name: 'Baixo', category: 'instrumentos', symbol: 'bass', owner: 'artista', x: 26, y: 52 });
  const ampB = makeEq({ id: 'eq-amp-b', name: 'Amp Baixo', category: 'amplificadores', symbol: 'amp', owner: 'casa', x: 20, y: 32, requiresPower: true, powerCount: 1 });
  const bat = makeEq({
    id: 'eq-bat',
    name: 'Bateria Acústica',
    category: 'bateria',
    symbol: 'drums',
    owner: 'casa',
    x: 50,
    y: 24,
    identification: '4 mics',
    drumConfig: { needsPower: false, powerCount: 0, isMicd: true, micCount: 4 },
  });
  const micVoz = makeEq({ id: 'eq-voz', name: 'Microfone Voz', category: 'microfones', symbol: 'microphone', owner: 'artista', x: 52, y: 56 });
  const mon1 = makeEq({ id: 'eq-mon1', name: 'Retorno Esq.', category: 'monitores', symbol: 'monitor', owner: 'casa', x: 30, y: 78, requiresPower: true, powerCount: 1 });
  const mon2 = makeEq({ id: 'eq-mon2', name: 'Retorno Centro', category: 'monitores', symbol: 'monitor', owner: 'casa', x: 52, y: 78, requiresPower: true, powerCount: 1 });
  const mon3 = makeEq({ id: 'eq-mon3', name: 'Retorno Bateria', category: 'monitores', symbol: 'monitor', owner: 'casa', x: 36, y: 20, requiresPower: true, powerCount: 1 });
  const tomA = makeEq({ id: 'eq-tom-a', name: 'Tomada A', category: 'energia', symbol: 'power', owner: 'casa', x: 12, y: 18, powerSocketsCount: 4 });
  const tomB = makeEq({ id: 'eq-tom-b', name: 'Tomada B', category: 'energia', symbol: 'power', owner: 'casa', x: 88, y: 18, powerSocketsCount: 4 });
  const mesa = makeMixer('eq-mesa', 'Mesa de Som / P.A.', 14, 82, 7, 1, 3, '7 ch · 3 aux');

  const conns: ConnectionItem[] = [
    makeConn('c1', micVoz, micVoz.ports[0].id, mesa, `p-${mesa.id}-xlr-1`, 'mic', 'mic', 'XLR - XLR'),
    makeConn('c2', guit, guit.ports[0].id, ped, ped.ports[0].id, 'instrument', 'audio', 'Cabo P10 (TS)'),
    makeConn('c3', ped, ped.ports[1].id, ampG, ampG.ports[0].id, 'instrument', 'audio', 'Cabo P10 (TS)'),
    makeConn('c4', ampG, ampG.ports[1].id, mesa, `p-${mesa.id}-xlr-2`, 'mic', 'audio', 'XLR - XLR', 'Microfone ou DI do amp'),
    makeConn('c5', baixo, baixo.ports[0].id, ampB, ampB.ports[0].id, 'instrument', 'audio', 'Cabo P10 (TS)'),
    makeConn('c6', ampB, ampB.ports[1].id, mesa, `p-${mesa.id}-xlr-3`, 'mic', 'audio', 'XLR - XLR', 'Saída DI do amp'),
    makeConn('c7', bat, bat.ports[0].id, mesa, `p-${mesa.id}-xlr-4`, 'mic', 'mic', 'XLR - XLR', 'Bumbo'),
    makeConn('c8', bat, bat.ports[1].id, mesa, `p-${mesa.id}-xlr-5`, 'mic', 'mic', 'XLR - XLR', 'Caixa'),
    makeConn('c9', bat, bat.ports[2].id, mesa, `p-${mesa.id}-xlr-6`, 'mic', 'mic', 'XLR - XLR', 'Over L'),
    makeConn('c10', bat, bat.ports[3].id, mesa, `p-${mesa.id}-xlr-7`, 'mic', 'mic', 'XLR - XLR', 'Over R'),
    makeConn('c11', mesa, `p-${mesa.id}-aux-1`, mon1, mon1.ports[0].id, 'line', 'retorno', 'XLR - XLR'),
    makeConn('c12', mesa, `p-${mesa.id}-aux-2`, mon2, mon2.ports[0].id, 'line', 'retorno', 'XLR - XLR'),
    makeConn('c13', mesa, `p-${mesa.id}-aux-3`, mon3, mon3.ports[0].id, 'line', 'retorno', 'XLR - XLR'),
    makeConn('c14', tomA, tomA.ports[0].id, ampB, ampB.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('c15', tomA, tomA.ports[1].id, mon1, mon1.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('c16', tomA, tomA.ports[2].id, mon3, mon3.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('c17', tomA, tomA.ports[3].id, mesa, mesa.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('c18', tomB, tomB.ports[0].id, ampG, ampG.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('c19', tomB, tomB.ports[1].id, ped, ped.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('c20', tomB, tomB.ports[2].id, mon2, mon2.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
  ];

  return {
    id: 'tpl-rock-trio',
    name: 'Banda de rock — trio',
    category: 'rock_bandas',
    complexity: 'intermediario',
    musiciansCount: 3,
    formationDescription: '3 integrantes · Guitarra/voz, baixo e bateria',
    includedInstruments: ['Guitarra + Pedaleira', 'Amp Guitarra', 'Baixo', 'Amp Baixo', 'Bateria (4 mics)', 'Voz', '3 Retornos', 'Tomadas A e B'],
    configuredSummary: '7 canais P.A., 3 vias de retorno e energia dividida em 2 lados do palco',
    isOfficial: true,
    state: buildState({
      showDetails: { artistName: 'Power Trio Rock', showName: 'Show Rock Trio', lineUp: 'Guitarra/Voz, Baixo, Bateria', musiciansCount: 3 },
      equipments: [guit, ped, ampG, baixo, ampB, bat, micVoz, mon1, mon2, mon3, tomA, tomB, mesa],
      connections: conns,
      houseInfra: { paChannelsRequired: 7, monitorsRequired: 3, monitorMixesCount: 3 },
    }),
  };
}

function buildRockQuarteto(): RiderTemplate {
  const voz = makeEq({ id: 'eq-voz', name: 'Microfone Voz Principal', category: 'microfones', symbol: 'microphone', owner: 'artista', x: 50, y: 60 });
  const guit = makeEq({ id: 'eq-guit', name: 'Guitarra', category: 'instrumentos', symbol: 'guitar', owner: 'artista', x: 76, y: 54 });
  const ped = makeEq({ id: 'eq-ped', name: 'Pedaleira Guitarra', category: 'pedais', symbol: 'pedalboard', owner: 'artista', x: 72, y: 68, requiresPower: true, powerCount: 1 });
  const ampG = makeEq({ id: 'eq-amp-g', name: 'Amp Guitarra', category: 'amplificadores', symbol: 'amp', owner: 'casa', x: 84, y: 34, requiresPower: true, powerCount: 1 });
  const baixo = makeEq({ id: 'eq-baixo', name: 'Baixo', category: 'instrumentos', symbol: 'bass', owner: 'artista', x: 24, y: 52 });
  const ampB = makeEq({ id: 'eq-amp-b', name: 'Amp Baixo', category: 'amplificadores', symbol: 'amp', owner: 'casa', x: 18, y: 32, requiresPower: true, powerCount: 1 });
  const bat = makeEq({
    id: 'eq-bat',
    name: 'Bateria Acústica',
    category: 'bateria',
    symbol: 'drums',
    owner: 'casa',
    x: 50,
    y: 24,
    identification: '5 mics',
    drumConfig: { needsPower: false, powerCount: 0, isMicd: true, micCount: 5 },
  });
  const mon1 = makeEq({ id: 'eq-mon1', name: 'Retorno Esq.', category: 'monitores', symbol: 'monitor', owner: 'casa', x: 30, y: 80, requiresPower: true, powerCount: 1 });
  const mon2 = makeEq({ id: 'eq-mon2', name: 'Retorno Voz', category: 'monitores', symbol: 'monitor', owner: 'casa', x: 50, y: 80, requiresPower: true, powerCount: 1 });
  const mon3 = makeEq({ id: 'eq-mon3', name: 'Retorno Dir.', category: 'monitores', symbol: 'monitor', owner: 'casa', x: 72, y: 80, requiresPower: true, powerCount: 1 });
  const mon4 = makeEq({ id: 'eq-mon4', name: 'Retorno Bateria', category: 'monitores', symbol: 'monitor', owner: 'casa', x: 34, y: 20, requiresPower: true, powerCount: 1 });
  const tomA = makeEq({ id: 'eq-tom-a', name: 'Tomada A', category: 'energia', symbol: 'power', owner: 'casa', x: 12, y: 18, powerSocketsCount: 5 });
  const tomB = makeEq({ id: 'eq-tom-b', name: 'Tomada B', category: 'energia', symbol: 'power', owner: 'casa', x: 88, y: 18, powerSocketsCount: 5 });
  const mesa = makeMixer('eq-mesa', 'Mesa de Som / P.A.', 12, 84, 8, 1, 4, '8 ch · 4 aux');

  const conns: ConnectionItem[] = [
    makeConn('c1', voz, voz.ports[0].id, mesa, `p-${mesa.id}-xlr-1`, 'mic', 'mic', 'XLR - XLR'),
    makeConn('c2', guit, guit.ports[0].id, ped, ped.ports[0].id, 'instrument', 'audio', 'Cabo P10 (TS)'),
    makeConn('c3', ped, ped.ports[1].id, ampG, ampG.ports[0].id, 'instrument', 'audio', 'Cabo P10 (TS)'),
    makeConn('c4', ampG, ampG.ports[1].id, mesa, `p-${mesa.id}-xlr-2`, 'mic', 'audio', 'XLR - XLR'),
    makeConn('c5', baixo, baixo.ports[0].id, ampB, ampB.ports[0].id, 'instrument', 'audio', 'Cabo P10 (TS)'),
    makeConn('c6', ampB, ampB.ports[1].id, mesa, `p-${mesa.id}-xlr-3`, 'mic', 'audio', 'XLR - XLR'),
    ...bat.ports.map((bp, i) =>
      makeConn(`c-bat-${i + 1}`, bat, bp.id, mesa, `p-${mesa.id}-xlr-${4 + i}`, 'mic', 'mic', 'XLR - XLR')
    ),
    makeConn('cm1', mesa, `p-${mesa.id}-aux-1`, mon1, mon1.ports[0].id, 'line', 'retorno', 'XLR - XLR'),
    makeConn('cm2', mesa, `p-${mesa.id}-aux-2`, mon2, mon2.ports[0].id, 'line', 'retorno', 'XLR - XLR'),
    makeConn('cm3', mesa, `p-${mesa.id}-aux-3`, mon3, mon3.ports[0].id, 'line', 'retorno', 'XLR - XLR'),
    makeConn('cm4', mesa, `p-${mesa.id}-aux-4`, mon4, mon4.ports[0].id, 'line', 'retorno', 'XLR - XLR'),
    makeConn('cp1', tomA, tomA.ports[0].id, ampB, ampB.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('cp2', tomA, tomA.ports[1].id, mon1, mon1.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('cp3', tomA, tomA.ports[2].id, mon4, mon4.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('cp4', tomA, tomA.ports[3].id, mesa, mesa.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('cp5', tomB, tomB.ports[0].id, ampG, ampG.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('cp6', tomB, tomB.ports[1].id, ped, ped.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('cp7', tomB, tomB.ports[2].id, mon2, mon2.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('cp8', tomB, tomB.ports[3].id, mon3, mon3.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
  ];

  return {
    id: 'tpl-rock-quarteto',
    name: 'Banda de rock — quarteto',
    category: 'rock_bandas',
    complexity: 'intermediario',
    musiciansCount: 4,
    formationDescription: '4 integrantes · Voz principal, guitarra, baixo e bateria',
    includedInstruments: ['Voz Principal', 'Guitarra + Pedaleira', 'Amp Guitarra', 'Baixo', 'Amp Baixo', 'Bateria (5 mics)', '4 Retornos'],
    configuredSummary: '8 canais P.A., 4 vias de retorno e energia AC distribuída',
    isOfficial: true,
    state: buildState({
      showDetails: { artistName: 'Quarteto Rock', showName: 'Show Quarteto', lineUp: 'Voz, Guitarra, Baixo, Bateria', musiciansCount: 4 },
      equipments: [voz, guit, ped, ampG, baixo, ampB, bat, mon1, mon2, mon3, mon4, tomA, tomB, mesa],
      connections: conns,
      houseInfra: { paChannelsRequired: 8, monitorsRequired: 4, monitorMixesCount: 4 },
    }),
  };
}

function buildRockDuasGuitarras(): RiderTemplate {
  const g1 = makeEq({ id: 'eq-g1', name: 'Guitarra 1', category: 'instrumentos', symbol: 'guitar', owner: 'artista', x: 76, y: 56 });
  const voz1 = makeEq({ id: 'eq-voz1', name: 'Microfone Voz (Guit. 1)', category: 'microfones', symbol: 'microphone', owner: 'artista', x: 64, y: 66 });
  const ampG1 = makeEq({ id: 'eq-amp-g1', name: 'Amp Guitarra 1', category: 'amplificadores', symbol: 'amp', owner: 'casa', x: 84, y: 36, requiresPower: true, powerCount: 1 });
  const g2 = makeEq({ id: 'eq-g2', name: 'Guitarra 2', category: 'instrumentos', symbol: 'guitar', owner: 'artista', x: 30, y: 58 });
  const ampG2 = makeEq({ id: 'eq-amp-g2', name: 'Amp Guitarra 2', category: 'amplificadores', symbol: 'amp', owner: 'casa', x: 20, y: 40, requiresPower: true, powerCount: 1 });
  const bx = makeEq({ id: 'eq-bx', name: 'Baixo', category: 'instrumentos', symbol: 'bass', owner: 'artista', x: 36, y: 42 });
  const ampB = makeEq({ id: 'eq-amp-b', name: 'Amp Baixo', category: 'amplificadores', symbol: 'amp', owner: 'casa', x: 24, y: 24, requiresPower: true, powerCount: 1 });
  const bat = makeEq({
    id: 'eq-bat',
    name: 'Bateria Acústica',
    category: 'bateria',
    symbol: 'drums',
    owner: 'casa',
    x: 52,
    y: 22,
    identification: '5 mics',
    drumConfig: { needsPower: false, powerCount: 0, isMicd: true, micCount: 5 },
  });
  const mon1 = makeEq({ id: 'eq-mon1', name: 'Retorno Esq.', category: 'monitores', symbol: 'monitor', owner: 'casa', x: 30, y: 80, requiresPower: true, powerCount: 1 });
  const mon2 = makeEq({ id: 'eq-mon2', name: 'Retorno Dir.', category: 'monitores', symbol: 'monitor', owner: 'casa', x: 72, y: 80, requiresPower: true, powerCount: 1 });
  const tomA = makeEq({ id: 'eq-tom-a', name: 'Tomada A', category: 'energia', symbol: 'power', owner: 'casa', x: 10, y: 18, powerSocketsCount: 4 });
  const tomB = makeEq({ id: 'eq-tom-b', name: 'Tomada B', category: 'energia', symbol: 'power', owner: 'casa', x: 90, y: 18, powerSocketsCount: 4 });
  const mesa = makeMixer('eq-mesa', 'Mesa de Som / P.A.', 12, 84, 9, 1, 2, '9 ch · 2 aux');

  const conns: ConnectionItem[] = [
    makeConn('c1', voz1, voz1.ports[0].id, mesa, `p-${mesa.id}-xlr-1`, 'mic', 'mic', 'XLR - XLR'),
    makeConn('c2', g1, g1.ports[0].id, ampG1, ampG1.ports[0].id, 'instrument', 'audio', 'Cabo P10 (TS)'),
    makeConn('c3', ampG1, ampG1.ports[1].id, mesa, `p-${mesa.id}-xlr-2`, 'mic', 'audio', 'XLR - XLR'),
    makeConn('c4', g2, g2.ports[0].id, ampG2, ampG2.ports[0].id, 'instrument', 'audio', 'Cabo P10 (TS)'),
    makeConn('c5', ampG2, ampG2.ports[1].id, mesa, `p-${mesa.id}-xlr-3`, 'mic', 'audio', 'XLR - XLR'),
    makeConn('c6', bx, bx.ports[0].id, ampB, ampB.ports[0].id, 'instrument', 'audio', 'Cabo P10 (TS)'),
    makeConn('c7', ampB, ampB.ports[1].id, mesa, `p-${mesa.id}-xlr-4`, 'mic', 'audio', 'XLR - XLR'),
    ...bat.ports.map((bp, i) =>
      makeConn(`cb-${i + 1}`, bat, bp.id, mesa, `p-${mesa.id}-xlr-${5 + i}`, 'mic', 'mic', 'XLR - XLR')
    ),
    makeConn('cm1', mesa, `p-${mesa.id}-aux-1`, mon1, mon1.ports[0].id, 'line', 'retorno', 'XLR - XLR'),
    makeConn('cm2', mesa, `p-${mesa.id}-aux-2`, mon2, mon2.ports[0].id, 'line', 'retorno', 'XLR - XLR'),
    makeConn('cp1', tomA, tomA.ports[0].id, ampG2, ampG2.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('cp2', tomA, tomA.ports[1].id, ampB, ampB.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('cp3', tomA, tomA.ports[2].id, mon1, mon1.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('cp4', tomA, tomA.ports[3].id, mesa, mesa.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('cp5', tomB, tomB.ports[0].id, ampG1, ampG1.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('cp6', tomB, tomB.ports[1].id, mon2, mon2.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
  ];

  return {
    id: 'tpl-rock-2guit-4',
    name: 'Banda de rock — duas guitarras, baixo e bateria',
    category: 'rock_bandas',
    complexity: 'intermediario',
    musiciansCount: 4,
    formationDescription: '4 integrantes · 2 guitarras (1 com vocal), baixo e bateria',
    includedInstruments: ['Guitarra 1 + Voz', 'Amp Guit. 1', 'Guitarra 2', 'Amp Guit. 2', 'Baixo', 'Amp Baixo', 'Bateria (5 mics)'],
    configuredSummary: '9 canais P.A., 2 retornos frontais e energia AC bilateral',
    isOfficial: true,
    state: buildState({
      showDetails: { artistName: 'Banda 2 Guitarras', showName: 'Show 2 Guitarras', lineUp: 'Guitarra 1/Voz, Guitarra 2, Baixo, Bateria', musiciansCount: 4 },
      equipments: [g1, voz1, ampG1, g2, ampG2, bx, ampB, bat, mon1, mon2, tomA, tomB, mesa],
      connections: conns,
      houseInfra: { paChannelsRequired: 9, monitorsRequired: 2, monitorMixesCount: 2 },
    }),
  };
}

function buildRockQuinteto(): RiderTemplate {
  const voz = makeEq({ id: 'eq-voz', name: 'Microfone Voz Principal', category: 'microfones', symbol: 'microphone', owner: 'artista', x: 50, y: 62 });
  const g1 = makeEq({ id: 'eq-g1', name: 'Guitarra 1', category: 'instrumentos', symbol: 'guitar', owner: 'artista', x: 76, y: 56 });
  const ped1 = makeEq({ id: 'eq-ped1', name: 'Pedaleira Guit. 1', category: 'pedais', symbol: 'pedalboard', owner: 'artista', x: 74, y: 70, requiresPower: true, powerCount: 1 });
  const ampG1 = makeEq({ id: 'eq-amp-g1', name: 'Amp Guitarra 1', category: 'amplificadores', symbol: 'amp', owner: 'casa', x: 86, y: 38, requiresPower: true, powerCount: 1 });
  const g2 = makeEq({ id: 'eq-g2', name: 'Guitarra 2', category: 'instrumentos', symbol: 'guitar', owner: 'artista', x: 24, y: 56 });
  const ampG2 = makeEq({ id: 'eq-amp-g2', name: 'Amp Guitarra 2', category: 'amplificadores', symbol: 'amp', owner: 'casa', x: 16, y: 38, requiresPower: true, powerCount: 1 });
  const bx = makeEq({ id: 'eq-bx', name: 'Baixo', category: 'instrumentos', symbol: 'bass', owner: 'artista', x: 34, y: 40 });
  const ampB = makeEq({ id: 'eq-amp-b', name: 'Amp Baixo', category: 'amplificadores', symbol: 'amp', owner: 'casa', x: 26, y: 22, requiresPower: true, powerCount: 1 });
  const bat = makeEq({
    id: 'eq-bat',
    name: 'Bateria Acústica',
    category: 'bateria',
    symbol: 'drums',
    owner: 'casa',
    x: 52,
    y: 22,
    identification: '6 mics',
    drumConfig: { needsPower: false, powerCount: 0, isMicd: true, micCount: 6 },
  });
  const mon1 = makeEq({ id: 'eq-mon1', name: 'Retorno Esq.', category: 'monitores', symbol: 'monitor', owner: 'casa', x: 28, y: 82, requiresPower: true, powerCount: 1 });
  const mon2 = makeEq({ id: 'eq-mon2', name: 'Retorno Voz', category: 'monitores', symbol: 'monitor', owner: 'casa', x: 50, y: 82, requiresPower: true, powerCount: 1 });
  const mon3 = makeEq({ id: 'eq-mon3', name: 'Retorno Dir.', category: 'monitores', symbol: 'monitor', owner: 'casa', x: 74, y: 82, requiresPower: true, powerCount: 1 });
  const tomA = makeEq({ id: 'eq-tom-a', name: 'Tomada A', category: 'energia', symbol: 'power', owner: 'casa', x: 10, y: 16, powerSocketsCount: 5 });
  const tomB = makeEq({ id: 'eq-tom-b', name: 'Tomada B', category: 'energia', symbol: 'power', owner: 'casa', x: 90, y: 16, powerSocketsCount: 5 });
  const mesa = makeMixer('eq-mesa', 'Mesa de Som / P.A.', 10, 84, 10, 1, 3, '10 ch · 3 aux');

  const conns: ConnectionItem[] = [
    makeConn('c1', voz, voz.ports[0].id, mesa, `p-${mesa.id}-xlr-1`, 'mic', 'mic', 'XLR - XLR'),
    makeConn('c2', g1, g1.ports[0].id, ped1, ped1.ports[0].id, 'instrument', 'audio', 'Cabo P10 (TS)'),
    makeConn('c3', ped1, ped1.ports[1].id, ampG1, ampG1.ports[0].id, 'instrument', 'audio', 'Cabo P10 (TS)'),
    makeConn('c4', ampG1, ampG1.ports[1].id, mesa, `p-${mesa.id}-xlr-2`, 'mic', 'audio', 'XLR - XLR'),
    makeConn('c5', g2, g2.ports[0].id, ampG2, ampG2.ports[0].id, 'instrument', 'audio', 'Cabo P10 (TS)'),
    makeConn('c6', ampG2, ampG2.ports[1].id, mesa, `p-${mesa.id}-xlr-3`, 'mic', 'audio', 'XLR - XLR'),
    makeConn('c7', bx, bx.ports[0].id, ampB, ampB.ports[0].id, 'instrument', 'audio', 'Cabo P10 (TS)'),
    makeConn('c8', ampB, ampB.ports[1].id, mesa, `p-${mesa.id}-xlr-4`, 'mic', 'audio', 'XLR - XLR'),
    ...bat.ports.map((bp, i) =>
      makeConn(`cb-${i + 1}`, bat, bp.id, mesa, `p-${mesa.id}-xlr-${5 + i}`, 'mic', 'mic', 'XLR - XLR')
    ),
    makeConn('cm1', mesa, `p-${mesa.id}-aux-1`, mon1, mon1.ports[0].id, 'line', 'retorno', 'XLR - XLR'),
    makeConn('cm2', mesa, `p-${mesa.id}-aux-2`, mon2, mon2.ports[0].id, 'line', 'retorno', 'XLR - XLR'),
    makeConn('cm3', mesa, `p-${mesa.id}-aux-3`, mon3, mon3.ports[0].id, 'line', 'retorno', 'XLR - XLR'),
    makeConn('cp1', tomA, tomA.ports[0].id, ampG2, ampG2.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('cp2', tomA, tomA.ports[1].id, ampB, ampB.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('cp3', tomA, tomA.ports[2].id, mon1, mon1.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('cp4', tomA, tomA.ports[3].id, mesa, mesa.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('cp5', tomB, tomB.ports[0].id, ampG1, ampG1.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('cp6', tomB, tomB.ports[1].id, ped1, ped1.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('cp7', tomB, tomB.ports[2].id, mon2, mon2.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('cp8', tomB, tomB.ports[3].id, mon3, mon3.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
  ];

  return {
    id: 'tpl-rock-quinteto',
    name: 'Banda de rock — quinteto',
    category: 'rock_bandas',
    complexity: 'avancado',
    musiciansCount: 5,
    formationDescription: '5 integrantes · Voz principal, 2 guitarras, baixo e bateria',
    includedInstruments: ['Voz Principal', 'Guitarra 1 + Pedaleira', 'Guitarra 2', 'Baixo', 'Bateria (6 mics)', '3 Amps', '3 Retornos'],
    configuredSummary: '10 canais P.A., 3 vias de retorno e energia em 2 circuitos',
    isOfficial: true,
    state: buildState({
      showDetails: { artistName: 'Quinteto Rock', showName: 'Show Quinteto', lineUp: 'Voz, Guitarra 1, Guitarra 2, Baixo, Bateria', musiciansCount: 5 },
      equipments: [voz, g1, ped1, ampG1, g2, ampG2, bx, ampB, bat, mon1, mon2, mon3, tomA, tomB, mesa],
      connections: conns,
      houseInfra: { paChannelsRequired: 10, monitorsRequired: 3, monitorMixesCount: 3 },
    }),
  };
}

function buildBandaPop(): RiderTemplate {
  const voz = makeEq({ id: 'eq-voz', name: 'Microfone Voz Principal', category: 'microfones', symbol: 'microphone', owner: 'artista', x: 50, y: 62 });
  const kbd = makeEq({ id: 'eq-kbd', name: 'Teclado / Synth', category: 'teclados', symbol: 'keyboard', owner: 'artista', x: 24, y: 50, requiresPower: true, powerCount: 1 });
  const guit = makeEq({ id: 'eq-guit', name: 'Guitarra', category: 'instrumentos', symbol: 'guitar', owner: 'artista', x: 76, y: 52 });
  const ampG = makeEq({ id: 'eq-amp-g', name: 'Amp Guitarra', category: 'amplificadores', symbol: 'amp', owner: 'casa', x: 86, y: 36, requiresPower: true, powerCount: 1 });
  const bx = makeEq({ id: 'eq-bx', name: 'Baixo', category: 'instrumentos', symbol: 'bass', owner: 'artista', x: 34, y: 36 });
  const diB = makeEq({ id: 'eq-di-b', name: 'Direct Box (DI) — Baixo', category: 'audio', symbol: 'di', owner: 'casa', x: 24, y: 24 });
  const bat = makeEq({
    id: 'eq-bat',
    name: 'Bateria Acústica',
    category: 'bateria',
    symbol: 'drums',
    owner: 'casa',
    x: 54,
    y: 22,
    identification: '5 mics',
    drumConfig: { needsPower: false, powerCount: 0, isMicd: true, micCount: 5 },
  });
  const mon1 = makeEq({ id: 'eq-mon1', name: 'Retorno Esq.', category: 'monitores', symbol: 'monitor', owner: 'casa', x: 30, y: 80, requiresPower: true, powerCount: 1 });
  const mon2 = makeEq({ id: 'eq-mon2', name: 'Retorno Centro', category: 'monitores', symbol: 'monitor', owner: 'casa', x: 52, y: 80, requiresPower: true, powerCount: 1 });
  const mon3 = makeEq({ id: 'eq-mon3', name: 'Retorno Dir.', category: 'monitores', symbol: 'monitor', owner: 'casa', x: 74, y: 80, requiresPower: true, powerCount: 1 });
  const tomA = makeEq({ id: 'eq-tom-a', name: 'Tomada A', category: 'energia', symbol: 'power', owner: 'casa', x: 10, y: 18, powerSocketsCount: 4 });
  const tomB = makeEq({ id: 'eq-tom-b', name: 'Tomada B', category: 'energia', symbol: 'power', owner: 'casa', x: 88, y: 18, powerSocketsCount: 4 });
  const mesa = makeMixer('eq-mesa', 'Mesa de Som / P.A.', 10, 84, 8, 2, 3, '10 ch · 3 aux');

  const conns: ConnectionItem[] = [
    makeConn('c1', voz, voz.ports[0].id, mesa, `p-${mesa.id}-xlr-1`, 'mic', 'mic', 'XLR - XLR'),
    makeConn('c2', kbd, kbd.ports[0].id, mesa, `p-${mesa.id}-line-1`, 'line', 'audio', '2x Cabo P10 - P10'),
    makeConn('c3', guit, guit.ports[0].id, ampG, ampG.ports[0].id, 'instrument', 'audio', 'Cabo P10 (TS)'),
    makeConn('c4', ampG, ampG.ports[1].id, mesa, `p-${mesa.id}-xlr-2`, 'mic', 'audio', 'XLR - XLR'),
    makeConn('c5', bx, bx.ports[0].id, diB, diB.ports[0].id, 'instrument', 'audio', 'Cabo P10 (TS)'),
    makeConn('c6', diB, diB.ports[1].id, mesa, `p-${mesa.id}-xlr-3`, 'mic', 'audio', 'XLR - XLR'),
    ...bat.ports.map((bp, i) =>
      makeConn(`cb-${i + 1}`, bat, bp.id, mesa, `p-${mesa.id}-xlr-${4 + i}`, 'mic', 'mic', 'XLR - XLR')
    ),
    makeConn('cm1', mesa, `p-${mesa.id}-aux-1`, mon1, mon1.ports[0].id, 'line', 'retorno', 'XLR - XLR'),
    makeConn('cm2', mesa, `p-${mesa.id}-aux-2`, mon2, mon2.ports[0].id, 'line', 'retorno', 'XLR - XLR'),
    makeConn('cm3', mesa, `p-${mesa.id}-aux-3`, mon3, mon3.ports[0].id, 'line', 'retorno', 'XLR - XLR'),
    makeConn('cp1', tomA, tomA.ports[0].id, kbd, kbd.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('cp2', tomA, tomA.ports[1].id, mon1, mon1.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('cp3', tomA, tomA.ports[2].id, mesa, mesa.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('cp4', tomB, tomB.ports[0].id, ampG, ampG.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('cp5', tomB, tomB.ports[1].id, mon2, mon2.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('cp6', tomB, tomB.ports[2].id, mon3, mon3.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
  ];

  return {
    id: 'tpl-banda-pop',
    name: 'Banda pop — formação básica',
    category: 'rock_bandas',
    complexity: 'avancado',
    musiciansCount: 5,
    formationDescription: '5 integrantes · Voz, teclado, guitarra, baixo e bateria',
    includedInstruments: ['Voz Principal', 'Teclado / Synth', 'Guitarra + Amp', 'Baixo + DI', 'Bateria (5 mics)', '3 Retornos'],
    configuredSummary: '10 canais P.A. com teclado estéreo, DI de baixo e 3 vias de retorno',
    isOfficial: true,
    state: buildState({
      showDetails: { artistName: 'Banda Pop', showName: 'Show Pop Completo', lineUp: 'Voz, Teclado, Guitarra, Baixo, Bateria', musiciansCount: 5 },
      equipments: [voz, kbd, guit, ampG, bx, diB, bat, mon1, mon2, mon3, tomA, tomB, mesa],
      connections: conns,
      houseInfra: { paChannelsRequired: 10, monitorsRequired: 3, monitorMixesCount: 3 },
    }),
  };
}

function buildDjSet(): RiderTemplate {
  const lap = makeEq({ id: 'eq-lap', name: 'Laptop DJ', category: 'computadores', symbol: 'laptop', owner: 'artista', x: 42, y: 38, requiresPower: true, powerCount: 1 });
  const ctrl = makeEq({ id: 'eq-ctrl', name: 'Controladora / Mixer DJ', category: 'audio', symbol: 'interface', owner: 'casa', x: 58, y: 38, identification: 'Booth / Master L/R', requiresPower: true, powerCount: 1 });
  const mon1 = makeEq({ id: 'eq-booth-l', name: 'Retorno Booth Esq.', category: 'monitores', symbol: 'monitor', owner: 'casa', x: 34, y: 66, requiresPower: true, powerCount: 1 });
  const mon2 = makeEq({ id: 'eq-booth-r', name: 'Retorno Booth Dir.', category: 'monitores', symbol: 'monitor', owner: 'casa', x: 66, y: 66, requiresPower: true, powerCount: 1 });
  const outlet = makeEq({ id: 'eq-pwr', name: 'Tomada A', category: 'energia', symbol: 'power', owner: 'casa', x: 18, y: 26, powerSocketsCount: 5 });
  const mesa = makeMixer('eq-mesa', 'P.A. / Sistema da Casa', 22, 76, 2, 1, 2, 'Master L/R + Booth');

  const conns: ConnectionItem[] = [
    makeConn('c1', lap, lap.ports[1].id, ctrl, ctrl.ports[0].id, 'usb', 'usb_dados', 'Cabo USB'),
    makeConn('c2', ctrl, ctrl.ports[2].id, mesa, `p-${mesa.id}-line-1`, 'line', 'audio', '2x XLR / P10 Balanceado'),
    makeConn('c3', mesa, `p-${mesa.id}-aux-1`, mon1, mon1.ports[0].id, 'line', 'retorno', 'XLR - XLR'),
    makeConn('c4', mesa, `p-${mesa.id}-aux-2`, mon2, mon2.ports[0].id, 'line', 'retorno', 'XLR - XLR'),
    makeConn('c5', outlet, outlet.ports[0].id, lap, lap.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('c6', outlet, outlet.ports[1].id, ctrl, ctrl.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('c7', outlet, outlet.ports[2].id, mon1, mon1.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('c8', outlet, outlet.ports[3].id, mon2, mon2.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('c9', outlet, outlet.ports[4].id, mesa, mesa.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
  ];

  return {
    id: 'tpl-dj-set',
    name: 'DJ set',
    category: 'eletronica',
    complexity: 'basico',
    musiciansCount: 1,
    formationDescription: '1 integrante · DJ com cabine da casa + laptop',
    includedInstruments: ['Laptop DJ', 'Controladora / Mixer DJ', '2 Retornos Booth', 'P.A. da Casa', 'Tomada A'],
    configuredSummary: 'Setup USB + Master L/R para P.A., monitoramento estéreo na cabine',
    isOfficial: true,
    state: buildState({
      showDetails: { artistName: 'DJ Set', showName: 'Club / Festival Set', lineUp: 'DJ', musiciansCount: 1 },
      equipments: [lap, ctrl, mon1, mon2, outlet, mesa],
      connections: conns,
      houseInfra: { paChannelsRequired: 2, monitorsRequired: 2, monitorMixesCount: 1, monitorsDescription: 'Retorno Booth estéreo na altura dos ouvidos.' },
    }),
  };
}

function buildLiveActEletronico(): RiderTemplate {
  const lap = makeEq({ id: 'eq-lap', name: 'Laptop / DAW', category: 'computadores', symbol: 'laptop', owner: 'artista', x: 34, y: 36, group: 'Mesa Live', requiresPower: true, powerCount: 1 });
  const pad = makeEq({ id: 'eq-pad', name: 'Controlador Pad', category: 'digital', symbol: 'pad', owner: 'artista', x: 56, y: 36, group: 'Mesa Live', requiresPower: true, powerCount: 1 });
  const synth = makeEq({ id: 'eq-synth', name: 'Sintetizador', category: 'teclados', symbol: 'keyboard', owner: 'artista', x: 74, y: 52, requiresPower: true, powerCount: 1 });
  const iface = makeEq({
    id: 'eq-iface',
    name: 'Interface de Áudio',
    category: 'audio',
    symbol: 'interface',
    owner: 'artista',
    x: 46,
    y: 54,
    group: 'Mesa Live',
    requiresPower: true,
    powerCount: 1,
    ports: [
      { id: 'p-if-usb', name: 'USB Host', direction: 'input', signalType: 'usb', connectorType: 'USB-C' },
      { id: 'p-if-mic', name: 'Mic In', direction: 'input', signalType: 'mic', connectorType: 'XLR' },
      { id: 'p-if-out', name: 'Master Out L/R', direction: 'output', signalType: 'line', connectorType: 'P10' },
      ...createPowerInputPorts('eq-iface', 1),
    ],
  });
  const mic = makeEq({ id: 'eq-mic', name: 'Microfone Voz / FX', category: 'microfones', symbol: 'microphone', owner: 'artista', x: 30, y: 66 });
  const mon = makeEq({ id: 'eq-mon', name: 'Retorno de palco', category: 'monitores', symbol: 'monitor', owner: 'casa', x: 56, y: 78, requiresPower: true, powerCount: 1 });
  const outlet = makeEq({ id: 'eq-pwr', name: 'Tomada A', category: 'energia', symbol: 'power', owner: 'casa', x: 14, y: 24, powerSocketsCount: 6 });
  const mesa = makeMixer('eq-mesa', 'Mesa de Som / P.A.', 18, 78, 2, 2, 1, '4 ch · L/R DAW + Synth');

  const conns: ConnectionItem[] = [
    makeConn('c1', pad, pad.ports[0].id, lap, lap.ports[0].id, 'usb', 'usb_dados', 'Cabo USB'),
    makeConn('c2', lap, lap.ports[1].id, iface, 'p-if-usb', 'usb', 'usb_dados', 'Cabo USB-C'),
    makeConn('c3', mic, mic.ports[0].id, iface, 'p-if-mic', 'mic', 'mic', 'XLR - XLR'),
    makeConn('c4', iface, 'p-if-out', mesa, `p-${mesa.id}-line-1`, 'line', 'audio', '2x Cabo P10 - P10'),
    makeConn('c5', synth, synth.ports[0].id, mesa, `p-${mesa.id}-line-2`, 'line', 'audio', '2x Cabo P10 - P10'),
    makeConn('c6', mesa, `p-${mesa.id}-aux-1`, mon, mon.ports[0].id, 'line', 'retorno', 'XLR - XLR'),
    makeConn('cp1', outlet, outlet.ports[0].id, lap, lap.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('cp2', outlet, outlet.ports[1].id, pad, pad.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('cp3', outlet, outlet.ports[2].id, iface, iface.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('cp4', outlet, outlet.ports[3].id, synth, synth.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('cp5', outlet, outlet.ports[4].id, mon, mon.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('cp6', outlet, outlet.ports[5].id, mesa, mesa.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
  ];

  return {
    id: 'tpl-live-act-eletronico',
    name: 'Live act eletrônico',
    category: 'eletronica',
    complexity: 'avancado',
    musiciansCount: 2,
    formationDescription: '2 integrantes · Live DAW, controladores, sintetizador e voz',
    includedInstruments: ['Laptop / DAW', 'Controlador Pad', 'Interface de Áudio', 'Sintetizador', 'Microfone Voz/FX', 'Retorno', 'Tomada A'],
    configuredSummary: 'Roteamento USB + áudio multicanal L/R, 6 pontos de energia organizados',
    isOfficial: true,
    state: buildState({
      showDetails: { artistName: 'Live Act Eletrônico', showName: 'Live Set', lineUp: 'Live PA + Sintetizadores/Voz', musiciansCount: 2 },
      equipments: [lap, pad, synth, iface, mic, mon, outlet, mesa],
      connections: conns,
      houseInfra: { paChannelsRequired: 4, monitorsRequired: 1, monitorMixesCount: 1 },
    }),
  };
}

function buildDjEquipProprio(): RiderTemplate {
  const lap = makeEq({ id: 'eq-lap', name: 'Laptop DJ', category: 'computadores', symbol: 'laptop', owner: 'artista', x: 38, y: 36, requiresPower: true, powerCount: 1 });
  const ctrl = makeEq({ id: 'eq-ctrl', name: 'Setup DJ Próprio', category: 'audio', symbol: 'interface', owner: 'artista', x: 58, y: 36, identification: 'Controladora / Mixer do artista', requiresPower: true, powerCount: 1 });
  const diL = makeEq({ id: 'eq-di', name: 'Direct Box Estéreo (DI)', category: 'audio', symbol: 'di', owner: 'casa', x: 48, y: 54, identification: 'Envio L/R ao P.A.' });
  const mon = makeEq({ id: 'eq-booth', name: 'Retorno Booth', category: 'monitores', symbol: 'monitor', owner: 'casa', x: 66, y: 74, requiresPower: true, powerCount: 1 });
  const outlet = makeEq({ id: 'eq-pwr', name: 'Tomada A', category: 'energia', symbol: 'power', owner: 'casa', x: 18, y: 26, powerSocketsCount: 4 });
  const mesa = makeMixer('eq-mesa', 'P.A. / Mesa da Casa', 22, 74, 2, 1, 1, 'Entrada P.A. + Booth');

  const conns: ConnectionItem[] = [
    makeConn('c1', lap, lap.ports[1].id, ctrl, ctrl.ports[0].id, 'usb', 'usb_dados', 'Cabo USB'),
    makeConn('c2', ctrl, ctrl.ports[2].id, diL, diL.ports[0].id, 'line', 'audio', '2x Cabo P10 (TS)'),
    makeConn('c3', diL, diL.ports[1].id, mesa, `p-${mesa.id}-xlr-1`, 'mic', 'audio', 'XLR - XLR'),
    makeConn('c4', mesa, `p-${mesa.id}-aux-1`, mon, mon.ports[0].id, 'line', 'retorno', 'XLR - XLR'),
    makeConn('cp1', outlet, outlet.ports[0].id, lap, lap.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('cp2', outlet, outlet.ports[1].id, ctrl, ctrl.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('cp3', outlet, outlet.ports[2].id, mon, mon.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('cp4', outlet, outlet.ports[3].id, mesa, mesa.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
  ];

  return {
    id: 'tpl-dj-equip-proprio',
    name: 'DJ com equipamento próprio',
    category: 'eletronica',
    complexity: 'intermediario',
    musiciansCount: 1,
    formationDescription: '1 integrante · DJ levando mixer/controladora própria',
    includedInstruments: ['Laptop DJ', 'Setup DJ Próprio (Artista)', 'Direct Box Estéreo', 'Retorno Booth', 'Mesa P.A. da Casa'],
    configuredSummary: 'Equipamento próprio do artista com DI para P.A., retorno e mesa dedicada',
    isOfficial: true,
    state: buildState({
      showDetails: { artistName: 'DJ (Equipamento Próprio)', showName: 'Showcase Set', lineUp: 'DJ com equipamento próprio', musiciansCount: 1 },
      equipments: [lap, ctrl, diL, mon, outlet, mesa],
      connections: conns,
      houseInfra: { paChannelsRequired: 2, monitorsRequired: 1, monitorMixesCount: 1, customRequirements: [{ id: 'req-mesa-dj', category: 'Mobiliário', title: 'Mesa / Praticável DJ', description: 'Mesa firme 120x60cm na altura da cintura', quantity: 1 }] },
    }),
  };
}

function buildSynthControladores(): RiderTemplate {
  const synth = makeEq({ id: 'eq-synth', name: 'Sintetizador Principal', category: 'teclados', symbol: 'keyboard', owner: 'artista', x: 34, y: 46, requiresPower: true, powerCount: 1 });
  const pad = makeEq({ id: 'eq-pad', name: 'Controlador / Sampler', category: 'digital', symbol: 'pad', owner: 'artista', x: 64, y: 38, requiresPower: true, powerCount: 1 });
  const lap = makeEq({
    id: 'eq-lap',
    name: 'Laptop / Sequenciador',
    category: 'computadores',
    symbol: 'laptop',
    owner: 'artista',
    x: 64,
    y: 58,
    requiresPower: true,
    powerCount: 1,
    ports: [
      { id: 'p-l-u1', name: 'USB Synth', direction: 'input', signalType: 'usb', connectorType: 'USB-C' },
      { id: 'p-l-u2', name: 'USB Pad', direction: 'input', signalType: 'usb', connectorType: 'USB-C' },
      { id: 'p-l-out', name: 'USB Interface', direction: 'output', signalType: 'usb', connectorType: 'USB-C' },
      ...createPowerInputPorts('eq-lap', 1),
    ],
  });
  const iface = makeEq({ id: 'eq-iface', name: 'Interface de Áudio', category: 'audio', symbol: 'interface', owner: 'artista', x: 46, y: 64, requiresPower: true, powerCount: 1 });
  const mon = makeEq({ id: 'eq-mon', name: 'Retorno de palco', category: 'monitores', symbol: 'monitor', owner: 'casa', x: 64, y: 80, requiresPower: true, powerCount: 1 });
  const outlet = makeEq({ id: 'eq-pwr', name: 'Tomada A', category: 'energia', symbol: 'power', owner: 'casa', x: 14, y: 26, powerSocketsCount: 6 });
  const mesa = makeMixer('eq-mesa', 'Mesa de Som / P.A.', 18, 80, 2, 2, 1, '4 ch · Synth + DAW');

  const conns: ConnectionItem[] = [
    makeConn('c1', synth, synth.ports[1].id, lap, 'p-l-u1', 'usb', 'usb_dados', 'USB MIDI'),
    makeConn('c2', pad, pad.ports[0].id, lap, 'p-l-u2', 'usb', 'usb_dados', 'USB'),
    makeConn('c3', lap, 'p-l-out', iface, iface.ports[0].id, 'usb', 'usb_dados', 'USB-C'),
    makeConn('c4', synth, synth.ports[0].id, mesa, `p-${mesa.id}-line-1`, 'line', 'audio', '2x Cabo P10 - P10'),
    makeConn('c5', iface, iface.ports[2].id, mesa, `p-${mesa.id}-line-2`, 'line', 'audio', '2x Cabo P10 - P10'),
    makeConn('c6', mesa, `p-${mesa.id}-aux-1`, mon, mon.ports[0].id, 'line', 'retorno', 'XLR - XLR'),
    makeConn('cp1', outlet, outlet.ports[0].id, synth, synth.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('cp2', outlet, outlet.ports[1].id, pad, pad.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('cp3', outlet, outlet.ports[2].id, lap, lap.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('cp4', outlet, outlet.ports[3].id, iface, iface.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('cp5', outlet, outlet.ports[4].id, mon, mon.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('cp6', outlet, outlet.ports[5].id, mesa, mesa.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
  ];

  return {
    id: 'tpl-synth-controladores',
    name: 'Performance com sintetizadores e controladores',
    category: 'eletronica',
    complexity: 'intermediario',
    musiciansCount: 1,
    formationDescription: '1 integrante · Sintetizador, sampler/pad e sequenciador via interface',
    includedInstruments: ['Sintetizador', 'Controlador/Sampler', 'Laptop', 'Interface de Áudio', 'Retorno', 'Mesa P.A.'],
    configuredSummary: 'Cadeia USB MIDI + áudio estéreo duplo, 6 conexões AC mapeadas',
    isOfficial: true,
    state: buildState({
      showDetails: { artistName: 'Synth Live Performance', showName: 'Performance Sintetizadores', lineUp: 'Sintetizador, Controlador e DAW', musiciansCount: 1 },
      equipments: [synth, pad, lap, iface, mon, outlet, mesa],
      connections: conns,
      houseInfra: { paChannelsRequired: 4, monitorsRequired: 1, monitorMixesCount: 1 },
    }),
  };
}

function buildHipHopMcDj(): RiderTemplate {
  const micMc = makeEq({ id: 'eq-mc', name: 'Microfone MC', category: 'microfones', symbol: 'microphone', owner: 'artista', x: 56, y: 60, identification: 'Sem fio ou com fio' });
  const lap = makeEq({ id: 'eq-lap', name: 'Laptop DJ (Beats)', category: 'computadores', symbol: 'laptop', owner: 'artista', x: 32, y: 34, requiresPower: true, powerCount: 1 });
  const dj = makeEq({ id: 'eq-dj', name: 'Mixer / Controladora DJ', category: 'audio', symbol: 'interface', owner: 'casa', x: 50, y: 34, requiresPower: true, powerCount: 1 });
  const monMc = makeEq({ id: 'eq-mon-mc', name: 'Retorno MC (Frente)', category: 'monitores', symbol: 'monitor', owner: 'casa', x: 64, y: 78, requiresPower: true, powerCount: 1 });
  const monDj = makeEq({ id: 'eq-mon-dj', name: 'Retorno DJ (Booth)', category: 'monitores', symbol: 'monitor', owner: 'casa', x: 74, y: 34, requiresPower: true, powerCount: 1 });
  const outlet = makeEq({ id: 'eq-pwr', name: 'Tomada A', category: 'energia', symbol: 'power', owner: 'casa', x: 14, y: 24, powerSocketsCount: 5 });
  const mesa = makeMixer('eq-mesa', 'Mesa de Som / P.A.', 20, 76, 2, 1, 2, 'MC + DJ L/R · 2 aux');

  const conns: ConnectionItem[] = [
    makeConn('c1', micMc, micMc.ports[0].id, mesa, `p-${mesa.id}-xlr-1`, 'mic', 'mic', 'XLR - XLR'),
    makeConn('c2', lap, lap.ports[1].id, dj, dj.ports[0].id, 'usb', 'usb_dados', 'Cabo USB'),
    makeConn('c3', dj, dj.ports[2].id, mesa, `p-${mesa.id}-line-1`, 'line', 'audio', '2x XLR / P10'),
    makeConn('c4', mesa, `p-${mesa.id}-aux-1`, monMc, monMc.ports[0].id, 'line', 'retorno', 'XLR - XLR'),
    makeConn('c5', mesa, `p-${mesa.id}-aux-2`, monDj, monDj.ports[0].id, 'line', 'retorno', 'XLR - XLR'),
    makeConn('cp1', outlet, outlet.ports[0].id, lap, lap.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('cp2', outlet, outlet.ports[1].id, dj, dj.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('cp3', outlet, outlet.ports[2].id, monMc, monMc.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('cp4', outlet, outlet.ports[3].id, monDj, monDj.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('cp5', outlet, outlet.ports[4].id, mesa, mesa.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
  ];

  return {
    id: 'tpl-hiphop-mc-dj',
    name: 'Hip-hop — MC e DJ',
    category: 'outras',
    complexity: 'intermediario',
    musiciansCount: 2,
    formationDescription: '2 integrantes · MC na frente do palco + DJ com base/beats',
    includedInstruments: ['Microfone MC', 'Laptop DJ', 'Mixer/Controladora DJ', 'Retorno MC', 'Retorno DJ Booth', 'Mesa P.A.'],
    configuredSummary: 'Voz MC + DJ L/R, 2 vias independentes de retorno (frente e booth)',
    isOfficial: true,
    state: buildState({
      showDetails: { artistName: 'MC & DJ', showName: 'Show Hip-Hop', lineUp: 'MC e DJ', musiciansCount: 2 },
      equipments: [micMc, lap, dj, monMc, monDj, outlet, mesa],
      connections: conns,
      houseInfra: { paChannelsRequired: 3, monitorsRequired: 2, monitorMixesCount: 2 },
    }),
  };
}

function buildInstrumentalTrio(): RiderTemplate {
  const guit = makeEq({ id: 'eq-guit', name: 'Guitarra', category: 'instrumentos', symbol: 'guitar', owner: 'artista', x: 76, y: 56 });
  const ped = makeEq({ id: 'eq-ped', name: 'Pedaleira', category: 'pedais', symbol: 'pedalboard', owner: 'artista', x: 72, y: 70, requiresPower: true, powerCount: 1 });
  const ampG = makeEq({ id: 'eq-amp-g', name: 'Amp Guitarra', category: 'amplificadores', symbol: 'amp', owner: 'casa', x: 84, y: 36, requiresPower: true, powerCount: 1 });
  const bx = makeEq({ id: 'eq-bx', name: 'Baixo', category: 'instrumentos', symbol: 'bass', owner: 'artista', x: 26, y: 54 });
  const ampB = makeEq({ id: 'eq-amp-b', name: 'Amp Baixo', category: 'amplificadores', symbol: 'amp', owner: 'casa', x: 18, y: 34, requiresPower: true, powerCount: 1 });
  const bat = makeEq({
    id: 'eq-bat',
    name: 'Bateria Acústica',
    category: 'bateria',
    symbol: 'drums',
    owner: 'casa',
    x: 50,
    y: 24,
    identification: '5 mics',
    drumConfig: { needsPower: false, powerCount: 0, isMicd: true, micCount: 5 },
  });
  const mon1 = makeEq({ id: 'eq-mon1', name: 'Retorno Esq.', category: 'monitores', symbol: 'monitor', owner: 'casa', x: 30, y: 78, requiresPower: true, powerCount: 1 });
  const mon2 = makeEq({ id: 'eq-mon2', name: 'Retorno Dir.', category: 'monitores', symbol: 'monitor', owner: 'casa', x: 72, y: 78, requiresPower: true, powerCount: 1 });
  const tomA = makeEq({ id: 'eq-tom-a', name: 'Tomada A', category: 'energia', symbol: 'power', owner: 'casa', x: 10, y: 18, powerSocketsCount: 4 });
  const tomB = makeEq({ id: 'eq-tom-b', name: 'Tomada B', category: 'energia', symbol: 'power', owner: 'casa', x: 88, y: 18, powerSocketsCount: 4 });
  const mesa = makeMixer('eq-mesa', 'Mesa de Som / P.A.', 12, 82, 7, 1, 2, '7 ch · 2 aux');

  const conns: ConnectionItem[] = [
    makeConn('c1', guit, guit.ports[0].id, ped, ped.ports[0].id, 'instrument', 'audio', 'Cabo P10 (TS)'),
    makeConn('c2', ped, ped.ports[1].id, ampG, ampG.ports[0].id, 'instrument', 'audio', 'Cabo P10 (TS)'),
    makeConn('c3', ampG, ampG.ports[1].id, mesa, `p-${mesa.id}-xlr-1`, 'mic', 'audio', 'XLR - XLR'),
    makeConn('c4', bx, bx.ports[0].id, ampB, ampB.ports[0].id, 'instrument', 'audio', 'Cabo P10 (TS)'),
    makeConn('c5', ampB, ampB.ports[1].id, mesa, `p-${mesa.id}-xlr-2`, 'mic', 'audio', 'XLR - XLR'),
    ...bat.ports.map((bp, i) =>
      makeConn(`cb-${i + 1}`, bat, bp.id, mesa, `p-${mesa.id}-xlr-${3 + i}`, 'mic', 'mic', 'XLR - XLR')
    ),
    makeConn('cm1', mesa, `p-${mesa.id}-aux-1`, mon1, mon1.ports[0].id, 'line', 'retorno', 'XLR - XLR'),
    makeConn('cm2', mesa, `p-${mesa.id}-aux-2`, mon2, mon2.ports[0].id, 'line', 'retorno', 'XLR - XLR'),
    makeConn('cp1', tomA, tomA.ports[0].id, ampB, ampB.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('cp2', tomA, tomA.ports[1].id, mon1, mon1.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('cp3', tomA, tomA.ports[2].id, mesa, mesa.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('cp4', tomB, tomB.ports[0].id, ampG, ampG.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('cp5', tomB, tomB.ports[1].id, ped, ped.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('cp6', tomB, tomB.ports[2].id, mon2, mon2.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
  ];

  return {
    id: 'tpl-instrumental-trio',
    name: 'Banda instrumental — trio',
    category: 'outras',
    complexity: 'intermediario',
    musiciansCount: 3,
    formationDescription: '3 integrantes · Guitarra, baixo e bateria (sem vocal)',
    includedInstruments: ['Guitarra + Pedaleira', 'Amp Guitarra', 'Baixo', 'Amp Baixo', 'Bateria (5 mics)', '2 Retornos'],
    configuredSummary: '7 canais de entrada instrumentais, 2 vias de retorno e energia AC',
    isOfficial: true,
    state: buildState({
      showDetails: { artistName: 'Trio Instrumental', showName: 'Show Instrumental', lineUp: 'Guitarra, Baixo, Bateria', musiciansCount: 3 },
      equipments: [guit, ped, ampG, bx, ampB, bat, mon1, mon2, tomA, tomB, mesa],
      connections: conns,
      houseInfra: { paChannelsRequired: 7, monitorsRequired: 2, monitorMixesCount: 2 },
    }),
  };
}

function buildInstrumentalQuarteto(): RiderTemplate {
  const guit = makeEq({ id: 'eq-guit', name: 'Guitarra', category: 'instrumentos', symbol: 'guitar', owner: 'artista', x: 76, y: 54 });
  const ped = makeEq({ id: 'eq-ped', name: 'Pedaleira', category: 'pedais', symbol: 'pedalboard', owner: 'artista', x: 72, y: 68, requiresPower: true, powerCount: 1 });
  const ampG = makeEq({ id: 'eq-amp-g', name: 'Amp Guitarra', category: 'amplificadores', symbol: 'amp', owner: 'casa', x: 86, y: 36, requiresPower: true, powerCount: 1 });
  const kbd = makeEq({ id: 'eq-kbd', name: 'Teclado / Piano Elétrico', category: 'teclados', symbol: 'keyboard', owner: 'artista', x: 24, y: 54, requiresPower: true, powerCount: 1 });
  const bx = makeEq({ id: 'eq-bx', name: 'Baixo', category: 'instrumentos', symbol: 'bass', owner: 'artista', x: 34, y: 36 });
  const ampB = makeEq({ id: 'eq-amp-b', name: 'Amp Baixo', category: 'amplificadores', symbol: 'amp', owner: 'casa', x: 22, y: 22, requiresPower: true, powerCount: 1 });
  const bat = makeEq({
    id: 'eq-bat',
    name: 'Bateria Acústica',
    category: 'bateria',
    symbol: 'drums',
    owner: 'casa',
    x: 54,
    y: 22,
    identification: '6 mics',
    drumConfig: { needsPower: false, powerCount: 0, isMicd: true, micCount: 6 },
  });
  const mon1 = makeEq({ id: 'eq-mon1', name: 'Retorno Esq.', category: 'monitores', symbol: 'monitor', owner: 'casa', x: 28, y: 80, requiresPower: true, powerCount: 1 });
  const mon2 = makeEq({ id: 'eq-mon2', name: 'Retorno Dir.', category: 'monitores', symbol: 'monitor', owner: 'casa', x: 74, y: 80, requiresPower: true, powerCount: 1 });
  const mon3 = makeEq({ id: 'eq-mon3', name: 'Retorno Bateria', category: 'monitores', symbol: 'monitor', owner: 'casa', x: 38, y: 20, requiresPower: true, powerCount: 1 });
  const tomA = makeEq({ id: 'eq-tom-a', name: 'Tomada A', category: 'energia', symbol: 'power', owner: 'casa', x: 10, y: 16, powerSocketsCount: 5 });
  const tomB = makeEq({ id: 'eq-tom-b', name: 'Tomada B', category: 'energia', symbol: 'power', owner: 'casa', x: 90, y: 16, powerSocketsCount: 5 });
  const mesa = makeMixer('eq-mesa', 'Mesa de Som / P.A.', 10, 84, 8, 2, 3, '10 ch · 3 aux');

  const conns: ConnectionItem[] = [
    makeConn('c1', guit, guit.ports[0].id, ped, ped.ports[0].id, 'instrument', 'audio', 'Cabo P10 (TS)'),
    makeConn('c2', ped, ped.ports[1].id, ampG, ampG.ports[0].id, 'instrument', 'audio', 'Cabo P10 (TS)'),
    makeConn('c3', ampG, ampG.ports[1].id, mesa, `p-${mesa.id}-xlr-1`, 'mic', 'audio', 'XLR - XLR'),
    makeConn('c4', kbd, kbd.ports[0].id, mesa, `p-${mesa.id}-line-1`, 'line', 'audio', '2x Cabo P10 - P10'),
    makeConn('c5', bx, bx.ports[0].id, ampB, ampB.ports[0].id, 'instrument', 'audio', 'Cabo P10 (TS)'),
    makeConn('c6', ampB, ampB.ports[1].id, mesa, `p-${mesa.id}-xlr-2`, 'mic', 'audio', 'XLR - XLR'),
    ...bat.ports.map((bp, i) =>
      makeConn(`cb-${i + 1}`, bat, bp.id, mesa, `p-${mesa.id}-xlr-${3 + i}`, 'mic', 'mic', 'XLR - XLR')
    ),
    makeConn('cm1', mesa, `p-${mesa.id}-aux-1`, mon1, mon1.ports[0].id, 'line', 'retorno', 'XLR - XLR'),
    makeConn('cm2', mesa, `p-${mesa.id}-aux-2`, mon2, mon2.ports[0].id, 'line', 'retorno', 'XLR - XLR'),
    makeConn('cm3', mesa, `p-${mesa.id}-aux-3`, mon3, mon3.ports[0].id, 'line', 'retorno', 'XLR - XLR'),
    makeConn('cp1', tomA, tomA.ports[0].id, kbd, kbd.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('cp2', tomA, tomA.ports[1].id, ampB, ampB.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('cp3', tomA, tomA.ports[2].id, mon1, mon1.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('cp4', tomA, tomA.ports[3].id, mon3, mon3.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('cp5', tomA, tomA.ports[4].id, mesa, mesa.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('cp6', tomB, tomB.ports[0].id, ampG, ampG.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('cp7', tomB, tomB.ports[1].id, ped, ped.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('cp8', tomB, tomB.ports[2].id, mon2, mon2.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
  ];

  return {
    id: 'tpl-instrumental-quarteto',
    name: 'Banda instrumental — quarteto',
    category: 'outras',
    complexity: 'avancado',
    musiciansCount: 4,
    formationDescription: '4 integrantes · Guitarra, teclado, baixo e bateria',
    includedInstruments: ['Guitarra + Pedaleira', 'Teclado / Piano', 'Baixo', 'Bateria (6 mics)', '2 Amps', '3 Retornos'],
    configuredSummary: '10 canais P.A. com teclado estéreo, bateria completa e 3 retornos',
    isOfficial: true,
    state: buildState({
      showDetails: { artistName: 'Quarteto Instrumental', showName: 'Jazz / Fusion Set', lineUp: 'Guitarra, Teclado, Baixo, Bateria', musiciansCount: 4 },
      equipments: [guit, ped, ampG, kbd, bx, ampB, bat, mon1, mon2, mon3, tomA, tomB, mesa],
      connections: conns,
      houseInfra: { paChannelsRequired: 10, monitorsRequired: 3, monitorMixesCount: 3 },
    }),
  };
}

function buildExperimental(): RiderTemplate {
  const guit = makeEq({ id: 'eq-guit', name: 'Guitarra / Violão Experimental', category: 'instrumentos', symbol: 'guitar', owner: 'artista', x: 74, y: 46 });
  const ped = makeEq({ id: 'eq-ped', name: 'Pedaleira / Loop Station', category: 'pedais', symbol: 'pedalboard', owner: 'artista', x: 72, y: 64, requiresPower: true, powerCount: 1 });
  const diG = makeEq({ id: 'eq-di-g', name: 'Direct Box (DI)', category: 'audio', symbol: 'di', owner: 'casa', x: 56, y: 66 });
  const synth = makeEq({ id: 'eq-synth', name: 'Sintetizador Modular / Teclado', category: 'teclados', symbol: 'keyboard', owner: 'artista', x: 30, y: 48, requiresPower: true, powerCount: 1 });
  const pad = makeEq({ id: 'eq-pad', name: 'Sampler / Controlador', category: 'digital', symbol: 'pad', owner: 'artista', x: 46, y: 34, requiresPower: true, powerCount: 1 });
  const lap = makeEq({ id: 'eq-lap', name: 'Laptop Processamento', category: 'computadores', symbol: 'laptop', owner: 'artista', x: 30, y: 28, requiresPower: true, powerCount: 1 });
  const iface = makeEq({ id: 'eq-iface', name: 'Interface de Áudio', category: 'audio', symbol: 'interface', owner: 'artista', x: 46, y: 52, requiresPower: true, powerCount: 1 });
  const mic = makeEq({ id: 'eq-mic', name: 'Microfone Texturas / Voz', category: 'microfones', symbol: 'microphone', owner: 'artista', x: 58, y: 46 });
  const mon1 = makeEq({ id: 'eq-mon1', name: 'Retorno Esq.', category: 'monitores', symbol: 'monitor', owner: 'casa', x: 34, y: 80, requiresPower: true, powerCount: 1 });
  const mon2 = makeEq({ id: 'eq-mon2', name: 'Retorno Dir.', category: 'monitores', symbol: 'monitor', owner: 'casa', x: 66, y: 80, requiresPower: true, powerCount: 1 });
  const tomA = makeEq({ id: 'eq-tom-a', name: 'Tomada A', category: 'energia', symbol: 'power', owner: 'casa', x: 10, y: 18, powerSocketsCount: 5 });
  const tomB = makeEq({ id: 'eq-tom-b', name: 'Tomada B', category: 'energia', symbol: 'power', owner: 'casa', x: 88, y: 18, powerSocketsCount: 4 });
  const mesa = makeMixer('eq-mesa', 'Mesa de Som / P.A.', 12, 82, 3, 2, 2, '6 ch híbridos · 2 aux');

  const conns: ConnectionItem[] = [
    makeConn('c1', guit, guit.ports[0].id, ped, ped.ports[0].id, 'instrument', 'audio', 'Cabo P10 (TS)'),
    makeConn('c2', ped, ped.ports[1].id, diG, diG.ports[0].id, 'instrument', 'audio', 'Cabo P10 (TS)'),
    makeConn('c3', diG, diG.ports[1].id, mesa, `p-${mesa.id}-xlr-1`, 'mic', 'audio', 'XLR - XLR'),
    makeConn('c4', mic, mic.ports[0].id, mesa, `p-${mesa.id}-xlr-2`, 'mic', 'mic', 'XLR - XLR'),
    makeConn('c5', pad, pad.ports[0].id, lap, lap.ports[0].id, 'usb', 'usb_dados', 'Cabo USB'),
    makeConn('c6', lap, lap.ports[1].id, iface, iface.ports[0].id, 'usb', 'usb_dados', 'Cabo USB-C'),
    makeConn('c7', iface, iface.ports[2].id, mesa, `p-${mesa.id}-line-1`, 'line', 'audio', '2x Cabo P10 - P10'),
    makeConn('c8', synth, synth.ports[0].id, mesa, `p-${mesa.id}-line-2`, 'line', 'audio', '2x Cabo P10 - P10'),
    makeConn('cm1', mesa, `p-${mesa.id}-aux-1`, mon1, mon1.ports[0].id, 'line', 'retorno', 'XLR - XLR'),
    makeConn('cm2', mesa, `p-${mesa.id}-aux-2`, mon2, mon2.ports[0].id, 'line', 'retorno', 'XLR - XLR'),
    makeConn('cp1', tomA, tomA.ports[0].id, lap, lap.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('cp2', tomA, tomA.ports[1].id, pad, pad.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('cp3', tomA, tomA.ports[2].id, iface, iface.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('cp4', tomA, tomA.ports[3].id, synth, synth.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('cp5', tomA, tomA.ports[4].id, mesa, mesa.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('cp6', tomB, tomB.ports[0].id, ped, ped.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('cp7', tomB, tomB.ports[1].id, mon1, mon1.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
    makeConn('cp8', tomB, tomB.ports[2].id, mon2, mon2.ports.find(p => p.signalType === 'power')!.id, 'power', 'energia', 'Cabo AC'),
  ];

  return {
    id: 'tpl-experimental',
    name: 'Formação experimental (instrumentos e eletrônicos)',
    category: 'outras',
    complexity: 'avancado',
    musiciansCount: 3,
    formationDescription: '3 integrantes · Guitarra/loops, sintetizadores, sampler e voz',
    includedInstruments: ['Guitarra + Loop Station', 'DI', 'Sintetizador', 'Sampler/Pad', 'Laptop + Interface', 'Microfone', '2 Retornos'],
    configuredSummary: 'Setup híbrido analógico + digital com áudio e USB roteados sem conflitos',
    isOfficial: true,
    state: buildState({
      showDetails: { artistName: 'Projeto Experimental', showName: 'Set Híbrido', lineUp: 'Guitarra/Loops, Sintetizadores, Eletrônicos e Voz', musiciansCount: 3 },
      equipments: [guit, ped, diG, synth, pad, lap, iface, mic, mon1, mon2, tomA, tomB, mesa],
      connections: conns,
      houseInfra: { paChannelsRequired: 6, monitorsRequired: 2, monitorMixesCount: 2 },
    }),
  };
}

export const OFFICIAL_RIDER_TEMPLATES: RiderTemplate[] = [
  // Artistas solo e acústicos (7)
  t01_vozViolaoBase,
  t02_vozViolaoMic,
  t03_vozViolaoLinha,
  t04_vozViolaoBoth,
  buildSoloTeclado(),
  buildDuoAcustico(),
  buildTrioAcustico(),

  // Rock e bandas (5)
  buildRockTrio(),
  buildRockQuarteto(),
  buildRockDuasGuitarras(),
  buildRockQuinteto(),
  buildBandaPop(),

  // Música eletrônica (4)
  buildDjSet(),
  buildLiveActEletronico(),
  buildDjEquipProprio(),
  buildSynthControladores(),

  // Outras formações (4)
  buildHipHopMcDj(),
  buildInstrumentalTrio(),
  buildInstrumentalQuarteto(),
  buildExperimental(),
];
