export type PortDirection = 'input' | 'output' | 'bidirectional';

export type SignalType =
  | 'audio'
  | 'mic'
  | 'instrument'
  | 'line'
  | 'digital'
  | 'midi'
  | 'usb'
  | 'power'
  | 'video'
  | 'other'
  | 'nao_especificado';

export type ConnectionCategory =
  | 'audio'
  | 'retorno'
  | 'mic'
  | 'midi'
  | 'usb_dados'
  | 'energia'
  | 'video'
  | 'outro';

export type EquipmentSymbol =
  | 'keyboard'
  | 'guitar'
  | 'bass'
  | 'drums'
  | 'microphone'
  | 'amp'
  | 'pedalboard'
  | 'monitor'
  | 'laptop'
  | 'pad'
  | 'interface'
  | 'mixer'
  | 'pa'
  | 'power'
  | 'stand'
  | 'di'
  | 'musician'
  | 'generic';

export interface CategoryDefinition {
  id: string;
  label: string;
  defaultSymbol: EquipmentSymbol;
}

export interface EquipmentPort {
  id: string;
  name: string;
  direction: PortDirection;
  signalType: SignalType;
  connectorType: string; // e.g., 'XLR', 'P10', 'Não especificado', etc.
}

export type DrumComponentType = 'tom' | 'snare' | 'kick' | 'cymbal' | 'other';
export type CymbalSubtype = 'hihat' | 'crash' | 'ride' | 'splash' | 'china' | 'custom';
export type KickPedalType = 'single' | 'double';
export type DrumKitType = 'acoustic' | 'electronic';

export interface DetailedDrumComponentItem {
  id: string;
  type: DrumComponentType;
  name: string;
  subtype?: CymbalSubtype;
  size?: string;
}

export interface DetailedDrumConfiguration {
  kitType: DrumKitType;
  kickPedal: KickPedalType;
  components: DetailedDrumComponentItem[];
}

export interface DrumConfiguration {
  needsPower: boolean;
  powerCount: number;
  isMicd: boolean;
  micCount: number;
  detailedConfig?: DetailedDrumConfiguration;
}

export type AcousticGuitarStringType = 'steel' | 'nylon';
export type AcousticGuitarCaptureMethod = 'mic' | 'line' | 'both';

export interface AcousticGuitarConfig {
  stringType: AcousticGuitarStringType;
  captureMethod: AcousticGuitarCaptureMethod;
  micCount: number;
  micLabels?: string[];
  requiresPhantomPower?: boolean;
  useDI?: boolean;
}

export interface EquipmentItem {
  id: string;
  name: string;
  category: string;
  symbol?: EquipmentSymbol;
  quantity: number;
  identification: string;
  group?: string;
  owner: 'artista' | 'casa';
  x: number; // percentage (0 - 100) on stage
  y: number; // percentage (0 - 100) on stage
  widthPct?: number; // independent width % of stage (7 to 48)
  heightPct?: number; // independent height % of stage (9 to 45)
  scale?: number; // legacy proportional fallback (0.7 to 1.6, default 1) when widthPct/heightPct are unset
  rotation?: number; // 0, 90, 180, 270
  positioned?: boolean; // true if placed on stage
  ports: EquipmentPort[];
  requiresPower?: boolean;
  powerCount?: number;
  powerSocketsCount?: number;
  drumConfig?: DrumConfiguration;
  acousticGuitarConfig?: AcousticGuitarConfig;
  notes?: string;
  color?: string;
}

export interface CableWaypoint {
  x: number; // percentage (0 - 100) on stage
  y: number; // percentage (0 - 100) on stage
}

export interface ConnectionItem {
  id: string;
  label?: string;
  sourceEquipmentId: string;
  sourcePortId: string;
  destEquipmentId: string;
  destPortId: string;
  signalType: SignalType;
  category?: ConnectionCategory;
  cableType: string;
  quantity?: number;
  length?: string;
  notes?: string;
  color?: string;
  lineStyle?: 'solid' | 'dashed' | 'dotted';
  waypoints?: CableWaypoint[];
  routeMode?: 'auto' | 'manual';
}

export interface ConnectionCategoryStyle {
  category: ConnectionCategory;
  label: string;
  color: string;
  lineStyle: 'solid' | 'dashed' | 'dotted';
}

export interface HouseRequirementItem {
  id: string;
  category: string;
  title: string;
  description: string;
  quantity: number;
  notes?: string;
}

export interface HouseInfrastructure {
  paChannelsRequired: number | null;
  paDescription: string;
  monitorsRequired: number | null;
  monitorMixesCount: number | null;
  monitorsDescription: string;
  stageDimensions: string;
  stageNotes: string;
  powerDrops: string;
  powerVoltage: string;
  risersCount: number | null;
  risersDimensions: string;
  standsCount: number | null;
  additionalRequests?: string;
  customRequirements: HouseRequirementItem[];
}

export interface ShowDetails {
  artistName: string;
  showName: string;
  lineUp: string;
  musiciansCount: number | null;
  venueOrEvent: string;
  contactName: string;
  contactPhone: string;
  contactEmail: string;
  contactSocial?: string;
  durationMinutes: number | null;
  setupTimeMinutes: number | null;
  soundCheckMinutes: number | null;
  scheduleNotes?: string;
  stageDisposition?: string;
  accentColor?: string;
  pdfWatermarkEnabled?: boolean;
  pdfWatermarkText?: string;
  pdfWatermarkOpacity?: number;
  pdfLogoDataUrl?: string;
  notes: string;
  bureaucracyNotes?: string;
}

export interface StageRouteArea {
  id: string;
  label: string;
  kind: 'avoid' | 'corridor';
  x: number; // left edge percentage (0 - 100)
  y: number; // top edge percentage (0 - 100)
  width: number; // width percentage
  height: number; // height percentage
}

export interface StageLabelItem {
  id: string;
  text: string;
  x: number; // percentage (0 - 100)
  y: number; // percentage (0 - 100)
  role?: 'back' | 'front' | 'left' | 'right' | 'custom';
}

export interface StageConfig {
  showGrid: boolean;
  snapToGrid: boolean;
  gridStepPercent: number; // 5, 10, 15
  compactMode: boolean;
  showGroupBoxes?: boolean;
  showCableLabels?: boolean;
  showEquipmentLabels?: boolean;
  showMapTexts?: boolean;
  showCables?: boolean;
  autoOrganizeOnExport?: boolean;
  routeAreas?: StageRouteArea[];
  stageLabels?: StageLabelItem[];
  stageType?: 'italian' | 'arena' | 'semi_arena' | 'traverse' | 'custom';
}

export type StageElementType =
  | 'person'
  | 'prop'
  | 'chair'
  | 'table'
  | 'marker'
  | 'arrow'
  | 'circle'
  | 'rectangle'
  | 'triangle'
  | 'zone'
  | 'text';

export interface StageElementItem {
  id: string;
  type: StageElementType;
  label: string;
  x: number; // center % (0 - 100)
  y: number; // center % (0 - 100)
  widthPct: number; // width %
  heightPct: number; // height %
  rotation: number; // degrees
  color: string; // hex color
  opacity?: number;
  fontSize?: number; // px base size on canvas (e.g. 10 - 32)
  textAlign?: 'left' | 'center' | 'right';
  fontWeight?: 'normal' | 'bold';
}

export interface RiderState {
  showDetails: ShowDetails;
  categories: CategoryDefinition[];
  equipments: EquipmentItem[];
  connections: ConnectionItem[];
  connectionStyles: ConnectionCategoryStyle[];
  houseInfra: HouseInfrastructure;
  stageConfig: StageConfig;
  stageElements?: StageElementItem[];
  activeTab: 'dados' | 'equipamentos' | 'mapa' | 'cabos' | 'infra' | 'previa';
  demoLoaded: boolean;
}

export type TemplateCategory =
  | 'solo_acustico'
  | 'rock_bandas'
  | 'eletronica'
  | 'outras';

export type TemplateComplexity = 'basico' | 'intermediario' | 'avancado';

export interface RiderTemplate {
  id: string;
  name: string;
  category: TemplateCategory;
  complexity: TemplateComplexity;
  musiciansCount: number;
  formationDescription: string;
  includedInstruments: string[];
  configuredSummary: string;
  isOfficial: boolean;
  supportsAcousticGuitarWizard?: boolean;
  createdAt?: string;
  updatedAt?: string;
  state: RiderState;
}
