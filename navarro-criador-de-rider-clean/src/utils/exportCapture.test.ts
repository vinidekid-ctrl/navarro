import test from 'node:test';
import assert from 'node:assert/strict';
import { blendHexWithWhite, normalizeCssValueColors } from './exportCapture';

test('blendHexWithWhite blends valid hex colors with white cleanly', () => {
  assert.equal(blendHexWithWhite('#000000', 0), 'rgb(255, 255, 255)');
  assert.equal(blendHexWithWhite('#000000', 1), 'rgb(0, 0, 0)');
  assert.equal(blendHexWithWhite('#2563eb', 0.1), 'rgb(233, 239, 253)');
  assert.equal(blendHexWithWhite('invalid', 0.5), '#ffffff');
});

test('normalizeCssValueColors leaves standard rgb/hex strings untouched', () => {
  const standard = '0px 1px 3px rgba(15, 23, 42, 0.1)';
  assert.equal(normalizeCssValueColors(standard), standard);
  assert.equal(normalizeCssValueColors('#2563eb'), '#2563eb');
});

test('normalizeCssValueColors replaces nested modern color functions in Node fallback cleanly', () => {
  const mixed = '0 0 0 2px color-mix(in srgb, oklch(0.6 0.2 250) 40%, transparent)';
  const result = normalizeCssValueColors(mixed);
  assert.equal(result.includes('color-mix('), false);
  assert.equal(result.includes('oklch('), false);
  assert.equal(result.startsWith('0 0 0 2px '), true);
});
