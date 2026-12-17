/**
 * NAVARRO shared domain contract.
 *
 * This package is deliberately framework- and backend-agnostic. It describes
 * browser storage, or a particular UI.
 */

export const NAVARRO_SCHEMA_VERSION = 1 as const;
export const NAVARRO_BACKUP_FORMAT = 'application/vnd.navarro.workspace+json' as const;

export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | JsonObject | JsonValue[];
export interface JsonObject {
  [key: string]: JsonValue | undefined;
}

export type MaterialKind =
  | 'song'
  | 'chord'
  | 'tablature'
  | 'note'
  | 'document'
  | 'repertoire'
  | 'formation'
  | 'presentation'
  | 'rider'
  | 'equipment-set'
  | 'other';

export interface OwnerRef {
  kind: 'local' | 'account';
  id: string;
}

export interface MaterialRecord {
  id: string;
  kind: MaterialKind;
  title: string;
  artist?: string;
  description?: string;
  owner: OwnerRef;
  tags: string[];
  createdAt: string;
  updatedAt: string;
  /** Monotonically increasing within this local record; used for future sync conflict detection. */
  revision: number;
  /** Original editor payload is preserved intact and interpreted by its owning module. */
  content: JsonObject;
  /** Soft deletion marker. The record remains recoverable while in the trash. */
  deletedAt?: string;
}

export interface CollectionRecord {
  id: string;
  name: string;
  description: string;
  color?: string;
  owner: OwnerRef;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export type ProjectKind = 'band' | 'show' | 'recording' | 'practice' | 'other';

export interface ProjectRecord {
  id: string;
  name: string;
  description: string;
  kind: ProjectKind;
  owner: OwnerRef;
  createdAt: string;
  updatedAt: string;
  metadata?: JsonObject;
  deletedAt?: string;
}

export type WorkspaceLinkRelation =
  | 'in_collection'
  | 'belongs_to_project'
  | 'contains'
  | 'references';

export interface WorkspaceLink {
  id: string;
  subjectType: 'material' | 'project';
  subjectId: string;
  relation: WorkspaceLinkRelation;
  targetType: 'collection' | 'project' | 'material';
  targetId: string;
  position?: number;
  role?: string;
  createdAt: string;
}

export type TrashEntityType = 'material' | 'collection' | 'project';

export interface TrashEntry {
  id: string;
  entityType: TrashEntityType;
  entityId: string;
  deletedAt: string;
  /** Links are retained so restore can put the item back in its previous contexts. */
  previousLinks: WorkspaceLink[];
}

export interface AssetReference {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  sha256?: string;
  /** Relative path inside a backup package; never an absolute device path. */
  packagePath: string;
  createdAt: string;
}

export interface ConflictRecord {
  id: string;
  entityType: 'material' | 'collection' | 'project';
  entityId: string;
  baseRevision: number;
  localVersion: JsonObject;
  incomingVersion: JsonObject;
  detectedAt: string;
}

export interface WorkspaceSnapshot {
  schemaVersion: typeof NAVARRO_SCHEMA_VERSION;
  workspace: {
    id: string;
    createdAt: string;
    updatedAt: string;
    deviceId?: string;
  };
  materials: MaterialRecord[];
  collections: CollectionRecord[];
  projects: ProjectRecord[];
  links: WorkspaceLink[];
  trash: TrashEntry[];
  assets: AssetReference[];
  conflicts: ConflictRecord[];
}

export interface BackupManifest {
  format: typeof NAVARRO_BACKUP_FORMAT;
  formatVersion: typeof NAVARRO_SCHEMA_VERSION;
  createdAt: string;
  appVersion: string;
  counts: {
    materials: number;
    collections: number;
    projects: number;
    assets: number;
  };
  checksumAlgorithm: 'SHA-256';
}

export interface WorkspaceBackup {
  manifest: BackupManifest;
  snapshot: WorkspaceSnapshot;
  /** Binary assets are stored as separate package entries referenced by AssetReference.packagePath. */
}

export interface LegacyCifraLabWorkspace {
  folders?: object[];
  chords?: object[];
  tablatures?: object[];
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isString = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0;

const isTimestamp = (value: unknown): value is string =>
  typeof value === 'string' && !Number.isNaN(Date.parse(value));

const asJsonObject = (value: Record<string, unknown>): JsonObject =>
  JSON.parse(JSON.stringify(value)) as JsonObject;

const timestampFromLegacy = (value: unknown, fallback: string): string => {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return new Date(value).toISOString();
  }
  if (isTimestamp(value)) return value;
  return fallback;
};

const ownerFromLegacy = (ownerId: unknown): OwnerRef => {
  const id = isString(ownerId) ? ownerId : 'local';
  return { kind: id === 'local' ? 'local' : 'account', id };
};

const uniqueIds = (items: Array<{ id: string }>, label: string, errors: string[]) => {
  const seen = new Set<string>();
  for (const item of items) {
    if (!isString(item.id)) errors.push(`${label}: id ausente ou inválido.`);
    else if (seen.has(item.id)) errors.push(`${label}: id duplicado "${item.id}".`);
    else seen.add(item.id);
  }
};

/**
 * Converts the current CifraLab local/cloud data shape into the shared model.
 * Legacy editor payloads are copied as-is so no musical detail is discarded.
 * Old folders become collections, never projects.
 */
export function migrateCifraLabWorkspace(
  legacy: LegacyCifraLabWorkspace,
  options: { workspaceId?: string; now?: string } = {},
): WorkspaceSnapshot {
  const now = options.now ?? new Date().toISOString();
  const collections: CollectionRecord[] = (legacy.folders ?? []).map((value, index) => {
    const folder = isObject(value) ? value : {};
    const id = isString(folder.id) ? folder.id : `legacy-collection-${index + 1}`;
    return {
      id,
      name: isString(folder.name) ? folder.name : 'Coleção importada',
      description: typeof folder.description === 'string' ? folder.description : '',
      ...(isString(folder.colorTag) ? { color: folder.colorTag } : {}),
      owner: ownerFromLegacy(folder.ownerId),
      createdAt: timestampFromLegacy(folder.createdAtMs ?? folder.createdAt, now),
      updatedAt: timestampFromLegacy(folder.updatedAtMs ?? folder.updatedAt, now),
    };
  });

  const materials: MaterialRecord[] = [];
  const links: WorkspaceLink[] = [];

  const addLegacyMaterial = (
    value: object,
    kind: MaterialKind,
    titleValue: unknown,
    prefix: string,
    index: number,
  ) => {
    const source = isObject(value) ? value : {};
    const id = isString(source.id) ? source.id : `legacy-${prefix}-${index + 1}`;
    const folderId = isString(source.folderId) ? source.folderId : undefined;
    const createdAt = timestampFromLegacy(source.createdAtMs ?? source.createdAt, now);
    const updatedAt = timestampFromLegacy(source.updatedAtMs ?? source.updatedAt, createdAt);
    materials.push({
      id,
      kind,
      title: isString(titleValue) ? titleValue : kind === 'chord' ? 'Acorde importado' : 'Tablatura importada',
      owner: ownerFromLegacy(source.ownerId),
      tags: [],
      createdAt,
      updatedAt,
      revision: 1,
      content: {
        legacyFormat: kind === 'chord' ? 'cifralab.saved-chord.v1' : 'cifralab.saved-tablature.v1',
        payload: asJsonObject(source),
      },
    });
    if (folderId && collections.some((collection) => collection.id === folderId)) {
      links.push({
        id: `legacy-link-${prefix}-${id}-${folderId}`,
        subjectType: 'material',
        subjectId: id,
        relation: 'in_collection',
        targetType: 'collection',
        targetId: folderId,
        createdAt,
      });
    }
  };

  (legacy.chords ?? []).forEach((value, index) => {
    const chord = isObject(value) ? value : {};
    addLegacyMaterial(value, 'chord', chord.name ?? chord.symbol, 'chord', index);
  });
  (legacy.tablatures ?? []).forEach((value, index) => {
    const tab = isObject(value) ? value : {};
    addLegacyMaterial(value, 'tablature', tab.title, 'tab', index);
  });

  return {
    schemaVersion: NAVARRO_SCHEMA_VERSION,
    workspace: {
      id: options.workspaceId ?? 'workspace-imported-cifralab',
      createdAt: now,
      updatedAt: now,
    },
    materials,
    collections,
    projects: [],
    links,
    trash: [],
    assets: [],
    conflicts: [],
  };
}

/**
 * Wraps the existing RiderState as a first-class library material without
 * rewriting its domain or inventing a project association.
 */
export function migrateRiderState(
  riderState: Record<string, unknown>,
  options: { id?: string; ownerId?: string; now?: string } = {},
): MaterialRecord {
  const now = options.now ?? new Date().toISOString();
  const showDetails = isObject(riderState.showDetails) ? riderState.showDetails : {};
  const title = [showDetails.showName, showDetails.artistName]
    .filter(isString)
    .join(' — ') || 'Rider técnico importado';

  return {
    id: options.id ?? 'legacy-rider-current',
    kind: 'rider',
    title,
    owner: ownerFromLegacy(options.ownerId),
    tags: [],
    createdAt: now,
    updatedAt: now,
    revision: 1,
    content: {
      legacyFormat: 'navarro.rider-state.v1',
      payload: asJsonObject(riderState),
    },
  };
}

export function validateWorkspaceSnapshot(snapshot: unknown): string[] {
  const errors: string[] = [];
  if (!isObject(snapshot)) return ['Workspace inválido: esperado um objeto.'];
  if (snapshot.schemaVersion !== NAVARRO_SCHEMA_VERSION) {
    errors.push(`Versão de esquema não suportada: ${String(snapshot.schemaVersion)}.`);
  }
  if (!isObject(snapshot.workspace) || !isString(snapshot.workspace.id)) {
    errors.push('Workspace: identificador ausente ou inválido.');
  } else {
    if (!isTimestamp(snapshot.workspace.createdAt)) errors.push('Workspace: createdAt inválido.');
    if (!isTimestamp(snapshot.workspace.updatedAt)) errors.push('Workspace: updatedAt inválido.');
  }

  const arrayFields = ['materials', 'collections', 'projects', 'links', 'trash', 'assets', 'conflicts'] as const;
  for (const field of arrayFields) {
    if (!Array.isArray(snapshot[field])) errors.push(`Workspace: "${field}" deve ser uma lista.`);
  }
  if (errors.length) return errors;

  const materials = snapshot.materials as MaterialRecord[];
  const collections = snapshot.collections as CollectionRecord[];
  const projects = snapshot.projects as ProjectRecord[];
  const links = snapshot.links as WorkspaceLink[];
  const trash = snapshot.trash as TrashEntry[];
  const assets = snapshot.assets as AssetReference[];
  const conflicts = snapshot.conflicts as ConflictRecord[];

  uniqueIds(materials, 'Materiais', errors);
  uniqueIds(collections, 'Coleções', errors);
  uniqueIds(projects, 'Projetos', errors);
  uniqueIds(links, 'Relações', errors);
  uniqueIds(trash, 'Lixeira', errors);
  uniqueIds(assets, 'Arquivos', errors);
  uniqueIds(conflicts, 'Conflitos', errors);

  const materialIds = new Set(materials.map((item) => item.id));
  const collectionIds = new Set(collections.map((item) => item.id));
  const projectIds = new Set(projects.map((item) => item.id));

  for (const material of materials) {
    if (!isString(material.title)) errors.push(`Material ${material.id}: título ausente.`);
    if (!isObject(material.owner) || !isString(material.owner.id) ||
      !(material.owner.kind === 'local' || material.owner.kind === 'account')) {
      errors.push(`Material ${material.id}: proprietário inválido.`);
    }
    if (!isTimestamp(material.createdAt) || !isTimestamp(material.updatedAt)) {
      errors.push(`Material ${material.id}: datas inválidas.`);
    }
    if (!Number.isInteger(material.revision) || material.revision < 1) {
      errors.push(`Material ${material.id}: revisão inválida.`);
    }
    if (!isObject(material.content)) errors.push(`Material ${material.id}: conteúdo inválido.`);
  }

  for (const link of links) {
    const subjectExists = link.subjectType === 'material'
      ? materialIds.has(link.subjectId)
      : link.subjectType === 'project' && projectIds.has(link.subjectId);
    const targetExists = link.targetType === 'material'
      ? materialIds.has(link.targetId)
      : link.targetType === 'collection'
        ? collectionIds.has(link.targetId)
        : link.targetType === 'project' && projectIds.has(link.targetId);
    if (!subjectExists || !targetExists) {
      errors.push(`Relação ${link.id}: referência de origem ou destino inexistente.`);
    }
    if (link.subjectType === link.targetType && link.subjectId === link.targetId) {
      errors.push(`Relação ${link.id}: autorreferência não permitida.`);
    }
    if (!isTimestamp(link.createdAt)) errors.push(`Relação ${link.id}: data inválida.`);
  }

  for (const entry of trash) {
    const exists = entry.entityType === 'material'
      ? materialIds.has(entry.entityId)
      : entry.entityType === 'collection'
        ? collectionIds.has(entry.entityId)
        : entry.entityType === 'project' && projectIds.has(entry.entityId);
    if (!exists) errors.push(`Lixeira ${entry.id}: item original inexistente.`);
    if (!isTimestamp(entry.deletedAt)) errors.push(`Lixeira ${entry.id}: data inválida.`);
  }

  for (const asset of assets) {
    if (!isString(asset.packagePath) || asset.packagePath.startsWith('/') || asset.packagePath.includes('..')) {
      errors.push(`Arquivo ${asset.id}: caminho de pacote inválido.`);
    }
    if (!Number.isFinite(asset.sizeBytes) || asset.sizeBytes < 0) {
      errors.push(`Arquivo ${asset.id}: tamanho inválido.`);
    }
  }

  for (const conflict of conflicts) {
    const exists = conflict.entityType === 'material'
      ? materialIds.has(conflict.entityId)
      : conflict.entityType === 'collection'
        ? collectionIds.has(conflict.entityId)
        : projectIds.has(conflict.entityId);
    if (!exists) errors.push(`Conflito ${conflict.id}: entidade original inexistente.`);
  }

  return errors;
}

export function isWorkspaceSnapshot(snapshot: unknown): snapshot is WorkspaceSnapshot {
  return validateWorkspaceSnapshot(snapshot).length === 0;
}
