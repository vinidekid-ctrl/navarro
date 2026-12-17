import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LANGUAGE_OPTIONS,
  THEME_OPTIONS,
  TRANSLATIONS,
  type LanguageCode,
} from '../i18n/translations.ts';
import {
  buildFolderPdfBundle,
  buildWorkspacePdfBundle,
  sanitizePdfFileName,
} from './pdfExport.ts';
import { SEED_WORKSPACE } from '../data/seedWorkspace.ts';

test('supports 5 languages including Portuguese with 5 fox theory tips each', () => {
  assert.equal(LANGUAGE_OPTIONS.length, 5);
  assert.ok(LANGUAGE_OPTIONS.some((l) => l.code === 'pt'));

  for (const opt of LANGUAGE_OPTIONS) {
    const bundle = TRANSLATIONS[opt.code as LanguageCode];
    assert.ok(bundle, `Missing translation bundle for ${opt.code}`);
    assert.ok(bundle.nav.identifier.length > 0);
    assert.ok(bundle.nav.circle.length > 0);
    assert.ok(bundle.controls.darkMode.length > 0);
    assert.ok(bundle.controls.exportPdf.length > 0);
    assert.equal(bundle.fox.tips.length, 5);
    for (const tip of bundle.fox.tips) {
      assert.ok(tip.title.length > 3);
      assert.ok(tip.body.length > 10);
      assert.ok(tip.exampleMidi.length >= 3);
    }
  }
});

test('supports all 4 theme presets (cozy, serious, digital, analog) across all 5 languages', () => {
  const ids = THEME_OPTIONS.map((t) => t.id);
  assert.deepEqual(ids, ['cozy', 'serious', 'digital', 'analog']);
  for (const theme of THEME_OPTIONS) {
    for (const opt of LANGUAGE_OPTIONS) {
      assert.ok(theme.labels[opt.code].length > 0);
    }
  }
});

test('sanitizePdfFileName normalizes accents and special characters', () => {
  assert.equal(
    sanitizePdfFileName('CifraLab — Ideias Acústicas (Violão)'),
    'cifralab-ideias-acusticas-violao.pdf'
  );
  assert.equal(sanitizePdfFileName('   '), 'cifralab-export.pdf');
});

test('buildFolderPdfBundle scopes chords and tablatures strictly to selected folder', () => {
  const targetFolder = SEED_WORKSPACE.folders[0];
  const expectedChords = SEED_WORKSPACE.chords.filter((c) => c.folderId === targetFolder.id);
  const expectedTabs = SEED_WORKSPACE.tablatures.filter((t) => t.folderId === targetFolder.id);

  const bundle = buildFolderPdfBundle(
    targetFolder,
    SEED_WORKSPACE.chords,
    SEED_WORKSPACE.tablatures,
    'pt'
  );
  assert.ok(bundle.fileName.endsWith('.pdf'));
  assert.ok(bundle.heading.includes(targetFolder.name));
  assert.equal(bundle.chords.length, expectedChords.length);
  assert.equal(bundle.tablatures.length, expectedTabs.length);
  assert.ok(bundle.tablatures.every((t) => t.folderId === targetFolder.id));
});

test('buildWorkspacePdfBundle includes all project chords and tablatures', () => {
  const bundle = buildWorkspacePdfBundle(
    SEED_WORKSPACE.folders,
    SEED_WORKSPACE.chords,
    SEED_WORKSPACE.tablatures,
    'en'
  );
  assert.equal(bundle.chords.length, SEED_WORKSPACE.chords.length);
  assert.equal(bundle.tablatures.length, SEED_WORKSPACE.tablatures.length);
  assert.equal(bundle.heading, TRANSLATIONS.en.pdf.workspaceTitle);
});
