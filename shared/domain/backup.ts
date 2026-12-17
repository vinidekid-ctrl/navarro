import {
  NAVARRO_BACKUP_FORMAT,
  NAVARRO_SCHEMA_VERSION,
  isWorkspaceSnapshot,
  type AssetReference,
  type BackupManifest,
  type WorkspaceSnapshot,
} from './index';

export interface BackupFileInput {
  id: string;
  bytes: Uint8Array;
}

export interface BackupFileEntry {
  id: string;
  sha256: string;
  base64: string;
}

export interface WorkspaceBackupPackage {
  manifest: BackupManifest;
  snapshot: WorkspaceSnapshot;
  files: BackupFileEntry[];
}

export interface ParsedWorkspaceBackup {
  manifest: BackupManifest;
  snapshot: WorkspaceSnapshot;
  files: Array<{ id: string; bytes: Uint8Array }>;
}

const toHex = (bytes: Uint8Array): string =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');

async function sha256(bytes: Uint8Array): Promise<string> {
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', buffer);
  return toHex(new Uint8Array(digest));
}

function encodeBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
  }
  return globalThis.btoa(binary);
}

function decodeBase64(value: string): Uint8Array {
  const binary = globalThis.atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

function isAssetReference(value: unknown): value is AssetReference {
  if (!value || typeof value !== 'object') return false;
  const asset = value as Partial<AssetReference>;
  return typeof asset.id === 'string' &&
    typeof asset.packagePath === 'string' &&
    typeof asset.mimeType === 'string' &&
    typeof asset.fileName === 'string' &&
    typeof asset.sizeBytes === 'number';
}

/** Creates one portable, versioned JSON package, embedding binary files as base64. */
export async function createWorkspaceBackup(
  source: WorkspaceSnapshot,
  appVersion: string,
  files: BackupFileInput[] = [],
  createdAt = new Date().toISOString(),
): Promise<WorkspaceBackupPackage> {
  if (!isWorkspaceSnapshot(source)) {
    throw new Error('Não é possível exportar: a Biblioteca contém dados inválidos.');
  }
  if (!appVersion.trim()) throw new Error('A versão do aplicativo é obrigatória.');

  const fileIds = new Set<string>();
  const references = new Map(source.assets.map((asset) => [asset.id, asset]));
  if (references.size !== source.assets.length) throw new Error('Há referências de arquivo duplicadas.');

  const snapshot: WorkspaceSnapshot = {
    ...source,
    assets: source.assets.map((asset) => ({ ...asset })),
  };
  const packageFiles: BackupFileEntry[] = [];

  for (const file of files) {
    if (fileIds.has(file.id)) throw new Error(`Arquivo duplicado no backup: ${file.id}.`);
    fileIds.add(file.id);
    const reference = references.get(file.id);
    if (!reference || !isAssetReference(reference)) {
      throw new Error(`Arquivo sem referência na Biblioteca: ${file.id}.`);
    }
    if (file.bytes.byteLength !== reference.sizeBytes) {
      throw new Error(`O tamanho do arquivo ${reference.fileName} não corresponde aos metadados.`);
    }
    const digest = await sha256(file.bytes);
    const mutableReference = snapshot.assets.find((asset) => asset.id === file.id);
    if (mutableReference) mutableReference.sha256 = digest;
    packageFiles.push({ id: file.id, sha256: digest, base64: encodeBase64(file.bytes) });
  }

  if (fileIds.size !== references.size) {
    throw new Error('O backup precisa incluir todos os arquivos anexados à Biblioteca.');
  }

  const manifest: BackupManifest = {
    format: NAVARRO_BACKUP_FORMAT,
    formatVersion: NAVARRO_SCHEMA_VERSION,
    createdAt,
    appVersion,
    counts: {
      materials: snapshot.materials.length,
      collections: snapshot.collections.length,
      projects: snapshot.projects.length,
      assets: snapshot.assets.length,
    },
    checksumAlgorithm: 'SHA-256',
  };

  return { manifest, snapshot, files: packageFiles };
}

export function serializeWorkspaceBackup(backup: WorkspaceBackupPackage): string {
  return JSON.stringify(backup);
}

/** Parses and verifies the version, entity references, file inventory and SHA-256 checksums. */
export async function parseWorkspaceBackup(serialized: string): Promise<ParsedWorkspaceBackup> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(serialized);
  } catch {
    throw new Error('O arquivo de backup não contém JSON válido.');
  }

  if (!parsed || typeof parsed !== 'object') throw new Error('Formato de backup inválido.');
  const candidate = parsed as Partial<WorkspaceBackupPackage>;
  const manifest = candidate.manifest;
  if (!manifest || manifest.format !== NAVARRO_BACKUP_FORMAT ||
    manifest.formatVersion !== NAVARRO_SCHEMA_VERSION ||
    manifest.checksumAlgorithm !== 'SHA-256') {
    throw new Error('Formato ou versão de backup não suportado.');
  }
  if (!isWorkspaceSnapshot(candidate.snapshot)) {
    throw new Error('O backup contém uma Biblioteca inválida ou incompatível.');
  }
  if (!Array.isArray(candidate.files)) throw new Error('Lista de arquivos do backup inválida.');

  const { snapshot } = candidate;
  const counts = manifest.counts;
  if (!counts ||
    counts.materials !== snapshot.materials.length ||
    counts.collections !== snapshot.collections.length ||
    counts.projects !== snapshot.projects.length ||
    counts.assets !== snapshot.assets.length) {
    throw new Error('O inventário do backup não corresponde aos dados.');
  }

  const expected = new Map(snapshot.assets.map((asset) => [asset.id, asset]));
  const seen = new Set<string>();
  const files: ParsedWorkspaceBackup['files'] = [];

  for (const entry of candidate.files) {
    if (!entry || typeof entry.id !== 'string' || typeof entry.base64 !== 'string' ||
      typeof entry.sha256 !== 'string' || seen.has(entry.id)) {
      throw new Error('Entrada de arquivo inválida ou duplicada no backup.');
    }
    const reference = expected.get(entry.id);
    if (!reference) throw new Error(`Arquivo inesperado no backup: ${entry.id}.`);
    const bytes = decodeBase64(entry.base64);
    if (bytes.byteLength !== reference.sizeBytes) {
      throw new Error(`O tamanho do arquivo ${reference.fileName} não corresponde aos metadados.`);
    }
    const digest = await sha256(bytes);
    if (digest !== entry.sha256 || (reference.sha256 && digest !== reference.sha256)) {
      throw new Error(`A verificação de integridade falhou para ${reference.fileName}.`);
    }
    seen.add(entry.id);
    files.push({ id: entry.id, bytes });
  }

  if (seen.size !== expected.size) {
    throw new Error('O backup está incompleto: faltam arquivos anexados.');
  }

  return { manifest, snapshot, files };
}
