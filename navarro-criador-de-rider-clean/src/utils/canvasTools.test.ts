import test from 'node:test';
import assert from 'node:assert/strict';
import { createEmptyRiderState } from '../data/defaults';
import { normalizeImportedRiderState } from './templateLibrary';
import {
  clampEquipmentHeightPct,
  clampEquipmentWidthPct,
  computeFreeEquipmentResize,
  createFreeTextElement,
  duplicateEquipmentItem,
  duplicateStageElementItem,
  getEffectiveEquipmentBoxPct,
  isEquipmentLabelsVisible,
  MAX_EQUIPMENT_HEIGHT_PCT,
  MAX_EQUIPMENT_WIDTH_PCT,
  MIN_EQUIPMENT_HEIGHT_PCT,
  MIN_EQUIPMENT_WIDTH_PCT,
  resolveTextPreviewColor,
  toggleStageEquipmentLabels,
  toggleStageGrid,
} from './canvasTools';
import { getEquipmentCardHalfSize } from './connectionLogic';

test('computeFreeEquipmentResize alters width and height independently without locking aspect ratio', () => {
  // Right edge handle ('e') changes ONLY width even if pointer moves vertically
  const wider = computeFreeEquipmentResize({
    handle: 'e',
    startWidthPct: 14,
    startHeightPct: 12,
    dxPct: 4,
    dyPct: 9,
  });
  assert.equal(wider.widthPct, 22);
  assert.equal(wider.heightPct, 12);

  // Left edge handle ('w') changes ONLY width
  const narrower = computeFreeEquipmentResize({
    handle: 'w',
    startWidthPct: 16,
    startHeightPct: 14,
    dxPct: 2.5,
    dyPct: -6,
  });
  assert.equal(narrower.widthPct, 11);
  assert.equal(narrower.heightPct, 14);

  // Bottom edge handle ('s') changes ONLY height even if pointer moves horizontally
  const taller = computeFreeEquipmentResize({
    handle: 's',
    startWidthPct: 14,
    startHeightPct: 12,
    dxPct: 8,
    dyPct: 3.5,
  });
  assert.equal(taller.widthPct, 14);
  assert.equal(taller.heightPct, 19);

  // Top edge handle ('n') changes ONLY height
  const shorter = computeFreeEquipmentResize({
    handle: 'n',
    startWidthPct: 14,
    startHeightPct: 18,
    dxPct: -5,
    dyPct: 2,
  });
  assert.equal(shorter.widthPct, 14);
  assert.equal(shorter.heightPct, 14);

  // Corner handle ('se') changes both width and height freely without preserving original aspect ratio
  const stretchedRect = computeFreeEquipmentResize({
    handle: 'se',
    startWidthPct: 12,
    startHeightPct: 12,
    dxPct: 7, // +14 width -> 26
    dyPct: -1, // -2 height -> 10
  });
  assert.equal(stretchedRect.widthPct, 26);
  assert.equal(stretchedRect.heightPct, 10);

  // Corner handle ('nw') stretches tall narrow rectangle
  const tallNarrow = computeFreeEquipmentResize({
    handle: 'nw',
    startWidthPct: 12,
    startHeightPct: 12,
    dxPct: 1, // -2 width -> 10
    dyPct: -6, // +12 height -> 24
  });
  assert.equal(tallNarrow.widthPct, 10);
  assert.equal(tallNarrow.heightPct, 24);

  // Extreme drags clamp safely to non-zero positive bounds
  const clampedMin = computeFreeEquipmentResize({
    handle: 'se',
    startWidthPct: 12,
    startHeightPct: 12,
    dxPct: -40,
    dyPct: -40,
  });
  assert.equal(clampedMin.widthPct, MIN_EQUIPMENT_WIDTH_PCT);
  assert.equal(clampedMin.heightPct, MIN_EQUIPMENT_HEIGHT_PCT);

  const clampedMax = computeFreeEquipmentResize({
    handle: 'nw',
    startWidthPct: 20,
    startHeightPct: 20,
    dxPct: -40,
    dyPct: -40,
  });
  assert.equal(clampedMax.widthPct, MAX_EQUIPMENT_WIDTH_PCT);
  assert.equal(clampedMax.heightPct, MAX_EQUIPMENT_HEIGHT_PCT);

  assert.equal(clampEquipmentWidthPct(NaN, 12), 12);
  assert.equal(clampEquipmentHeightPct(-5, 11), MIN_EQUIPMENT_HEIGHT_PCT);
  assert.equal(clampEquipmentHeightPct(NaN, 11), 11);
});

test('getEffectiveEquipmentBoxPct and getEquipmentCardHalfSize honor independent dimensions and fallback gracefully', () => {
  const box = getEffectiveEquipmentBoxPct({
    name: 'Mesa de Som',
    identification: 'Digital 32ch',
    widthPct: 30,
    heightPct: 14,
  });
  assert.equal(box.widthPct, 30);
  assert.equal(box.heightPct, 14);

  const half = getEquipmentCardHalfSize({
    id: 'eq-m',
    name: 'Mesa de Som',
    category: 'pa',
    quantity: 1,
    identification: 'Digital 32ch',
    owner: 'casa',
    x: 50,
    y: 20,
    widthPct: 30,
    heightPct: 14,
    ports: [],
  });
  assert.equal(half.halfW, 15);
  assert.equal(half.halfH, 7);

  // Legacy equipment without widthPct/heightPct falls back to scale
  const legacyBox = getEffectiveEquipmentBoxPct({
    name: 'Baixo',
    identification: '',
    scale: 1,
  });
  assert.ok(legacyBox.widthPct >= MIN_EQUIPMENT_WIDTH_PCT);
  assert.ok(legacyBox.heightPct >= MIN_EQUIPMENT_HEIGHT_PCT);
});

test('createFreeTextElement creates independent free text elements and adapts bright text for A4 light sheet', () => {
  const txtA = createFreeTextElement({
    xPct: 35.4,
    yPct: 48.2,
    text: 'Troca de violão',
    fontSize: 16,
    textAlign: 'left',
    fontWeight: 'bold',
    idSuffix: 'a',
  });
  const txtB = createFreeTextElement({
    xPct: 68,
    yPct: 22,
    text: 'Acesso lateral',
    color: '#38bdf8',
    fontSize: 12,
    textAlign: 'right',
    fontWeight: 'normal',
    idSuffix: 'b',
  });

  assert.equal(txtA.type, 'text');
  assert.equal(txtB.type, 'text');
  assert.notEqual(txtA.id, txtB.id);
  assert.equal(txtA.fontSize, 16);
  assert.equal(txtA.textAlign, 'left');
  assert.equal(txtB.textAlign, 'right');
  assert.equal(txtB.fontWeight, 'normal');

  // Default near-white text remains light on dark canvas and maps to dark slate on light A4 sheet
  assert.equal(resolveTextPreviewColor('#f4f4f5', true), '#f4f4f5');
  assert.equal(resolveTextPreviewColor('#f4f4f5', false), '#0f172a');
  // Saturated color stays intact on light A4 sheet
  assert.equal(resolveTextPreviewColor('#38bdf8', false), '#38bdf8');
});

test('toggleStageEquipmentLabels flips visibility preference without altering stored equipment names, ports, or connections', () => {
  const base = createEmptyRiderState();
  base.equipments = [
    {
      id: 'eq-1',
      name: 'Guitarra Principal',
      category: 'instrumentos',
      symbol: 'guitar',
      quantity: 1,
      identification: 'Fender',
      owner: 'artista',
      x: 30,
      y: 60,
      ports: [{ id: 'p1', name: 'P10 Out', direction: 'output', signalType: 'instrument', connectorType: 'P10' }],
    },
  ];
  base.connections = [
    {
      id: 'c-1',
      sourceEquipmentId: 'eq-1',
      sourcePortId: 'p1',
      destEquipmentId: 'eq-1',
      destPortId: 'p1',
      signalType: 'instrument',
      cableType: 'P10',
    },
  ];

  assert.equal(isEquipmentLabelsVisible(base.stageConfig), true);

  const hidden = toggleStageEquipmentLabels(base);
  assert.equal(isEquipmentLabelsVisible(hidden.stageConfig), false);
  assert.equal(hidden.equipments[0].name, 'Guitarra Principal');
  assert.equal(hidden.equipments[0].identification, 'Fender');
  assert.equal(hidden.equipments[0].ports.length, 1);
  assert.equal(hidden.connections.length, 1);

  const restored = toggleStageEquipmentLabels(hidden);
  assert.equal(isEquipmentLabelsVisible(restored.stageConfig), true);
  assert.equal(restored.equipments[0].name, 'Guitarra Principal');
});

test('normalizeImportedRiderState preserves independent equipment dimensions, free text, and labels across JSON round-trip', () => {
  const base = createEmptyRiderState();
  base.equipments = [
    {
      id: 'eq-wide',
      name: 'Mesa de Som FOH',
      category: 'pa',
      symbol: 'mixer',
      quantity: 1,
      identification: '32 canais',
      owner: 'casa',
      x: 50,
      y: 16,
      widthPct: 34.5,
      heightPct: 11.2,
      ports: [],
    },
  ];
  const txt = createFreeTextElement({
    xPct: 50,
    yPct: 40,
    text: 'Monitoração IEM',
    color: '#1db954',
    fontSize: 18,
    textAlign: 'center',
    fontWeight: 'bold',
  });
  const hidden = toggleStageEquipmentLabels({
    ...base,
    stageElements: [txt],
  });

  const roundTrip = normalizeImportedRiderState(JSON.parse(JSON.stringify(hidden)));
  assert.equal(roundTrip.equipments[0].widthPct, 34.5);
  assert.equal(roundTrip.equipments[0].heightPct, 11.2);
  assert.equal(roundTrip.stageConfig.showEquipmentLabels, false);
  assert.equal(roundTrip.stageElements?.length, 1);
  assert.equal(roundTrip.stageElements?.[0].type, 'text');
  assert.equal(roundTrip.stageElements?.[0].label, 'Monitoração IEM');
  assert.equal(roundTrip.stageElements?.[0].fontSize, 18);
  assert.equal(roundTrip.stageElements?.[0].textAlign, 'center');
  assert.equal(roundTrip.stageElements?.[0].fontWeight, 'bold');

  // Legacy JSON without showEquipmentLabels defaults to visible (true)
  const legacyRaw = JSON.parse(JSON.stringify(createEmptyRiderState()));
  delete legacyRaw.stageConfig.showEquipmentLabels;
  const legacyNormalized = normalizeImportedRiderState(legacyRaw);
  assert.equal(isEquipmentLabelsVisible(legacyNormalized.stageConfig), true);
});



test('toggleStageGrid keeps visual grid and magnetic snapping in sync', () => {
  const base = createEmptyRiderState();
  const hidden = toggleStageGrid(base);
  assert.equal(hidden.stageConfig.showGrid, false);
  assert.equal(hidden.stageConfig.snapToGrid, false);
  assert.equal(hidden.stageConfig.gridStepPercent, base.stageConfig.gridStepPercent);

  const restored = toggleStageGrid(hidden);
  assert.equal(restored.stageConfig.showGrid, true);
  assert.equal(restored.stageConfig.snapToGrid, true);
});

test('duplicateEquipmentItem creates fresh equipment and port IDs without copying connections', () => {
  const original = {
    id: 'eq-original',
    name: 'Amplificador',
    category: 'amplificadores',
    quantity: 1,
    identification: 'Combo',
    owner: 'artista' as const,
    x: 96,
    y: 30,
    ports: [
      { id: 'port-out', name: 'Line Out', direction: 'output' as const, signalType: 'audio' as const, connectorType: 'XLR' },
    ],
  };
  const duplicate = duplicateEquipmentItem(original, 5);
  assert.notEqual(duplicate.id, original.id);
  assert.notEqual(duplicate.ports[0].id, original.ports[0].id);
  assert.equal(duplicate.ports[0].name, original.ports[0].name);
  assert.equal(duplicate.x, 98);
  assert.equal(duplicate.y, 35);
  assert.equal(duplicate.name, original.name);
});

test('duplicateStageElementItem preserves visual properties and offsets within canvas bounds', () => {
  const original = createFreeTextElement({
    xPct: 96,
    yPct: 40,
    text: 'Troca de instrumento',
    color: '#38bdf8',
  });
  const duplicate = duplicateStageElementItem(original, 5);
  assert.notEqual(duplicate.id, original.id);
  assert.equal(duplicate.x, 98);
  assert.equal(duplicate.y, 45);
  assert.equal(duplicate.label, original.label);
  assert.equal(duplicate.color, original.color);
});
