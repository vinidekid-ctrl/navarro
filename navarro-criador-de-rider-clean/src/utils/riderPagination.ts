import { ConnectionItem, EquipmentItem, RiderState } from '../types';
import { getPowerSocketUsage, isPowerOutletEquipment } from './connectionLogic';

export interface PlannedRiderPage {
  pageNumber: number;
  isFirstPage: boolean;
  connections: ConnectionItem[];
  showDisposition: boolean;
  houseBullets: string[];
  showTimesAndContact: boolean;
  artistEquipments: EquipmentItem[];
  casaEquipments: EquipmentItem[];
  showNotes: boolean;
  showBureaucracy: boolean;
}

export interface RiderPaginationPlan {
  pages: PlannedRiderPage[];
  hasOverflow: boolean;
}

/**
 * Builds the flat bullet list of house infrastructure + house stage requirements.
 */
export function buildHouseBullets(state: RiderState): string[] {
  const infra = state.houseInfra;
  const casaEquipments = state.equipments.filter(e => e.owner === 'casa');
  const powerOutlets = state.equipments.filter(isPowerOutletEquipment);
  const houseBullets: string[] = [];

  if (infra.paChannelsRequired !== null || infra.paDescription.trim()) {
    const ch =
      infra.paChannelsRequired !== null
        ? `${infra.paChannelsRequired} canais de P.A.`
        : 'Sistema de P.A.';
    houseBullets.push(infra.paDescription.trim() ? `${ch}: ${infra.paDescription.trim()}` : ch);
  }

  if (
    infra.monitorsRequired !== null ||
    infra.monitorMixesCount !== null ||
    infra.monitorsDescription.trim()
  ) {
    const monCount =
      infra.monitorsRequired !== null
        ? `${infra.monitorsRequired} monitor(es) de chão`
        : 'Monitoração de palco';
    const vias =
      infra.monitorMixesCount !== null
        ? ` (${infra.monitorMixesCount} via${infra.monitorMixesCount === 1 ? '' : 's'})`
        : '';
    const desc = infra.monitorsDescription.trim() ? ` — ${infra.monitorsDescription.trim()}` : '';
    houseBullets.push(`${monCount}${vias}${desc}`);
  }

  if (infra.stageDimensions.trim()) {
    houseBullets.push(`Palco: ${infra.stageDimensions.trim()}`);
  }

  if (infra.powerDrops.trim() || infra.powerVoltage.trim() || powerOutlets.length > 0) {
    const outletSummaries = powerOutlets.map(outlet => {
      const usage = getPowerSocketUsage(outlet, state.connections);
      return `${outlet.name} (${usage.total} ${usage.total === 1 ? 'entrada' : 'entradas'})`;
    });
    const pwr =
      infra.powerDrops.trim() ||
      (outletSummaries.length > 0
        ? `Distribuição elétrica: ${outletSummaries.join(', ')}`
        : 'Pontos de energia');
    const volt = infra.powerVoltage.trim() ? ` (${infra.powerVoltage.trim()})` : '';
    houseBullets.push(`${pwr}${volt}`);
  }

  if (infra.risersCount !== null || infra.risersDimensions.trim()) {
    const rCount =
      infra.risersCount !== null ? `${infra.risersCount} praticável(is)` : 'Praticável';
    houseBullets.push(
      infra.risersDimensions.trim() ? `${rCount} (${infra.risersDimensions.trim()})` : rCount
    );
  }

  if (infra.standsCount !== null && infra.standsCount > 0) {
    houseBullets.push(`${infra.standsCount} pedestal(is) / suporte(s)`);
  }

  for (const req of infra.customRequirements) {
    if (!req.title.trim() && !req.description.trim()) continue;
    const qty = req.quantity > 1 ? `${req.quantity}x ` : '';
    const desc = req.description.trim() ? ` (${req.description.trim()})` : '';
    houseBullets.push(`${qty}${req.title.trim() || req.category}${desc}`);
  }

  if (infra.additionalRequests?.trim()) {
    houseBullets.push(infra.additionalRequests.trim());
  }

  for (const eq of casaEquipments) {
    const qty = eq.quantity > 1 ? `${eq.quantity}x ` : '';
    if (isPowerOutletEquipment(eq)) {
      const usage = getPowerSocketUsage(eq, state.connections);
      const sockInfo = `${usage.total} ${usage.total === 1 ? 'entrada' : 'entradas'} AC`;
      const idNote =
        eq.identification.trim() && !eq.identification.toLowerCase().includes('entrada')
          ? ` — ${eq.identification.trim()} (${sockInfo})`
          : ` — ${sockInfo}`;
      houseBullets.push(`${qty}${eq.name}${idNote}`);
    } else {
      const idNote = eq.identification.trim() ? ` — ${eq.identification.trim()}` : '';
      houseBullets.push(`${qty}${eq.name}${idNote}`);
    }
  }

  return houseBullets;
}

function estimateConnRowHeight(conn: ConnectionItem, equipments: EquipmentItem[]): number {
  const srcEq = equipments.find(e => e.id === conn.sourceEquipmentId);
  const dstEq = equipments.find(e => e.id === conn.destEquipmentId);
  const srcPort = srcEq?.ports.find(p => p.id === conn.sourcePortId);
  const dstPort = dstEq?.ports.find(p => p.id === conn.destPortId);

  const srcLen = (srcEq?.name.length || 8) + (srcPort ? srcPort.name.length + 2 : 14);
  const dstLen = (dstEq?.name.length || 8) + (dstPort ? dstPort.name.length + 2 : 14);
  const hasExtraLine = Boolean(
    (conn.quantity && conn.quantity > 1) || conn.length || conn.notes?.trim()
  );
  const cableLen = conn.cableType.length;

  const lines = Math.max(
    Math.ceil(srcLen / 28),
    Math.ceil(dstLen / 28),
    Math.ceil(cableLen / 26) + (hasExtraLine ? 1 : 0)
  );
  return 7 + lines * 12;
}

function estimateBulletHeight(text: string): number {
  const lines = Math.max(1, Math.ceil(text.length / 74));
  return lines * 13 + 2;
}

function estimateEqRowHeight(eq: EquipmentItem): number {
  const textLen = eq.name.length + (eq.identification ? eq.identification.length + 3 : 0);
  const lines = Math.max(1, Math.ceil(textLen / 36));
  return 6 + lines * 12;
}

/**
 * Plans A4 landscape pages (1122x794 logical px) so standard/medium riders fit
 * comfortably on a single A4 landscape page without clipping or unreadable shrinking,
 * while exceptionally large riders paginate cleanly onto continuation pages.
 */
export function planRiderPages(state: RiderState): RiderPaginationPlan {
  const houseBullets = buildHouseBullets(state);
  const artistEquipments = state.equipments.filter(e => e.owner === 'artista');
  const casaEquipments = state.equipments.filter(e => e.owner === 'casa');
  const dispositionText =
    state.showDetails.stageDisposition?.trim() || state.houseInfra.stageNotes.trim() || '';
  const notesText = state.showDetails.notes.trim();
  const bureaucracyText = state.showDetails.bureaucracyNotes?.trim() || '';

  // Page 1 geometry budgets (inside 1122x794 A4 landscape sheet with 20px/24px margins):
  // Body height = 794 - 40 (padding) - 44 (header) - 22 (footer) - 12 (grid padding) = 676px.
  // Left column (556px): Map (326px) + Legend (20px) + gaps (16px) -> 314px bottom for Equipments + Notes.
  // Right column (498px): 676px total for Cabeamento + Disposição + A casa fornece + Tempos/Contato.
  const RIGHT_COL_BUDGET_PX = 668;
  const LEFT_BOTTOM_BUDGET_PX = 310;

  const dispositionLines = dispositionText ? Math.max(1, Math.ceil(dispositionText.length / 76)) : 1;
  const dispositionBlockH = 18 + dispositionLines * 13;
  const scheduleNotesLen = state.showDetails.scheduleNotes?.trim().length || 0;
  const timesBlockH =
    52 +
    (state.showDetails.contactSocial?.trim() ? 14 : 0) +
    (scheduleNotesLen > 0 ? 14 * Math.max(1, Math.ceil(scheduleNotesLen / 72)) : 0);

  const houseHeaderH = 18;
  const allHouseHeight = houseBullets.reduce((sum, b) => sum + estimateBulletHeight(b), 0);
  const cablingHeaderH = 40; // title + gap + table thead

  // Compute remaining right-column budget for cabling + house bullets on Page 1 (accounting for 3 gaps of 8px)
  const page1Conns: ConnectionItem[] = [];
  const overflowConns: ConnectionItem[] = [];

  const fixedRightH = dispositionBlockH + timesBlockH + 24;
  const rightFlexBudget = Math.max(260, RIGHT_COL_BUDGET_PX - fixedRightH);

  // Reserve room for house bullets while allowing full cabling table for standard riders
  const desiredHouseH = houseHeaderH + (houseBullets.length > 0 ? allHouseHeight : 16);
  const allCablingH =
    cablingHeaderH +
    state.connections.reduce((sum, c) => sum + estimateConnRowHeight(c, state.equipments), 0);

  let cablingBudgetP1: number;
  if (allCablingH + desiredHouseH <= rightFlexBudget) {
    // Both fit comfortably on Page 1
    cablingBudgetP1 = allCablingH;
  } else {
    // Share budget fairly without starving either section
    const minHouseReserve = houseBullets.length > 0 ? Math.min(desiredHouseH, 195) : 32;
    cablingBudgetP1 = Math.max(170, rightFlexBudget - minHouseReserve);
  }

  let usedCablingH = cablingHeaderH;
  for (const conn of state.connections) {
    const rowH = estimateConnRowHeight(conn, state.equipments);
    if (usedCablingH + rowH <= cablingBudgetP1 || page1Conns.length === 0) {
      page1Conns.push(conn);
      usedCablingH += rowH;
    } else {
      overflowConns.push(conn);
    }
  }
  if (state.connections.length === 0) {
    usedCablingH = 52;
  }

  // Remaining right column budget goes to A casa fornece
  const remainingForHouse = Math.max(0, rightFlexBudget - usedCablingH);
  const page1House: string[] = [];
  const overflowHouse: string[] = [];
  let usedHouseH = houseHeaderH;
  for (const b of houseBullets) {
    const bh = estimateBulletHeight(b);
    if (usedHouseH + bh <= remainingForHouse || page1House.length === 0) {
      page1House.push(b);
      usedHouseH += bh;
    } else {
      overflowHouse.push(b);
    }
  }

  // Left bottom budget: Equipments (2 mini-columns) + Notes + Bureaucracy notes
  const notesLines = notesText ? Math.ceil(notesText.length / 94) : 0;
  const notesH = notesText ? 18 + notesLines * 13 : 0;
  const bureaucracyLines = bureaucracyText ? Math.ceil(bureaucracyText.length / 94) : 0;
  const bureaucracyH = bureaucracyText ? 18 + bureaucracyLines * 13 : 0;

  const leftReserveForNotes = notesH <= 104 ? notesH + 6 : 0;
  const leftReserveForBureaucracy =
    bureaucracyH > 0 && leftReserveForNotes + bureaucracyH + 6 <= 130 ? bureaucracyH + 6 : 0;
  const eqBudgetP1 = Math.max(
    110,
    LEFT_BOTTOM_BUDGET_PX - leftReserveForNotes - leftReserveForBureaucracy
  );

  const page1ArtistEq: EquipmentItem[] = [];
  const overflowArtistEq: EquipmentItem[] = [];
  let usedArtistH = 18;
  for (const eq of artistEquipments) {
    const eh = estimateEqRowHeight(eq);
    if (usedArtistH + eh <= eqBudgetP1 || page1ArtistEq.length === 0) {
      page1ArtistEq.push(eq);
      usedArtistH += eh;
    } else {
      overflowArtistEq.push(eq);
    }
  }

  const page1CasaEq: EquipmentItem[] = [];
  const overflowCasaEq: EquipmentItem[] = [];
  let usedCasaH = 18;
  for (const eq of casaEquipments) {
    const eh = estimateEqRowHeight(eq);
    if (usedCasaH + eh <= eqBudgetP1 || page1CasaEq.length === 0) {
      page1CasaEq.push(eq);
      usedCasaH += eh;
    } else {
      overflowCasaEq.push(eq);
    }
  }

  const maxEqUsedH = Math.max(usedArtistH, usedCasaH);
  const notesFitOnPage1 = !notesText || maxEqUsedH + notesH + 6 <= LEFT_BOTTOM_BUDGET_PX;
  const usedNotesOnP1 = notesText && notesFitOnPage1 ? notesH + 6 : 0;
  const bureaucracyFitOnPage1 =
    !bureaucracyText || maxEqUsedH + usedNotesOnP1 + bureaucracyH + 6 <= LEFT_BOTTOM_BUDGET_PX;

  const page1: PlannedRiderPage = {
    pageNumber: 1,
    isFirstPage: true,
    connections: page1Conns,
    showDisposition: true,
    houseBullets: page1House,
    showTimesAndContact: true,
    artistEquipments: page1ArtistEq,
    casaEquipments: page1CasaEq,
    showNotes: Boolean(notesText) && notesFitOnPage1,
    showBureaucracy: Boolean(bureaucracyText) && bureaucracyFitOnPage1,
  };

  const pages: PlannedRiderPage[] = [page1];

  const hasAnyOverflow =
    overflowConns.length > 0 ||
    overflowHouse.length > 0 ||
    overflowArtistEq.length > 0 ||
    overflowCasaEq.length > 0 ||
    (Boolean(notesText) && !notesFitOnPage1) ||
    (Boolean(bureaucracyText) && !bureaucracyFitOnPage1);

  if (hasAnyOverflow) {
    let remConns = [...overflowConns];
    let remHouse = [...overflowHouse];
    let remArtistEq = [...overflowArtistEq];
    let remCasaEq = [...overflowCasaEq];
    let remNotes = Boolean(notesText) && !notesFitOnPage1;
    let remBureaucracy = Boolean(bureaucracyText) && !bureaucracyFitOnPage1;

    let pageNum = 2;
    while (
      remConns.length > 0 ||
      remHouse.length > 0 ||
      remArtistEq.length > 0 ||
      remCasaEq.length > 0 ||
      remNotes ||
      remBureaucracy
    ) {
      // Page 2+ has full 650px vertical height across columns
      const pConns = remConns.slice(0, 22);
      remConns = remConns.slice(22);

      const pHouse = remHouse.slice(0, 18);
      remHouse = remHouse.slice(18);

      const pArtist = remArtistEq.slice(0, 22);
      remArtistEq = remArtistEq.slice(22);

      const pCasa = remCasaEq.slice(0, 22);
      remCasaEq = remCasaEq.slice(22);

      pages.push({
        pageNumber: pageNum,
        isFirstPage: false,
        connections: pConns,
        showDisposition: false,
        houseBullets: pHouse,
        showTimesAndContact: false,
        artistEquipments: pArtist,
        casaEquipments: pCasa,
        showNotes: remNotes,
        showBureaucracy: remBureaucracy,
      });
      remNotes = false;
      remBureaucracy = false;
      pageNum += 1;
    }
  }

  return {
    pages,
    hasOverflow: pages.length > 1,
  };
}
