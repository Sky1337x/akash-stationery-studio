import React, { useEffect, useRef, useState } from 'react';
import { Eye, Grid, Move } from 'lucide-react';
import { DEFAULT_BACKGROUND, DEFAULT_CROP, DEFAULT_LIGHTING } from '../constants/presets';
import type {
  BackgroundSettings,
  CropTransform,
  LightingSettings,
  PassportPreset,
} from '../types';
import { mmToPx, renderPassportToCanvas } from '../utils/imageProcessing';

interface PassportCanvasProps {
  sourceImg: HTMLImageElement | null;
  cutoutImg: HTMLImageElement | null;
  preset: PassportPreset;
  crop: CropTransform;
  background: BackgroundSettings;
  lighting: LightingSettings;
  showGuides: boolean;
  onToggleGuides: () => void;
  onChangeCrop: (next: CropTransform) => void;
  onCommitCrop?: () => void;
}

export const PassportCanvas: React.FC<PassportCanvasProps> = ({
  sourceImg,
  cutoutImg,
  preset,
  crop,
  background,
  lighting,
  showGuides,
  onToggleGuides,
  onChangeCrop,
  onCommitCrop,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragStateRef = useRef<{
    dragging: boolean;
    startX: number;
    startY: number;
    origOffsetX: number;
    origOffsetY: number;
  }>({
    dragging: false,
    startX: 0,
    startY: 0,
    origOffsetX: 0,
    origOffsetY: 0,
  });

  const [comparingOriginal, setComparingOriginal] = useState(false);

  const targetW = mmToPx(preset.widthMm, preset.dpi);
  const targetH = mmToPx(preset.heightMm, preset.dpi);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !sourceImg) return;

    if (comparingOriginal) {
      renderPassportToCanvas(
        canvas,
        sourceImg,
        null,
        preset,
        DEFAULT_CROP,
        { ...DEFAULT_BACKGROUND, removed: false, edgeFeather: 0 },
        DEFAULT_LIGHTING,
        1
      );
      return;
    }

    renderPassportToCanvas(canvas, sourceImg, cutoutImg, preset, crop, background, lighting, 1);
  }, [sourceImg, cutoutImg, preset, crop, background, lighting, comparingOriginal]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!sourceImg) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      dragging: true,
      startX: e.clientX,
      startY: e.clientY,
      origOffsetX: crop.offsetX,
      origOffsetY: crop.offsetY,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current.dragging) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const dx = (e.clientX - dragStateRef.current.startX) / Math.max(1, rect.width);
    const dy = (e.clientY - dragStateRef.current.startY) / Math.max(1, rect.height);
    onChangeCrop({
      ...crop,
      offsetX: Number((dragStateRef.current.origOffsetX + dx).toFixed(4)),
      offsetY: Number((dragStateRef.current.origOffsetY + dy).toFixed(4)),
    });
  };

  const handlePointerUp = () => {
    if (dragStateRef.current.dragging) {
      dragStateRef.current.dragging = false;
      onCommitCrop?.();
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!sourceImg) return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.06 : -0.06;
    const nextZoom = Math.min(3.5, Math.max(0.4, Number((crop.zoom + delta).toFixed(2))));
    onChangeCrop({ ...crop, zoom: nextZoom });
  };

  // Biometric guide percentages
  const crownPct = preset.crownTopRatio * 100;
  const eyePct = preset.eyeLineRatio * 100;
  const chinPct = preset.chinBottomRatio * 100;
  const headHeightPct = chinPct - crownPct;

  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-3">
      {/* Top micro toolbar */}
      <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-900/90 px-3 py-1 text-zinc-400">
          <Move className="h-3.5 w-3.5 text-indigo-400" />
          Drag to pan • Scroll to zoom
        </span>
        <button
          type="button"
          onClick={onToggleGuides}
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-medium transition ${
            showGuides
              ? 'border-indigo-500/50 bg-indigo-500/15 text-indigo-300'
              : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <Grid className="h-3.5 w-3.5" />
          Biometric Guides
        </button>
        {sourceImg && (
          <button
            type="button"
            onPointerDown={() => setComparingOriginal(true)}
            onPointerUp={() => setComparingOriginal(false)}
            onPointerLeave={() => setComparingOriginal(false)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-medium transition ${
              comparingOriginal
                ? 'border-amber-500/50 bg-amber-500/20 text-amber-200'
                : 'border-zinc-800 bg-zinc-900 text-zinc-300 hover:bg-zinc-800'
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
            Hold for Original
          </button>
        )}
      </div>

      {/* Interactive Frame */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onWheel={handleWheel}
        style={{
          aspectRatio: `${preset.widthMm} / ${preset.heightMm}`,
        }}
        className="checkerboard-bg relative max-h-[62vh] w-auto max-w-full cursor-grab overflow-hidden rounded-lg border-2 border-zinc-700 shadow-[0_20px_60px_rgba(0,0,0,0.65)] active:cursor-grabbing"
      >
        <canvas
          ref={canvasRef}
          className="block h-full w-full select-none object-contain"
        />

        {/* Biometric Passport Alignment Overlay */}
        {showGuides && !comparingOriginal && (
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 h-full w-full"
          >
            {/* Center vertical axis */}
            <line
              x1="50"
              y1="0"
              x2="50"
              y2="100"
              stroke="rgba(129, 140, 248, 0.45)"
              strokeWidth="0.4"
              strokeDasharray="2 2"
            />
            {/* Crown line */}
            <line
              x1="8"
              y1={crownPct}
              x2="92"
              y2={crownPct}
              stroke="rgba(52, 211, 153, 0.8)"
              strokeWidth="0.45"
              strokeDasharray="2 1.5"
            />
            <text
              x="10"
              y={Math.max(4, crownPct - 1.2)}
              fill="rgba(52, 211, 153, 0.9)"
              fontSize="2.7"
              fontWeight="600"
            >
              TOP OF HEAD
            </text>

            {/* Eye line */}
            <line
              x1="8"
              y1={eyePct}
              x2="92"
              y2={eyePct}
              stroke="rgba(96, 165, 250, 0.85)"
              strokeWidth="0.5"
            />
            <text
              x="10"
              y={eyePct - 1.2}
              fill="rgba(96, 165, 250, 0.95)"
              fontSize="2.7"
              fontWeight="600"
            >
              EYE LINE
            </text>

            {/* Chin line */}
            <line
              x1="8"
              y1={chinPct}
              x2="92"
              y2={chinPct}
              stroke="rgba(52, 211, 153, 0.8)"
              strokeWidth="0.45"
              strokeDasharray="2 1.5"
            />
            <text
              x="10"
              y={Math.min(98, chinPct + 3.4)}
              fill="rgba(52, 211, 153, 0.9)"
              fontSize="2.7"
              fontWeight="600"
            >
              CHIN
            </text>

            {/* Head Oval */}
            <ellipse
              cx="50"
              cy={crownPct + headHeightPct / 2}
              rx="23"
              ry={headHeightPct / 2}
              fill="none"
              stroke="rgba(255, 255, 255, 0.55)"
              strokeWidth="0.55"
              strokeDasharray="2.5 2"
            />
          </svg>
        )}

        {comparingOriginal && (
          <div className="pointer-events-none absolute top-2.5 left-2.5 rounded-md bg-amber-500/90 px-2 py-0.5 text-[11px] font-bold text-zinc-950">
            ORIGINAL
          </div>
        )}
      </div>

      {/* Output Dimension Readout */}
      <div className="text-center text-xs text-zinc-400">
        <span className="font-medium text-zinc-200">{preset.name}</span> —{' '}
        {preset.widthMm} × {preset.heightMm} mm ({targetW} × {targetH} px @ {preset.dpi} DPI)
      </div>
    </div>
  );
};
