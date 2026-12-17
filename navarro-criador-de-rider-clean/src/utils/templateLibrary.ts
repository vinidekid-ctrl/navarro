import {
  AcousticGuitarConfig,
  ConnectionItem,
  EquipmentItem,
  EquipmentPort,
  RiderState,
  RiderTemplate,
  TemplateCategory,
  TemplateComplexity,
} from '../types';
import { createEmptyRiderState } from '../data/defaults';
import {
  formatAcousticGuitarIdentification,
  isAcousticGuitarEquipment,
  isPowerOutletEquipment,
  syncAcousticGuitarPorts,
} from './connectionLogic';
import { organizeCableRoutesWithReport } from './cableRouting';

export const PERSONAL_TEMPLATES_STORAGE_KEY = 'tecnica_rider_personal_templates_v1';

export const TEMPLATE_CATEGORY_META: Record<
  TemplateCategory,
  { label: string; description: string }
> = {
  solo_acustico: {
    label: 'Artistas solo e acústicos',
    description: 'Voz e violão, solo teclado, duo e trio acústico',
  },
  rock_bandas: {
    label: 'Rock e bandas',
    description: 'Trios, quartetos, quintetos e formação pop completa',
  },
  eletronica: {
    label: 'Música eletrônica',
    description: 'DJ sets, live acts, sintetizadores e controladores',
  },
  outras: {
    label: 'Outras formações',
    description: 'Hip-hop, bandas instrumentais e setups híbridos',
  },
};

export const TEMPLATE_COMPLEXITY_LABELS: Record<TemplateComplexity, string> = {
  basico: 'Básico',
  intermediario: 'Intermediário',
  avancado: 'Avançado',
};

export type FormationSizeFilter = 'all' | '1' | '2-3' | '4+';

export interface TemplateFilterCriteria {
  query?: string;
  category?: TemplateCategory | 'all';
  size?: FormationSizeFilter;
  complexity?: TemplateComplexity | 'all';
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function getSafeStorage(storage?: StorageLike | null): StorageLike | null {
  if (storage !== undefined) return storage;
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function cloneRiderState(state: RiderState): RiderState {
  return JSON.parse(JSON.stringify(state)) as RiderState;
}

export function normalizeImportedRiderState(raw: Partial<RiderState> & { showDetails: RiderState['showDetails']; equipments: EquipmentItem[] }): RiderState {
  const base = createEmptyRiderState();
  return {
    ...base,
    ...raw,
    showDetails: { ...base.showDetails, ...(raw.showDetails || {}) },
    houseInfra: { ...base.houseInfra, ...(raw.houseInfra || {}) },
    stageConfig: { ...base.stageConfig, ...(raw.stageConfig || {}) },
    stageElements: Array.isArray(raw.stageElements) ? raw.stageElements : [],
    categories: Array.isArray(raw.categories) && raw.categories.length > 0 ? raw.categories : base.categories,
    connectionStyles:
      Array.isArray(raw.connectionStyles) && raw.connectionStyles.length > 0
        ? raw.connectionStyles
        : base.connectionStyles,
    connections: Array.isArray(raw.connections) ? raw.connections : [],
    activeTab: 'mapa',
  };
}

export function hasInProgressRiderContent(state: RiderState): boolean {
  if (state.equipments.length > 0) return true;
  if (state.connections.length > 0) return true;
  if ((state.stageElements?.length || 0) > 0) return true;
  if ((state.stageConfig.routeAreas?.length || 0) > 0) return true;

  const sd = state.showDetails;
  if (
    sd.artistName.trim() ||
    sd.showName.trim() ||
    sd.lineUp.trim() ||
    sd.venueOrEvent.trim() ||
    sd.contactName.trim() ||
    sd.notes.trim() ||
    (sd.stageDisposition || '').trim() ||
    (sd.bureaucracyNotes || '').trim()
  ) {
    return true;
  }

  const hi = state.houseInfra;
  if (
    hi.paDescription.trim() ||
    hi.monitorsDescription.trim() ||
    hi.powerDrops.trim() ||
    hi.customRequirements.length > 0
  ) {
    return true;
  }

  return false;
}

export function filterTemplates(
  templates: RiderTemplate[],
  criteria: TemplateFilterCriteria
): RiderTemplate[] {
  const q = (criteria.query || '').trim().toLowerCase();
  return templates.filter(tpl => {
    if (criteria.category && criteria.category !== 'all' && tpl.category !== criteria.category) {
      return false;
    }
    if (criteria.complexity && criteria.complexity !== 'all' && tpl.complexity !== criteria.complexity) {
      return false;
    }
    if (criteria.size && criteria.size !== 'all') {
      if (criteria.size === '1' && tpl.musiciansCount !== 1) return false;
      if (criteria.size === '2-3' && (tpl.musiciansCount < 2 || tpl.musiciansCount > 3)) return false;
      if (criteria.size === '4+' && tpl.musiciansCount < 4) return false;
    }
    if (q) {
      const haystack = [
        tpl.name,
        tpl.formationDescription,
        tpl.configuredSummary,
        TEMPLATE_CATEGORY_META[tpl.category]?.label || '',
        ...tpl.includedInstruments,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
}

function findConsoleDestination(equipments: EquipmentItem[]): EquipmentItem | undefined {
  return (
    equipments.find(e => e.symbol === 'mixer' || e.symbol === 'pa') ||
    equipments.find(e => e.symbol === 'interface')
  );
}

function findOrAllocateConsolePort(params: {
  consoleEq: EquipmentItem;
  kind: 'mic' | 'line';
  connections: ConnectionItem[];
  preferredLabel: string;
}): { updatedConsole: EquipmentItem; port: EquipmentPort } {
  const { consoleEq, kind, connections, preferredLabel } = params;
  const usedPortIds = new Set(
    connections
      .filter(c => c.destEquipmentId === consoleEq.id)
      .map(c => c.destPortId)
  );

  const matchingFree = consoleEq.ports.find(p => {
    if (p.direction !== 'input' && p.direction !== 'bidirectional') return false;
    if (usedPortIds.has(p.id)) return false;
    if (kind === 'mic') {
      return (
        p.signalType === 'mic' ||
        p.signalType === 'audio' ||
        p.connectorType.toUpperCase() === 'XLR'
      );
    }
    return (
      p.connectorType.toUpperCase().includes('P10') ||
      p.signalType === 'line' ||
      p.signalType === 'instrument'
    );
  });

  if (matchingFree) {
    return { updatedConsole: consoleEq, port: matchingFree };
  }

  let portId = `p-${consoleEq.id}-${kind}-${consoleEq.ports.length + 1}`;
  while (consoleEq.ports.some(p => p.id === portId)) {
    portId = `p-${consoleEq.id}-${kind}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 4)}`;
  }

  const newPort: EquipmentPort =
    kind === 'mic'
      ? {
          id: portId,
          name: preferredLabel,
          direction: 'input',
          signalType: 'mic',
          connectorType: 'XLR',
        }
      : {
          id: portId,
          name: preferredLabel,
          direction: 'input',
          signalType: 'line',
          connectorType: 'P10',
        };

  return {
    updatedConsole: {
      ...consoleEq,
      ports: [...consoleEq.ports, newPort],
    },
    port: newPort,
  };
}

/**
 * Applies AcousticGuitarConfig to an acoustic guitar in a RiderState,
 * cleanly syncing its ports, optional DI box, console connections, and cable routes
 * without leaving orphan ports or broken connections.
 */
export function applyAcousticGuitarConfigToRiderState(
  state: RiderState,
  guitarEqId: string,
  config: AcousticGuitarConfig
): { nextState: RiderState; warningMessage?: string; affectedCount: number } {
  const targetGuitar = state.equipments.find(e => e.id === guitarEqId);
  if (!targetGuitar) {
    return { nextState: state, affectedCount: 0 };
  }

  const syncRes = syncAcousticGuitarPorts(targetGuitar, config, state.connections);
  const removedPortSet = new Set(syncRes.removedPortIds);

  // Clean out connections tied to removed guitar ports
  let nextConnections = state.connections.filter(
    c =>
      !(
        (c.sourceEquipmentId === guitarEqId && removedPortSet.has(c.sourcePortId)) ||
        (c.destEquipmentId === guitarEqId && removedPortSet.has(c.destPortId))
      )
  );

  let nextEquipments = state.equipments.map(eq =>
    eq.id === guitarEqId ? syncRes.equipment : eq
  );

  const updatedGuitar = syncRes.equipment;
  const effectiveCfg = updatedGuitar.acousticGuitarConfig!;
  const wantsLine = effectiveCfg.captureMethod === 'line' || effectiveCfg.captureMethod === 'both';
  const wantsMic = effectiveCfg.captureMethod === 'mic' || effectiveCfg.captureMethod === 'both';
  const wantsDI = wantsLine && Boolean(effectiveCfg.useDI);

  const autoDiId = `eq-ag-di-${guitarEqId}`;
  const linePort = updatedGuitar.ports.find(
    p => p.direction === 'output' && p.signalType !== 'mic' && p.signalType !== 'power'
  );
  const micPorts = updatedGuitar.ports.filter(
    p => p.direction === 'output' && p.signalType === 'mic'
  );

  // Locate any existing DI linked to the guitar's line output or our auto-DI ID
  const existingLineConn = linePort
    ? nextConnections.find(
        c => c.sourceEquipmentId === guitarEqId && c.sourcePortId === linePort.id
      )
    : undefined;
  const linkedDiEq = nextEquipments.find(
    eq =>
      eq.id === autoDiId ||
      (existingLineConn && eq.id === existingLineConn.destEquipmentId && eq.symbol === 'di')
  );

  // Handle DI removal when no longer needed (not line/both or useDI === false)
  if (!wantsDI) {
    if (linkedDiEq) {
      // Remove line -> DI connection
      nextConnections = nextConnections.filter(
        c => !(c.sourceEquipmentId === guitarEqId && c.destEquipmentId === linkedDiEq.id)
      );
      // If it was our auto-DI (or has no other non-guitar inputs connected), remove DI + its out cable cleanly
      const otherInputs = nextConnections.some(
        c => c.destEquipmentId === linkedDiEq.id && c.sourceEquipmentId !== guitarEqId
      );
      if (!otherInputs && linkedDiEq.id === autoDiId) {
        nextConnections = nextConnections.filter(
          c => c.sourceEquipmentId !== linkedDiEq.id && c.destEquipmentId !== linkedDiEq.id
        );
        nextEquipments = nextEquipments.filter(eq => eq.id !== linkedDiEq.id);
      }
    }
    // If line is still active without DI, remove any leftover direct connection to a DI so we reconnect cleanly below
    if (wantsLine && linePort && linkedDiEq) {
      nextConnections = nextConnections.filter(
        c => !(c.sourceEquipmentId === guitarEqId && c.sourcePortId === linePort.id)
      );
    }
  }

  let consoleEq = findConsoleDestination(nextEquipments);

  // Ensure mic ports are routed to console (if console exists)
  if (wantsMic && consoleEq) {
    for (let i = 0; i < micPorts.length; i++) {
      const mp = micPorts[i];
      const existingMicConn = nextConnections.find(
        c => c.sourceEquipmentId === guitarEqId && c.sourcePortId === mp.id
      );
      const phantomNote = effectiveCfg.requiresPhantomPower
        ? 'Phantom power (+48V) necessário'
        : undefined;

      if (existingMicConn) {
        nextConnections = nextConnections.map(c => {
          if (c.id !== existingMicConn.id) return c;
          const prevNote = c.notes || '';
          const cleanedPrev = prevNote
            .replace(/Phantom power \(\+48V\) necessário\.?/gi, '')
            .trim();
          const nextNote = phantomNote
            ? cleanedPrev
              ? `${cleanedPrev} · ${phantomNote}`
              : phantomNote
            : cleanedPrev || undefined;
          return { ...c, notes: nextNote };
        });
      } else {
        const allocated = findOrAllocateConsolePort({
          consoleEq,
          kind: 'mic',
          connections: nextConnections,
          preferredLabel: `Ch (${mp.name})`,
        });
        consoleEq = allocated.updatedConsole;
        nextEquipments = nextEquipments.map(eq =>
          eq.id === consoleEq!.id ? consoleEq! : eq
        );
        nextConnections.push({
          id: `c-ag-mic-${guitarEqId}-${i + 1}-${Date.now().toString(36).slice(-3)}`,
          label: `${updatedGuitar.name.split(' ')[0]} (${mp.name}) → ${consoleEq.name.split(' ')[0]}`,
          sourceEquipmentId: guitarEqId,
          sourcePortId: mp.id,
          destEquipmentId: consoleEq.id,
          destPortId: allocated.port.id,
          signalType: 'mic',
          category: 'mic',
          cableType: 'XLR - XLR',
          notes: phantomNote,
        });
      }
    }
  }

  // Ensure line output is routed cleanly (via DI or direct P10)
  if (wantsLine && linePort) {
    const activeLineConn = nextConnections.find(
      c => c.sourceEquipmentId === guitarEqId && c.sourcePortId === linePort.id
    );

    if (wantsDI) {
      let diEq = linkedDiEq;
      if (!diEq) {
        diEq = {
          id: autoDiId,
          name: 'Direct Box (DI) — Violão',
          category: 'audio',
          symbol: 'di',
          quantity: 1,
          identification: 'Passivo / Ativo',
          owner: 'casa',
          x: Math.min(86, updatedGuitar.x + 10),
          y: Math.min(82, updatedGuitar.y + 12),
          scale: 0.88,
          rotation: 0,
          positioned: true,
          color: '#0f766e',
          requiresPower: false,
          powerCount: 0,
          ports: [
            { id: `p-${autoDiId}-in`, name: 'Entrada P10', direction: 'input', signalType: 'instrument', connectorType: 'P10' },
            { id: `p-${autoDiId}-out`, name: 'Saída XLR', direction: 'output', signalType: 'mic', connectorType: 'XLR' },
          ],
        };
        nextEquipments.push(diEq);
      }

      const diInPort =
        diEq.ports.find(p => p.direction === 'input' || p.direction === 'bidirectional') ||
        diEq.ports[0];
      const diOutPort =
        diEq.ports.find(p => p.direction === 'output') || diEq.ports[1] || diEq.ports[0];

      // Replace direct line->console connection if user just toggled useDI ON
      if (activeLineConn && activeLineConn.destEquipmentId !== diEq.id) {
        nextConnections = nextConnections.filter(c => c.id !== activeLineConn.id);
      }

      const hasGuitarToDi = nextConnections.some(
        c => c.sourceEquipmentId === guitarEqId && c.sourcePortId === linePort.id && c.destEquipmentId === diEq!.id
      );
      if (!hasGuitarToDi && diInPort) {
        nextConnections.push({
          id: `c-ag-to-di-${Date.now().toString(36).slice(-4)}`,
          label: `${updatedGuitar.name.split(' ')[0]} → DI`,
          sourceEquipmentId: guitarEqId,
          sourcePortId: linePort.id,
          destEquipmentId: diEq.id,
          destPortId: diInPort.id,
          signalType: 'instrument',
          category: 'audio',
          cableType: 'Cabo P10 (TS)',
        });
      }

      const hasDiToConsole = nextConnections.some(c => c.sourceEquipmentId === diEq!.id);
      if (!hasDiToConsole && consoleEq && diOutPort) {
        const allocated = findOrAllocateConsolePort({
          consoleEq,
          kind: 'mic',
          connections: nextConnections,
          preferredLabel: 'Ch (DI Violão)',
        });
        consoleEq = allocated.updatedConsole;
        nextEquipments = nextEquipments.map(eq =>
          eq.id === consoleEq!.id ? consoleEq! : eq
        );
        nextConnections.push({
          id: `c-di-to-mesa-${Date.now().toString(36).slice(-4)}`,
          label: `DI Violão → ${consoleEq.name.split(' ')[0]}`,
          sourceEquipmentId: diEq.id,
          sourcePortId: diOutPort.id,
          destEquipmentId: consoleEq.id,
          destPortId: allocated.port.id,
          signalType: 'mic',
          category: 'audio',
          cableType: 'XLR - XLR',
        });
      }
    } else if (!activeLineConn && consoleEq) {
      const allocated = findOrAllocateConsolePort({
        consoleEq,
        kind: 'line',
        connections: nextConnections,
        preferredLabel: 'Linha P10 (Violão)',
      });
      consoleEq = allocated.updatedConsole;
      nextEquipments = nextEquipments.map(eq =>
        eq.id === consoleEq!.id ? consoleEq! : eq
      );
      nextConnections.push({
        id: `c-ag-line-${Date.now().toString(36).slice(-4)}`,
        label: `${updatedGuitar.name.split(' ')[0]} → ${consoleEq.name.split(' ')[0]}`,
        sourceEquipmentId: guitarEqId,
        sourcePortId: linePort.id,
        destEquipmentId: consoleEq.id,
        destPortId: allocated.port.id,
        signalType: 'instrument',
        category: 'audio',
        cableType: 'Cabo P10 - P10 (TS/TRS)',
      });
    }
  }

  // Re-route newly updated connections neatly
  const routed = organizeCableRoutesWithReport(
    nextEquipments,
    nextConnections,
    Boolean(state.stageConfig.compactMode),
    undefined,
    { preserveManual: true, routeAreas: state.stageConfig.routeAreas }
  );

  // Sync PA channels summary if there is a mixer in the rider
  const paChannelConns = consoleEq
    ? routed.connections.filter(
        c => c.destEquipmentId === consoleEq!.id && c.signalType !== 'power'
      ).length
    : state.houseInfra.paChannelsRequired;

  return {
    nextState: {
      ...state,
      equipments: nextEquipments,
      connections: routed.connections,
      houseInfra: {
        ...state.houseInfra,
        paChannelsRequired: consoleEq ? paChannelConns : state.houseInfra.paChannelsRequired,
      },
    },
    affectedCount: syncRes.affectedConnections.length,
    warningMessage:
      syncRes.affectedConnections.length > 0
        ? `${syncRes.affectedConnections.length} conexão(ões) anterior(es) atualizada(s) para o novo modo de captação.`
        : undefined,
  };
}

export function instantiateTemplateToRider(
  template: RiderTemplate,
  options?: { acousticGuitarConfig?: AcousticGuitarConfig }
): RiderState {
  let next = normalizeImportedRiderState(cloneRiderState(template.state));
  next.demoLoaded = false;
  next.activeTab = 'mapa';

  if (options?.acousticGuitarConfig) {
    const firstAcoustic = next.equipments.find(isAcousticGuitarEquipment);
    if (firstAcoustic) {
      const updated = applyAcousticGuitarConfigToRiderState(
        next,
        firstAcoustic.id,
        options.acousticGuitarConfig
      );
      next = updated.nextState;
      const ident = formatAcousticGuitarIdentification(options.acousticGuitarConfig);
      next.showDetails = {
        ...next.showDetails,
        notes: options.acousticGuitarConfig.requiresPhantomPower
          ? `${ident}. Phantom power (+48V) solicitado para microfone do violão.`
          : ident,
      };
    }
  }

  return next;
}

export function loadPersonalTemplates(storage?: StorageLike | null): RiderTemplate[] {
  const store = getSafeStorage(storage);
  if (!store) return [];
  try {
    const raw = store.getItem(PERSONAL_TEMPLATES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(item => item && typeof item.id === 'string' && item.state && Array.isArray(item.state.equipments))
      .map(item => ({
        ...item,
        isOfficial: false,
        state: normalizeImportedRiderState(item.state),
      }));
  } catch {
    return [];
  }
}

export function savePersonalTemplatesList(
  templates: RiderTemplate[],
  storage?: StorageLike | null
): void {
  const store = getSafeStorage(storage);
  if (!store) return;
  try {
    store.setItem(PERSONAL_TEMPLATES_STORAGE_KEY, JSON.stringify(templates));
  } catch (e) {
    console.error('Erro ao salvar modelos pessoais:', e);
  }
}

export function summarizeRiderForTemplate(state: RiderState): {
  includedInstruments: string[];
  configuredSummary: string;
  musiciansCount: number;
} {
  const names = state.equipments
    .filter(e => !isPowerOutletEquipment(e))
    .map(e => e.name.trim())
    .filter(Boolean);
  const outletsCount = state.equipments.filter(isPowerOutletEquipment).length;
  const parts = [
    `${state.equipments.length} equip.`,
    `${state.connections.length} conexões`,
  ];
  if (outletsCount > 0) {
    parts.push(`${outletsCount} tomada(s)`);
  }
  const musiciansCount = Math.max(1, state.showDetails.musiciansCount || 1);
  return {
    includedInstruments: Array.from(new Set(names)).slice(0, 10),
    configuredSummary: parts.join(' · '),
    musiciansCount,
  };
}

export function createPersonalTemplateFromRider(params: {
  state: RiderState;
  name: string;
  category: TemplateCategory;
  complexity: TemplateComplexity;
  formationDescription?: string;
  musiciansCount?: number;
}): RiderTemplate {
  const cloned = normalizeImportedRiderState(cloneRiderState(params.state));
  const summary = summarizeRiderForTemplate(cloned);
  const now = new Date().toISOString();
  const musicians = Math.max(1, params.musiciansCount ?? summary.musiciansCount);

  return {
    id: `tpl-user-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    name: params.name.trim() || 'Meu modelo de palco',
    category: params.category,
    complexity: params.complexity,
    musiciansCount: musicians,
    formationDescription:
      params.formationDescription?.trim() ||
      `${musicians} integrante(s) · ${cloned.showDetails.lineUp.trim() || summary.includedInstruments.slice(0, 4).join(', ') || 'Formação personalizada'}`,
    includedInstruments: summary.includedInstruments,
    configuredSummary: summary.configuredSummary,
    isOfficial: false,
    supportsAcousticGuitarWizard: cloned.equipments.some(isAcousticGuitarEquipment),
    createdAt: now,
    updatedAt: now,
    state: cloned,
  };
}

export function savePersonalTemplate(
  template: RiderTemplate,
  storage?: StorageLike | null
): RiderTemplate[] {
  const existing = loadPersonalTemplates(storage);
  const normalized: RiderTemplate = {
    ...template,
    isOfficial: false,
    state: normalizeImportedRiderState(cloneRiderState(template.state)),
  };
  const next = [normalized, ...existing.filter(t => t.id !== normalized.id)];
  savePersonalTemplatesList(next, storage);
  return next;
}

export function updatePersonalTemplateMeta(
  id: string,
  patch: Partial<
    Pick<
      RiderTemplate,
      'name' | 'category' | 'complexity' | 'formationDescription' | 'musiciansCount' | 'configuredSummary'
    >
  >,
  storage?: StorageLike | null
): RiderTemplate[] {
  const existing = loadPersonalTemplates(storage);
  const now = new Date().toISOString();
  const next = existing.map(t =>
    t.id === id
      ? {
          ...t,
          ...patch,
          isOfficial: false,
          updatedAt: now,
        }
      : t
  );
  savePersonalTemplatesList(next, storage);
  return next;
}

export function deletePersonalTemplate(
  id: string,
  storage?: StorageLike | null
): RiderTemplate[] {
  const existing = loadPersonalTemplates(storage);
  const next = existing.filter(t => t.id !== id);
  savePersonalTemplatesList(next, storage);
  return next;
}
