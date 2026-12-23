export type EditorTab = 'crop' | 'background' | 'lighting' | 'print';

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

export type AppMode = 'passport' | 'collage' | 'blend';

export type CollageUnit = 'in' | 'cm' | 'mm';

export type HeroStyleMode = 'off' | 'both' | 'frame-only' | 'shadow-only';

export type CollageLayoutStyle =
  | 'aspect-bento'
  | 'uniform-grid'
  | 'smart-rows'
  | 'hero-left'
  | 'hero-top';

export interface CollageCropRect {
  x: number; // 0..1 relative to original image width
  y: number; // 0..1 relative to original image height
  w: number; // 0..1 relative to original image width
  h: number; // 0..1 relative to original image height
}

export interface CollageCell {
  id: string;
  imageSrc: string | null;
  originalImageSrc?: string | null;
  cropRect?: CollageCropRect | null;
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

export interface CollageTextLayer {
  id: string;
  text: string;
  x: number; // 0..1 normalized center X on frame
  y: number; // 0..1 normalized center Y on frame
  fontFamily: string;
  fontSizeMm: number; // physical height in mm so preview & 300 DPI export match
  color: string;
  strokeColor: string;
  strokeWidthMm: number;
  bgColor: string;
  bgOpacity: number; // 0..1
  bgPaddingMm: number;
  bold: boolean;
  italic: boolean;
  align: 'left' | 'center' | 'right';
  rotation: number; // degrees (-180..180)
  opacity: number; // 0.1..1
  letterSpacing: number; // em fraction (-0.05..0.5)
  shadowEnabled: boolean;
  shadowColor: string;
  shadowBlurMm: number;
}

export interface CollageDecorationLayer {
  id: string;
  kind: 'emoji' | 'clipart' | 'image';
  name: string;
  content: string; // emoji char, SVG data URL, or uploaded image data URL
  x: number; // 0..1 normalized center X on frame
  y: number; // 0..1 normalized center Y on frame
  sizeMm: number; // physical max dimension in mm
  rotation: number; // degrees (-180..180)
  opacity: number; // 0.1..1
  flipH: boolean;
  shadowEnabled: boolean;
  shadowBlurMm: number;
  shadowColor: string;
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
  layoutLocked?: boolean;
  lockedTopIndex?: number | null;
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

export interface SavedCustomSticker {
  id: string;
  name: string;
  mimeType: string;
  dataUrl: string;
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
  listCustomStickers?: () => Promise<SavedCustomSticker[]>;
  saveCustomSticker?: (
    name: string,
    dataUrl: string
  ) => Promise<{ ok: boolean; item?: SavedCustomSticker; sticker?: SavedCustomSticker; error?: string }>;
  deleteCustomSticker?: (id: string) => Promise<{ ok: boolean }>;
  openCustomStickersFolder?: () => Promise<{ ok: boolean; path?: string; error?: string }>;
  listCustomBackgrounds?: () => Promise<SavedCustomSticker[]>;
  saveCustomBackground?: (
    name: string,
    dataUrl: string
  ) => Promise<{ ok: boolean; item?: SavedCustomSticker; error?: string }>;
  deleteCustomBackground?: (id: string) => Promise<{ ok: boolean }>;
  openCustomBackgroundsFolder?: () => Promise<{ ok: boolean; path?: string; error?: string }>;
  onUpdateStatus?: (callback: (payload: AppUpdateStatusPayload) => void) => () => void;
}

declare global {
  interface Window {
    akashDesktop?: AkashDesktopBridge;
  }
}


