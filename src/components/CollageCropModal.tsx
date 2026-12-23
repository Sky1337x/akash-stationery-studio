import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Crop, RotateCcw, X } from 'lucide-react';
import type { CollageCropRect } from '../types';

type HandleId = 'move' | 'n' | 's' | 'w' | 'e' | 'nw' | 'ne' | 'sw' | 'se';

export interface CollageCropModalProps {
  open: boolean;
  photoLabel: string;
  imageSrc: string;
  initialCrop?: CollageCropRect | null;
  frameAspect?: number;
  onCancel: () => void;
  onApply: (croppedDataUrl: string, cropRect: CollageCropRect) => void;
}

const ASPECT_PRESETS: Array<{ id: string; label: string; ratio: number | null }> = [
  { id: 'free', label: 'Free', ratio: null },
  { id: 'frame', label: 'Frame Ratio', ratio: -1 },
  { id: 'original', label: 'Original', ratio: -2 },
  { id: '1:1', label: '1:1', ratio: 1 },
  { id: '4:3', label: '4:3', ratio: 4 / 3 },
  { id: '3:4', label: '3:4', ratio: 3 / 4 },
  { id: '3:2', label: '3:2', ratio: 3 / 2 },
  { id: '2:3', label: '2:3', ratio: 2 / 3 },
  { id: '16:9', label: '16:9', ratio: 16 / 9 },
];

const MIN_FRAC = 0.05;

function clamp(val: number, min: number, max: number) {
  return Math.max(min, Math.min(max, val));
}

function fitRectToRatio(natW: number, natH: number, targetRatio: number): CollageCropRect {
  const imgRatio = natW / Math.max(1, natH);
  if (imgRatio > targetRatio) {
    // Image is wider than target -> crop width
    const w = targetRatio / imgRatio;
    return { x: (1 - w) / 2, y: 0, w, h: 1 };
  }
  // Image is taller than target -> crop height
  const h = imgRatio / targetRatio;
  return { x: 0, y: (1 - h) / 2, w: 1, h };
}

export const CollageCropModal: React.FC<CollageCropModalProps> = ({
  open,
  photoLabel,
  imageSrc,
  initialCrop,
  frameAspect,
  onCancel,
  onApply,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  const [imgSize, setImgSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [aspectPreset, setAspectPreset] = useState<string>('free');
  const [crop, setCrop] = useState<CollageCropRect>({ x: 0, y: 0, w: 1, h: 1 });
  const [applying, setApplying] = useState(false);

  const dragRef = useRef<{
    active: boolean;
    handle: HandleId;
    startX: number;
    startY: number;
    orig: CollageCropRect;
    stageW: number;
    stageH: number;
  }>({
    active: false,
    handle: 'move',
    startX: 0,
    startY: 0,
    orig: { x: 0, y: 0, w: 1, h: 1 },
    stageW: 1,
    stageH: 1,
  });

  // Restore previous crop rect (or full image) whenever modal opens
  useEffect(() => {
    if (!open) return;
    setAspectPreset('free');
    if (initialCrop) {
      const x = clamp(initialCrop.x, 0, 1 - MIN_FRAC);
      const y = clamp(initialCrop.y, 0, 1 - MIN_FRAC);
      const w = clamp(initialCrop.w, MIN_FRAC, 1 - x);
      const h = clamp(initialCrop.h, MIN_FRAC, 1 - y);
      setCrop({ x, y, w, h });
    } else {
      setCrop({ x: 0, y: 0, w: 1, h: 1 });
    }
    setApplying(false);
  }, [open, imageSrc, initialCrop]);

  const activeRatio = useMemo<number | null>(() => {
    const preset = ASPECT_PRESETS.find((p) => p.id === aspectPreset);
    if (!preset || preset.ratio === null) return null;
    if (preset.ratio === -1) return frameAspect && frameAspect > 0 ? frameAspect : null;
    if (preset.ratio === -2) return imgSize.w > 0 && imgSize.h > 0 ? imgSize.w / imgSize.h : null;
    return preset.ratio;
  }, [aspectPreset, frameAspect, imgSize.w, imgSize.h]);

  const handleSelectAspect = (presetId: string) => {
    setAspectPreset(presetId);
    const preset = ASPECT_PRESETS.find((p) => p.id === presetId);
    if (!preset || preset.ratio === null || imgSize.w <= 0 || imgSize.h <= 0) return;

    let ratio: number | null = preset.ratio;
    if (preset.ratio === -1) ratio = frameAspect && frameAspect > 0 ? frameAspect : null;
    if (preset.ratio === -2) ratio = imgSize.w / imgSize.h;
    if (!ratio) return;

    setCrop(fitRectToRatio(imgSize.w, imgSize.h, ratio));
  };

  const handleStartDrag = (e: React.PointerEvent<HTMLElement>, handle: HandleId) => {
    e.stopPropagation();
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      handle,
      startX: e.clientX,
      startY: e.clientY,
      orig: { ...crop },
      stageW: rect.width,
      stageH: rect.height,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (!dragRef.current.active) return;
    const { handle, startX, startY, orig, stageW, stageH } = dragRef.current;
    const dx = (e.clientX - startX) / stageW;
    const dy = (e.clientY - startY) / stageH;

    if (handle === 'move') {
      const x = clamp(orig.x + dx, 0, 1 - orig.w);
      const y = clamp(orig.y + dy, 0, 1 - orig.h);
      setCrop({ x, y, w: orig.w, h: orig.h });
      return;
    }

    let left = orig.x;
    let top = orig.y;
    let right = orig.x + orig.w;
    let bottom = orig.y + orig.h;

    if (handle.includes('w')) left = clamp(orig.x + dx, 0, right - MIN_FRAC);
    if (handle.includes('e')) right = clamp(orig.x + orig.w + dx, left + MIN_FRAC, 1);
    if (handle.includes('n')) top = clamp(orig.y + dy, 0, bottom - MIN_FRAC);
    if (handle.includes('s')) bottom = clamp(orig.y + orig.h + dy, top + MIN_FRAC, 1);

    let nextW = right - left;
    let nextH = bottom - top;

    if (activeRatio && imgSize.w > 0 && imgSize.h > 0) {
      // Normalized aspect ratio in (0..1) image space
      const normRatio = (activeRatio * imgSize.h) / imgSize.w;

      if (handle === 'n' || handle === 's') {
        nextW = nextH * normRatio;
        const cx = (orig.x + orig.x + orig.w) / 2;
        if (nextW > 1) {
          nextW = 1;
          nextH = nextW / normRatio;
          if (handle === 'n') top = bottom - nextH;
          else bottom = top + nextH;
        }
        left = clamp(cx - nextW / 2, 0, 1 - nextW);
        right = left + nextW;
      } else if (handle === 'w' || handle === 'e') {
        nextH = nextW / normRatio;
        const cy = (orig.y + orig.y + orig.h) / 2;
        if (nextH > 1) {
          nextH = 1;
          nextW = nextH * normRatio;
          if (handle === 'w') left = right - nextW;
          else right = left + nextW;
        }
        top = clamp(cy - nextH / 2, 0, 1 - nextH);
        bottom = top + nextH;
      } else {
        // Corner handle: constrain within image bounds keeping ratio
        const wFromH = nextH * normRatio;

        if (wFromH <= (handle.includes('w') ? right : 1 - left)) {
          nextW = wFromH;
        } else {
          nextW = handle.includes('w') ? right : 1 - left;
          nextH = nextW / normRatio;
        }
        if (nextH > (handle.includes('n') ? bottom : 1 - top)) {
          nextH = handle.includes('n') ? bottom : 1 - top;
          nextW = nextH * normRatio;
        }

        if (nextW < MIN_FRAC) {
          nextW = MIN_FRAC;
          nextH = nextW / normRatio;
        }
        if (nextH < MIN_FRAC) {
          nextH = MIN_FRAC;
          nextW = nextH * normRatio;
        }

        if (handle.includes('w')) left = right - nextW;
        else right = left + nextW;
        if (handle.includes('n')) top = bottom - nextH;
        else bottom = top + nextH;
      }
    }

    setCrop({
      x: clamp(left, 0, 1 - MIN_FRAC),
      y: clamp(top, 0, 1 - MIN_FRAC),
      w: clamp(right - left, MIN_FRAC, 1 - clamp(left, 0, 1 - MIN_FRAC)),
      h: clamp(bottom - top, MIN_FRAC, 1 - clamp(top, 0, 1 - MIN_FRAC)),
    });
  };

  const handlePointerUp = () => {
    dragRef.current.active = false;
  };

  const handleApply = useCallback(() => {
    const img = imgRef.current;
    if (!img || !img.naturalWidth || !img.naturalHeight || applying) return;
    setApplying(true);

    const isFullImage =
      crop.x <= 0.001 && crop.y <= 0.001 && crop.w >= 0.999 && crop.h >= 0.999;
    if (isFullImage) {
      setApplying(false);
      onApply(imageSrc, { x: 0, y: 0, w: 1, h: 1 });
      return;
    }

    const sx = Math.round(crop.x * img.naturalWidth);
    const sy = Math.round(crop.y * img.naturalHeight);
    const sw = Math.max(1, Math.round(crop.w * img.naturalWidth));
    const sh = Math.max(1, Math.round(crop.h * img.naturalHeight));

    const canvas = document.createElement('canvas');
    canvas.width = sw;
    canvas.height = sh;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      setApplying(false);
      return;
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);

    const isTransparentFmt =
      imageSrc.startsWith('data:image/png') || imageSrc.startsWith('data:image/webp');
    const mime = isTransparentFmt ? 'image/png' : 'image/jpeg';
    const dataUrl = isTransparentFmt ? canvas.toDataURL(mime) : canvas.toDataURL(mime, 0.96);

    setApplying(false);
    onApply(dataUrl, { ...crop });
  }, [applying, crop, imageSrc, onApply]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        handleApply();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onCancel, handleApply]);

  if (!open) return null;

  const outPxW = Math.max(1, Math.round(crop.w * imgSize.w));
  const outPxH = Math.max(1, Math.round(crop.h * imgSize.h));

  return (
    <div
      className="studio-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      onClick={onCancel}
    >
      <div
        className="studio-modal-in flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-zinc-700 bg-zinc-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/20 text-indigo-400">
              <Crop className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-white">Crop {photoLabel}</h3>
              <p className="text-[11px] text-zinc-400">
                Drag corners/edges to crop, or drag inside to move selection. Press OK to apply.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-white"
            aria-label="Close crop dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Aspect Ratio Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 bg-zinc-950/60 px-5 py-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[11px] font-medium text-zinc-400">Ratio:</span>
            {ASPECT_PRESETS.filter((p) => p.id !== 'frame' || (frameAspect && frameAspect > 0)).map(
              (preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleSelectAspect(preset.id)}
                  className={`rounded-md border px-2 py-1 text-[11px] font-medium transition ${
                    aspectPreset === preset.id
                      ? 'border-indigo-500 bg-indigo-500/20 text-indigo-300'
                      : 'border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-700 hover:text-white'
                  }`}
                >
                  {preset.label}
                </button>
              )
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              setAspectPreset('free');
              setCrop({ x: 0, y: 0, w: 1, h: 1 });
            }}
            className="inline-flex items-center gap-1 rounded-md border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-[11px] font-medium text-zinc-200 hover:bg-zinc-700"
          >
            <RotateCcw className="h-3 w-3" />
            Reset Crop
          </button>
        </div>

        {/* Crop Canvas Area */}
        <div className="flex min-h-[260px] flex-1 items-center justify-center overflow-hidden bg-zinc-950 p-5 select-none">
          <div
            ref={stageRef}
            className="relative inline-block max-h-[60vh] max-w-full overflow-hidden rounded-md shadow-xl"
          >
            <img
              ref={imgRef}
              src={imageSrc}
              alt={photoLabel}
              draggable={false}
              onLoad={(e) => {
                const el = e.currentTarget;
                setImgSize({ w: el.naturalWidth, h: el.naturalHeight });
              }}
              className="block max-h-[60vh] max-w-full object-contain"
            />

            {/* Darkened outer mask around crop box (4 strips) */}
            <div
              className="pointer-events-none absolute top-0 left-0 right-0 bg-black/60"
              style={{ height: `${crop.y * 100}%` }}
            />
            <div
              className="pointer-events-none absolute bottom-0 left-0 right-0 bg-black/60"
              style={{ height: `${(1 - crop.y - crop.h) * 100}%` }}
            />
            <div
              className="pointer-events-none absolute left-0 bg-black/60"
              style={{
                top: `${crop.y * 100}%`,
                height: `${crop.h * 100}%`,
                width: `${crop.x * 100}%`,
              }}
            />
            <div
              className="pointer-events-none absolute right-0 bg-black/60"
              style={{
                top: `${crop.y * 100}%`,
                height: `${crop.h * 100}%`,
                width: `${(1 - crop.x - crop.w) * 100}%`,
              }}
            />

            {/* Interactive Crop Selection Box */}
            <div
              onPointerDown={(e) => handleStartDrag(e, 'move')}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              style={{
                left: `${crop.x * 100}%`,
                top: `${crop.y * 100}%`,
                width: `${crop.w * 100}%`,
                height: `${crop.h * 100}%`,
              }}
              className="absolute cursor-move border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.6)]"
            >
              {/* Rule-of-thirds guides */}
              <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
                <div className="border-r border-b border-white/25" />
                <div className="border-r border-b border-white/25" />
                <div className="border-b border-white/25" />
                <div className="border-r border-b border-white/25" />
                <div className="border-r border-b border-white/25" />
                <div className="border-b border-white/25" />
                <div className="border-r border-white/25" />
                <div className="border-r border-white/25" />
                <div />
              </div>

              {/* 8 Resize Handles */}
              {(
                [
                  { id: 'n', cls: '-top-1 left-1/2 -translate-x-1/2 h-2 w-8 cursor-ns-resize rounded-full' },
                  { id: 's', cls: '-bottom-1 left-1/2 -translate-x-1/2 h-2 w-8 cursor-ns-resize rounded-full' },
                  { id: 'w', cls: '-left-1 top-1/2 -translate-y-1/2 w-2 h-8 cursor-ew-resize rounded-full' },
                  { id: 'e', cls: '-right-1 top-1/2 -translate-y-1/2 w-2 h-8 cursor-ew-resize rounded-full' },
                  { id: 'nw', cls: '-top-1.5 -left-1.5 h-3.5 w-3.5 cursor-nwse-resize rounded-sm' },
                  { id: 'ne', cls: '-top-1.5 -right-1.5 h-3.5 w-3.5 cursor-nesw-resize rounded-sm' },
                  { id: 'sw', cls: '-bottom-1.5 -left-1.5 h-3.5 w-3.5 cursor-nesw-resize rounded-sm' },
                  { id: 'se', cls: '-bottom-1.5 -right-1.5 h-3.5 w-3.5 cursor-nwse-resize rounded-sm' },
                ] as Array<{ id: HandleId; cls: string }>
              ).map((h) => (
                <div
                  key={h.id}
                  onPointerDown={(e) => handleStartDrag(e, h.id)}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  className={`absolute z-10 border border-indigo-600 bg-white shadow transition-transform hover:scale-110 hover:bg-amber-300 ${h.cls}`}
                />
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-zinc-800 bg-zinc-900 px-5 py-3">
          <div className="font-mono text-xs text-zinc-400">
            {imgSize.w > 0 ? (
              <>
                Crop size: <span className="text-zinc-200">{outPxW} × {outPxH} px</span>
                <span className="ml-2 text-zinc-500">
                  (of {imgSize.w} × {imgSize.h} px)
                </span>
              </>
            ) : (
              'Loading image…'
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onCancel}
              className="rounded-lg border border-zinc-700 bg-zinc-800 px-4 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-zinc-700"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleApply}
              disabled={applying || imgSize.w <= 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-5 py-1.5 text-xs font-semibold text-white shadow transition hover:bg-emerald-500 disabled:opacity-50"
            >
              <Check className="h-3.5 w-3.5" />
              OK
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
