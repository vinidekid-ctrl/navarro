import test from 'node:test';
import assert from 'node:assert/strict';
import { createEmptyRiderState } from '../data/defaults';
import {
  commitDragBatchEnd,
  commitHistoryState,
  createHistoryStore,
  redoRiderHistory,
  undoRiderHistory,
} from './historyState';

test('undo and redo restore full RiderState across multiple consecutive steps', () => {
  const base = createEmptyRiderState();
  let store = createHistoryStore(base);

  const s1 = {
    ...store.present,
    showDetails: { ...store.present.showDetails, artistName: 'Banda A' },
  };
  store = commitHistoryState(store, s1, { now: 1000, forceNewFrame: true });

  const s2 = {
    ...store.present,
    equipments: [
      {
        id: 'eq-1',
        name: 'Guitarra',
        category: 'instrumentos',
        symbol: 'guitar' as const,
        quantity: 1,
        identification: '',
        owner: 'artista' as const,
        x: 30,
        y: 50,
        ports: [],
      },
    ],
  };
  store = commitHistoryState(store, s2, { now: 2000, forceNewFrame: true });

  const s3 = {
    ...store.present,
    stageConfig: {
      ...store.present.stageConfig,
      stageLabels: [{ id: 'lbl-fundo', text: 'FUNDO EDITADO', x: 55, y: 12 }],
    },
  };
  store = commitHistoryState(store, s3, { now: 3000, forceNewFrame: true });

  assert.equal(store.past.length, 3);

  store = undoRiderHistory(store);
  assert.equal(store.present.stageConfig.stageLabels, undefined);
  assert.equal(store.present.equipments.length, 1);

  store = undoRiderHistory(store);
  assert.equal(store.present.equipments.length, 0);
  assert.equal(store.present.showDetails.artistName, 'Banda A');

  store = undoRiderHistory(store);
  assert.equal(store.present.showDetails.artistName, '');

  store = redoRiderHistory(store);
  assert.equal(store.present.showDetails.artistName, 'Banda A');

  store = redoRiderHistory(store);
  assert.equal(store.present.equipments.length, 1);

  store = redoRiderHistory(store);
  assert.equal(store.present.stageConfig.stageLabels?.[0].text, 'FUNDO EDITADO');
});

test('switching activeTab alone does not pollute undo history and undo preserves current tab', () => {
  const base = { ...createEmptyRiderState(), activeTab: 'mapa' as const };
  let store = createHistoryStore(base);

  const edited = {
    ...store.present,
    houseInfra: { ...store.present.houseInfra, stageNotes: 'Praticável 2x2' },
  };
  store = commitHistoryState(store, edited, { now: 1000, forceNewFrame: true });
  assert.equal(store.past.length, 1);

  const tabSwitched = { ...store.present, activeTab: 'infra' as const };
  store = commitHistoryState(store, tabSwitched, { now: 1200 });
  assert.equal(store.past.length, 1, 'Tab switch must not create an undo frame');

  store = undoRiderHistory(store);
  assert.equal(store.present.houseInfra.stageNotes, '');
  assert.equal(store.present.activeTab, 'infra', 'Undo keeps the user on their active tab');
});

test('drag batch commits a single atomic undo frame for equipment and label moves', () => {
  const base = {
    ...createEmptyRiderState(),
    equipments: [
      {
        id: 'eq-1',
        name: 'Baixo',
        category: 'instrumentos',
        quantity: 1,
        identification: '',
        owner: 'artista' as const,
        x: 20,
        y: 40,
        ports: [],
      },
    ],
  };
  let store = createHistoryStore(base);

  const moved = {
    ...base,
    equipments: [{ ...base.equipments[0], x: 65, y: 72 }],
  };
  store = commitDragBatchEnd(store, base, moved);
  assert.equal(store.past.length, 1);
  assert.equal(store.present.equipments[0].x, 65);

  store = undoRiderHistory(store);
  assert.equal(store.present.equipments[0].x, 20);
  assert.equal(store.present.equipments[0].y, 40);
});

test('undo and redo track free stageElements additions, edits, and deletions without breaking legacy undefined stageElements', () => {
  const legacyBase = createEmptyRiderState();
  delete legacyBase.stageElements;
  let store = createHistoryStore(legacyBase);

  const added = {
    ...store.present,
    stageElements: [
      {
        id: 'el-1',
        type: 'person' as const,
        label: 'Vocalista',
        x: 50,
        y: 65,
        widthPct: 6,
        heightPct: 8,
        rotation: 0,
        color: '#8b5cf6',
        opacity: 0.9,
      },
    ],
  };
  store = commitHistoryState(store, added, { now: 1000, forceNewFrame: true });
  assert.equal(store.present.stageElements?.length, 1);

  const renamed = {
    ...store.present,
    stageElements: [{ ...store.present.stageElements![0], label: 'Backing Vocal', rotation: 45 }],
  };
  store = commitHistoryState(store, renamed, { now: 2000, forceNewFrame: true });
  assert.equal(store.present.stageElements?.[0].label, 'Backing Vocal');

  store = undoRiderHistory(store);
  assert.equal(store.present.stageElements?.[0].label, 'Vocalista');
  assert.equal(store.present.stageElements?.[0].rotation, 0);

  store = undoRiderHistory(store);
  assert.equal(store.present.stageElements, undefined);

  store = redoRiderHistory(store);
  assert.equal(store.present.stageElements?.[0].label, 'Vocalista');
});

test('createHistoryStore resets past and future stacks cleanly for Começar do Zero', () => {
  const base = createEmptyRiderState();
  let store = createHistoryStore(base);
  store = commitHistoryState(
    store,
    { ...base, showDetails: { ...base.showDetails, artistName: 'Banda X' } },
    { now: 1000, forceNewFrame: true }
  );
  store = commitHistoryState(
    store,
    { ...store.present, equipments: [{ id: 'eq1', name: 'Mic', category: 'microfones', quantity: 1, identification: '', owner: 'artista', x: 50, y: 50, ports: [] }] },
    { now: 2000, forceNewFrame: true }
  );
  store = undoRiderHistory(store);
  assert.equal(store.past.length, 1);
  assert.equal(store.future.length, 1);

  const resetStore = createHistoryStore(createEmptyRiderState());
  assert.equal(resetStore.past.length, 0);
  assert.equal(resetStore.future.length, 0);
  assert.equal(resetStore.present.equipments.length, 0);
  assert.equal(resetStore.present.showDetails.artistName, '');
});
