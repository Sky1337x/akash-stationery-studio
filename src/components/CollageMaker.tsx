import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowLeftRight,
  Bold,
  Copy,
  Crop,
  Download,
  FlipHorizontal,
  FolderOpen,
  Grid2x2,
  GripVertical,
  Image as ImageIcon,
  Italic,
  Lock,
  Move,
  Pin,
  Plus,
  Printer,
  RotateCcw,
  Shuffle,
  Sliders,
  Smile,
  Sparkles,
  Trash2,
  Type,
  Unlock,
  Upload,
} from 'lucide-react';
import type {
  CollageCell,
  CollageConfig,
  CollageDecorationLayer,
  CollageLayoutStyle,
  CollageSlotRect,
  CollageTextLayer,
  CollageUnit,
  HeroStyleMode,
  SavedCustomSticker,
} from '../types';
import {
  BUILTIN_CLIPARTS,
  CLIPART_CATEGORIES,
  EMOJI_CATEGORIES,
  EMOJI_KEYWORDS,
  type ClipArtItem,
} from '../constants/decorations';
import { loadImage, mmToPx } from '../utils/imageProcessing';
import { PsdIcon } from './PsdIcon';
import { CollageCropModal } from './CollageCropModal';
import {
  COLLAGE_FRAME_PRESETS,
  CURATED_STUDIO_FONTS,
  exportCollageToPsdBlob,
  fromMm,
  generateCollageSlots,
  getDecorationNormalizedSize,
  getTextLayerNormalizedSize,
  renderCollageToCanvas,
  toMm,
} from '../utils/collageLayout';
import { isWindowsDesktopApp, printImageDataUrl } from '../utils/printHelper';
import {
  hasDesktopBackgroundStorage,
  hasDesktopStickerStorage,
  loadSavedBackgrounds,
  loadSavedStickers,
  openCustomBackgroundsFolder,
  openCustomStickersFolder,
  persistCustomBackground,
  persistCustomSticker,
  removeSavedBackground,
  removeSavedSticker,
} from '../utils/stickerStorage';

const STORAGE_KEY_LAST_FONT = 'akash_studio_last_font_v1';

function loadLastFont(): string {
  try {
    return localStorage.getItem(STORAGE_KEY_LAST_FONT) || 'Segoe Script';
  } catch {
    return 'Segoe Script';
  }
}

function createTextLayer(index: number, fontFamily: string): CollageTextLayer {
  return {
    id: `text-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`,
    text: 'Your Text Here',
    x: 0.5,
    y: Math.min(0.9, Math.max(0.1, 0.85 - (index % 5) * 0.08)),
    fontFamily: fontFamily || 'Segoe Script',
    fontSizeMm: 14,
    color: '#FFFFFF',
    strokeColor: '#000000',
    strokeWidthMm: 0.4,
    bgColor: '#000000',
    bgOpacity: 0,
    bgPaddingMm: 3,
    bold: false,
    italic: false,
    align: 'center',
    rotation: 0,
    opacity: 1,
    letterSpacing: 0,
    shadowEnabled: true,
    shadowColor: '#000000',
    shadowBlurMm: 2,
  };
}

function createPhotoCell(index: number, imageSrc: string): CollageCell {
  return {
    id: `cell-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`,
    imageSrc,
    zoom: 1,
    offsetX: 0,
    offsetY: 0,
    rotation: 0,
    flipH: false,
    opacity: 1,
  };
}

const RangeRow: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (val: number) => void;
}> = ({ label, value, min, max, step = 1, unit = '', onChange }) => (
  <div className="space-y-1">
    <div className="flex items-center justify-between text-xs">
      <span className="text-zinc-300">{label}</span>
      <span className="font-mono text-[11px] text-zinc-400">
        {value}
        {unit}
      </span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="studio-slider w-full"
    />
  </div>
);

const ColorPickerRow: React.FC<{
  label: string;
  value: string;
  swatches: string[];
  onChange: (color: string) => void;
}> = ({ label, value, swatches, onChange }) => (
  <div className="flex items-center justify-between text-xs">
    <span className="text-zinc-300">{label}</span>
    <div className="flex items-center gap-1.5">
      {swatches.map((col) => (
        <button
          key={col}
          type="button"
          onClick={() => onChange(col)}
          style={{ backgroundColor: col }}
          className={`h-4 w-4 rounded-full border ${
            value.toLowerCase() === col.toLowerCase()
              ? 'border-indigo-400 ring-2 ring-indigo-500/40'
              : 'border-zinc-600'
          }`}
        />
      ))}
      <input
        type="color"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-5 w-7 cursor-pointer rounded border border-zinc-700 bg-transparent"
      />
    </div>
  </div>
);

const STORAGE_KEY_COLLAGE_PREFS = 'akash_studio_collage_prefs_v1';
const STORAGE_KEY_BLEND_PREFS = 'akash_studio_blend_prefs_v1';

function loadSavedCollagePrefs(storageKey: string) {
  try {
    const raw = localStorage.getItem(storageKey);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export interface CollageMakerProps {
  mode?: 'normal' | 'blend';
  hidden?: boolean;
}

export const CollageMaker: React.FC<CollageMakerProps> = ({
  mode = 'normal',
  hidden = false,
}) => {
  const isBlend = mode === 'blend';
  const storageKey = isBlend ? STORAGE_KEY_BLEND_PREFS : STORAGE_KEY_COLLAGE_PREFS;

  const multiUploadRef = useRef<HTMLInputElement | null>(null);
  const singleSlotUploadRef = useRef<HTMLInputElement | null>(null);
  const bgUploadRef = useRef<HTMLInputElement | null>(null);
  const fontUploadRef = useRef<HTMLInputElement | null>(null);
  const stickerUploadRef = useRef<HTMLInputElement | null>(null);
  const textInputRef = useRef<HTMLTextAreaElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageBoxRef = useRef<HTMLDivElement | null>(null);

  const [config, setConfig] = useState<Omit<CollageConfig, 'quantity'>>(() => ({
    presetId: '8x10',
    frameWidth: 8,
    frameHeight: 10,
    unit: 'in',
    layoutStyle: 'aspect-bento',
    layoutSeed: 0,
    gapMm: isBlend ? 0 : 4,
    marginMm: isBlend ? 2 : 6,
    cornerRadiusMm: isBlend ? 0 : 2,
    bgColor: '#FFFFFF',
    bgBlurMm: 4,
    bgOpacity: 1,
    borderWidthMm: 0,
    borderColor: '#FFFFFF',
    shadowEnabled: !isBlend,
    shadowColor: '#000000',
    shadowBlurMm: 5,
    shadowOffsetMm: 2.5,
    shadowOpacity: 0.28,
    glowEnabled: false,
    glowColor: '#FFFFFF',
    glowBlurMm: 8,
    glowOpacity: 0.75,
    featherMm: isBlend ? 10 : 0,
    overlapMm: isBlend ? 14 : 0,
    heroFrameColor: '#FFFFFF',
    heroFrameWidthMm: 2,
    heroShadowColor: '#000000',
    vignetteOpacity: 0,
    vignetteColor: '#FBCFE8',
    ...(loadSavedCollagePrefs(storageKey) || {}),
    softEdges: isBlend,
    heroCrispFrame: false,
    heroIndex: null,
    heroStyle: 'off' as HeroStyleMode,
    layoutLocked: false,
    lockedTopIndex: null,
    pinnedFocal: null,
    bgImageSrc: null,
  }));

  useEffect(() => {
    try {
      const {
        bgImageSrc: _bg,
        pinnedFocal: _pin,
        layoutLocked: _lock,
        lockedTopIndex: _top,
        heroCrispFrame: _hero,
        heroIndex: _hi,
        heroStyle: _hs,
        ...persistable
      } = config;
      localStorage.setItem(storageKey, JSON.stringify(persistable));
    } catch {
      // Ignore storage errors
    }
  }, [config, storageKey]);

  const [cells, setCells] = useState<CollageCell[]>([]);
  const [lockedSlots, setLockedSlots] = useState<
    Array<{ index: number; x: number; y: number; w: number; h: number }>
  >([]);
  const [loadedImages, setLoadedImages] = useState<Record<string, HTMLImageElement>>({});
  const [selectedIndex, setSelectedIndex] = useState<number>(0);
  const [inspectorTab, setInspectorTab] = useState<'layout' | 'photo' | 'text' | 'decor' | 'background'>('layout');
  const [savedBackgrounds, setSavedBackgrounds] = useState<SavedCustomSticker[]>([]);
  const [textLayers, setTextLayers] = useState<CollageTextLayer[]>([]);
  const [selectedTextId, setSelectedTextId] = useState<string | null>(null);
  const [lastFontFamily, setLastFontFamily] = useState<string>(() => loadLastFont());
  const [decorations, setDecorations] = useState<CollageDecorationLayer[]>([]);
  const [savedStickers, setSavedStickers] = useState<SavedCustomSticker[]>([]);
  const [selectedDecorId, setSelectedDecorId] = useState<string | null>(null);
  const [decorSubTab, setDecorSubTab] = useState<'emoji' | 'clipart'>('emoji');
  const [decorSearch, setDecorSearch] = useState<string>('');
  const [emojiCategory, setEmojiCategory] = useState<string>('all');
  const [customEmojiInput, setCustomEmojiInput] = useState<string>('');
  const [clipartCategory, setClipartCategory] = useState<ClipArtItem['category'] | 'all'>('pastel');
  const [draggingDecorId, setDraggingDecorId] = useState<string | null>(null);
  const decorDragRef = useRef<{
    active: boolean;
    mode: 'move' | 'scale';
    id: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origSizeMm: number;
  }>({
    active: false,
    mode: 'move',
    id: '',
    startX: 0,
    startY: 0,
    origX: 0.5,
    origY: 0.5,
    origSizeMm: 24,
  });
  const [localFonts, setLocalFonts] = useState<string[]>([]);
  const [customFonts, setCustomFonts] = useState<string[]>([]);
  const [fontStatus, setFontStatus] = useState<string | null>(null);
  const [draggingTextId, setDraggingTextId] = useState<string | null>(null);
  const textDragRef = useRef<{
    active: boolean;
    mode: 'move' | 'scale';
    id: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origFontSizeMm: number;
  }>({
    active: false,
    mode: 'move',
    id: '',
    startX: 0,
    startY: 0,
    origX: 0.5,
    origY: 0.5,
    origFontSizeMm: 14,
  });
  const [dragMode, setDragMode] = useState<'pan' | 'reposition'>('pan');
  const [repositioningIndex, setRepositioningIndex] = useState<number | null>(null);
  const [resizingIndex, setResizingIndex] = useState<number | null>(null);
  const [swapSourceIndex, setSwapSourceIndex] = useState<number | null>(null);
  const [targetUploadIndex, setTargetUploadIndex] = useState<number>(0);
  const [cropModalIndex, setCropModalIndex] = useState<number | null>(null);
  const [printUrl, setPrintUrl] = useState<string | null>(null);

  type ResizeHandle = 'n' | 's' | 'w' | 'e' | 'nw' | 'ne' | 'sw' | 'se';

  const dragRef = useRef<{
    active: boolean;
    mode: 'pan' | 'reposition' | 'resize';
    slotIndex: number;
    handle: ResizeHandle;
    startX: number;
    startY: number;
    origOffsetX: number;
    origOffsetY: number;
    slotPxW: number;
    slotPxH: number;
    lockWidthRatio: number;
    lockHeightRatio: number;
    sizeRatio: number;
    grabOffsetX: number;
    grabOffsetY: number;
    origLeftMm: number;
    origTopMm: number;
    origWMm: number;
    origHMm: number;
  }>({
    active: false,
    mode: 'pan',
    slotIndex: 0,
    handle: 'se',
    startX: 0,
    startY: 0,
    origOffsetX: 0,
    origOffsetY: 0,
    slotPxW: 100,
    slotPxH: 100,
    lockWidthRatio: 0.25,
    lockHeightRatio: 0.25,
    sizeRatio: 0.25,
    grabOffsetX: 0,
    grabOffsetY: 0,
    origLeftMm: 0,
    origTopMm: 0,
    origWMm: 50,
    origHMm: 50,
  });

  // Load saved custom stickers & backgrounds from Windows userData (desktop only)
  useEffect(() => {
    let active = true;
    loadSavedStickers().then((list) => {
      if (active) setSavedStickers(list);
    });
    loadSavedBackgrounds().then((list) => {
      if (active) setSavedBackgrounds(list);
    });
    return () => {
      active = false;
    };
  }, []);

  // Clamp selectedIndex if cells shrink
  useEffect(() => {
    if (cells.length === 0) {
      setSelectedIndex(0);
      setSwapSourceIndex(null);
    } else if (selectedIndex >= cells.length) {
      setSelectedIndex(cells.length - 1);
    }
  }, [cells.length, selectedIndex]);

  // Load any newly added imageSrc values (cells + background photo + non-emoji decorations) into HTMLImageElement cache
  useEffect(() => {
    const allSrcs = [
      ...cells.map((c) => c.imageSrc),
      config.bgImageSrc ?? null,
      ...decorations.filter((d) => d.kind !== 'emoji').map((d) => d.content),
    ];
    const missing = allSrcs.filter((src): src is string => src !== null && !loadedImages[src]);

    if (missing.length === 0) return;

    let cancelled = false;
    Promise.all(
      Array.from(new Set(missing)).map(async (src) => {
        const img = await loadImage(src);
        return [src, img] as const;
      })
    ).then((entries) => {
      if (cancelled) return;
      setLoadedImages((prev) => {
        const next = { ...prev };
        for (const [src, img] of entries) {
          next[src] = img;
        }
        return next;
      });
    });

    return () => {
      cancelled = true;
    };
  }, [cells, config.bgImageSrc, decorations, loadedImages]);

  const frameWmm = useMemo(
    () => Math.max(20, toMm(config.frameWidth, config.unit)),
    [config.frameWidth, config.unit]
  );
  const frameHmm = useMemo(
    () => Math.max(20, toMm(config.frameHeight, config.unit)),
    [config.frameHeight, config.unit]
  );

  const fullConfig: CollageConfig = useMemo(
    () => ({
      ...config,
      quantity: Math.max(1, cells.length),
    }),
    [config, cells.length]
  );

  const photoAspects = useMemo(() => {
    return cells.map((cell) => {
      const img = cell.imageSrc ? loadedImages[cell.imageSrc] : undefined;
      if (!img || !img.naturalWidth || !img.naturalHeight) return 1;
      let aspect = img.naturalWidth / img.naturalHeight;
      const absRot = Math.abs(cell.rotation % 180);
      if (absRot > 45 && absRot < 135) {
        aspect = 1 / aspect;
      }
      return aspect;
    });
  }, [cells, loadedImages]);

  const slots: CollageSlotRect[] = useMemo(() => {
    if (cells.length === 0) return [];
    if (config.layoutLocked && lockedSlots.length === cells.length) {
      return lockedSlots.map((ls) => ({
        index: ls.index,
        xMm: ls.x * frameWmm,
        yMm: ls.y * frameHmm,
        wMm: ls.w * frameWmm,
        hMm: ls.h * frameHmm,
      }));
    }
    return generateCollageSlots(
      cells.length,
      frameWmm,
      frameHmm,
      config.marginMm,
      config.gapMm,
      config.layoutStyle,
      photoAspects,
      config.layoutSeed || 0,
      config.pinnedFocal
    );
  }, [
    cells.length,
    frameWmm,
    frameHmm,
    config.marginMm,
    config.gapMm,
    config.layoutStyle,
    config.layoutLocked,
    lockedSlots,
    photoAspects,
    config.layoutSeed,
    config.pinnedFocal,
  ]);

  // Keep lockedSlots initialized / appended without disturbing existing locked photos
  useEffect(() => {
    if (!config.layoutLocked) return;
    if (cells.length === 0) {
      if (lockedSlots.length > 0) setLockedSlots([]);
      return;
    }
    if (lockedSlots.length < cells.length) {
      setLockedSlots((prev) => {
        if (prev.length === 0) {
          const initial = generateCollageSlots(
            cells.length,
            frameWmm,
            frameHmm,
            config.marginMm,
            config.gapMm,
            config.layoutStyle,
            photoAspects,
            config.layoutSeed || 0,
            config.pinnedFocal
          );
          return initial.map((s) => ({
            index: s.index,
            x: s.xMm / frameWmm,
            y: s.yMm / frameHmm,
            w: s.wMm / frameWmm,
            h: s.hMm / frameHmm,
          }));
        }
        const next = [...prev];
        for (let i = prev.length; i < cells.length; i++) {
          const offset = ((i - prev.length) % 6) * 0.03;
          const w = 0.28;
          const h = 0.28;
          next.push({
            index: i,
            x: Math.min(1 - w, Math.max(0, 0.36 + offset)),
            y: Math.min(1 - h, Math.max(0, 0.36 + offset)),
            w,
            h,
          });
        }
        return next;
      });
    }
  }, [
    cells.length,
    config.layoutLocked,
    config.marginMm,
    config.gapMm,
    config.layoutStyle,
    config.layoutSeed,
    config.pinnedFocal,
    frameWmm,
    frameHmm,
    lockedSlots.length,
    photoAspects,
  ]);

  const toggleLayoutLock = useCallback(() => {
    if (!config.layoutLocked) {
      const snapshot = slots.map((s) => ({
        index: s.index,
        x: s.xMm / frameWmm,
        y: s.yMm / frameHmm,
        w: s.wMm / frameWmm,
        h: s.hMm / frameHmm,
      }));
      setLockedSlots(snapshot);
      setConfig((c) => ({
        ...c,
        layoutLocked: true,
        pinnedFocal: null,
        lockedTopIndex: null,
      }));
    } else {
      setLockedSlots([]);
      setConfig((c) => ({
        ...c,
        layoutLocked: false,
        pinnedFocal: null,
        lockedTopIndex: null,
      }));
    }
  }, [config.layoutLocked, frameHmm, frameWmm, slots]);

  // Fast interactive DPI (caps preview longest edge around 1400px for smooth 60fps dragging)
  const previewDpi = useMemo(() => {
    const maxDimMm = Math.max(frameWmm, frameHmm);
    return Math.max(60, Math.min(150, Math.round((1400 / maxDimMm) * 25.4)));
  }, [frameWmm, frameHmm]);

  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas || cells.length === 0) return;
    renderCollageToCanvas(
      canvas,
      slots,
      cells,
      loadedImages,
      fullConfig,
      previewDpi,
      textLayers,
      decorations
    );
  }, [slots, cells, loadedImages, fullConfig, previewDpi, textLayers, decorations]);

  const readFilesAsDataUrls = async (fileList: FileList | File[]): Promise<string[]> => {
    const files = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
    return Promise.all(
      files.map(
        (file) =>
          new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result));
            reader.onerror = () => reject(new Error('Failed to read file'));
            reader.readAsDataURL(file);
          })
      )
    );
  };

  const handleMultiUpload = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const urls = await readFilesAsDataUrls(fileList);
    if (urls.length === 0) return;

    setCells((prev) => {
      const remainingCap = Math.max(0, 36 - prev.length);
      const toAdd = urls.slice(0, remainingCap);
      const added = toAdd.map((url, idx) => createPhotoCell(prev.length + idx, url));
      return [...prev, ...added];
    });
  };

  const handleReplaceSlot = async (fileList: FileList | null, slotIndex: number) => {
    if (!fileList || fileList.length === 0) return;
    const urls = await readFilesAsDataUrls(fileList);
    if (!urls[0]) return;

    setCells((prev) => {
      const next = [...prev];
      next[slotIndex] = createPhotoCell(slotIndex, urls[0]);
      return next;
    });
    setSelectedIndex(slotIndex);
  };

  const handleRemoveSlot = (slotIndex: number) => {
    setCells((prev) => prev.filter((_, i) => i !== slotIndex));
    setLockedSlots((prev) =>
      prev
        .filter((s) => s.index !== slotIndex)
        .map((s) => (s.index > slotIndex ? { ...s, index: s.index - 1 } : s))
    );
    setSwapSourceIndex(null);
    setConfig((c) => {
      let nextPinned = c.pinnedFocal;
      if (nextPinned) {
        if (nextPinned.index === slotIndex) nextPinned = null;
        else if (nextPinned.index > slotIndex) {
          nextPinned = { ...nextPinned, index: nextPinned.index - 1 };
        }
      }
      let nextTopIdx = c.lockedTopIndex ?? null;
      if (nextTopIdx !== null) {
        if (nextTopIdx === slotIndex) nextTopIdx = null;
        else if (nextTopIdx > slotIndex) nextTopIdx = nextTopIdx - 1;
      }
      let nextHeroIdx = c.heroIndex ?? null;
      let nextHeroStyle = c.heroStyle || 'off';
      let nextHeroCrisp = Boolean(c.heroCrispFrame);
      if (nextHeroIdx !== null) {
        if (nextHeroIdx === slotIndex) {
          nextHeroIdx = null;
          nextHeroStyle = 'off';
          nextHeroCrisp = false;
        } else if (nextHeroIdx > slotIndex) {
          nextHeroIdx = nextHeroIdx - 1;
        }
      }
      return {
        ...c,
        pinnedFocal: nextPinned,
        lockedTopIndex: nextTopIdx,
        heroIndex: nextHeroIdx,
        heroStyle: nextHeroStyle,
        heroCrispFrame: nextHeroCrisp,
      };
    });
  };

  const updateCell = useCallback((index: number, patch: Partial<CollageCell>) => {
    setCells((prev) => {
      const next = [...prev];
      if (!next[index]) return prev;
      next[index] = { ...next[index], ...patch };
      return next;
    });
  }, []);

  const getSlotSizeSnapshot = (slotIndex: number) => {
    const usableW = Math.max(10, frameWmm - config.marginMm * 2);
    const usableH = Math.max(10, frameHmm - config.marginMm * 2);
    const currentSlot = slots.find((s) => s.index === slotIndex);
    if (!currentSlot) {
      return {
        lockWidthRatio: 0.3,
        lockHeightRatio: 0.3,
        sizeRatio: 0.25,
        centerX: 0.5,
        centerY: 0.5,
      };
    }
    const lockWidthRatio = currentSlot.wMm / usableW;
    const lockHeightRatio = currentSlot.hMm / usableH;
    const sizeRatio = (currentSlot.wMm * currentSlot.hMm) / (usableW * usableH);
    const centerX = (currentSlot.xMm - config.marginMm + currentSlot.wMm / 2) / usableW;
    const centerY = (currentSlot.yMm - config.marginMm + currentSlot.hMm / 2) / usableH;
    return { lockWidthRatio, lockHeightRatio, sizeRatio, centerX, centerY };
  };

  const startRepositionDrag = (
    e: React.PointerEvent<HTMLElement>,
    slotIndex: number
  ) => {
    e.stopPropagation();
    setSelectedIndex(slotIndex);
    setRepositioningIndex(slotIndex);
    e.currentTarget.setPointerCapture(e.pointerId);

    const currentSlot = slots.find((s) => s.index === slotIndex);
    const snap = getSlotSizeSnapshot(slotIndex);
    const stageRect = stageBoxRef.current?.getBoundingClientRect();
    let grabOffsetX = 0;
    let grabOffsetY = 0;
    if (stageRect && stageRect.width > 0 && stageRect.height > 0) {
      const pointerNx = (e.clientX - stageRect.left) / stageRect.width;
      const pointerNy = (e.clientY - stageRect.top) / stageRect.height;
      if (config.layoutLocked && currentSlot) {
        grabOffsetX = pointerNx - currentSlot.xMm / frameWmm;
        grabOffsetY = pointerNy - currentSlot.yMm / frameHmm;
      } else {
        grabOffsetX = pointerNx - snap.centerX;
        grabOffsetY = pointerNy - snap.centerY;
      }
    }

    if (config.layoutLocked) {
      setConfig((c) => ({ ...c, lockedTopIndex: slotIndex }));
    }

    dragRef.current = {
      active: true,
      mode: 'reposition',
      slotIndex,
      handle: 'se',
      startX: e.clientX,
      startY: e.clientY,
      origOffsetX: 0,
      origOffsetY: 0,
      slotPxW: 100,
      slotPxH: 100,
      lockWidthRatio: snap.lockWidthRatio,
      lockHeightRatio: snap.lockHeightRatio,
      sizeRatio: snap.sizeRatio,
      grabOffsetX,
      grabOffsetY,
      origLeftMm: currentSlot ? currentSlot.xMm : 0,
      origTopMm: currentSlot ? currentSlot.yMm : 0,
      origWMm: currentSlot ? currentSlot.wMm : 50,
      origHMm: currentSlot ? currentSlot.hMm : 50,
    };
  };

  const startResizeDrag = (
    e: React.PointerEvent<HTMLElement>,
    slotIndex: number,
    handle: ResizeHandle
  ) => {
    e.stopPropagation();
    const currentSlot = slots.find((s) => s.index === slotIndex);
    if (!currentSlot) return;

    setSelectedIndex(slotIndex);
    setResizingIndex(slotIndex);
    e.currentTarget.setPointerCapture(e.pointerId);

    if (config.layoutLocked) {
      setConfig((c) => ({ ...c, lockedTopIndex: slotIndex }));
    }

    dragRef.current = {
      active: true,
      mode: 'resize',
      slotIndex,
      handle,
      startX: e.clientX,
      startY: e.clientY,
      origOffsetX: 0,
      origOffsetY: 0,
      slotPxW: 100,
      slotPxH: 100,
      lockWidthRatio: 0.25,
      lockHeightRatio: 0.25,
      sizeRatio: 0.25,
      grabOffsetX: 0,
      grabOffsetY: 0,
      origLeftMm: config.layoutLocked ? currentSlot.xMm : currentSlot.xMm - config.marginMm,
      origTopMm: config.layoutLocked ? currentSlot.yMm : currentSlot.yMm - config.marginMm,
      origWMm: currentSlot.wMm,
      origHMm: currentSlot.hMm,
    };
  };

  const handleSlotPointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    slotIndex: number
  ) => {
    e.stopPropagation();

    if (e.detail >= 2) {
      return;
    }

    if (swapSourceIndex !== null) {
      if (swapSourceIndex !== slotIndex) {
        setCells((prev) => {
          const next = [...prev];
          const a = next[swapSourceIndex];
          const b = next[slotIndex];
          if (a && b) {
            next[swapSourceIndex] = { ...b, id: a.id };
            next[slotIndex] = { ...a, id: b.id };
          }
          return next;
        });
      }
      setSwapSourceIndex(null);
      setSelectedIndex(slotIndex);
      return;
    }

    if (dragMode === 'reposition') {
      startRepositionDrag(e, slotIndex);
      return;
    }

    setSelectedIndex(slotIndex);

    const cell = cells[slotIndex];
    if (!cell?.imageSrc) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    dragRef.current = {
      active: true,
      mode: 'pan',
      slotIndex,
      handle: 'se',
      startX: e.clientX,
      startY: e.clientY,
      origOffsetX: cell.offsetX,
      origOffsetY: cell.offsetY,
      slotPxW: Math.max(1, rect.width),
      slotPxH: Math.max(1, rect.height),
      lockWidthRatio: 0.25,
      lockHeightRatio: 0.25,
      sizeRatio: 0.25,
      grabOffsetX: 0,
      grabOffsetY: 0,
      origLeftMm: 0,
      origTopMm: 0,
      origWMm: 50,
      origHMm: 50,
    };
  };

  const handleSlotPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (!dragRef.current.active) return;

    if (dragRef.current.mode === 'resize') {
      const stageRect = stageBoxRef.current?.getBoundingClientRect();
      if (!stageRect || stageRect.width <= 0 || stageRect.height <= 0) return;

      const boundW = config.layoutLocked
        ? frameWmm
        : Math.max(10, frameWmm - config.marginMm * 2);
      const boundH = config.layoutLocked
        ? frameHmm
        : Math.max(10, frameHmm - config.marginMm * 2);
      const dxMm = ((e.clientX - dragRef.current.startX) / stageRect.width) * frameWmm;
      const dyMm = ((e.clientY - dragRef.current.startY) / stageRect.height) * frameHmm;
      const { handle, origLeftMm, origTopMm, origWMm, origHMm, slotIndex: idx } = dragRef.current;

      const minW = Math.max(12, boundW * (config.layoutLocked ? 0.08 : 0.1));
      const minH = Math.max(12, boundH * (config.layoutLocked ? 0.08 : 0.1));
      const maxW = config.layoutLocked ? frameWmm : boundW * 0.85;
      const maxH = config.layoutLocked ? frameHmm : boundH * 0.85;

      let newLeft = origLeftMm;
      let newTop = origTopMm;
      let newW = origWMm;
      let newH = origHMm;

      if (handle.includes('e')) {
        newW = Math.max(minW, Math.min(maxW, Math.min(boundW - origLeftMm, origWMm + dxMm)));
      }
      if (handle.includes('w')) {
        const origRight = origLeftMm + origWMm;
        const minLeft = Math.max(0, origRight - maxW);
        const maxLeft = origRight - minW;
        newLeft = Math.max(minLeft, Math.min(maxLeft, origLeftMm + dxMm));
        newW = origRight - newLeft;
      }
      if (handle.includes('s')) {
        newH = Math.max(minH, Math.min(maxH, Math.min(boundH - origTopMm, origHMm + dyMm)));
      }
      if (handle.includes('n')) {
        const origBottom = origTopMm + origHMm;
        const minTop = Math.max(0, origBottom - maxH);
        const maxTop = origBottom - minH;
        newTop = Math.max(minTop, Math.min(maxTop, origTopMm + dyMm));
        newH = origBottom - newTop;
      }

      if (config.layoutLocked) {
        setLockedSlots((prev) =>
          prev.map((ls) =>
            ls.index === idx
              ? {
                  ...ls,
                  x: newLeft / frameWmm,
                  y: newTop / frameHmm,
                  w: newW / frameWmm,
                  h: newH / frameHmm,
                }
              : ls
          )
        );
        return;
      }

      const cx = (newLeft + newW / 2) / boundW;
      const cy = (newTop + newH / 2) / boundH;

      setConfig((c) => ({
        ...c,
        pinnedFocal: {
          index: idx,
          x: Number(cx.toFixed(4)),
          y: Number(cy.toFixed(4)),
          sizeRatio: (newW * newH) / (boundW * boundH),
          lockWidthRatio: newW / boundW,
          lockHeightRatio: newH / boundH,
        },
      }));
      return;
    }

    if (dragRef.current.mode === 'reposition') {
      const stageRect = stageBoxRef.current?.getBoundingClientRect();
      if (!stageRect || stageRect.width <= 0 || stageRect.height <= 0) return;
      const pointerNx = (e.clientX - stageRect.left) / stageRect.width;
      const pointerNy = (e.clientY - stageRect.top) / stageRect.height;
      const { slotIndex: idx, lockWidthRatio, lockHeightRatio, sizeRatio, origWMm, origHMm } =
        dragRef.current;

      if (config.layoutLocked) {
        const wNorm = origWMm / frameWmm;
        const hNorm = origHMm / frameHmm;
        const nextX = Math.max(0, Math.min(Math.max(0, 1 - wNorm), pointerNx - dragRef.current.grabOffsetX));
        const nextY = Math.max(0, Math.min(Math.max(0, 1 - hNorm), pointerNy - dragRef.current.grabOffsetY));
        setLockedSlots((prev) =>
          prev.map((ls) =>
            ls.index === idx
              ? {
                  ...ls,
                  x: nextX,
                  y: nextY,
                }
              : ls
          )
        );
        return;
      }

      const nx = Math.max(0.02, Math.min(0.98, pointerNx - dragRef.current.grabOffsetX));
      const ny = Math.max(0.02, Math.min(0.98, pointerNy - dragRef.current.grabOffsetY));
      setConfig((c) => ({
        ...c,
        pinnedFocal: {
          index: idx,
          x: Number(nx.toFixed(3)),
          y: Number(ny.toFixed(3)),
          sizeRatio,
          lockWidthRatio,
          lockHeightRatio,
        },
      }));
      return;
    }

    const { slotIndex, startX, startY, origOffsetX, origOffsetY, slotPxW, slotPxH } =
      dragRef.current;
    const dx = (e.clientX - startX) / slotPxW;
    const dy = (e.clientY - startY) / slotPxH;
    updateCell(slotIndex, {
      offsetX: Number((origOffsetX + dx).toFixed(4)),
      offsetY: Number((origOffsetY + dy).toFixed(4)),
    });
  };

  const handleSlotPointerUp = () => {
    dragRef.current.active = false;
    setRepositioningIndex(null);
    setResizingIndex(null);
  };

  const handleSlotWheel = (e: React.WheelEvent<HTMLDivElement>, slotIndex: number) => {
    const cell = cells[slotIndex];
    if (!cell?.imageSrc) return;
    setSelectedIndex(slotIndex);
    const delta = e.deltaY < 0 ? 0.08 : -0.08;
    const nextZoom = Math.min(4, Math.max(0.5, Number((cell.zoom + delta).toFixed(2))));
    updateCell(slotIndex, { zoom: nextZoom });
  };

  useEffect(() => {
    const el = stageBoxRef.current;
    if (!el) return;
    const preventScroll = (e: WheelEvent) => {
      e.preventDefault();
    };
    el.addEventListener('wheel', preventScroll, { passive: false });
    return () => el.removeEventListener('wheel', preventScroll);
  }, [cells.length]);

  const handleExport = (format: 'image/jpeg' | 'image/png') => {
    if (cells.length === 0) return;
    const exportCanvas = document.createElement('canvas');
    renderCollageToCanvas(
      exportCanvas,
      slots,
      cells,
      loadedImages,
      fullConfig,
      300,
      textLayers,
      decorations
    );
    const ext = format === 'image/png' ? 'png' : 'jpg';
    const link = document.createElement('a');
    const prefix = isBlend ? 'blend-collage' : 'collage';
    link.download = `${prefix}-${config.frameWidth}x${config.frameHeight}${config.unit}-${cells.length}photos.${ext}`;
    link.href = exportCanvas.toDataURL(format, 0.96);
    link.click();
  };

  const handleExportPsd = () => {
    if (cells.length === 0) return;
    const blob = exportCollageToPsdBlob(
      slots,
      cells,
      loadedImages,
      fullConfig,
      300,
      true,
      textLayers,
      decorations
    );
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const prefix = isBlend ? 'blend-collage' : 'collage';
    link.download = `${prefix}-${config.frameWidth}x${config.frameHeight}${config.unit}-${cells.length}photos.psd`;
    link.href = url;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  const handlePrint = async () => {
    if (cells.length === 0) return;
    const exportCanvas = document.createElement('canvas');
    renderCollageToCanvas(
      exportCanvas,
      slots,
      cells,
      loadedImages,
      fullConfig,
      300,
      textLayers,
      decorations
    );
    const prefix = isBlend ? 'blend-collage' : 'collage';
    await printImageDataUrl(
      isWindowsDesktopApp() ? exportCanvas.toDataURL('image/png') : '',
      prefix,
      () => {
        setPrintUrl(exportCanvas.toDataURL('image/jpeg', 0.95));
        setTimeout(() => window.print(), 80);
      }
    );
  };

  const handleSelectPreset = (presetId: string) => {
    const preset = COLLAGE_FRAME_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setConfig((c) => ({
      ...c,
      presetId: preset.id,
      frameWidth: preset.id === 'custom' ? c.frameWidth : preset.width,
      frameHeight: preset.id === 'custom' ? c.frameHeight : preset.height,
      unit: preset.id === 'custom' ? c.unit : preset.unit,
    }));
  };

  const handleSwitchUnit = (nextUnit: CollageUnit) => {
    if (nextUnit === config.unit) return;
    setConfig((c) => ({
      ...c,
      presetId: 'custom',
      unit: nextUnit,
      frameWidth: fromMm(toMm(c.frameWidth, c.unit), nextUnit),
      frameHeight: fromMm(toMm(c.frameHeight, c.unit), nextUnit),
    }));
  };

  const handleBackgroundPhotoUpload = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
    if (files.length === 0) return;
    let lastAppliedUrl: string | null = null;
    for (const file of files) {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Failed to read background image'));
        reader.readAsDataURL(file);
      });
      const label = file.name.replace(/\.[^.]+$/, '').slice(0, 24) || 'Background';
      const saved = await persistCustomBackground(label, dataUrl);
      if (saved) {
        setSavedBackgrounds((prev) => [...prev, saved]);
        lastAppliedUrl = saved.dataUrl;
      } else {
        lastAppliedUrl = dataUrl;
      }
    }
    if (lastAppliedUrl) {
      setConfig((c) => ({ ...c, bgImageSrc: lastAppliedUrl }));
    }
  };

  const handleDeleteSavedBackground = async (id: string) => {
    const target = savedBackgrounds.find((b) => b.id === id);
    await removeSavedBackground(id);
    setSavedBackgrounds((prev) => prev.filter((b) => b.id !== id));
    if (target && config.bgImageSrc === target.dataUrl) {
      setConfig((c) => ({ ...c, bgImageSrc: null }));
    }
  };

  const addTextLayer = useCallback(() => {
    const newLayer = createTextLayer(textLayers.length, lastFontFamily);
    setTextLayers((prev) => [...prev, newLayer]);
    setSelectedTextId(newLayer.id);
    setInspectorTab('text');
    setTimeout(() => {
      textInputRef.current?.focus();
      textInputRef.current?.select();
    }, 50);
  }, [textLayers.length, lastFontFamily]);

  const updateTextLayer = useCallback((id: string, patch: Partial<CollageTextLayer>) => {
    if (patch.fontFamily) {
      setLastFontFamily(patch.fontFamily);
      try {
        localStorage.setItem(STORAGE_KEY_LAST_FONT, patch.fontFamily);
      } catch {
        // ignore storage errors
      }
    }
    setTextLayers((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  }, []);

  const duplicateTextLayer = useCallback((id: string) => {
    setTextLayers((prev) => {
      const target = prev.find((t) => t.id === id);
      if (!target) return prev;
      const copy: CollageTextLayer = {
        ...target,
        id: `text-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        x: Math.min(0.95, target.x + 0.03),
        y: Math.min(0.95, target.y + 0.03),
      };
      setSelectedTextId(copy.id);
      return [...prev, copy];
    });
  }, []);

  const deleteTextLayer = useCallback((id: string) => {
    setTextLayers((prev) => {
      const next = prev.filter((t) => t.id !== id);
      setSelectedTextId((cur) => (cur === id ? next[next.length - 1]?.id ?? null : cur));
      return next;
    });
  }, []);

  const bringTextLayerToFront = useCallback((id: string) => {
    setTextLayers((prev) => {
      const idx = prev.findIndex((t) => t.id === id);
      if (idx < 0 || idx === prev.length - 1) return prev;
      const target = prev[idx];
      return [...prev.slice(0, idx), ...prev.slice(idx + 1), target];
    });
  }, []);

  const handleLoadLocalFonts = async () => {
    const win = window as Window & {
      queryLocalFonts?: () => Promise<Array<{ family: string }>>;
    };
    if (typeof win.queryLocalFonts !== 'function') {
      setFontStatus('PC font listing not supported in this browser; use Upload Font (.ttf/.otf).');
      return;
    }
    try {
      setFontStatus('Loading installed PC fonts…');
      const fonts = await win.queryLocalFonts();
      const unique = Array.from(new Set(fonts.map((f) => f.family).filter(Boolean))).sort((a, b) =>
        a.localeCompare(b)
      );
      setLocalFonts(unique);
      setFontStatus(`Loaded ${unique.length} PC fonts.`);
    } catch {
      setFontStatus('Font access was blocked or cancelled.');
    }
  };

  const handleCustomFontUpload = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const loadedNames: string[] = [];
    for (const file of Array.from(fileList)) {
      const extOk = /\.(ttf|otf|woff2?|ttc)$/i.test(file.name);
      if (!extOk) continue;
      const baseName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
      if (!baseName) continue;
      try {
        const buffer = await file.arrayBuffer();
        const face = new FontFace(baseName, buffer);
        await face.load();
        document.fonts.add(face);
        loadedNames.push(baseName);
      } catch {
        setFontStatus(`Could not load "${file.name}".`);
      }
    }
    if (loadedNames.length > 0) {
      setCustomFonts((prev) => Array.from(new Set([...prev, ...loadedNames])));
      if (selectedTextId) {
        updateTextLayer(selectedTextId, { fontFamily: loadedNames[0] });
      }
      setFontStatus(`Added font: ${loadedNames.join(', ')}`);
    }
  };

  const startTextDrag = (
    e: React.PointerEvent<HTMLElement>,
    layer: CollageTextLayer,
    mode: 'move' | 'scale'
  ) => {
    e.stopPropagation();
    setSelectedTextId(layer.id);
    setInspectorTab('text');
    setDraggingTextId(layer.id);
    e.currentTarget.setPointerCapture(e.pointerId);
    textDragRef.current = {
      active: true,
      mode,
      id: layer.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: layer.x,
      origY: layer.y,
      origFontSizeMm: layer.fontSizeMm,
    };
  };

  const handleTextPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (!textDragRef.current.active) return;
    const stageRect = stageBoxRef.current?.getBoundingClientRect();
    if (!stageRect || stageRect.width <= 0 || stageRect.height <= 0) return;

    const { id, mode, startX, startY, origX, origY, origFontSizeMm } = textDragRef.current;
    if (mode === 'move') {
      const dx = (e.clientX - startX) / stageRect.width;
      const dy = (e.clientY - startY) / stageRect.height;
      updateTextLayer(id, {
        x: Math.max(0.02, Math.min(0.98, origX + dx)),
        y: Math.max(0.02, Math.min(0.98, origY + dy)),
      });
    } else {
      const deltaPx = e.clientX - startX + (e.clientY - startY);
      const deltaMm = (deltaPx / Math.max(stageRect.width, stageRect.height)) * Math.max(frameWmm, frameHmm) * 0.45;
      updateTextLayer(id, {
        fontSizeMm: Number(Math.max(3, Math.min(80, origFontSizeMm + deltaMm)).toFixed(1)),
      });
    }
  };

  const handleTextPointerUp = () => {
    textDragRef.current.active = false;
    setDraggingTextId(null);
  };

  const addDecoration = useCallback(
    (kind: CollageDecorationLayer['kind'], name: string, content: string, sizeMm = 26) => {
      const offset = ((decorations.length % 5) - 2) * 0.04;
      const newDeco: CollageDecorationLayer = {
        id: `deco-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        kind,
        name,
        content,
        x: Math.min(0.88, Math.max(0.12, 0.5 + offset)),
        y: Math.min(0.88, Math.max(0.12, 0.5 + offset)),
        sizeMm,
        rotation: 0,
        opacity: 1,
        flipH: false,
        shadowEnabled: false,
        shadowBlurMm: 2,
        shadowColor: '#000000',
      };
      setDecorations((prev) => [...prev, newDeco]);
      setSelectedDecorId(newDeco.id);
      setInspectorTab('decor');
    },
    [decorations.length]
  );

  const updateDecoration = useCallback((id: string, patch: Partial<CollageDecorationLayer>) => {
    setDecorations((prev) => prev.map((d) => (d.id === id ? { ...d, ...patch } : d)));
  }, []);

  const duplicateDecoration = useCallback((id: string) => {
    setDecorations((prev) => {
      const target = prev.find((d) => d.id === id);
      if (!target) return prev;
      const copy: CollageDecorationLayer = {
        ...target,
        id: `deco-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        x: Math.min(0.95, target.x + 0.04),
        y: Math.min(0.95, target.y + 0.04),
      };
      setSelectedDecorId(copy.id);
      return [...prev, copy];
    });
  }, []);

  const deleteDecoration = useCallback((id: string) => {
    setDecorations((prev) => {
      const next = prev.filter((d) => d.id !== id);
      setSelectedDecorId((cur) => (cur === id ? next[next.length - 1]?.id ?? null : cur));
      return next;
    });
  }, []);

  const bringDecorationToFront = useCallback((id: string) => {
    setDecorations((prev) => {
      const idx = prev.findIndex((d) => d.id === id);
      if (idx < 0 || idx === prev.length - 1) return prev;
      const target = prev[idx];
      return [...prev.slice(0, idx), ...prev.slice(idx + 1), target];
    });
  }, []);

  const handleStickerUpload = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList).filter(
      (f) => f.type.startsWith('image/') || /\.svg$/i.test(f.name)
    );
    for (const file of files) {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Failed to read sticker'));
        reader.readAsDataURL(file);
      });
      const label = file.name.replace(/\.[^.]+$/, '').slice(0, 20) || 'Sticker';
      const saved = await persistCustomSticker(label, dataUrl);
      if (saved) {
        setSavedStickers((prev) => [...prev, saved]);
        addDecoration('image', saved.name, saved.dataUrl, 34);
      } else {
        addDecoration('image', label, dataUrl, 34);
      }
    }
    setDecorSubTab('clipart');
  };

  const handleDeleteSavedSticker = async (id: string) => {
    await removeSavedSticker(id);
    setSavedStickers((prev) => prev.filter((s) => s.id !== id));
  };

  const startDecorDrag = (
    e: React.PointerEvent<HTMLElement>,
    deco: CollageDecorationLayer,
    mode: 'move' | 'scale'
  ) => {
    e.stopPropagation();
    setSelectedDecorId(deco.id);
    setInspectorTab('decor');
    setDraggingDecorId(deco.id);
    e.currentTarget.setPointerCapture(e.pointerId);
    decorDragRef.current = {
      active: true,
      mode,
      id: deco.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: deco.x,
      origY: deco.y,
      origSizeMm: deco.sizeMm,
    };
  };

  const handleDecorPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (!decorDragRef.current.active) return;
    const stageRect = stageBoxRef.current?.getBoundingClientRect();
    if (!stageRect || stageRect.width <= 0 || stageRect.height <= 0) return;

    const { id, mode, startX, startY, origX, origY, origSizeMm } = decorDragRef.current;
    if (mode === 'move') {
      const dx = (e.clientX - startX) / stageRect.width;
      const dy = (e.clientY - startY) / stageRect.height;
      updateDecoration(id, {
        x: Math.max(0.02, Math.min(0.98, origX + dx)),
        y: Math.max(0.02, Math.min(0.98, origY + dy)),
      });
    } else {
      const deltaPx = e.clientX - startX + (e.clientY - startY);
      const deltaMm = (deltaPx / Math.max(stageRect.width, stageRect.height)) * Math.max(frameWmm, frameHmm) * 0.65;
      updateDecoration(id, {
        sizeMm: Number(Math.max(6, Math.min(180, origSizeMm + deltaMm)).toFixed(1)),
      });
    }
  };

  const handleDecorPointerUp = () => {
    decorDragRef.current.active = false;
    setDraggingDecorId(null);
  };

  const selectedCell = cells[selectedIndex];
  const selectedText = textLayers.find((t) => t.id === selectedTextId) ?? null;
  const selectedDecor = decorations.find((d) => d.id === selectedDecorId) ?? null;
  const sampleSlot = slots[0];

  return (
    <div
      className={
        hidden ? 'hidden' : 'studio-panel-in flex flex-1 flex-col overflow-hidden lg:flex-row'
      }
    >
      {/* Hidden file inputs */}
      <input
        ref={multiUploadRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          handleMultiUpload(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={singleSlotUploadRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          handleReplaceSlot(e.target.files, targetUploadIndex);
          e.target.value = '';
        }}
      />
      <input
        ref={bgUploadRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          handleBackgroundPhotoUpload(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={fontUploadRef}
        type="file"
        accept=".ttf,.otf,.woff,.woff2"
        multiple
        className="hidden"
        onChange={(e) => {
          handleCustomFontUpload(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={stickerUploadRef}
        type="file"
        accept="image/png,image/svg+xml,image/webp,image/jpeg,image/gif"
        multiple
        className="hidden"
        onChange={(e) => {
          handleStickerUpload(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Center Interactive Collage Canvas */}
      <section
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          handleMultiUpload(e.dataTransfer.files);
        }}
        className="flex flex-1 flex-col items-center justify-center gap-4 overflow-auto bg-zinc-950 p-5"
      >
        {/* Top Action Bar */}
        <div className="flex w-full max-w-4xl flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-900/80 px-4 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Drag Mode Pill */}
            <div className="inline-flex rounded-lg border border-zinc-700 bg-zinc-950 p-0.5">
              <button
                type="button"
                onClick={() => setDragMode('pan')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium transition-all duration-200 ${
                  dragMode === 'pan'
                    ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-500/40'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Move className={`h-3 w-3 ${dragMode === 'pan' ? 'studio-tab-pop' : ''}`} />
                Align Face
              </button>
              <button
                type="button"
                onClick={() => setDragMode('reposition')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium transition-all duration-200 ${
                  dragMode === 'reposition'
                    ? 'bg-amber-500 text-zinc-950 shadow-sm shadow-amber-500/40'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <GripVertical className={`h-3 w-3 ${dragMode === 'reposition' ? 'studio-tab-pop' : ''}`} />
                Move Photo
              </button>
            </div>
            <button
              type="button"
              onClick={toggleLayoutLock}
              title={
                config.layoutLocked
                  ? 'Layout locked: drag or resize any photo freely without affecting others (click to unlock)'
                  : 'Lock current layout so you can move & resize photos freely without affecting others'
              }
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-all duration-200 ${
                config.layoutLocked
                  ? 'border-amber-400/70 bg-amber-500/20 text-amber-300 shadow-sm shadow-amber-500/25 hover:bg-amber-500/30'
                  : 'border-zinc-700 bg-zinc-950 text-zinc-300 hover:border-zinc-500 hover:text-white'
              }`}
            >
              {config.layoutLocked ? (
                <>
                  <Lock className="studio-tab-pop h-3 w-3" />
                  Locked
                </>
              ) : (
                <>
                  <Unlock className="h-3 w-3" />
                  Lock
                </>
              )}
            </button>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                config.layoutLocked
                  ? 'bg-amber-500/15 text-amber-300'
                  : 'bg-indigo-500/15 text-indigo-300'
              }`}
            >
              {cells.length} {cells.length === 1 ? 'photo' : 'photos'}{' '}
              {config.layoutLocked ? 'locked • free move' : 'auto-fitted'}
            </span>
            {config.pinnedFocal && (
              <button
                type="button"
                onClick={() => setConfig((c) => ({ ...c, pinnedFocal: null }))}
                className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[11px] font-medium text-amber-300 hover:bg-amber-500/30"
              >
                <Pin className="h-3 w-3" />
                #{config.pinnedFocal.index + 1} Pinned • Reset
              </button>
            )}
            {swapSourceIndex !== null && (
              <span className="animate-pulse rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[11px] font-medium text-amber-300">
                Click another frame to swap with #{swapSourceIndex + 1}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => multiUploadRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 font-medium text-zinc-100 hover:bg-zinc-700"
            >
              <Upload className="h-3.5 w-3.5" />
              Upload Photos
            </button>
            {cells.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={addTextLayer}
                  title="Add a typography text layer on top of your collage"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-violet-500/40 bg-violet-500/15 px-3 py-1.5 font-medium text-violet-200 hover:bg-violet-500/25"
                >
                  <Type className="h-3.5 w-3.5" />
                  + Text
                </button>
                <button
                  type="button"
                  onClick={() => handleExport('image/jpeg')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-500"
                >
                  <Download className="h-3.5 w-3.5" />
                  Save JPG (300 DPI)
                </button>
                <button
                  type="button"
                  onClick={() => handleExport('image/png')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 font-medium text-zinc-100 hover:bg-zinc-700"
                >
                  <Download className="h-3.5 w-3.5" />
                  PNG
                </button>
                <button
                  type="button"
                  title="Download layered Photoshop file: Background + individual photo layers (300 DPI)"
                  onClick={handleExportPsd}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 px-3 py-1.5 font-semibold text-sky-300 hover:bg-sky-500/25"
                >
                  <PsdIcon className="h-4 w-4 shrink-0" />
                  PSD (Individual Layers)
                </button>
                <button
                  type="button"
                  title={
                    isWindowsDesktopApp()
                      ? 'Open legacy Windows Print Pictures dialog with collage preview'
                      : 'Print collage'
                  }
                  onClick={handlePrint}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 font-semibold text-white hover:bg-indigo-500"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Print
                </button>
              </>
            )}
          </div>
        </div>

        {/* Interactive Collage Stage */}
        {cells.length === 0 ? (
          <div className="flex w-full max-w-xl flex-1 items-center justify-center">
            <div className="w-full rounded-3xl border-2 border-dashed border-zinc-800 bg-zinc-900/40 p-10 text-center">
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-400">
                <Grid2x2 className="h-8 w-8" />
              </div>
              <h2 className="text-xl font-bold text-white">
                {isBlend
                  ? 'Upload photos for your soft-blended collage'
                  : 'Upload photos for your collage'}
              </h2>
              <p className="mx-auto mt-2 max-w-md text-sm text-zinc-400">
                {isBlend ? (
                  <>
                    Drop your photos and they’ll melt seamlessly together with soft feathered edges
                    inside your{' '}
                    <strong className="text-zinc-200">
                      {config.frameWidth} × {config.frameHeight} {config.unit}
                    </strong>{' '}
                    frame—and you can optionally place a framed hero photo on top.
                  </>
                ) : (
                  <>
                    Select or drop as many photos as you want. Every photo auto-adjusts to fit your{' '}
                    <strong className="text-zinc-200">
                      {config.frameWidth} × {config.frameHeight} {config.unit}
                    </strong>{' '}
                    frame cleanly.
                  </>
                )}
              </p>
              <button
                type="button"
                onClick={() => multiUploadRef.current?.click()}
                className="mt-6 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/20 hover:bg-indigo-500"
              >
                <Upload className="h-4 w-4" />
                Select Photos
              </button>
            </div>
          </div>
        ) : (
          <div className="flex max-h-[68vh] w-full flex-1 items-center justify-center">
            <div
              ref={stageBoxRef}
              style={{
                aspectRatio: `${frameWmm} / ${frameHmm}`,
              }}
              className="relative max-h-[66vh] w-auto max-w-full overflow-hidden rounded-lg border border-zinc-700 bg-white shadow-[0_24px_70px_rgba(0,0,0,0.75)]"
            >
              <canvas
                ref={previewCanvasRef}
                className="block h-full w-full select-none object-contain"
              />

              {/* Interactive Cell Hitboxes */}
              {slots.map((slot) => {
                const isSelected = selectedIndex === slot.index;
                const isSwapOrigin = swapSourceIndex === slot.index;
                const isPinned = config.pinnedFocal?.index === slot.index;
                const isMoving = repositioningIndex === slot.index;
                const isResizing = resizingIndex === slot.index;

                return (
                  <div
                    key={slot.index}
                    onPointerDown={(e) => handleSlotPointerDown(e, slot.index)}
                    onPointerMove={handleSlotPointerMove}
                    onPointerUp={handleSlotPointerUp}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      const cell = cells[slot.index];
                      if (!cell?.imageSrc) return;
                      setSelectedIndex(slot.index);
                      setCropModalIndex(slot.index);
                    }}
                    onWheel={(e) => handleSlotWheel(e, slot.index)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      handleReplaceSlot(e.dataTransfer.files, slot.index);
                    }}
                    style={{
                      left: `${(slot.xMm / frameWmm) * 100}%`,
                      top: `${(slot.yMm / frameHmm) * 100}%`,
                      width: `${(slot.wMm / frameWmm) * 100}%`,
                      height: `${(slot.hMm / frameHmm) * 100}%`,
                    }}
                    className={`group absolute transition-shadow ${
                      isSelected ? 'z-20' : 'z-10'
                    } ${
                      dragMode === 'reposition'
                        ? 'cursor-move'
                        : 'cursor-grab active:cursor-grabbing'
                    } ${
                      isMoving || isSwapOrigin || isResizing
                        ? 'ring-2 ring-amber-400 ring-inset'
                        : isPinned
                          ? 'ring-2 ring-amber-400/80 ring-inset'
                          : isSelected
                            ? 'ring-2 ring-indigo-500 ring-inset'
                            : 'hover:ring-1 hover:ring-indigo-400/60 hover:ring-inset'
                    }`}
                  >
                    <span
                      className={`pointer-events-none absolute top-1.5 left-1.5 rounded px-1.5 py-0.5 text-[10px] font-bold transition ${
                        isPinned
                          ? 'bg-amber-500 text-zinc-950 opacity-100'
                          : isSelected
                            ? 'bg-indigo-600 text-white opacity-100'
                            : 'bg-black/55 text-white opacity-0 group-hover:opacity-100'
                      }`}
                    >
                      #{slot.index + 1}
                    </span>
                    <button
                      type="button"
                      title={
                        config.layoutLocked
                          ? 'Drag freely without affecting other photos'
                          : 'Drag anywhere on canvas to move this photo & rearrange others'
                      }
                      onPointerDown={(e) => startRepositionDrag(e, slot.index)}
                      onPointerMove={handleSlotPointerMove}
                      onPointerUp={handleSlotPointerUp}
                      onDoubleClick={(e) => e.stopPropagation()}
                      className={`absolute top-1.5 right-1.5 inline-flex cursor-move items-center gap-0.5 rounded bg-black/65 px-1.5 py-0.5 text-[10px] font-medium text-white backdrop-blur-sm transition hover:bg-amber-500 hover:text-zinc-950 ${
                        isSelected || isMoving ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                      }`}
                    >
                      <GripVertical className="h-3 w-3" />
                      Move
                    </button>

                    {/* Live Dimension Badge while Resizing */}
                    {isResizing && (
                      <span className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded bg-zinc-950/90 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-300 shadow">
                        {fromMm(slot.wMm, config.unit)} × {fromMm(slot.hMm, config.unit)} {config.unit}
                      </span>
                    )}

                    {/* 8-Point Resize Handlebars on Selected Photo (Edges + Corners) */}
                    {isSelected && cells.length > 1 && (
                      <>
                        {(
                          [
                            {
                              id: 'n',
                              title: 'Resize top edge',
                              cls: 'top-0.5 left-1/2 -translate-x-1/2 h-1.5 w-7 cursor-ns-resize rounded-full',
                            },
                            {
                              id: 's',
                              title: 'Resize bottom edge',
                              cls: 'bottom-0.5 left-1/2 -translate-x-1/2 h-1.5 w-7 cursor-ns-resize rounded-full',
                            },
                            {
                              id: 'w',
                              title: 'Resize left edge',
                              cls: 'left-0.5 top-1/2 -translate-y-1/2 w-1.5 h-7 cursor-ew-resize rounded-full',
                            },
                            {
                              id: 'e',
                              title: 'Resize right edge',
                              cls: 'right-0.5 top-1/2 -translate-y-1/2 w-1.5 h-7 cursor-ew-resize rounded-full',
                            },
                            {
                              id: 'nw',
                              title: 'Resize top-left corner',
                              cls: 'top-0.5 left-0.5 h-2.5 w-2.5 cursor-nwse-resize rounded-sm',
                            },
                            {
                              id: 'ne',
                              title: 'Resize top-right corner',
                              cls: 'top-0.5 right-0.5 h-2.5 w-2.5 cursor-nesw-resize rounded-sm',
                            },
                            {
                              id: 'sw',
                              title: 'Resize bottom-left corner',
                              cls: 'bottom-0.5 left-0.5 h-2.5 w-2.5 cursor-nesw-resize rounded-sm',
                            },
                            {
                              id: 'se',
                              title: 'Resize bottom-right corner',
                              cls: 'bottom-0.5 right-0.5 h-2.5 w-2.5 cursor-nwse-resize rounded-sm',
                            },
                          ] as Array<{ id: ResizeHandle; title: string; cls: string }>
                        ).map((h) => (
                          <div
                            key={h.id}
                            role="slider"
                            aria-label={h.title}
                            title={h.title}
                            data-resize-handle={h.id}
                            onPointerDown={(e) => startResizeDrag(e, slot.index, h.id)}
                            onPointerMove={handleSlotPointerMove}
                            onPointerUp={handleSlotPointerUp}
                            onDoubleClick={(e) => e.stopPropagation()}
                            className={`absolute z-30 border border-indigo-600 bg-white shadow transition-transform hover:scale-125 hover:bg-amber-300 ${h.cls}`}
                          />
                        ))}
                      </>
                    )}
                  </div>
                );
              })}

              {/* Interactive Decoration (Emoji / Clip Art) Overlays */}
              {decorations.map((deco) => {
                const isSelectedDeco =
                  selectedDecorId === deco.id && inspectorTab === 'decor';
                const isDraggingDeco = draggingDecorId === deco.id;
                const box = getDecorationNormalizedSize(deco, loadedImages, frameWmm, frameHmm);
                return (
                  <div
                    key={deco.id}
                    onPointerDown={(e) => startDecorDrag(e, deco, 'move')}
                    onPointerMove={handleDecorPointerMove}
                    onPointerUp={handleDecorPointerUp}
                    onDoubleClick={(e) => e.stopPropagation()}
                    style={{
                      left: `${(deco.x - box.w / 2) * 100}%`,
                      top: `${(deco.y - box.h / 2) * 100}%`,
                      width: `${box.w * 100}%`,
                      height: `${box.h * 100}%`,
                      transform: deco.rotation ? `rotate(${deco.rotation}deg)` : undefined,
                      transformOrigin: 'center center',
                    }}
                    title="Drag to move decoration"
                    className={`group absolute cursor-move transition-shadow ${
                      isSelectedDeco || isDraggingDeco
                        ? 'z-[35] rounded-sm ring-2 ring-pink-400 ring-dashed'
                        : 'z-25 hover:rounded-sm hover:ring-1 hover:ring-pink-400/60 hover:ring-dashed'
                    }`}
                  >
                    {isSelectedDeco && (
                      <div
                        role="slider"
                        aria-label="Resize decoration"
                        title="Drag to resize decoration"
                        onPointerDown={(e) => startDecorDrag(e, deco, 'scale')}
                        onPointerMove={handleDecorPointerMove}
                        onPointerUp={handleDecorPointerUp}
                        onDoubleClick={(e) => e.stopPropagation()}
                        className="absolute -right-1.5 -bottom-1.5 h-3 w-3 cursor-nwse-resize rounded-sm border border-pink-700 bg-white shadow transition-transform hover:scale-125 hover:bg-amber-300"
                      />
                    )}
                  </div>
                );
              })}

              {/* Interactive Text Layer Overlays */}
              {textLayers.map((tLayer) => {
                const isSelectedText =
                  selectedTextId === tLayer.id && inspectorTab === 'text';
                const isDraggingText = draggingTextId === tLayer.id;
                const box = getTextLayerNormalizedSize(tLayer, frameWmm, frameHmm);
                return (
                  <div
                    key={tLayer.id}
                    onPointerDown={(e) => startTextDrag(e, tLayer, 'move')}
                    onPointerMove={handleTextPointerMove}
                    onPointerUp={handleTextPointerUp}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      setSelectedTextId(tLayer.id);
                      setInspectorTab('text');
                      setTimeout(() => {
                        textInputRef.current?.focus();
                        textInputRef.current?.select();
                      }, 40);
                    }}
                    style={{
                      left: `${(tLayer.x - box.w / 2) * 100}%`,
                      top: `${(tLayer.y - box.h / 2) * 100}%`,
                      width: `${box.w * 100}%`,
                      height: `${box.h * 100}%`,
                      transform: tLayer.rotation ? `rotate(${tLayer.rotation}deg)` : undefined,
                      transformOrigin: 'center center',
                    }}
                    title="Drag to move text • Double-click to edit"
                    className={`group absolute cursor-move transition-shadow ${
                      isSelectedText || isDraggingText
                        ? 'z-40 rounded-sm ring-2 ring-violet-400 ring-dashed'
                        : 'z-30 hover:rounded-sm hover:ring-1 hover:ring-violet-400/60 hover:ring-dashed'
                    }`}
                  >
                    {isSelectedText && (
                      <div
                        role="slider"
                        aria-label="Resize text"
                        title="Drag to resize font size"
                        onPointerDown={(e) => startTextDrag(e, tLayer, 'scale')}
                        onPointerMove={handleTextPointerMove}
                        onPointerUp={handleTextPointerUp}
                        onDoubleClick={(e) => e.stopPropagation()}
                        className="absolute -right-1.5 -bottom-1.5 h-3 w-3 cursor-nwse-resize rounded-sm border border-violet-700 bg-white shadow transition-transform hover:scale-125 hover:bg-amber-300"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="text-xs text-zinc-400">
          Frame Output:{' '}
          <strong className="text-zinc-200">
            {config.frameWidth} × {config.frameHeight} {config.unit}
          </strong>{' '}
          ({mmToPx(frameWmm, 300)} × {mmToPx(frameHmm, 300)} px @ 300 DPI)
          {sampleSlot && config.layoutStyle === 'uniform-grid' && (
            <span className="ml-2 text-zinc-500">
              • Each photo: {fromMm(sampleSlot.wMm, config.unit)} ×{' '}
              {fromMm(sampleSlot.hMm, config.unit)} {config.unit}
            </span>
          )}
          {cells.length > 0 && config.layoutStyle === 'aspect-bento' && (
            <span className="ml-2 text-zinc-500">
              • Matched to portrait / landscape photo ratios
            </span>
          )}
        </div>
      </section>

      {/* Right Inspector Panel (Clean Tabbed Sidebar) */}
      <aside className="flex w-full shrink-0 flex-col border-t border-zinc-800 bg-zinc-900/70 lg:w-92 lg:border-t-0 lg:border-l">
        {/* 5-Tab Bar: Layout, Photo, Text, Decor, Background */}
        <div className="grid grid-cols-5 gap-1 border-b border-zinc-800 bg-zinc-950/60 p-1.5">
          {(
            [
              { id: 'layout', label: 'Layout', icon: Grid2x2 },
              {
                id: 'photo',
                label: cells.length > 0 ? `#${selectedIndex + 1}` : 'Photo',
                icon: Sliders,
              },
              {
                id: 'text',
                label: textLayers.length > 0 ? `Text ${textLayers.length}` : 'Text',
                icon: Type,
              },
              {
                id: 'decor',
                label: decorations.length > 0 ? `Decor ${decorations.length}` : 'Decor',
                icon: Smile,
              },
              { id: 'background', label: 'Background', icon: ImageIcon },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = inspectorTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setInspectorTab(tab.id)}
                className={`inline-flex flex-col items-center justify-center gap-0.5 rounded-lg px-0.5 py-1.5 text-[10px] font-semibold transition-all duration-200 ${
                  active
                    ? 'bg-gradient-to-b from-indigo-500 to-indigo-600 text-white shadow-md shadow-indigo-500/30 ring-1 ring-indigo-300/30'
                    : 'text-zinc-400 hover:bg-zinc-800/80 hover:text-zinc-100'
                }`}
              >
                <Icon className={`h-3.5 w-3.5 shrink-0 ${active ? 'studio-tab-pop' : ''}`} />
                <span className="max-w-full truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Tab Body */}
        <div key={inspectorTab} className="studio-panel-in flex-1 space-y-4 overflow-y-auto p-4">
          {inspectorTab === 'layout' && (
            <>
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold tracking-wider text-zinc-400 uppercase">
                    Frame Size
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setConfig((c) => ({
                        ...c,
                        presetId: 'custom',
                        frameWidth: c.frameHeight,
                        frameHeight: c.frameWidth,
                      }))
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-800 px-2 py-1 text-[11px] text-zinc-200 hover:bg-zinc-700"
                    title="Swap Width & Height"
                  >
                    <ArrowLeftRight className="h-3 w-3" /> Swap W/H
                  </button>
                </div>

                <select
                  value={config.presetId}
                  onChange={(e) => handleSelectPreset(e.target.value)}
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-indigo-500 focus:outline-none"
                >
                  {COLLAGE_FRAME_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>

                <div className="space-y-2 rounded-xl border border-zinc-800 bg-zinc-950/60 p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-zinc-400">Dimensions</span>
                    <div className="inline-flex overflow-hidden rounded-lg border border-zinc-700 text-[11px]">
                      {(['in', 'cm', 'mm'] as const).map((u) => (
                        <button
                          key={u}
                          type="button"
                          onClick={() => handleSwitchUnit(u)}
                          className={`px-2 py-0.5 font-medium ${
                            config.unit === u
                              ? 'bg-indigo-600 text-white'
                              : 'bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          {u}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[11px] text-zinc-400">Width ({config.unit})</label>
                      <input
                        type="number"
                        step="0.5"
                        min={1}
                        max={2000}
                        value={config.frameWidth}
                        onChange={(e) =>
                          setConfig((c) => ({
                            ...c,
                            presetId: 'custom',
                            frameWidth: Math.max(1, Number(e.target.value) || 1),
                          }))
                        }
                        className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-zinc-400">Height ({config.unit})</label>
                      <input
                        type="number"
                        step="0.5"
                        min={1}
                        max={2000}
                        value={config.frameHeight}
                        onChange={(e) =>
                          setConfig((c) => ({
                            ...c,
                            presetId: 'custom',
                            frameHeight: Math.max(1, Number(e.target.value) || 1),
                          }))
                        }
                        className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs text-white"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Uploaded Photos Bar */}
              <div className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950/60 px-3 py-2.5 text-xs">
                <div>
                  <div className="font-medium text-zinc-200">
                    {cells.length} {cells.length === 1 ? 'Photo' : 'Photos'} Uploaded
                  </div>
                  <div className="text-[11px] text-zinc-500">Auto-fits frame cleanly</div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => multiUploadRef.current?.click()}
                    className="rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-500"
                  >
                    + Add
                  </button>
                  {cells.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setCells([]);
                        setLockedSlots([]);
                        setConfig((c) => ({
                          ...c,
                          layoutLocked: false,
                          lockedTopIndex: null,
                          pinnedFocal: null,
                          heroIndex: null,
                          heroStyle: 'off',
                          heroCrispFrame: false,
                        }));
                      }}
                      className="rounded-lg border border-zinc-700 bg-zinc-800 px-2 py-1 text-[11px] text-zinc-300 hover:bg-zinc-700"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>

              {/* Lock Layout / Free Move Toggle */}
              <div className="border-t border-zinc-800 pt-3">
                <button
                  type="button"
                  onClick={toggleLayoutLock}
                  className={`flex w-full items-center justify-between rounded-xl border px-3 py-2.5 text-left transition ${
                    config.layoutLocked
                      ? 'border-amber-400/60 bg-amber-500/15 text-amber-200'
                      : 'border-zinc-800 bg-zinc-950/60 text-zinc-200 hover:border-zinc-700'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    {config.layoutLocked ? (
                      <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                    ) : (
                      <Unlock className="mt-0.5 h-4 w-4 shrink-0 text-zinc-400" />
                    )}
                    <div>
                      <div className="text-xs font-semibold">
                        Lock Layout (Free Move)
                      </div>
                      <div className="mt-0.5 text-[11px] text-zinc-400">
                        {config.layoutLocked
                          ? 'On — move & resize any photo freely without affecting others.'
                          : 'Off — photos auto-arrange when moved or resized.'}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`ml-2 shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                      config.layoutLocked
                        ? 'bg-amber-400 text-zinc-950'
                        : 'bg-zinc-800 text-zinc-400'
                    }`}
                  >
                    {config.layoutLocked ? 'On' : 'Off'}
                  </span>
                </button>
              </div>

              {/* Arrangement Mode */}
              <div className="space-y-2 border-t border-zinc-800 pt-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">
                    Arrangement
                  </span>
                  {config.layoutStyle === 'aspect-bento' && (
                    <button
                      type="button"
                      disabled={Boolean(config.layoutLocked)}
                      onClick={() =>
                        setConfig((c) => ({ ...c, layoutSeed: (c.layoutSeed || 0) + 1 }))
                      }
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium transition ${
                        config.layoutLocked
                          ? 'cursor-not-allowed border-zinc-800 bg-zinc-900/50 text-zinc-500'
                          : 'border-indigo-500/40 bg-indigo-500/15 text-indigo-300 hover:bg-indigo-500/25'
                      }`}
                    >
                      <Shuffle className="h-3 w-3" />
                      Shuffle Layout
                    </button>
                  )}
                </div>
                {config.layoutLocked && (
                  <p className="text-[11px] text-amber-300/80">
                    Unlock layout above to switch auto-arrangement or shuffle.
                  </p>
                )}
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'aspect-bento', label: 'Aspect-Ratio Auto' },
                      { id: 'uniform-grid', label: 'Uniform (Same Size)' },
                      { id: 'smart-rows', label: 'Fill Width Rows' },
                      { id: 'hero-left', label: 'Hero Left' },
                      { id: 'hero-top', label: 'Hero Top' },
                    ] as { id: CollageLayoutStyle; label: string }[]
                  ).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      disabled={Boolean(config.layoutLocked)}
                      onClick={() =>
                        setConfig((c) => ({ ...c, layoutStyle: st.id, pinnedFocal: null }))
                      }
                      className={`rounded-lg border py-1.5 text-[11px] font-medium transition ${
                        config.layoutLocked
                          ? 'cursor-not-allowed border-zinc-800/70 bg-zinc-950/30 text-zinc-500'
                          : !config.pinnedFocal && config.layoutStyle === st.id
                            ? 'border-indigo-500 bg-indigo-500/20 text-indigo-300'
                            : 'border-zinc-800 bg-zinc-950/60 text-zinc-300 hover:border-zinc-700'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Spacing */}
              <div className="space-y-3 border-t border-zinc-800 pt-3">
                <RangeRow
                  label="Space Between Photos (Gap)"
                  value={config.gapMm}
                  min={0}
                  max={25}
                  step={0.5}
                  unit=" mm"
                  onChange={(v) => setConfig((c) => ({ ...c, gapMm: v }))}
                />
                <RangeRow
                  label="Outer Frame Margin"
                  value={config.marginMm}
                  min={0}
                  max={30}
                  step={0.5}
                  unit=" mm"
                  onChange={(v) => setConfig((c) => ({ ...c, marginMm: v }))}
                />
              </div>

              {/* Integrated Style / Blend & Background Section */}
              <div className="space-y-3 border-t border-zinc-800 pt-4">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">
                  <Sparkles className="h-3.5 w-3.5 text-indigo-400" />
                  <span>{isBlend ? 'Blend Settings' : 'Card & Border Style'}</span>
                </div>
                <div className="space-y-3">

              {isBlend && (
                <div className="space-y-2.5 rounded-xl border border-pink-500/30 bg-pink-500/10 p-3">
                  <div className="flex items-center justify-between text-xs font-semibold text-pink-200">
                    <span>Feathered Photo Blending</span>
                    <span className="rounded bg-pink-500/20 px-1.5 py-0.5 text-[10px]">
                      Soft Default
                    </span>
                  </div>
                  <RangeRow
                    label="Edge Feather Softness"
                    value={config.featherMm ?? 10}
                    min={2}
                    max={28}
                    step={0.5}
                    unit=" mm"
                    onChange={(v) => setConfig((c) => ({ ...c, featherMm: v }))}
                  />
                  <RangeRow
                    label="Photo Overlap / Mix"
                    value={config.overlapMm ?? 14}
                    min={0}
                    max={35}
                    step={1}
                    unit=" mm"
                    onChange={(v) => setConfig((c) => ({ ...c, overlapMm: v }))}
                  />
                  <div>
                    <span className="mb-1.5 block text-xs text-zinc-200">
                      Hero on Top (Photo #{(config.heroIndex ?? selectedIndex) + 1})
                    </span>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(
                        [
                          { id: 'off', label: 'Off (Soft)' },
                          { id: 'both', label: 'Frame + Shadow' },
                          { id: 'frame-only', label: 'Frame Only' },
                          { id: 'shadow-only', label: 'Shadow / Opacity' },
                        ] as Array<{ id: HeroStyleMode; label: string }>
                      ).map((opt) => {
                        const currentStyle =
                          config.heroStyle || (config.heroCrispFrame ? 'both' : 'off');
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              setConfig((c) => ({
                                ...c,
                                heroStyle: opt.id,
                                heroCrispFrame: opt.id !== 'off',
                                heroIndex:
                                  opt.id === 'off' ? null : (c.heroIndex ?? selectedIndex),
                              }))
                            }
                            className={`rounded-lg border py-1 text-[11px] font-medium transition ${
                              currentStyle === opt.id
                                ? 'border-pink-400 bg-pink-500/30 text-white'
                                : 'border-zinc-800 bg-zinc-950/60 text-zinc-300 hover:border-zinc-700'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  {(config.heroStyle === 'both' || config.heroStyle === 'frame-only') && (
                    <div className="space-y-2 border-t border-pink-500/20 pt-2">
                      <ColorPickerRow
                        label="Hero Frame Color"
                        value={config.heroFrameColor || '#FFFFFF'}
                        swatches={['#FFFFFF', '#FEF3C7', '#FBCFE8', '#18181B']}
                        onChange={(col) => setConfig((c) => ({ ...c, heroFrameColor: col }))}
                      />
                      <RangeRow
                        label="Hero Frame Width"
                        value={config.heroFrameWidthMm ?? 2}
                        min={0}
                        max={8}
                        step={0.5}
                        unit=" mm"
                        onChange={(v) => setConfig((c) => ({ ...c, heroFrameWidthMm: v }))}
                      />
                    </div>
                  )}
                  <RangeRow
                    label="Soft Edge Vignette"
                    value={Math.round((config.vignetteOpacity ?? 0) * 100)}
                    min={0}
                    max={65}
                    step={5}
                    unit="%"
                    onChange={(v) => setConfig((c) => ({ ...c, vignetteOpacity: v / 100 }))}
                  />
                  {(config.vignetteOpacity ?? 0) > 0 && (
                    <ColorPickerRow
                      label="Vignette Tint"
                      value={config.vignetteColor || '#FBCFE8'}
                      swatches={['#FBCFE8', '#FEF3C7', '#FFFFFF', '#18181B']}
                      onChange={(col) => setConfig((c) => ({ ...c, vignetteColor: col }))}
                    />
                  )}
                </div>
              )}

              {/* Corners & Borders (Normal mode or Hero) */}
              {!isBlend && (
                <div className="space-y-2.5 rounded-xl border border-zinc-800 bg-zinc-950/60 p-3">
                  <RangeRow
                    label="Rounded Corners"
                    value={config.cornerRadiusMm}
                    min={0}
                    max={15}
                    step={0.5}
                    unit=" mm"
                    onChange={(v) => setConfig((c) => ({ ...c, cornerRadiusMm: v }))}
                  />
                  <RangeRow
                    label="Photo Border Width"
                    value={config.borderWidthMm}
                    min={0}
                    max={6}
                    step={0.25}
                    unit=" mm"
                    onChange={(v) => setConfig((c) => ({ ...c, borderWidthMm: v }))}
                  />
                  {config.borderWidthMm > 0 && (
                    <ColorPickerRow
                      label="Border Color"
                      value={config.borderColor}
                      swatches={['#FFFFFF', '#FEF3C7', '#FBCFE8', '#18181B']}
                      onChange={(col) => setConfig((c) => ({ ...c, borderColor: col }))}
                    />
                  )}
                </div>
              )}

              {/* Drop Shadows (with Shadow Color) */}
              {(!isBlend || config.heroStyle === 'both' || config.heroStyle === 'shadow-only') && (
                <div className="space-y-2.5 rounded-xl border border-zinc-800 bg-zinc-950/60 p-3">
                  <label className="flex items-center justify-between text-xs font-medium text-zinc-200">
                    <span>{isBlend ? 'Hero Drop Shadow' : 'Photo Drop Shadows'}</span>
                    {!isBlend && (
                      <input
                        type="checkbox"
                        checked={config.shadowEnabled}
                        onChange={(e) =>
                          setConfig((c) => ({ ...c, shadowEnabled: e.target.checked }))
                        }
                        className="h-4 w-4 accent-indigo-500"
                      />
                    )}
                  </label>

                  {(config.shadowEnabled || (isBlend && (config.heroStyle === 'both' || config.heroStyle === 'shadow-only'))) && (
                    <div className="space-y-2 pt-1">
                      <ColorPickerRow
                        label="Shadow Color"
                        value={
                          isBlend
                            ? config.heroShadowColor || '#000000'
                            : config.shadowColor || '#000000'
                        }
                        swatches={['#000000', '#312E81', '#831843', '#78350F']}
                        onChange={(col) =>
                          setConfig((c) =>
                            isBlend
                              ? { ...c, heroShadowColor: col }
                              : { ...c, shadowColor: col }
                          )
                        }
                      />
                      <RangeRow
                        label="Shadow Softness"
                        value={config.shadowBlurMm}
                        min={1}
                        max={18}
                        step={0.5}
                        unit=" mm"
                        onChange={(v) => setConfig((c) => ({ ...c, shadowBlurMm: v }))}
                      />
                      <RangeRow
                        label="Shadow Depth"
                        value={config.shadowOffsetMm}
                        min={0}
                        max={10}
                        step={0.5}
                        unit=" mm"
                        onChange={(v) => setConfig((c) => ({ ...c, shadowOffsetMm: v }))}
                      />
                      <RangeRow
                        label="Shadow Opacity"
                        value={Math.round(config.shadowOpacity * 100)}
                        min={0}
                        max={90}
                        step={5}
                        unit="%"
                        onChange={(v) => setConfig((c) => ({ ...c, shadowOpacity: v / 100 }))}
                      />
                    </div>
                  )}
                </div>
              )}

              {/* Outer Glow */}
              {(!isBlend || (config.heroStyle && config.heroStyle !== 'off')) && (
                <div className="space-y-2.5 rounded-xl border border-zinc-800 bg-zinc-950/60 p-3">
                  <label className="flex items-center justify-between text-xs font-medium text-zinc-200">
                    <span className="flex items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                      {isBlend ? 'Hero Outer Glow' : 'Photo Outer Glow'}
                    </span>
                    <input
                      type="checkbox"
                      checked={Boolean(config.glowEnabled)}
                      onChange={(e) =>
                        setConfig((c) => ({ ...c, glowEnabled: e.target.checked }))
                      }
                      className="h-4 w-4 accent-amber-400"
                    />
                  </label>

                  {config.glowEnabled && (
                    <div className="space-y-2 pt-1">
                      <ColorPickerRow
                        label="Glow Color"
                        value={config.glowColor || '#FFFFFF'}
                        swatches={['#FFFFFF', '#FDE68A', '#FBCFE8', '#93C5FD']}
                        onChange={(col) => setConfig((c) => ({ ...c, glowColor: col }))}
                      />
                      <RangeRow
                        label="Glow Spread"
                        value={config.glowBlurMm ?? 8}
                        min={2}
                        max={24}
                        step={0.5}
                        unit=" mm"
                        onChange={(v) => setConfig((c) => ({ ...c, glowBlurMm: v }))}
                      />
                      <RangeRow
                        label="Glow Intensity"
                        value={Math.round((config.glowOpacity ?? 0.75) * 100)}
                        min={10}
                        max={100}
                        step={5}
                        unit="%"
                        onChange={(v) => setConfig((c) => ({ ...c, glowOpacity: v / 100 }))}
                      />
                    </div>
                  )}
                </div>
              )}

                </div>
              </div>
            </>
          )}

          {inspectorTab === 'photo' && (
            <>
              {!selectedCell ? (
                <div className="rounded-xl border border-dashed border-zinc-800 p-6 text-center text-xs text-zinc-400">
                  Upload photos first, then select any photo on the canvas to adjust its crop,
                  position, or hero frame.
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold tracking-wider text-zinc-400 uppercase">
                      Photo #{selectedIndex + 1}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (config.layoutLocked) {
                            setLockedSlots((prev) =>
                              prev.map((ls) =>
                                ls.index === selectedIndex
                                  ? {
                                      ...ls,
                                      x: Math.max(0, (1 - ls.w) / 2),
                                      y: Math.max(0, (1 - ls.h) / 2),
                                    }
                                  : ls
                              )
                            );
                            setConfig((c) => ({ ...c, lockedTopIndex: selectedIndex }));
                            return;
                          }
                          const snap = getSlotSizeSnapshot(selectedIndex);
                          setConfig((c) => ({
                            ...c,
                            pinnedFocal: {
                              index: selectedIndex,
                              x: 0.5,
                              y: 0.5,
                              sizeRatio: snap.sizeRatio,
                              lockWidthRatio: snap.lockWidthRatio,
                              lockHeightRatio: snap.lockHeightRatio,
                            },
                          }));
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-300 hover:bg-amber-500/25"
                      >
                        <Pin className="h-3 w-3" />
                        Place in Center
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateCell(selectedIndex, {
                            zoom: 1,
                            offsetX: 0,
                            offsetY: 0,
                            rotation: 0,
                            flipH: false,
                            opacity: 1,
                          })
                        }
                        className="text-[11px] text-indigo-400 hover:text-indigo-300"
                      >
                        Reset
                      </button>
                    </div>
                  </div>

                  <RangeRow
                    label="Zoom"
                    value={Number(selectedCell.zoom.toFixed(2))}
                    min={0.5}
                    max={4}
                    step={0.05}
                    unit="×"
                    onChange={(v) => updateCell(selectedIndex, { zoom: v })}
                  />
                  <RangeRow
                    label="Rotate"
                    value={selectedCell.rotation}
                    min={-45}
                    max={45}
                    step={0.5}
                    unit="°"
                    onChange={(v) => updateCell(selectedIndex, { rotation: v })}
                  />
                  <RangeRow
                    label="Photo Opacity"
                    value={Math.round((selectedCell.opacity ?? 1) * 100)}
                    min={10}
                    max={100}
                    step={5}
                    unit="%"
                    onChange={(v) => updateCell(selectedIndex, { opacity: v / 100 })}
                  />

                  <div className="grid grid-cols-4 gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        updateCell(selectedIndex, { flipH: !selectedCell.flipH })
                      }
                      className={`inline-flex items-center justify-center gap-1 rounded-lg border py-1.5 text-[11px] ${
                        selectedCell.flipH
                          ? 'border-indigo-500 bg-indigo-500/20 text-indigo-300'
                          : 'border-zinc-700 bg-zinc-800 text-zinc-200 hover:bg-zinc-700'
                      }`}
                    >
                      <FlipHorizontal className="h-3 w-3" /> Flip
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setSwapSourceIndex((cur) => (cur === selectedIndex ? null : selectedIndex))
                      }
                      className={`inline-flex items-center justify-center gap-1 rounded-lg border py-1.5 text-[11px] ${
                        swapSourceIndex === selectedIndex
                          ? 'border-amber-500 bg-amber-500/20 text-amber-300'
                          : 'border-zinc-700 bg-zinc-800 text-zinc-200 hover:bg-zinc-700'
                      }`}
                    >
                      <ArrowLeftRight className="h-3 w-3" /> Swap
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTargetUploadIndex(selectedIndex);
                        singleSlotUploadRef.current?.click();
                      }}
                      className="inline-flex items-center justify-center gap-1 rounded-lg border border-zinc-700 bg-zinc-800 py-1.5 text-[11px] text-zinc-200 hover:bg-zinc-700"
                    >
                      <RotateCcw className="h-3 w-3" /> Replace
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveSlot(selectedIndex)}
                      className="inline-flex items-center justify-center gap-1 rounded-lg border border-zinc-700 bg-zinc-800 py-1.5 text-[11px] text-rose-300 hover:bg-rose-500/20"
                    >
                      <Trash2 className="h-3 w-3" /> Remove
                    </button>
                  </div>
                  {selectedCell.imageSrc && (
                    <button
                      type="button"
                      onClick={() => setCropModalIndex(selectedIndex)}
                      className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-indigo-500/40 bg-indigo-500/15 py-1.5 text-xs font-medium text-indigo-300 transition hover:bg-indigo-500/25"
                    >
                      <Crop className="h-3.5 w-3.5" />
                      Crop Photo (or double-click on canvas)
                    </button>
                  )}

                  {/* Hero on Top Mode (Blend mode — keeps photo exact same size!) */}
                  {isBlend && (
                    <div className="space-y-2.5 rounded-xl border border-pink-500/30 bg-pink-500/10 p-3">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-pink-200">
                          Hero on Top (Photo #{(config.heroIndex ?? selectedIndex) + 1})
                        </span>
                        {(config.heroStyle || 'off') !== 'off' && (
                          <button
                            type="button"
                            onClick={() =>
                              setConfig((c) => ({
                                ...c,
                                heroStyle: 'off',
                                heroCrispFrame: false,
                                heroIndex: null,
                              }))
                            }
                            className="text-[11px] text-pink-300 underline hover:text-white"
                          >
                            Disable
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-1.5">
                        {(
                          [
                            { id: 'off', label: 'Off (Soft Blend)' },
                            { id: 'both', label: 'Frame + Shadow' },
                            { id: 'frame-only', label: 'Frame Only' },
                            { id: 'shadow-only', label: 'Shadow / Opacity Only' },
                          ] as Array<{ id: HeroStyleMode; label: string }>
                        ).map((opt) => {
                          const currentStyle =
                            config.heroStyle || (config.heroCrispFrame ? 'both' : 'off');
                          const active =
                            currentStyle === opt.id &&
                            (opt.id === 'off' ||
                              (config.heroIndex ?? selectedIndex) === selectedIndex);
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() =>
                                setConfig((c) => ({
                                  ...c,
                                  heroStyle: opt.id,
                                  heroCrispFrame: opt.id !== 'off',
                                  heroIndex: opt.id === 'off' ? null : selectedIndex,
                                }))
                              }
                              className={`rounded-lg border py-1.5 text-[11px] font-medium transition ${
                                active
                                  ? 'border-pink-400 bg-pink-500/30 text-white'
                                  : 'border-zinc-800 bg-zinc-950/60 text-zinc-300 hover:border-zinc-700'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>

                      {(config.heroStyle === 'both' || config.heroStyle === 'frame-only') && (
                        <div className="space-y-2 border-t border-pink-500/20 pt-2">
                          <ColorPickerRow
                            label="Hero Frame Color"
                            value={config.heroFrameColor || '#FFFFFF'}
                            swatches={['#FFFFFF', '#FEF3C7', '#FBCFE8', '#18181B']}
                            onChange={(col) =>
                              setConfig((c) => ({ ...c, heroFrameColor: col }))
                            }
                          />
                          <RangeRow
                            label="Hero Frame Width"
                            value={config.heroFrameWidthMm ?? 2}
                            min={0}
                            max={8}
                            step={0.5}
                            unit=" mm"
                            onChange={(v) =>
                              setConfig((c) => ({ ...c, heroFrameWidthMm: v }))
                            }
                          />
                        </div>
                      )}

                      {(config.heroStyle === 'both' || config.heroStyle === 'shadow-only') && (
                        <div className="space-y-2 border-t border-pink-500/20 pt-2">
                          <ColorPickerRow
                            label="Hero Shadow Color"
                            value={config.heroShadowColor || '#000000'}
                            swatches={['#000000', '#312E81', '#831843', '#78350F']}
                            onChange={(col) =>
                              setConfig((c) => ({ ...c, heroShadowColor: col }))
                            }
                          />
                          <RangeRow
                            label="Shadow Opacity"
                            value={Math.round(config.shadowOpacity * 100)}
                            min={0}
                            max={90}
                            step={5}
                            unit="%"
                            onChange={(v) =>
                              setConfig((c) => ({ ...c, shadowOpacity: v / 100 }))
                            }
                          />
                        </div>
                      )}
                    </div>
                  )}

                  {/* Pinned Position Controls */}
                  {config.pinnedFocal && (
                    <div className="space-y-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-amber-200">
                          Pinned Position #{config.pinnedFocal.index + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setConfig((c) => ({
                              ...c,
                              pinnedFocal: null,
                            }))
                          }
                          className="text-[11px] text-amber-300 underline hover:text-white"
                        >
                          Unpin
                        </button>
                      </div>
                      <RangeRow
                        label="Pinned Frame Size"
                        value={Math.round(config.pinnedFocal.sizeRatio * 100)}
                        min={8}
                        max={60}
                        step={2}
                        unit="%"
                        onChange={(v) =>
                          setConfig((c) =>
                            c.pinnedFocal
                              ? {
                                  ...c,
                                  pinnedFocal: {
                                    ...c.pinnedFocal,
                                    sizeRatio: v / 100,
                                    lockWidthRatio: undefined,
                                    lockHeightRatio: undefined,
                                  },
                                }
                              : c
                          )
                        }
                      />
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {inspectorTab === 'text' && (
            <div className="space-y-4">
              {/* Add Text & Layers List */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold tracking-wider text-zinc-400 uppercase">
                    Typography
                  </span>
                  <button
                    type="button"
                    onClick={addTextLayer}
                    className="inline-flex items-center gap-1 rounded-lg bg-violet-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-violet-500"
                  >
                    <Plus className="h-3 w-3" />
                    Add Text
                  </button>
                </div>

                {textLayers.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-zinc-800 p-5 text-center text-xs text-zinc-400">
                    Click <strong className="text-zinc-200">+ Add Text</strong> to place titles,
                    names, dates, or quotes on your collage. Exports cleanly to JPG, PNG &amp;
                    individual PSD layers.
                  </div>
                ) : (
                  <div className="max-h-36 space-y-1 overflow-y-auto pr-1">
                    {textLayers.map((tl, i) => {
                      const active = tl.id === selectedTextId;
                      return (
                        <div
                          key={tl.id}
                          onClick={() => setSelectedTextId(tl.id)}
                          className={`flex cursor-pointer items-center justify-between rounded-lg border px-2.5 py-1.5 text-xs transition ${
                            active
                              ? 'border-violet-500 bg-violet-500/20 text-white'
                              : 'border-zinc-800 bg-zinc-950/60 text-zinc-300 hover:border-zinc-700'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <Type className="h-3.5 w-3.5 shrink-0 text-violet-400" />
                            <span className="truncate font-medium">
                              {tl.text.trim() || `Text #${i + 1}`}
                            </span>
                          </div>
                          <div className="ml-2 flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              title="Duplicate"
                              onClick={(e) => {
                                e.stopPropagation();
                                duplicateTextLayer(tl.id);
                              }}
                              className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
                            >
                              <Copy className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              title="Delete"
                              onClick={(e) => {
                                e.stopPropagation();
                                deleteTextLayer(tl.id);
                              }}
                              className="rounded p-1 text-zinc-400 hover:bg-rose-500/20 hover:text-rose-300"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Font Loader Utilities */}
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={handleLoadLocalFonts}
                  className="inline-flex items-center justify-center gap-1 rounded-lg border border-zinc-700 bg-zinc-800 px-2 py-1.5 text-[11px] font-medium text-zinc-200 hover:bg-zinc-700"
                >
                  Load PC Fonts
                </button>
                <button
                  type="button"
                  onClick={() => fontUploadRef.current?.click()}
                  className="inline-flex items-center justify-center gap-1 rounded-lg border border-zinc-700 bg-zinc-800 px-2 py-1.5 text-[11px] font-medium text-zinc-200 hover:bg-zinc-700"
                >
                  <Upload className="h-3 w-3" />
                  Upload Font
                </button>
              </div>
              {fontStatus && (
                <p className="text-[11px] text-zinc-400">{fontStatus}</p>
              )}

              {/* Selected Text Editor */}
              {selectedText && (
                <div className="space-y-3 border-t border-zinc-800 pt-3">
                  <div>
                    <label className="mb-1 block text-[11px] text-zinc-400">Text Content</label>
                    <textarea
                      ref={textInputRef}
                      rows={2}
                      value={selectedText.text}
                      onChange={(e) =>
                        updateTextLayer(selectedText.id, { text: e.target.value })
                      }
                      placeholder="Type your text (supports multiple lines)"
                      className="w-full resize-none rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-2 text-sm text-white focus:border-violet-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] text-zinc-400">Font Family</label>
                    <select
                      value={selectedText.fontFamily}
                      onChange={(e) =>
                        updateTextLayer(selectedText.id, { fontFamily: e.target.value })
                      }
                      style={{ fontFamily: `"${selectedText.fontFamily}", sans-serif` }}
                      className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-2 text-xs text-white focus:border-violet-500 focus:outline-none"
                    >
                      {customFonts.length > 0 && (
                        <optgroup label="Uploaded Custom Fonts">
                          {customFonts.map((f) => (
                            <option key={`custom-${f}`} value={f} style={{ fontFamily: `"${f}", sans-serif` }}>
                              {f}
                            </option>
                          ))}
                        </optgroup>
                      )}
                      {CURATED_STUDIO_FONTS.map((grp) => (
                        <optgroup key={grp.group} label={grp.group}>
                          {grp.fonts.map((f) => (
                            <option key={f} value={f} style={{ fontFamily: `"${f}", sans-serif` }}>
                              {f}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                      {localFonts.length > 0 && (
                        <optgroup label={`Installed PC Fonts (${localFonts.length})`}>
                          {localFonts.map((f) => (
                            <option key={`local-${f}`} value={f} style={{ fontFamily: `"${f}", sans-serif` }}>
                              {f}
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </select>
                  </div>

                  {/* Bold / Italic / Align */}
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        updateTextLayer(selectedText.id, { bold: !selectedText.bold })
                      }
                      className={`inline-flex flex-1 items-center justify-center rounded-lg border py-1.5 text-xs ${
                        selectedText.bold
                          ? 'border-violet-500 bg-violet-500/20 text-violet-200'
                          : 'border-zinc-700 bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
                      }`}
                      title="Bold"
                    >
                      <Bold className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateTextLayer(selectedText.id, { italic: !selectedText.italic })
                      }
                      className={`inline-flex flex-1 items-center justify-center rounded-lg border py-1.5 text-xs ${
                        selectedText.italic
                          ? 'border-violet-500 bg-violet-500/20 text-violet-200'
                          : 'border-zinc-700 bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
                      }`}
                      title="Italic"
                    >
                      <Italic className="h-3.5 w-3.5" />
                    </button>
                    {(
                      [
                        { id: 'left', icon: AlignLeft },
                        { id: 'center', icon: AlignCenter },
                        { id: 'right', icon: AlignRight },
                      ] as const
                    ).map(({ id: al, icon: Icon }) => (
                      <button
                        key={al}
                        type="button"
                        onClick={() => updateTextLayer(selectedText.id, { align: al })}
                        className={`inline-flex flex-1 items-center justify-center rounded-lg border py-1.5 text-xs ${
                          selectedText.align === al
                            ? 'border-violet-500 bg-violet-500/20 text-violet-200'
                            : 'border-zinc-700 bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
                        }`}
                        title={`Align ${al}`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                      </button>
                    ))}
                  </div>

                  <RangeRow
                    label="Font Size"
                    value={selectedText.fontSizeMm}
                    min={3}
                    max={80}
                    step={0.5}
                    unit=" mm"
                    onChange={(v) => updateTextLayer(selectedText.id, { fontSizeMm: v })}
                  />
                  <RangeRow
                    label="Letter Spacing"
                    value={selectedText.letterSpacing}
                    min={-0.05}
                    max={0.5}
                    step={0.01}
                    unit=" em"
                    onChange={(v) => updateTextLayer(selectedText.id, { letterSpacing: v })}
                  />
                  <RangeRow
                    label="Rotation"
                    value={selectedText.rotation}
                    min={-180}
                    max={180}
                    step={1}
                    unit="°"
                    onChange={(v) => updateTextLayer(selectedText.id, { rotation: v })}
                  />
                  <RangeRow
                    label="Opacity"
                    value={Math.round(selectedText.opacity * 100)}
                    min={10}
                    max={100}
                    step={5}
                    unit="%"
                    onChange={(v) => updateTextLayer(selectedText.id, { opacity: v / 100 })}
                  />

                  <div className="space-y-2.5 rounded-xl border border-zinc-800 bg-zinc-950/60 p-3">
                    <ColorPickerRow
                      label="Text Color"
                      value={selectedText.color}
                      swatches={['#FFFFFF', '#000000', '#FDE047', '#F9A8D4', '#93C5FD']}
                      onChange={(col) => updateTextLayer(selectedText.id, { color: col })}
                    />

                    <div className="space-y-2 border-t border-zinc-800 pt-2">
                      <RangeRow
                        label="Outline Width"
                        value={selectedText.strokeWidthMm}
                        min={0}
                        max={4}
                        step={0.1}
                        unit=" mm"
                        onChange={(v) => updateTextLayer(selectedText.id, { strokeWidthMm: v })}
                      />
                      {selectedText.strokeWidthMm > 0 && (
                        <ColorPickerRow
                          label="Outline Color"
                          value={selectedText.strokeColor}
                          swatches={['#000000', '#FFFFFF', '#7C3AED', '#DC2626']}
                          onChange={(col) => updateTextLayer(selectedText.id, { strokeColor: col })}
                        />
                      )}
                    </div>

                    <div className="space-y-2 border-t border-zinc-800 pt-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-zinc-300">Drop Shadow</span>
                        <input
                          type="checkbox"
                          checked={selectedText.shadowEnabled}
                          onChange={(e) =>
                            updateTextLayer(selectedText.id, { shadowEnabled: e.target.checked })
                          }
                          className="h-4 w-4 accent-violet-500"
                        />
                      </div>
                      {selectedText.shadowEnabled && (
                        <>
                          <RangeRow
                            label="Shadow Blur"
                            value={selectedText.shadowBlurMm}
                            min={0}
                            max={10}
                            step={0.5}
                            unit=" mm"
                            onChange={(v) =>
                              updateTextLayer(selectedText.id, { shadowBlurMm: v })
                            }
                          />
                          <ColorPickerRow
                            label="Shadow Color"
                            value={selectedText.shadowColor}
                            swatches={['#000000', '#1E1B4B', '#7F1D1D', '#FFFFFF']}
                            onChange={(col) =>
                              updateTextLayer(selectedText.id, { shadowColor: col })
                            }
                          />
                        </>
                      )}
                    </div>

                    <div className="space-y-2 border-t border-zinc-800 pt-2">
                      <RangeRow
                        label="Pill Background"
                        value={Math.round(selectedText.bgOpacity * 100)}
                        min={0}
                        max={100}
                        step={5}
                        unit="%"
                        onChange={(v) => updateTextLayer(selectedText.id, { bgOpacity: v / 100 })}
                      />
                      {selectedText.bgOpacity > 0 && (
                        <>
                          <RangeRow
                            label="Pill Padding"
                            value={selectedText.bgPaddingMm}
                            min={0.5}
                            max={12}
                            step={0.5}
                            unit=" mm"
                            onChange={(v) => updateTextLayer(selectedText.id, { bgPaddingMm: v })}
                          />
                          <ColorPickerRow
                            label="Pill Color"
                            value={selectedText.bgColor}
                            swatches={['#000000', '#FFFFFF', '#EC4899', '#1D4ED8']}
                            onChange={(col) => updateTextLayer(selectedText.id, { bgColor: col })}
                          />
                        </>
                      )}
                    </div>
                  </div>

                  {/* Positioning & Layer Actions */}
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() => updateTextLayer(selectedText.id, { x: 0.5 })}
                      className="rounded-lg border border-zinc-700 bg-zinc-800 py-1.5 text-[11px] text-zinc-200 hover:bg-zinc-700"
                    >
                      Center H
                    </button>
                    <button
                      type="button"
                      onClick={() => updateTextLayer(selectedText.id, { y: 0.5 })}
                      className="rounded-lg border border-zinc-700 bg-zinc-800 py-1.5 text-[11px] text-zinc-200 hover:bg-zinc-700"
                    >
                      Center V
                    </button>
                    <button
                      type="button"
                      onClick={() => bringTextLayerToFront(selectedText.id)}
                      className="rounded-lg border border-zinc-700 bg-zinc-800 py-1.5 text-[11px] text-zinc-200 hover:bg-zinc-700"
                    >
                      Front
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {inspectorTab === 'decor' && (
            <div className="space-y-4">
              {/* Header + Upload Sticker */}
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold tracking-wider text-zinc-400 uppercase">
                  Decorations
                </span>
                <button
                  type="button"
                  onClick={() => stickerUploadRef.current?.click()}
                  className="inline-flex items-center gap-1 rounded-lg border border-pink-500/40 bg-pink-500/15 px-2.5 py-1 text-[11px] font-semibold text-pink-200 hover:bg-pink-500/25"
                >
                  <Upload className="h-3 w-3" />
                  Upload Sticker
                </button>
              </div>

              {/* Sub-tab: Emojis vs Clip Art */}
              <div className="grid grid-cols-2 gap-1 rounded-lg border border-zinc-800 bg-zinc-950/70 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setDecorSubTab('emoji')}
                  className={`rounded-md py-1.5 font-semibold transition ${
                    decorSubTab === 'emoji'
                      ? 'bg-pink-600 text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  Emojis
                </button>
                <button
                  type="button"
                  onClick={() => setDecorSubTab('clipart')}
                  className={`rounded-md py-1.5 font-semibold transition ${
                    decorSubTab === 'clipart'
                      ? 'bg-pink-600 text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  Clip Art
                </button>
              </div>

              {/* Search Bar */}
              <div className="relative">
                <input
                  type="text"
                  value={decorSearch}
                  onChange={(e) => setDecorSearch(e.target.value)}
                  placeholder={
                    decorSubTab === 'emoji'
                      ? 'Search emojis (e.g. heart, party, flower)...'
                      : 'Search clip art (e.g. pastel, bow, tape)...'
                  }
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 pr-7 text-xs text-white placeholder:text-zinc-500 focus:border-pink-500 focus:outline-none"
                />
                {decorSearch && (
                  <button
                    type="button"
                    onClick={() => setDecorSearch('')}
                    aria-label="Clear search"
                    className="absolute top-1/2 right-2 -translate-y-1/2 text-xs text-zinc-400 hover:text-white"
                  >
                    ×
                  </button>
                )}
              </div>

              {decorSubTab === 'emoji' ? (
                <div key="decor-emoji" className="studio-panel-in space-y-2.5">
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={customEmojiInput}
                      onChange={(e) => setCustomEmojiInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && customEmojiInput.trim()) {
                          addDecoration('emoji', customEmojiInput.trim(), customEmojiInput.trim(), 22);
                          setCustomEmojiInput('');
                        }
                      }}
                      placeholder="Paste any emoji (Win + .)"
                      className="min-w-0 flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1 text-xs text-white focus:border-pink-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!customEmojiInput.trim()) return;
                        addDecoration('emoji', customEmojiInput.trim(), customEmojiInput.trim(), 22);
                        setCustomEmojiInput('');
                      }}
                      className="shrink-0 rounded-lg bg-pink-600 px-3 py-1 text-[11px] font-semibold text-white hover:bg-pink-500"
                    >
                      Add
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    <button
                      type="button"
                      onClick={() => setEmojiCategory('all')}
                      className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition ${
                        emojiCategory === 'all'
                          ? 'border-pink-500 bg-pink-500/20 text-pink-200'
                          : 'border-zinc-800 bg-zinc-950/60 text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      All
                    </button>
                    {EMOJI_CATEGORIES.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setEmojiCategory(cat.id)}
                        className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition ${
                          emojiCategory === cat.id
                            ? 'border-pink-500 bg-pink-500/20 text-pink-200'
                            : 'border-zinc-800 bg-zinc-950/60 text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {cat.label}
                      </button>
                    ))}
                  </div>
                  {(() => {
                    const q = decorSearch.trim().toLowerCase();
                    const pool = q
                      ? EMOJI_CATEGORIES.flatMap((c) =>
                          c.items.map((em) => ({ em, catLabel: c.label.toLowerCase() }))
                        )
                      : (emojiCategory === 'all'
                          ? EMOJI_CATEGORIES.flatMap((c) => c.items)
                          : EMOJI_CATEGORIES.find((c) => c.id === emojiCategory)?.items || []
                        ).map((em) => ({ em, catLabel: '' }));
                    const filtered = q
                      ? pool.filter(
                          ({ em, catLabel }) =>
                            em.includes(q) ||
                            catLabel.includes(q) ||
                            (EMOJI_KEYWORDS[em] || '').includes(q)
                        )
                      : pool;
                    const unique = Array.from(new Set(filtered.map((x) => x.em)));
                    return (
                      <div className="grid max-h-60 grid-cols-6 gap-1 overflow-y-auto rounded-xl border border-zinc-800 bg-zinc-950/60 p-2">
                        {unique.length === 0 ? (
                          <div className="col-span-6 py-6 text-center text-[11px] text-zinc-500">
                            No matching emojis. Try another keyword or paste via Win + .
                          </div>
                        ) : (
                          unique.map((em, idx) => (
                            <button
                              key={`${emojiCategory}-${idx}`}
                              type="button"
                              onClick={() => addDecoration('emoji', em, em, 20)}
                              title={EMOJI_KEYWORDS[em] || `Add ${em}`}
                              className="flex h-9 items-center justify-center rounded-lg border border-transparent text-xl transition hover:scale-110 hover:border-pink-500/40 hover:bg-zinc-800/80"
                            >
                              {em}
                            </button>
                          ))
                        )}
                      </div>
                    );
                  })()}
                </div>
              ) : (
                <div key="decor-clipart" className="studio-panel-in space-y-2.5">
                  <div className="flex flex-wrap gap-1">
                    {CLIPART_CATEGORIES.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setClipartCategory(cat.id)}
                        className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition ${
                          clipartCategory === cat.id
                            ? 'border-pink-500 bg-pink-500/20 text-pink-200'
                            : 'border-zinc-800 bg-zinc-950/60 text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {cat.label}
                      </button>
                    ))}
                  </div>
                  {(() => {
                    const q = decorSearch.trim().toLowerCase();
                    const filtered = BUILTIN_CLIPARTS.filter((item) => {
                      if (q) {
                        return (
                          item.name.toLowerCase().includes(q) ||
                          item.category.toLowerCase().includes(q) ||
                          item.id.toLowerCase().includes(q)
                        );
                      }
                      return clipartCategory === 'all' || item.category === clipartCategory;
                    });
                    return (
                      <div className="grid max-h-64 grid-cols-3 gap-1.5 overflow-y-auto rounded-xl border border-zinc-800 bg-zinc-950/60 p-2">
                        {filtered.length === 0 ? (
                          <div className="col-span-3 py-6 text-center text-[11px] text-zinc-500">
                            No matching clip art found.
                          </div>
                        ) : (
                          filtered.map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => addDecoration('clipart', item.name, item.svgDataUrl, 36)}
                              title={`Add ${item.name}`}
                              className="flex flex-col items-center justify-center gap-1 rounded-lg border border-zinc-800/80 bg-zinc-900/70 p-2 transition hover:border-pink-500/60 hover:bg-zinc-800"
                            >
                              <img
                                src={item.svgDataUrl}
                                alt={item.name}
                                className="h-10 w-10 object-contain"
                              />
                              <span className="w-full truncate text-center text-[10px] text-zinc-400">
                                {item.name}
                              </span>
                            </button>
                          ))
                        )}
                      </div>
                    );
                  })()}

                  {/* Saved Custom Stickers (persisted in Windows %APPDATA% or browser IndexedDB) */}
                  <div className="space-y-1.5 border-t border-zinc-800 pt-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">
                        My Stickers ({savedStickers.length})
                      </span>
                      {hasDesktopStickerStorage() && (
                        <button
                          type="button"
                          onClick={() => openCustomStickersFolder()}
                          title="Open saved stickers folder in Windows Explorer"
                          className="inline-flex items-center gap-1 rounded-md border border-zinc-700 bg-zinc-800 px-2 py-0.5 text-[10px] font-medium text-zinc-200 hover:bg-zinc-700"
                        >
                          <FolderOpen className="h-3 w-3" />
                          Folder
                        </button>
                      )}
                    </div>
                    {savedStickers.length === 0 ? (
                      <p className="rounded-lg border border-dashed border-zinc-800 px-2.5 py-2 text-[11px] text-zinc-500">
                        {hasDesktopStickerStorage()
                          ? 'Uploaded PNG/SVG stickers are saved here automatically in Windows AppData.'
                          : 'Persistent sticker saving is enabled in the Windows desktop app.'}
                      </p>
                    ) : (
                      <div className="grid max-h-40 grid-cols-3 gap-1.5 overflow-y-auto rounded-xl border border-zinc-800 bg-zinc-950/60 p-2">
                        {savedStickers.map((stk) => (
                          <div key={stk.id} className="group relative">
                            <button
                              type="button"
                              onClick={() => addDecoration('image', stk.name, stk.dataUrl, 34)}
                              title={`Add ${stk.name}`}
                              className="flex w-full flex-col items-center justify-center gap-1 rounded-lg border border-zinc-800/80 bg-zinc-900/70 p-2 transition hover:border-pink-500/60 hover:bg-zinc-800"
                            >
                              <img
                                src={stk.dataUrl}
                                alt={stk.name}
                                className="h-10 w-10 object-contain"
                              />
                              <span className="w-full truncate text-center text-[10px] text-zinc-400">
                                {stk.name}
                              </span>
                            </button>
                            <button
                              type="button"
                              title={`Delete ${stk.name}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteSavedSticker(stk.id);
                              }}
                              className="absolute top-0.5 right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-rose-600/90 text-[10px] font-bold text-white opacity-0 transition group-hover:opacity-100 hover:bg-rose-500"
                            >
                              ×
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Placed Decorations List */}
              {decorations.length > 0 && (
                <div className="space-y-2 border-t border-zinc-800 pt-3">
                  <span className="text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">
                    Placed ({decorations.length})
                  </span>
                  <div className="max-h-32 space-y-1 overflow-y-auto pr-1">
                    {decorations.map((d) => {
                      const active = d.id === selectedDecorId;
                      return (
                        <div
                          key={d.id}
                          onClick={() => setSelectedDecorId(d.id)}
                          className={`flex cursor-pointer items-center justify-between rounded-lg border px-2.5 py-1.5 text-xs transition ${
                            active
                              ? 'border-pink-500 bg-pink-500/20 text-white'
                              : 'border-zinc-800 bg-zinc-950/60 text-zinc-300 hover:border-zinc-700'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            {d.kind === 'emoji' ? (
                              <span className="text-base leading-none">{d.content}</span>
                            ) : (
                              <img
                                src={d.content}
                                alt={d.name}
                                className="h-4 w-4 shrink-0 object-contain"
                              />
                            )}
                            <span className="truncate font-medium">{d.name}</span>
                          </div>
                          <div className="ml-2 flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              title="Duplicate"
                              onClick={(e) => {
                                e.stopPropagation();
                                duplicateDecoration(d.id);
                              }}
                              className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
                            >
                              <Copy className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              title="Delete"
                              onClick={(e) => {
                                e.stopPropagation();
                                deleteDecoration(d.id);
                              }}
                              className="rounded p-1 text-zinc-400 hover:bg-rose-500/20 hover:text-rose-300"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Selected Decoration Controls */}
              {selectedDecor && (
                <div className="space-y-3 border-t border-zinc-800 pt-3">
                  <RangeRow
                    label="Size"
                    value={selectedDecor.sizeMm}
                    min={6}
                    max={180}
                    step={1}
                    unit=" mm"
                    onChange={(v) => updateDecoration(selectedDecor.id, { sizeMm: v })}
                  />
                  <RangeRow
                    label="Rotation"
                    value={selectedDecor.rotation}
                    min={-180}
                    max={180}
                    step={1}
                    unit="°"
                    onChange={(v) => updateDecoration(selectedDecor.id, { rotation: v })}
                  />
                  <RangeRow
                    label="Opacity"
                    value={Math.round(selectedDecor.opacity * 100)}
                    min={10}
                    max={100}
                    step={5}
                    unit="%"
                    onChange={(v) => updateDecoration(selectedDecor.id, { opacity: v / 100 })}
                  />

                  <div className="space-y-2 rounded-xl border border-zinc-800 bg-zinc-950/60 p-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-zinc-300">Drop Shadow</span>
                      <input
                        type="checkbox"
                        checked={selectedDecor.shadowEnabled}
                        onChange={(e) =>
                          updateDecoration(selectedDecor.id, { shadowEnabled: e.target.checked })
                        }
                        className="h-4 w-4 accent-pink-500"
                      />
                    </div>
                    {selectedDecor.shadowEnabled && (
                      <>
                        <RangeRow
                          label="Shadow Blur"
                          value={selectedDecor.shadowBlurMm}
                          min={0}
                          max={10}
                          step={0.5}
                          unit=" mm"
                          onChange={(v) =>
                            updateDecoration(selectedDecor.id, { shadowBlurMm: v })
                          }
                        />
                        <ColorPickerRow
                          label="Shadow Color"
                          value={selectedDecor.shadowColor}
                          swatches={['#000000', '#7F1D1D', '#1E1B4B', '#FFFFFF']}
                          onChange={(col) =>
                            updateDecoration(selectedDecor.id, { shadowColor: col })
                          }
                        />
                      </>
                    )}
                  </div>

                  <div className="grid grid-cols-4 gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        updateDecoration(selectedDecor.id, { flipH: !selectedDecor.flipH })
                      }
                      className={`inline-flex items-center justify-center rounded-lg border py-1.5 text-[11px] ${
                        selectedDecor.flipH
                          ? 'border-pink-500 bg-pink-500/20 text-pink-200'
                          : 'border-zinc-700 bg-zinc-800 text-zinc-200 hover:bg-zinc-700'
                      }`}
                      title="Flip horizontally"
                    >
                      <FlipHorizontal className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => updateDecoration(selectedDecor.id, { x: 0.5 })}
                      className="rounded-lg border border-zinc-700 bg-zinc-800 py-1.5 text-[11px] text-zinc-200 hover:bg-zinc-700"
                    >
                      Ctr H
                    </button>
                    <button
                      type="button"
                      onClick={() => updateDecoration(selectedDecor.id, { y: 0.5 })}
                      className="rounded-lg border border-zinc-700 bg-zinc-800 py-1.5 text-[11px] text-zinc-200 hover:bg-zinc-700"
                    >
                      Ctr V
                    </button>
                    <button
                      type="button"
                      onClick={() => bringDecorationToFront(selectedDecor.id)}
                      className="rounded-lg border border-zinc-700 bg-zinc-800 py-1.5 text-[11px] text-zinc-200 hover:bg-zinc-700"
                    >
                      Front
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

        {inspectorTab === 'background' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold tracking-wider text-zinc-400 uppercase">
                Background
              </span>
              {config.bgImageSrc && (
                <button
                  type="button"
                  onClick={() => setConfig((c) => ({ ...c, bgImageSrc: null }))}
                  className="text-[11px] font-medium text-rose-300 hover:text-rose-200"
                >
                  Clear Photo BG
                </button>
              )}
            </div>

            {/* Solid Color & Pastel Swatches */}
            <div className="space-y-2.5 rounded-xl border border-zinc-800 bg-zinc-950/60 p-3">
              <ColorPickerRow
                label="Background Color"
                value={config.bgColor}
                swatches={['#FFFFFF', '#F4F4F5', '#18181B', '#000000']}
                onChange={(col) => setConfig((c) => ({ ...c, bgColor: col }))}
              />
              <div className="grid grid-cols-6 gap-1.5 pt-1">
                {[
                  { col: '#FFFFFF', label: 'White' },
                  { col: '#F8FAFC', label: 'Ice' },
                  { col: '#FEF3C7', label: 'Cream' },
                  { col: '#FCE7F3', label: 'Blush' },
                  { col: '#F3E8FF', label: 'Lavender' },
                  { col: '#DCFCE7', label: 'Sage' },
                  { col: '#E0F2FE', label: 'Sky' },
                  { col: '#FFEDD5', label: 'Peach' },
                  { col: '#FBCFE8', label: 'Rose' },
                  { col: '#D4D4D8', label: 'Silver' },
                  { col: '#27272A', label: 'Charcoal' },
                  { col: '#09090B', label: 'Black' },
                ].map((sw) => (
                  <button
                    key={sw.col}
                    type="button"
                    title={sw.label}
                    onClick={() => setConfig((c) => ({ ...c, bgColor: sw.col }))}
                    style={{ backgroundColor: sw.col }}
                    className={`h-7 w-full rounded-lg border transition hover:scale-105 ${
                      config.bgColor.toLowerCase() === sw.col.toLowerCase()
                        ? 'border-indigo-400 ring-2 ring-indigo-500/40'
                        : 'border-zinc-700'
                    }`}
                  />
                ))}
              </div>
            </div>

            {/* Active Background Photo & Settings */}
            <div className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-950/60 p-3">
              <div className="flex items-center justify-between text-xs font-medium text-zinc-200">
                <span className="flex items-center gap-1.5">
                  <ImageIcon className="h-3.5 w-3.5 text-indigo-400" />
                  Background Photo
                </span>
              </div>

              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => bgUploadRef.current?.click()}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-zinc-700 bg-zinc-900/70 py-2 text-xs font-medium text-zinc-200 transition hover:border-indigo-500 hover:text-white"
                >
                  <Upload className="h-3.5 w-3.5 text-indigo-400" />
                  {config.bgImageSrc ? 'Upload New Background' : 'Upload Custom Background'}
                </button>
                {selectedCell?.imageSrc && (
                  <button
                    type="button"
                    onClick={() =>
                      setConfig((c) => ({ ...c, bgImageSrc: selectedCell.imageSrc }))
                    }
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-900/40 py-1.5 text-[11px] text-zinc-400 hover:text-zinc-200"
                  >
                    Use Photo #{selectedIndex + 1} as Background
                  </button>
                )}
              </div>

              {config.bgImageSrc && (
                <div className="space-y-2.5 border-t border-zinc-800 pt-2.5">
                  <div className="flex items-center gap-2.5">
                    <img
                      src={config.bgImageSrc}
                      alt="Active background"
                      className="h-12 w-12 rounded-lg border border-zinc-700 object-cover"
                    />
                    <div className="min-w-0 flex-1 text-[11px] text-zinc-400">
                      Active background image applied behind your photos.
                    </div>
                  </div>
                  <RangeRow
                    label="Background Blur"
                    value={config.bgBlurMm}
                    min={0}
                    max={25}
                    step={0.5}
                    unit=" mm"
                    onChange={(v) => setConfig((c) => ({ ...c, bgBlurMm: v }))}
                  />
                  <RangeRow
                    label="Background Opacity"
                    value={Math.round(config.bgOpacity * 100)}
                    min={10}
                    max={100}
                    step={5}
                    unit="%"
                    onChange={(v) => setConfig((c) => ({ ...c, bgOpacity: v / 100 }))}
                  />
                </div>
              )}
            </div>

            {/* Saved Custom Backgrounds (persisted in Windows %APPDATA%\Akash Stationery Studio\custom-backgrounds) */}
            <div className="space-y-2 border-t border-zinc-800 pt-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">
                  My Backgrounds ({savedBackgrounds.length})
                </span>
                {hasDesktopBackgroundStorage() && (
                  <button
                    type="button"
                    onClick={() => openCustomBackgroundsFolder()}
                    title="Open saved backgrounds folder in Windows Explorer"
                    className="inline-flex items-center gap-1 rounded-md border border-zinc-700 bg-zinc-800 px-2 py-0.5 text-[10px] font-medium text-zinc-200 hover:bg-zinc-700"
                  >
                    <FolderOpen className="h-3 w-3" />
                    Folder
                  </button>
                )}
              </div>

              {savedBackgrounds.length === 0 ? (
                <p className="rounded-lg border border-dashed border-zinc-800 px-2.5 py-3 text-center text-[11px] text-zinc-500">
                  {hasDesktopBackgroundStorage()
                    ? 'Uploaded background images are saved here automatically in Windows AppData.'
                    : 'Persistent background saving is enabled in the Windows desktop app.'}
                </p>
              ) : (
                <div className="grid max-h-56 grid-cols-3 gap-1.5 overflow-y-auto rounded-xl border border-zinc-800 bg-zinc-950/60 p-2">
                  {savedBackgrounds.map((bg) => {
                    const isActiveBg = config.bgImageSrc === bg.dataUrl;
                    return (
                      <div key={bg.id} className="group relative">
                        <button
                          type="button"
                          onClick={() => setConfig((c) => ({ ...c, bgImageSrc: bg.dataUrl }))}
                          title={`Apply ${bg.name}`}
                          className={`flex w-full flex-col items-center gap-1 overflow-hidden rounded-lg border p-1 transition ${
                            isActiveBg
                              ? 'border-indigo-500 bg-indigo-500/20'
                              : 'border-zinc-800 bg-zinc-900/70 hover:border-indigo-400/60'
                          }`}
                        >
                          <img
                            src={bg.dataUrl}
                            alt={bg.name}
                            className="h-12 w-full rounded object-cover"
                          />
                          <span className="w-full truncate text-center text-[10px] text-zinc-400">
                            {bg.name}
                          </span>
                        </button>
                        <button
                          type="button"
                          title={`Delete ${bg.name}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteSavedBackground(bg.id);
                          }}
                          className="absolute top-0.5 right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-rose-600/90 text-[10px] font-bold text-white opacity-0 transition group-hover:opacity-100 hover:bg-rose-500"
                        >
                          ×
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
        </div>
      </aside>

      {/* Double-Click Photo Crop Modal (non-destructive, keeps full original for re-cropping/uncropping) */}
      {cropModalIndex !== null && cells[cropModalIndex]?.imageSrc && (
        <CollageCropModal
          open={true}
          photoLabel={`Photo #${cropModalIndex + 1}`}
          imageSrc={
            (cells[cropModalIndex].originalImageSrc ?? cells[cropModalIndex].imageSrc) as string
          }
          initialCrop={cells[cropModalIndex].cropRect ?? null}
          frameAspect={(() => {
            const s = slots.find((sl) => sl.index === cropModalIndex);
            return s && s.hMm > 0 ? s.wMm / s.hMm : undefined;
          })()}
          onCancel={() => setCropModalIndex(null)}
          onApply={(croppedDataUrl, appliedCrop) => {
            const idx = cropModalIndex;
            const targetCell = cells[idx];
            if (!targetCell) {
              setCropModalIndex(null);
              return;
            }
            const originalSrc = targetCell.originalImageSrc ?? targetCell.imageSrc;
            const isFull =
              appliedCrop.x <= 0.001 &&
              appliedCrop.y <= 0.001 &&
              appliedCrop.w >= 0.999 &&
              appliedCrop.h >= 0.999;

            updateCell(idx, {
              imageSrc: isFull ? originalSrc : croppedDataUrl,
              originalImageSrc: isFull ? null : originalSrc,
              cropRect: isFull ? null : appliedCrop,
              zoom: 1,
              offsetX: 0,
              offsetY: 0,
            });
            setCropModalIndex(null);
          }}
        />
      )}

      {/* Printable Collage Output */}
      {!hidden && printUrl && (
        <div id="print-sheet-printable" className="hidden">
          <img src={printUrl} alt="Printable Collage" />
        </div>
      )}
    </div>
  );
};
