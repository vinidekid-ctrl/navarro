import {
  AcousticGuitarConfig,
  ConnectionCategory,
  ConnectionItem,
  DrumConfiguration,
  EquipmentItem,
  EquipmentPort,
  EquipmentSymbol,
  RiderState,
  SignalType,
  StageConfig,
  StageLabelItem,
} from '../types';

export type CompatibilityStatus = 'compatible' | 'unconfirmed' | 'warning';

export interface CompatibilityResult {
  status: CompatibilityStatus;
  reason: string;
  suggestedCategory: ConnectionCategory;
  suggestedSignalType: SignalType;
  suggestedCables: string[];
}

export type StageZone =
  | 'auto'
  | 'fundo_esq'
  | 'fundo_centro'
  | 'fundo_dir'
  | 'centro_esq'
  | 'centro'
  | 'centro_dir'
  | 'frente_esq'
  | 'frente_centro'
  | 'frente_dir'
  | 'foh_casa';

export interface RiderWarning {
  id: string;
  severity: 'warning' | 'info';
  title: string;
  description: string;
  tab: RiderState['activeTab'];
  connectionId?: string;
  equipmentId?: string;
}

const AUDIO_SIGNALS: SignalType[] = ['audio', 'mic', 'instrument', 'line'];

export function isUnspecified(val?: string | null): boolean {
  if (!val) return true;
  const normalized = val.trim().toLowerCase();
  return (
    normalized === '' ||
    normalized === 'não especificado' ||
    normalized === 'nao especificado' ||
    normalized === 'nao_especificado' ||
    normalized === 'a definir'
  );
}

export function inferConnectionCategory(signalType: SignalType): ConnectionCategory {
  switch (signalType) {
    case 'mic':
      return 'mic';
    case 'audio':
    case 'instrument':
    case 'line':
      return 'audio';
    case 'midi':
      return 'midi';
    case 'usb':
    case 'digital':
      return 'usb_dados';
    case 'power':
      return 'energia';
    case 'video':
      return 'video';
    default:
      return 'outro';
  }
}

function getConnectorFamily(connector: string): string {
  const c = connector.trim().toLowerCase();
  if (isUnspecified(c)) return 'unknown';
  if (c.includes('xlr')) return 'xlr';
  if (c.includes('p10') || c.includes('1/4') || c.includes('trs') || c.includes('ts')) return 'p10';
  if (c.includes('p2') || c.includes('3.5')) return 'p2';
  if (c.includes('rca')) return 'rca';
  if (c.includes('speakon') || c.includes('nl4') || c.includes('nl2')) return 'speakon';
  if (c.includes('midi') || c.includes('din')) return 'midi';
  if (c.includes('usb')) return 'usb';
  if (c.includes('iec') || c.includes('tomada') || c.includes('ac') || c.includes('powercon') || c.includes('energia')) return 'power';
  if (c.includes('hdmi') || c.includes('sdi') || c.includes('dmx')) return 'video_ctrl';
  if (c.includes('rj45') || c.includes('ethernet') || c.includes('cat')) return 'network';
  return c;
}

export function buildCableSuggestions(
  srcConn: string,
  dstConn: string,
  signal: SignalType
): string[] {
  const sf = getConnectorFamily(srcConn);
  const df = getConnectorFamily(dstConn);

  if (signal === 'power' || sf === 'power' || df === 'power') {
    return [
      'Cabo de força AC / Extensão elétrica aterrada',
      'Cabo IEC C13 - NBR 14136 (3 pinos)',
      'Cabo PowerCON - Tomada 2P+T',
    ];
  }

  if (signal === 'midi' || (sf === 'midi' && df === 'midi')) {
    return ['Cabo MIDI 5 pinos (DIN)', 'Cabo MIDI TRS para DIN'];
  }

  if (signal === 'usb' || (sf === 'usb' && df === 'usb')) {
    if (srcConn.toLowerCase() !== dstConn.toLowerCase() && sf === 'usb' && df === 'usb') {
      return [`Cabo ${srcConn} para ${dstConn}`, 'Cabo USB com adaptador OTG/Hub'];
    }
    return [`Cabo ${srcConn !== 'Não especificado' ? srcConn : 'USB'}`, 'Cabo USB-B para USB-C', 'Cabo USB-C para USB-C'];
  }

  if (sf === 'speakon' || df === 'speakon') {
    return ['Cabo Speakon - Speakon (caixa passiva)', 'Cabo Speakon - P10 (potência)'];
  }

  if (sf === 'xlr' && df === 'xlr') {
    return ['Cabo XLR - XLR balanceado', 'Cabo XLR via Meduza / Stagebox'];
  }

  if (sf === 'p10' && df === 'p10') {
    return ['Cabo P10 - P10 mono (TS)', 'Cabo P10 - P10 balanceado (TRS)'];
  }

  if ((sf === 'p10' && df === 'xlr') || (sf === 'xlr' && df === 'p10')) {
    return [
      'Cabo P10 + Direct Box (DI) + Cabo XLR',
      'Cabo P10 TRS para XLR balanceado',
    ];
  }

  if (sf === 'p2' || df === 'p2') {
    return ['Cabo P2 estéreo para 2x P10 mono', 'Cabo P2 para 2x RCA', 'Cabo P2 + Direct Box + XLR'];
  }

  if (sf === 'rca' || df === 'rca') {
    return ['Cabo RCA - RCA estéreo', 'Cabo RCA para 2x P10 mono'];
  }

  if (sf === 'network' || df === 'network') {
    return ['Cabo de Rede Cat5e / Cat6 blindado (EtherCON)'];
  }

  if (sf !== 'unknown' && df !== 'unknown') {
    if (sf === df) {
      return [`Cabo ${srcConn} - ${dstConn}`];
    }
    return [`Cabo ${srcConn} para ${dstConn} (com adaptador/conversor)`];
  }

  return ['Cabo XLR - XLR', 'Cabo P10 - P10', 'Cabo personalizado (especificar)'];
}

export function evaluateConnectionCompatibility(
  sourcePort?: EquipmentPort,
  destPort?: EquipmentPort
): CompatibilityResult {
  if (!sourcePort || !destPort) {
    return {
      status: 'unconfirmed',
      reason: 'Um dos pontos de conexão não foi encontrado ou especificado. Você pode registrar o cabo manualmente.',
      suggestedCategory: 'outro',
      suggestedSignalType: 'nao_especificado',
      suggestedCables: ['Cabo personalizado (especificar)'],
    };
  }

  // Determine effective signal type
  const srcSignal = sourcePort.signalType;
  const dstSignal = destPort.signalType;
  const effectiveSignal: SignalType =
    srcSignal !== 'nao_especificado' ? srcSignal : dstSignal;
  const suggestedCategory = inferConnectionCategory(effectiveSignal);
  const suggestedCables = buildCableSuggestions(
    sourcePort.connectorType,
    destPort.connectorType,
    effectiveSignal
  );

  // 1. Check Direction Mismatch
  if (sourcePort.direction === 'output' && destPort.direction === 'output') {
    return {
      status: 'warning',
      reason: `Atenção: ambos os pontos ("${sourcePort.name}" e "${destPort.name}") são SAÍDAS (Output). Conecte uma saída a uma entrada ou ponto bidirecional.`,
      suggestedCategory,
      suggestedSignalType: effectiveSignal,
      suggestedCables,
    };
  }

  if (sourcePort.direction === 'input' && destPort.direction === 'input') {
    return {
      status: 'warning',
      reason: `Atenção: ambos os pontos ("${sourcePort.name}" e "${destPort.name}") são ENTRADAS (Input). Verifique a direção do fluxo de sinal.`,
      suggestedCategory,
      suggestedSignalType: effectiveSignal,
      suggestedCables,
    };
  }

  // 2. Check Power vs Signal safety conflict
  const srcIsPower = srcSignal === 'power' || getConnectorFamily(sourcePort.connectorType) === 'power';
  const dstIsPower = dstSignal === 'power' || getConnectorFamily(destPort.connectorType) === 'power';
  const srcHasKnownNonPower =
    (!isUnspecified(sourcePort.signalType) && !srcIsPower) ||
    (getConnectorFamily(sourcePort.connectorType) !== 'unknown' && !srcIsPower);
  const dstHasKnownNonPower =
    (!isUnspecified(destPort.signalType) && !dstIsPower) ||
    (getConnectorFamily(destPort.connectorType) !== 'unknown' && !dstIsPower);
  if ((srcIsPower && dstHasKnownNonPower) || (dstIsPower && srcHasKnownNonPower)) {
    return {
      status: 'warning',
      reason: 'Incompatibilidade crítica: você está tentando conectar um ponto de energia elétrica (AC) a um ponto de sinal de áudio/dados.',
      suggestedCategory,
      suggestedSignalType: effectiveSignal,
      suggestedCables,
    };
  }

  // 3. Check USB / MIDI / Video cross-signal warnings
  if (
    srcSignal !== 'nao_especificado' &&
    dstSignal !== 'nao_especificado' &&
    srcSignal !== dstSignal
  ) {
    const bothAudio = AUDIO_SIGNALS.includes(srcSignal) && AUDIO_SIGNALS.includes(dstSignal);
    if (!bothAudio) {
      return {
        status: 'warning',
        reason: `Os tipos de sinal diferem (${srcSignal.toUpperCase()} -> ${dstSignal.toUpperCase()}). Confirme se há conversor ou interface intermediária.`,
        suggestedCategory,
        suggestedSignalType: effectiveSignal,
        suggestedCables,
      };
    }
  }

  // 4. Check Unspecified connector or signal
  if (
    isUnspecified(sourcePort.connectorType) ||
    isUnspecified(destPort.connectorType) ||
    srcSignal === 'nao_especificado' ||
    dstSignal === 'nao_especificado'
  ) {
    return {
      status: 'unconfirmed',
      reason: 'Um ou ambos os pontos possuem conector ou sinal "Não especificado". A compatibilidade técnica não pôde ser confirmada automaticamente; registre ou edite o cabo manualmente.',
      suggestedCategory,
      suggestedSignalType: effectiveSignal,
      suggestedCables,
    };
  }

  // 5. Check Connector mismatch that needs adapter/DI
  const sf = getConnectorFamily(sourcePort.connectorType);
  const df = getConnectorFamily(destPort.connectorType);
  if (sf !== df && !(sf === 'p10' && df === 'xlr') && !(sf === 'xlr' && df === 'p10')) {
    return {
      status: 'warning',
      reason: `Conectores diferentes (${sourcePort.connectorType} para ${destPort.connectorType}). Verifique se o cabo híbrido ou adaptador é adequado.`,
      suggestedCategory,
      suggestedSignalType: effectiveSignal,
      suggestedCables,
    };
  }

  if ((sf === 'p10' && df === 'xlr') || (sf === 'xlr' && df === 'p10')) {
    return {
      status: 'compatible',
      reason: `Compatível com uso de Direct Box (DI) ou cabo adaptador balanceado (${sourcePort.connectorType} -> ${destPort.connectorType}).`,
      suggestedCategory,
      suggestedSignalType: effectiveSignal,
      suggestedCables,
    };
  }

  return {
    status: 'compatible',
    reason: `Ligação compatível: ${sourcePort.direction === 'output' ? 'Saída' : 'Bidirecional'} (${sourcePort.connectorType}) para ${destPort.direction === 'input' ? 'Entrada' : 'Bidirecional'} (${destPort.connectorType}).`,
    suggestedCategory,
    suggestedSignalType: effectiveSignal,
    suggestedCables,
  };
}

export function inferDefaultRequiresPower(
  symbol: EquipmentSymbol,
  _name = '',
  _category = ''
): boolean {
  switch (symbol) {
    case 'amp':
    case 'pedalboard':
    case 'keyboard':
    case 'laptop':
    case 'pad':
    case 'interface':
    case 'monitor':
    case 'mixer':
    case 'pa':
      return true;
    case 'guitar':
    case 'bass':
    case 'microphone':
    case 'drums':
    case 'di':
    case 'stand':
    case 'musician':
    case 'power':
    case 'generic':
    default:
      return false;
  }
}

export function isPowerOutletEquipment(eq: EquipmentItem): boolean {
  const sym = eq.symbol || inferDefaultSymbol(eq.name, eq.category);
  return sym === 'power';
}

export function createDrumMicPorts(
  equipmentId: string,
  micCount: number
): EquipmentPort[] {
  const safeCount = Math.max(0, Math.min(24, Math.floor(micCount)));
  const ports: EquipmentPort[] = [];
  for (let i = 1; i <= safeCount; i++) {
    ports.push({
      id: `p-drum-${equipmentId}-${i}`,
      name: `Mic ${i}`,
      direction: 'output',
      signalType: 'mic',
      connectorType: 'XLR',
    });
  }
  return ports;
}

export function createPowerInputPorts(
  equipmentId: string,
  powerCount: number
): EquipmentPort[] {
  const safeCount = Math.max(0, Math.min(12, Math.floor(powerCount)));
  const ports: EquipmentPort[] = [];
  for (let i = 1; i <= safeCount; i++) {
    ports.push({
      id: `p-pwr-${equipmentId}-${i}`,
      name: safeCount === 1 ? 'Alimentação AC' : `Alimentação AC ${i}`,
      direction: 'input',
      signalType: 'power',
      connectorType: 'Tomada 2P+T',
    });
  }
  return ports;
}

export function createPowerOutletSockets(
  equipmentId: string,
  socketsCount: number
): EquipmentPort[] {
  const safeCount = Math.max(1, Math.min(24, Math.floor(socketsCount)));
  const ports: EquipmentPort[] = [];
  for (let i = 1; i <= safeCount; i++) {
    ports.push({
      id: `p-sock-${equipmentId}-${i}`,
      name: `Entrada ${i}`,
      direction: 'output',
      signalType: 'power',
      connectorType: 'Tomada 2P+T',
    });
  }
  return ports;
}

export function isPowerPortOccupied(
  eqId: string,
  portId: string,
  connections: ConnectionItem[],
  ignoreConnId?: string
): ConnectionItem | undefined {
  return connections.find(
    c =>
      c.id !== ignoreConnId &&
      ((c.sourceEquipmentId === eqId && c.sourcePortId === portId) ||
        (c.destEquipmentId === eqId && c.destPortId === portId))
  );
}

export interface PowerSocketSlotInfo {
  port: EquipmentPort;
  occupiedBy?: ConnectionItem;
}

export interface PowerSocketUsage {
  total: number;
  occupiedCount: number;
  availableCount: number;
  sockets: PowerSocketSlotInfo[];
  availableSockets: EquipmentPort[];
  occupiedSockets: EquipmentPort[];
}

export function getPowerSocketUsage(
  eq: EquipmentItem,
  connections: ConnectionItem[],
  ignoreConnId?: string
): PowerSocketUsage {
  const outletPorts = (eq.ports || []).filter(
    p => p.signalType === 'power' && p.direction === 'output'
  );
  const sockets: PowerSocketSlotInfo[] = outletPorts.map(port => ({
    port,
    occupiedBy: isPowerPortOccupied(eq.id, port.id, connections, ignoreConnId),
  }));
  const availableSockets = sockets.filter(s => !s.occupiedBy).map(s => s.port);
  const occupiedSockets = sockets.filter(s => Boolean(s.occupiedBy)).map(s => s.port);
  return {
    total: sockets.length,
    occupiedCount: occupiedSockets.length,
    availableCount: availableSockets.length,
    sockets,
    availableSockets,
    occupiedSockets,
  };
}

export interface PortSyncResult {
  equipment: EquipmentItem;
  removedPortIds: string[];
  affectedConnections: ConnectionItem[];
}

export function syncEquipmentPowerPorts(
  eq: EquipmentItem,
  requiresPower: boolean,
  powerCount: number,
  existingConnections: ConnectionItem[] = []
): PortSyncResult {
  const targetCount = requiresPower ? Math.max(1, Math.min(12, Math.floor(powerCount || 1))) : 0;
  const currentPorts = eq.ports || [];
  const nonPowerPorts = currentPorts.filter(
    p => !(p.signalType === 'power' && p.direction === 'input')
  );
  const currentPowerPorts = currentPorts.filter(
    p => p.signalType === 'power' && p.direction === 'input'
  );

  const keptPowerPorts = currentPowerPorts.slice(0, targetCount).map((p, idx) => ({
    ...p,
    name:
      targetCount === 1
        ? p.name.startsWith('Alimentação AC')
          ? 'Alimentação AC'
          : p.name
        : p.name.startsWith('Alimentação AC')
        ? `Alimentação AC ${idx + 1}`
        : p.name,
  }));

  const newPowerPorts: EquipmentPort[] = [];
  for (let i = keptPowerPorts.length + 1; i <= targetCount; i++) {
    let candidateId = `p-pwr-${eq.id}-${i}`;
    while (
      keptPowerPorts.some(p => p.id === candidateId) ||
      newPowerPorts.some(p => p.id === candidateId)
    ) {
      candidateId = `p-pwr-${eq.id}-${i}-${Math.random().toString(36).slice(2, 5)}`;
    }
    newPowerPorts.push({
      id: candidateId,
      name: targetCount === 1 ? 'Alimentação AC' : `Alimentação AC ${i}`,
      direction: 'input',
      signalType: 'power',
      connectorType: 'Tomada 2P+T',
    });
  }

  const nextPowerPorts = [...keptPowerPorts, ...newPowerPorts];
  const nextPorts = [...nonPowerPorts, ...nextPowerPorts];
  const keptIds = new Set(nextPorts.map(p => p.id));
  const removedPortIds = currentPorts.filter(p => !keptIds.has(p.id)).map(p => p.id);
  const removedSet = new Set(removedPortIds);
  const affectedConnections = existingConnections.filter(
    c =>
      (c.sourceEquipmentId === eq.id && removedSet.has(c.sourcePortId)) ||
      (c.destEquipmentId === eq.id && removedSet.has(c.destPortId))
  );

  return {
    equipment: {
      ...eq,
      requiresPower: targetCount > 0,
      powerCount: targetCount,
      ports: nextPorts,
    },
    removedPortIds,
    affectedConnections,
  };
}

export function getEffectiveDrumConfig(eq: EquipmentItem): DrumConfiguration {
  const micPorts = (eq.ports || []).filter(
    p => p.signalType === 'mic' && p.direction === 'output'
  );
  const powerPorts = (eq.ports || []).filter(
    p => p.signalType === 'power' && p.direction === 'input'
  );

  if (eq.drumConfig) {
    return {
      needsPower: Boolean(eq.drumConfig.needsPower),
      powerCount: eq.drumConfig.needsPower
        ? Math.max(1, Math.min(12, eq.drumConfig.powerCount || powerPorts.length || 1))
        : 0,
      isMicd: Boolean(eq.drumConfig.isMicd),
      micCount: eq.drumConfig.isMicd
        ? Math.max(1, Math.min(24, eq.drumConfig.micCount || micPorts.length || 4))
        : 0,
      detailedConfig: eq.drumConfig.detailedConfig
        ? {
            kitType: eq.drumConfig.detailedConfig.kitType === 'electronic' ? 'electronic' : 'acoustic',
            kickPedal: eq.drumConfig.detailedConfig.kickPedal === 'double' ? 'double' : 'single',
            components: Array.isArray(eq.drumConfig.detailedConfig.components)
              ? eq.drumConfig.detailedConfig.components
              : [],
          }
        : undefined,
    };
  }

  const needsPower = eq.requiresPower ?? powerPorts.length > 0;
  const powerCount = needsPower
    ? Math.max(1, Math.min(12, eq.powerCount ?? (powerPorts.length || 1)))
    : 0;
  const isMicd = micPorts.length > 0;
  const micCount = isMicd ? micPorts.length : 0;

  return {
    needsPower,
    powerCount,
    isMicd,
    micCount,
  };
}

export function syncDrumDynamicPorts(
  eq: EquipmentItem,
  config: DrumConfiguration,
  existingConnections: ConnectionItem[] = []
): PortSyncResult {
  const targetMics = config.isMicd ? Math.max(1, Math.min(24, Math.floor(config.micCount || 1))) : 0;
  const targetPower = config.needsPower
    ? Math.max(1, Math.min(12, Math.floor(config.powerCount || 1)))
    : 0;

  const currentPorts = eq.ports || [];
  const otherPorts = currentPorts.filter(
    p =>
      !(p.signalType === 'mic' && p.direction === 'output') &&
      !(p.signalType === 'power' && p.direction === 'input')
  );
  const currentMicPorts = currentPorts.filter(
    p => p.signalType === 'mic' && p.direction === 'output'
  );
  const currentPowerPorts = currentPorts.filter(
    p => p.signalType === 'power' && p.direction === 'input'
  );

  const keptMics = currentMicPorts.slice(0, targetMics);
  const addedMics: EquipmentPort[] = [];
  for (let i = keptMics.length + 1; i <= targetMics; i++) {
    let candId = `p-drum-${eq.id}-${i}`;
    while (keptMics.some(p => p.id === candId) || addedMics.some(p => p.id === candId)) {
      candId = `p-drum-${eq.id}-${i}-${Math.random().toString(36).slice(2, 5)}`;
    }
    addedMics.push({
      id: candId,
      name: `Mic ${i}`,
      direction: 'output',
      signalType: 'mic',
      connectorType: 'XLR',
    });
  }

  const keptPower = currentPowerPorts.slice(0, targetPower).map((p, idx) => ({
    ...p,
    name:
      targetPower === 1
        ? p.name.startsWith('Alimentação AC')
          ? 'Alimentação AC'
          : p.name
        : p.name.startsWith('Alimentação AC')
        ? `Alimentação AC ${idx + 1}`
        : p.name,
  }));
  const addedPower: EquipmentPort[] = [];
  for (let i = keptPower.length + 1; i <= targetPower; i++) {
    let candId = `p-pwr-${eq.id}-${i}`;
    while (keptPower.some(p => p.id === candId) || addedPower.some(p => p.id === candId)) {
      candId = `p-pwr-${eq.id}-${i}-${Math.random().toString(36).slice(2, 5)}`;
    }
    addedPower.push({
      id: candId,
      name: targetPower === 1 ? 'Alimentação AC' : `Alimentação AC ${i}`,
      direction: 'input',
      signalType: 'power',
      connectorType: 'Tomada 2P+T',
    });
  }

  const nextPorts = [...otherPorts, ...keptMics, ...addedMics, ...keptPower, ...addedPower];
  const keptIds = new Set(nextPorts.map(p => p.id));
  const removedPortIds = currentPorts.filter(p => !keptIds.has(p.id)).map(p => p.id);
  const removedSet = new Set(removedPortIds);
  const affectedConnections = existingConnections.filter(
    c =>
      (c.sourceEquipmentId === eq.id && removedSet.has(c.sourcePortId)) ||
      (c.destEquipmentId === eq.id && removedSet.has(c.destPortId))
  );

  const normalizedConfig: DrumConfiguration = {
    needsPower: targetPower > 0,
    powerCount: targetPower,
    isMicd: targetMics > 0,
    micCount: targetMics,
    detailedConfig: config.detailedConfig,
  };

  return {
    equipment: {
      ...eq,
      requiresPower: normalizedConfig.needsPower,
      powerCount: targetPower,
      drumConfig: normalizedConfig,
      ports: nextPorts,
    },
    removedPortIds,
    affectedConnections,
  };
}

export function isAcousticGuitarEquipment(eq: Pick<EquipmentItem, 'name' | 'identification' | 'symbol' | 'category' | 'acousticGuitarConfig'>): boolean {
  if (eq.acousticGuitarConfig) return true;
  const sym = eq.symbol || inferDefaultSymbol(eq.name, eq.category);
  if (sym !== 'guitar') return false;
  return /viol[aã]o|ac[uú]stic|nylon|a[cç]o/i.test(`${eq.name} ${eq.identification || ''}`);
}

export function formatAcousticGuitarIdentification(config: AcousticGuitarConfig): string {
  const stringLabel = config.stringType === 'nylon' ? 'Violão de nylon' : 'Violão de aço';
  if (config.captureMethod === 'mic') {
    const count = Math.max(1, config.micCount || 1);
    const micTxt = count === 1 ? '1 microfone' : `${count} microfones`;
    const phantomTxt = config.requiresPhantomPower ? ' · Phantom +48V' : '';
    return `${stringLabel} · ${micTxt}${phantomTxt}`;
  }
  if (config.captureMethod === 'line') {
    const diTxt = config.useDI ? ' · Linha P10 via DI' : ' · Linha P10';
    return `${stringLabel}${diTxt}`;
  }
  const count = Math.max(1, config.micCount || 1);
  const micTxt = count === 1 ? '1 mic' : `${count} mics`;
  const lineTxt = config.useDI ? 'linha P10 c/ DI' : 'linha P10';
  const phantomTxt = config.requiresPhantomPower ? ' · +48V' : '';
  return `${stringLabel} · ${micTxt} + ${lineTxt}${phantomTxt}`;
}

export function getEffectiveAcousticGuitarConfig(eq: EquipmentItem): AcousticGuitarConfig {
  if (eq.acousticGuitarConfig) {
    const mics = eq.acousticGuitarConfig.captureMethod === 'line'
      ? 0
      : Math.max(1, Math.min(8, eq.acousticGuitarConfig.micCount || 1));
    return {
      stringType: eq.acousticGuitarConfig.stringType === 'nylon' ? 'nylon' : 'steel',
      captureMethod: eq.acousticGuitarConfig.captureMethod || 'mic',
      micCount: mics,
      micLabels: eq.acousticGuitarConfig.micLabels ? [...eq.acousticGuitarConfig.micLabels] : undefined,
      requiresPhantomPower: Boolean(eq.acousticGuitarConfig.requiresPhantomPower),
      useDI: Boolean(eq.acousticGuitarConfig.useDI),
    };
  }

  const ports = eq.ports || [];
  const micPorts = ports.filter(p => p.direction === 'output' && (p.signalType === 'mic' || p.connectorType.toUpperCase() === 'XLR'));
  const linePorts = ports.filter(
    p => p.direction === 'output' && p.signalType !== 'mic' && p.signalType !== 'power'
  );
  const isNylon = /nylon/i.test(`${eq.name} ${eq.identification || ''} ${eq.notes || ''}`);
  const hasMic = micPorts.length > 0;
  const hasLine = linePorts.length > 0;
  const captureMethod: AcousticGuitarConfig['captureMethod'] =
    hasMic && hasLine ? 'both' : hasMic ? 'mic' : 'line';

  return {
    stringType: isNylon ? 'nylon' : 'steel',
    captureMethod,
    micCount: captureMethod === 'line' ? 0 : Math.max(1, micPorts.length || 1),
    micLabels: hasMic ? micPorts.map(p => p.name) : undefined,
    requiresPhantomPower: /phantom|48v|condensador/i.test(`${eq.identification || ''} ${eq.notes || ''}`),
    useDI: /\bdi\b|direct box/i.test(`${eq.identification || ''} ${eq.notes || ''}`),
  };
}

export function createAcousticGuitarPorts(
  equipmentId: string,
  config: AcousticGuitarConfig
): EquipmentPort[] {
  const ports: EquipmentPort[] = [];
  if (config.captureMethod === 'mic' || config.captureMethod === 'both') {
    const count = Math.max(1, Math.min(8, Math.floor(config.micCount || 1)));
    for (let i = 1; i <= count; i++) {
      const customLabel = config.micLabels?.[i - 1]?.trim();
      ports.push({
        id: `p-ag-mic-${equipmentId}-${i}`,
        name: customLabel || (count === 1 ? 'Mic Violão' : `Mic Violão ${i}`),
        direction: 'output',
        signalType: 'mic',
        connectorType: 'XLR',
      });
    }
  }
  if (config.captureMethod === 'line' || config.captureMethod === 'both') {
    ports.push({
      id: `p-ag-line-${equipmentId}`,
      name: 'Saída Linha P10',
      direction: 'output',
      signalType: 'instrument',
      connectorType: 'P10',
    });
  }
  return ports;
}

export function syncAcousticGuitarPorts(
  eq: EquipmentItem,
  config: AcousticGuitarConfig,
  existingConnections: ConnectionItem[] = []
): PortSyncResult {
  const wantsMic = config.captureMethod === 'mic' || config.captureMethod === 'both';
  const wantsLine = config.captureMethod === 'line' || config.captureMethod === 'both';
  const targetMics = wantsMic ? Math.max(1, Math.min(8, Math.floor(config.micCount || 1))) : 0;

  const currentPorts = eq.ports || [];
  const currentMicPorts = currentPorts.filter(
    p => p.direction === 'output' && (p.signalType === 'mic' || p.connectorType.toUpperCase() === 'XLR')
  );
  const currentLinePorts = currentPorts.filter(
    p =>
      p.direction === 'output' &&
      p.signalType !== 'mic' &&
      p.signalType !== 'power' &&
      p.connectorType.toUpperCase() !== 'XLR'
  );
  const otherPorts = currentPorts.filter(
    p => !currentMicPorts.includes(p) && !currentLinePorts.includes(p)
  );

  const keptMics = currentMicPorts.slice(0, targetMics).map((p, idx) => {
    const customLabel = config.micLabels?.[idx]?.trim();
    return {
      ...p,
      name: customLabel || (targetMics === 1 ? 'Mic Violão' : `Mic Violão ${idx + 1}`),
      direction: 'output' as const,
      signalType: 'mic' as const,
      connectorType: 'XLR',
    };
  });

  const addedMics: EquipmentPort[] = [];
  for (let i = keptMics.length + 1; i <= targetMics; i++) {
    let candId = `p-ag-mic-${eq.id}-${i}`;
    while (keptMics.some(p => p.id === candId) || addedMics.some(p => p.id === candId)) {
      candId = `p-ag-mic-${eq.id}-${i}-${Math.random().toString(36).slice(2, 5)}`;
    }
    const customLabel = config.micLabels?.[i - 1]?.trim();
    addedMics.push({
      id: candId,
      name: customLabel || (targetMics === 1 ? 'Mic Violão' : `Mic Violão ${i}`),
      direction: 'output',
      signalType: 'mic',
      connectorType: 'XLR',
    });
  }

  let keptLines: EquipmentPort[] = [];
  if (wantsLine) {
    if (currentLinePorts.length > 0) {
      keptLines = [{
        ...currentLinePorts[0],
        name: currentLinePorts[0].name || 'Saída Linha P10',
        direction: 'output',
        signalType: 'instrument',
        connectorType: 'P10',
      }];
    } else {
      keptLines = [{
        id: `p-ag-line-${eq.id}`,
        name: 'Saída Linha P10',
        direction: 'output',
        signalType: 'instrument',
        connectorType: 'P10',
      }];
    }
  }

  const nextPorts = [...otherPorts, ...keptMics, ...addedMics, ...keptLines];
  const keptIds = new Set(nextPorts.map(p => p.id));
  const removedPortIds = currentPorts.filter(p => !keptIds.has(p.id)).map(p => p.id);
  const removedSet = new Set(removedPortIds);
  const affectedConnections = existingConnections.filter(
    c =>
      (c.sourceEquipmentId === eq.id && removedSet.has(c.sourcePortId)) ||
      (c.destEquipmentId === eq.id && removedSet.has(c.destPortId))
  );

  const normalizedConfig: AcousticGuitarConfig = {
    stringType: config.stringType === 'nylon' ? 'nylon' : 'steel',
    captureMethod: config.captureMethod,
    micCount: targetMics,
    micLabels: targetMics > 0
      ? [...keptMics, ...addedMics].map(p => p.name)
      : undefined,
    requiresPhantomPower: wantsMic ? Boolean(config.requiresPhantomPower) : false,
    useDI: wantsLine ? Boolean(config.useDI) : false,
  };

  const shouldUpdateIdent =
    !eq.identification ||
    /^Viol[aã]o de (a[cç]o|nylon)/i.test(eq.identification.trim());

  return {
    equipment: {
      ...eq,
      identification: shouldUpdateIdent
        ? formatAcousticGuitarIdentification(normalizedConfig)
        : eq.identification,
      acousticGuitarConfig: normalizedConfig,
      ports: nextPorts,
    },
    removedPortIds,
    affectedConnections,
  };
}

export function syncPowerOutletSockets(
  eq: EquipmentItem,
  socketsCount: number,
  existingConnections: ConnectionItem[] = []
): PortSyncResult {
  const safeCount = Math.max(1, Math.min(24, Math.floor(socketsCount || 1)));
  const currentPorts = eq.ports || [];
  const otherPorts = currentPorts.filter(
    p => !(p.signalType === 'power' && p.direction === 'output')
  );
  const currentSockets = currentPorts.filter(
    p => p.signalType === 'power' && p.direction === 'output'
  );

  const keptSockets = currentSockets.slice(0, safeCount);
  const addedSockets: EquipmentPort[] = [];
  for (let i = keptSockets.length + 1; i <= safeCount; i++) {
    let candId = `p-sock-${eq.id}-${i}`;
    while (
      keptSockets.some(p => p.id === candId) ||
      addedSockets.some(p => p.id === candId)
    ) {
      candId = `p-sock-${eq.id}-${i}-${Math.random().toString(36).slice(2, 5)}`;
    }
    addedSockets.push({
      id: candId,
      name: `Entrada ${i}`,
      direction: 'output',
      signalType: 'power',
      connectorType: 'Tomada 2P+T',
    });
  }

  const nextPorts = [...otherPorts, ...keptSockets, ...addedSockets];
  const keptIds = new Set(nextPorts.map(p => p.id));
  const removedPortIds = currentPorts.filter(p => !keptIds.has(p.id)).map(p => p.id);
  const removedSet = new Set(removedPortIds);
  const affectedConnections = existingConnections.filter(
    c =>
      (c.sourceEquipmentId === eq.id && removedSet.has(c.sourcePortId)) ||
      (c.destEquipmentId === eq.id && removedSet.has(c.destPortId))
  );

  return {
    equipment: {
      ...eq,
      symbol: 'power',
      requiresPower: false,
      powerCount: 0,
      powerSocketsCount: safeCount,
      ports: nextPorts,
    },
    removedPortIds,
    affectedConnections,
  };
}

export function suggestNextPowerOutletName(equipments: EquipmentItem[]): string {
  const usedLetters = new Set<string>();
  const usedNames = new Set<string>();
  for (const eq of equipments) {
    usedNames.add(eq.name.trim().toLowerCase());
    const eqMatch = eq.name.trim().match(/^tomada\s+([a-z])$/i);
    if (eqMatch) usedLetters.add(eqMatch[1].toUpperCase());
    if (isPowerOutletEquipment(eq)) {
      for (const port of eq.ports || []) {
        const portMatch = port.name.trim().match(/^tomada\s+([a-z])$/i);
        if (portMatch) usedLetters.add(portMatch[1].toUpperCase());
      }
    }
  }
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  for (const ch of alphabet) {
    const candidate = `Tomada ${ch}`;
    if (!usedLetters.has(ch) && !usedNames.has(candidate.toLowerCase())) {
      return candidate;
    }
  }
  let idx = equipments.filter(isPowerOutletEquipment).length + 1;
  while (usedNames.has(`tomada ${idx}`)) {
    idx += 1;
  }
  return `Tomada ${idx}`;
}

export function createPowerOutletEquipment(params: {
  id?: string;
  name?: string;
  socketsCount?: number;
  owner?: 'artista' | 'casa';
  identification?: string;
  x?: number;
  y?: number;
  existingEquipments?: EquipmentItem[];
}): EquipmentItem {
  const existing = params.existingEquipments || [];
  const outletIdx = existing.filter(isPowerOutletEquipment).length;
  const id = params.id || `eq-pwr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
  const socketsCount = Math.max(1, Math.min(24, Math.floor(params.socketsCount ?? 4)));
  const name = params.name?.trim() || suggestNextPowerOutletName(existing);
  const owner = params.owner || 'casa';
  const defaultX = 18 + (outletIdx % 4) * 20;
  const defaultY = 18 + Math.floor(outletIdx / 4) * 18;

  return {
    id,
    name,
    category: 'energia',
    symbol: 'power',
    quantity: 1,
    identification: params.identification?.trim() || `${socketsCount} entradas AC`,
    owner,
    x: params.x ?? Math.min(88, defaultX),
    y: params.y ?? Math.min(86, defaultY),
    scale: 0.95,
    rotation: 0,
    positioned: true,
    color: owner === 'casa' ? '#dc2626' : '#f97316',
    requiresPower: false,
    powerCount: 0,
    powerSocketsCount: socketsCount,
    ports: createPowerOutletSockets(id, socketsCount),
  };
}

export function ensureEquipmentDefaultPorts(
  eq: EquipmentItem,
  options?: {
    drumMicCount?: number;
    requiresPower?: boolean;
    powerCount?: number;
    powerSocketsCount?: number;
    acousticGuitarConfig?: AcousticGuitarConfig;
  }
): EquipmentPort[] {
  if (eq.ports && eq.ports.length > 0) return eq.ports;
  const sym = eq.symbol || inferDefaultSymbol(eq.name, eq.category);
  const ports: EquipmentPort[] = [];
  const baseId = `p-def-${eq.id}`;

  const effectiveRequiresPower =
    options?.requiresPower ??
    eq.requiresPower ??
    (sym === 'drums' && eq.drumConfig ? eq.drumConfig.needsPower : inferDefaultRequiresPower(sym, eq.name, eq.category));

  const effectivePowerCount = effectiveRequiresPower
    ? Math.max(
        1,
        Math.min(
          12,
          Math.floor(
            options?.powerCount ??
              eq.powerCount ??
              (sym === 'drums' && eq.drumConfig ? eq.drumConfig.powerCount : 1)
          )
        )
      )
    : 0;

  const effectiveAcousticCfg = options?.acousticGuitarConfig ?? eq.acousticGuitarConfig;

  if (sym === 'microphone') {
    ports.push({ id: `${baseId}-out`, name: 'XLR Out', direction: 'output', signalType: 'mic', connectorType: 'XLR' });
  } else if (sym === 'guitar' && effectiveAcousticCfg) {
    ports.push(...createAcousticGuitarPorts(eq.id, effectiveAcousticCfg));
  } else if (sym === 'guitar' || sym === 'bass') {
    // Instrumentos passivos/ativos de cordas: apenas saída de áudio P10 (sem alimentação elétrica automática)
    ports.push({ id: `${baseId}-out`, name: 'Saída P10', direction: 'output', signalType: 'instrument', connectorType: 'P10' });
  } else if (sym === 'amp') {
    ports.push({ id: `${baseId}-in`, name: 'Entrada P10', direction: 'input', signalType: 'instrument', connectorType: 'P10' });
    ports.push({ id: `${baseId}-di`, name: 'Saída DI (XLR)', direction: 'output', signalType: 'mic', connectorType: 'XLR' });
  } else if (sym === 'pedalboard') {
    ports.push({ id: `${baseId}-in`, name: 'Entrada P10', direction: 'input', signalType: 'instrument', connectorType: 'P10' });
    ports.push({ id: `${baseId}-out`, name: 'Saída P10', direction: 'output', signalType: 'instrument', connectorType: 'P10' });
  } else if (sym === 'di') {
    ports.push({ id: `${baseId}-in`, name: 'Entrada P10', direction: 'input', signalType: 'instrument', connectorType: 'P10' });
    ports.push({ id: `${baseId}-out`, name: 'Saída XLR', direction: 'output', signalType: 'mic', connectorType: 'XLR' });
  } else if (sym === 'keyboard') {
    ports.push({ id: `${baseId}-out`, name: 'Saída L/R', direction: 'output', signalType: 'line', connectorType: 'P10' });
    ports.push({ id: `${baseId}-usb`, name: 'USB MIDI', direction: 'output', signalType: 'usb', connectorType: 'USB-B' });
  } else if (sym === 'laptop') {
    ports.push({ id: `${baseId}-in`, name: 'USB Host', direction: 'input', signalType: 'usb', connectorType: 'USB-C' });
    ports.push({ id: `${baseId}-out`, name: 'Audio Out', direction: 'output', signalType: 'audio', connectorType: 'P2' });
  } else if (sym === 'pad') {
    ports.push({ id: `${baseId}-usb`, name: 'USB Out', direction: 'output', signalType: 'usb', connectorType: 'USB-B' });
    ports.push({ id: `${baseId}-out`, name: 'Audio Out L/R', direction: 'output', signalType: 'line', connectorType: 'P10' });
  } else if (sym === 'interface') {
    ports.push({ id: `${baseId}-in`, name: 'Input', direction: 'input', signalType: 'mic', connectorType: 'XLR' });
    ports.push({ id: `${baseId}-out`, name: 'Master Out L/R', direction: 'output', signalType: 'line', connectorType: 'P10' });
  } else if (sym === 'monitor') {
    ports.push({ id: `${baseId}-in`, name: 'Mix In', direction: 'input', signalType: 'line', connectorType: 'XLR' });
  } else if (sym === 'mixer' || sym === 'pa') {
    ports.push({ id: `${baseId}-in-p10`, name: 'Entrada Linha P10', direction: 'input', signalType: 'line', connectorType: 'P10' });
    ports.push({ id: `${baseId}-in`, name: 'Ch 1 XLR', direction: 'input', signalType: 'audio', connectorType: 'XLR' });
    ports.push({ id: `${baseId}-out`, name: 'Master Out', direction: 'output', signalType: 'line', connectorType: 'XLR' });
  } else if (sym === 'power') {
    const sockets = Math.max(
      1,
      Math.min(24, Math.floor(options?.powerSocketsCount ?? eq.powerSocketsCount ?? 4))
    );
    return createPowerOutletSockets(eq.id, sockets);
  } else if (sym === 'drums') {
    // Bateria acústica gera apenas microfones se microfonada e energia apenas se configurada
    const effectiveMicCount =
      options?.drumMicCount ?? (eq.drumConfig?.isMicd ? eq.drumConfig.micCount : 0);
    if (effectiveMicCount && effectiveMicCount > 0) {
      ports.push(...createDrumMicPorts(eq.id, effectiveMicCount));
    }
    if (effectivePowerCount > 0) {
      ports.push(...createPowerInputPorts(eq.id, effectivePowerCount));
    }
    return ports;
  } else {
    // Itens sem natureza elétrica/áudio definida (suportes, mobiliário, músicos, genéricos) não recebem portas automáticas
    if (effectivePowerCount > 0) {
      ports.push(...createPowerInputPorts(eq.id, effectivePowerCount));
    }
    return ports;
  }

  if (effectivePowerCount > 0) {
    ports.push(...createPowerInputPorts(eq.id, effectivePowerCount));
  }

  return ports;
}

export interface PortPairCandidate {
  sourceEq: EquipmentItem;
  sourcePort: EquipmentPort;
  destEq: EquipmentItem;
  destPort: EquipmentPort;
  compatibility: CompatibilityResult;
}

export function findCompatiblePortPairs(
  eq1: EquipmentItem,
  eq2: EquipmentItem,
  existingConnections: ConnectionItem[] = []
): PortPairCandidate[] {
  const ports1 = ensureEquipmentDefaultPorts(eq1);
  const ports2 = ensureEquipmentDefaultPorts(eq2);
  const candidates: PortPairCandidate[] = [];

  const checkPair = (srcEq: EquipmentItem, srcP: EquipmentPort, dstEq: EquipmentItem, dstP: EquipmentPort) => {
    // Cannot connect pure input to pure input or pure output to pure output
    if (srcP.direction === 'input' || dstP.direction === 'output') return;

    // Check if duplicate connection already exists
    const alreadyConnected = existingConnections.some(
      c =>
        c.sourceEquipmentId === srcEq.id &&
        c.sourcePortId === srcP.id &&
        c.destEquipmentId === dstEq.id &&
        c.destPortId === dstP.id
    );
    if (alreadyConnected) return;

    // Physical electrical outlets cannot share one socket among multiple equipments,
    // nor can one AC power input port receive two independent AC feeds simultaneously.
    if (srcP.signalType === 'power' && srcP.direction === 'output') {
      if (isPowerPortOccupied(srcEq.id, srcP.id, existingConnections)) return;
    }
    if (dstP.signalType === 'power' && dstP.direction === 'input') {
      if (isPowerPortOccupied(dstEq.id, dstP.id, existingConnections)) return;
    }

    const compat = evaluateConnectionCompatibility(srcP, dstP);
    if (compat.status === 'warning') {
      // Reject incompatible signal functions, power conflicts, or mismatched non-DI connectors
      return;
    }

    candidates.push({
      sourceEq: srcEq,
      sourcePort: srcP,
      destEq: dstEq,
      destPort: dstP,
      compatibility: compat,
    });
  };

  // Check orientation eq1 -> eq2
  for (const p1 of ports1) {
    for (const p2 of ports2) {
      checkPair(eq1, p1, eq2, p2);
    }
  }

  // Also check reverse orientation eq2 -> eq1 if forward had no exact connector match
  const hasForwardExact = candidates.some(
    c => getConnectorFamily(c.sourcePort.connectorType) === getConnectorFamily(c.destPort.connectorType)
  );
  if (candidates.length === 0 || !hasForwardExact) {
    const reverseCandidates: PortPairCandidate[] = [];
    for (const p2 of ports2) {
      for (const p1 of ports1) {
        const prevLen = candidates.length;
        checkPair(eq2, p2, eq1, p1);
        if (candidates.length > prevLen) {
          reverseCandidates.push(candidates.pop()!);
        }
      }
    }
    const hasReverseExact = reverseCandidates.some(
      c => getConnectorFamily(c.sourcePort.connectorType) === getConnectorFamily(c.destPort.connectorType)
    );
    if (candidates.length === 0 || (!hasForwardExact && hasReverseExact)) {
      if (!hasForwardExact && hasReverseExact) {
        candidates.length = 0;
      }
      candidates.push(...reverseCandidates);
    }
  }

  // Sort candidates by compatibility quality & direct connector match
  candidates.sort((a, b) => {
    const aExactConn =
      getConnectorFamily(a.sourcePort.connectorType) === getConnectorFamily(a.destPort.connectorType) &&
      getConnectorFamily(a.sourcePort.connectorType) !== 'unknown';
    const bExactConn =
      getConnectorFamily(b.sourcePort.connectorType) === getConnectorFamily(b.destPort.connectorType) &&
      getConnectorFamily(b.sourcePort.connectorType) !== 'unknown';
    if (aExactConn && !bExactConn) return -1;
    if (!aExactConn && bExactConn) return 1;

    const aSignalExact = a.sourcePort.signalType === a.destPort.signalType && a.sourcePort.signalType !== 'nao_especificado';
    const bSignalExact = b.sourcePort.signalType === b.destPort.signalType && b.sourcePort.signalType !== 'nao_especificado';
    if (aSignalExact && !bSignalExact) return -1;
    if (!aSignalExact && bSignalExact) return 1;

    if (a.compatibility.status === 'compatible' && b.compatibility.status !== 'compatible') return -1;
    if (a.compatibility.status !== 'compatible' && b.compatibility.status === 'compatible') return 1;

    return 0;
  });

  return candidates;
}

export function diagnoseIncompatibleEquipments(
  eq1: EquipmentItem,
  eq2: EquipmentItem,
  existingConnections: ConnectionItem[] = []
): string {
  const ports1 = ensureEquipmentDefaultPorts(eq1);
  const ports2 = ensureEquipmentDefaultPorts(eq2);

  let foundDuplicate = false;
  let foundOccupiedPowerOutlet: { name: string; total: number } | null = null;
  let foundOccupiedPowerInput: string | null = null;
  let foundWarningReason: string | null = null;
  let hasDirectionalPair = false;

  const inspectDirection = (srcEq: EquipmentItem, srcPorts: EquipmentPort[], dstEq: EquipmentItem, dstPorts: EquipmentPort[]) => {
    for (const sp of srcPorts) {
      for (const dp of dstPorts) {
        if (sp.direction === 'input' || dp.direction === 'output') continue;
        hasDirectionalPair = true;
        const already = existingConnections.some(
          c =>
            c.sourceEquipmentId === srcEq.id &&
            c.sourcePortId === sp.id &&
            c.destEquipmentId === dstEq.id &&
            c.destPortId === dp.id
        );
        if (already) {
          foundDuplicate = true;
          continue;
        }
        const compat = evaluateConnectionCompatibility(sp, dp);
        if (compat.status === 'warning') {
          if (!foundWarningReason) foundWarningReason = compat.reason;
          continue;
        }
        if (sp.signalType === 'power' && sp.direction === 'output' && isPowerPortOccupied(srcEq.id, sp.id, existingConnections)) {
          const totalOut = srcPorts.filter(p => p.signalType === 'power' && p.direction === 'output').length;
          foundOccupiedPowerOutlet = { name: srcEq.name, total: totalOut };
          continue;
        }
        if (dp.signalType === 'power' && dp.direction === 'input' && isPowerPortOccupied(dstEq.id, dp.id, existingConnections)) {
          foundOccupiedPowerInput = `${dstEq.name} (${dp.name})`;
          continue;
        }
      }
    }
  };

  inspectDirection(eq1, ports1, eq2, ports2);
  inspectDirection(eq2, ports2, eq1, ports1);

  if (foundOccupiedPowerOutlet) {
    const o = foundOccupiedPowerOutlet as { name: string; total: number };
    return `Todas as entradas de energia de ${o.name} (${o.total}/${o.total}) já estão ocupadas. Aumente o número de entradas ou adicione outra tomada.`;
  }
  if (foundOccupiedPowerInput) {
    return `A entrada de energia de ${foundOccupiedPowerInput} já está alimentada por outra tomada.`;
  }
  if (foundWarningReason) return foundWarningReason;
  if (foundDuplicate) {
    return `As portas compatíveis entre ${eq1.name} e ${eq2.name} já estão conectadas.`;
  }
  if (!hasDirectionalPair) {
    const p1AllIn = ports1.every(p => p.direction === 'input');
    const p2AllIn = ports2.every(p => p.direction === 'input');
    if (p1AllIn && p2AllIn) {
      return `Incompatível: ${eq1.name} e ${eq2.name} possuem apenas portas de ENTRADA. Conecte uma saída a uma entrada.`;
    }
    return `Incompatível pela direção do sinal entre ${eq1.name} e ${eq2.name}: ligue sempre uma saída a uma entrada.`;
  }
  return `Não há portas livres compatíveis entre ${eq1.name} e ${eq2.name}. Edite as portas manualmente se precisar de um adaptador específico.`;
}

export interface ConnectionEditCandidate {
  signalType?: SignalType;
  category?: ConnectionCategory;
  cableType?: string;
  existingConnections?: ConnectionItem[];
  editingConnectionId?: string;
}

export interface ConnectionEditValidation {
  valid: boolean;
  reason: string;
  compatibility: CompatibilityResult;
}

function isAudioPort(port: EquipmentPort): boolean {
  const family = getConnectorFamily(port.connectorType);
  return (
    AUDIO_SIGNALS.includes(port.signalType) ||
    ['xlr', 'p10', 'p2', 'rca', 'speakon'].includes(family)
  );
}

function isPowerPort(port: EquipmentPort): boolean {
  return port.signalType === 'power' || getConnectorFamily(port.connectorType) === 'power';
}

function isUsbPort(port: EquipmentPort): boolean {
  return port.signalType === 'usb' || getConnectorFamily(port.connectorType) === 'usb';
}

function isMidiPort(port: EquipmentPort): boolean {
  return port.signalType === 'midi' || getConnectorFamily(port.connectorType) === 'midi';
}

function isDigitalPort(port: EquipmentPort): boolean {
  const family = getConnectorFamily(port.connectorType);
  return (
    port.signalType === 'digital' ||
    port.signalType === 'usb' ||
    ['usb', 'network', 'video_ctrl'].includes(family)
  );
}

function isVideoPort(port: EquipmentPort): boolean {
  const family = getConnectorFamily(port.connectorType);
  return port.signalType === 'video' || family === 'video_ctrl';
}

function hasPortSignalOrConnector(port: EquipmentPort): boolean {
  return !isUnspecified(port.signalType) || getConnectorFamily(port.connectorType) !== 'unknown';
}

function describeUnspecifiedParts(
  srcPort: EquipmentPort,
  dstPort: EquipmentPort,
  candidateSignal?: SignalType
): string {
  const missing: string[] = [];
  if (isUnspecified(srcPort.connectorType) || isUnspecified(srcPort.signalType)) {
    missing.push(`porta de origem "${srcPort.name}"`);
  }
  if (isUnspecified(dstPort.connectorType) || isUnspecified(dstPort.signalType)) {
    missing.push(`porta de destino "${dstPort.name}"`);
  }
  if (candidateSignal === 'nao_especificado') {
    missing.push('tipo de sinal da conexão');
  }
  if (missing.length === 0) {
    return 'Compatibilidade não confirmada automaticamente. Confirme o tipo de sinal e os conectores antes de salvar.';
  }
  return `Compatibilidade não confirmada: falta especificar ${missing.join(' e ')}. Você pode salvar manualmente, mas revise no mapa.`;
}

function failValidation(
  reason: string,
  baseCompat: CompatibilityResult
): ConnectionEditValidation {
  return {
    valid: false,
    reason,
    compatibility: {
      ...baseCompat,
      status: 'warning',
      reason,
    },
  };
}

export function validateConnectionEdit(
  srcEq?: EquipmentItem,
  srcPort?: EquipmentPort,
  dstEq?: EquipmentItem,
  dstPort?: EquipmentPort,
  candidate?: ConnectionEditCandidate
): ConnectionEditValidation {
  const compat = evaluateConnectionCompatibility(srcPort, dstPort);

  if (!srcEq || !dstEq) {
    return failValidation('Selecione os equipamentos de origem e destino para continuar.', compat);
  }

  if (srcEq.id === dstEq.id) {
    return failValidation('Origem e destino não podem ser o mesmo equipamento.', compat);
  }

  if (!srcPort || !dstPort) {
    return failValidation('Selecione uma porta válida na origem e uma porta válida no destino.', compat);
  }

  if (srcPort.direction === 'input') {
    return failValidation(
      `Direção incompatível: a porta de origem "${srcPort.name}" é uma ENTRADA. Escolha uma porta de SAÍDA ou bidirecional na origem.`,
      compat
    );
  }

  if (dstPort.direction === 'output') {
    return failValidation(
      `Direção incompatível: a porta de destino "${dstPort.name}" é uma SAÍDA. Escolha uma porta de ENTRADA ou bidirecional no destino.`,
      compat
    );
  }

  if (compat.status === 'warning') {
    return failValidation(compat.reason, compat);
  }

  // Check physical electrical socket / power input single-occupancy
  if (candidate?.existingConnections) {
    if (srcPort.signalType === 'power' && srcPort.direction === 'output') {
      const occ = isPowerPortOccupied(
        srcEq.id,
        srcPort.id,
        candidate.existingConnections,
        candidate.editingConnectionId
      );
      if (occ) {
        const occTarget = occ.label || 'outro equipamento';
        return failValidation(
          `A entrada "${srcPort.name}" de ${srcEq.name} já está ocupada (${occTarget}). Escolha uma entrada livre ou aumente a quantidade de entradas.`,
          compat
        );
      }
    }
    if (dstPort.signalType === 'power' && dstPort.direction === 'input') {
      const occ = isPowerPortOccupied(
        dstEq.id,
        dstPort.id,
        candidate.existingConnections,
        candidate.editingConnectionId
      );
      if (occ) {
        return failValidation(
          `A porta "${dstPort.name}" de ${dstEq.name} já está recebendo energia de outra tomada.`,
          compat
        );
      }
    }
  }

  const sig = candidate?.signalType;
  const cat = candidate?.category;
  const cable = candidate?.cableType?.trim() || '';

  const srcPow = isPowerPort(srcPort);
  const dstPow = isPowerPort(dstPort);
  const anyPowerPort = srcPow || dstPow;
  const bothKnownNonPowerPorts =
    hasPortSignalOrConnector(srcPort) && hasPortSignalOrConnector(dstPort) && !srcPow && !dstPow;
  const anyKnownNonPowerPort =
    (hasPortSignalOrConnector(srcPort) && !srcPow) ||
    (hasPortSignalOrConnector(dstPort) && !dstPow);

  // Validate ConnectionItem.signalType against selected ports
  if (sig) {
    if (sig === 'power') {
      if (anyKnownNonPowerPort && !anyPowerPort) {
        return failValidation(
          `Incompatibilidade crítica: o tipo de sinal Energia (AC) não pode ser usado em portas de áudio/dados (${srcPort.connectorType} → ${dstPort.connectorType}).`,
          compat
        );
      }
    } else if (anyPowerPort) {
      if (sig !== 'nao_especificado') {
        return failValidation(
          `Incompatibilidade crítica: portas de energia elétrica (${srcPort.connectorType} → ${dstPort.connectorType}) não aceitam sinal "${sig.toUpperCase()}". Selecione Energia (AC).`,
          compat
        );
      }
    } else if (AUDIO_SIGNALS.includes(sig)) {
      const srcBlocking =
        hasPortSignalOrConnector(srcPort) && !isAudioPort(srcPort) && !isUnspecified(srcPort.signalType);
      const dstBlocking =
        hasPortSignalOrConnector(dstPort) && !isAudioPort(dstPort) && !isUnspecified(dstPort.signalType);
      if (srcBlocking || dstBlocking) {
        const badPort = srcBlocking ? srcPort : dstPort;
        return failValidation(
          `Sinal de áudio incompatível com a porta "${badPort.name}" (${badPort.signalType.toUpperCase()} · ${badPort.connectorType}).`,
          compat
        );
      }
    } else if (sig === 'usb') {
      const srcKnownNonUsb =
        hasPortSignalOrConnector(srcPort) && !isUsbPort(srcPort) && !isUnspecified(srcPort.signalType);
      const dstKnownNonUsb =
        hasPortSignalOrConnector(dstPort) && !isUsbPort(dstPort) && !isUnspecified(dstPort.signalType);
      if (srcKnownNonUsb || dstKnownNonUsb) {
        return failValidation(
          `Sinal USB incompatível com as portas selecionadas (${srcPort.connectorType} → ${dstPort.connectorType}). Utilize portas USB ou altere o tipo de sinal.`,
          compat
        );
      }
    } else if (sig === 'midi') {
      const srcSupportsMidi = isMidiPort(srcPort) || isUsbPort(srcPort) || isUnspecified(srcPort.signalType);
      const dstSupportsMidi = isMidiPort(dstPort) || isUsbPort(dstPort) || isUnspecified(dstPort.signalType);
      if ((hasPortSignalOrConnector(srcPort) && !srcSupportsMidi) || (hasPortSignalOrConnector(dstPort) && !dstSupportsMidi)) {
        return failValidation(
          `Sinal MIDI incompatível com as portas analógicas (${srcPort.connectorType} → ${dstPort.connectorType}). Selecione portas MIDI/USB ou ajuste o tipo de sinal.`,
          compat
        );
      }
    } else if (sig === 'digital') {
      const srcSupportsDigital = isDigitalPort(srcPort) || isUnspecified(srcPort.signalType);
      const dstSupportsDigital = isDigitalPort(dstPort) || isUnspecified(dstPort.signalType);
      if ((hasPortSignalOrConnector(srcPort) && !srcSupportsDigital) || (hasPortSignalOrConnector(dstPort) && !dstSupportsDigital)) {
        return failValidation(
          `Sinal digital incompatível com as portas selecionadas (${srcPort.connectorType} → ${dstPort.connectorType}).`,
          compat
        );
      }
    } else if (sig === 'video') {
      const srcSupportsVideo =
        isVideoPort(srcPort) || getConnectorFamily(srcPort.connectorType) === 'network' || isUnspecified(srcPort.signalType);
      const dstSupportsVideo =
        isVideoPort(dstPort) || getConnectorFamily(dstPort.connectorType) === 'network' || isUnspecified(dstPort.signalType);
      if ((hasPortSignalOrConnector(srcPort) && !srcSupportsVideo) || (hasPortSignalOrConnector(dstPort) && !dstSupportsVideo)) {
        return failValidation(
          `Sinal de vídeo incompatível com as portas selecionadas (${srcPort.connectorType} → ${dstPort.connectorType}).`,
          compat
        );
      }
    }
  }

  // Validate ConnectionItem.category when it influences technical compatibility
  if (cat) {
    if (cat === 'energia' && (bothKnownNonPowerPorts || (sig && sig !== 'power' && sig !== 'nao_especificado' && sig !== 'other'))) {
      return failValidation(
        'Categoria "Energia" incompatível com portas ou sinal de áudio/dados. Ajuste a categoria ou o tipo de sinal.',
        compat
      );
    }
    if (cat !== 'energia' && cat !== 'outro' && anyPowerPort) {
      return failValidation(
        'Portas de energia elétrica exigem a categoria "Energia" (ou "Outros").',
        compat
      );
    }
    if ((cat === 'audio' || cat === 'mic' || cat === 'retorno') && sig && !AUDIO_SIGNALS.includes(sig) && sig !== 'nao_especificado' && sig !== 'other') {
      return failValidation(
        `A categoria selecionada (${cat.toUpperCase()}) não corresponde ao tipo de sinal "${sig.toUpperCase()}".`,
        compat
      );
    }
    if (cat === 'midi' && sig && sig !== 'midi' && sig !== 'usb' && sig !== 'nao_especificado' && sig !== 'other') {
      return failValidation(
        `A categoria MIDI não é compatível com o sinal "${sig.toUpperCase()}".`,
        compat
      );
    }
    if (cat === 'usb_dados' && sig && sig !== 'usb' && sig !== 'digital' && sig !== 'midi' && sig !== 'nao_especificado' && sig !== 'other') {
      return failValidation(
        `A categoria USB / Dados não é compatível com o sinal "${sig.toUpperCase()}".`,
        compat
      );
    }
    if (cat === 'video' && sig && sig !== 'video' && sig !== 'nao_especificado' && sig !== 'other') {
      return failValidation(
        `A categoria Vídeo não é compatível com o sinal "${sig.toUpperCase()}".`,
        compat
      );
    }
  }

  // Validate cableType when it explicitly introduces a cross-domain mismatch
  if (cable) {
    const cableLower = cable.toLowerCase();
    const looksLikePowerCable = /\b(for[cç]a|iec|powercon|2p\+t|extens[aã]o el[eé]trica|tomada)\b/i.test(cableLower);
    const looksLikeUsbCable = /\busb\b/i.test(cableLower);
    const looksLikeAudioCable = /\b(xlr|p10|p2|rca|speakon|direct box)\b/i.test(cableLower);

    if (looksLikePowerCable && bothKnownNonPowerPorts && sig !== 'power') {
      return failValidation(
        `O cabo informado ("${cable}") é de energia elétrica (AC), incompatível com portas de sinal (${srcPort.connectorType} → ${dstPort.connectorType}).`,
        compat
      );
    }
    if (looksLikeAudioCable && anyPowerPort) {
      return failValidation(
        `O cabo informado ("${cable}") é de áudio, incompatível com portas de energia elétrica.`,
        compat
      );
    }
    if (looksLikeUsbCable && bothKnownNonPowerPorts && !isUsbPort(srcPort) && !isUsbPort(dstPort) && sig !== 'usb' && sig !== 'digital') {
      return failValidation(
        `O cabo informado ("${cable}") é USB, incompatível com portas analógicas (${srcPort.connectorType} → ${dstPort.connectorType}).`,
        compat
      );
    }
  }

  // Unconfirmed state when ports or connection signal are unspecified (never invent green compatibility)
  if (
    compat.status === 'unconfirmed' ||
    sig === 'nao_especificado' ||
    sig === 'other'
  ) {
    const unconfirmedReason =
      sig === 'other' && compat.status === 'compatible'
        ? 'Tipo de sinal definido como "Outro"; confirme manualmente a compatibilidade com as portas selecionadas.'
        : describeUnspecifiedParts(srcPort, dstPort, sig);
    return {
      valid: true,
      reason: unconfirmedReason,
      compatibility: {
        ...compat,
        status: 'unconfirmed',
        reason: unconfirmedReason,
        suggestedSignalType: sig && sig !== 'nao_especificado' ? sig : compat.suggestedSignalType,
        suggestedCategory: cat || compat.suggestedCategory,
      },
    };
  }

  const effectiveSignal = sig || compat.suggestedSignalType;
  const effectiveCategory = cat || inferConnectionCategory(effectiveSignal);

  return {
    valid: true,
    reason: compat.reason,
    compatibility: {
      ...compat,
      suggestedSignalType: effectiveSignal,
      suggestedCategory: effectiveCategory,
      suggestedCables: buildCableSuggestions(
        srcPort.connectorType,
        dstPort.connectorType,
        effectiveSignal
      ),
    },
  };
}

export function inferDefaultSymbol(name: string, category: string): EquipmentSymbol {
  const n = name.toLowerCase();
  if (n.includes('músico') || n.includes('musico') || n.includes('artista') || n.includes('vocalista')) return 'musician';
  if (n.includes('launchpad') || n.includes('sampler') || n.includes('mpc') || n.includes('sp404') || n.includes('pad')) return 'pad';
  if (n.includes('bateria') || n.includes('drum') || n.includes('bumbo') || n.includes('percuss')) return 'drums';
  if (n.includes('teclado') || n.includes('piano') || n.includes('synth') || n.includes('controlador') || n.includes('nord')) return 'keyboard';
  if (n.includes('baixo') || n.includes('bass')) return 'bass';
  if (n.includes('guitarra') || n.includes('violão') || n.includes('violao') || n.includes('guitar')) return 'guitar';
  if (n.includes('mic') || n.includes('voz') || n.includes('vocal')) return 'microphone';
  if (n.includes('pedal') || n.includes('pedaleira') || n.includes('looper')) return 'pedalboard';
  if (n.includes('monitor') || n.includes('cunha') || n.includes('retorno') || n.includes('iem')) return 'monitor';
  if (n.includes('mesa') || n.includes('console') || n.includes('mixer')) return 'mixer';
  if (n.includes('notebook') || n.includes('laptop') || n.includes('macbook') || n.includes('computador')) return 'laptop';
  if (n.includes('interface') || n.includes('placa')) return 'interface';
  if (n.includes('direct') || n.includes(' di ') || n === 'di') return 'di';
  if (n.includes('amp') || n.includes('cubo') || n.includes('cabeçote')) return 'amp';
  if (n.includes('pa') || n.includes('p.a.') || n.includes('line array') || n.includes('subgrave') || n.includes('caixa')) return 'pa';
  if (n.includes('energia') || n.includes('tomada') || n.includes('régua') || n.includes('regua') || n.includes('ac')) return 'power';
  if (n.includes('pedestal') || n.includes('suporte') || n.includes('praticável') || n.includes('praticavel')) return 'stand';

  switch (category) {
    case 'microfones': return 'microphone';
    case 'amplificadores': return 'amp';
    case 'pedais': return 'pedalboard';
    case 'teclados': return 'keyboard';
    case 'computadores': return 'laptop';
    case 'monitores': return 'monitor';
    case 'pa': return 'mixer';
    case 'energia': return 'power';
    case 'audio': return 'interface';
    case 'digital': return 'pad';
    case 'suportes': return 'stand';
    case 'instrumentos': return 'guitar';
    default: return 'generic';
  }
}

export type CardBorderSide = 'top' | 'right' | 'bottom' | 'left';

export interface SmartAnchorResult {
  point: { x: number; y: number };
  normal: { x: number; y: number };
  side: CardBorderSide;
}

export function getEquipmentCardHalfSize(
  eq: EquipmentItem,
  compactMode = false
): { halfW: number; halfH: number } {
  const scale = eq.scale ?? 1;
  const extraNameLines = eq.name.length > 18 ? 0.65 : 0;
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
  const halfW = hasExplicitW
    ? Math.max(3.5, eq.widthPct! / 2)
    : Math.max(5.2, ((compactMode ? 4.6 : 5.6) + extraPortW) * scale);
  const halfH = hasExplicitH
    ? Math.max(4.0, eq.heightPct! / 2)
    : Math.max(
        4.6,
        ((compactMode ? 3.8 : 4.6) + extraNameLines + (hasSub ? 0.55 : 0) + extraPortH) * scale
      );
  return { halfW, halfH };
}

export function chooseSmartBorderSide(
  eq: EquipmentItem,
  targetPoint: { x: number; y: number },
  compactMode = false
): CardBorderSide {
  const { halfW, halfH } = getEquipmentCardHalfSize(eq, compactMode);
  const dx = targetPoint.x - eq.x;
  const dy = targetPoint.y - eq.y;
  if (Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) {
    return 'bottom';
  }
  // When targetPoint lies cleanly outside a single card face strip, honor that exact border
  if (Math.abs(dx) <= halfW * 0.92 && Math.abs(dy) > halfH * 0.6) {
    return dy >= 0 ? 'bottom' : 'top';
  }
  if (Math.abs(dy) <= halfH * 0.92 && Math.abs(dx) > halfW * 0.6) {
    return dx >= 0 ? 'right' : 'left';
  }
  const nx = Math.abs(dx) / Math.max(1, halfW);
  const ny = Math.abs(dy) / Math.max(1, halfH);
  if (nx >= ny) {
    return dx >= 0 ? 'right' : 'left';
  }
  return dy >= 0 ? 'bottom' : 'top';
}

export function getSmartAnchorForSide(
  eq: EquipmentItem,
  side: CardBorderSide,
  compactMode = false,
  laneIndex = 0,
  laneTotal = 1
): SmartAnchorResult {
  const { halfW, halfH } = getEquipmentCardHalfSize(eq, compactMode);
  const isHorizBorder = side === 'top' || side === 'bottom';
  const span = isHorizBorder ? halfW : halfH;
  const spread =
    laneTotal > 1 ? ((laneIndex / (laneTotal - 1)) - 0.5) * 2 * (span * 0.65) : 0;

  let x = eq.x;
  let y = eq.y;
  let normal = { x: 0, y: 1 };

  if (side === 'top') {
    x = eq.x + spread;
    y = eq.y - halfH;
    normal = { x: 0, y: -1 };
  } else if (side === 'bottom') {
    x = eq.x + spread;
    y = eq.y + halfH;
    normal = { x: 0, y: 1 };
  } else if (side === 'left') {
    x = eq.x - halfW;
    y = eq.y + spread;
    normal = { x: -1, y: 0 };
  } else {
    x = eq.x + halfW;
    y = eq.y + spread;
    normal = { x: 1, y: 0 };
  }

  return {
    point: {
      x: Math.max(1.5, Math.min(98.5, +x.toFixed(2))),
      y: Math.max(1.5, Math.min(98.5, +y.toFixed(2))),
    },
    normal,
    side,
  };
}

export function getSmartEndpointAnchor(
  eq: EquipmentItem,
  targetPoint: { x: number; y: number },
  compactMode = false,
  laneIndex = 0,
  laneTotal = 1
): SmartAnchorResult {
  const side = chooseSmartBorderSide(eq, targetPoint, compactMode);
  return getSmartAnchorForSide(eq, side, compactMode, laneIndex, laneTotal);
}

export function getSmartConnectionAnchors(
  srcEq: EquipmentItem,
  dstEq: EquipmentItem,
  conn?: Pick<ConnectionItem, 'waypoints' | 'routeMode'>,
  compactMode = false,
  laneInfo?: {
    srcLaneIndex?: number;
    srcLaneTotal?: number;
    dstLaneIndex?: number;
    dstLaneTotal?: number;
  }
): { source: SmartAnchorResult; dest: SmartAnchorResult } {
  const useWaypoints = Array.isArray(conn?.waypoints) && conn!.waypoints!.length > 0;
  const srcTarget = useWaypoints ? conn!.waypoints![0] : { x: dstEq.x, y: dstEq.y };
  const dstTarget = useWaypoints
    ? conn!.waypoints![conn!.waypoints!.length - 1]
    : { x: srcEq.x, y: srcEq.y };

  return {
    source: getSmartEndpointAnchor(
      srcEq,
      srcTarget,
      compactMode,
      laneInfo?.srcLaneIndex ?? 0,
      laneInfo?.srcLaneTotal ?? 1
    ),
    dest: getSmartEndpointAnchor(
      dstEq,
      dstTarget,
      compactMode,
      laneInfo?.dstLaneIndex ?? 0,
      laneInfo?.dstLaneTotal ?? 1
    ),
  };
}

/**
 * Computes the anchor point (in stage % coordinates 0-100) on the border of an equipment node.
 * Inputs/bidirectional ports sit along the top border; outputs sit along the bottom border,
 * rotated by equipment.rotation if set.
 */
export function getPortAnchorPosition(
  eq: EquipmentItem,
  portId: string,
  compactMode = false
): { x: number; y: number } {
  const portIndex = eq.ports.findIndex(p => p.id === portId);
  if (portIndex === -1 || eq.ports.length === 0) {
    return { x: eq.x, y: eq.y };
  }

  const port = eq.ports[portIndex];
  const scale = eq.scale ?? 1;
  const hasExplicitW = typeof eq.widthPct === 'number' && Number.isFinite(eq.widthPct) && eq.widthPct > 0;
  const hasExplicitH = typeof eq.heightPct === 'number' && Number.isFinite(eq.heightPct) && eq.heightPct > 0;
  const halfW = hasExplicitW ? eq.widthPct! / 2 : (compactMode ? 3.8 : 5.0) * scale;
  const halfH = hasExplicitH ? eq.heightPct! / 2 : (compactMode ? 3.2 : 4.2) * scale;

  const topPorts = eq.ports.filter(p => p.direction === 'input' || p.direction === 'bidirectional');
  const bottomPorts = eq.ports.filter(p => p.direction === 'output');

  let localX = 0;
  let localY = 0;

  if (port.direction === 'output') {
    const idx = bottomPorts.findIndex(p => p.id === portId);
    const count = bottomPorts.length;
    const spread = count > 1 ? ((idx / (count - 1)) - 0.5) * 2 * (halfW * 0.78) : 0;
    localX = spread;
    localY = halfH;
  } else {
    const idx = topPorts.findIndex(p => p.id === portId);
    const count = topPorts.length;
    const spread = count > 1 ? ((idx / (count - 1)) - 0.5) * 2 * (halfW * 0.78) : 0;
    localX = spread;
    localY = -halfH;
  }

  const rad = ((eq.rotation ?? 0) * Math.PI) / 180;
  const rotX = localX * Math.cos(rad) - localY * Math.sin(rad);
  const rotY = localX * Math.sin(rad) + localY * Math.cos(rad);

  return {
    x: Math.max(2, Math.min(98, eq.x + rotX)),
    y: Math.max(2, Math.min(98, eq.y + rotY)),
  };
}

const ZONE_COORDS: Record<Exclude<StageZone, 'auto'>, { x: number; y: number }> = {
  fundo_esq: { x: 20, y: 24 },
  fundo_centro: { x: 50, y: 22 },
  fundo_dir: { x: 80, y: 24 },
  centro_esq: { x: 22, y: 50 },
  centro: { x: 50, y: 50 },
  centro_dir: { x: 78, y: 50 },
  frente_esq: { x: 24, y: 76 },
  frente_centro: { x: 50, y: 76 },
  frente_dir: { x: 76, y: 76 },
  foh_casa: { x: 50, y: 12 },
};

function inferAutoZone(eq: EquipmentItem): Exclude<StageZone, 'auto'> {
  const sym = eq.symbol || inferDefaultSymbol(eq.name, eq.category);
  if (sym === 'mixer' || sym === 'pa') return 'foh_casa';
  if (sym === 'drums') return 'fundo_centro';
  if (sym === 'amp') return eq.name.toLowerCase().includes('baixo') ? 'fundo_esq' : 'fundo_dir';
  if (sym === 'power') return 'fundo_esq';
  if (sym === 'keyboard' || sym === 'laptop' || sym === 'interface') return 'centro_dir';
  if (sym === 'monitor') return 'frente_centro';
  if (sym === 'microphone' || sym === 'guitar' || sym === 'bass' || sym === 'pedalboard') return 'frente_centro';
  return 'centro';
}

export function generateAutoStageLayout(
  equipments: EquipmentItem[],
  preferredZones: Record<string, StageZone> = {}
): EquipmentItem[] {
  const zoneBuckets: Record<string, number> = {};

  return equipments.map(eq => {
    const pref = preferredZones[eq.id];
    const zone = pref && pref !== 'auto' ? pref : inferAutoZone(eq);
    const base = ZONE_COORDS[zone];
    const indexInZone = zoneBuckets[zone] || 0;
    zoneBuckets[zone] = indexInZone + 1;

    // Offset multiple items in the same zone cleanly without overlap
    const colOffset = (indexInZone % 3 - (indexInZone >= 2 ? 1 : indexInZone === 1 ? 0.5 : 0)) * 18;
    const rowOffset = Math.floor(indexInZone / 3) * 18;

    const x = Math.max(11, Math.min(89, base.x + (indexInZone === 0 ? 0 : colOffset)));
    const y = Math.max(12, Math.min(86, base.y + rowOffset));

    return {
      ...eq,
      x,
      y,
      positioned: true,
    };
  });
}

export function splitEquipmentIntoUnits(eq: EquipmentItem): EquipmentItem[] {
  if (eq.quantity <= 1) return [eq];
  const count = Math.min(eq.quantity, 16);
  const items: EquipmentItem[] = [];
  for (let i = 0; i < count; i++) {
    const offsetX = ((i % 4) - 1.5) * 6;
    const offsetY = Math.floor(i / 4) * 8;
    items.push({
      ...JSON.parse(JSON.stringify(eq)),
      id: `${eq.id}-unit-${i + 1}-${Date.now().toString(36)}`,
      name: `${eq.name} #${i + 1}`,
      quantity: 1,
      x: Math.max(8, Math.min(92, eq.x + offsetX)),
      y: Math.max(8, Math.min(92, eq.y + offsetY)),
      ports: eq.ports.map((p, pIdx) => ({
        ...p,
        id: `${p.id}-u${i + 1}-${pIdx}-${Math.random().toString(36).slice(2, 5)}`,
      })),
    });
  }
  return items;
}

export function collectRiderWarnings(state: RiderState): RiderWarning[] {
  const warnings: RiderWarning[] = [];

  if (!state.showDetails.artistName.trim()) {
    warnings.push({
      id: 'warn-artist-name',
      severity: 'info',
      title: 'Nome do artista/banda não informado',
      description: 'Preencha o nome do artista na aba "Dados do Show" para identificar o rider na exportação.',
      tab: 'dados',
    });
  }

  for (const eq of state.equipments) {
    if (eq.positioned === false) {
      warnings.push({
        id: `warn-unpos-${eq.id}`,
        severity: 'warning',
        title: `Equipamento sem posição no mapa: ${eq.name}`,
        description: 'Posicione este item manualmente na aba "Mapa de Palco".',
        tab: 'mapa',
        equipmentId: eq.id,
      });
    }
  }

  for (const conn of state.connections) {
    const srcEq = state.equipments.find(e => e.id === conn.sourceEquipmentId);
    const dstEq = state.equipments.find(e => e.id === conn.destEquipmentId);
    const srcPort = srcEq?.ports.find(p => p.id === conn.sourcePortId);
    const dstPort = dstEq?.ports.find(p => p.id === conn.destPortId);

    if (!srcEq || !dstEq || !srcPort || !dstPort) {
      warnings.push({
        id: `warn-broken-conn-${conn.id}`,
        severity: 'warning',
        title: `Conexão com ponto ausente (${conn.label || conn.cableType || 'Sem rótulo'})`,
        description: 'Um equipamento ou porta conectado foi removido. Revise ou reatribua os pontos na tabela de cabos.',
        tab: 'cabos',
        connectionId: conn.id,
      });
    } else {
      const validation = validateConnectionEdit(srcEq, srcPort, dstEq, dstPort, {
        signalType: conn.signalType,
        category: conn.category,
        cableType: conn.cableType,
      });
      if (!validation.valid) {
        warnings.push({
          id: `warn-compat-${conn.id}`,
          severity: 'warning',
          title: `Alerta de compatibilidade: ${srcEq.name} → ${dstEq.name}`,
          description: validation.reason,
          tab: 'cabos',
          connectionId: conn.id,
        });
      }
    }
  }

  return warnings;
}

export function isConnectionBroken(conn: ConnectionItem, equipments: EquipmentItem[]): boolean {
  const srcEq = equipments.find(e => e.id === conn.sourceEquipmentId);
  const dstEq = equipments.find(e => e.id === conn.destEquipmentId);
  const srcPort = srcEq?.ports.find(p => p.id === conn.sourcePortId);
  const dstPort = dstEq?.ports.find(p => p.id === conn.destPortId);
  return !srcEq || !dstEq || !srcPort || !dstPort;
}

export function getDefaultStageLabels(stageType: StageConfig['stageType'] = 'italian'): StageLabelItem[] {
  if (stageType === 'arena') {
    return [
      { id: 'lbl-norte', text: 'Público (Norte)', x: 50, y: 5, role: 'back' },
      { id: 'lbl-sul', text: 'Público (Sul)', x: 50, y: 95, role: 'front' },
      { id: 'lbl-oeste', text: 'Público (Oeste)', x: 7, y: 50, role: 'left' },
      { id: 'lbl-leste', text: 'Público (Leste)', x: 93, y: 50, role: 'right' },
    ];
  }
  if (stageType === 'semi_arena') {
    return [
      { id: 'lbl-fundo', text: 'Fundo do Palco', x: 50, y: 5, role: 'back' },
      { id: 'lbl-publico', text: 'Público (Frente e Laterais em U)', x: 50, y: 95, role: 'front' },
      { id: 'lbl-esq', text: 'Público Esq.', x: 8, y: 74, role: 'left' },
      { id: 'lbl-dir', text: 'Público Dir.', x: 92, y: 74, role: 'right' },
    ];
  }
  if (stageType === 'traverse') {
    return [
      { id: 'lbl-norte', text: 'Acesso Norte', x: 50, y: 5, role: 'back' },
      { id: 'lbl-sul', text: 'Acesso Sul', x: 50, y: 95, role: 'front' },
      { id: 'lbl-esq', text: 'Público (Esquerda)', x: 9, y: 50, role: 'left' },
      { id: 'lbl-dir', text: 'Público (Direita)', x: 91, y: 50, role: 'right' },
    ];
  }
  if (stageType === 'custom') {
    return [
      { id: 'lbl-custom-fundo', text: 'Fundo do palco', x: 50, y: 5, role: 'custom' },
      { id: 'lbl-custom-plateia', text: 'Plateia aqui', x: 50, y: 95, role: 'custom' },
    ];
  }
  return [
    { id: 'lbl-fundo', text: 'Fundo do Palco', x: 50, y: 5, role: 'back' },
    { id: 'lbl-publico', text: 'Público', x: 50, y: 95, role: 'front' },
  ];
}
