import { writePsd } from 'ag-psd';
import type {
  BackgroundSettings,
  CropTransform,
  LightingSettings,
  PaperSize,
  PassportPreset,
  PrintSheetConfig,
} from '../types';

export function mmToPx(mm: number, dpi = 300): number {
  return Math.max(1, Math.round((mm / 25.4) * dpi));
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image.'));
    img.src = src;
  });
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v | 0;
}

/**
 * Applies pixel-level lighting adjustments (exposure, shadows, warmth, brightness, contrast, saturation)
 * and optional sharpen/soften convolution directly on canvas ImageData.
 */
function applyLightingAdjustments(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  lighting: LightingSettings
) {
  const hasToneChanges =
    lighting.brightness !== 0 ||
    lighting.contrast !== 0 ||
    lighting.exposure !== 0 ||
    lighting.shadows !== 0 ||
    lighting.warmth !== 0 ||
    lighting.saturation !== 0;

  const hasSpatialChanges = lighting.sharpness > 0 || lighting.soften > 0;
  if (!hasToneChanges && !hasSpatialChanges) return;

  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;

  // Tone parameters
  const brightnessOffset = lighting.brightness * 1.6;
  const contrastFactor = Math.pow((lighting.contrast + 100) / 100, 2);
  const exposureMult = Math.pow(2, lighting.exposure / 50);
  const shadowLift = lighting.shadows / 100; // -0.5..0.5
  const warmthShift = lighting.warmth * 0.7;
  const satMult = 1 + lighting.saturation / 100;

  if (hasToneChanges) {
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] === 0) continue;

      let r = data[i];
      let g = data[i + 1];
      let b = data[i + 2];

      // Exposure
      if (lighting.exposure !== 0) {
        r *= exposureMult;
        g *= exposureMult;
        b *= exposureMult;
      }

      // Shadow recovery / deepening (affects darker tones more strongly)
      if (lighting.shadows !== 0) {
        const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        const weight = Math.pow(1 - Math.min(1, Math.max(0, lum)), 1.7);
        const delta = shadowLift * 95 * weight;
        r += delta;
        g += delta;
        b += delta;
      }

      // Brightness
      r += brightnessOffset;
      g += brightnessOffset;
      b += brightnessOffset;

      // Contrast around mid-grey 128
      if (lighting.contrast !== 0) {
        r = (r - 128) * contrastFactor + 128;
        g = (g - 128) * contrastFactor + 128;
        b = (b - 128) * contrastFactor + 128;
      }

      // Warmth (red/blue balance)
      if (lighting.warmth !== 0) {
        r += warmthShift;
        g += warmthShift * 0.15;
        b -= warmthShift;
      }

      // Saturation
      if (lighting.saturation !== 0) {
        const gray = 0.299 * r + 0.587 * g + 0.114 * b;
        r = gray + (r - gray) * satMult;
        g = gray + (g - gray) * satMult;
        b = gray + (b - gray) * satMult;
      }

      data[i] = clampByte(r);
      data[i + 1] = clampByte(g);
      data[i + 2] = clampByte(b);
    }
  }

  // Soften (gentle 3x3 box blend) & Sharpen (unsharp mask via 3x3 laplacian)
  if (hasSpatialChanges) {
    const src = new Uint8ClampedArray(data);
    const softenMix = Math.min(0.65, lighting.soften / 140);
    const sharpAmount = (lighting.sharpness / 100) * 0.9;

    for (let y = 1; y < height - 1; y++) {
      const rowOffset = y * width;
      for (let x = 1; x < width - 1; x++) {
        const idx = (rowOffset + x) * 4;
        if (src[idx + 3] === 0) continue;

        for (let c = 0; c < 3; c++) {
          const center = src[idx + c];
          const avg =
            (src[idx - 4 + c] +
              src[idx + 4 + c] +
              src[(rowOffset - width + x) * 4 + c] +
              src[(rowOffset + width + x) * 4 + c] +
              src[(rowOffset - width + x - 1) * 4 + c] +
              src[(rowOffset - width + x + 1) * 4 + c] +
              src[(rowOffset + width + x - 1) * 4 + c] +
              src[(rowOffset + width + x + 1) * 4 + c]) /
            8;

          let val = center;
          if (softenMix > 0) {
            val = val * (1 - softenMix) + avg * softenMix;
          }
          if (sharpAmount > 0) {
            val = val + (center - avg) * sharpAmount;
          }
          data[idx + c] = clampByte(val);
        }
      }
    }
  }

  ctx.putImageData(imageData, 0, 0);
}

/**
 * Renders the passport photo into a target canvas at either preview resolution or full 300 DPI.
 */
export function renderPassportToCanvas(
  canvas: HTMLCanvasElement,
  sourceImg: HTMLImageElement,
  cutoutImg: HTMLImageElement | null,
  preset: PassportPreset,
  crop: CropTransform,
  background: BackgroundSettings,
  lighting: LightingSettings,
  scaleFactor = 1
) {
  const targetW = Math.max(1, Math.round(mmToPx(preset.widthMm, preset.dpi) * scaleFactor));
  const targetH = Math.max(1, Math.round(mmToPx(preset.heightMm, preset.dpi) * scaleFactor));

  canvas.width = targetW;
  canvas.height = targetH;

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;

  ctx.clearRect(0, 0, targetW, targetH);

  const activeImg = background.removed && cutoutImg ? cutoutImg : sourceImg;

  // Draw solid backdrop if background is removed (or behind transparent PNGs)
  if (background.removed) {
    ctx.fillStyle = background.bgColor || '#FFFFFF';
    ctx.fillRect(0, 0, targetW, targetH);
  } else {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetW, targetH);
  }

  // Render transformed subject onto an offscreen canvas first so lighting & edge feathering apply cleanly
  const subjectCanvas = document.createElement('canvas');
  subjectCanvas.width = targetW;
  subjectCanvas.height = targetH;
  const sCtx = subjectCanvas.getContext('2d', { willReadFrequently: true });
  if (!sCtx) return;

  const imgW = activeImg.naturalWidth || activeImg.width;
  const imgH = activeImg.naturalHeight || activeImg.height;

  // Cover-fit base scale so zoom=1 fills the passport frame cleanly
  const baseScale = Math.max(targetW / imgW, targetH / imgH);
  const effectiveScale = baseScale * crop.zoom;

  sCtx.save();
  sCtx.translate(targetW / 2 + crop.offsetX * targetW, targetH / 2 + crop.offsetY * targetH);
  sCtx.rotate((crop.rotation * Math.PI) / 180);
  if (crop.flipH) {
    sCtx.scale(-1, 1);
  }

  if (background.removed && background.edgeFeather > 0) {
    sCtx.filter = `blur(${(background.edgeFeather * 0.28 * scaleFactor).toFixed(2)}px)`;
  }

  sCtx.drawImage(
    activeImg,
    (-imgW * effectiveScale) / 2,
    (-imgH * effectiveScale) / 2,
    imgW * effectiveScale,
    imgH * effectiveScale
  );
  sCtx.restore();

  // Apply lighting to subject (or whole photo if background wasn't removed)
  applyLightingAdjustments(sCtx, targetW, targetH, lighting);

  ctx.drawImage(subjectCanvas, 0, 0);
}

export interface PrintTile {
  xMm: number;
  yMm: number;
  wMm: number;
  hMm: number;
  rotated: boolean;
}

export interface PrintLayoutInfo {
  cols: number;
  rows: number;
  maxCopies: number;
  renderedCopies: number;
  rotatedTile: boolean;
  mixedOrientation: boolean;
  paperWidthMm: number;
  paperHeightMm: number;
  sheetWidthPx: number;
  sheetHeightPx: number;
  tiles: PrintTile[];
}

export function resolvePaperDimensionsMm(
  paper: PaperSize,
  config: PrintSheetConfig
): { widthMm: number; heightMm: number; label: string } {
  let rawW = paper.widthMm;
  let rawH = paper.heightMm;
  let label = paper.name;

  if (config.paperId === 'custom') {
    const mult = config.customUnit === 'in' ? 25.4 : 1;
    rawW = Math.max(25, (config.customWidth || 5) * mult);
    rawH = Math.max(25, (config.customHeight || 7) * mult);
    label = `Custom (${config.customWidth} × ${config.customHeight} ${config.customUnit})`;
  }

  const shortSide = Math.min(rawW, rawH);
  const longSide = Math.max(rawW, rawH);

  if (config.orientation === 'portrait') {
    return { widthMm: shortSide, heightMm: longSide, label };
  }
  if (config.orientation === 'landscape') {
    return { widthMm: longSide, heightMm: shortSide, label };
  }
  return { widthMm: rawW, heightMm: rawH, label };
}

function packSheetOrientation(
  sheetWmm: number,
  sheetHmm: number,
  preset: PassportPreset,
  config: PrintSheetConfig
) {
  const usableW = Math.max(5, sheetWmm - config.marginMm * 2);
  const usableH = Math.max(5, sheetHmm - config.marginMm * 2);
  const gap = Math.max(0, config.gapMm);

  const buildCandidate = (mainRotated: boolean) => {
    const tileW = mainRotated ? preset.heightMm : preset.widthMm;
    const tileH = mainRotated ? preset.widthMm : preset.heightMm;

    const cols = Math.max(0, Math.floor((usableW + gap) / (tileW + gap)));
    const rows = Math.max(0, Math.floor((usableH + gap) / (tileH + gap)));

    const tiles: PrintTile[] = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        tiles.push({
          xMm: c * (tileW + gap),
          yMm: r * (tileH + gap),
          wMm: tileW,
          hMm: tileH,
          rotated: mainRotated,
        });
      }
    }

    let mixedOrientation = false;

    // Optional mixed-orientation packing in leftover strips to squeeze in extra copies (e.g. 10x on 5x7)
    if (config.autoRotateForFit && cols > 0 && rows > 0) {
      const altW = mainRotated ? preset.widthMm : preset.heightMm;
      const altH = mainRotated ? preset.heightMm : preset.widthMm;
      const usedW = cols * tileW + (cols - 1) * gap;
      const usedH = rows * tileH + (rows - 1) * gap;

      // Check bottom strip first
      const remH = usableH - usedH - gap;
      if (remH >= altH - 0.01) {
        const extraCols = Math.floor((usableW + gap) / (altW + gap));
        const extraRows = Math.floor((remH + gap) / (altH + gap));
        if (extraCols > 0 && extraRows > 0) {
          mixedOrientation = true;
          for (let r = 0; r < extraRows; r++) {
            for (let c = 0; c < extraCols; c++) {
              tiles.push({
                xMm: c * (altW + gap),
                yMm: usedH + gap + r * (altH + gap),
                wMm: altW,
                hMm: altH,
                rotated: !mainRotated,
              });
            }
          }
        }
      }

      // Also check right strip (avoiding overlap with bottom strip by limiting height to usedH)
      const remW = usableW - usedW - gap;
      if (remW >= altW - 0.01) {
        const extraCols = Math.floor((remW + gap) / (altW + gap));
        const extraRows = Math.floor((usedH + gap) / (altH + gap));
        if (extraCols > 0 && extraRows > 0) {
          mixedOrientation = true;
          for (let r = 0; r < extraRows; r++) {
            for (let c = 0; c < extraCols; c++) {
              tiles.push({
                xMm: usedW + gap + c * (altW + gap),
                yMm: r * (altH + gap),
                wMm: altW,
                hMm: altH,
                rotated: !mainRotated,
              });
            }
          }
        }
      }
    }

    return { cols, rows, rotatedTile: mainRotated, mixedOrientation, tiles };
  };

  const normal = buildCandidate(false);
  if (!config.autoRotateForFit) return normal;
  const rotated = buildCandidate(true);
  return rotated.tiles.length > normal.tiles.length ? rotated : normal;
}

export function computePrintLayout(
  preset: PassportPreset,
  paper: PaperSize,
  config: PrintSheetConfig
): PrintLayoutInfo {
  const dpi = 300;
  const baseDims = resolvePaperDimensionsMm(paper, config);

  let chosenW = baseDims.widthMm;
  let chosenH = baseDims.heightMm;
  let best = packSheetOrientation(chosenW, chosenH, preset, config);

  if (config.orientation === 'auto' && Math.abs(chosenW - chosenH) > 0.1) {
    const swapped = packSheetOrientation(chosenH, chosenW, preset, config);
    if (swapped.tiles.length > best.tiles.length) {
      chosenW = baseDims.heightMm;
      chosenH = baseDims.widthMm;
      best = swapped;
    }
  }

  const maxCopies = best.tiles.length;
  const renderedCopies =
    config.copies > 0 ? Math.min(config.copies, maxCopies) : maxCopies;

  return {
    cols: best.cols,
    rows: best.rows,
    maxCopies,
    renderedCopies,
    rotatedTile: best.rotatedTile,
    mixedOrientation: best.mixedOrientation,
    paperWidthMm: chosenW,
    paperHeightMm: chosenH,
    sheetWidthPx: mmToPx(chosenW, dpi),
    sheetHeightPx: mmToPx(chosenH, dpi),
    tiles: best.tiles.slice(0, renderedCopies),
  };
}

interface SheetTileBox {
  x: number;
  y: number;
  tileW: number;
  tileH: number;
  rotated: boolean;
}

function resolveSheetTileBoxes(layout: PrintLayoutInfo, dpi: number): SheetTileBox[] {
  if (layout.tiles.length === 0) return [];

  // Center the active tiles' bounding box inside the sheet
  let maxXmm = 0;
  let maxYmm = 0;
  for (const t of layout.tiles) {
    maxXmm = Math.max(maxXmm, t.xMm + t.wMm);
    maxYmm = Math.max(maxYmm, t.yMm + t.hMm);
  }
  const totalGridW = mmToPx(maxXmm, dpi);
  const totalGridH = mmToPx(maxYmm, dpi);
  const startX = Math.round((layout.sheetWidthPx - totalGridW) / 2);
  const startY = Math.round((layout.sheetHeightPx - totalGridH) / 2);

  return layout.tiles.map((tile) => ({
    x: startX + mmToPx(tile.xMm, dpi),
    y: startY + mmToPx(tile.yMm, dpi),
    tileW: mmToPx(tile.wMm, dpi),
    tileH: mmToPx(tile.hMm, dpi),
    rotated: tile.rotated,
  }));
}

function drawSheetTile(
  ctx: CanvasRenderingContext2D,
  passportImg: HTMLImageElement,
  drawX: number,
  drawY: number,
  tileW: number,
  tileH: number,
  rotated: boolean,
  config: PrintSheetConfig,
  dpi: number
): void {
  ctx.save();
  if (rotated) {
    ctx.translate(drawX + tileW / 2, drawY + tileH / 2);
    ctx.rotate(Math.PI / 2);
    ctx.drawImage(passportImg, -tileH / 2, -tileW / 2, tileH, tileW);
  } else {
    ctx.drawImage(passportImg, drawX, drawY, tileW, tileH);
  }
  ctx.restore();

  if (config.showBorder) {
    const borderWidthMm = Math.max(0.05, config.borderWidthMm ?? 0.3);
    const borderPx = Math.max(1, Math.round(mmToPx(borderWidthMm, dpi)));
    const inset = borderPx / 2;
    if (tileW > borderPx && tileH > borderPx) {
      ctx.strokeStyle = config.borderColor || '#D4D4D8';
      ctx.lineWidth = borderPx;
      ctx.strokeRect(drawX + inset, drawY + inset, tileW - borderPx, tileH - borderPx);
    }
  }
}

function drawTileCutMarks(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  tileW: number,
  tileH: number
): void {
  const markLen = 18;
  ctx.strokeStyle = '#52525B';
  ctx.lineWidth = 2;
  ctx.beginPath();
  // Top-left
  ctx.moveTo(x - markLen, y);
  ctx.lineTo(x + 4, y);
  ctx.moveTo(x, y - markLen);
  ctx.lineTo(x, y + 4);
  // Top-right
  ctx.moveTo(x + tileW - 4, y);
  ctx.lineTo(x + tileW + markLen, y);
  ctx.moveTo(x + tileW, y - markLen);
  ctx.lineTo(x + tileW, y + 4);
  // Bottom-left
  ctx.moveTo(x - markLen, y + tileH);
  ctx.lineTo(x + 4, y + tileH);
  ctx.moveTo(x, y + tileH - 4);
  ctx.lineTo(x, y + tileH + markLen);
  // Bottom-right
  ctx.moveTo(x + tileW - 4, y + tileH);
  ctx.lineTo(x + tileW + markLen, y + tileH);
  ctx.moveTo(x + tileW, y + tileH - 4);
  ctx.lineTo(x + tileW, y + tileH + markLen);
  ctx.stroke();
}

export function renderPrintSheetToCanvas(
  canvas: HTMLCanvasElement,
  passportImg: HTMLImageElement,
  preset: PassportPreset,
  paper: PaperSize,
  config: PrintSheetConfig
): PrintLayoutInfo {
  const dpi = 300;
  const layout = computePrintLayout(preset, paper, config);
  canvas.width = layout.sheetWidthPx;
  canvas.height = layout.sheetHeightPx;

  const ctx = canvas.getContext('2d');
  if (!ctx) return layout;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const boxes = resolveSheetTileBoxes(layout, dpi);
  for (const box of boxes) {
    drawSheetTile(ctx, passportImg, box.x, box.y, box.tileW, box.tileH, box.rotated, config, dpi);
    if (config.showCutMarks) {
      drawTileCutMarks(ctx, box.x, box.y, box.tileW, box.tileH);
    }
  }

  return layout;
}

/**
 * Exports a 300 DPI layered Photoshop (.psd) print sheet:
 * white "Background" sheet + one editable layer per passport photo tile (+ optional "Cut Marks" layer).
 */
export function exportPrintSheetToPsdBlob(
  passportImg: HTMLImageElement,
  preset: PassportPreset,
  paper: PaperSize,
  config: PrintSheetConfig,
  dpi = 300
): Blob {
  const layout = computePrintLayout(preset, paper, config);
  const canvasW = layout.sheetWidthPx;
  const canvasH = layout.sheetHeightPx;

  const bgCanvas = document.createElement('canvas');
  bgCanvas.width = canvasW;
  bgCanvas.height = canvasH;
  const bgCtx = bgCanvas.getContext('2d');
  if (bgCtx) {
    bgCtx.fillStyle = '#FFFFFF';
    bgCtx.fillRect(0, 0, canvasW, canvasH);
  }

  const compositeCanvas = document.createElement('canvas');
  compositeCanvas.width = canvasW;
  compositeCanvas.height = canvasH;
  const compCtx = compositeCanvas.getContext('2d');
  if (compCtx) {
    compCtx.drawImage(bgCanvas, 0, 0);
  }

  const children: Array<{ name: string; left?: number; top?: number; canvas: HTMLCanvasElement }> = [
    { name: 'Background', canvas: bgCanvas },
  ];

  const boxes = resolveSheetTileBoxes(layout, dpi);
  boxes.forEach((box, idx) => {
    const tileCanvas = document.createElement('canvas');
    tileCanvas.width = box.tileW;
    tileCanvas.height = box.tileH;
    const tileCtx = tileCanvas.getContext('2d');
    if (tileCtx) {
      drawSheetTile(tileCtx, passportImg, 0, 0, box.tileW, box.tileH, box.rotated, config, dpi);
      compCtx?.drawImage(tileCanvas, box.x, box.y);
      children.push({
        name: `Photo #${idx + 1}`,
        left: box.x,
        top: box.y,
        canvas: tileCanvas,
      });
    }
  });

  if (config.showCutMarks && boxes.length > 0) {
    const cutCanvas = document.createElement('canvas');
    cutCanvas.width = canvasW;
    cutCanvas.height = canvasH;
    const cutCtx = cutCanvas.getContext('2d');
    if (cutCtx) {
      for (const box of boxes) {
        drawTileCutMarks(cutCtx, box.x, box.y, box.tileW, box.tileH);
      }
      compCtx?.drawImage(cutCanvas, 0, 0);
      children.push({ name: 'Cut Marks', canvas: cutCanvas });
    }
  }

  const resUnit: 'Centimeters' | 'Inches' =
    paper.id === 'a4' || (paper.id === 'custom' && config.customUnit === 'mm')
      ? 'Centimeters'
      : 'Inches';

  const arrayBuffer = writePsd(
    {
      width: canvasW,
      height: canvasH,
      canvas: compositeCanvas,
      imageResources: {
        resolutionInfo: {
          horizontalResolution: dpi,
          horizontalResolutionUnit: 'PPI',
          widthUnit: resUnit,
          verticalResolution: dpi,
          verticalResolutionUnit: 'PPI',
          heightUnit: resUnit,
        },
      },
      children,
    },
    {
      trimImageData: true,
      noBackground: true,
      generateThumbnail: true,
    }
  );

  return new Blob([arrayBuffer], { type: 'application/octet-stream' });
}
