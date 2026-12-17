import test from 'node:test';
import assert from 'node:assert/strict';
import {
  chooseSmartBorderSide,
  createPowerOutletEquipment,
  diagnoseIncompatibleEquipments,
  ensureEquipmentDefaultPorts,
  evaluateConnectionCompatibility,
  findCompatiblePortPairs,
  generateAutoStageLayout,
  getDefaultStageLabels,
  getEffectiveDrumConfig,
  getPortAnchorPosition,
  getPowerSocketUsage,
  getSmartConnectionAnchors,
  inferDefaultRequiresPower,
  splitEquipmentIntoUnits,
  suggestNextPowerOutletName,
  syncDrumDynamicPorts,
  syncEquipmentPowerPorts,
  syncPowerOutletSockets,
  collectRiderWarnings,
  isConnectionBroken,
  validateConnectionEdit,
} from './connectionLogic';
import { ConnectionItem, EquipmentItem, EquipmentPort } from '../types';
import { createEmptyRiderState } from '../data/defaults';
import { defaultDemoRider } from '../data/defaultDemo';

test('compatible XLR output to XLR input suggests XLR cable', () => {
  const src: EquipmentPort = { id: 'p1', name: 'DI Out', direction: 'output', signalType: 'audio', connectorType: 'XLR' };
  const dst: EquipmentPort = { id: 'p2', name: 'Ch 1', direction: 'input', signalType: 'mic', connectorType: 'XLR' };

  const res = evaluateConnectionCompatibility(src, dst);
  assert.equal(res.status, 'compatible');
  assert.ok(res.suggestedCables.some(c => c.includes('XLR')));
});

test('P10 output to XLR input suggests Direct Box (DI) + XLR', () => {
  const src: EquipmentPort = { id: 'p1', name: 'Main Out L', direction: 'output', signalType: 'line', connectorType: 'P10' };
  const dst: EquipmentPort = { id: 'p2', name: 'Ch 2', direction: 'input', signalType: 'audio', connectorType: 'XLR' };

  const res = evaluateConnectionCompatibility(src, dst);
  assert.equal(res.status, 'compatible');
  assert.ok(res.suggestedCables.some(c => c.includes('Direct Box')));
});

test('output to output triggers direction warning', () => {
  const src: EquipmentPort = { id: 'p1', name: 'Out A', direction: 'output', signalType: 'audio', connectorType: 'XLR' };
  const dst: EquipmentPort = { id: 'p2', name: 'Out B', direction: 'output', signalType: 'audio', connectorType: 'XLR' };

  const res = evaluateConnectionCompatibility(src, dst);
  assert.equal(res.status, 'warning');
  assert.match(res.reason, /SAÍDAS/i);
});

test('power to audio triggers critical incompatibility warning', () => {
  const src: EquipmentPort = { id: 'p1', name: 'AC Out', direction: 'output', signalType: 'power', connectorType: 'Tomada 2P+T' };
  const dst: EquipmentPort = { id: 'p2', name: 'Mic In', direction: 'input', signalType: 'mic', connectorType: 'XLR' };

  const res = evaluateConnectionCompatibility(src, dst);
  assert.equal(res.status, 'warning');
  assert.match(res.reason, /energia/i);
});

test('unspecified connector returns unconfirmed rather than fake compatibility', () => {
  const src: EquipmentPort = { id: 'p1', name: 'Aux', direction: 'output', signalType: 'audio', connectorType: 'Não especificado' };
  const dst: EquipmentPort = { id: 'p2', name: 'In', direction: 'input', signalType: 'audio', connectorType: 'P10' };

  const res = evaluateConnectionCompatibility(src, dst);
  assert.equal(res.status, 'unconfirmed');
});

test('port anchor positions are placed on borders and respect rotation', () => {
  const eq: EquipmentItem = {
    id: 'eq1',
    name: 'Pedaleira',
    category: 'pedais',
    quantity: 1,
    identification: '',
    owner: 'artista',
    x: 50,
    y: 50,
    rotation: 0,
    ports: [
      { id: 'in', name: 'In', direction: 'input', signalType: 'instrument', connectorType: 'P10' },
      { id: 'out', name: 'Out', direction: 'output', signalType: 'audio', connectorType: 'XLR' },
    ],
  };

  const inPos = getPortAnchorPosition(eq, 'in');
  const outPos = getPortAnchorPosition(eq, 'out');
  assert.ok(inPos.y < eq.y, 'input port should be above center at rotation 0');
  assert.ok(outPos.y > eq.y, 'output port should be below center at rotation 0');

  const rotated = { ...eq, rotation: 90 };
  const rotOut = getPortAnchorPosition(rotated, 'out');
  assert.ok(rotOut.x < eq.x, 'output port rotates to the left at 90 deg');
});

test('splitEquipmentIntoUnits splits grouped items into individual units', () => {
  const mics: EquipmentItem = {
    id: 'eq-mics',
    name: 'Microfone Vocal',
    category: 'microfones',
    quantity: 3,
    identification: 'SM58',
    owner: 'casa',
    x: 50,
    y: 70,
    ports: [{ id: 'p1', name: 'XLR Out', direction: 'output', signalType: 'mic', connectorType: 'XLR' }],
  };

  const units = splitEquipmentIntoUnits(mics);
  assert.equal(units.length, 3);
  assert.equal(units[0].quantity, 1);
  assert.equal(units[1].name, 'Microfone Vocal #2');
  assert.notEqual(units[0].id, units[1].id);
});

test('generateAutoStageLayout places items according to preferred zones without leaving stage bounds', () => {
  const items: EquipmentItem[] = [
    { id: '1', name: 'Bateria', category: 'instrumentos', quantity: 1, identification: '', owner: 'artista', x: 50, y: 50, ports: [] },
    { id: '2', name: 'Mesa', category: 'pa', quantity: 1, identification: '', owner: 'casa', x: 50, y: 50, ports: [] },
  ];

  const placed = generateAutoStageLayout(items, { '1': 'fundo_centro', '2': 'foh_casa' });
  assert.equal(placed[0].x, 50);
  assert.equal(placed[0].y, 22);
  assert.equal(placed[1].y, 12);
  assert.equal(placed[0].positioned, true);
});

test('collectRiderWarnings flags broken connections when a port is removed', () => {
  const state = createEmptyRiderState();
  state.showDetails.artistName = 'Teste';
  state.equipments = [
    { id: 'e1', name: 'Violão', category: 'instrumentos', quantity: 1, identification: '', owner: 'artista', x: 30, y: 50, positioned: true, ports: [] },
    { id: 'e2', name: 'Mesa', category: 'pa', quantity: 1, identification: '', owner: 'casa', x: 70, y: 20, positioned: true, ports: [{ id: 'p2', name: 'In 1', direction: 'input', signalType: 'audio', connectorType: 'XLR' }] },
  ];
  state.connections = [
    { id: 'c1', sourceEquipmentId: 'e1', sourcePortId: 'deleted-port', destEquipmentId: 'e2', destPortId: 'p2', signalType: 'audio', cableType: 'XLR' },
  ];

  assert.equal(isConnectionBroken(state.connections[0], state.equipments), true);
  const warnings = collectRiderWarnings(state);
  assert.ok(warnings.some(w => w.connectionId === 'c1'));
});

test('findCompatiblePortPairs finds single unambiguous match between Guitar and Pedal', () => {
  const guitar: EquipmentItem = {
    id: 'g1',
    name: 'Guitarra',
    category: 'instrumentos',
    quantity: 1,
    identification: '',
    owner: 'artista',
    x: 30,
    y: 50,
    ports: [{ id: 'p-out', name: 'Line Out', direction: 'output', signalType: 'instrument', connectorType: 'P10' }],
  };
  const pedal: EquipmentItem = {
    id: 'ped1',
    name: 'Pedaleira',
    category: 'pedais',
    quantity: 1,
    identification: '',
    owner: 'artista',
    x: 40,
    y: 50,
    ports: [
      { id: 'p-in', name: 'Input', direction: 'input', signalType: 'instrument', connectorType: 'P10' },
      { id: 'p-out2', name: 'Output', direction: 'output', signalType: 'instrument', connectorType: 'P10' },
    ],
  };

  const candidates = findCompatiblePortPairs(guitar, pedal, []);
  assert.equal(candidates.length, 1, 'Should find exactly 1 valid connection pair from guitar out to pedal in');
  assert.equal(candidates[0].sourceEq.id, 'g1');
  assert.equal(candidates[0].destEq.id, 'ped1');
  assert.equal(candidates[0].compatibility.status, 'compatible');
});

test('findCompatiblePortPairs rejects power-to-audio connection', () => {
  const power: EquipmentItem = {
    id: 'pwr1',
    name: 'Régua AC',
    category: 'energia',
    quantity: 1,
    identification: '',
    owner: 'artista',
    x: 20,
    y: 20,
    ports: [{ id: 'ac1', name: 'Tomada 1', direction: 'output', signalType: 'power', connectorType: 'Tomada 2P+T' }],
  };
  const mic: EquipmentItem = {
    id: 'mic1',
    name: 'Microfone',
    category: 'microfones',
    quantity: 1,
    identification: '',
    owner: 'artista',
    x: 50,
    y: 50,
    ports: [{ id: 'm-in', name: 'Mic In', direction: 'input', signalType: 'mic', connectorType: 'XLR' }],
  };

  const candidates = findCompatiblePortPairs(power, mic, []);
  assert.equal(candidates.length, 0, 'Should reject connecting electrical power into audio input');
});

test('findCompatiblePortPairs ignores already connected ports to prevent duplicate cables', () => {
  const mic: EquipmentItem = {
    id: 'm1',
    name: 'Microfone',
    category: 'microfones',
    quantity: 1,
    identification: '',
    owner: 'artista',
    x: 30,
    y: 50,
    ports: [{ id: 'out1', name: 'XLR Out', direction: 'output', signalType: 'mic', connectorType: 'XLR' }],
  };
  const interfaceEq: EquipmentItem = {
    id: 'int1',
    name: 'Interface',
    category: 'audio',
    quantity: 1,
    identification: '',
    owner: 'artista',
    x: 60,
    y: 50,
    ports: [{ id: 'in1', name: 'Ch 1', direction: 'input', signalType: 'mic', connectorType: 'XLR' }],
  };

  const existing = [{
    id: 'existing-c1',
    sourceEquipmentId: 'm1',
    sourcePortId: 'out1',
    destEquipmentId: 'int1',
    destPortId: 'in1',
    signalType: 'mic' as const,
    cableType: 'XLR',
  }];

  const candidates = findCompatiblePortPairs(mic, interfaceEq, existing);
  assert.equal(candidates.length, 0, 'Should not propose duplicate cable on already connected ports');
});

test('standard P10 chain works automatically with default ports: Bass -> Pedalboard -> Amp & Mixer', () => {
  const bass: EquipmentItem = {
    id: 'b1', name: 'Baixo', category: 'instrumentos', symbol: 'bass',
    quantity: 1, identification: '', owner: 'artista', x: 20, y: 60, ports: [],
  };
  const pedal: EquipmentItem = {
    id: 'p1', name: 'Pedaleira', category: 'pedais', symbol: 'pedalboard',
    quantity: 1, identification: '', owner: 'artista', x: 35, y: 70, ports: [],
  };
  const amp: EquipmentItem = {
    id: 'a1', name: 'Amplificador de Baixo', category: 'amplificadores', symbol: 'amp',
    quantity: 1, identification: '', owner: 'casa', x: 20, y: 30, ports: [],
  };
  const mixer: EquipmentItem = {
    id: 'm1', name: 'Mesa de Som', category: 'pa', symbol: 'mixer',
    quantity: 1, identification: '', owner: 'casa', x: 75, y: 20, ports: [],
  };

  // Bass -> Pedalboard: unambiguous P10 -> P10
  const bassToPedal = findCompatiblePortPairs(bass, pedal, []);
  assert.equal(bassToPedal.length, 1);
  assert.equal(bassToPedal[0].sourcePort.connectorType, 'P10');
  assert.equal(bassToPedal[0].destPort.connectorType, 'P10');

  // Pedalboard -> Amp: unambiguous P10 -> P10 even if clicked Amp then Pedalboard
  const pedalToAmp = findCompatiblePortPairs(pedal, amp, []);
  assert.equal(pedalToAmp.length, 1);
  assert.equal(pedalToAmp[0].sourcePort.connectorType, 'P10');
  assert.equal(pedalToAmp[0].destPort.connectorType, 'P10');

  const ampClickedFirst = findCompatiblePortPairs(amp, pedal, []);
  assert.equal(ampClickedFirst.length, 1);
  assert.equal(ampClickedFirst[0].sourceEq.id, 'p1');
  assert.equal(ampClickedFirst[0].destEq.id, 'a1');

  // Pedalboard -> Mixer: offers direct P10 line input first, then XLR (DI) input
  const pedalToMixer = findCompatiblePortPairs(pedal, mixer, []);
  assert.equal(pedalToMixer.length, 2);
  assert.equal(pedalToMixer[0].sourcePort.connectorType, 'P10');
  assert.equal(pedalToMixer[0].destPort.connectorType, 'P10');
  assert.equal(pedalToMixer[1].destPort.connectorType, 'XLR');

  // Does not duplicate existing ports
  const existingPorts = [{ id: 'custom-1', name: 'Custom Out', direction: 'output' as const, signalType: 'instrument' as const, connectorType: 'P10' }];
  const preserved = ensureEquipmentDefaultPorts({ ...bass, ports: existingPorts });
  assert.equal(preserved.length, 1);
  assert.equal(preserved[0].id, 'custom-1');
});

test('diagnoseIncompatibleEquipments explains why incompatible devices cannot connect', () => {
  const guitar: EquipmentItem = {
    id: 'g1', name: 'Guitarra', category: 'instrumentos', symbol: 'guitar',
    quantity: 1, identification: '', owner: 'artista', x: 30, y: 60, ports: [],
  };
  const bass: EquipmentItem = {
    id: 'b1', name: 'Baixo', category: 'instrumentos', symbol: 'bass',
    quantity: 1, identification: '', owner: 'artista', x: 60, y: 60, ports: [],
  };
  const reason = diagnoseIncompatibleEquipments(guitar, bass, []);
  assert.match(reason, /saída|entrada/i);
});

test('validateConnectionEdit validates P10 chains and rejects invalid ports, directions, or power->audio', () => {
  const guitar: EquipmentItem = {
    id: 'g1', name: 'Guitarra', category: 'instrumentos', symbol: 'guitar',
    quantity: 1, identification: '', owner: 'artista', x: 20, y: 60,
    ports: [{ id: 'g-out', name: 'Saída P10', direction: 'output', signalType: 'instrument', connectorType: 'P10' }],
  };
  const pedal: EquipmentItem = {
    id: 'p1', name: 'Pedaleira', category: 'pedais', symbol: 'pedalboard',
    quantity: 1, identification: '', owner: 'artista', x: 40, y: 60,
    ports: [
      { id: 'p-in', name: 'Entrada P10', direction: 'input', signalType: 'instrument', connectorType: 'P10' },
      { id: 'p-out', name: 'Saída P10', direction: 'output', signalType: 'line', connectorType: 'P10' },
    ],
  };
  const mixer: EquipmentItem = {
    id: 'm1', name: 'Mesa de Som', category: 'pa', symbol: 'mixer',
    quantity: 1, identification: '', owner: 'casa', x: 70, y: 20,
    ports: [
      { id: 'm-line', name: 'Line In P10', direction: 'input', signalType: 'line', connectorType: 'P10' },
      { id: 'm-xlr', name: 'Ch XLR', direction: 'input', signalType: 'mic', connectorType: 'XLR' },
    ],
  };
  const power: EquipmentItem = {
    id: 'pwr1', name: 'Régua AC', category: 'energia', symbol: 'power',
    quantity: 1, identification: '', owner: 'casa', x: 10, y: 20,
    ports: [{ id: 'ac-out', name: 'Tomada', direction: 'output', signalType: 'power', connectorType: 'Tomada 2P+T' }],
  };

  // Valid Guitar P10 out -> Pedal P10 in
  const ok1 = validateConnectionEdit(guitar, guitar.ports[0], pedal, pedal.ports[0]);
  assert.equal(ok1.valid, true);

  // Valid Pedal P10 out -> Mixer XLR (DI)
  const ok2 = validateConnectionEdit(pedal, pedal.ports[1], mixer, mixer.ports[1]);
  assert.equal(ok2.valid, true);

  // Reject same equipment
  const sameEq = validateConnectionEdit(pedal, pedal.ports[1], pedal, pedal.ports[0]);
  assert.equal(sameEq.valid, false);
  assert.match(sameEq.reason, /mesmo equipamento/i);

  // Reject input on source
  const wrongSrc = validateConnectionEdit(pedal, pedal.ports[0], mixer, mixer.ports[0]);
  assert.equal(wrongSrc.valid, false);
  assert.match(wrongSrc.reason, /ENTRADA/i);

  // Reject output on destination
  const wrongDst = validateConnectionEdit(guitar, guitar.ports[0], pedal, pedal.ports[1]);
  assert.equal(wrongDst.valid, false);
  assert.match(wrongDst.reason, /SAÍDA/i);

  // Reject power -> audio
  const pwrToMix = validateConnectionEdit(power, power.ports[0], mixer, mixer.ports[0]);
  assert.equal(pwrToMix.valid, false);
  assert.match(pwrToMix.reason, /energia/i);
});

test('validateConnectionEdit validates edited ConnectionItem.signalType, category, and cableType jointly', () => {
  const mic: EquipmentItem = {
    id: 'm1', name: 'Microfone', category: 'microfones', symbol: 'microphone',
    quantity: 1, identification: '', owner: 'artista', x: 30, y: 60,
    ports: [{ id: 'm-out', name: 'XLR Out', direction: 'output', signalType: 'mic', connectorType: 'XLR' }],
  };
  const mixer: EquipmentItem = {
    id: 'mx1', name: 'Mesa de Som', category: 'pa', symbol: 'mixer',
    quantity: 1, identification: '', owner: 'casa', x: 70, y: 20,
    ports: [
      { id: 'mx-in', name: 'Ch 1 XLR', direction: 'input', signalType: 'mic', connectorType: 'XLR' },
      { id: 'mx-line', name: 'Line In P10', direction: 'input', signalType: 'line', connectorType: 'P10' },
    ],
  };
  const powerStrip: EquipmentItem = {
    id: 'pwr1', name: 'Régua AC', category: 'energia', symbol: 'power',
    quantity: 1, identification: '', owner: 'artista', x: 10, y: 20,
    ports: [{ id: 'p-out', name: 'Tomada 1', direction: 'output', signalType: 'power', connectorType: 'Tomada 2P+T' }],
  };
  const laptop: EquipmentItem = {
    id: 'lap1', name: 'Laptop', category: 'computadores', symbol: 'laptop',
    quantity: 1, identification: '', owner: 'artista', x: 20, y: 40,
    ports: [
      { id: 'l-pwr', name: 'Fonte AC', direction: 'input', signalType: 'power', connectorType: 'Tomada 2P+T' },
      { id: 'l-usb', name: 'USB Host', direction: 'input', signalType: 'usb', connectorType: 'USB-C' },
    ],
  };

  // Legitimate related audio signals (audio, mic, instrument, line) remain compatible
  for (const sig of ['audio', 'mic', 'instrument', 'line'] as const) {
    const res = validateConnectionEdit(mic, mic.ports[0], mixer, mixer.ports[0], {
      signalType: sig,
      category: sig === 'mic' ? 'mic' : 'audio',
      cableType: 'Cabo XLR - XLR balanceado',
    });
    assert.equal(res.valid, true, `Expected audio-family signal "${sig}" to remain valid`);
    assert.equal(res.compatibility.status, 'compatible');
    assert.equal(res.compatibility.suggestedSignalType, sig);
  }

  // Block saving signalType: 'power' on audio ports
  const audioAsPower = validateConnectionEdit(mic, mic.ports[0], mixer, mixer.ports[0], {
    signalType: 'power',
    category: 'energia',
  });
  assert.equal(audioAsPower.valid, false);
  assert.match(audioAsPower.reason, /energia|ac/i);

  // Block saving category: 'energia' on audio ports even if signalType is audio
  const categoryPowerOnAudio = validateConnectionEdit(mic, mic.ports[0], mixer, mixer.ports[0], {
    signalType: 'audio',
    category: 'energia',
  });
  assert.equal(categoryPowerOnAudio.valid, false);
  assert.match(categoryPowerOnAudio.reason, /energia/i);

  // Block saving audio signalType on power ports
  const powerAsAudio = validateConnectionEdit(powerStrip, powerStrip.ports[0], laptop, laptop.ports[0], {
    signalType: 'audio',
    category: 'audio',
  });
  assert.equal(powerAsAudio.valid, false);
  assert.match(powerAsAudio.reason, /energia/i);

  // Block saving incompatible usb / midi / video signalType on analog XLR ports
  for (const badSig of ['usb', 'midi', 'video'] as const) {
    const res = validateConnectionEdit(mic, mic.ports[0], mixer, mixer.ports[0], {
      signalType: badSig,
    });
    assert.equal(res.valid, false, `Expected "${badSig}" on analog XLR ports to be blocked`);
  }

  // Block explicit USB cableType on analog XLR ports or audio cable on power ports
  const usbCableOnXlr = validateConnectionEdit(mic, mic.ports[0], mixer, mixer.ports[0], {
    signalType: 'mic',
    cableType: 'Cabo USB-C',
  });
  assert.equal(usbCableOnXlr.valid, false);

  const xlrCableOnPower = validateConnectionEdit(powerStrip, powerStrip.ports[0], laptop, laptop.ports[0], {
    signalType: 'power',
    category: 'energia',
    cableType: 'Cabo XLR balanceado',
  });
  assert.equal(xlrCableOnPower.valid, false);
});

test('validateConnectionEdit respects bidirectional ports, blocks input->input & output->output, and preserves unconfirmed legacy connections', () => {
  const genericBox: EquipmentItem = {
    id: 'g1', name: 'Patch / Caixa Genérica', category: 'audio',
    quantity: 1, identification: '', owner: 'artista', x: 30, y: 50,
    ports: [
      { id: 'io-1', name: 'Ponto Bidirecional', direction: 'bidirectional', signalType: 'audio', connectorType: 'P10' },
      { id: 'in-1', name: 'Entrada P10', direction: 'input', signalType: 'line', connectorType: 'P10' },
      { id: 'out-1', name: 'Saída P10', direction: 'output', signalType: 'line', connectorType: 'P10' },
      { id: 'unspec-1', name: 'Ponto Aux', direction: 'output', signalType: 'nao_especificado', connectorType: 'Não especificado' },
    ],
  };
  const mixer: EquipmentItem = {
    id: 'mx2', name: 'Mesa', category: 'pa',
    quantity: 1, identification: '', owner: 'casa', x: 70, y: 50,
    ports: [
      { id: 'mx-io', name: 'Insert I/O', direction: 'bidirectional', signalType: 'line', connectorType: 'P10' },
      { id: 'mx-in', name: 'Line In', direction: 'input', signalType: 'line', connectorType: 'P10' },
      { id: 'mx-out', name: 'Aux Out', direction: 'output', signalType: 'line', connectorType: 'P10' },
      { id: 'mx-unspec', name: 'Entrada Legada', direction: 'input', signalType: 'nao_especificado', connectorType: 'Não especificado' },
    ],
  };

  // Bidirectional port valid on source and destination
  const bidirRes = validateConnectionEdit(genericBox, genericBox.ports[0], mixer, mixer.ports[0], {
    signalType: 'line',
    category: 'audio',
  });
  assert.equal(bidirRes.valid, true);
  assert.equal(bidirRes.compatibility.status, 'compatible');

  // Block input -> input
  const inToIn = validateConnectionEdit(genericBox, genericBox.ports[1], mixer, mixer.ports[1]);
  assert.equal(inToIn.valid, false);
  assert.match(inToIn.reason, /ENTRADA/i);

  // Block output -> output
  const outToOut = validateConnectionEdit(genericBox, genericBox.ports[2], mixer, mixer.ports[2]);
  assert.equal(outToOut.valid, false);
  assert.match(outToOut.reason, /SAÍDA/i);

  // Unspecified connector/signal returns unconfirmed (never fake compatible) and allows manual preservation
  const unspecPortRes = validateConnectionEdit(genericBox, genericBox.ports[3], mixer, mixer.ports[3], {
    signalType: 'audio',
    category: 'audio',
  });
  assert.equal(unspecPortRes.valid, true);
  assert.equal(unspecPortRes.compatibility.status, 'unconfirmed');
  assert.match(unspecPortRes.reason, /não confirmada/i);

  // Specified ports with signalType 'nao_especificado' also return unconfirmed explaining what is missing
  const unspecSignalRes = validateConnectionEdit(genericBox, genericBox.ports[2], mixer, mixer.ports[1], {
    signalType: 'nao_especificado',
  });
  assert.equal(unspecSignalRes.valid, true);
  assert.equal(unspecSignalRes.compatibility.status, 'unconfirmed');
  assert.match(unspecSignalRes.reason, /tipo de sinal/i);
});

test('tailored equipment port generation matches real hardware (drums, stands, passive guitars, powered gear)', () => {
  // Acoustic drums default to 0 ports unless microphoned
  const drums: EquipmentItem = {
    id: 'd1', name: 'Bateria Acústica', category: 'instrumentos', symbol: 'drums',
    quantity: 1, identification: '', owner: 'artista', x: 50, y: 30, ports: [],
  };
  assert.equal(ensureEquipmentDefaultPorts(drums).length, 0);

  const micdDrums = ensureEquipmentDefaultPorts(drums, { drumMicCount: 4 });
  assert.equal(micdDrums.length, 4);
  assert.deepEqual(
    micdDrums.map(p => p.name),
    ['Mic 1', 'Mic 2', 'Mic 3', 'Mic 4']
  );
  assert.ok(micdDrums.every(p => p.direction === 'output' && p.signalType === 'mic' && p.connectorType === 'XLR'));

  // Stands / props / generic items get 0 ports (no indiscriminate Ponto 1)
  const stand: EquipmentItem = {
    id: 'st1', name: 'Pedestal Girafa', category: 'suportes', symbol: 'stand',
    quantity: 1, identification: '', owner: 'casa', x: 30, y: 60, ports: [],
  };
  assert.equal(ensureEquipmentDefaultPorts(stand).length, 0);

  const generic: EquipmentItem = {
    id: 'gen1', name: 'Tapete de Palco', category: 'cenario', symbol: 'generic',
    quantity: 1, identification: '', owner: 'casa', x: 50, y: 50, ports: [],
  };
  assert.equal(ensureEquipmentDefaultPorts(generic).length, 0);

  // Passive guitar/bass have P10 output only (no AC power)
  const guitar: EquipmentItem = {
    id: 'g1', name: 'Guitarra', category: 'instrumentos', symbol: 'guitar',
    quantity: 1, identification: '', owner: 'artista', x: 30, y: 70, ports: [],
  };
  const guitarPorts = ensureEquipmentDefaultPorts(guitar);
  assert.equal(guitarPorts.length, 1);
  assert.equal(guitarPorts[0].connectorType, 'P10');
  assert.equal(guitarPorts[0].direction, 'output');

  // Powered items (pedalboard/amp/keyboard/laptop/monitor) include AC power input while P10 chain remains unambiguous
  const pedal: EquipmentItem = {
    id: 'p1', name: 'Pedaleira', category: 'pedais', symbol: 'pedalboard',
    quantity: 1, identification: '', owner: 'artista', x: 40, y: 70, ports: [],
  };
  const pedalPorts = ensureEquipmentDefaultPorts(pedal);
  assert.ok(pedalPorts.some(p => p.signalType === 'power' && p.direction === 'input'));
  assert.ok(pedalPorts.some(p => p.connectorType === 'P10' && p.direction === 'input'));
  assert.ok(pedalPorts.some(p => p.connectorType === 'P10' && p.direction === 'output'));

  const guitarToPedal = findCompatiblePortPairs(guitar, pedal, []);
  assert.equal(guitarToPedal.length, 1);
  assert.equal(guitarToPedal[0].sourcePort.connectorType, 'P10');
  assert.equal(guitarToPedal[0].destPort.connectorType, 'P10');
});

test('getDefaultStageLabels provides editable custom labels for custom stage type', () => {
  const customLabels = getDefaultStageLabels('custom');
  assert.equal(customLabels.length, 2);
  assert.ok(customLabels.every(l => l.role === 'custom'));
});

test('passive vs powered default inference and syncEquipmentPowerPorts preserve audio ports and warn on active disconnect', () => {
  assert.equal(inferDefaultRequiresPower('guitar'), false);
  assert.equal(inferDefaultRequiresPower('bass'), false);
  assert.equal(inferDefaultRequiresPower('microphone'), false);
  assert.equal(inferDefaultRequiresPower('stand'), false);
  assert.equal(inferDefaultRequiresPower('di'), false);
  assert.equal(inferDefaultRequiresPower('drums'), false);

  for (const sym of ['amp', 'pedalboard', 'keyboard', 'laptop', 'pad', 'interface', 'monitor', 'mixer', 'pa'] as const) {
    assert.equal(inferDefaultRequiresPower(sym), true, `Expected ${sym} to require power by default`);
  }

  const pedal: EquipmentItem = {
    id: 'ped-1',
    name: 'Pedaleira',
    category: 'pedais',
    symbol: 'pedalboard',
    quantity: 1,
    identification: '',
    owner: 'artista',
    x: 40,
    y: 60,
    ports: [],
  };
  pedal.ports = ensureEquipmentDefaultPorts(pedal);
  const initialAudioCount = pedal.ports.filter(p => p.signalType !== 'power').length;
  assert.equal(pedal.ports.filter(p => p.signalType === 'power').length, 1);

  // Increase to 2 AC ports
  const doubled = syncEquipmentPowerPorts(pedal, true, 2, []);
  assert.equal(doubled.affectedConnections.length, 0);
  assert.equal(doubled.equipment.powerCount, 2);
  assert.equal(doubled.equipment.ports.filter(p => p.signalType === 'power').length, 2);
  assert.equal(doubled.equipment.ports.filter(p => p.signalType !== 'power').length, initialAudioCount);

  const pwr2Id = doubled.equipment.ports.find(p => p.name === 'Alimentação AC 2')!.id;
  const activeConns: ConnectionItem[] = [
    {
      id: 'c-pwr-2',
      sourceEquipmentId: 'tom-a',
      sourcePortId: 'sock-1',
      destEquipmentId: 'ped-1',
      destPortId: pwr2Id,
      signalType: 'power',
      category: 'energia',
      cableType: 'Cabo de força AC',
    },
  ];

  // Shrinking back to 1 reports affectedConnections for user confirmation
  const shrunk = syncEquipmentPowerPorts(doubled.equipment, true, 1, activeConns);
  assert.equal(shrunk.affectedConnections.length, 1);
  assert.equal(shrunk.affectedConnections[0].id, 'c-pwr-2');
  assert.equal(shrunk.equipment.ports.filter(p => p.signalType !== 'power').length, initialAudioCount);
});

test('dynamic acoustic drum A/B configuration manages mics and AC power independently and reports affected connections', () => {
  const drums: EquipmentItem = {
    id: 'dr-1',
    name: 'Bateria Acústica',
    category: 'instrumentos',
    symbol: 'drums',
    quantity: 1,
    identification: '',
    owner: 'artista',
    x: 50,
    y: 25,
    ports: [{ id: 'custom-trig', name: 'Trigger In', direction: 'input', signalType: 'audio', connectorType: 'P10' }],
  };

  const initialCfg = getEffectiveDrumConfig(drums);
  assert.equal(initialCfg.needsPower, false);
  assert.equal(initialCfg.isMicd, false);

  // Enable 4 mics and 1 AC power feed
  const mikedAndPowered = syncDrumDynamicPorts(drums, {
    needsPower: true,
    powerCount: 1,
    isMicd: true,
    micCount: 4,
  });
  assert.equal(mikedAndPowered.equipment.ports.filter(p => p.signalType === 'mic').length, 4);
  assert.equal(mikedAndPowered.equipment.ports.filter(p => p.signalType === 'power').length, 1);
  assert.ok(mikedAndPowered.equipment.ports.some(p => p.id === 'custom-trig'), 'Should preserve custom non-mic/non-power port');

  const mic4Id = mikedAndPowered.equipment.ports.find(p => p.name === 'Mic 4')!.id;
  const drumConns: ConnectionItem[] = [
    {
      id: 'c-mic4',
      sourceEquipmentId: 'dr-1',
      sourcePortId: mic4Id,
      destEquipmentId: 'mixer-1',
      destPortId: 'ch4',
      signalType: 'mic',
      cableType: 'XLR',
    },
  ];

  // Reduce from 4 mics to 2 mics -> warns about c-mic4
  const reduced = syncDrumDynamicPorts(
    mikedAndPowered.equipment,
    { needsPower: true, powerCount: 1, isMicd: true, micCount: 2 },
    drumConns
  );
  assert.equal(reduced.affectedConnections.length, 1);
  assert.equal(reduced.affectedConnections[0].id, 'c-mic4');
  assert.equal(reduced.equipment.ports.filter(p => p.signalType === 'mic').length, 2);
  assert.equal(reduced.equipment.ports.filter(p => p.signalType === 'power').length, 1);
});

test('stage power distribution supports unlimited outlets with independent socket counts and blocks double-booking', () => {
  const existing: EquipmentItem[] = [
    createPowerOutletEquipment({ id: 't-a', name: 'Tomada A', socketsCount: 4, existingEquipments: [] }),
    createPowerOutletEquipment({ id: 't-b', name: 'Tomada B', socketsCount: 2, existingEquipments: [] }),
  ];
  assert.equal(suggestNextPowerOutletName(existing), 'Tomada C');

  const outletC = createPowerOutletEquipment({
    id: 't-c',
    socketsCount: 3,
    existingEquipments: existing,
  });
  assert.equal(outletC.name, 'Tomada C');
  assert.equal(outletC.powerSocketsCount, 3);
  assert.equal(outletC.ports.length, 3);

  const amp: EquipmentItem = {
    id: 'amp-1', name: 'Amp 1', category: 'amplificadores', symbol: 'amp',
    quantity: 1, identification: '', owner: 'casa', x: 30, y: 30,
    ports: ensureEquipmentDefaultPorts({ id: 'amp-1', name: 'Amp 1', category: 'amplificadores', symbol: 'amp', quantity: 1, identification: '', owner: 'casa', x: 30, y: 30, ports: [] }),
  };
  const pedal: EquipmentItem = {
    id: 'ped-1', name: 'Pedal 1', category: 'pedais', symbol: 'pedalboard',
    quantity: 1, identification: '', owner: 'artista', x: 40, y: 50,
    ports: ensureEquipmentDefaultPorts({ id: 'ped-1', name: 'Pedal 1', category: 'pedais', symbol: 'pedalboard', quantity: 1, identification: '', owner: 'artista', x: 40, y: 50, ports: [] }),
  };

  const outletB = existing[1]; // 2 sockets
  const ampPowerPort = amp.ports.find(p => p.signalType === 'power')!;
  const pedalPowerPort = pedal.ports.find(p => p.signalType === 'power')!;

  const conns: ConnectionItem[] = [
    {
      id: 'pwr-c1',
      label: 'Tomada B → Amp 1',
      sourceEquipmentId: outletB.id,
      sourcePortId: outletB.ports[0].id,
      destEquipmentId: amp.id,
      destPortId: ampPowerPort.id,
      signalType: 'power',
      category: 'energia',
      cableType: 'Cabo AC',
    },
    {
      id: 'pwr-c2',
      label: 'Tomada B → Pedal 1',
      sourceEquipmentId: outletB.id,
      sourcePortId: outletB.ports[1].id,
      destEquipmentId: pedal.id,
      destPortId: pedalPowerPort.id,
      signalType: 'power',
      category: 'energia',
      cableType: 'Cabo AC',
    },
  ];

  const usageB = getPowerSocketUsage(outletB, conns);
  assert.equal(usageB.total, 2);
  assert.equal(usageB.occupiedCount, 2);
  assert.equal(usageB.availableCount, 0);

  // Connecting a 3rd device to full Tomada B must fail and explain why
  const keys: EquipmentItem = {
    id: 'keys-1', name: 'Teclado', category: 'teclados', symbol: 'keyboard',
    quantity: 1, identification: '', owner: 'artista', x: 60, y: 50,
    ports: ensureEquipmentDefaultPorts({ id: 'keys-1', name: 'Teclado', category: 'teclados', symbol: 'keyboard', quantity: 1, identification: '', owner: 'artista', x: 60, y: 50, ports: [] }),
  };
  assert.equal(findCompatiblePortPairs(outletB, keys, conns).length, 0);
  const diag = diagnoseIncompatibleEquipments(outletB, keys, conns);
  assert.match(diag, /2\/2.*ocupad/i);

  // Double-booking socket 1 in validateConnectionEdit must be blocked unless editing that same connection
  const keysPowerPort = keys.ports.find(p => p.signalType === 'power')!;
  const blocked = validateConnectionEdit(outletB, outletB.ports[0], keys, keysPowerPort, {
    signalType: 'power',
    category: 'energia',
    existingConnections: conns,
  });
  assert.equal(blocked.valid, false);
  assert.match(blocked.reason, /ocupada/i);

  const selfEdit = validateConnectionEdit(outletB, outletB.ports[0], amp, ampPowerPort, {
    signalType: 'power',
    category: 'energia',
    existingConnections: conns,
    editingConnectionId: 'pwr-c1',
  });
  assert.equal(selfEdit.valid, true);

  // Expanding Tomada B from 2 -> 4 preserves existing 2 sockets and frees 2 new ones
  const expandedB = syncPowerOutletSockets(outletB, 4, conns);
  assert.equal(expandedB.affectedConnections.length, 0);
  assert.equal(expandedB.equipment.ports.length, 4);
  assert.equal(findCompatiblePortPairs(expandedB.equipment, keys, conns).length, 2);

  // Shrinking Tomada B from 2 -> 1 flags pwr-c2
  const shrunkB = syncPowerOutletSockets(outletB, 1, conns);
  assert.equal(shrunkB.affectedConnections.length, 1);
  assert.equal(shrunkB.affectedConnections[0].id, 'pwr-c2');
});

test('smart border anchoring chooses nearest border side decoupled from logical port IDs and respects manual waypoints', () => {
  const leftEq: EquipmentItem = {
    id: 'eq-left', name: 'Guitarra', category: 'instrumentos', symbol: 'guitar',
    quantity: 1, identification: '', owner: 'artista', x: 20, y: 50, ports: [],
  };
  const rightEq: EquipmentItem = {
    id: 'eq-right', name: 'Pedaleira', category: 'pedais', symbol: 'pedalboard',
    quantity: 1, identification: '', owner: 'artista', x: 60, y: 50, ports: [],
  };
  const topEq: EquipmentItem = {
    id: 'eq-top', name: 'Amp', category: 'amplificadores', symbol: 'amp',
    quantity: 1, identification: '', owner: 'casa', x: 60, y: 20, ports: [],
  };

  assert.equal(chooseSmartBorderSide(leftEq, { x: rightEq.x, y: rightEq.y }), 'right');
  assert.equal(chooseSmartBorderSide(rightEq, { x: leftEq.x, y: leftEq.y }), 'left');
  assert.equal(chooseSmartBorderSide(rightEq, { x: topEq.x, y: topEq.y }), 'top');
  assert.equal(chooseSmartBorderSide(topEq, { x: rightEq.x, y: rightEq.y }), 'bottom');

  const horizAnchors = getSmartConnectionAnchors(leftEq, rightEq);
  assert.equal(horizAnchors.source.side, 'right');
  assert.equal(horizAnchors.dest.side, 'left');
  assert.ok(horizAnchors.source.point.x > leftEq.x);
  assert.ok(horizAnchors.dest.point.x < rightEq.x);

  // Manual route anchors follow first and last manual waypoints
  const manualAnchors = getSmartConnectionAnchors(leftEq, rightEq, {
    routeMode: 'manual',
    waypoints: [
      { x: 20, y: 20 },
      { x: 60, y: 20 },
    ],
  });
  assert.equal(manualAnchors.source.side, 'top');
  assert.equal(manualAnchors.dest.side, 'top');

  // Auto route anchors must also follow first and last computed waypoints (not override back to facing front)
  const autoAnchors = getSmartConnectionAnchors(leftEq, rightEq, {
    routeMode: 'auto',
    waypoints: [
      { x: 20, y: 12 },
      { x: 60, y: 12 },
    ],
  });
  assert.equal(autoAnchors.source.side, 'top');
  assert.equal(autoAnchors.dest.side, 'top');

  // Resized wide equipment picks top/bottom outside horizontal face strip cleanly
  const wideConsole: EquipmentItem = {
    id: 'eq-wide',
    name: 'Mesa Grande',
    category: 'pa',
    symbol: 'mixer',
    quantity: 1,
    identification: '',
    owner: 'casa',
    x: 50,
    y: 50,
    widthPct: 30,
    heightPct: 8,
    ports: [],
  };
  assert.equal(chooseSmartBorderSide(wideConsole, { x: 62, y: 42 }), 'top');
  assert.equal(chooseSmartBorderSide(wideConsole, { x: 70, y: 50 }), 'right');
});

test('default demo rider connections remain unbroken and valid with power ports and outlets', () => {
  const warnings = collectRiderWarnings(defaultDemoRider);
  const brokenWarnings = warnings.filter(w => w.connectionId && isConnectionBroken(
    defaultDemoRider.connections.find(c => c.id === w.connectionId)!,
    defaultDemoRider.equipments
  ));
  assert.equal(brokenWarnings.length, 0);
  for (const conn of defaultDemoRider.connections) {
    const srcEq = defaultDemoRider.equipments.find(e => e.id === conn.sourceEquipmentId);
    const dstEq = defaultDemoRider.equipments.find(e => e.id === conn.destEquipmentId);
    const srcPort = srcEq?.ports.find(p => p.id === conn.sourcePortId);
    const dstPort = dstEq?.ports.find(p => p.id === conn.destPortId);
    const v = validateConnectionEdit(srcEq, srcPort, dstEq, dstPort, {
      signalType: conn.signalType,
      category: conn.category,
      cableType: conn.cableType,
      existingConnections: defaultDemoRider.connections,
      editingConnectionId: conn.id,
    });
    assert.equal(v.valid, true, `Demo connection ${conn.id} failed validation: ${v.reason}`);
  }
});





test('detailed drum kit configuration survives effective-config normalization and port synchronization', () => {
  const drums: EquipmentItem = {
    id: 'dr-detailed',
    name: 'Bateria configurada',
    category: 'instrumentos',
    symbol: 'drums',
    quantity: 1,
    identification: '',
    owner: 'artista',
    x: 50,
    y: 25,
    ports: [],
    drumConfig: {
      needsPower: true,
      powerCount: 2,
      isMicd: true,
      micCount: 6,
      detailedConfig: {
        kitType: 'electronic',
        kickPedal: 'double',
        components: [
          { id: 'kick-1', type: 'kick', name: 'Bumbo eletrônico', size: '20' },
          { id: 'snare-1', type: 'snare', name: 'Caixa mesh', size: '14' },
          { id: 'hat-1', type: 'cymbal', name: 'Hi-hat', subtype: 'hihat', size: '14' },
        ],
      },
    },
  };
  const effective = getEffectiveDrumConfig(drums);
  assert.equal(effective.detailedConfig?.kitType, 'electronic');
  assert.equal(effective.detailedConfig?.kickPedal, 'double');
  assert.deepEqual(effective.detailedConfig?.components.map(item => item.id), ['kick-1', 'snare-1', 'hat-1']);

  const synchronized = syncDrumDynamicPorts(drums, effective);
  assert.equal(synchronized.equipment.drumConfig?.detailedConfig?.kitType, 'electronic');
  assert.equal(synchronized.equipment.drumConfig?.detailedConfig?.components[2].subtype, 'hihat');
  assert.equal(synchronized.equipment.ports.filter(port => port.signalType === 'mic').length, 6);
  assert.equal(synchronized.equipment.ports.filter(port => port.signalType === 'power').length, 2);
});
