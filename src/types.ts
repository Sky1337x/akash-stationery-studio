export type EditorTab = 'crop' | 'background' | 'lighting' | 'gemini' | 'print';

export interface PassportPreset {
  id: string;
  name: string;
  region: string;
  widthMm: number;
  heightMm: number;
  dpi: number;
  /** Fraction of height from top where top of crown ideally sits */
  crownTopRatio: number;
  /** Fraction of height from top where eye line ideally sits */
  eyeLineRatio: number;
  /** Fraction of height from top where chin ideally sits */
  chinBottomRatio: number;
  note: string;
}

export interface CropTransform {
  zoom: number;
  offsetX: number;
  offsetY: number;
  rotation: number; // degrees (-180 to 180)
  flipH: boolean;
}

export type BgRemovalModel = 'isnet_fp16' | 'isnet' | 'isnet_quint8';

export interface BackgroundSettings {
  removed: boolean;
  bgColor: string;
  edgeFeather: number; // 0..10
  edgeTighten: number; // 0..4 px erosion
  edgeDecontaminate: number; // 0..100 %
  edgeCrispness: number; // 0..100 %
  bgModel: BgRemovalModel;
}

export interface LightingSettings {
  brightness: number; // -50..50
  contrast: number; // -50..50
  exposure: number; // -50..50
  shadows: number; // -50..50
  warmth: number; // -50..50
  saturation: number; // -50..50
  sharpness: number; // 0..100
  soften: number; // 0..100
}

export type SheetOrientation = 'auto' | 'portrait' | 'landscape';
export type SheetUnit = 'in' | 'mm';

export interface PaperSize {
  id: string;
  name: string;
  widthMm: number;
  heightMm: number;
}

export interface PrintSheetConfig {
  paperId: string;
  customWidth: number;
  customHeight: number;
  customUnit: SheetUnit;
  orientation: SheetOrientation;
  copies: number; // 0 = auto-fit max
  gapMm: number;
  marginMm: number;
  showCutMarks: boolean;
  showBorder: boolean;
  borderWidthMm?: number;
  borderColor?: string;
  autoRotateForFit: boolean;
}

export interface HistorySnapshot {
  label: string;
  originalSrc: string;
  cutoutSrc: string | null;
  crop: CropTransform;
  background: BackgroundSettings;
  lighting: LightingSettings;
}

export interface GeminiQuickAction {
  id: string;
  label: string;
  description: string;
  prompt: string;
}

export type AppMode = 'passport' | 'collage' | 'blend';

export type CollageUnit = 'in' | 'cm' | 'mm';

export type HeroStyleMode = 'off' | 'both' | 'frame-only' | 'shadow-only';

export type CollageLayoutStyle =
  | 'aspect-bento'
  | 'uniform-grid'
  | 'smart-rows'
  | 'hero-left'
  | 'hero-top';

export interface CollageCell {
  id: string;
  imageSrc: string | null;
  zoom: number;
  offsetX: number; // fraction of cell width (-1..1)
  offsetY: number; // fraction of cell height (-1..1)
  rotation: number; // degrees
  flipH: boolean;
  opacity?: number; // 0.1..1
}

export interface CollageSlotRect {
  index: number;
  xMm: number;
  yMm: number;
  wMm: number;
  hMm: number;
}

export interface CollagePinnedFocal {
  index: number;
  x: number; // 0..1 normalized horizontal position
  y: number; // 0..1 normalized vertical position
  sizeRatio: number; // 0.05..0.65 fraction of frame area
  lockWidthRatio?: number; // preserves exact original slot width while dragging
  lockHeightRatio?: number; // preserves exact original slot height while dragging
}

export interface CollageConfig {
  presetId: string;
  frameWidth: number;
  frameHeight: number;
  unit: CollageUnit;
  quantity: number;
  layoutStyle: CollageLayoutStyle;
  layoutSeed?: number;
  pinnedFocal?: CollagePinnedFocal | null;
  gapMm: number;
  marginMm: number;
  cornerRadiusMm: number;
  bgColor: string;
  bgImageSrc?: string | null;
  bgBlurMm: number;
  bgOpacity: number; // 0.1..1
  borderWidthMm: number;
  borderColor: string;
  shadowEnabled: boolean;
  shadowColor?: string;
  shadowBlurMm: number;
  shadowOffsetMm: number;
  shadowOpacity: number; // 0..1
  glowEnabled?: boolean;
  glowColor?: string;
  glowBlurMm?: number;
  glowOpacity?: number; // 0..1
  softEdges?: boolean;
  featherMm?: number;
  overlapMm?: number;
  heroCrispFrame?: boolean;
  heroIndex?: number | null;
  heroStyle?: HeroStyleMode;
  heroFrameColor?: string;
  heroFrameWidthMm?: number;
  heroShadowColor?: string;
  vignetteOpacity?: number; // 0..1
  vignetteColor?: string;
}

export interface AppUpdateStatusPayload {
  state: 'idle' | 'checking' | 'available' | 'downloading' | 'downloaded' | 'up-to-date' | 'error';
  version?: string;
  percent?: number;
  message?: string;
}

export interface AkashDesktopBridge {
  platform: string;
  isDesktop: boolean;
  openLegacyWindowsPrint: (
    dataUrl: string,
    filenamePrefix?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  getAppVersion?: () => Promise<string>;
  checkForUpdates?: () => Promise<{ ok: boolean; version?: string; error?: string }>;
  downloadUpdate?: () => Promise<{ ok: boolean; error?: string }>;
  installUpdate?: () => Promise<{ ok: boolean }>;
  onUpdateStatus?: (callback: (payload: AppUpdateStatusPayload) => void) => () => void;
}

declare global {
  interface Window {
    akashDesktop?: AkashDesktopBridge;
  }
}


