import {
  createWorkspaceBackup,
  parseWorkspaceBackup,
  serializeWorkspaceBackup,
  type ParsedWorkspaceBackup,
} from '../domain/backup';
import {
  isWorkspaceSnapshot,
  migrateCifraLabWorkspace,
  migrateRiderState,
  validateWorkspaceSnapshot,
  type AssetReference,
  type LegacyCifraLabWorkspace,
  type MaterialRecord,
  type WorkspaceSnapshot,
} from '../domain';

export const NAVARRO_DATABASE_NAME = 'navarro-workspace';
export const NAVARRO_DATABASE_VERSION = 1;
export const NAVARRO_WORKSPACE_KEY = 'primary';
export const LEGACY_CIFRALAB_STORAGE_KEY = 'cifralab_workspace_v1';
export const LEGACY_RIDER_STORAGE_KEY = 'tecnica_rider_app_state_v2';
export const PROJECT_RIDER_STORAGE_PREFIX = 'navarro_rider_project_';
export const getProjectRiderStorageKey = (projectId: string): string => `${PROJECT_RIDER_STORAGE_PREFIX}${projectId}`;

interface StoredWorkspaceRecord {
  key: string;
  snapshot: WorkspaceSnapshot;
  savedAt: string;
}

interface StoredAssetRecord {
  id: string;
  blob: Blob;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  sha256?: string;
}

export interface LegacyStorageLike {
  getItem(key: string): string | null;
}

export interface LegacyMigrationResult {
  status: 'imported' | 'no-legacy-data' | 'already-initialized';
  importedMaterials: number;
  importedCollections: number;
  warnings: string[];
}

export interface LegacyMigrationPreview {
  status: 'ready' | 'no-legacy-data' | 'already-initialized';
  snapshot: WorkspaceSnapshot | null;
  warnings: string[];
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Falha ao acessar IndexedDB.'));
  });
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error('Transação IndexedDB falhou.'));
    transaction.onabort = () => reject(transaction.error ?? new Error('Transação IndexedDB foi cancelada.'));
  });
}

export class IndexedDbWorkspaceStore {
  private databasePromise: Promise<IDBDatabase> | null = null;

  constructor(
    private readonly factory: IDBFactory = globalThis.indexedDB,
    private readonly databaseName = NAVARRO_DATABASE_NAME,
  ) {
    if (!factory) throw new Error('IndexedDB não está disponível neste ambiente.');
  }

  private openDatabase(): Promise<IDBDatabase> {
    if (this.databasePromise) return this.databasePromise;
    this.databasePromise = new Promise((resolve, reject) => {
      const request = this.factory.open(this.databaseName, NAVARRO_DATABASE_VERSION);
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains('workspaces')) {
          database.createObjectStore('workspaces', { keyPath: 'key' });
        }
        if (!database.objectStoreNames.contains('assets')) {
          database.createObjectStore('assets', { keyPath: 'id' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        this.databasePromise = null;
        reject(request.error ?? new Error('Não foi possível abrir o armazenamento local.'));
      };
      request.onblocked = () => {
        this.databasePromise = null;
        reject(new Error('O armazenamento está sendo atualizado em outra aba. Feche abas antigas e tente novamente.'));
      };
    });
    return this.databasePromise;
  }

  async load(): Promise<WorkspaceSnapshot | null> {
    const database = await this.openDatabase();
    const transaction = database.transaction('workspaces', 'readonly');
    const request = transaction.objectStore('workspaces').get(NAVARRO_WORKSPACE_KEY) as IDBRequest<StoredWorkspaceRecord | undefined>;
    const record = await requestResult(request);
    await transactionDone(transaction);
    if (!record) return null;
    if (!isWorkspaceSnapshot(record.snapshot)) {
      throw new Error('A Biblioteca local está inconsistente. Os dados originais foram preservados.');
    }
    return record.snapshot;
  }

  async save(snapshot: WorkspaceSnapshot): Promise<void> {
    const errors = validateWorkspaceSnapshot(snapshot);
    if (errors.length) throw new Error(`Biblioteca inválida: ${errors.join(' ')}`);
    const database = await this.openDatabase();
    const transaction = database.transaction('workspaces', 'readwrite');
    transaction.objectStore('workspaces').put({
      key: NAVARRO_WORKSPACE_KEY,
      snapshot,
      savedAt: new Date().toISOString(),
    } satisfies StoredWorkspaceRecord);
    await transactionDone(transaction);
  }

  /**
   * Atomically updates the shared snapshot using the latest value inside the
   * same IndexedDB read/write transaction. This prevents one editor from
   * overwriting records saved concurrently by another editor.
   */
  async updateSnapshot(
    updater: (current: WorkspaceSnapshot | null) => WorkspaceSnapshot,
  ): Promise<WorkspaceSnapshot> {
    const database = await this.openDatabase();
    const transaction = database.transaction('workspaces', 'readwrite');
    const done = transactionDone(transaction);
    const objectStore = transaction.objectStore('workspaces');
    let updated: WorkspaceSnapshot | null = null;
    let updateError: Error | null = null;

    const request = objectStore.get(NAVARRO_WORKSPACE_KEY) as IDBRequest<StoredWorkspaceRecord | undefined>;
    request.onsuccess = () => {
      try {
        const current = request.result?.snapshot ?? null;
        const next = updater(current);
        const errors = validateWorkspaceSnapshot(next);
        if (errors.length) throw new Error(`Biblioteca inválida: ${errors.join(' ')}`);
        updated = next;
        if (next !== current) {
          objectStore.put({
            key: NAVARRO_WORKSPACE_KEY,
            snapshot: next,
            savedAt: new Date().toISOString(),
          } satisfies StoredWorkspaceRecord);
        }
      } catch (cause) {
        updateError = cause instanceof Error ? cause : new Error('Não foi possível atualizar a Biblioteca.');
        transaction.abort();
      }
    };
    request.onerror = () => {
      updateError = request.error ?? new Error('Falha ao ler a Biblioteca para atualização.');
      transaction.abort();
    };

    try {
      await done;
    } catch (cause) {
      throw updateError ?? (cause instanceof Error ? cause : new Error('A atualização da Biblioteca falhou.'));
    }
    if (!updated) throw new Error('A atualização da Biblioteca não retornou dados.');
    return updated;
  }

  async saveAsset(reference: AssetReference, blob: Blob): Promise<void> {
    if (blob.size !== reference.sizeBytes) {
      throw new Error(`O tamanho do arquivo ${reference.fileName} não corresponde aos metadados.`);
    }
    const database = await this.openDatabase();
    const transaction = database.transaction('assets', 'readwrite');
    transaction.objectStore('assets').put({
      id: reference.id,
      blob,
      fileName: reference.fileName,
      mimeType: reference.mimeType,
      sizeBytes: reference.sizeBytes,
      sha256: reference.sha256,
    } satisfies StoredAssetRecord);
    await transactionDone(transaction);
  }

  async loadAsset(id: string): Promise<Blob | null> {
    const database = await this.openDatabase();
    const transaction = database.transaction('assets', 'readonly');
    const request = transaction.objectStore('assets').get(id) as IDBRequest<StoredAssetRecord | undefined>;
    const record = await requestResult(request);
    await transactionDone(transaction);
    return record?.blob ?? null;
  }

  async removeAsset(id: string): Promise<void> {
    const database = await this.openDatabase();
    const transaction = database.transaction('assets', 'readwrite');
    transaction.objectStore('assets').delete(id);
    await transactionDone(transaction);
  }

  async restoreBackup(backup: ParsedWorkspaceBackup): Promise<void> {
    if (!isWorkspaceSnapshot(backup.snapshot)) {
      throw new Error('Não é possível restaurar uma Biblioteca inválida.');
    }
    const references = new Map(backup.snapshot.assets.map((asset) => [asset.id, asset]));
    if (backup.files.length !== references.size || backup.files.some((file) => {
      const reference = references.get(file.id);
      return !reference || file.bytes.byteLength !== reference.sizeBytes;
    })) {
      throw new Error('O backup está incompleto ou contém arquivos incompatíveis.');
    }

    const database = await this.openDatabase();
    const transaction = database.transaction(['workspaces', 'assets'], 'readwrite');
    transaction.objectStore('workspaces').put({
      key: NAVARRO_WORKSPACE_KEY,
      snapshot: backup.snapshot,
      savedAt: new Date().toISOString(),
    } satisfies StoredWorkspaceRecord);

    const assetStore = transaction.objectStore('assets');
    assetStore.clear();
    for (const file of backup.files) {
      const reference = references.get(file.id)!;
      const buffer = new ArrayBuffer(file.bytes.byteLength);
      new Uint8Array(buffer).set(file.bytes);
      assetStore.put({
        id: file.id,
        blob: new Blob([buffer], { type: reference.mimeType }),
        fileName: reference.fileName,
        mimeType: reference.mimeType,
        sizeBytes: reference.sizeBytes,
        sha256: reference.sha256,
      } satisfies StoredAssetRecord);
    }
    await transactionDone(transaction);
  }

  async exportBackup(appVersion: string): Promise<string> {
    const snapshot = await this.load();
    if (!snapshot) throw new Error('Ainda não há uma Biblioteca local para exportar.');
    const files: Array<{ id: string; bytes: Uint8Array }> = [];
    for (const reference of snapshot.assets) {
      const blob = await this.loadAsset(reference.id);
      if (!blob) throw new Error(`O arquivo anexado "${reference.fileName}" não foi encontrado no dispositivo.`);
      files.push({ id: reference.id, bytes: new Uint8Array(await blob.arrayBuffer()) });
    }
    const backup = await createWorkspaceBackup(snapshot, appVersion, files);
    return serializeWorkspaceBackup(backup);
  }

  async importBackup(serialized: string): Promise<void> {
    const backup = await parseWorkspaceBackup(serialized);
    await this.restoreBackup(backup);
  }

  /**
   * Builds a migration preview without writing anything. The caller may inject
   */
  async previewLegacyBrowserStorage(storage?: LegacyStorageLike): Promise<LegacyMigrationPreview> {
    let legacyStorage = storage;
    if (!legacyStorage) {
      try {
        legacyStorage = globalThis.localStorage;
      } catch {
        legacyStorage = undefined;
      }
    }

    const existing = await this.load();
    if (existing) {
      return { status: 'already-initialized', snapshot: existing, warnings: [] };
    }

    const warnings: string[] = [];
    let cifralabData: LegacyCifraLabWorkspace | undefined;
    let riderMaterial: MaterialRecord | undefined;
    let hasLegacyData = false;

    const cifralabRaw = legacyStorage?.getItem(LEGACY_CIFRALAB_STORAGE_KEY);
    if (cifralabRaw) {
      try {
        const parsed: unknown = JSON.parse(cifralabRaw);
        if (parsed && typeof parsed === 'object' &&
          Array.isArray((parsed as LegacyCifraLabWorkspace).folders) &&
          Array.isArray((parsed as LegacyCifraLabWorkspace).chords) &&
          Array.isArray((parsed as LegacyCifraLabWorkspace).tablatures)) {
          cifralabData = parsed as LegacyCifraLabWorkspace;
          hasLegacyData = true;
        } else {
          warnings.push('Os dados do CifraLab não correspondem ao formato esperado; os dados originais foram mantidos.');
        }
      } catch {
        warnings.push('O armazenamento do CifraLab contém JSON inválido; o conteúdo original foi mantido.');
      }
    }

    const riderRaw = legacyStorage?.getItem(LEGACY_RIDER_STORAGE_KEY);
    if (riderRaw) {
      try {
        const parsed: unknown = JSON.parse(riderRaw);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed) &&
          'showDetails' in parsed && 'equipments' in parsed && Array.isArray(parsed.equipments)) {
          riderMaterial = migrateRiderState(parsed as Record<string, unknown>);
          hasLegacyData = true;
        } else {
          warnings.push('O Rider antigo não passou pela verificação estrutural; o conteúdo original foi mantido.');
        }
      } catch {
        warnings.push('O armazenamento do Rider contém JSON inválido; o conteúdo original foi mantido.');
      }
    }

    if (!hasLegacyData) {
      return { status: 'no-legacy-data', snapshot: null, warnings };
    }

    const now = new Date().toISOString();
    const snapshot = migrateCifraLabWorkspace(cifralabData ?? {}, {
      workspaceId: 'navarro-local-workspace',
      now,
    });
    if (riderMaterial) snapshot.materials.push(riderMaterial);
    const errors = validateWorkspaceSnapshot(snapshot);
    if (errors.length) {
      throw new Error(`A prévia da migração foi interrompida sem alterar os dados antigos: ${errors.join(' ')}`);
    }
    return { status: 'ready', snapshot, warnings };
  }

  /** Commits a previously reviewed migration. Legacy values are never deleted. */
  async migrateLegacyBrowserStorage(storage?: LegacyStorageLike): Promise<LegacyMigrationResult> {
    const preview = await this.previewLegacyBrowserStorage(storage);
    if (preview.status === 'already-initialized') {
      return {
        status: 'already-initialized',
        importedMaterials: 0,
        importedCollections: 0,
        warnings: preview.warnings,
      };
    }
    if (preview.status === 'no-legacy-data' || !preview.snapshot) {
      return {
        status: 'no-legacy-data',
        importedMaterials: 0,
        importedCollections: 0,
        warnings: preview.warnings,
      };
    }
    await this.save(preview.snapshot);
    return {
      status: 'imported',
      importedMaterials: preview.snapshot.materials.length,
      importedCollections: preview.snapshot.collections.length,
      warnings: preview.warnings,
    };
  }

  async close(): Promise<void> {
    if (!this.databasePromise) return;
    const database = await this.databasePromise;
    database.close();
    this.databasePromise = null;
  }
}
