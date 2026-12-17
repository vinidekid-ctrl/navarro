import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createEmptyRiderState } from '../data/defaults';
import {
  loadRiderState,
  RIDER_STATE_STORAGE_KEY,
  RiderStorageLike,
  saveRiderState,
} from './riderStorage';

function createMemoryStorage(initial?: Record<string, string>): RiderStorageLike {
  const values = new Map(Object.entries(initial || {}));
  return {
    getItem(key) {
      return values.get(key) ?? null;
    },
    setItem(key, value) {
      values.set(key, value);
    },
  };
}

describe('Rider state persistence', () => {
  it('returns an empty default project when no saved project exists', () => {
    const result = loadRiderState(createMemoryStorage());
    assert.equal(result.status, 'empty');
    assert.equal(result.state.activeTab, 'mapa');
    assert.deepEqual(result.state.equipments, []);
    assert.ok(Array.isArray(result.state.categories));
    assert.ok(Array.isArray(result.state.connectionStyles));
  });

  it('normalizes older saved projects and fills missing nested defaults', () => {
    const legacy = {
      showDetails: { artistName: 'Banda Legado' },
      equipments: [],
      stageConfig: { showGrid: false },
    };
    const storage = createMemoryStorage({
      [RIDER_STATE_STORAGE_KEY]: JSON.stringify(legacy),
    });

    const result = loadRiderState(storage);
    assert.equal(result.status, 'loaded');
    assert.equal(result.state.showDetails.artistName, 'Banda Legado');
    assert.equal(result.state.showDetails.showName, '');
    assert.equal(result.state.stageConfig.showGrid, false);
    assert.equal(result.state.stageConfig.snapToGrid, true);
    assert.ok(Array.isArray(result.state.categories));
    assert.ok(Array.isArray(result.state.connectionStyles));
    assert.ok(Array.isArray(result.state.connections));
    assert.ok(Array.isArray(result.state.stageElements));
    assert.equal(result.state.activeTab, 'mapa');
  });

  it('reports malformed JSON without treating it as a valid empty save', () => {
    const result = loadRiderState(
      createMemoryStorage({ [RIDER_STATE_STORAGE_KEY]: '{not-json' })
    );
    assert.equal(result.status, 'error');
    assert.equal(result.state.showDetails.artistName, '');
  });

  it('reports structurally invalid saved data', () => {
    const result = loadRiderState(
      createMemoryStorage({ [RIDER_STATE_STORAGE_KEY]: JSON.stringify({ equipments: [] }) })
    );
    assert.equal(result.status, 'error');
  });

  it('reports storage read failures', () => {
    const storage: RiderStorageLike = {
      getItem() {
        throw new Error('read blocked');
      },
      setItem() {},
    };
    assert.equal(loadRiderState(storage).status, 'error');
  });

  it('saves and restores the current rider state', () => {
    const storage = createMemoryStorage();
    const state = createEmptyRiderState();
    state.showDetails.artistName = 'Projeto salvo';

    assert.equal(saveRiderState(state, storage), true);
    const restored = loadRiderState(storage);
    assert.equal(restored.status, 'loaded');
    assert.equal(restored.state.showDetails.artistName, 'Projeto salvo');
  });

  it('reports write failures instead of claiming the project was saved', () => {
    const storage: RiderStorageLike = {
      getItem() {
        return null;
      },
      setItem() {
        throw new Error('quota exceeded');
      },
    };
    assert.equal(saveRiderState(createEmptyRiderState(), storage), false);
  });

  it('reports unavailable storage', () => {
    assert.equal(loadRiderState(null).status, 'error');
    assert.equal(saveRiderState(createEmptyRiderState(), null), false);
  });
});
