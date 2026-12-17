import test from 'node:test';
import assert from 'node:assert/strict';
import { identifyChords, suggestNextChords } from './chordIdentifier';
import { CIRCLE_OF_FIFTHS } from './circleOfFifths';
import { getChordLibraryVoicings, searchChordLibrary } from './chordLibrary';
import { GUITAR_TUNINGS, BASS_TUNINGS, fretsToMidi } from './notes';
import { createEmptyTabSteps, exportTabToAscii, getDurationDenominator, getGridStepTicks, tabStepToMidi } from './tablature';

test('identifies standard open C major chord on guitar', () => {
  const guitar = GUITAR_TUNINGS[0];
  // C major: x 3 2 0 1 0
  const midi = fretsToMidi(guitar.openMidi, [-1, 3, 2, 0, 1, 0]);
  const matches = identifyChords(midi);
  assert.ok(matches.length > 0);
  assert.equal(matches[0].symbol, 'C');
  assert.equal(matches[0].qualityNamePt, 'Maior');
});

test('identifies Am7 and slash chord G/B on guitar', () => {
  const guitar = GUITAR_TUNINGS[0];
  // Am7: x 0 2 0 1 0
  const am7Midi = fretsToMidi(guitar.openMidi, [-1, 0, 2, 0, 1, 0]);
  const am7Matches = identifyChords(am7Midi);
  assert.equal(am7Matches[0].symbol, 'Am7');

  // G/B: x 2 0 0 0 3
  const gbMidi = fretsToMidi(guitar.openMidi, [-1, 2, 0, 0, 0, 3]);
  const gbMatches = identifyChords(gbMidi);
  assert.equal(gbMatches[0].symbol, 'G/B');
  assert.equal(gbMatches[0].isSlash, true);
});

test('identifies bass power chord and piano Cmaj9', () => {
  const bass = BASS_TUNINGS[0];
  // E5 on bass: 0 2 2 x
  const e5Midi = fretsToMidi(bass.openMidi, [0, 2, 2, -1]);
  const bassMatches = identifyChords(e5Midi);
  assert.equal(bassMatches[0].symbol, 'E5');

  // Piano Cmaj9: C3 E3 G3 B3 D4 => [48, 52, 55, 59, 62]
  const pianoMatches = identifyChords([48, 52, 55, 59, 62]);
  assert.equal(pianoMatches[0].symbol, 'Cmaj9');
});

test('suggests harmonic next chords from C major and A minor', () => {
  const cMatches = identifyChords([48, 52, 55]);
  const cSuggestions = suggestNextChords(cMatches[0]);
  assert.ok(cSuggestions.some((s) => s.symbol === 'G7'));
  assert.ok(cSuggestions.some((s) => s.symbol === 'Fmaj7'));

  const amMatches = identifyChords([45, 48, 52]);
  const amSuggestions = suggestNextChords(amMatches[0]);
  assert.ok(amSuggestions.some((s) => s.symbol === 'Dm7'));
  assert.ok(amSuggestions.some((s) => s.symbol === 'E7'));
});

test('Circle of Fifths contains 12 keys with 7 diatonic chords each', () => {
  assert.equal(CIRCLE_OF_FIFTHS.length, 12);
  const gKey = CIRCLE_OF_FIFTHS.find((k) => k.id === 'G');
  assert.ok(gKey);
  assert.equal(gKey.minorSymbol, 'Em');
  assert.equal(gKey.diatonicChords.length, 7);
  assert.deepEqual(
    gKey.diatonicChords.map((c) => c.symbol),
    ['G', 'Am', 'Bm', 'C', 'D', 'Em', 'F#dim']
  );
});

test('Chord library returns multiple variations per instrument and searches cleanly', () => {
  const guitarC = getChordLibraryVoicings(0, 'maj', 'guitar');
  assert.ok(guitarC.length >= 3);
  const bassC = getChordLibraryVoicings(0, 'maj', 'bass');
  assert.ok(bassC.length >= 3);
  for (const v of bassC) {
    const pcs = new Set(v.midiNotes.map((m) => m % 12));
    assert.ok(pcs.has(0), `Expected root C in ${v.variationLabel}`);
    assert.ok(pcs.has(4), `Expected major 3rd E in ${v.variationLabel}`);
    assert.ok(pcs.has(7), `Expected 5th G in ${v.variationLabel}`);
  }
  const bassCm = getChordLibraryVoicings(0, 'm7', 'bass');
  assert.ok(bassCm.length >= 3);
  const pianoC = getChordLibraryVoicings(0, 'maj7', 'piano');
  assert.equal(pianoC.length, 4);

  const filtered = searchChordLibrary('Cmaj7', 'guitar', 'maj7');
  assert.ok(filtered.length >= 1);
  assert.ok(filtered.every((v) => v.symbol === 'Cmaj7'));
});

test('Tablature MIDI extraction and ASCII export work accurately', () => {
  const steps = createEmptyTabSteps(6, 4);
  // Top row (index 0) is high e string (MIDI 64), bottom row (index 5) is low E string (MIDI 40)
  steps[0].cells = ['0', '', '', '', '2', '0'];
  const midi = tabStepToMidi(steps[0], GUITAR_TUNINGS[0]);
  assert.deepEqual(midi, [40, 47, 64]);

  const ascii = exportTabToAscii('Teste Riff', 'guitar-standard', 120, steps);
  assert.ok(ascii.includes('Teste Riff'));
  assert.ok(ascii.includes('e |'));
  assert.ok(ascii.includes('E |'));
});


test('tablature duration selector maps stored note lengths to readable denominators', () => {
  assert.equal(getDurationDenominator(64, 16), 1);
  assert.equal(getDurationDenominator(32, 16), 2);
  assert.equal(getDurationDenominator(16, 16), 4);
  assert.equal(getDurationDenominator(8, 16), 8);
  assert.equal(getDurationDenominator(4, 16), 16);
  assert.equal(getDurationDenominator(2, 16), 32);
  assert.equal(getDurationDenominator(1, 16), 64);
  assert.equal(getDurationDenominator(0, 16), 16);
  assert.equal(getGridStepTicks(64), 1);
});
