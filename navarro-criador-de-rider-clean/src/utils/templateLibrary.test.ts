import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { OFFICIAL_RIDER_TEMPLATES } from '../data/officialTemplates';
import { defaultDemoRider } from '../data/defaultDemo';
import { createEmptyRiderState } from '../data/defaults';
import {
  applyAcousticGuitarConfigToRiderState,
  cloneRiderState,
  createPersonalTemplateFromRider,
  deletePersonalTemplate,
  filterTemplates,
  hasInProgressRiderContent,
  instantiateTemplateToRider,
  loadPersonalTemplates,
  normalizeImportedRiderState,
  savePersonalTemplate,
  StorageLike,
  updatePersonalTemplateMeta,
} from './templateLibrary';
import {
  collectRiderWarnings,
  getEffectiveAcousticGuitarConfig,
  getPowerSocketUsage,
  isConnectionBroken,
  isPowerOutletEquipment,
  validateConnectionEdit,
} from './connectionLogic';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
  };
}

describe('Official Rider Templates Library', () => {
  it('contains 20 distinct official templates distributed across all 4 categories', () => {
    assert.equal(OFFICIAL_RIDER_TEMPLATES.length, 20);
    const ids = new Set(OFFICIAL_RIDER_TEMPLATES.map(t => t.id));
    assert.equal(ids.size, 20);

    const byCategory = OFFICIAL_RIDER_TEMPLATES.reduce<Record<string, number>>((acc, t) => {
      acc[t.category] = (acc[t.category] || 0) + 1;
      return acc;
    }, {});

    assert.ok(byCategory.solo_acustico >= 7);
    assert.ok(byCategory.rock_bandas >= 5);
    assert.ok(byCategory.eletronica >= 4);
    assert.ok(byCategory.outras >= 4);
  });

  it('keeps musiciansCount accurate for rock 2-guitar quartet and solo/trio templates', () => {
    const twoGuitars = OFFICIAL_RIDER_TEMPLATES.find(
      t => t.name === 'Banda de rock — duas guitarras, baixo e bateria'
    );
    assert.ok(twoGuitars);
    assert.equal(twoGuitars.musiciansCount, 4);
    assert.equal(twoGuitars.state.showDetails.musiciansCount, 4);

    const rockQuintet = OFFICIAL_RIDER_TEMPLATES.find(t => t.name === 'Banda de rock — quinteto');
    assert.ok(rockQuintet);
    assert.equal(rockQuintet.musiciansCount, 5);

    const soloAcoustic = OFFICIAL_RIDER_TEMPLATES.find(t => t.id === 'tpl-voz-violao-base');
    assert.ok(soloAcoustic);
    assert.equal(soloAcoustic.musiciansCount, 1);
    assert.equal(soloAcoustic.supportsAcousticGuitarWizard, true);
  });

  it('validates every single official template with zero compatibility warnings, zero broken cables, and valid outlet capacities', () => {
    for (const tpl of OFFICIAL_RIDER_TEMPLATES) {
      const warnings = collectRiderWarnings(tpl.state).filter(w => w.severity === 'warning');
      assert.equal(
        warnings.length,
        0,
        `Template "${tpl.name}" has warnings: ${warnings.map(w => w.title).join('; ')}`
      );

      for (const conn of tpl.state.connections) {
        assert.equal(
          isConnectionBroken(conn, tpl.state.equipments),
          false,
          `Broken connection in "${tpl.name}": ${conn.label}`
        );
        const srcEq = tpl.state.equipments.find(e => e.id === conn.sourceEquipmentId)!;
        const dstEq = tpl.state.equipments.find(e => e.id === conn.destEquipmentId)!;
        const srcPort = srcEq.ports.find(p => p.id === conn.sourcePortId)!;
        const dstPort = dstEq.ports.find(p => p.id === conn.destPortId)!;

        const val = validateConnectionEdit(srcEq, srcPort, dstEq, dstPort, {
          signalType: conn.signalType,
          category: conn.category,
          cableType: conn.cableType,
        });
        assert.equal(
          val.valid,
          true,
          `Invalid connection in "${tpl.name}" (${conn.label}): ${val.reason}`
        );
      }

      for (const eq of tpl.state.equipments) {
        if (isPowerOutletEquipment(eq)) {
          const usage = getPowerSocketUsage(eq, tpl.state.connections);
          assert.ok(
            usage.occupiedCount <= usage.total,
            `Outlet "${eq.name}" overloaded in "${tpl.name}": ${usage.occupiedCount}/${usage.total}`
          );
        }
      }
    }
  });

  it('filters templates accurately by query, category, size, and complexity', () => {
    const solo = filterTemplates(OFFICIAL_RIDER_TEMPLATES, { category: 'solo_acustico' });
    assert.equal(solo.every(t => t.category === 'solo_acustico'), true);
    assert.ok(solo.length >= 7);

    const djSearch = filterTemplates(OFFICIAL_RIDER_TEMPLATES, { query: 'dj' });
    assert.ok(djSearch.length >= 3);

    const size1 = filterTemplates(OFFICIAL_RIDER_TEMPLATES, { size: '1' });
    assert.equal(size1.every(t => t.musiciansCount === 1), true);

    const size4Plus = filterTemplates(OFFICIAL_RIDER_TEMPLATES, { size: '4+' });
    assert.equal(size4Plus.every(t => t.musiciansCount >= 4), true);

    const advanced = filterTemplates(OFFICIAL_RIDER_TEMPLATES, { complexity: 'avancado' });
    assert.equal(advanced.every(t => t.complexity === 'avancado'), true);
  });
});

describe('Acoustic Guitar (Voz e Violao) Special Configuration', () => {
  it('keeps steel/nylon independent of capture method and never forces DI or phantom power', () => {
    const baseTpl = OFFICIAL_RIDER_TEMPLATES.find(t => t.id === 'tpl-voz-violao-base')!;

    // Nylon + direct line WITHOUT DI
    const nylonLine = instantiateTemplateToRider(baseTpl, {
      acousticGuitarConfig: {
        stringType: 'nylon',
        captureMethod: 'line',
        micCount: 0,
        requiresPhantomPower: false,
        useDI: false,
      },
    });
    const guitarLine = nylonLine.equipments.find(e => e.symbol === 'guitar')!;
    assert.equal(getEffectiveAcousticGuitarConfig(guitarLine).stringType, 'nylon');
    assert.equal(getEffectiveAcousticGuitarConfig(guitarLine).captureMethod, 'line');
    assert.equal(guitarLine.ports.filter(p => p.direction === 'output').length, 1);
    assert.equal(guitarLine.ports[0].connectorType, 'P10');
    assert.equal(
      nylonLine.equipments.some(e => e.symbol === 'di'),
      false,
      'DI must NOT be forced when useDI is false'
    );
    assert.equal(
      collectRiderWarnings(nylonLine).filter(w => w.severity === 'warning').length,
      0
    );

    // Steel + 2 mics WITHOUT phantom power presumed
    const steelTwoMics = instantiateTemplateToRider(baseTpl, {
      acousticGuitarConfig: {
        stringType: 'steel',
        captureMethod: 'mic',
        micCount: 2,
        requiresPhantomPower: false,
        useDI: false,
      },
    });
    const guitarMic = steelTwoMics.equipments.find(e => e.symbol === 'guitar')!;
    const micPorts = guitarMic.ports.filter(p => p.signalType === 'mic');
    assert.equal(micPorts.length, 2);
    assert.equal(guitarMic.acousticGuitarConfig?.requiresPhantomPower, false);
    const micConns = steelTwoMics.connections.filter(
      c => c.sourceEquipmentId === guitarMic.id && c.signalType === 'mic'
    );
    assert.equal(micConns.length, 2);
    assert.equal(
      micConns.some(c => /48v|phantom/i.test(c.notes || '')),
      false,
      'Phantom power must not be presumed unless requested'
    );
  });

  it('supports line + DI and both (mic + line) and cleanly updates ports/connections post-load', () => {
    const baseTpl = OFFICIAL_RIDER_TEMPLATES.find(t => t.id === 'tpl-voz-violao-base')!;
    const state = instantiateTemplateToRider(baseTpl, {
      acousticGuitarConfig: {
        stringType: 'nylon',
        captureMethod: 'both',
        micCount: 2,
        requiresPhantomPower: true,
        useDI: true,
      },
    });

    const guitar = state.equipments.find(e => e.symbol === 'guitar')!;
    assert.equal(guitar.ports.filter(p => p.signalType === 'mic').length, 2);
    assert.equal(guitar.ports.filter(p => p.connectorType === 'P10').length, 1);
    const diEq = state.equipments.find(e => e.symbol === 'di');
    assert.ok(diEq, 'DI box should be created when useDI is enabled');

    const diInConn = state.connections.find(
      c => c.sourceEquipmentId === guitar.id && c.destEquipmentId === diEq.id
    );
    const diOutConn = state.connections.find(c => c.sourceEquipmentId === diEq.id);
    assert.ok(diInConn, 'Guitar P10 -> DI connection must exist');
    assert.ok(diOutConn, 'DI XLR -> Console connection must exist');

    // Now switch post-load back to 1 mic only (disables line + removes auto-DI and 2nd mic cleanly)
    const switched = applyAcousticGuitarConfigToRiderState(state, guitar.id, {
      stringType: 'steel',
      captureMethod: 'mic',
      micCount: 1,
      requiresPhantomPower: false,
      useDI: false,
    });

    const nextGuitar = switched.nextState.equipments.find(e => e.id === guitar.id)!;
    assert.equal(nextGuitar.ports.length, 1);
    assert.equal(switched.nextState.equipments.some(e => e.id === diEq.id), false);
    assert.equal(
      switched.nextState.connections.some(c => isConnectionBroken(c, switched.nextState.equipments)),
      false
    );
    assert.equal(
      collectRiderWarnings(switched.nextState).filter(w => w.severity === 'warning').length,
      0
    );
  });
});

describe('Personal Templates, Empty/InProgress Guards & Legacy Import Compatibility', () => {
  it('saves, loads, updates, and deletes personal templates without mutating active rider', () => {
    const store = createMemoryStorage();
    const active = cloneRiderState(defaultDemoRider);
    const created = createPersonalTemplateFromRider({
      state: active,
      name: 'Setup Marina Festival',
      category: 'rock_bandas',
      complexity: 'avancado',
      musiciansCount: 5,
    });

    // Mutate active rider after template creation
    active.showDetails.artistName = 'Alterado Depois';
    assert.equal(created.state.showDetails.artistName, defaultDemoRider.showDetails.artistName);

    savePersonalTemplate(created, store);
    let loaded = loadPersonalTemplates(store);
    assert.equal(loaded.length, 1);
    assert.equal(loaded[0].name, 'Setup Marina Festival');
    assert.equal(loaded[0].isOfficial, false);

    updatePersonalTemplateMeta(created.id, { name: 'Setup Marina Festival v2', musiciansCount: 6 }, store);
    loaded = loadPersonalTemplates(store);
    assert.equal(loaded[0].name, 'Setup Marina Festival v2');
    assert.equal(loaded[0].musiciansCount, 6);

    deletePersonalTemplate(created.id, store);
    loaded = loadPersonalTemplates(store);
    assert.equal(loaded.length, 0);
  });

  it('detects empty vs in-progress riders and preserves legacy defaultDemoRider intact', () => {
    const empty = createEmptyRiderState();
    assert.equal(hasInProgressRiderContent(empty), false);

    empty.showDetails.artistName = 'Projeto Teste';
    assert.equal(hasInProgressRiderContent(empty), true);

    assert.equal(hasInProgressRiderContent(defaultDemoRider), true);
    assert.equal(defaultDemoRider.showDetails.artistName, 'Marina Vale (Exemplo Editável)');

    // Legacy imported JSON without acousticGuitarConfig or stageElements
    const legacy = normalizeImportedRiderState({
      showDetails: {
        ...createEmptyRiderState().showDetails,
        artistName: 'Banda Legado',
      },
      equipments: cloneRiderState(defaultDemoRider).equipments,
    });
    assert.equal(legacy.showDetails.artistName, 'Banda Legado');
    assert.ok(Array.isArray(legacy.stageElements));
    assert.ok(Array.isArray(legacy.connections));
  });
});
