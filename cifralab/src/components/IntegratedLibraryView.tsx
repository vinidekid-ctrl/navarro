import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  ChevronLeft,
  FolderPlus,
  Grid2X2,
  List,
  Music2,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
  MoreHorizontal,
  Pencil,
  ImagePlus,
  ExternalLink,
  Copy,
} from 'lucide-react';
import type {
  CollectionRecord,
  MaterialRecord,
  ProjectKind,
  ProjectRecord,
  TrashEntry,
  WorkspaceLink,
  WorkspaceSnapshot,
} from '../../../shared/domain/index';
import {
  migrateCifraLabWorkspace,
  migrateRiderState,
} from '../../../shared/domain/index';
import {
  IndexedDbWorkspaceStore,
  LEGACY_CIFRALAB_STORAGE_KEY,
  LEGACY_RIDER_STORAGE_KEY,
  getProjectRiderStorageKey,
  type LegacyStorageLike,
} from '../../../shared/storage/indexedDbWorkspaceStore';
import type {
  ProjectFolder,
  SavedChord,
  SavedTablature,
} from '../types/music';
import type { LanguageCode } from '../i18n/translations';

type LibrarySection = 'overview' | 'all' | 'collections' | 'projects' | 'trash';
type MaterialFilter = 'all' | 'song' | 'chord' | 'tablature' | 'note' | 'document' | 'rider' | 'other';

interface IntegratedLibraryViewProps {
  language: LanguageCode;
  projectId: string | null;
  riderRefreshKey: number;
  folders: ProjectFolder[];
  chords: SavedChord[];
  tablatures: SavedTablature[];
  onOpenSong: (song: MaterialRecord, collectionId?: string, returnSection?: LibrarySection, returnCollectionId?: string | null) => void;
  onCreateSong: (collectionId: string) => void;
  initialSection?: LibrarySection;
  initialCollectionId?: string | null;
  onOpenRider: (projectId: string) => void;
}

const TYPE_LABELS: Record<string, string> = {
  song: 'Música',
  chord: 'Acorde',
  tablature: 'Tablatura',
  note: 'Nota',
  document: 'Documento',
  repertoire: 'Repertório',
  formation: 'Formação',
  presentation: 'Apresentação',
  rider: 'Rider técnico',
  'equipment-set': 'Equipamentos',
  other: 'Outro',
};

const TYPE_LABELS_EN: Record<string, string> = {
  song: 'Song', chord: 'Chord', tablature: 'Tablature', note: 'Note',
  document: 'Document', repertoire: 'Setlist', formation: 'Lineup',
  presentation: 'Presentation', rider: 'Technical rider',
  'equipment-set': 'Equipment', other: 'Other',
};

const createId = (prefix: string): string => {
  const random = globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2);
  return `${prefix}_${random}`;
};

const formatDate = (value: string, language: LanguageCode): string =>
  new Intl.DateTimeFormat(language === 'en' ? 'en-US' : 'pt-BR', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(value));

function getExternalMusicUrl(material: MaterialRecord): string | null {
  const payload = material.content?.payload;
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
  const value = payload.externalMusicUrl;
  return typeof value === 'string' && /^https?:\/\//i.test(value) ? value : null;
}

// Stable project-ID seeding keeps default covers distinct across the first 20 active projects.
const PROJECT_COVER_COUNT = 20;
const PROJECT_COVER_PALETTE_VERSION = 'distinct-20';
// Twenty deliberately distinct dominant colors; the four geometric compositions remain unchanged.
const PROJECT_COVER_PALETTES = [
  { background: '#2457D6', ink: '#F7F2E8', accent: '#F06A5F' }, // cobalt
  { background: '#168C91', ink: '#F7F2E8', accent: '#E8C45A' }, // turquoise
  { background: '#315D43', ink: '#F6F1E7', accent: '#E16A5D' }, // forest
  { background: '#D96B2B', ink: '#211F1D', accent: '#F4D6A0' }, // orange
  { background: '#D3A62E', ink: '#28251D', accent: '#B9433D' }, // mustard
  { background: '#BD3D68', ink: '#FFF3E8', accent: '#F2C45B' }, // raspberry
  { background: '#65458D', ink: '#FFF3E8', accent: '#E5A0B2' }, // purple
  { background: '#536B83', ink: '#FFF4E8', accent: '#E86A5D' }, // slate blue
  { background: '#13805C', ink: '#FFF4E8', accent: '#F2C45B' }, // emerald
  { background: '#B94E3C', ink: '#FFF2E5', accent: '#E8C6A0' }, // terracotta
  { background: '#176477', ink: '#FFF4E8', accent: '#E5A85A' }, // petrol
  { background: '#702E49', ink: '#FFF3E8', accent: '#E28B73' }, // wine
  { background: '#A8B83D', ink: '#24271D', accent: '#C84635' }, // lime
  { background: '#66A8C6', ink: '#17262D', accent: '#C84635' }, // sky
  { background: '#33383D', ink: '#F4F0E7', accent: '#D85A50' }, // charcoal
  { background: '#A28BC0', ink: '#28212F', accent: '#B9413C' }, // lavender
  { background: '#747A32', ink: '#FFF4E8', accent: '#E7B85B' }, // olive
  { background: '#E47D70', ink: '#2A211F', accent: '#8F2F42' }, // coral
  { background: '#3E4B91', ink: '#FFF4E8', accent: '#E7B85B' }, // indigo
  { background: '#347F79', ink: '#FFF4E8', accent: '#F2B35E' }, // deep teal
] as const;

const stableCoverIndex = (value: string): number => {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % PROJECT_COVER_COUNT;
};

const getProjectCoverVariant = (project: ProjectRecord): number => {
  const saved = project.metadata?.coverVariant;
  return project.metadata?.coverPaletteVersion === PROJECT_COVER_PALETTE_VERSION &&
    typeof saved === 'number' && Number.isInteger(saved) && saved >= 0 && saved < PROJECT_COVER_COUNT
    ? saved
    : stableCoverIndex(project.id);
};

const chooseAvailableProjectCoverVariant = (projects: ProjectRecord[], projectId: string): number => {
  const used = new Set(projects.filter((project) => !project.deletedAt).map(getProjectCoverVariant));
  const firstChoice = stableCoverIndex(projectId);
  for (let offset = 0; offset < PROJECT_COVER_COUNT; offset += 1) {
    const candidate = (firstChoice + offset) % PROJECT_COVER_COUNT;
    if (!used.has(candidate)) return candidate;
  }
  return firstChoice;
};

function ProjectThumbnail({
  project,
  className = '',
  variant,
  showCustomCover = true,
}: {
  project: ProjectRecord;
  className?: string;
  variant?: number;
  showCustomCover?: boolean;
}) {
  const cover = showCustomCover && typeof project.metadata?.coverDataUrl === 'string' ? project.metadata.coverDataUrl : '';
  const coverVariant = variant ?? getProjectCoverVariant(project);
  const palette = PROJECT_COVER_PALETTES[coverVariant % PROJECT_COVER_PALETTES.length];
  const pattern = coverVariant % 4;
  const kindLabel = project.kind === 'recording' ? 'GRAVAÇÃO' : project.kind === 'band' ? 'BANDA' : project.kind === 'practice' ? 'ENSAIO' : project.kind === 'show' ? 'PRODUÇÃO AO VIVO' : 'PROJETO';
  const mark = project.kind === 'show' ? 'S' : project.kind === 'band' ? 'B' : project.kind === 'recording' ? 'R' : project.kind === 'practice' ? 'E' : 'P';
  const offset = (coverVariant * 17) % 46;
  return (
    <div data-testid="project-thumbnail" data-cover-palette-version="distinct-20" data-cover-variant={coverVariant} data-cover-color={palette.background} className={'relative isolate h-full w-full overflow-hidden ' + className} style={{ backgroundColor: palette.background, color: palette.ink }}>
      {cover ? (
        <img src={cover} alt="" className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <>
          <svg aria-hidden="true" viewBox="0 0 400 400" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full">
            <rect width="400" height="400" fill={palette.background} />
            {pattern === 0 && <>
              {Array.from({ length: 7 }, (_, index) => <path key={index} d={'M' + (36 + index * 54) + ' 0 V400'} stroke={palette.ink} strokeOpacity=".16" />)}
              {Array.from({ length: 7 }, (_, index) => <path key={index} d={'M0 ' + (38 + index * 54) + ' H400'} stroke={palette.ink} strokeOpacity=".16" />)}
              <rect x={214 - offset / 3} y={38 + offset / 4} width="126" height="126" fill="none" stroke={palette.accent} strokeWidth="18" transform={'rotate(' + ((coverVariant % 3 - 1) * 9) + ' 277 101)'} />
              <path d="M0 270 L400 112" stroke={palette.accent} strokeOpacity=".48" strokeWidth="2" />
            </>}
            {pattern === 1 && <>
              {[54, 100, 146, 192].map((radius, index) => <circle key={radius} cx={280 - offset / 3} cy={128 + offset / 2} r={radius} fill="none" stroke={index === 0 ? palette.accent : palette.ink} strokeOpacity={index === 0 ? '.9' : '.22'} strokeWidth={index === 0 ? 13 : 2} />)}
              <path d="M0 305 H400 M0 325 H400 M0 345 H400" stroke={palette.ink} strokeOpacity=".22" strokeWidth="2" />
              <circle cx={72 + offset} cy="66" r="13" fill={palette.accent} />
            </>}
            {pattern === 2 && <>
              {Array.from({ length: 9 }, (_, index) => <path key={index} d={'M' + (-120 + index * 58) + ' 0 L' + (80 + index * 58) + ' 400'} stroke={palette.ink} strokeOpacity=".16" strokeWidth="2" />)}
              <rect x={220 - offset / 2} y="28" width="154" height="190" fill={palette.accent} fillOpacity=".88" />
              <rect x={246 - offset / 3} y="54" width="102" height="138" fill="none" stroke={palette.background} strokeWidth="3" />
              <path d="M0 250 H400" stroke={palette.ink} strokeWidth="3" />
            </>}
            {pattern === 3 && <>
              <rect x="28" y={38 + offset / 4} width="148" height="148" fill={palette.ink} fillOpacity=".08" />
              <rect x={198 - offset / 4} y="42" width="170" height="88" fill={palette.accent} />
              <rect x="62" y="214" width="92" height="142" fill="none" stroke={palette.accent} strokeWidth="12" />
              <path d="M188 174 L376 362 M376 174 L188 362" stroke={palette.ink} strokeOpacity=".34" strokeWidth="3" />
              <circle cx={292 - offset / 4} cy="280" r="54" fill={palette.ink} fillOpacity=".12" />
            </>}
          </svg>
          <div className="absolute bottom-[5%] right-[7%] font-display text-[clamp(5rem,16vw,10rem)] font-bold leading-none" style={{ color: palette.ink, opacity: 0.075 }} aria-hidden="true">{mark}</div>
          <div className="absolute inset-0 flex flex-col justify-between p-[8%]" style={{ color: palette.ink }}>
            <div className="relative flex items-start justify-between gap-3">
              <span className="text-[9px] font-bold uppercase tracking-[0.22em]">NAVARRO / O ARQUIVO</span>
              <span className="rounded-full border px-2 py-1 text-[8px] font-bold uppercase tracking-[0.14em]" style={{ borderColor: palette.ink + '33', backgroundColor: palette.background + 'BB' }}>{kindLabel}</span>
            </div>
            <div className="relative max-w-[88%]">
              <p className="mb-2 font-mono text-[8px] font-bold uppercase tracking-[0.18em]">{project.kind === 'show' ? 'PRODUÇÃO · PALCO · REPERTÓRIO' : 'PROJETOS · MÚSICA · IDEIAS'}</p>
              <p className="line-clamp-3 break-words font-display text-[clamp(1.2rem,3.2vw,2.4rem)] font-bold leading-[0.88] tracking-[-0.045em]">{project.name}</p>
              <p className="mt-4 font-mono text-[8px] font-bold uppercase tracking-[0.18em]" style={{ opacity: 0.65 }}>NAVARRO — {kindLabel}</p>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function mergeSnapshot(
  current: WorkspaceSnapshot,
  incoming: WorkspaceSnapshot,
  riderMaterial?: MaterialRecord,
  projectId?: string,
): WorkspaceSnapshot {
  const materials = new Map(current.materials.map((item) => [item.id, item]));
  for (const item of incoming.materials) {
    const previous = materials.get(item.id);
    if (!previous || Date.parse(item.updatedAt) >= Date.parse(previous.updatedAt)) {
      materials.set(item.id, item);
    }
  }
  if (riderMaterial) {
    const previous = materials.get(riderMaterial.id);
    if (!previous || JSON.stringify(previous.content) !== JSON.stringify(riderMaterial.content)) {
      materials.set(riderMaterial.id, riderMaterial);
    }
  }

  const collections = new Map(current.collections.map((item) => [item.id, item]));
  for (const item of incoming.collections) {
    const previous = collections.get(item.id);
    if (!previous || Date.parse(item.updatedAt) >= Date.parse(previous.updatedAt)) {
      collections.set(item.id, {
        ...item,
        createdAt: previous?.createdAt ?? item.createdAt,
      });
    }
  }

  const links = new Map(current.links.map((item) => [item.id, item]));
  for (const item of incoming.links) links.set(item.id, item);
  if (riderMaterial && projectId) {
    const hasProjectLink = [...links.values()].some((link) =>
      link.subjectType === 'material' &&
      link.subjectId === riderMaterial.id &&
      link.relation === 'belongs_to_project' &&
      link.targetId === projectId,
    );
    if (!hasProjectLink) {
      const now = new Date().toISOString();
      links.set(`project-rider-${projectId}`, {
        id: `project-rider-${projectId}`,
        subjectType: 'material',
        subjectId: riderMaterial.id,
        relation: 'belongs_to_project',
        targetType: 'project',
        targetId: projectId,
        createdAt: now,
      });
    }
  }

  return {
    ...current,
    workspace: current.workspace,
    materials: [...materials.values()],
    collections: [...collections.values()],
    links: [...links.values()],
  };
}

export function IntegratedLibraryView({
  language,
  projectId,
  riderRefreshKey,
  folders,
  chords,
  tablatures,
  onOpenSong,
  onCreateSong,
  onOpenRider,
  initialSection,
  initialCollectionId,
}: IntegratedLibraryViewProps) {
  const languageRef = useRef(language);
  languageRef.current = language;
  const text = (pt: string, en: string) => languageRef.current === 'en' ? en : pt;
  const errorMessage = (cause: unknown, pt: string, en: string) => {
    const message = cause instanceof Error ? cause.message.trim() : '';
    if (!message) return text(pt, en);
    const containsPortuguese = /[áàâãéêíóôõúüç]|\b(não|nao|possível|possivel|salvar|salvo|criar|excluir|remover|biblioteca|música|musica|acorde|tablatura|projeto|pasta|armazenamento|importação|importacao|exportação|exportacao|carregar|falha)\b/i.test(message);
    return languageRef.current === 'en' && containsPortuguese ? en : message;
  };
  const countLabel = (count: number, ptSingular: string, ptPlural: string, enSingular: string, enPlural: string) => {
    const locale = languageRef.current === 'en' ? 'en-US' : 'pt-BR';
    const singular = new Intl.PluralRules(locale).select(count) === 'one';
    return `${new Intl.NumberFormat(locale).format(count)} ${languageRef.current === 'en' ? (singular ? enSingular : enPlural) : (singular ? ptSingular : ptPlural)}`;
  };
  const typeLabels = language === 'en' ? TYPE_LABELS_EN : TYPE_LABELS;
  const storeRef = useRef<IndexedDbWorkspaceStore | null>(null);
  const snapshotRef = useRef<WorkspaceSnapshot | null>(null);
  const hasLoadedRef = useRef(false);
  const pendingWritesRef = useRef(0);
  const [snapshot, setSnapshot] = useState<WorkspaceSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [workspaceLoaded, setWorkspaceLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<WorkspaceSnapshot | null>(null);
  const [section, setSection] = useState<LibrarySection>(() => initialSection ?? ((projectId || new URLSearchParams(window.location.search).get('projectId')) ? 'projects' : 'overview'));
  const [requestedProjectId, setRequestedProjectId] = useState<string | null>(() => new URLSearchParams(window.location.search).get('projectId'));
  const [riderStorageRevision, setRiderStorageRevision] = useState(0);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(() => new URLSearchParams(window.location.search).get('projectId'));
  const [selectedProjectCollectionId, setSelectedProjectCollectionId] = useState<string | null>(() => initialCollectionId ?? null);
  const previousProjectIdRef = useRef(projectId);

  useEffect(() => {
    const projectChanged = previousProjectIdRef.current !== projectId;
    setRequestedProjectId(projectId);
    setSelectedProjectId(projectId);
    if (projectChanged) {
      setSelectedProjectCollectionId(null);
      if (projectId) setSection('projects');
    } else if (projectId && initialSection === 'overview') {
      setSection('projects');
    }
    previousProjectIdRef.current = projectId;
  }, [projectId, initialSection]);



  useEffect(() => {
    if (riderRefreshKey > 0) setRiderStorageRevision((revision) => revision + 1);
  }, [riderRefreshKey]);
  useEffect(() => {
    const handleRiderStorageChange = (event: StorageEvent) => {
      const riderKey = requestedProjectId ? getProjectRiderStorageKey(requestedProjectId) : LEGACY_RIDER_STORAGE_KEY;
      if (event.key === riderKey || event.key === null) setRiderStorageRevision((revision) => revision + 1);
    };
    window.addEventListener('storage', handleRiderStorageChange);
    return () => window.removeEventListener('storage', handleRiderStorageChange);
  }, [requestedProjectId]);

  const [newProjectCollectionName, setNewProjectCollectionName] = useState('');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<MaterialFilter>('all');
  const [collectionFilter, setCollectionFilter] = useState('all');
  const [layout, setLayout] = useState<'grid' | 'list'>(() => {
    try {
      return globalThis.localStorage?.getItem('navarro-library-layout-v1') === 'list' ? 'list' : 'grid';
    } catch {
      return 'grid';
    }
  });
  useEffect(() => {
    try {
      globalThis.localStorage?.setItem('navarro-library-layout-v1', layout);
    } catch {
      // The preference remains available for this session if storage is unavailable.
    }
  }, [layout]);
  const [newCollectionName, setNewCollectionName] = useState('');
  const [newProjectName, setNewProjectName] = useState('');
  const [newProjectKind, setNewProjectKind] = useState<ProjectKind>('show');
  const [projectFilter, setProjectFilter] = useState('all');
  const [projectSearch, setProjectSearch] = useState('');
  const [projectKindFilter, setProjectKindFilter] = useState<'all' | ProjectKind>('all');
  const [collectionSearch, setCollectionSearch] = useState('');
  const [sortOrder, setSortOrder] = useState<'updated' | 'name-asc' | 'name-desc'>('updated');
  const [selectedMaterialIds, setSelectedMaterialIds] = useState<string[]>([]);
  const [bulkCollectionTarget, setBulkCollectionTarget] = useState('');
  const [bulkProjectTarget, setBulkProjectTarget] = useState('');
  const [renameTarget, setRenameTarget] = useState<{ type: 'project' | 'collection' | 'material'; id: string; name: string } | null>(null);
  const [renameError, setRenameError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<{ title: string; description: string; confirmLabel: string; onConfirm: () => void } | null>(null);
  const [exporting, setExporting] = useState(false);
  const [thumbnailTarget, setThumbnailTarget] = useState<string | null>(null);
  const [coverPickerTarget, setCoverPickerTarget] = useState<string | null>(null);
  const thumbnailInputRef = useRef<HTMLInputElement | null>(null);

  const commitSnapshot = useCallback(async (
    update: WorkspaceSnapshot | ((current: WorkspaceSnapshot | null) => WorkspaceSnapshot),
  ) => {
    const store = storeRef.current;
    if (!store) throw new Error(text('O armazenamento local ainda não está pronto.', 'Local storage is not ready yet.'));
    pendingWritesRef.current += 1;
    setSaving(true);
    setError(null);
    try {
      const saved = await store.updateSnapshot((current) =>
        typeof update === 'function' ? update(current) : update,
      );
      snapshotRef.current = saved;
      setSnapshot(saved);
    } catch (cause) {
      setError(errorMessage(cause, 'Não foi possível salvar a Biblioteca.', 'Unable to save the library.'));
      throw cause;
    } finally {
      pendingWritesRef.current = Math.max(0, pendingWritesRef.current - 1);
      if (pendingWritesRef.current === 0) setSaving(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const store = new IndexedDbWorkspaceStore();
    storeRef.current = store;
    void store.load()
      .then((loaded) => {
        if (cancelled) return;
        snapshotRef.current = loaded;
        setSnapshot(loaded);
        hasLoadedRef.current = true;
        setWorkspaceLoaded(true);
      })
      .catch((cause) => {
        if (!cancelled) setError(errorMessage(cause, 'Não foi possível abrir a Biblioteca local.', 'Unable to open the local library.'));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
      void store.close();
    };
  }, []);

  useEffect(() => {
    if (!workspaceLoaded || !snapshot || !storeRef.current) return;

    const normalizeProjectCovers = (sourceProjects: ProjectRecord[]): ProjectRecord[] => {
      const usedVariants = new Set<number>();
      const now = new Date().toISOString();
      return sourceProjects.map((project) => {
        if (project.deletedAt) return project;

        const saved = project.metadata?.coverVariant;
        const hasCurrentPalette = project.metadata?.coverPaletteVersion === PROJECT_COVER_PALETTE_VERSION &&
          typeof saved === 'number' && Number.isInteger(saved) &&
          saved >= 0 && saved < PROJECT_COVER_COUNT;
        let variant = hasCurrentPalette && !usedVariants.has(saved as number)
          ? saved as number
          : -1;

        if (variant < 0) {
          const firstChoice = stableCoverIndex(project.id);
          for (let offset = 0; offset < PROJECT_COVER_COUNT; offset += 1) {
            const candidate = (firstChoice + offset) % PROJECT_COVER_COUNT;
            if (!usedVariants.has(candidate)) {
              variant = candidate;
              break;
            }
          }
          // Projects beyond the first 20 necessarily reuse a palette entry.
          if (variant < 0) variant = firstChoice;
        }

        usedVariants.add(variant);
        if (hasCurrentPalette && saved === variant) return project;

        return {
          ...project,
          metadata: { ...(project.metadata ?? {}), coverVariant: variant, coverPaletteVersion: PROJECT_COVER_PALETTE_VERSION },
          updatedAt: now,
        };
      });
    };

    const migratedProjects = normalizeProjectCovers(snapshot.projects);
    if (JSON.stringify(migratedProjects) === JSON.stringify(snapshot.projects)) return;

    void commitSnapshot((current) => current ? ({
      ...current,
      projects: normalizeProjectCovers(current.projects),
      workspace: { ...current.workspace, updatedAt: new Date().toISOString() },
    }) : snapshot).catch(() => undefined);
  }, [workspaceLoaded, snapshot, commitSnapshot]);

  // Keep the new global library up to date with records created by the existing CifraLab editors.
  // Removed legacy records are retained; deletion is managed through the recoverable trash.
  useEffect(() => {
    if (!workspaceLoaded || !hasLoadedRef.current || !snapshotRef.current || !storeRef.current) return;
    const current = snapshotRef.current;
    const incoming = migrateCifraLabWorkspace({ folders, chords, tablatures }, {
      workspaceId: current.workspace.id,
      // Missing legacy timestamps must fall back to a stable value, not "now"
      // on every render, otherwise the importer continuously rewrites records.
      now: current.workspace.createdAt,
    });

    let riderMaterial: MaterialRecord | undefined;
    try {
      const riderStorageKey = requestedProjectId
        ? getProjectRiderStorageKey(requestedProjectId)
        : LEGACY_RIDER_STORAGE_KEY;
      const riderRaw = globalThis.localStorage?.getItem(riderStorageKey);
      if (riderRaw) {
        const parsed: unknown = JSON.parse(riderRaw);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed) &&
          'showDetails' in parsed && 'equipments' in parsed && Array.isArray(parsed.equipments)) {
          riderMaterial = migrateRiderState(parsed as Record<string, unknown>, {
            ...(requestedProjectId ? { id: `rider-project-${requestedProjectId}` } : {}),
          });
        }
      }
    } catch {
      // Keep the last known Rider material; malformed data is never overwritten.
    }

    const projectLinkTarget = requestedProjectId && current.projects.some((project) => project.id === requestedProjectId)
      ? requestedProjectId
      : undefined;
    void commitSnapshot((latest) => {
      if (!latest) return current;
      const merged = mergeSnapshot(latest, incoming, riderMaterial, projectLinkTarget);
      if (JSON.stringify(merged) === JSON.stringify(latest)) return latest;
      return {
        ...merged,
        workspace: { ...latest.workspace, updatedAt: new Date().toISOString() },
      };
    }).catch(() => undefined);
  }, [folders, chords, tablatures, workspaceLoaded, requestedProjectId, riderStorageRevision, commitSnapshot]);

  const prepareImport = async () => {
    const store = storeRef.current;
    if (!store) return;
    setError(null);
    try {
      const injectedStorage: LegacyStorageLike = {
        getItem(key) {
          if (key === LEGACY_CIFRALAB_STORAGE_KEY) {
            return JSON.stringify({ folders, chords, tablatures });
          }
          try {
            return globalThis.localStorage?.getItem(key) ?? null;
          } catch {
            return null;
          }
        },
      };
      const result = await store.previewLegacyBrowserStorage(injectedStorage);
      if (result.snapshot) setPreview(result.snapshot);
      else {
        const empty = migrateCifraLabWorkspace({ folders: [], chords: [], tablatures: [] });
        setPreview(empty);
      }
    } catch (cause) {
      setError(errorMessage(cause, 'Não foi possível preparar a importação.', 'Unable to prepare the import.'));
    }
  };

  const confirmImport = async () => {
    if (!preview) return;
    try {
      await commitSnapshot(preview);
      setPreview(null);
      setSection('overview');
    } catch {
      // Error is shown by commitSnapshot.
    }
  };

  const activeMaterials = useMemo(
    () => (snapshot?.materials ?? []).filter((item) => !item.deletedAt && item.kind !== 'chord' && item.kind !== 'tablature'),
    [snapshot],
  );
  const trashEntries = snapshot?.trash ?? [];
  const visibleMaterials = useMemo(() => {
    let result = section === 'trash'
      ? trashEntries.flatMap((entry) => {
          if (entry.entityType !== 'material') return [];
          const item = snapshot?.materials.find((material) => material.id === entry.entityId);
          return item ? [item] : [];
        })
      : activeMaterials;

    if (typeFilter !== 'all') result = result.filter((item) => item.kind === typeFilter);
    if (projectFilter !== 'all') {
      const projectCollectionIds = new Set((snapshot?.links ?? []).filter((link) => link.subjectType === 'project' && link.subjectId === projectFilter && link.relation === 'contains' && link.targetType === 'collection').map((link) => link.targetId));
      const ids = new Set((snapshot?.links ?? []).filter((link) => (link.subjectType === 'material' && link.relation === 'belongs_to_project' && link.targetId === projectFilter) || (link.subjectType === 'material' && link.relation === 'in_collection' && projectCollectionIds.has(link.targetId))).map((link) => link.subjectId));
      result = result.filter((item) => ids.has(item.id));
    }
    if (collectionFilter !== 'all') {
      const ids = new Set((snapshot?.links ?? []).filter((link) => link.subjectType === 'material' && link.relation === 'in_collection' && link.targetId === collectionFilter).map((link) => link.subjectId));
      result = result.filter((item) => ids.has(item.id));
    }
    const query = search.trim().toLocaleLowerCase(language === 'en' ? 'en-US' : 'pt-BR');
    if (query) {
      const links = snapshot?.links ?? [];
      result = result.filter((item) => {
        const collectionIds = links.filter((link) => link.subjectType === 'material' && link.subjectId === item.id && link.relation === 'in_collection').map((link) => link.targetId);
        const projectIds = links.filter((link) => link.subjectType === 'material' && link.subjectId === item.id && link.relation === 'belongs_to_project').map((link) => link.targetId);
        for (const collectionId of collectionIds) projectIds.push(...links.filter((link) => link.subjectType === 'project' && link.relation === 'contains' && link.targetId === collectionId).map((link) => link.subjectId));
        const relatedNames = [...(snapshot?.collections ?? []).filter((collection) => collectionIds.includes(collection.id)).map((collection) => collection.name), ...(snapshot?.projects ?? []).filter((project) => projectIds.includes(project.id)).map((project) => project.name)];
        const haystack = [item.title, item.artist ?? '', item.description ?? '', ...item.tags, ...relatedNames, JSON.stringify(item.content)].join(' ').toLocaleLowerCase(language === 'en' ? 'en-US' : 'pt-BR');
        return haystack.includes(query);
      });
    }
    return [...result].sort((a, b) => sortOrder === 'name-asc'
      ? a.title.localeCompare(b.title, language === 'en' ? 'en' : 'pt-BR')
      : sortOrder === 'name-desc'
        ? b.title.localeCompare(a.title, language === 'en' ? 'en' : 'pt-BR')
        : Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  }, [activeMaterials, collectionFilter, projectFilter, search, section, snapshot, trashEntries, typeFilter, sortOrder, language]);

  const collectionCounts = useMemo(() => {
    const counts = new Map<string, number>();
    const activeMaterialIds = new Set((snapshot?.materials ?? []).filter((item) => !item.deletedAt).map((item) => item.id));
    for (const link of snapshot?.links ?? []) if (link.subjectType === 'material' && link.relation === 'in_collection' && activeMaterialIds.has(link.subjectId)) counts.set(link.targetId, (counts.get(link.targetId) ?? 0) + 1);
    return counts;
  }, [snapshot]);

  const selectedProject = snapshot?.projects.find((project) => project.id === selectedProjectId && !project.deletedAt) ?? null;
  const selectedProjectCollections = snapshot && selectedProject
    ? snapshot.collections.filter((collection) => !collection.deletedAt && snapshot.links.some((link) =>
      link.subjectType === 'project' &&
      link.subjectId === selectedProject.id &&
      link.relation === 'contains' &&
      link.targetType === 'collection' &&
      link.targetId === collection.id,
    ))
    : [];
  const selectedProjectRiders = snapshot && selectedProject
    ? snapshot.materials.filter((material) => material.kind === 'rider' && snapshot.links.some((link) =>
      link.subjectType === 'material' &&
      link.subjectId === material.id &&
      link.relation === 'belongs_to_project' &&
      link.targetId === selectedProject.id,
    ))
    : [];
  const selectedProjectCollection = selectedProjectCollections.find((collection) => collection.id === selectedProjectCollectionId && !collection.deletedAt) ?? null;
  const selectedCollectionMaterials = snapshot && selectedProjectCollection
    ? snapshot.materials.filter((material) => !material.deletedAt && material.kind !== 'chord' && material.kind !== 'tablature' && snapshot.links.some((link) =>
      link.subjectType === 'material' &&
      link.subjectId === material.id &&
      link.relation === 'in_collection' &&
      link.targetId === selectedProjectCollection.id,
    ))
    : [];

  const createCollection = async () => {
    if (!snapshot || !newCollectionName.trim()) return;
    const normalizedName = newCollectionName.trim().toLocaleLowerCase(language === 'en' ? 'en-US' : 'pt-BR');
    const hasDuplicate = snapshot.collections.some((item) => !item.deletedAt && item.name.trim().toLocaleLowerCase(language === 'en' ? 'en-US' : 'pt-BR') === normalizedName && !snapshot.links.some((link) => link.subjectType === 'project' && link.relation === 'contains' && link.targetType === 'collection' && link.targetId === item.id));
    if (hasDuplicate) { setError(text('Já existe uma pasta sem projeto com esse nome.', 'An unassigned folder with this name already exists.')); return; }
    const now = new Date().toISOString();
    const collection: CollectionRecord = {
      id: createId('collection'),
      name: newCollectionName.trim(),
      description: '',
      owner: { kind: 'local', id: 'local' },
      createdAt: now,
      updatedAt: now,
    };
    await commitSnapshot((current) => {
      const base = current ?? snapshot;
      return { ...base, collections: [...base.collections, collection] };
    });
    setNewCollectionName('');
  };

  const saveProjectThumbnail = async (file: File) => {
    const targetId = thumbnailTarget;
    const fallbackSnapshot = snapshot;
    if (!targetId || !fallbackSnapshot) return;
    if (!file.type.startsWith('image/')) {
      setError(text('Escolha um arquivo de imagem.', 'Choose an image file.'));
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setError(text('A imagem deve ter até 8 MB.', 'The image must be 8 MB or smaller.'));
      return;
    }
    try {
      const bitmap = await createImageBitmap(file);
      const cropSize = Math.min(bitmap.width, bitmap.height);
      const cropX = Math.round((bitmap.width - cropSize) / 2);
      const cropY = Math.round((bitmap.height - cropSize) / 2);
      const canvas = document.createElement('canvas');
      canvas.width = 1200;
      canvas.height = 1200;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Canvas indisponível.');
      context.drawImage(bitmap, cropX, cropY, cropSize, cropSize, 0, 0, 1200, 1200);
      bitmap.close();
      const coverDataUrl = canvas.toDataURL('image/jpeg', 0.82);
      const now = new Date().toISOString();
      await commitSnapshot((current) => current ? ({
        ...current,
        projects: current.projects.map((project) => project.id === targetId
          ? { ...project, metadata: { ...(project.metadata ?? {}), coverDataUrl }, updatedAt: now }
          : project),
      }) : fallbackSnapshot);
      setNotice(text('Miniatura do projeto atualizada.', 'Project thumbnail updated.'));
    } catch (cause) {
      setError(errorMessage(cause, 'Não foi possível processar a imagem.', 'Unable to process this image.'));
    } finally {
      setThumbnailTarget(null);
      if (thumbnailInputRef.current) thumbnailInputRef.current.value = '';
    }
  };

  const saveProjectCoverVariant = async (projectId: string, variant: number) => {
    const now = new Date().toISOString();
    await commitSnapshot((current) => current ? ({
      ...current,
      projects: current.projects.map((project) => project.id === projectId
        ? { ...project, metadata: { ...(project.metadata ?? {}), coverVariant: variant, coverPaletteVersion: PROJECT_COVER_PALETTE_VERSION }, updatedAt: now }
        : project),
    }) : snapshot!);
    setCoverPickerTarget(null);
    setNotice(text('Capa do projeto atualizada.', 'Project cover updated.'));
  };

  const removeProjectThumbnail = async (projectId: string) => {
    const fallbackSnapshot = snapshot;
    if (!fallbackSnapshot) return;
    const now = new Date().toISOString();
    await commitSnapshot((current) => current ? ({
      ...current,
      projects: current.projects.map((project) => {
        if (project.id !== projectId || !project.metadata) return project;
        const metadata = { ...project.metadata };
        delete metadata.coverDataUrl;
        return { ...project, metadata, updatedAt: now };
      }),
    }) : fallbackSnapshot);
    setThumbnailTarget(null);
    setNotice(text('Miniatura padrão restaurada.', 'Default thumbnail restored.'));
  };

  const createProject = async () => {
    const name = newProjectName.trim();
    if (!name || saving) return;
    if (snapshot?.projects.some((item) => !item.deletedAt && item.name.trim().toLocaleLowerCase(language === 'en' ? 'en-US' : 'pt-BR') === name.toLocaleLowerCase(language === 'en' ? 'en-US' : 'pt-BR'))) { setError(text('Já existe um projeto com esse nome.', 'A project with this name already exists.')); return; }
    const now = new Date().toISOString();
    const projectId = createId('project');
    const project: ProjectRecord = {
      id: projectId,
      name,
      description: '',
      kind: newProjectKind,
      owner: { kind: 'local', id: 'local' },
      createdAt: now,
      updatedAt: now,
      metadata: { coverVariant: chooseAvailableProjectCoverVariant(snapshot?.projects ?? [], projectId), coverPaletteVersion: PROJECT_COVER_PALETTE_VERSION },
    };
    const emptyWorkspace = migrateCifraLabWorkspace(
      { folders: [], chords: [], tablatures: [] },
      { now },
    );
    try {
      await commitSnapshot((current) => {
        const base = current ?? snapshot ?? emptyWorkspace;
        return {
          ...base,
          workspace: { ...base.workspace, updatedAt: now },
          projects: [...base.projects, project],
        };
      });
    } catch {
      return;
    }
    setNewProjectName('');
    setSelectedProjectId(project.id);
    setSelectedProjectCollectionId(null);
    setSection('projects');
    globalThis.window.top?.postMessage({ type: 'NAVARRO_SELECT_PROJECT', projectId: project.id }, globalThis.window.location.origin);
  };

  const createProjectCollection = async (projectId: string) => {
    if (!snapshot || !newProjectCollectionName.trim()) return;
    const normalizedName = newProjectCollectionName.trim().toLocaleLowerCase(language === 'en' ? 'en-US' : 'pt-BR');
    const hasDuplicate = snapshot.collections.some((item) => !item.deletedAt && item.name.trim().toLocaleLowerCase(language === 'en' ? 'en-US' : 'pt-BR') === normalizedName && snapshot.links.some((link) => link.subjectType === 'project' && link.subjectId === projectId && link.relation === 'contains' && link.targetType === 'collection' && link.targetId === item.id));
    if (hasDuplicate) { setError(text('Já existe uma pasta com esse nome neste projeto.', 'A folder with this name already exists in this project.')); return; }
    const now = new Date().toISOString();
    const collection: CollectionRecord = {
      id: createId('collection'),
      name: newProjectCollectionName.trim(),
      description: '',
      owner: { kind: 'local', id: 'local' },
      createdAt: now,
      updatedAt: now,
    };
    const link: WorkspaceLink = {
      id: createId('link'),
      subjectType: 'project',
      subjectId: projectId,
      relation: 'contains',
      targetType: 'collection',
      targetId: collection.id,
      createdAt: now,
    };
    await commitSnapshot((current) => {
      const base = current ?? snapshot;
      return {
        ...base,
        collections: [...base.collections, collection],
        links: [...base.links, link],
      };
    });
    setNewProjectCollectionName('');
    setSelectedProjectCollectionId(collection.id);
  };

  const addToProject = async (materialId: string, projectId: string) => {
    if (!snapshot || !projectId || projectId === 'all') return;
    const link: WorkspaceLink = {
      id: createId('link'),
      subjectType: 'material',
      subjectId: materialId,
      relation: 'belongs_to_project',
      targetType: 'project',
      targetId: projectId,
      createdAt: new Date().toISOString(),
    };
    await commitSnapshot((current) => {
      if (!current) return snapshot;
      const exists = current.links.some((item) =>
        item.subjectType === 'material' && item.subjectId === materialId &&
        item.relation === 'belongs_to_project' && item.targetId === projectId,
      );
      return exists ? current : { ...current, projects: current.projects.map((project) => project.id === projectId ? { ...project, updatedAt: link.createdAt } : project), links: [...current.links, link] };
    });
  };

  const removeFromProject = async (materialId: string, projectId: string) => {
    if (!snapshot) return;
    await commitSnapshot((current) => {
      if (!current) return snapshot;
      const projectCollectionIds = new Set(current.links.filter((link) => link.subjectType === 'project' && link.subjectId === projectId && link.relation === 'contains' && link.targetType === 'collection').map((link) => link.targetId));
      return { ...current, links: current.links.filter((link) => !(link.subjectType === 'material' && link.subjectId === materialId && ((link.relation === 'belongs_to_project' && link.targetId === projectId) || (link.relation === 'in_collection' && projectCollectionIds.has(link.targetId))))) };
    });
    setNotice(text('Documento desvinculado do projeto. O original continua na Biblioteca.', 'Document unlinked from the project. The original remains in the Library.'));
  };

  const duplicateMaterial = async (material: MaterialRecord) => {
    if (!snapshot || material.deletedAt || saving) return;
    const now = new Date().toISOString();
    const duplicate: MaterialRecord = { ...material, id: createId('material'), title: text('Cópia de ', 'Copy of ') + material.title, tags: [...material.tags], createdAt: now, updatedAt: now, revision: 1, content: JSON.parse(JSON.stringify(material.content)) as MaterialRecord['content'], deletedAt: undefined };
    const copiedLinks = snapshot.links.filter((link) => link.subjectType === 'material' && link.subjectId === material.id).map((link) => ({ ...link, id: createId('link'), subjectId: duplicate.id, createdAt: now }));
    try {
      await commitSnapshot((current) => current ? ({ ...current, materials: [duplicate, ...current.materials], links: [...current.links, ...copiedLinks] }) : snapshot);
      setNotice(text('Documento duplicado e mantido nas mesmas coleções e projetos.', 'Document duplicated and kept in the same collections and projects.'));
    } catch { /* commitSnapshot displays the storage error. */ }
  };

  const exportEntireWorkspace = async () => {
    const store = storeRef.current;
    if (!store) return;
    setExporting(true);
    setError(null);
    try {
      const serialized = await store.exportBackup('0.0.0');
      const blob = new Blob([serialized], { type: 'application/vnd.navarro.workspace+json' });
      const url = globalThis.URL.createObjectURL(blob);
      const anchor = globalThis.document.createElement('a');
      anchor.href = url;
      anchor.download = `navarro-biblioteca-${new Date().toISOString().slice(0, 10)}.navarro.json`;
      anchor.click();
      globalThis.URL.revokeObjectURL(url);
    } catch (cause) {
      setError(errorMessage(cause, 'Não foi possível exportar a Biblioteca.', 'Unable to export the library.'));
    } finally {
      setExporting(false);
    }
  };

  const addToCollection = async (materialId: string, collectionId: string) => {
    if (!snapshot || !collectionId || collectionId === 'all') return;
    const link: WorkspaceLink = {
      id: createId('link'),
      subjectType: 'material',
      subjectId: materialId,
      relation: 'in_collection',
      targetType: 'collection',
      targetId: collectionId,
      createdAt: new Date().toISOString(),
    };
    await commitSnapshot((current) => {
      if (!current) return snapshot;
      const exists = current.links.some((item) =>
        item.subjectType === 'material' && item.subjectId === materialId &&
        item.relation === 'in_collection' && item.targetId === collectionId,
      );
      return exists ? current : { ...current, collections: current.collections.map((collection) => collection.id === collectionId ? { ...collection, updatedAt: link.createdAt } : collection), links: [...current.links, link] };
    });
  };

  const removeFromCollection = async (materialId: string, collectionId: string) => {
    if (!snapshot) return;
    await commitSnapshot((current) => current ? ({
      ...current,
      links: current.links.filter((link) =>
        !(link.subjectType === 'material' && link.subjectId === materialId &&
          link.relation === 'in_collection' && link.targetId === collectionId),
      ),
    }) : snapshot);
  };

  const moveToTrash = async (material: MaterialRecord) => {
    if (!snapshot) return;
    const now = new Date().toISOString();
    await commitSnapshot((current) => {
      if (!current || current.trash.some((entry) => entry.entityType === 'material' && entry.entityId === material.id)) {
        return current ?? snapshot;
      }
      const previousLinks = current.links.filter((link) =>
        link.subjectType === 'material' && link.subjectId === material.id,
      );
      const entry: TrashEntry = {
        id: createId('trash'),
        entityType: 'material',
        entityId: material.id,
        deletedAt: now,
        previousLinks,
      };
      return {
        ...current,
        materials: current.materials.map((item) => item.id === material.id ? { ...item, deletedAt: now } : item),
        links: current.links.filter((link) => !previousLinks.some((previous) => previous.id === link.id)),
        trash: [...current.trash, entry],
      };
    });
  };

  const saveRename = async () => {
    if (!renameTarget || !snapshot) return;
    const name = renameTarget.name.trim();
    if (!name) { setRenameError(text('Informe um nome para continuar.', 'Enter a name to continue.')); return; }
    const normalized = name.toLocaleLowerCase(language === 'en' ? 'en-US' : 'pt-BR');
    if (renameTarget.type === 'project') {
      const duplicate = snapshot.projects.some((item) => !item.deletedAt && item.id !== renameTarget.id && item.name.trim().toLocaleLowerCase(language === 'en' ? 'en-US' : 'pt-BR') === normalized);
      if (duplicate) { setRenameError(text('Já existe um projeto com esse nome.', 'A project with this name already exists.')); return; }
    } else if (renameTarget.type === 'collection') {
      const parentIds = snapshot.links.filter((link) => link.subjectType === 'project' && link.relation === 'contains' && link.targetType === 'collection' && link.targetId === renameTarget.id).map((link) => link.subjectId);
      const duplicate = snapshot.collections.some((item) => {
        if (item.deletedAt || item.id === renameTarget.id || item.name.trim().toLocaleLowerCase(language === 'en' ? 'en-US' : 'pt-BR') !== normalized) return false;
        const otherParentIds = snapshot.links.filter((link) => link.subjectType === 'project' && link.relation === 'contains' && link.targetType === 'collection' && link.targetId === item.id).map((link) => link.subjectId);
        return parentIds.length === 0 ? otherParentIds.length === 0 : parentIds.some((id) => otherParentIds.includes(id));
      });
      if (duplicate) { setRenameError(text('Já existe uma pasta com esse nome neste projeto.', 'A folder with this name already exists in this project.')); return; }
    }
    const now = new Date().toISOString();
    try {
      await commitSnapshot((current) => {
        if (!current) return snapshot;
        if (renameTarget.type === 'project') return { ...current, projects: current.projects.map((item) => item.id === renameTarget.id ? { ...item, name, updatedAt: now } : item) };
        if (renameTarget.type === 'collection') return { ...current, collections: current.collections.map((item) => item.id === renameTarget.id ? { ...item, name, updatedAt: now } : item) };
        return { ...current, materials: current.materials.map((item) => item.id === renameTarget.id ? { ...item, title: name, updatedAt: now, revision: item.revision + 1 } : item) };
      });
      setRenameTarget(null); setRenameError(null); setNotice(text('Nome atualizado.', 'Name updated.'));
    } catch { /* commitSnapshot displays the storage error. */ }
  };

  const moveProjectToTrash = async (project: ProjectRecord) => {
    if (!snapshot) return;
    const collectionIds = snapshot.links.filter((link) => link.subjectType === 'project' && link.subjectId === project.id && link.relation === 'contains' && link.targetType === 'collection').map((link) => link.targetId);
    const collectionIdSet = new Set(collectionIds);
    const materialIds = new Set(snapshot.links.filter((link) => (link.relation === 'belongs_to_project' && link.targetId === project.id) || (link.relation === 'in_collection' && collectionIdSet.has(link.targetId))).map((link) => link.subjectId));
    const message = text('Mover "' + project.name + '" para a Lixeira? ' + collectionIds.length + ' pasta(s) também serão movidas. Os ' + materialIds.size + ' documento(s) continuarão na Biblioteca, mas serão desvinculados deste projeto. Você poderá restaurar o projeto depois.', 'Move "' + project.name + '" to Trash? Its ' + collectionIds.length + ' folder(s) will move with it. The ' + materialIds.size + ' document(s) will remain in the Library but will be unlinked from this project. You can restore the project later.');
    const now = new Date().toISOString();
    try {
      await commitSnapshot((current) => {
        if (!current || current.trash.some((entry) => entry.entityType === 'project' && entry.entityId === project.id)) return current ?? snapshot;
        const ids = new Set(current.links.filter((link) => link.subjectType === 'project' && link.subjectId === project.id && link.relation === 'contains' && link.targetType === 'collection').map((link) => link.targetId));
        const previousLinks = current.links.filter((link) => (link.subjectType === 'project' && link.subjectId === project.id) || (link.targetType === 'project' && link.targetId === project.id) || (link.targetType === 'collection' && ids.has(link.targetId)));
        const entry: TrashEntry = { id: createId('trash'), entityType: 'project', entityId: project.id, deletedAt: now, previousLinks };
        return { ...current, projects: current.projects.map((item) => item.id === project.id ? { ...item, deletedAt: now, updatedAt: now } : item), collections: current.collections.map((item) => ids.has(item.id) ? { ...item, deletedAt: now, updatedAt: now } : item), links: current.links.filter((link) => !previousLinks.some((previous) => previous.id === link.id)), trash: [...current.trash, entry] };
      });
      if (selectedProjectId === project.id) { setSelectedProjectId(null); setSelectedProjectCollectionId(null); globalThis.window.top?.postMessage({ type: 'NAVARRO_SELECT_PROJECT', projectId: null }, globalThis.window.location.origin); }
      setNotice(text('Projeto movido para a Lixeira. Os documentos foram preservados.', 'Project moved to Trash. Documents were preserved.'));
    } catch { /* commitSnapshot displays the storage error. */ }
  };

  const moveCollectionToTrash = async (collection: CollectionRecord) => {
    if (!snapshot) return;
    const itemCount = snapshot.links.filter((link) => link.subjectType === 'material' && link.relation === 'in_collection' && link.targetId === collection.id).length;
    const now = new Date().toISOString();
    try {
      await commitSnapshot((current) => {
        if (!current || current.trash.some((entry) => entry.entityType === 'collection' && entry.entityId === collection.id)) return current ?? snapshot;
        const previousLinks = current.links.filter((link) => (link.subjectType === 'project' && link.relation === 'contains' && link.targetId === collection.id) || (link.targetType === 'collection' && link.targetId === collection.id));
        const entry: TrashEntry = { id: createId('trash'), entityType: 'collection', entityId: collection.id, deletedAt: now, previousLinks };
        return { ...current, collections: current.collections.map((item) => item.id === collection.id ? { ...item, deletedAt: now, updatedAt: now } : item), links: current.links.filter((link) => !previousLinks.some((previous) => previous.id === link.id)), trash: [...current.trash, entry] };
      });
      if (selectedProjectCollectionId === collection.id) setSelectedProjectCollectionId(null);
      setNotice(text('Pasta movida para a Lixeira. Os documentos foram preservados.', 'Folder moved to Trash. Documents were preserved.'));
    } catch { /* commitSnapshot displays the storage error. */ }
  };

  const restoreTrashEntry = async (entry: TrashEntry) => {
    if (!snapshot) return;
    try {
      await commitSnapshot((current) => {
        if (!current) return snapshot;
        const restoredLinks = entry.previousLinks.filter((link) => !current.links.some((existing) => existing.id === link.id));
        if (entry.entityType === 'material') return { ...current, materials: current.materials.map((item) => item.id === entry.entityId ? { ...item, deletedAt: undefined } : item), links: [...current.links, ...restoredLinks], trash: current.trash.filter((item) => item.id !== entry.id) };
        if (entry.entityType === 'collection') return { ...current, collections: current.collections.map((item) => item.id === entry.entityId ? { ...item, deletedAt: undefined } : item), links: [...current.links, ...restoredLinks], trash: current.trash.filter((item) => item.id !== entry.id) };
        const childCollectionIds = new Set(entry.previousLinks.filter((link) => link.subjectType === 'project' && link.relation === 'contains' && link.targetType === 'collection').map((link) => link.targetId));
        return { ...current, projects: current.projects.map((item) => item.id === entry.entityId ? { ...item, deletedAt: undefined } : item), collections: current.collections.map((item) => childCollectionIds.has(item.id) ? { ...item, deletedAt: undefined } : item), links: [...current.links, ...restoredLinks], trash: current.trash.filter((item) => item.id !== entry.id) };
      });
      setNotice(text('Item restaurado.', 'Item restored.'));
    } catch { /* commitSnapshot displays the storage error. */ }
  };

  const permanentlyDeleteTrashEntry = async (entry: TrashEntry) => {
    if (!snapshot) return;
    try {
      await commitSnapshot((current) => {
        if (!current) return snapshot;
        if (entry.entityType === 'material') return { ...current, materials: current.materials.filter((item) => item.id !== entry.entityId), links: current.links.filter((link) => link.subjectId !== entry.entityId && link.targetId !== entry.entityId), trash: current.trash.filter((item) => item.id !== entry.id).map((item) => ({ ...item, previousLinks: item.previousLinks.filter((link) => link.subjectId !== entry.entityId && link.targetId !== entry.entityId) })) };
        if (entry.entityType === 'collection') return { ...current, collections: current.collections.filter((item) => item.id !== entry.entityId), links: current.links.filter((link) => link.subjectId !== entry.entityId && link.targetId !== entry.entityId), trash: current.trash.filter((item) => item.id !== entry.id).map((item) => ({ ...item, previousLinks: item.previousLinks.filter((link) => link.subjectId !== entry.entityId && link.targetId !== entry.entityId) })) };
        const childCollectionIds = new Set(entry.previousLinks.filter((link) => link.subjectType === 'project' && link.relation === 'contains' && link.targetType === 'collection').map((link) => link.targetId));
        for (const otherEntry of current.trash) {
          if (otherEntry.entityType === 'collection') {
            for (const link of otherEntry.previousLinks) if (link.subjectType === 'project' && link.subjectId === entry.entityId && link.relation === 'contains' && link.targetType === 'collection') childCollectionIds.add(link.targetId);
          }
        }
        return { ...current, projects: current.projects.filter((item) => item.id !== entry.entityId), collections: current.collections.filter((item) => !childCollectionIds.has(item.id)), links: current.links.filter((link) => link.subjectId !== entry.entityId && link.targetId !== entry.entityId && !childCollectionIds.has(link.subjectId) && !childCollectionIds.has(link.targetId)), trash: current.trash.filter((item) => item.id !== entry.id && !(item.entityType === 'collection' && childCollectionIds.has(item.entityId))).map((item) => ({ ...item, previousLinks: item.previousLinks.filter((link) => link.subjectId !== entry.entityId && link.targetId !== entry.entityId && !childCollectionIds.has(link.subjectId) && !childCollectionIds.has(link.targetId)) })) };
      });
      if (entry.entityType === 'project') { try { globalThis.localStorage.removeItem(getProjectRiderStorageKey(entry.entityId)); } catch { /* local storage may be unavailable. */ } }
      setNotice(text('Item excluído definitivamente.', 'Item permanently deleted.'));
    } catch { /* commitSnapshot displays the storage error. */ }
  };

  const requestMoveProjectToTrash = (project: ProjectRecord) => {
    const collectionIds = snapshot?.links.filter((link) => link.subjectType === 'project' && link.subjectId === project.id && link.relation === 'contains' && link.targetType === 'collection').map((link) => link.targetId) ?? [];
    const collectionIdSet = new Set(collectionIds);
    const materialIds = new Set((snapshot?.links ?? []).filter((link) => (link.relation === 'belongs_to_project' && link.targetId === project.id) || (link.relation === 'in_collection' && collectionIdSet.has(link.targetId))).map((link) => link.subjectId));
    setConfirmation({
      title: text('Mover projeto para a Lixeira?', 'Move project to Trash?'),
      description: text('Mover "' + project.name + '" e ' + collectionIds.length + ' pasta(s) para a Lixeira? Os ' + materialIds.size + ' documento(s) serão preservados na Biblioteca e desvinculados. Você poderá restaurar o projeto depois.', 'Move "' + project.name + '" and its ' + collectionIds.length + ' folder(s) to Trash? The ' + materialIds.size + ' document(s) will remain in the Library, unlinked. You can restore the project later.'),
      confirmLabel: text('Mover para a Lixeira', 'Move to Trash'),
      onConfirm: () => { void moveProjectToTrash(project); },
    });
  };

  const requestMoveMaterialToTrash = (material: MaterialRecord) => {
    setConfirmation({
      title: text('Mover documento para a Lixeira?', 'Move document to Trash?'),
      description: text('Mover "' + material.title + '" para a Lixeira? Você poderá restaurá-lo depois.', 'Move "' + material.title + '" to Trash? You can restore it later.'),
      confirmLabel: text('Mover para a Lixeira', 'Move to Trash'),
      onConfirm: () => { void moveToTrash(material); },
    });
  };

  const requestMoveCollectionToTrash = (collection: CollectionRecord) => {
    const itemCount = snapshot?.links.filter((link) => link.subjectType === 'material' && link.relation === 'in_collection' && link.targetId === collection.id).length ?? 0;
    setConfirmation({
      title: text('Mover pasta para a Lixeira?', 'Move folder to Trash?'),
      description: text('Mover "' + collection.name + '" para a Lixeira? Os ' + itemCount + ' documento(s) continuarão na Biblioteca, mas deixarão de pertencer a esta pasta. A pasta poderá ser restaurada.', 'Move "' + collection.name + '" to Trash? Its ' + itemCount + ' document(s) will remain in the Library but will be unfiled. The folder can be restored.'),
      confirmLabel: text('Mover para a Lixeira', 'Move to Trash'),
      onConfirm: () => { void moveCollectionToTrash(collection); },
    });
  };

  const requestPermanentDeleteTrashEntry = (entry: TrashEntry) => {
    const record = entry.entityType === 'material' ? snapshot?.materials.find((item) => item.id === entry.entityId) : entry.entityType === 'collection' ? snapshot?.collections.find((item) => item.id === entry.entityId) : snapshot?.projects.find((item) => item.id === entry.entityId);
    const name = entry.entityType === 'material' ? (record as MaterialRecord | undefined)?.title : (record as CollectionRecord | ProjectRecord | undefined)?.name;
    setConfirmation({
      title: text('Excluir definitivamente?', 'Delete permanently?'),
      description: text('Excluir "' + (name ?? 'item') + '" definitivamente? Esta ação não poderá ser desfeita.', 'Permanently delete "' + (name ?? 'item') + '"? This cannot be undone.'),
      confirmLabel: text('Excluir definitivamente', 'Delete permanently'),
      onConfirm: () => { void permanentlyDeleteTrashEntry(entry); },
    });
  };

  const requestPermanentDeleteProject = (entry: TrashEntry) => {
    const project = snapshot?.projects.find((item) => item.id === entry.entityId);
    if (!project || entry.entityType !== 'project') return;
    const childCollectionIds = new Set(entry.previousLinks
      .filter((link) => link.subjectType === 'project' && link.relation === 'contains' && link.targetType === 'collection')
      .map((link) => link.targetId));
    const documentCount = new Set(entry.previousLinks
      .filter((link) => link.subjectType === 'material' && (
        (link.relation === 'belongs_to_project' && link.targetId === project.id) ||
        (link.relation === 'in_collection' && childCollectionIds.has(link.targetId))
      ))
      .map((link) => link.subjectId)).size;
    setConfirmation({
      title: text('Excluir projeto definitivamente?', 'Delete project permanently?'),
      description: text(
        'Excluir "' + project.name + '" e suas ' + childCollectionIds.size + ' pasta(s) definitivamente? Os ' + documentCount + ' documento(s) serão preservados na Biblioteca, sem vínculo com o projeto. Esta ação não poderá ser desfeita.',
        'Permanently delete "' + project.name + '" and its ' + childCollectionIds.size + ' folder(s)? The ' + documentCount + ' document(s) will remain in the Library, unlinked from the project. This cannot be undone.'
      ),
      confirmLabel: text('Excluir projeto', 'Delete project'),
      onConfirm: () => { void permanentlyDeleteTrashEntry(entry); },
    });
  };

  const requestMoveSelectedToTrash = () => {
    if (selectedMaterialIds.length === 0) return;
    setConfirmation({
      title: text('Mover documentos para a Lixeira?', 'Move documents to Trash?'),
      description: text('Mover ' + selectedMaterialIds.length + ' documento(s) para a Lixeira? Você poderá restaurá-los depois.', 'Move ' + selectedMaterialIds.length + ' document(s) to Trash? You can restore them later.'),
      confirmLabel: text('Mover para a Lixeira', 'Move to Trash'),
      onConfirm: () => { void moveSelectedToTrash(); },
    });
  };

  const moveSelectedToCollection = async () => {
    if (!snapshot || !bulkCollectionTarget || selectedMaterialIds.length === 0) return;
    const ids = new Set(selectedMaterialIds); const now = new Date().toISOString();
    try {
      await commitSnapshot((current) => {
        if (!current) return snapshot;
        const parentProjectId = current.links.find((link) => link.subjectType === 'project' && link.relation === 'contains' && link.targetType === 'collection' && link.targetId === bulkCollectionTarget)?.subjectId;
        const nextLinks = current.links.filter((link) => !(link.subjectType === 'material' && ids.has(link.subjectId) && (link.relation === 'in_collection' || (parentProjectId && link.relation === 'belongs_to_project'))));
        for (const id of selectedMaterialIds) {
          nextLinks.push({ id: createId('link'), subjectType: 'material', subjectId: id, relation: 'in_collection', targetType: 'collection', targetId: bulkCollectionTarget, createdAt: now });
          if (parentProjectId) nextLinks.push({ id: createId('link'), subjectType: 'material', subjectId: id, relation: 'belongs_to_project', targetType: 'project', targetId: parentProjectId, createdAt: now });
        }
        return { ...current, collections: current.collections.map((collection) => collection.id === bulkCollectionTarget ? { ...collection, updatedAt: now } : collection), projects: parentProjectId ? current.projects.map((project) => project.id === parentProjectId ? { ...project, updatedAt: now } : project) : current.projects, links: nextLinks };
      });
      setSelectedMaterialIds([]); setBulkCollectionTarget(''); setNotice(text('Documentos movidos para a pasta.', 'Documents moved to folder.'));
    } catch { /* commitSnapshot displays the storage error. */ }
  };

  const moveSelectedToProject = async () => {
    if (!snapshot || !bulkProjectTarget || selectedMaterialIds.length === 0) return;
    const ids = new Set(selectedMaterialIds); const now = new Date().toISOString();
    try {
      await commitSnapshot((current) => {
        if (!current) return snapshot;
        const otherProjectCollectionIds = new Set(current.links.filter((link) => link.subjectType === 'project' && link.subjectId !== bulkProjectTarget && link.relation === 'contains' && link.targetType === 'collection').map((link) => link.targetId));
        const nextLinks = current.links.filter((link) => !(link.subjectType === 'material' && ids.has(link.subjectId) && (link.relation === 'belongs_to_project' || (link.relation === 'in_collection' && otherProjectCollectionIds.has(link.targetId)))));
        for (const id of selectedMaterialIds) nextLinks.push({ id: createId('link'), subjectType: 'material', subjectId: id, relation: 'belongs_to_project', targetType: 'project', targetId: bulkProjectTarget, createdAt: now });
        return { ...current, projects: current.projects.map((project) => project.id === bulkProjectTarget ? { ...project, updatedAt: now } : project), links: nextLinks };
      });
      setSelectedMaterialIds([]); setBulkProjectTarget(''); setNotice(text('Documentos movidos para o projeto.', 'Documents moved to project.'));
    } catch { /* commitSnapshot displays the storage error. */ }
  };

  const moveSelectedToTrash = async () => {
    if (!snapshot || selectedMaterialIds.length === 0) return;
    const now = new Date().toISOString(); const ids = new Set(selectedMaterialIds);
    try {
      await commitSnapshot((current) => {
        if (!current) return snapshot;
        const entries = current.materials.filter((item) => ids.has(item.id) && !item.deletedAt).map((item) => { const previousLinks = current.links.filter((link) => link.subjectType === 'material' && link.subjectId === item.id); return { id: createId('trash'), entityType: 'material' as const, entityId: item.id, deletedAt: now, previousLinks }; });
        const removedLinkIds = new Set(entries.flatMap((entry) => entry.previousLinks.map((link) => link.id)));
        return { ...current, materials: current.materials.map((item) => ids.has(item.id) ? { ...item, deletedAt: now } : item), links: current.links.filter((link) => !removedLinkIds.has(link.id)), trash: [...current.trash, ...entries] };
      });
      setSelectedMaterialIds([]); setNotice(text('Documentos movidos para a Lixeira.', 'Documents moved to Trash.'));
    } catch { /* commitSnapshot displays the storage error. */ }
  };

  const toggleMaterialSelection = (materialId: string) => { setSelectedMaterialIds((current) => current.includes(materialId) ? current.filter((id) => id !== materialId) : [...current, materialId]); };

  const openMaterial = (material: MaterialRecord, collectionId?: string) => {
    if (material.kind !== 'song') return;
    const linkedCollectionId = collectionId ?? snapshot?.links.find((link) => link.subjectType === 'material' && link.subjectId === material.id && link.relation === 'in_collection')?.targetId;
    onOpenSong(material, linkedCollectionId, section, linkedCollectionId ?? null);
  };

  const sectionButton = (value: LibrarySection, label: string) => (
    <button
      type="button"
      onClick={() => { setSection(value); setSelectedMaterialIds([]); setBulkCollectionTarget(''); setBulkProjectTarget(''); }}
      className={`px-3 py-2 text-sm rounded-lg transition-colors ${section === value
        ? 'bg-[var(--studio-accent-soft)] text-[var(--studio-accent-text)] border border-[var(--studio-accent-border)]'
        : 'text-[var(--studio-muted)] hover:bg-[var(--studio-subtle)]'}`}
    >
      {label}
    </button>
  );

  if (loading) {
    return <div className="studio-card p-10 text-center text-sm text-[var(--studio-muted)]">{text('Abrindo Biblioteca...', 'Opening library...')}</div>;
  }

  if (!snapshot && !preview) {
    return (
      <section className="mx-auto max-w-3xl space-y-5">
        <header className="space-y-2">
          <h2 className="text-xl font-semibold text-[var(--studio-text)]">{text('Sua Biblioteca', 'Library')}</h2>
          <p className="max-w-2xl text-sm leading-6 text-[var(--studio-muted)]">
            {text('Comece criando um projeto. Depois, você poderá reunir músicas, documentos CifraLab e um Rider Técnico no mesmo espaço.', 'Start by creating a project. You can then bring songs, CifraLab documents, and a technical rider together in one place.')}
          </p>
        </header>

        <form
          className="studio-card space-y-4 p-4 sm:p-5"
          onSubmit={(event) => {
            event.preventDefault();
            void createProject();
          }}
        >
          <div className="space-y-1.5">
            <label htmlFor="navarro-first-project-name" className="block text-sm font-medium text-[var(--studio-text)]">
              {text('Nome do projeto', 'Project name')}
            </label>
            <input
              id="navarro-first-project-name"
              value={newProjectName}
              onChange={(event) => setNewProjectName(event.target.value)}
              placeholder={text("Ex.: Turnê de verão", "e.g. Summer tour")}
              required
              aria-describedby="navarro-first-project-help"
              className="min-h-11 w-full rounded-lg border border-[var(--studio-border)] bg-[var(--studio-bg)] px-3 py-2 text-sm text-[var(--studio-text)]"
            />
            <p id="navarro-first-project-help" className="text-xs leading-5 text-[var(--studio-muted)]">
              {text('Você pode adicionar músicas, coleções e o Rider depois.', 'You can add songs, collections, and a rider later.')}
            </p>
          </div>

          <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
            <div className="space-y-1.5">
              <label htmlFor="navarro-first-project-kind" className="block text-sm font-medium text-[var(--studio-text)]">
                {text('Tipo de projeto', 'Project type')}
              </label>
              <select
                id="navarro-first-project-kind"
                value={newProjectKind}
                onChange={(event) => setNewProjectKind(event.target.value as ProjectKind)}
                className="min-h-11 w-full rounded-lg border border-[var(--studio-border)] bg-[var(--studio-bg)] px-3 py-2 text-sm text-[var(--studio-text)]"
              >
                <option value="show">Show</option>
                <option value="band">{text("Banda", "Band")}</option>
                <option value="recording">{text("Gravação", "Recording")}</option>
                <option value="practice">{text("Ensaio", "Rehearsal")}</option>
                <option value="other">{text("Outro", "Other")}</option>
              </select>
            </div>
            <button type="submit" disabled={saving} className="studio-btn-accent inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold disabled:opacity-50 sm:w-auto">
              <Plus className="h-4 w-4" aria-hidden="true" />
              {saving ? text('Criando...', 'Creating...') : text('Criar projeto', 'Create project')}
            </button>
          </div>
        </form>

        <div className="flex flex-col gap-2 border-t border-[var(--studio-border)] pt-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-[var(--studio-muted)]">{text('Já tem materiais guardados neste dispositivo?', 'Already have materials saved on this device?')}</p>
          <button type="button" onClick={() => void prepareImport()} className="inline-flex min-h-10 items-center gap-2 self-start text-sm font-medium text-[var(--studio-accent-text)] underline decoration-[var(--studio-accent-border)] underline-offset-4 hover:text-[var(--studio-text)]">
            <FolderPlus className="h-4 w-4" aria-hidden="true" />
            {text('Importar materiais existentes', 'Import existing materials')}
          </button>
        </div>

        {error && <p role="alert" className="text-sm text-red-500">{error}</p>}
      </section>
    );
  }

  if (preview) {
    return (
      <section className="studio-card p-6 sm:p-8 max-w-3xl mx-auto">
        <div className="flex items-center justify-between gap-3 mb-5">
          <div>
            <p className="text-xs uppercase tracking-wider text-[var(--studio-muted)]">{text('Revisão antes de importar', 'Review before import')}</p>
            <h2 className="text-xl font-semibold text-[var(--studio-text)] mt-1">{text('O que entrará na Biblioteca', 'What will be added to the library')}</h2>
          </div>
          <button type="button" onClick={() => setPreview(null)} aria-label={text("Cancelar importação", "Cancel import")} className="p-2 rounded-lg hover:bg-[var(--studio-subtle)]">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-5">
          <div className="rounded-xl border border-[var(--studio-border)] p-4"><p className="text-2xl font-semibold">{preview.materials.length}</p><p className="text-xs text-[var(--studio-muted)]">{text('Materiais', 'Items')}</p></div>
          <div className="rounded-xl border border-[var(--studio-border)] p-4"><p className="text-2xl font-semibold">{preview.collections.length}</p><p className="text-xs text-[var(--studio-muted)]">{text('Coleções', 'Collections')}</p></div>
          <div className="rounded-xl border border-[var(--studio-border)] p-4"><p className="text-2xl font-semibold">{preview.materials.filter((item) => item.kind === 'rider').length}</p><p className="text-xs text-[var(--studio-muted)]">Riders</p></div>
        </div>
        <ul className="space-y-2 mb-6 max-h-64 overflow-y-auto">
          {preview.materials.map((item) => (
            <li key={item.id} className="flex items-center justify-between gap-3 text-sm border-b border-[var(--studio-border)] pb-2">
              <span className="truncate text-[var(--studio-text)]">{item.title}</span>
              <span className="text-xs text-[var(--studio-muted)] shrink-0">{typeLabels[item.kind] ?? text('Material', 'Item')}</span>
            </li>
          ))}
        </ul>
        <p className="text-xs leading-5 text-[var(--studio-muted)] mb-5">
          {text('A importação cria uma cópia na Biblioteca local. Os dados originais do CifraLab e do Rider serão mantidos. A mesma música ou material não será duplicado quando for atualizado.', 'Importing creates a copy in the local library. Original CifraLab and Rider data will be kept. The same song or item will not be duplicated when it is updated.')}
        </p>
        {error && <p role="alert" className="text-sm text-red-500 mb-3">{error}</p>}
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => void confirmImport()} disabled={saving} className="px-4 py-2.5 rounded-lg bg-[var(--studio-text)] text-[var(--studio-surface)] text-sm font-medium disabled:opacity-50">
            {saving ? text('Importando...', 'Importing...') : text('Confirmar importação', 'Confirm import')}
          </button>
          <button type="button" onClick={() => setPreview(null)} className="px-4 py-2.5 rounded-lg border border-[var(--studio-border)] text-sm">{text('Voltar', 'Back')}</button>
        </div>
      </section>
    );
  }

  const collectionName = (id: string) => snapshot?.collections.find((item) => item.id === id)?.name ?? text('Coleção', 'Collection');
  const renderMaterial = (material: MaterialRecord) => {
    const itemLinks = snapshot?.links.filter((link) =>
      link.subjectType === 'material' && link.subjectId === material.id && link.relation === 'in_collection',
    ) ?? [];
    const directProjectIds = (snapshot?.links ?? []).filter((link) =>
      link.subjectType === 'material' && link.subjectId === material.id && link.relation === 'belongs_to_project',
    ).map((link) => link.targetId);
    const collectionIds = itemLinks.map((link) => link.targetId);
    const inheritedProjectIds = (snapshot?.links ?? []).filter((link) =>
      link.subjectType === 'project' && link.relation === 'contains' && link.targetType === 'collection' && collectionIds.includes(link.targetId),
    ).map((link) => link.subjectId);
    const linkedProjectIds = [...new Set([...directProjectIds, ...inheritedProjectIds])];
    const inTrash = Boolean(material.deletedAt);
    const externalMusicUrl = getExternalMusicUrl(material);
    return (
      <article key={material.id} className="rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface)] p-4 min-w-0">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-2">
            {section === 'all' && !inTrash && <input type="checkbox" checked={selectedMaterialIds.includes(material.id)} onChange={() => toggleMaterialSelection(material.id)} aria-label={text('Selecionar ' + material.title, 'Select ' + material.title)} className="mt-1 h-4 w-4 accent-[var(--studio-accent)]" />}
            <div className="min-w-0">
              <p className="text-[10px] uppercase tracking-wider text-[var(--studio-muted)]">{typeLabels[material.kind] ?? text('Material', 'Item')}</p>
              <h3 className="font-medium text-sm text-[var(--studio-text)] mt-1 truncate">{material.title}</h3>
              {material.artist && <p className="text-xs text-[var(--studio-muted)] mt-1 truncate">{material.artist}</p>}
              {externalMusicUrl && <a href={externalMusicUrl} target="_blank" rel="noreferrer" onClick={(event) => event.stopPropagation()} className="mt-2 inline-flex items-center gap-1 text-xs text-[var(--studio-accent-text)] hover:underline"><ExternalLink className="h-3 w-3" />{text('Abrir música', 'Open track')}</a>}
            </div>
          </div>
          <span className="text-[10px] text-[var(--studio-muted)] shrink-0">{formatDate(material.updatedAt, language)}</span>
        </div>
        {(itemLinks.length > 0 || linkedProjectIds.length > 0) && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {itemLinks.map((link) => (
              <span key={link.id} className="inline-flex items-center gap-1 rounded-full bg-[var(--studio-subtle)] px-2 py-1 text-[10px] text-[var(--studio-muted)]">
                <span>{collectionName(link.targetId)}</span>
                {!inTrash && <button type="button" onClick={() => void removeFromCollection(material.id, link.targetId)} aria-label={text('Remover da coleção ' + collectionName(link.targetId), 'Remove from collection ' + collectionName(link.targetId))}><X className="w-3 h-3" /></button>}
              </span>
            ))}
            {linkedProjectIds.map((projectId) => {
              const project = snapshot?.projects.find((item) => item.id === projectId && !item.deletedAt);
              if (!project) return null;
              return <span key={projectId} className="inline-flex items-center gap-1 rounded-full border border-[var(--studio-accent-border)] bg-[var(--studio-accent-soft)] px-2 py-1 text-[10px] text-[var(--studio-accent-text)]">
                <button type="button" onClick={() => { setSelectedProjectId(project.id); setSelectedProjectCollectionId(null); setSection('projects'); globalThis.window.top?.postMessage({ type: 'NAVARRO_SELECT_PROJECT', projectId: project.id }, globalThis.window.location.origin); }}>{project.name}</button>
                {!inTrash && <button type="button" onClick={() => void removeFromProject(material.id, project.id)} aria-label={text('Desvincular do projeto ' + project.name, 'Unlink from project ' + project.name)}><X className="w-3 h-3" /></button>}
              </span>;
            })}
          </div>
        )}
        <div className="flex items-center justify-between gap-2 mt-4">
          {inTrash ? (
            <div className="flex gap-2">
              <button type="button" onClick={() => { const entry = snapshot?.trash.find((item) => item.entityType === 'material' && item.entityId === material.id); if (entry) void restoreTrashEntry(entry); }} className="inline-flex items-center gap-1 text-xs text-[var(--studio-accent-text)]"><RotateCcw className="w-3.5 h-3.5" /> {text('Restaurar', 'Restore')}</button>
              <button type="button" onClick={() => { const entry = snapshot?.trash.find((item) => item.entityType === 'material' && item.entityId === material.id); if (entry) requestPermanentDeleteTrashEntry(entry); }} className="inline-flex items-center gap-1 text-xs text-red-500"><Trash2 className="w-3.5 h-3.5" /> {text('Excluir definitivamente', 'Delete permanently')}</button>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-2">
                {(material.kind === 'chord' || material.kind === 'tablature' || material.kind === 'song') && (
                  <button type="button" onClick={() => openMaterial(material)} className="text-xs font-medium text-[var(--studio-accent-text)]">{text('Abrir', 'Open')}</button>
                )}
                <button type="button" onClick={() => void duplicateMaterial(material)} className="p-1.5 rounded-md text-[var(--studio-muted)] hover:bg-[var(--studio-subtle)]" aria-label={text('Duplicar documento', 'Duplicate document')} title={text('Duplicar documento', 'Duplicate document')}><Copy className="w-3.5 h-3.5" /></button>
                <button type="button" onClick={() => { setRenameError(null); setRenameTarget({ type: 'material', id: material.id, name: material.title }); }} className="p-1.5 rounded-md text-[var(--studio-muted)] hover:bg-[var(--studio-subtle)]" aria-label={text('Renomear documento', 'Rename document')}><Pencil className="w-3.5 h-3.5" /></button>
                <button type="button" onClick={() => requestMoveMaterialToTrash(material)} className="p-1.5 rounded-md text-[var(--studio-muted)] hover:text-red-500 hover:bg-[var(--studio-subtle)]" aria-label={text("Mover para a Lixeira", "Move to trash")}><Trash2 className="w-3.5 h-3.5" /></button>
              </div>
              <div className="flex items-center gap-2">
              {snapshot && snapshot.collections.length > 0 && (
                <select
                  aria-label={text("Adicionar a uma coleção", "Add to a collection")}
                  defaultValue="all"
                  onChange={(event) => {
                    void addToCollection(material.id, event.target.value);
                    event.target.value = 'all';
                  }}
                  className="max-w-36 text-xs rounded-lg border border-[var(--studio-border)] bg-[var(--studio-bg)] text-[var(--studio-muted)] px-2 py-1.5"
                >
                  <option value="all">{text("+ Coleção", "+ Collection")}</option>
                  {snapshot.collections.filter((collection) => !collection.deletedAt).map((collection) => <option key={collection.id} value={collection.id}>{collection.name}</option>)}
                </select>
              )}
              {snapshot && snapshot.projects.length > 0 && (
                <select aria-label={text("Adicionar a um projeto", "Add to a project")} defaultValue="all" onChange={(event) => { void addToProject(material.id, event.target.value); event.target.value = 'all'; }} className="max-w-36 text-xs rounded-lg border border-[var(--studio-border)] bg-[var(--studio-bg)] text-[var(--studio-muted)] px-2 py-1.5">
                  <option value="all">{text("+ Projeto", "+ Project")}</option>
                  {snapshot.projects.filter((project) => !project.deletedAt).map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
                </select>
              )}
              </div>
            </>
          )}
        </div>
      </article>
    );
  };

  const renderTrashEntry = (entry: TrashEntry) => {
    if (entry.entityType === 'material') {
      const material = snapshot?.materials.find((item) => item.id === entry.entityId);
      return material ? renderMaterial(material) : null;
    }
    if (entry.entityType === 'collection') {
      const collection = snapshot?.collections.find((item) => item.id === entry.entityId);
      if (!collection) return null;
      const itemCount = entry.previousLinks.filter((link) => link.subjectType === 'material' && link.relation === 'in_collection').length;
      return <article key={entry.id} className="rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface)] p-4 flex flex-wrap items-center justify-between gap-3"><div><p className="text-[10px] uppercase tracking-wider text-[var(--studio-muted)]">{text('PASTA', 'FOLDER')}</p><h3 className="font-medium text-sm text-[var(--studio-text)] mt-1">{collection.name}</h3><p className="text-xs text-[var(--studio-muted)] mt-1">{countLabel(itemCount, 'documento', 'documentos', 'document', 'documents')} · {text('excluída em', 'deleted on')} {formatDate(entry.deletedAt, language)}</p></div><div className="flex gap-3"><button type="button" onClick={() => void restoreTrashEntry(entry)} className="inline-flex items-center gap-1 text-xs text-[var(--studio-accent-text)]"><RotateCcw className="w-3.5 h-3.5" />{text('Restaurar', 'Restore')}</button><button type="button" onClick={() => requestPermanentDeleteTrashEntry(entry)} className="inline-flex items-center gap-1 text-xs text-red-500"><Trash2 className="w-3.5 h-3.5" />{text('Excluir definitivamente', 'Delete permanently')}</button></div></article>;
    }
    const project = snapshot?.projects.find((item) => item.id === entry.entityId);
    if (!project) return null;
    const childIds = new Set(entry.previousLinks.filter((link) => link.subjectType === 'project' && link.relation === 'contains' && link.targetType === 'collection').map((link) => link.targetId));
    const itemCount = new Set(entry.previousLinks.filter((link) => link.subjectType === 'material' && ((link.relation === 'belongs_to_project' && link.targetId === project.id) || (link.relation === 'in_collection' && childIds.has(link.targetId)))).map((link) => link.subjectId)).size;
    return <article key={entry.id} className="rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface)] p-4 flex flex-wrap items-center justify-between gap-3"><div><p className="text-[10px] uppercase tracking-wider text-[var(--studio-muted)]">{text('PROJETO', 'PROJECT')}</p><h3 className="font-medium text-sm text-[var(--studio-text)] mt-1">{project.name}</h3><p className="text-xs text-[var(--studio-muted)] mt-1">{countLabel(childIds.size, 'pasta', 'pastas', 'folder', 'folders')} · {countLabel(itemCount, 'documento', 'documentos', 'document', 'documents')} · {text('excluído em', 'deleted on')} {formatDate(entry.deletedAt, language)}</p></div><div className="flex gap-3"><button type="button" onClick={() => void restoreTrashEntry(entry)} className="inline-flex items-center gap-1 text-xs text-[var(--studio-accent-text)]"><RotateCcw className="w-3.5 h-3.5" />{text('Restaurar', 'Restore')}</button><button type="button" onClick={() => requestPermanentDeleteProject(entry)} className="inline-flex items-center gap-1 text-xs text-red-500"><Trash2 className="w-3.5 h-3.5" />{text('Excluir definitivamente', 'Delete permanently')}</button></div></article>;
  };

  const projectRecords = (snapshot?.projects ?? []).filter((project) => !project.deletedAt);
  const projectLinks = snapshot?.links ?? [];
  const projectMaterials = snapshot?.materials ?? [];
  const visibleProjectRecords = projectRecords
    .filter((project) => projectKindFilter === 'all' || project.kind === projectKindFilter)
    .filter((project) => `${project.name} ${project.description}`.toLocaleLowerCase(language === 'en' ? 'en-US' : 'pt-BR').includes(projectSearch.trim().toLocaleLowerCase(language === 'en' ? 'en-US' : 'pt-BR')))
    .sort((a, b) => sortOrder === 'name-asc'
      ? a.name.localeCompare(b.name, language === 'en' ? 'en' : 'pt-BR')
      : sortOrder === 'name-desc'
        ? b.name.localeCompare(a.name, language === 'en' ? 'en' : 'pt-BR')
        : Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  const visibleCollections = (snapshot?.collections ?? [])
    .filter((collection) => {
      if (collection.deletedAt) return false;
      const parentProjectIds = projectLinks.filter((link) => link.subjectType === 'project' && link.relation === 'contains' && link.targetType === 'collection' && link.targetId === collection.id).map((link) => link.subjectId);
      const parentNames = projectRecords.filter((project) => parentProjectIds.includes(project.id)).map((project) => project.name);
      return [collection.name, ...parentNames].join(' ').toLocaleLowerCase(language === 'en' ? 'en-US' : 'pt-BR').includes(collectionSearch.trim().toLocaleLowerCase(language === 'en' ? 'en-US' : 'pt-BR'));
    })
    .sort((a, b) => sortOrder === 'name-asc'
      ? a.name.localeCompare(b.name, language === 'en' ? 'en' : 'pt-BR')
      : sortOrder === 'name-desc'
        ? b.name.localeCompare(a.name, language === 'en' ? 'en' : 'pt-BR')
        : Date.parse(b.updatedAt) - Date.parse(a.updatedAt));

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-wider text-[var(--studio-muted)]">NAVARRO / WORKSPACE</p>
          <h2 className="text-2xl font-semibold text-[var(--studio-text)] mt-1">{text('Projetos', 'Projects')}</h2>
          <p key={`${projectRecords.length}-${activeMaterials.length}`} className="text-sm text-[var(--studio-muted)] mt-1">{countLabel(projectRecords.length, 'projeto', 'projetos', 'project', 'projects')} · {countLabel(activeMaterials.length, 'documento', 'documentos', 'document', 'documents')}</p>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs text-[var(--studio-muted)]">{saving ? text('Salvando...', 'Saving...') : text('Salvo neste dispositivo', 'Saved on this device')}</span>
          <button type="button" onClick={() => void exportEntireWorkspace()} disabled={exporting || saving} className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-[var(--studio-border)] text-xs font-medium text-[var(--studio-text)] hover:border-[var(--studio-accent-border)] disabled:opacity-50">
            <Download className="w-3.5 h-3.5" /> {exporting ? text('Preparando...', 'Preparing...') : text('Exportar tudo', 'Export all')}
          </button>
        </div>
      </header>

      <nav className="flex flex-wrap gap-1 border-b border-[var(--studio-border)] pb-3">
        {sectionButton('overview', text('Visão geral', 'Overview'))}
        {sectionButton('all', text('Documentos', 'Documents'))}
        {sectionButton('collections', text('Coleções', 'Collections'))}
        {sectionButton('projects', text('Projetos', 'Projects'))}
        {sectionButton('trash', `${text('Lixeira', 'Trash')} ${trashEntries.length ? `(${trashEntries.length})` : ''}`)}
      </nav>

      {section === 'projects' ? (
        selectedProject ? (
          <section className="space-y-5">
            <nav aria-label={text('Caminho atual', 'Current location')} className="flex flex-wrap items-center gap-2 text-sm text-[var(--studio-muted)]">
              <button type="button" onClick={() => { setSelectedProjectId(null); setSelectedProjectCollectionId(null); globalThis.window.top?.postMessage({ type: 'NAVARRO_SELECT_PROJECT', projectId: null }, globalThis.window.location.origin); }} className="text-[var(--studio-accent-text)] hover:underline">{text('Projetos', 'Projects')}</button>
              <span aria-hidden="true">/</span>
              {selectedProjectCollection ? <button type="button" onClick={() => setSelectedProjectCollectionId(null)} className="text-[var(--studio-accent-text)] hover:underline">{selectedProject.name}</button> : <span className="text-[var(--studio-text)]">{selectedProject.name}</span>}
              {selectedProjectCollection && <><span aria-hidden="true">/</span><span className="text-[var(--studio-text)]">{selectedProjectCollection.name}</span></>}
            </nav>
            <div className="relative aspect-square w-full max-w-sm overflow-hidden rounded-xl border border-[var(--studio-border)]">
              <ProjectThumbnail project={selectedProject} />
              <details className="absolute right-3 top-3 z-10">
                <summary aria-label={text('Personalizar miniatura do projeto', 'Customize project thumbnail')} className="list-none cursor-pointer rounded-lg border border-white/15 bg-black/55 p-2 text-white backdrop-blur"><span className="sr-only">{text('Personalizar miniatura do projeto', 'Customize project thumbnail')}</span><MoreHorizontal className="h-4 w-4" aria-hidden="true" /></summary>
                <div className="absolute right-0 mt-1 w-52 rounded-lg border border-[var(--studio-border)] bg-[var(--studio-surface)] p-1 shadow-xl">
                  <button type="button" onClick={() => setCoverPickerTarget(selectedProject.id)} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-[var(--studio-subtle)]"><ImagePlus className="h-3.5 w-3.5" />{text('Escolher capa NAVARRO', 'Choose NAVARRO cover')}</button><button type="button" onClick={() => { setThumbnailTarget(selectedProject.id); thumbnailInputRef.current?.click(); }} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-[var(--studio-subtle)]"><ImagePlus className="h-3.5 w-3.5" />{text('Personalizar miniatura', 'Customize thumbnail')}</button>
                  {typeof selectedProject.metadata?.coverDataUrl === 'string' && <button type="button" onClick={() => void removeProjectThumbnail(selectedProject.id)} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-[var(--studio-subtle)]">{text('Restaurar miniatura padrão', 'Restore default thumbnail')}</button>}
                </div>
              </details>
            </div>
            <header className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-xs uppercase tracking-wider text-[var(--studio-muted)]">PROJETO / {selectedProject.kind === 'show' ? 'SHOW' : selectedProject.kind === 'band' ? text('BANDA', 'BAND') : selectedProject.kind === 'recording' ? text('GRAVAÇÃO', 'RECORDING') : selectedProject.kind === 'practice' ? text('ENSAIO', 'REHEARSAL') : text('TRABALHO', 'WORK')}</p>
                <div className="flex items-center gap-2 mt-1">
                  <h3 className="text-2xl font-semibold text-[var(--studio-text)]">{selectedProject.name}</h3>
                  <details className="relative"><summary aria-label={text('Ações do projeto', 'Project actions')} className="list-none cursor-pointer rounded-lg p-2 text-[var(--studio-muted)] hover:bg-[var(--studio-subtle)]"><span className="sr-only">{text('Ações do projeto', 'Project actions')}</span><MoreHorizontal className="w-4 h-4" aria-hidden="true" /></summary><div className="absolute left-0 z-20 mt-1 w-44 rounded-lg border border-[var(--studio-border)] bg-[var(--studio-surface)] p-1 shadow-xl"><button type="button" onClick={() => { setRenameError(null); setRenameTarget({ type: 'project', id: selectedProject.id, name: selectedProject.name }); }} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-[var(--studio-subtle)]"><Pencil className="w-3.5 h-3.5" />{text('Renomear', 'Rename')}</button><button type="button" onClick={() => requestMoveProjectToTrash(selectedProject)} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm text-red-500 hover:bg-[var(--studio-subtle)]"><Trash2 className="w-3.5 h-3.5" />{text('Mover para lixeira', 'Move to Trash')}</button></div></details>
                </div>
                <p className="text-sm text-[var(--studio-muted)] mt-1">{text('As músicas ficam organizadas em pastas. O Rider Técnico pertence ao projeto inteiro.', 'Songs are organized in collections. The technical rider belongs to the entire project.')}</p>
              </div>
              <button type="button" onClick={() => onOpenRider(selectedProject.id)} className="inline-flex items-center gap-2 rounded-lg bg-[var(--studio-text)] text-[var(--studio-surface)] px-4 py-2.5 text-sm font-medium">
                <Music2 className="w-4 h-4" /> {selectedProjectRiders.length ? text('Abrir Rider do show', 'Open show rider') : text('Criar Rider do show', 'Create show rider')}
              </button>
            </header>
            <section className="studio-card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10px] uppercase tracking-wider text-[var(--studio-muted)]">{text('RIDER TÉCNICO / PROJETO', 'TECHNICAL RIDER / PROJECT')}</p>
                <h4 className="text-sm font-semibold text-[var(--studio-text)] mt-1">{text('Um Rider compartilhado por todo o show', 'One rider shared across the entire show')}</h4>
                <p className="text-xs text-[var(--studio-muted)] mt-1">{selectedProjectRiders[0]?.title ?? text('O Rider deste projeto será salvo separadamente e não precisa ser repetido em cada música.', 'This project’s rider is saved separately and does not need to be repeated for each song.')}</p>
              </div>
              <span className="text-xs text-[var(--studio-muted)]">{selectedProjectRiders.length ? text('Rider salvo', 'Rider saved') : text('Ainda não criado', 'Not created yet')}</span>
            </section>
            {selectedProjectCollection ? (
              <section className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 mt-1"><h4 className="text-xl font-semibold text-[var(--studio-text)]">{selectedProjectCollection.name}</h4><details className="relative"><summary aria-label={text('Ações da pasta', 'Folder actions')} className="list-none cursor-pointer rounded-lg p-1.5 text-[var(--studio-muted)] hover:bg-[var(--studio-subtle)]"><span className="sr-only">{text('Ações da pasta', 'Folder actions')}</span><MoreHorizontal className="w-4 h-4" aria-hidden="true" /></summary><div className="absolute left-0 z-20 mt-1 w-44 rounded-lg border border-[var(--studio-border)] bg-[var(--studio-surface)] p-1 shadow-xl"><button type="button" onClick={() => { setRenameError(null); setRenameTarget({ type: 'collection', id: selectedProjectCollection.id, name: selectedProjectCollection.name }); }} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-[var(--studio-subtle)]"><Pencil className="w-3.5 h-3.5" />{text('Renomear pasta', 'Rename folder')}</button><button type="button" onClick={() => requestMoveCollectionToTrash(selectedProjectCollection)} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm text-red-500 hover:bg-[var(--studio-subtle)]"><Trash2 className="w-3.5 h-3.5" />{text('Mover para lixeira', 'Move to Trash')}</button></div></details></div>
                    <p className="text-xs text-[var(--studio-muted)] mt-1">{text('Documentos CifraLab desta música', 'CifraLab documents for this song')}</p>
                  </div>
                  <button type="button" onClick={() => onCreateSong(selectedProjectCollection.id)} className="inline-flex items-center gap-2 rounded-lg bg-[var(--studio-text)] text-[var(--studio-surface)] px-3 py-2 text-sm font-medium">
                    <Plus className="w-4 h-4" /> {text('Novo documento musical', 'New music document')}
                  </button>
                </div>
                {selectedCollectionMaterials.length === 0 ? (
                  <div className="studio-card p-8 text-center">
                    <Music2 className="w-6 h-6 mx-auto text-[var(--studio-muted)]" />
                    <p className="text-sm font-medium text-[var(--studio-text)] mt-3">{text('Esta pasta ainda não tem documentos.', 'This collection does not have any documents yet.')}</p>
                    <p className="text-xs text-[var(--studio-muted)] mt-1">{text('Crie aqui a letra, cifra, tablatura e os demais conteúdos da música em um único documento CifraLab.', 'Create the lyrics, chord sheet, tablature, and other song materials here in a single CifraLab document.')}</p>
                    <button type="button" onClick={() => onCreateSong(selectedProjectCollection.id)} className="mt-4 text-sm text-[var(--studio-accent-text)]">{text('Criar documento da música', 'Create song document')}</button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                    {selectedCollectionMaterials.map((material) => (
                      <article
                        key={material.id}
                        role={material.kind === 'song' ? 'button' : undefined}
                        tabIndex={material.kind === 'song' ? 0 : undefined}
                        onClick={(event) => {
                          if (material.kind !== 'song') return;
                          if (event.target instanceof HTMLElement && event.target.closest('button, details, summary, input, select, a')) return;
                          openMaterial(material, selectedProjectCollection.id);
                        }}
                        onKeyDown={(event) => {
                          if (material.kind !== 'song' || event.target !== event.currentTarget || (event.key !== 'Enter' && event.key !== ' ')) return;
                          event.preventDefault();
                          openMaterial(material, selectedProjectCollection.id);
                        }}
                        className={`studio-card p-4 min-w-0 ${material.kind === 'song' ? 'cursor-pointer transition-colors hover:border-[var(--studio-accent-border)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--studio-accent)]' : ''}`}
                        aria-label={material.kind === 'song' ? text('Abrir documento ' + material.title, 'Open document ' + material.title) : undefined}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-[10px] uppercase tracking-wider text-[var(--studio-muted)]">{typeLabels[material.kind] ?? text('Documento', 'Document')}</p>
                            <h5 className="text-sm font-semibold text-[var(--studio-text)] mt-1 truncate">{material.title}</h5>
                            {material.artist && <p className="text-xs text-[var(--studio-muted)] mt-1 truncate">{material.artist}</p>}
                            {getExternalMusicUrl(material) && <a href={getExternalMusicUrl(material) ?? undefined} target="_blank" rel="noreferrer" onClick={(event) => event.stopPropagation()} className="mt-2 inline-flex items-center gap-1 text-xs text-[var(--studio-accent-text)] hover:underline"><ExternalLink className="h-3 w-3" />{text('Abrir música', 'Open track')}</a>}
                          </div>
                          <details className="relative shrink-0" onClick={(event) => event.stopPropagation()}>
                            <summary aria-label={text('Ações do documento', 'Document actions')} className="list-none cursor-pointer rounded-lg p-1.5 text-[var(--studio-muted)] hover:bg-[var(--studio-subtle)]"><span className="sr-only">{text('Ações do documento', 'Document actions')}</span><MoreHorizontal className="w-4 h-4" aria-hidden="true" /></summary>
                            <div className="absolute right-0 z-20 mt-1 w-44 rounded-lg border border-[var(--studio-border)] bg-[var(--studio-surface)] p-1 shadow-xl">
                              <button type="button" onClick={(event) => { event.stopPropagation(); void duplicateMaterial(material); }} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-[var(--studio-subtle)]"><Copy className="w-3.5 h-3.5" />{text('Duplicar documento', 'Duplicate document')}</button>
                              <button type="button" onClick={(event) => { event.stopPropagation(); setRenameError(null); setRenameTarget({ type: 'material', id: material.id, name: material.title }); }} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-[var(--studio-subtle)]"><Pencil className="w-3.5 h-3.5" />{text('Renomear documento', 'Rename document')}</button>
                              <button type="button" onClick={(event) => { event.stopPropagation(); requestMoveMaterialToTrash(material); }} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm text-red-500 hover:bg-[var(--studio-subtle)]"><Trash2 className="w-3.5 h-3.5" />{text('Mover para lixeira', 'Move to Trash')}</button>
                            </div>
                          </details>
                        </div>
                        <div className="mt-4 flex items-center justify-between">
                          <span className="text-[10px] text-[var(--studio-muted)]">{formatDate(material.updatedAt, language)}</span>
                          {material.kind === 'song' && <span className="text-xs font-medium text-[var(--studio-accent-text)]">{text('Abrir documento', 'Open document')} <span aria-hidden="true">↗</span></span>}
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            ) : (
              <section className="space-y-4">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h4 className="text-lg font-semibold text-[var(--studio-text)]">{text('Músicas', 'Songs')}</h4>
                    <p className="text-xs text-[var(--studio-muted)] mt-1">{text('Cada pasta representa uma música e reúne seus documentos CifraLab.', 'Each collection represents a song and brings its CifraLab documents together.')}</p>
                  </div>
                  <form className="flex flex-wrap gap-2" onSubmit={(event) => { event.preventDefault(); void createProjectCollection(selectedProject.id); }}>
                    <input value={newProjectCollectionName} onChange={(event) => setNewProjectCollectionName(event.target.value)} maxLength={100} placeholder={text("Nome da música", "Song name")} aria-label={text("Nome da música", "Song name")} className="w-48 px-3 py-2 rounded-lg border border-[var(--studio-border)] bg-[var(--studio-surface)] text-sm" />
                    <button type="submit" disabled={!newProjectCollectionName.trim()} className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-[var(--studio-text)] text-[var(--studio-surface)] text-sm disabled:opacity-40"><FolderPlus className="w-4 h-4" /> {text('Criar pasta', 'Create collection')}</button>
                  </form>
                </div>
                {selectedProjectCollections.length === 0 ? (
                  <div className="studio-card p-8 text-center">
                    <FolderPlus className="w-6 h-6 mx-auto text-[var(--studio-muted)]" />
                    <p className="text-sm font-medium text-[var(--studio-text)] mt-3">{text('Nenhuma música organizada ainda.', 'No songs organized yet.')}</p>
                    <p className="text-xs text-[var(--studio-muted)] mt-1">{text('Crie uma pasta para cada música do repertório deste show.', 'Create a collection for each song in this show’s setlist.')}</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                    {selectedProjectCollections.map((collection) => {
                      const count = collectionCounts.get(collection.id) ?? 0;
                      return (
                        <article key={collection.id} className="studio-card p-4 hover:border-[var(--studio-accent-border)] transition-colors">
                          <div className="flex items-start justify-between gap-2">
                            <button type="button" onClick={() => setSelectedProjectCollectionId(collection.id)} className="min-w-0 flex-1 text-left">
                              <div className="flex items-center justify-between gap-3"><span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--studio-accent-soft)] text-[var(--studio-accent-text)]"><FolderPlus className="w-4 h-4" /></span><span className="text-[10px] text-[var(--studio-muted)]">{countLabel(count, 'documento', 'documentos', 'document', 'documents')}</span></div>
                              <h5 className="text-sm font-semibold text-[var(--studio-text)] mt-3 truncate">{collection.name}</h5><p className="mt-1 text-[10px] text-[var(--studio-muted)]">{text('Atualizada em ', 'Updated ')}{formatDate(collection.updatedAt, language)}</p>
                            </button>
                            <details className="relative shrink-0"><summary aria-label={text('Ações da pasta', 'Folder actions')} className="list-none cursor-pointer rounded-lg p-2 text-[var(--studio-muted)] hover:bg-[var(--studio-subtle)]"><span className="sr-only">{text('Ações da pasta', 'Folder actions')}</span><MoreHorizontal className="h-4 w-4" aria-hidden="true" /></summary><div className="absolute right-0 z-20 mt-1 w-44 rounded-lg border border-[var(--studio-border)] bg-[var(--studio-surface)] p-1 shadow-xl"><button type="button" onClick={() => { setRenameError(null); setRenameTarget({ type: 'collection', id: collection.id, name: collection.name }); }} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-[var(--studio-subtle)]"><Pencil className="h-3.5 w-3.5" />{text('Renomear pasta', 'Rename folder')}</button><button type="button" onClick={() => requestMoveCollectionToTrash(collection)} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm text-red-500 hover:bg-[var(--studio-subtle)]"><Trash2 className="h-3.5 w-3.5" />{text('Mover para lixeira', 'Move to Trash')}</button></div></details>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            )}
          </section>
        ) : (
          <section className="space-y-4">
            <form
              className="studio-card grid grid-cols-1 items-end gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_minmax(10rem,0.65fr)_auto]"
              onSubmit={(event) => {
                event.preventDefault();
                void createProject();
              }}
            >
              <div className="min-w-0 space-y-1.5">
                <label htmlFor="navarro-project-name" className="block text-xs font-medium text-[var(--studio-muted)]">{text('Nome do projeto', 'Project name')}</label>
                <input
                  id="navarro-project-name"
                  maxLength={100}
                  value={newProjectName}
                  onChange={(event) => setNewProjectName(event.target.value)}
                  placeholder={text("Ex.: Turnê de verão", "e.g. Summer tour")}
                  required
                  className="min-h-11 w-full rounded-lg border border-[var(--studio-border)] bg-[var(--studio-bg)] px-3 py-2 text-sm text-[var(--studio-text)]"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="navarro-project-kind" className="block text-xs font-medium text-[var(--studio-muted)]">{text('Tipo de projeto', 'Project type')}</label>
                <select
                  id="navarro-project-kind"
                  value={newProjectKind}
                  onChange={(event) => setNewProjectKind(event.target.value as ProjectKind)}
                  className="min-h-11 w-full rounded-lg border border-[var(--studio-border)] bg-[var(--studio-bg)] px-3 py-2 text-sm text-[var(--studio-text)]"
                >
                  <option value="show">Show</option>
                  <option value="band">{text("Banda", "Band")}</option>
                  <option value="recording">{text("Gravação", "Recording")}</option>
                  <option value="practice">{text("Ensaio", "Rehearsal")}</option>
                  <option value="other">{text("Outro", "Other")}</option>
                </select>
              </div>
              <button type="submit" disabled={saving} className="studio-btn-accent inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold disabled:opacity-50">
                <Plus className="h-4 w-4" aria-hidden="true" />
                {saving ? text('Criando...', 'Creating...') : text('Criar projeto', 'Create project')}
              </button>
            </form>

            {projectRecords.length === 0 ? (
              <div className="space-y-2 rounded-xl border border-dashed border-[var(--studio-border-strong)] px-5 py-6">
                <h3 className="text-sm font-semibold text-[var(--studio-text)]">{text('Nenhum projeto ainda', 'No projects yet')}</h3>
                <p className="max-w-xl text-sm leading-6 text-[var(--studio-muted)]">
                  {text('Crie um projeto para reunir o repertório, os documentos musicais e um Rider Técnico compartilhado.', 'Create a project to bring together your setlist, music documents, and a shared technical rider.')}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <div className="relative min-w-48 flex-1"><Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--studio-muted)]" /><input value={projectSearch} onChange={(event) => setProjectSearch(event.target.value)} placeholder={text('Buscar projetos...', 'Search projects...')} className="w-full rounded-lg border border-[var(--studio-border)] bg-[var(--studio-surface)] py-2 pl-9 pr-3 text-sm" /></div>
                <select aria-label={text('Filtrar tipo de projeto', 'Filter project type')} value={projectKindFilter} onChange={(event) => setProjectKindFilter(event.target.value as typeof projectKindFilter)} className="rounded-lg border border-[var(--studio-border)] bg-[var(--studio-surface)] px-3 py-2 text-sm">
                  <option value="all">{text('Todos os tipos', 'All types')}</option><option value="show">Show</option><option value="band">{text('Banda', 'Band')}</option><option value="recording">{text('Gravação', 'Recording')}</option><option value="practice">{text('Ensaio', 'Rehearsal')}</option><option value="other">{text('Outro', 'Other')}</option>
                </select>
                <select aria-label={text('Ordenar projetos', 'Sort projects')} value={sortOrder} onChange={(event) => setSortOrder(event.target.value as typeof sortOrder)} className="rounded-lg border border-[var(--studio-border)] bg-[var(--studio-surface)] px-3 py-2 text-sm"><option value="updated">{text('Mais recentes', 'Recently updated')}</option><option value="name-asc">{text('Nome: A–Z', 'Name: A–Z')}</option><option value="name-desc">{text('Nome: Z–A', 'Name: Z–A')}</option></select>
              </div>
              {visibleProjectRecords.length === 0 ? <div className="rounded-xl border border-dashed border-[var(--studio-border)] p-6 text-center text-sm text-[var(--studio-muted)]">{text('Nenhum projeto corresponde à busca.', 'No projects match your search.')}</div> : <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {visibleProjectRecords.map((project) => {
                  const folderCount = projectLinks.filter((link) => link.subjectType === 'project' && link.subjectId === project.id && link.relation === 'contains' && link.targetType === 'collection' && !snapshot?.collections.find((collection) => collection.id === link.targetId)?.deletedAt).length;
                  const riderCount = projectLinks.filter((link) => link.subjectType === 'material' && link.relation === 'belongs_to_project' && link.targetId === project.id && projectMaterials.some((material) => material.id === link.subjectId && material.kind === 'rider')).length;
                  const kindLabel = project.kind === 'band' ? text('Banda', 'Band') : project.kind === 'show' ? 'Show' : project.kind === 'recording' ? text('Gravação', 'Recording') : project.kind === 'practice' ? text('Ensaio', 'Rehearsal') : text('Projeto', 'Project');
                  return <article key={project.id} className="studio-card group flex items-start justify-between gap-2 p-4 hover:border-[var(--studio-accent-border)] transition-colors">
                    <button type="button" onClick={() => { setSelectedProjectId(project.id); setSelectedProjectCollectionId(null); setProjectFilter(project.id); setCollectionFilter('all'); globalThis.window.top?.postMessage({ type: 'NAVARRO_SELECT_PROJECT', projectId: project.id }, globalThis.window.location.origin); }} className="min-w-0 flex-1 text-left">
                      <div className="mb-3 aspect-square overflow-hidden rounded-lg border border-[var(--studio-border)]"><ProjectThumbnail project={project} /></div>
                      <p className="text-[10px] uppercase tracking-wider text-[var(--studio-muted)]">{kindLabel}</p><h4 className="mt-1 truncate text-sm font-semibold text-[var(--studio-text)]">{project.name}</h4><p className="mt-2 text-xs text-[var(--studio-muted)]">{countLabel(folderCount, 'música', 'músicas', 'song', 'songs')} · {riderCount ? text('Rider salvo', 'Rider saved') : text('Rider pending', 'Rider pending')}</p><p className="mt-1 text-[10px] text-[var(--studio-muted)]">{text('Atualizado em ', 'Updated ')}{formatDate(project.updatedAt, language)}</p>
                    </button>
                    <details className="relative shrink-0"><summary aria-label={text('Ações do projeto', 'Project actions')} className="list-none cursor-pointer rounded-lg p-2 text-[var(--studio-muted)] hover:bg-[var(--studio-subtle)]"><span className="sr-only">{text('Ações do projeto', 'Project actions')}</span><MoreHorizontal className="h-4 w-4" aria-hidden="true" /></summary><div className="absolute right-0 z-20 mt-1 w-48 rounded-lg border border-[var(--studio-border)] bg-[var(--studio-surface)] p-1 shadow-xl"><button type="button" onClick={() => setCoverPickerTarget(project.id)} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-[var(--studio-subtle)]"><ImagePlus className="h-3.5 w-3.5" />{text('Escolher capa NAVARRO', 'Choose NAVARRO cover')}</button><button type="button" onClick={() => setCoverPickerTarget(project.id)} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-[var(--studio-subtle)]"><ImagePlus className="h-3.5 w-3.5" />{text('Escolher capa NAVARRO', 'Choose NAVARRO cover')}</button><button type="button" onClick={() => { setThumbnailTarget(project.id); thumbnailInputRef.current?.click(); }} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-[var(--studio-subtle)]"><ImagePlus className="h-3.5 w-3.5" />{text('Personalizar miniatura', 'Customize thumbnail')}</button>{typeof project.metadata?.coverDataUrl === 'string' && <button type="button" onClick={() => void removeProjectThumbnail(project.id)} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-[var(--studio-subtle)]">{text('Restaurar miniatura padrão', 'Restore default thumbnail')}</button>}<button type="button" onClick={() => { setRenameError(null); setRenameTarget({ type: 'project', id: project.id, name: project.name }); }} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-[var(--studio-subtle)]"><Pencil className="h-3.5 w-3.5" />{text('Renomear', 'Rename')}</button><button type="button" onClick={() => requestMoveProjectToTrash(project)} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm text-red-500 hover:bg-[var(--studio-subtle)]"><Trash2 className="h-3.5 w-3.5" />{text('Mover para lixeira', 'Move to Trash')}</button></div></details>
                  </article>;
                })}
              </div>}
              </div>
            )}
          </section>
        )
      ) : section === 'collections' ? (
        <section className="space-y-4">
          <form className="flex flex-wrap gap-2" onSubmit={(event) => { event.preventDefault(); void createCollection(); }}>
            <input value={newCollectionName} onChange={(event) => setNewCollectionName(event.target.value)} placeholder={text("Nome da nova coleção", "New collection name")} className="flex-1 min-w-48 px-3 py-2 rounded-lg border border-[var(--studio-border)] bg-[var(--studio-surface)] text-sm" />
            <button type="submit" disabled={!newCollectionName.trim()} className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-[var(--studio-text)] text-[var(--studio-surface)] text-sm disabled:opacity-40"><Plus className="w-4 h-4" /> {text('Criar coleção', 'Create collection')}</button>
          </form>
          <div className="flex flex-wrap gap-2"><div className="relative min-w-48 flex-1"><Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--studio-muted)]" /><input value={collectionSearch} onChange={(event) => setCollectionSearch(event.target.value)} placeholder={text('Buscar pastas...', 'Search folders...')} className="w-full rounded-lg border border-[var(--studio-border)] bg-[var(--studio-surface)] py-2 pl-9 pr-3 text-sm" /></div><select value={sortOrder} onChange={(event) => setSortOrder(event.target.value as typeof sortOrder)} className="rounded-lg border border-[var(--studio-border)] bg-[var(--studio-surface)] px-3 py-2 text-sm"><option value="updated">{text('Mais recentes', 'Recently updated')}</option><option value="name-asc">{text('Nome: A–Z', 'Name: A–Z')}</option><option value="name-desc">{text('Nome: Z–A', 'Name: Z–A')}</option></select></div>
          {visibleCollections.length === 0 ? <div className="rounded-xl border border-dashed border-[var(--studio-border)] p-6 text-center text-sm text-[var(--studio-muted)]">{text('Nenhuma pasta encontrada.', 'No folders found.')}</div> : <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
            {visibleCollections.map((collection) => <article key={collection.id} className="flex items-start justify-between gap-2 rounded-xl border border-[var(--studio-border)] p-4 hover:border-[var(--studio-accent-border)]"><button type="button" onClick={() => { setCollectionFilter(collection.id); setSection('all'); }} className="min-w-0 flex-1 text-left"><p className="truncate font-medium text-sm text-[var(--studio-text)]">{collection.name}</p><p className="mt-1 text-[10px] text-[var(--studio-accent-text)]">{projectLinks.filter((link) => link.subjectType === 'project' && link.relation === 'contains' && link.targetType === 'collection' && link.targetId === collection.id).map((link) => projectRecords.find((project) => project.id === link.subjectId)?.name).filter(Boolean).join(' · ') || text('Sem projeto vinculado', 'No linked project')}</p><p className="text-xs text-[var(--studio-muted)] mt-1">{countLabel(collectionCounts.get(collection.id) ?? 0, 'item', 'itens', 'item', 'items')} · {formatDate(collection.updatedAt, language)}</p></button><details className="relative shrink-0"><summary aria-label={text('Ações da pasta', 'Folder actions')} className="list-none cursor-pointer rounded-lg p-2 text-[var(--studio-muted)] hover:bg-[var(--studio-subtle)]"><span className="sr-only">{text('Ações da pasta', 'Folder actions')}</span><MoreHorizontal className="h-4 w-4" aria-hidden="true" /></summary><div className="absolute right-0 z-20 mt-1 w-44 rounded-lg border border-[var(--studio-border)] bg-[var(--studio-surface)] p-1 shadow-xl"><button type="button" onClick={() => { setRenameError(null); setRenameTarget({ type: 'collection', id: collection.id, name: collection.name }); }} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-[var(--studio-subtle)]"><Pencil className="h-3.5 w-3.5" />{text('Renomear pasta', 'Rename folder')}</button><button type="button" onClick={() => requestMoveCollectionToTrash(collection)} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm text-red-500 hover:bg-[var(--studio-subtle)]"><Trash2 className="h-3.5 w-3.5" />{text('Mover para lixeira', 'Move to Trash')}</button></div></details></article>)}
          </div>}
        </section>
      ) : (
        <>
          {section !== 'overview' && section !== 'trash' && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-48">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--studio-muted)]" />
                <input aria-label={text('Buscar documentos', 'Search documents')} value={search} onChange={(event) => setSearch(event.target.value)} placeholder={text("Buscar por nome, artista, projeto, coleção ou conteúdo...", "Search by name, artist, project, collection, or content...")} className="w-full pl-9 pr-3 py-2 rounded-lg border border-[var(--studio-border)] bg-[var(--studio-surface)] text-sm" />
              </div>
              <select value={typeFilter} onChange={(event) => setTypeFilter(event.target.value as MaterialFilter)} className="px-3 py-2 rounded-lg border border-[var(--studio-border)] bg-[var(--studio-surface)] text-sm">
                <option value="all">{text("Todos os tipos", "All types")}</option>
                <option value="song">{text('Músicas', 'Songs')}</option>
                <option value="note">{text("Notas", "Notes")}</option>
                <option value="document">{text("Documentos", "Documents")}</option>
                <option value="rider">Riders</option>
                <option value="other">{text("Outros", "Other")}</option>
              </select>
              <select value={projectFilter} onChange={(event) => setProjectFilter(event.target.value)} className="px-3 py-2 rounded-lg border border-[var(--studio-border)] bg-[var(--studio-surface)] text-sm">
                <option value="all">{text('Todos os projetos', 'All projects')}</option>
                {snapshot?.projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
              </select>
              <select value={collectionFilter} onChange={(event) => setCollectionFilter(event.target.value)} className="px-3 py-2 rounded-lg border border-[var(--studio-border)] bg-[var(--studio-surface)] text-sm">
                <option value="all">{text("Todas as coleções", "All collections")}</option>
                {snapshot?.collections.map((collection) => <option key={collection.id} value={collection.id}>{collection.name}</option>)}
              </select>
              <select value={sortOrder} onChange={(event) => setSortOrder(event.target.value as typeof sortOrder)} className="px-3 py-2 rounded-lg border border-[var(--studio-border)] bg-[var(--studio-surface)] text-sm"><option value="updated">{text('Mais recentes', 'Recently updated')}</option><option value="name-asc">{text('Nome: A–Z', 'Name: A–Z')}</option><option value="name-desc">{text('Nome: Z–A', 'Name: Z–A')}</option></select>
              <div className="inline-flex border border-[var(--studio-border)] rounded-lg p-1">
                <button type="button" onClick={() => setLayout('grid')} aria-label={text("Visualização em grade", "Grid view")} aria-pressed={layout === 'grid'} className={`p-1.5 rounded ${layout === 'grid' ? 'bg-[var(--studio-subtle)] text-[var(--studio-text)]' : 'text-[var(--studio-muted)]'}`}><Grid2X2 className="w-4 h-4" /></button>
                <button type="button" onClick={() => setLayout('list')} aria-label={text("Visualização em lista", "List view")} aria-pressed={layout === 'list'} className={`p-1.5 rounded ${layout === 'list' ? 'bg-[var(--studio-subtle)] text-[var(--studio-text)]' : 'text-[var(--studio-muted)]'}`}><List className="w-4 h-4" /></button>
              </div>
            </div>
          )}

          {section === 'all' && selectedMaterialIds.length > 0 && (
            <div className="studio-card flex flex-wrap items-center gap-2 p-3">
              <span className="mr-auto text-sm font-medium text-[var(--studio-text)]">{countLabel(selectedMaterialIds.length, 'item selecionado', 'itens selecionados', 'selected item', 'selected items')}</span>
              <select value={bulkCollectionTarget} onChange={(event) => setBulkCollectionTarget(event.target.value)} className="max-w-48 rounded-lg border border-[var(--studio-border)] bg-[var(--studio-surface)] px-2 py-2 text-xs"><option value="">{text('Mover para pasta…', 'Move to folder…')}</option>{visibleCollections.map((collection) => <option key={collection.id} value={collection.id}>{collection.name}</option>)}</select>
              <button type="button" disabled={!bulkCollectionTarget} onClick={() => void moveSelectedToCollection()} className="rounded-lg border border-[var(--studio-border)] px-3 py-2 text-xs disabled:opacity-40">{text('Mover', 'Move')}</button>
              <select value={bulkProjectTarget} onChange={(event) => setBulkProjectTarget(event.target.value)} className="max-w-48 rounded-lg border border-[var(--studio-border)] bg-[var(--studio-surface)] px-2 py-2 text-xs"><option value="">{text('Mover para projeto…', 'Move to project…')}</option>{projectRecords.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select>
              <button type="button" disabled={!bulkProjectTarget} onClick={() => void moveSelectedToProject()} className="rounded-lg border border-[var(--studio-border)] px-3 py-2 text-xs disabled:opacity-40">{text('Mover', 'Move')}</button>
              <button type="button" onClick={() => requestMoveSelectedToTrash()} className="inline-flex items-center gap-1 rounded-lg border border-red-500/30 px-3 py-2 text-xs text-red-500"><Trash2 className="h-3.5 w-3.5" />{text('Excluir', 'Delete')}</button>
              <button type="button" onClick={() => setSelectedMaterialIds([])} className="rounded-lg p-2 text-[var(--studio-muted)] hover:bg-[var(--studio-subtle)]" aria-label={text('Limpar seleção', 'Clear selection')}><X className="h-4 w-4" /></button>
            </div>
          )}

          {section === 'overview' && (
            <div className="space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: text('Projetos', 'Projects'), count: snapshot?.projects.length ?? 0, action: () => setSection('projects') },
                { label: text('Músicas', 'Songs'), count: activeMaterials.filter((item) => item.kind === 'song').length, action: () => { setTypeFilter('song'); setSection('all'); } },
                { label: 'Riders', count: activeMaterials.filter((item) => item.kind === 'rider').length, action: () => { setTypeFilter('rider'); setSection('all'); } },
                { label: text('Coleções', 'Collections'), count: snapshot?.collections.length ?? 0, action: () => setSection('collections') },
              ].map((item) => <button key={item.label} type="button" onClick={item.action} className="studio-card p-4 text-left hover:border-[var(--studio-accent-border)] transition-colors"><p className="text-2xl font-semibold text-[var(--studio-text)]">{item.count}</p><p className="text-xs text-[var(--studio-muted)] mt-1">{item.label}</p></button>)}
            </div>
            {projectRecords.length > 0 ? (
              <section className="space-y-3">
                <div className="flex items-center justify-between gap-3"><h3 className="text-sm font-semibold text-[var(--studio-text)]">{text('Projetos recentes', 'Recent projects')}</h3><button type="button" onClick={() => setSection('projects')} className="text-xs text-[var(--studio-accent-text)] hover:underline">{text('Ver todos', 'View all')}</button></div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {[...projectRecords].sort((a,b) => Date.parse(b.updatedAt)-Date.parse(a.updatedAt)).slice(0,3).map((project) => (
                    <article key={project.id} className="studio-card group overflow-hidden">
                      <div className="relative aspect-square">
                        <ProjectThumbnail project={project} />
                        <details className="absolute right-2 top-2 z-10">
                          <summary aria-label={text('Ações do projeto', 'Project actions')} className="list-none cursor-pointer rounded-lg border border-white/15 bg-black/55 p-2 text-white backdrop-blur"><span className="sr-only">{text('Ações do projeto', 'Project actions')}</span><MoreHorizontal className="h-4 w-4" aria-hidden="true" /></summary>
                          <div className="absolute right-0 mt-1 w-52 rounded-lg border border-[var(--studio-border)] bg-[var(--studio-surface)] p-1 shadow-xl">
                            <button type="button" onClick={() => { setThumbnailTarget(project.id); thumbnailInputRef.current?.click(); }} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-[var(--studio-subtle)]"><ImagePlus className="h-3.5 w-3.5" />{text('Personalizar miniatura', 'Customize thumbnail')}</button>
                            {typeof project.metadata?.coverDataUrl === 'string' && <button type="button" onClick={() => void removeProjectThumbnail(project.id)} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-[var(--studio-subtle)]">{text('Restaurar miniatura padrão', 'Restore default thumbnail')}</button>}
                            <button type="button" onClick={() => { setRenameError(null); setRenameTarget({ type: 'project', id: project.id, name: project.name }); }} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-[var(--studio-subtle)]"><Pencil className="h-3.5 w-3.5" />{text('Renomear', 'Rename')}</button>
                            <button type="button" onClick={() => requestMoveProjectToTrash(project)} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm text-red-500 hover:bg-[var(--studio-subtle)]"><Trash2 className="h-3.5 w-3.5" />{text('Mover para lixeira', 'Move to Trash')}</button>
                          </div>
                        </details>
                      </div>
                      <button type="button" onClick={() => { setSelectedProjectId(project.id); setSelectedProjectCollectionId(null); setSection('projects'); globalThis.window.top?.postMessage({ type: 'NAVARRO_SELECT_PROJECT', projectId: project.id }, globalThis.window.location.origin); }} className="block w-full p-3 text-left hover:bg-[var(--studio-subtle)] transition-colors">
                        <p className="truncate text-sm font-semibold text-[var(--studio-text)]">{project.name}</p>
                        <p className="mt-1 text-[10px] text-[var(--studio-muted)]">{formatDate(project.updatedAt, language)}</p>
                      </button>
                    </article>
                  ))}
                </div>
              </section>
            ) : (
              <section className="studio-card flex flex-col items-start gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
                <div><h3 className="text-sm font-semibold text-[var(--studio-text)]">{text('Sua biblioteca começa com um projeto', 'Your library starts with a project')}</h3><p className="mt-1 max-w-xl text-xs leading-5 text-[var(--studio-muted)]">{text('Reúna músicas, documentos e o Rider Técnico de cada show em um só lugar.', 'Bring songs, documents, and each show’s technical rider together in one place.')}</p></div>
                <button type="button" onClick={() => setSection('projects')} className="studio-btn-accent inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold"><Plus className="h-4 w-4" />{text('Criar projeto', 'Create project')}</button>
              </section>
            )}
            </div>
          )}

          {section === 'trash' ? (
            trashEntries.length === 0 ? <div className="studio-card p-8 text-center text-sm text-[var(--studio-muted)]">{text('A Lixeira está vazia.', 'Trash is empty.')}</div> : <div className="space-y-2">{trashEntries.map(renderTrashEntry)}</div>
          ) : visibleMaterials.length === 0 ? (
            <div className="studio-card p-8 text-center text-sm text-[var(--studio-muted)]">{text('Nenhum material encontrado.', 'No items found.')}</div>
          ) : (
            <div className={layout === 'grid' ? 'grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3' : 'space-y-2'}>
              {(section === 'overview' ? visibleMaterials.slice(0, 6) : visibleMaterials).map(renderMaterial)}
            </div>
          )}
          {section === 'overview' && activeMaterials.length > 6 && (
            <button type="button" onClick={() => setSection('all')} className="text-sm text-[var(--studio-accent-text)]">{text('Ver todos os materiais', 'View all items')}</button>
          )}
        </>
      )}
      {coverPickerTarget && snapshot && (() => {
        const targetProject = snapshot.projects.find((project) => project.id === coverPickerTarget);
        if (!targetProject) return null;
        const currentVariant = getProjectCoverVariant(targetProject);
        return (
          <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-3 sm:p-6" onMouseDown={(event) => { if (event.target === event.currentTarget) setCoverPickerTarget(null); }}>
            <section role="dialog" aria-modal="true" aria-labelledby="navarro-cover-picker-title" className="w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-2xl border border-[var(--studio-border)] bg-[var(--studio-surface)] p-4 shadow-2xl sm:p-6">
              <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
                <div><h3 id="navarro-cover-picker-title" className="text-lg font-semibold text-[var(--studio-text)]">{text('Escolha uma capa', 'Choose a cover')}</h3><p className="mt-1 text-sm text-[var(--studio-muted)]">{text('20 composições NAVARRO. Sua escolha fica salva neste projeto.', '20 NAVARRO compositions. Your choice is saved to this project.')}</p></div>
                <button type="button" onClick={() => setCoverPickerTarget(null)} aria-label={text('Fechar seletor de capas', 'Close cover picker')} className="rounded-lg p-2 text-[var(--studio-muted)] hover:bg-[var(--studio-subtle)]"><X className="h-4 w-4" /></button>
              </header>
              <div className="mb-4 flex justify-end">
                <button type="button" onClick={() => { const next = (currentVariant + 1 + Math.floor(Math.random() * (PROJECT_COVER_COUNT - 1))) % PROJECT_COVER_COUNT; void saveProjectCoverVariant(targetProject.id, next); }} className="rounded-lg border border-[var(--studio-border)] px-3 py-2 text-sm text-[var(--studio-text)] hover:bg-[var(--studio-subtle)]">{text('Surpreenda-me', 'Surprise me')}</button>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-5">
                {Array.from({ length: PROJECT_COVER_COUNT }, (_, index) => (
                  <button key={index} type="button" data-testid={'project-cover-option-' + index} aria-pressed={currentVariant === index} aria-label={text('Escolher capa ' + (index + 1), 'Choose cover ' + (index + 1))} onClick={() => void saveProjectCoverVariant(targetProject.id, index)} className={'group overflow-hidden rounded-xl border text-left transition-colors hover:border-[var(--studio-accent-border)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--studio-accent-text)] ' + (currentVariant === index ? 'border-[var(--studio-accent-text)] ring-2 ring-[var(--studio-accent-text)]/30' : 'border-[var(--studio-border)]')}>
                    <div className="aspect-square"><ProjectThumbnail project={targetProject} variant={index} showCustomCover={false} /></div>
                    <span className="block px-2 py-2 text-xs text-[var(--studio-muted)]">{text('Composição', 'Composition')} {String(index + 1).padStart(2, '0')}</span>
                  </button>
                ))}
              </div>
            </section>
          </div>
        );
      })()}
      <input ref={thumbnailInputRef} type="file" accept="image/*" className="hidden" aria-label={text('Escolher miniatura do projeto', 'Choose project thumbnail')} onChange={(event) => { const file = event.target.files?.[0]; if (file) void saveProjectThumbnail(file); }} />
      {notice && <div role="status" className="flex items-center justify-between gap-3 rounded-lg border border-[var(--studio-accent-border)] bg-[var(--studio-accent-soft)] px-3 py-2 text-sm text-[var(--studio-text)]"><span>{notice}</span><button type="button" onClick={() => setNotice(null)} aria-label={text('Fechar aviso', 'Dismiss notice')}><X className="h-4 w-4" /></button></div>}
      {confirmation && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setConfirmation(null); }}><section role="alertdialog" aria-modal="true" aria-labelledby="navarro-confirm-title" aria-describedby="navarro-confirm-description" className="w-full max-w-md rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface)] p-5 shadow-2xl"><h3 id="navarro-confirm-title" className="text-lg font-semibold text-[var(--studio-text)]">{confirmation.title}</h3><p id="navarro-confirm-description" className="mt-2 text-sm leading-6 text-[var(--studio-muted)]">{confirmation.description}</p><div className="mt-5 flex justify-end gap-2"><button type="button" onClick={() => setConfirmation(null)} className="rounded-lg border border-[var(--studio-border)] px-4 py-2 text-sm">{text('Cancelar', 'Cancel')}</button><button type="button" onClick={() => { const action = confirmation.onConfirm; setConfirmation(null); action(); }} className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700">{confirmation.confirmLabel}</button></div></section></div>}
      {renameTarget && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) { setRenameTarget(null); setRenameError(null); } }}><form role="dialog" aria-modal="true" aria-labelledby="navarro-rename-title" onKeyDown={(event) => { if (event.key === 'Escape') { setRenameTarget(null); setRenameError(null); } }} onSubmit={(event) => { event.preventDefault(); void saveRename(); }} className="w-full max-w-md rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface)] p-5 shadow-2xl"><h3 id="navarro-rename-title" className="text-lg font-semibold text-[var(--studio-text)]">{renameTarget.type === 'project' ? text('Renomear projeto', 'Rename project') : renameTarget.type === 'collection' ? text('Renomear pasta', 'Rename folder') : text('Renomear documento', 'Rename document')}</h3><label htmlFor="navarro-rename-input" className="mt-4 block text-sm text-[var(--studio-muted)]">{text('Novo nome', 'New name')}</label><input id="navarro-rename-input" autoFocus value={renameTarget.name} onChange={(event) => { setRenameTarget({ ...renameTarget, name: event.target.value }); setRenameError(null); }} className="mt-1 min-h-11 w-full rounded-lg border border-[var(--studio-border)] bg-[var(--studio-bg)] px-3 text-sm text-[var(--studio-text)]" maxLength={100} />{renameError && <p role="alert" className="mt-2 text-sm text-red-500">{renameError}</p>}<div className="mt-5 flex justify-end gap-2"><button type="button" onClick={() => { setRenameTarget(null); setRenameError(null); }} className="rounded-lg border border-[var(--studio-border)] px-4 py-2 text-sm">{text('Cancelar', 'Cancel')}</button><button type="submit" disabled={!renameTarget.name.trim() || saving} className="studio-btn-accent rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-40">{saving ? text('Salvando...', 'Saving...') : text('Salvar', 'Save')}</button></div></form></div>}
      {error && <p role="alert" className="text-sm text-red-500">{error}</p>}
    </div>
  );
}
