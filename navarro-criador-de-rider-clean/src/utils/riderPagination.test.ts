import test from 'node:test';
import assert from 'node:assert/strict';
import { buildHouseBullets, planRiderPages } from './riderPagination';
import { defaultDemoRider } from '../data/defaultDemo';
import { createEmptyRiderState } from '../data/defaults';

test('planRiderPages fits the complete default demo rider on 1 single A4 landscape page', () => {
  const plan = planRiderPages(defaultDemoRider);
  assert.equal(plan.hasOverflow, false);
  assert.equal(plan.pages.length, 1);
  assert.equal(plan.pages[0].connections.length, defaultDemoRider.connections.length);
  assert.equal(
    plan.pages[0].artistEquipments.length + plan.pages[0].casaEquipments.length,
    defaultDemoRider.equipments.length
  );
  assert.equal(plan.pages[0].showNotes, true);
  assert.equal(plan.pages[0].showDisposition, true);
  assert.equal(plan.pages[0].showTimesAndContact, true);
});

test('planRiderPages paginates exceptionally large riders without discarding any item', () => {
  const huge = createEmptyRiderState();
  huge.showDetails.artistName = 'Orquestra Gigante';
  huge.showDetails.notes = 'Nota longa '.repeat(40);

  for (let i = 0; i < 26; i++) {
    huge.equipments.push({
      id: `eq-${i}`,
      name: `Equipamento Longo Número ${i + 1}`,
      category: 'instrumentos',
      quantity: 1,
      identification: `Canal ${i + 1}`,
      owner: i < 20 ? 'artista' : 'casa',
      x: 20 + (i % 5) * 15,
      y: 20 + Math.floor(i / 5) * 15,
      positioned: true,
      ports: [
        { id: `out-${i}`, name: 'Out', direction: 'output', signalType: 'audio', connectorType: 'XLR' },
        { id: `in-${i}`, name: 'In', direction: 'input', signalType: 'audio', connectorType: 'XLR' },
      ],
    });
  }

  for (let i = 0; i < 25; i++) {
    huge.connections.push({
      id: `conn-${i}`,
      sourceEquipmentId: `eq-${i}`,
      sourcePortId: `out-${i}`,
      destEquipmentId: `eq-${(i + 1) % 26}`,
      destPortId: `in-${(i + 1) % 26}`,
      signalType: 'audio',
      cableType: 'XLR - XLR balanceado',
    });
  }

  const plan = planRiderPages(huge);
  assert.equal(plan.hasOverflow, true);
  assert.ok(plan.pages.length >= 2);

  const totalConns = plan.pages.reduce((sum, p) => sum + p.connections.length, 0);
  const totalEqs = plan.pages.reduce(
    (sum, p) => sum + p.artistEquipments.length + p.casaEquipments.length,
    0
  );
  const notesShownSomewhere = plan.pages.some(p => p.showNotes);

  assert.equal(totalConns, 25);
  assert.equal(totalEqs, 26);
  assert.equal(notesShownSomewhere, true);
});

test('buildHouseBullets includes additionalRequests and planRiderPages accounts for scheduleNotes', () => {
  const state = createEmptyRiderState();
  state.showDetails.artistName = 'Projeto Teste';
  state.showDetails.scheduleNotes = 'Chegada 15h, montagem 16h, passagem 17h30.';
  state.houseInfra.additionalRequests = 'Tapete antiderrapante e 2 banquetas sem braço.';

  const bullets = buildHouseBullets(state);
  assert.ok(bullets.some(b => b.includes('Tapete antiderrapante')));

  const plan = planRiderPages(state);
  assert.equal(plan.pages.length, 1);
  assert.ok(plan.pages[0].houseBullets.some(b => b.includes('Tapete antiderrapante')));
});

test('planRiderPages omits bureaucracyNotes when empty and places filled bureaucracyNotes on page 1 or continuation page', () => {
  const emptyDoc = createEmptyRiderState();
  emptyDoc.showDetails.artistName = 'Banda Sem Pendências';
  const emptyPlan = planRiderPages(emptyDoc);
  assert.equal(emptyPlan.pages[0].showBureaucracy, false);

  const withDoc = createEmptyRiderState();
  withDoc.showDetails.artistName = 'Banda Com Documentação';
  withDoc.showDetails.bureaucracyNotes = 'Enviar lista de equipe com RG/CPF até 48h antes e confirmar liberação ECAD.';
  const filledPlan = planRiderPages(withDoc);
  assert.equal(filledPlan.pages.length, 1);
  assert.equal(filledPlan.pages[0].showBureaucracy, true);

  // Even on a full demo rider with long bureaucracyNotes, it appears on either Page 1 or Page 2 without being dropped
  const withLongDoc = {
    ...defaultDemoRider,
    showDetails: {
      ...defaultDemoRider.showDetails,
      bureaucracyNotes: 'Lista de equipe, seguro, alvará, nota fiscal e autorizações de produção. '.repeat(6),
    },
  };
  const longPlan = planRiderPages(withLongDoc);
  assert.equal(longPlan.pages.some(p => p.showBureaucracy), true);
});
