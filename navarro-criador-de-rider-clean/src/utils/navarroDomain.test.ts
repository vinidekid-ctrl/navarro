import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  isWorkspaceSnapshot,
  migrateCifraLabWorkspace,
  migrateRiderState,
  validateWorkspaceSnapshot,
} from '../../../shared/domain/index.ts';

import { createWorkspaceBackup, parseWorkspaceBackup, serializeWorkspaceBackup } from '../../../shared/domain/backup.ts';
import { IndexedDbWorkspaceStore, NAVARRO_DATABASE_NAME } from '../../../shared/storage/indexedDbWorkspaceStore.ts';

const now = '2026-12-16T10:00:00.000Z';

describe('NAVARRO shared domain contract', () => {
  it('exposes the browser IndexedDB repository without opening it at import time', () => {
    assert.equal(NAVARRO_DATABASE_NAME, 'navarro-workspace');
    assert.equal(typeof IndexedDbWorkspaceStore, 'function');
  });
  it('migrates CifraLab folders into collections, not projects', () => {
    const snapshot = migrateCifraLabWorkspace({
      folders: [{ id: 'folder-a', ownerId: 'local', name: 'Ensaios', createdAtMs: 1, updatedAtMs: 2 }],
      chords: [{ id: 'chord-a', ownerId: 'local', folderId: 'folder-a', name: 'Cmaj7', symbol: 'Cmaj7', frets: [0, 3, 2, 0, 0, 0] }],
      tablatures: [{ id: 'tab-a', ownerId: 'local', folderId: 'folder-a', title: 'Riff', steps: [{ cells: ['0'] }] }],
    }, { now });

    assert.equal(snapshot.collections.length, 1);
    assert.equal(snapshot.projects.length, 0);
    assert.equal(snapshot.materials.length, 2);
    assert.equal(snapshot.links.length, 2);
    assert.equal(snapshot.materials[0].content.legacyFormat, 'cifralab.saved-chord.v1');
    assert.equal(isWorkspaceSnapshot(snapshot), true);
  });

  it('preserves the full RiderState payload as one unassigned rider material', () => {
    const rider = { showDetails: { artistName: 'Maldraguilha', showName: 'Show 2027' }, equipments: [{ id: 'amp-1' }], connections: [] };
    const material = migrateRiderState(rider, { now });

    assert.equal(material.kind, 'rider');
    assert.equal(material.title, 'Show 2027 — Maldraguilha');
    assert.equal(material.content.legacyFormat, 'navarro.rider-state.v1');
    assert.deepEqual(material.content.payload, rider);
  });

  it('accepts a valid empty workspace snapshot', () => {
    const snapshot = migrateCifraLabWorkspace({}, { now });
    assert.deepEqual(validateWorkspaceSnapshot(snapshot), []);
  });

  it('rejects links whose collection or project target does not exist', () => {
    const snapshot = migrateCifraLabWorkspace({}, { now });
    snapshot.links.push({
      id: 'broken-link',
      subjectType: 'material',
      subjectId: 'missing-material',
      relation: 'in_collection',
      targetType: 'collection',
      targetId: 'missing-collection',
      createdAt: now,
    });
    assert.ok(validateWorkspaceSnapshot(snapshot).some((error) => error.includes('referência')));
  });

  it('round-trips a complete backup and verifies attached file integrity', async () => {
    const snapshot = migrateCifraLabWorkspace({}, { now });
    snapshot.assets.push({
      id: 'asset-1',
      fileName: 'rider.txt',
      mimeType: 'text/plain',
      sizeBytes: 5,
      packagePath: 'assets/rider.txt',
      createdAt: now,
    });
    const bytes = new TextEncoder().encode('rider');
    const backup = await createWorkspaceBackup(snapshot, '0.1.0', [{ id: 'asset-1', bytes }], now);
    const restored = await parseWorkspaceBackup(serializeWorkspaceBackup(backup));
    assert.equal(restored.snapshot.assets[0].sha256, backup.files[0].sha256);
    assert.equal(new TextDecoder().decode(restored.files[0].bytes), 'rider');
  });

  it('rejects a backup whose embedded file was modified', async () => {
    const snapshot = migrateCifraLabWorkspace({}, { now });
    snapshot.assets.push({
      id: 'asset-1',
      fileName: 'rider.txt',
      mimeType: 'text/plain',
      sizeBytes: 5,
      packagePath: 'assets/rider.txt',
      createdAt: now,
    });
    const backup = await createWorkspaceBackup(snapshot, '0.1.0', [{ id: 'asset-1', bytes: new TextEncoder().encode('rider') }], now);
    backup.files[0].base64 = btoa('other');
    await assert.rejects(() => parseWorkspaceBackup(serializeWorkspaceBackup(backup)), /integridade/);
  });

  it('rejects unsafe asset paths in a backup manifest', () => {
    const snapshot = migrateCifraLabWorkspace({}, { now });
    snapshot.assets.push({
      id: 'asset-1',
      fileName: 'rider.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 120,
      packagePath: '../outside.pdf',
      createdAt: now,
    });
    assert.ok(validateWorkspaceSnapshot(snapshot).some((error) => error.includes('caminho de pacote')));
  });

  it('rejects unsupported workspace schema versions and duplicate IDs', () => {
    const snapshot = migrateCifraLabWorkspace({}, { now });
    snapshot.schemaVersion = 99 as typeof snapshot.schemaVersion;
    assert.ok(validateWorkspaceSnapshot(snapshot).some((error) => error.includes('Versão de esquema')));
    snapshot.schemaVersion = 1;
    snapshot.materials.push({ ...migrateRiderState({ showDetails: {}, equipments: [] }, { id: 'duplicate', now }), id: 'duplicate' });
    snapshot.materials.push({ ...snapshot.materials[0], id: 'duplicate' });
    assert.ok(validateWorkspaceSnapshot(snapshot).some((error) => error.includes('id duplicado')));
  });

  it('rejects backup files whose byte length differs from stored metadata', async () => {
    const snapshot = migrateCifraLabWorkspace({}, { now });
    snapshot.assets.push({
      id: 'asset-size',
      fileName: 'short.txt',
      mimeType: 'text/plain',
      sizeBytes: 5,
      packagePath: 'assets/short.txt',
      createdAt: now,
    });
    await assert.rejects(
      () => createWorkspaceBackup(snapshot, '0.1.0', [{ id: 'asset-size', bytes: new TextEncoder().encode('bad') }], now),
      /tamanho do arquivo/,
    );
  });

});
