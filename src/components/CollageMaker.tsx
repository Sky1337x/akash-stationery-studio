import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Download,
  FlipHorizontal,
  Grid2x2,
  GripVertical,
  Image as ImageIcon,
  Move,
  Pin,
  Printer,
  RotateCcw,
  Shuffle,
  Sliders,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  CollageCell,
  CollageConfig,
  CollageLayoutStyle,
  CollageSlotRect,
  CollageUnit,
  HeroStyleMode,
} from '../types';
import { loadImage, mmToPx } from '../utils/imageProcessing';
import { PsdIcon } from './PsdIcon';
import {
  COLLAGE_FRAME_PRESETS,
  exportCollageToPsdBlob,
  fromMm,
  generateCollageSlots,
  renderCollageToCanvas,
  toMm,
} from '../utils/collageLayout';
import { isWindowsDesktopApp, printImageDataUrl } from '../utils/printHelper';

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
    pinnedFocal: null,
    bgImageSrc: null,
  }));

  useEffect(() => {
    try {
      const {
        bgImageSrc: _bg,
        pinnedFocal: _pin,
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
  const [loadedImages, setLoadedImages] = useState<Record<string, HTMLImageElement>>({});
  const [selectedIndex, setSelectedIndex] = useState<number>(0);
  const [inspectorTab, setInspectorTab] = useState<'layout' | 'photo' | 'style'>('layout');
  const [dragMode, setDragMode] = useState<'pan' | 'reposition'>('pan');
  const [repositioningIndex, setRepositioningIndex] = useState<number | null>(null);
  const [resizingIndex, setResizingIndex] = useState<number | null>(null);
  const [swapSourceIndex, setSwapSourceIndex] = useState<number | null>(null);
  const [targetUploadIndex, setTargetUploadIndex] = useState<number>(0);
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

  // Clamp selectedIndex if cells shrink
  useEffect(() => {
    if (cells.length === 0) {
      setSelectedIndex(0);
      setSwapSourceIndex(null);
    } else if (selectedIndex >= cells.length) {
      setSelectedIndex(cells.length - 1);
    }
  }, [cells.length, selectedIndex]);

  // Load any newly added imageSrc values (cells + background photo) into HTMLImageElement cache
  useEffect(() => {
    const allSrcs = [
      ...cells.map((c) => c.imageSrc),
      config.bgImageSrc ?? null,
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
  }, [cells, config.bgImageSrc, loadedImages]);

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
    photoAspects,
    config.layoutSeed,
    config.pinnedFocal,
  ]);

  // Fast interactive DPI (caps preview longest edge around 1400px for smooth 60fps dragging)
  const previewDpi = useMemo(() => {
    const maxDimMm = Math.max(frameWmm, frameHmm);
    return Math.max(60, Math.min(150, Math.round((1400 / maxDimMm) * 25.4)));
  }, [frameWmm, frameHmm]);

  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas || cells.length === 0) return;
    renderCollageToCanvas(canvas, slots, cells, loadedImages, fullConfig, previewDpi);
  }, [slots, cells, loadedImages, fullConfig, previewDpi]);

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
    setSwapSourceIndex(null);
    setConfig((c) => {
      let nextPinned = c.pinnedFocal;
      if (nextPinned) {
        if (nextPinned.index === slotIndex) nextPinned = null;
        else if (nextPinned.index > slotIndex) {
          nextPinned = { ...nextPinned, index: nextPinned.index - 1 };
        }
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

    const snap = getSlotSizeSnapshot(slotIndex);
    const stageRect = stageBoxRef.current?.getBoundingClientRect();
    let grabOffsetX = 0;
    let grabOffsetY = 0;
    if (stageRect && stageRect.width > 0 && stageRect.height > 0) {
      const pointerNx = (e.clientX - stageRect.left) / stageRect.width;
      const pointerNy = (e.clientY - stageRect.top) / stageRect.height;
      grabOffsetX = pointerNx - snap.centerX;
      grabOffsetY = pointerNy - snap.centerY;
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
      origLeftMm: 0,
      origTopMm: 0,
      origWMm: 50,
      origHMm: 50,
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
      origLeftMm: currentSlot.xMm - config.marginMm,
      origTopMm: currentSlot.yMm - config.marginMm,
      origWMm: currentSlot.wMm,
      origHMm: currentSlot.hMm,
    };
  };

  const handleSlotPointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    slotIndex: number
  ) => {
    e.stopPropagation();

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

      const usableW = Math.max(10, frameWmm - config.marginMm * 2);
      const usableH = Math.max(10, frameHmm - config.marginMm * 2);
      const dxMm = ((e.clientX - dragRef.current.startX) / stageRect.width) * frameWmm;
      const dyMm = ((e.clientY - dragRef.current.startY) / stageRect.height) * frameHmm;
      const { handle, origLeftMm, origTopMm, origWMm, origHMm, slotIndex: idx } = dragRef.current;

      const minW = Math.max(12, usableW * 0.1);
      const minH = Math.max(12, usableH * 0.1);
      const maxW = usableW * 0.85;
      const maxH = usableH * 0.85;

      let newLeft = origLeftMm;
      let newTop = origTopMm;
      let newW = origWMm;
      let newH = origHMm;

      if (handle.includes('e')) {
        newW = Math.max(minW, Math.min(maxW, Math.min(usableW - origLeftMm, origWMm + dxMm)));
      }
      if (handle.includes('w')) {
        const origRight = origLeftMm + origWMm;
        const minLeft = Math.max(0, origRight - maxW);
        const maxLeft = origRight - minW;
        newLeft = Math.max(minLeft, Math.min(maxLeft, origLeftMm + dxMm));
        newW = origRight - newLeft;
      }
      if (handle.includes('s')) {
        newH = Math.max(minH, Math.min(maxH, Math.min(usableH - origTopMm, origHMm + dyMm)));
      }
      if (handle.includes('n')) {
        const origBottom = origTopMm + origHMm;
        const minTop = Math.max(0, origBottom - maxH);
        const maxTop = origBottom - minH;
        newTop = Math.max(minTop, Math.min(maxTop, origTopMm + dyMm));
        newH = origBottom - newTop;
      }

      const cx = (newLeft + newW / 2) / usableW;
      const cy = (newTop + newH / 2) / usableH;

      setConfig((c) => ({
        ...c,
        pinnedFocal: {
          index: idx,
          x: Number(cx.toFixed(4)),
          y: Number(cy.toFixed(4)),
          sizeRatio: (newW * newH) / (usableW * usableH),
          lockWidthRatio: newW / usableW,
          lockHeightRatio: newH / usableH,
        },
      }));
      return;
    }

    if (dragRef.current.mode === 'reposition') {
      const stageRect = stageBoxRef.current?.getBoundingClientRect();
      if (!stageRect || stageRect.width <= 0 || stageRect.height <= 0) return;
      const pointerNx = (e.clientX - stageRect.left) / stageRect.width;
      const pointerNy = (e.clientY - stageRect.top) / stageRect.height;
      const nx = Math.max(0.02, Math.min(0.98, pointerNx - dragRef.current.grabOffsetX));
      const ny = Math.max(0.02, Math.min(0.98, pointerNy - dragRef.current.grabOffsetY));
      const { slotIndex: idx, lockWidthRatio, lockHeightRatio, sizeRatio } = dragRef.current;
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
    renderCollageToCanvas(exportCanvas, slots, cells, loadedImages, fullConfig, 300);
    const ext = format === 'image/png' ? 'png' : 'jpg';
    const link = document.createElement('a');
    const prefix = isBlend ? 'blend-collage' : 'collage';
    link.download = `${prefix}-${config.frameWidth}x${config.frameHeight}${config.unit}-${cells.length}photos.${ext}`;
    link.href = exportCanvas.toDataURL(format, 0.96);
    link.click();
  };

  const handleExportPsd = () => {
    if (cells.length === 0) return;
    const blob = exportCollageToPsdBlob(slots, cells, loadedImages, fullConfig, 300, true);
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
    renderCollageToCanvas(exportCanvas, slots, cells, loadedImages, fullConfig, 300);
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
    const urls = await readFilesAsDataUrls(fileList);
    if (!urls[0]) return;
    setConfig((c) => ({ ...c, bgImageSrc: urls[0] }));
  };

  const selectedCell = cells[selectedIndex];
  const sampleSlot = slots[0];

  return (
    <div
      className={
        hidden ? 'hidden' : 'flex flex-1 flex-col overflow-hidden lg:flex-row'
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
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
                  dragMode === 'pan'
                    ? 'bg-indigo-600 text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Move className="h-3 w-3" />
                Align Face
              </button>
              <button
                type="button"
                onClick={() => setDragMode('reposition')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
                  dragMode === 'reposition'
                    ? 'bg-amber-500 text-zinc-950'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <GripVertical className="h-3 w-3" />
                Move Photo
              </button>
            </div>
            <span className="rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-[11px] font-medium text-indigo-300">
              {cells.length} {cells.length === 1 ? 'photo' : 'photos'} auto-fitted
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
                      title="Drag anywhere on canvas to move this photo & rearrange others"
                      onPointerDown={(e) => startRepositionDrag(e, slot.index)}
                      onPointerMove={handleSlotPointerMove}
                      onPointerUp={handleSlotPointerUp}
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
                            className={`absolute z-30 border border-indigo-600 bg-white shadow transition-transform hover:scale-125 hover:bg-amber-300 ${h.cls}`}
                          />
                        ))}
                      </>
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
        {/* Compact Tab Bar */}
        <div className="grid grid-cols-3 gap-1 border-b border-zinc-800 bg-zinc-950/60 p-2">
          {(
            [
              { id: 'layout', label: 'Layout', icon: Grid2x2 },
              {
                id: 'photo',
                label: cells.length > 0 ? `Photo #${selectedIndex + 1}` : 'Photo',
                icon: Sliders,
              },
              { id: 'style', label: isBlend ? 'Blend & BG' : 'Style & BG', icon: Sparkles },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = inspectorTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setInspectorTab(tab.id)}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
                  active
                    ? 'bg-indigo-600 text-white shadow'
                    : 'text-zinc-400 hover:bg-zinc-800/70 hover:text-zinc-200'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Tab Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-4">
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
                        setConfig((c) => ({
                          ...c,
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

              {/* Arrangement Mode */}
              <div className="space-y-2 border-t border-zinc-800 pt-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">
                    Arrangement
                  </span>
                  {config.layoutStyle === 'aspect-bento' && (
                    <button
                      type="button"
                      onClick={() =>
                        setConfig((c) => ({ ...c, layoutSeed: (c.layoutSeed || 0) + 1 }))
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-indigo-500/40 bg-indigo-500/15 px-2 py-0.5 text-[11px] font-medium text-indigo-300 hover:bg-indigo-500/25"
                    >
                      <Shuffle className="h-3 w-3" />
                      Shuffle Layout
                    </button>
                  )}
                </div>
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
                      onClick={() =>
                        setConfig((c) => ({ ...c, layoutStyle: st.id, pinnedFocal: null }))
                      }
                      className={`rounded-lg border py-1.5 text-[11px] font-medium transition ${
                        !config.pinnedFocal && config.layoutStyle === st.id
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

          {inspectorTab === 'style' && (
            <div className="space-y-4">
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

              {/* Frame Background Color & Photo */}
              <div className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-950/60 p-3">
                <ColorPickerRow
                  label="Frame Background"
                  value={config.bgColor}
                  swatches={['#FFFFFF', '#F4F4F5', '#18181B', '#FEF3C7']}
                  onChange={(col) => setConfig((c) => ({ ...c, bgColor: col }))}
                />

                <div className="border-t border-zinc-800 pt-2.5">
                  <div className="mb-2 flex items-center justify-between text-xs font-medium text-zinc-200">
                    <span className="flex items-center gap-1.5">
                      <ImageIcon className="h-3.5 w-3.5 text-indigo-400" />
                      Background Photo
                    </span>
                    {config.bgImageSrc && (
                      <button
                        type="button"
                        onClick={() => setConfig((c) => ({ ...c, bgImageSrc: null }))}
                        className="text-[11px] text-rose-300 hover:text-rose-200"
                      >
                        Remove
                      </button>
                    )}
                  </div>

                  {!config.bgImageSrc ? (
                    <div className="space-y-1.5">
                      <button
                        type="button"
                        onClick={() => bgUploadRef.current?.click()}
                        className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-zinc-700 bg-zinc-900/70 py-2 text-[11px] font-medium text-zinc-200 hover:border-indigo-500 hover:text-white"
                      >
                        <Upload className="h-3.5 w-3.5 text-indigo-400" />
                        Select Background Photo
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
                  ) : (
                    <div className="space-y-2.5">
                      <div className="flex items-center gap-2.5">
                        <img
                          src={config.bgImageSrc}
                          alt="Collage background"
                          className="h-10 w-10 rounded-lg border border-zinc-700 object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => bgUploadRef.current?.click()}
                          className="flex-1 rounded-lg border border-zinc-700 bg-zinc-800 py-1.5 text-[11px] font-medium text-zinc-200 hover:bg-zinc-700"
                        >
                          Change Photo
                        </button>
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
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* Printable Collage Output */}
      {!hidden && printUrl && (
        <div id="print-sheet-printable" className="hidden">
          <img src={printUrl} alt="Printable Collage" />
        </div>
      )}
    </div>
  );
};
