import { writePsd } from 'ag-psd';
import type {
  CollageCell,
  CollageConfig,
  CollageDecorationLayer,
  CollageLayoutStyle,
  CollagePinnedFocal,
  CollageSlotRect,
  CollageTextLayer,
  CollageUnit,
} from '../types';
import { mmToPx } from './imageProcessing';

export const COLLAGE_FRAME_PRESETS = [
  { id: '4x6', label: '4 × 6 in', width: 4, height: 6, unit: 'in' as CollageUnit },
  { id: '5x7', label: '5 × 7 in', width: 5, height: 7, unit: 'in' as CollageUnit },
  { id: '8x10', label: '8 × 10 in', width: 8, height: 10, unit: 'in' as CollageUnit },
  { id: '8x12', label: '8 × 12 in', width: 8, height: 12, unit: 'in' as CollageUnit },
  { id: '12x12', label: '12 × 12 in (Square)', width: 12, height: 12, unit: 'in' as CollageUnit },
  { id: '12x18', label: '12 × 18 in (Poster)', width: 12, height: 18, unit: 'in' as CollageUnit },
  { id: 'a4', label: 'A4 (21 × 29.7 cm)', width: 21, height: 29.7, unit: 'cm' as CollageUnit },
  { id: 'custom', label: 'Custom Frame Size', width: 8, height: 10, unit: 'in' as CollageUnit },
];

export function toMm(value: number, unit: CollageUnit): number {
  if (unit === 'in') return value * 25.4;
  if (unit === 'cm') return value * 10;
  return value;
}

export function fromMm(mm: number, unit: CollageUnit): number {
  if (unit === 'in') return Number((mm / 25.4).toFixed(2));
  if (unit === 'cm') return Number((mm / 10).toFixed(2));
  return Number(mm.toFixed(1));
}

interface BspItem {
  index: number;
  aspect: number;
  weight: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function aspectDistortion(slotW: number, slotH: number, targetAspect: number): number {
  if (slotW <= 0 || slotH <= 0) return 999;
  const slotAspect = slotW / slotH;
  const ratioDiff = Math.abs(Math.log(slotAspect / targetAspect));
  // Penalize very extreme skinny cells strongly
  const skinnyPenalty = slotAspect < 0.35 || slotAspect > 2.8 ? 1.5 : 0;
  return ratioDiff + skinnyPenalty;
}

function solveBspPartition(
  x: number,
  y: number,
  w: number,
  h: number,
  items: BspItem[],
  gap: number,
  depth: number
): { slots: CollageSlotRect[]; cost: number } {
  const n = items.length;
  if (n === 1) {
    const item = items[0];
    return {
      slots: [{ index: item.index, xMm: x, yMm: y, wMm: w, hMm: h }],
      cost: aspectDistortion(w, h, item.aspect),
    };
  }

  if (n === 2) {
    const [a, b] = items;
    // Candidate 1: vertical cut (side-by-side)
    const usableW = Math.max(2, w - gap);
    const vRatio = clamp((a.aspect * a.weight) / (a.aspect * a.weight + b.aspect * b.weight), 0.24, 0.76);
    const w0 = usableW * vRatio;
    const w1 = usableW - w0;
    const vCost = aspectDistortion(w0, h, a.aspect) + aspectDistortion(w1, h, b.aspect);

    // Candidate 2: horizontal cut (top-and-bottom)
    const usableH = Math.max(2, h - gap);
    const invA = (1 / a.aspect) * a.weight;
    const invB = (1 / b.aspect) * b.weight;
    const hRatio = clamp(invA / (invA + invB), 0.24, 0.76);
    const h0 = usableH * hRatio;
    const h1 = usableH - h0;
    const hCost = aspectDistortion(w, h0, a.aspect) + aspectDistortion(w, h1, b.aspect);

    if (vCost <= hCost) {
      return {
        slots: [
          { index: a.index, xMm: x, yMm: y, wMm: w0, hMm: h },
          { index: b.index, xMm: x + w0 + gap, yMm: y, wMm: w1, hMm: h },
        ],
        cost: vCost,
      };
    }
    return {
      slots: [
        { index: a.index, xMm: x, yMm: y, wMm: w, hMm: h0 },
        { index: b.index, xMm: x, yMm: y + h0 + gap, wMm: w, hMm: h1 },
      ],
      cost: hCost,
    };
  }

  // Generate split sizes to evaluate
  const splitSizes = new Set<number>();
  splitSizes.add(Math.floor(n / 2));
  if (depth < 3) {
    splitSizes.add(1);
    if (n >= 4) splitSizes.add(Math.max(1, Math.round(n / 3)));
  }

  const directions: Array<'v' | 'h'> =
    depth < 3 ? ['v', 'h'] : w / Math.max(1, h) >= 1 ? ['v', 'h'] : ['h', 'v'];

  let bestResult: { slots: CollageSlotRect[]; cost: number } | null = null;

  for (const kA of splitSizes) {
    if (kA <= 0 || kA >= n) continue;
    const groupA = items.slice(0, kA);
    const groupB = items.slice(kA);
    const weightA = groupA.reduce((s, it) => s + it.weight, 0);
    const weightB = groupB.reduce((s, it) => s + it.weight, 0);

    // Also account for average aspect when kA === 1 so a hero portrait gets portrait width
    let ratioBase = weightA / (weightA + weightB);
    if (kA === 1 && groupA[0].weight > 1.15) {
      ratioBase = clamp(ratioBase * 1.15, 0.25, 0.62);
    }

    const dirLimit = depth < 3 ? directions.length : 1;
    for (let d = 0; d < dirLimit; d++) {
      const dir = directions[d];
      if (dir === 'v') {
        const usableW = Math.max(4, w - gap);
        const wA = usableW * clamp(ratioBase, 0.22, 0.78);
        const wB = usableW - wA;
        const left = solveBspPartition(x, y, wA, h, groupA, gap, depth + 1);
        const right = solveBspPartition(x + wA + gap, y, wB, h, groupB, gap, depth + 1);
        const cost = left.cost + right.cost;
        if (!bestResult || cost < bestResult.cost) {
          bestResult = { slots: [...left.slots, ...right.slots], cost };
        }
      } else {
        const usableH = Math.max(4, h - gap);
        const hA = usableH * clamp(ratioBase, 0.22, 0.78);
        const hB = usableH - hA;
        const top = solveBspPartition(x, y, w, hA, groupA, gap, depth + 1);
        const bottom = solveBspPartition(x, y + hA + gap, w, hB, groupB, gap, depth + 1);
        const cost = top.cost + bottom.cost;
        if (!bestResult || cost < bestResult.cost) {
          bestResult = { slots: [...top.slots, ...bottom.slots], cost };
        }
      }
    }
  }

  return bestResult!;
}

function generateAspectBentoSlots(
  count: number,
  x: number,
  y: number,
  usableW: number,
  usableH: number,
  gap: number,
  photoAspects: number[],
  layoutSeed: number
): CollageSlotRect[] {
  const rng = mulberry32(layoutSeed + 101);
  const items: BspItem[] = Array.from({ length: count }, (_, i) => ({
    index: i,
    aspect: clamp(photoAspects[i] || 1, 0.45, 2.2),
    weight: 1,
  }));

  if (layoutSeed === 0) {
    // Group portraits and landscapes coherently for cleaner sub-splits, keeping a gentle hero bias on item 0 if >= 4
    if (count >= 4) {
      items[0].weight = 1.45;
    }
  } else {
    // Seeded shuffle + mild random focal weight so every click gives a fresh balanced layout
    for (let i = items.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [items[i], items[j]] = [items[j], items[i]];
    }
    if (count >= 4) {
      items[0].weight = 1.4;
      if (count >= 8) items[Math.floor(count / 2)].weight = 1.25;
    }
  }

  const result = solveBspPartition(x, y, usableW, usableH, items, gap, 0);
  // Return slots indexed by original photo index order for predictable #1..#N overlays
  return result.slots.sort((a, b) => a.index - b.index);
}

interface StripRect {
  id: 'top' | 'bottom' | 'left' | 'right';
  x: number;
  y: number;
  w: number;
  h: number;
}

function generatePinnedFocalSlots(
  count: number,
  marginMm: number,
  usableW: number,
  usableH: number,
  gap: number,
  photoAspects: number[],
  pinned: CollagePinnedFocal
): CollageSlotRect[] {
  const focalIdx = clamp(Math.round(pinned.index), 0, count - 1);
  const focalAspect = clamp(photoAspects[focalIdx] || 1, 0.45, 2.2);

  let pw: number;
  let ph: number;

  if (pinned.lockWidthRatio && pinned.lockHeightRatio) {
    // Keep the exact original frame size of the photo being dragged
    pw = clamp(pinned.lockWidthRatio * usableW, 10, usableW * 0.85);
    ph = clamp(pinned.lockHeightRatio * usableH, 10, usableH * 0.85);
  } else {
    // Size focal photo from user's explicit sizeRatio slider
    const targetArea = usableW * usableH * clamp(pinned.sizeRatio || 0.25, 0.05, 0.65);
    pw = Math.sqrt(targetArea * focalAspect);
    ph = targetArea / pw;

    const maxW = usableW * 0.72;
    const maxH = usableH * 0.72;
    const minW = Math.min(usableW * 0.45, Math.max(12, usableW * 0.14));
    const minH = Math.min(usableH * 0.45, Math.max(12, usableH * 0.14));

    if (pw > maxW) {
      pw = maxW;
      ph = pw / focalAspect;
    }
    if (ph > maxH) {
      ph = maxH;
      pw = ph * focalAspect;
    }
    pw = clamp(pw, minW, maxW);
    ph = clamp(ph, minH, maxH);
  }

  // Position centered at (pinned.x, pinned.y)
  let px = clamp(pinned.x * usableW - pw / 2, 0, usableW - pw);
  let py = clamp(pinned.y * usableH - ph / 2, 0, usableH - ph);

  const minStripW = Math.max(8, usableW * 0.06);
  const minStripH = Math.max(8, usableH * 0.06);
  const rightGap = usableW - (px + pw);
  const bottomGap = usableH - (py + ph);

  // Snap near edges cleanly without jumping off an already-anchored opposite edge
  if (px > 0 && px < minStripW + gap && rightGap >= px) {
    px = 0;
  } else if (rightGap > 0 && rightGap < minStripW + gap && px > rightGap) {
    px = usableW - pw;
  }

  if (py > 0 && py < minStripH + gap && bottomGap >= py) {
    py = 0;
  } else if (bottomGap > 0 && bottomGap < minStripH + gap && py > bottomGap) {
    py = usableH - ph;
  }

  // Determine how many strips we can keep given (count - 1) remaining photos
  const othersCount = count - 1;
  const buildStrips = (useVerticalFirst: boolean): StripRect[] => {
    const out: StripRect[] = [];
    if (useVerticalFirst) {
      if (px > 0) out.push({ id: 'left', x: 0, y: 0, w: px - gap, h: usableH });
      if (px + pw < usableW)
        out.push({ id: 'right', x: px + pw + gap, y: 0, w: usableW - (px + pw + gap), h: usableH });
      if (py > 0) out.push({ id: 'top', x: px, y: 0, w: pw, h: py - gap });
      if (py + ph < usableH)
        out.push({ id: 'bottom', x: px, y: py + ph + gap, w: pw, h: usableH - (py + ph + gap) });
    } else {
      if (py > 0) out.push({ id: 'top', x: 0, y: 0, w: usableW, h: py - gap });
      if (py + ph < usableH)
        out.push({ id: 'bottom', x: 0, y: py + ph + gap, w: usableW, h: usableH - (py + ph + gap) });
      if (px > 0) out.push({ id: 'left', x: 0, y: py, w: px - gap, h: ph });
      if (px + pw < usableW)
        out.push({ id: 'right', x: px + pw + gap, y: py, w: usableW - (px + pw + gap), h: ph });
    }
    return out.filter((s) => s.w >= 4 && s.h >= 4);
  };

  const useVerticalFirst = usableW > usableH;
  let strips = buildStrips(useVerticalFirst);

  // If fewer remaining photos than active strips (only possible for <= 4 photos),
  // shift px/py toward the nearest edge instead of stretching pw/ph to max size
  let safety = 0;
  while (strips.length > othersCount && strips.length > 1 && safety < 4) {
    safety++;
    strips.sort((a, b) => a.w * a.h - b.w * b.h);
    const smallest = strips[0];
    if (smallest.id === 'left') {
      px = 0;
    } else if (smallest.id === 'right') {
      px = usableW - pw;
    } else if (smallest.id === 'top') {
      py = 0;
    } else if (smallest.id === 'bottom') {
      py = usableH - ph;
    }
    strips = buildStrips(useVerticalFirst);
  }

  // Only if count === 2 and a single remaining strip wouldn't cover full side, fill perpendicular axis
  if (othersCount === 1 && strips.length === 1) {
    if (strips[0].id === 'left' || strips[0].id === 'right') {
      py = 0;
      ph = usableH;
    } else {
      px = 0;
      pw = usableW;
    }
    strips = buildStrips(useVerticalFirst);
  }

  // Build other items sorted by aspect ratio descending so wide photos match wide strips
  const otherIndices: BspItem[] = [];
  for (let i = 0; i < count; i++) {
    if (i === focalIdx) continue;
    otherIndices.push({
      index: i,
      aspect: clamp(photoAspects[i] || 1, 0.45, 2.2),
      weight: 1,
    });
  }

  const focalSlot: CollageSlotRect = {
    index: focalIdx,
    xMm: marginMm + px,
    yMm: marginMm + py,
    wMm: pw,
    hMm: ph,
  };

  if (strips.length === 0 || otherIndices.length === 0) {
    return [focalSlot];
  }

  // Allocate 1 photo per strip first, then distribute remainder by area per photo
  const stripCounts = strips.map(() => 1);
  let remaining = otherIndices.length - strips.length;
  while (remaining > 0) {
    let bestIdx = 0;
    let bestScore = -1;
    for (let s = 0; s < strips.length; s++) {
      const areaPerItem = (strips[s].w * strips[s].h) / stripCounts[s];
      if (areaPerItem > bestScore) {
        bestScore = areaPerItem;
        bestIdx = s;
      }
    }
    stripCounts[bestIdx]++;
    remaining--;
  }

  // Sort strips by aspect ratio (widest first) and remaining photos by aspect ratio (widest first)
  const stripOrder = strips
    .map((s, idx) => ({ s, idx, aspect: s.w / Math.max(1, s.h) }))
    .sort((a, b) => b.aspect - a.aspect);
  const sortedOthers = [...otherIndices].sort((a, b) => b.aspect - a.aspect);

  const slots: CollageSlotRect[] = [focalSlot];
  let cursor = 0;

  for (const entry of stripOrder) {
    const take = stripCounts[entry.idx];
    const chunk = sortedOthers.slice(cursor, cursor + take);
    cursor += take;
    if (chunk.length === 0) continue;

    const solved = solveBspPartition(
      marginMm + entry.s.x,
      marginMm + entry.s.y,
      entry.s.w,
      entry.s.h,
      chunk,
      gap,
      0
    );
    slots.push(...solved.slots);
  }

  return slots.sort((a, b) => a.index - b.index);
}

/**
 * Generates clean, gap-accurate slot rectangles in millimeters for any photo quantity and frame size.
 */
export function generateCollageSlots(
  quantity: number,
  frameWidthMm: number,
  frameHeightMm: number,
  marginMm: number,
  gapMm: number,
  style: CollageLayoutStyle,
  photoAspects: number[] = [],
  layoutSeed = 0,
  pinnedFocal?: CollagePinnedFocal | null
): CollageSlotRect[] {
  const count = Math.max(1, Math.min(36, Math.round(quantity)));
  const usableW = Math.max(10, frameWidthMm - marginMm * 2);
  const usableH = Math.max(10, frameHeightMm - marginMm * 2);
  const gap = Math.max(0, gapMm);

  if (count === 1) {
    return [{ index: 0, xMm: marginMm, yMm: marginMm, wMm: usableW, hMm: usableH }];
  }

  if (pinnedFocal && pinnedFocal.index >= 0 && pinnedFocal.index < count) {
    return generatePinnedFocalSlots(
      count,
      marginMm,
      usableW,
      usableH,
      gap,
      photoAspects,
      pinnedFocal
    );
  }

  if (style === 'aspect-bento') {
    return generateAspectBentoSlots(
      count,
      marginMm,
      marginMm,
      usableW,
      usableH,
      gap,
      photoAspects,
      layoutSeed
    );
  }

  // Hero-Left: 1 large feature photo on left + (count - 1) stacked/gridded on right
  if (style === 'hero-left' && count >= 2) {
    const heroRatio = count <= 3 ? 0.58 : 0.5;
    const heroW = (usableW - gap) * heroRatio;
    const sideW = usableW - gap - heroW;
    const sideSlots = generateCollageSlots(
      count - 1,
      sideW,
      usableH,
      0,
      gap,
      'smart-rows'
    ).map((s, idx) => ({
      ...s,
      index: idx + 1,
      xMm: marginMm + heroW + gap + s.xMm,
      yMm: marginMm + s.yMm,
    }));

    return [
      { index: 0, xMm: marginMm, yMm: marginMm, wMm: heroW, hMm: usableH },
      ...sideSlots,
    ];
  }

  // Hero-Top: 1 large feature photo on top + (count - 1) arranged along bottom
  if (style === 'hero-top' && count >= 2) {
    const heroRatio = count <= 3 ? 0.58 : 0.52;
    const heroH = (usableH - gap) * heroRatio;
    const bottomH = usableH - gap - heroH;
    const bottomSlots = generateCollageSlots(
      count - 1,
      usableW,
      bottomH,
      0,
      gap,
      'smart-rows'
    ).map((s, idx) => ({
      ...s,
      index: idx + 1,
      xMm: marginMm + s.xMm,
      yMm: marginMm + heroH + gap + s.yMm,
    }));

    return [
      { index: 0, xMm: marginMm, yMm: marginMm, wMm: usableW, hMm: heroH },
      ...bottomSlots,
    ];
  }

  // Choose optimal (cols, rows) where every cell has the exact same width & height
  let bestCols = 1;
  let bestRows = count;
  let bestScore = Number.POSITIVE_INFINITY;

  for (let cols = 1; cols <= count; cols++) {
    const rows = Math.ceil(count / cols);
    const cellW = Math.max(2, (usableW - (cols - 1) * gap) / cols);
    const cellH = Math.max(2, (usableH - (rows - 1) * gap) / rows);
    const emptySlots = cols * rows - count;
    const aspectPenalty = Math.abs(Math.log(cellW / cellH));
    const score = emptySlots * 0.55 + aspectPenalty;
    if (score < bestScore) {
      bestScore = score;
      bestCols = cols;
      bestRows = rows;
    }
  }

  if (style === 'uniform-grid') {
    const cols = bestCols;
    const rows = bestRows;
    const cellW = Math.max(2, (usableW - (cols - 1) * gap) / cols);
    const cellH = Math.max(2, (usableH - (rows - 1) * gap) / rows);
    const slots: CollageSlotRect[] = [];

    for (let i = 0; i < count; i++) {
      const r = Math.floor(i / cols);
      const c = i % cols;
      const itemsInThisRow = r === rows - 1 ? count - r * cols : cols;
      const rowWidth = itemsInThisRow * cellW + (itemsInThisRow - 1) * gap;
      const rowStartX = marginMm + (usableW - rowWidth) / 2;

      slots.push({
        index: i,
        xMm: rowStartX + c * (cellW + gap),
        yMm: marginMm + r * (cellH + gap),
        wMm: cellW,
        hMm: cellH,
      });
    }
    return slots;
  }

  // 'smart-rows': distributes photos across rows so every row fills 100% of frame width
  const rows = bestRows;
  const basePerRow = Math.floor(count / rows);
  const remainder = count % rows;
  const rowCounts: number[] = [];
  for (let r = 0; r < rows; r++) {
    rowCounts.push(basePerRow + (r >= rows - remainder ? 1 : 0));
  }

  const rowH = Math.max(2, (usableH - (rows - 1) * gap) / rows);
  const slots: CollageSlotRect[] = [];
  let idx = 0;

  for (let r = 0; r < rows; r++) {
    const colsInRow = rowCounts[r];
    const cellW = Math.max(2, (usableW - (colsInRow - 1) * gap) / colsInRow);
    const yMm = marginMm + r * (rowH + gap);
    for (let c = 0; c < colsInRow; c++) {
      slots.push({
        index: idx++,
        xMm: marginMm + c * (cellW + gap),
        yMm,
        wMm: cellW,
        hMm: rowH,
      });
    }
  }

  return slots;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  if (radius <= 0) {
    ctx.rect(x, y, w, h);
    return;
  }
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawCollageBackgroundLayer(
  ctx: CanvasRenderingContext2D,
  canvasW: number,
  canvasH: number,
  frameWmm: number,
  loadedImages: Record<string, HTMLImageElement>,
  config: CollageConfig
) {
  ctx.fillStyle = config.bgColor || '#FFFFFF';
  ctx.fillRect(0, 0, canvasW, canvasH);

  const bgImg = config.bgImageSrc ? loadedImages[config.bgImageSrc] : undefined;
  if (!bgImg) return;

  const imgW = bgImg.naturalWidth || bgImg.width;
  const imgH = bgImg.naturalHeight || bgImg.height;
  const blurPx =
    config.bgBlurMm > 0 ? Math.max(0.5, (config.bgBlurMm / frameWmm) * canvasW) : 0;
  const overscan = blurPx * 2.2;
  const targetW = canvasW + overscan * 2;
  const targetH = canvasH + overscan * 2;
  const scale = Math.max(targetW / imgW, targetH / imgH);
  const drawW = imgW * scale;
  const drawH = imgH * scale;
  const drawX = (canvasW - drawW) / 2;
  const drawY = (canvasH - drawH) / 2;

  ctx.save();
  ctx.globalAlpha = clamp(config.bgOpacity ?? 1, 0.05, 1);
  if (blurPx > 0) {
    ctx.filter = `blur(${blurPx.toFixed(1)}px)`;
  }
  ctx.drawImage(bgImg, drawX, drawY, drawW, drawH);
  ctx.restore();
}

function drawCellPhotoContent(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  cell: CollageCell | undefined,
  img: HTMLImageElement | undefined
) {
  const cellAlpha = clamp(cell?.opacity ?? 1, 0.05, 1);
  if (img) {
    const imgW = img.naturalWidth || img.width;
    const imgH = img.naturalHeight || img.height;
    const baseScale = Math.max(w / imgW, h / imgH);
    const effectiveScale = baseScale * (cell?.zoom || 1);

    ctx.globalAlpha = cellAlpha;
    ctx.translate(
      x + w / 2 + (cell?.offsetX || 0) * w,
      y + h / 2 + (cell?.offsetY || 0) * h
    );
    ctx.rotate(((cell?.rotation || 0) * Math.PI) / 180);
    if (cell?.flipH) {
      ctx.scale(-1, 1);
    }

    ctx.drawImage(
      img,
      (-imgW * effectiveScale) / 2,
      (-imgH * effectiveScale) / 2,
      imgW * effectiveScale,
      imgH * effectiveScale
    );
  } else {
    ctx.globalAlpha = cellAlpha;
    ctx.fillStyle = '#E4E4E7';
    ctx.fillRect(x, y, w, h);
  }
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = (hex || '#000000').replace('#', '');
  let r = 0;
  let g = 0;
  let b = 0;
  if (clean.length === 3) {
    r = parseInt(clean[0] + clean[0], 16);
    g = parseInt(clean[1] + clean[1], 16);
    b = parseInt(clean[2] + clean[2], 16);
  } else {
    const n = parseInt(clean.padEnd(6, '0').slice(0, 6), 16);
    r = (n >> 16) & 255;
    g = (n >> 8) & 255;
    b = n & 255;
  }
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

interface CrispSlotStyle {
  radiusPx: number;
  borderPx: number;
  borderColor: string;
  shadowEnabled: boolean;
  shadowColor: string;
  shadowBlurPx: number;
  shadowOffsetPx: number;
  shadowOpacity: number;
  glowEnabled: boolean;
  glowColor: string;
  glowBlurPx: number;
  glowOpacity: number;
}

function resolveCrispSlotStyle(
  config: CollageConfig,
  frameWmm: number,
  canvasW: number,
  dpi: number,
  isHero: boolean
): CrispSlotStyle {
  const radiusPx = mmToPx(config.cornerRadiusMm, dpi);
  const borderPx = config.borderWidthMm > 0 ? Math.max(1, mmToPx(config.borderWidthMm, dpi)) : 0;
  const shadowBlurPx = (config.shadowBlurMm / frameWmm) * canvasW;
  const shadowOffsetPx = (config.shadowOffsetMm / frameWmm) * canvasW;
  const glowBlurPx = ((config.glowBlurMm ?? 8) / frameWmm) * canvasW;

  if (isHero) {
    const heroMode = config.heroStyle || (config.heroCrispFrame ? 'both' : 'off');
    const heroFrameW = config.heroFrameWidthMm ?? 2;
    const showFrame = (heroMode === 'both' || heroMode === 'frame-only') && heroFrameW > 0;
    const showShadow = heroMode === 'both' || heroMode === 'shadow-only';
    return {
      radiusPx: Math.max(radiusPx, 2),
      borderPx: showFrame ? Math.max(2, mmToPx(heroFrameW, dpi)) : 0,
      borderColor: config.heroFrameColor || config.borderColor || '#FFFFFF',
      shadowEnabled: showShadow,
      shadowColor: config.heroShadowColor || config.shadowColor || '#000000',
      shadowBlurPx: Math.max(shadowBlurPx, (5 / frameWmm) * canvasW),
      shadowOffsetPx: Math.max(shadowOffsetPx, (2.5 / frameWmm) * canvasW),
      shadowOpacity: config.shadowOpacity,
      glowEnabled: Boolean(config.glowEnabled),
      glowColor: config.glowColor || '#FFFFFF',
      glowBlurPx,
      glowOpacity: config.glowOpacity ?? 0.75,
    };
  }

  return {
    radiusPx,
    borderPx,
    borderColor: config.borderColor || '#FFFFFF',
    shadowEnabled: config.shadowEnabled,
    shadowColor: config.shadowColor || '#000000',
    shadowBlurPx,
    shadowOffsetPx,
    shadowOpacity: config.shadowOpacity,
    glowEnabled: Boolean(config.glowEnabled),
    glowColor: config.glowColor || '#FFFFFF',
    glowBlurPx,
    glowOpacity: config.glowOpacity ?? 0.75,
  };
}

function drawCrispSlot(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  cell: CollageCell | undefined,
  img: HTMLImageElement | undefined,
  style: CrispSlotStyle
) {
  if (style.glowEnabled && style.glowOpacity > 0) {
    ctx.save();
    ctx.shadowColor = hexToRgba(style.glowColor, style.glowOpacity);
    ctx.shadowBlur = Math.max(2, style.glowBlurPx);
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
    ctx.fillStyle = style.borderPx > 0 ? style.borderColor : '#FFFFFF';
    drawRoundedRectPath(ctx, x, y, w, h, style.radiusPx);
    ctx.fill();
    ctx.fill();
    ctx.restore();
  }

  if (style.shadowEnabled && style.shadowOpacity > 0) {
    ctx.save();
    ctx.shadowColor = hexToRgba(style.shadowColor, style.shadowOpacity);
    ctx.shadowBlur = Math.max(1, style.shadowBlurPx);
    ctx.shadowOffsetX = style.shadowOffsetPx * 0.45;
    ctx.shadowOffsetY = style.shadowOffsetPx;
    ctx.fillStyle = style.borderPx > 0 ? style.borderColor : '#FFFFFF';
    drawRoundedRectPath(ctx, x, y, w, h, style.radiusPx);
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  drawRoundedRectPath(ctx, x, y, w, h, style.radiusPx);
  ctx.clip();
  drawCellPhotoContent(ctx, x, y, w, h, cell, img);
  ctx.restore();

  if (style.borderPx > 0) {
    ctx.save();
    drawRoundedRectPath(ctx, x, y, w, h, style.radiusPx);
    ctx.strokeStyle = style.borderColor;
    ctx.lineWidth = style.borderPx;
    ctx.stroke();
    ctx.restore();
  }
}

function createFeatheredCellCanvas(
  canvasW: number,
  canvasH: number,
  x: number,
  y: number,
  w: number,
  h: number,
  cell: CollageCell | undefined,
  img: HTMLImageElement | undefined,
  overlapPx: number,
  featherPx: number,
  radiusPx: number
): { canvas: HTMLCanvasElement; left: number; top: number } | null {
  const expand = Math.round(overlapPx / 2);
  const bx = Math.max(0, x - expand);
  const by = Math.max(0, y - expand);
  const br = Math.min(canvasW, x + w + expand);
  const bb = Math.min(canvasH, y + h + expand);
  const bw = Math.max(4, br - bx);
  const bh = Math.max(4, bb - by);

  const cellCanvas = document.createElement('canvas');
  cellCanvas.width = bw;
  cellCanvas.height = bh;
  const cCtx = cellCanvas.getContext('2d');
  if (!cCtx) return null;

  cCtx.save();
  drawCellPhotoContent(cCtx, 0, 0, bw, bh, cell, img);
  cCtx.restore();

  const safeFeather = Math.max(1, Math.min(featherPx, bw * 0.22, bh * 0.22));
  const pad = safeFeather * 1.45;
  const innerW = Math.max(2, bw - pad * 2);
  const innerH = Math.max(2, bh - pad * 2);

  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = bw;
  maskCanvas.height = bh;
  const mCtx = maskCanvas.getContext('2d');
  if (mCtx) {
    mCtx.save();
    mCtx.filter = `blur(${safeFeather.toFixed(1)}px)`;
    mCtx.fillStyle = '#000000';
    drawRoundedRectPath(mCtx, pad, pad, innerW, innerH, Math.max(radiusPx, safeFeather * 0.6));
    mCtx.fill();
    mCtx.restore();

    cCtx.save();
    cCtx.globalCompositeOperation = 'destination-in';
    cCtx.drawImage(maskCanvas, 0, 0);
    cCtx.restore();
  }

  return { canvas: cellCanvas, left: bx, top: by };
}

function drawFeatheredSlot(
  ctx: CanvasRenderingContext2D,
  canvasW: number,
  canvasH: number,
  x: number,
  y: number,
  w: number,
  h: number,
  cell: CollageCell | undefined,
  img: HTMLImageElement | undefined,
  overlapPx: number,
  featherPx: number,
  radiusPx: number
) {
  const result = createFeatheredCellCanvas(
    canvasW,
    canvasH,
    x,
    y,
    w,
    h,
    cell,
    img,
    overlapPx,
    featherPx,
    radiusPx
  );
  if (result) {
    ctx.drawImage(result.canvas, result.left, result.top);
  }
}

function drawSoftEdgeVignette(
  ctx: CanvasRenderingContext2D,
  canvasW: number,
  canvasH: number,
  color: string,
  opacity: number
) {
  if (opacity <= 0) return;
  const edgeSize = Math.round(Math.min(canvasW, canvasH) * 0.14);

  const parseHex = (hex: string) => {
    const clean = hex.replace('#', '');
    if (clean.length === 3) {
      return {
        r: parseInt(clean[0] + clean[0], 16),
        g: parseInt(clean[1] + clean[1], 16),
        b: parseInt(clean[2] + clean[2], 16),
      };
    }
    const n = parseInt(clean.padEnd(6, 'f').slice(0, 6), 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  };

  const { r, g, b } = parseHex(color || '#FBCFE8');
  const solid = `rgba(${r}, ${g}, ${b}, ${opacity})`;
  const clear = `rgba(${r}, ${g}, ${b}, 0)`;

  const edges: Array<[number, number, number, number, number, number, number, number]> = [
    [0, 0, 0, edgeSize, 0, 0, canvasW, edgeSize], // top
    [0, canvasH, 0, canvasH - edgeSize, 0, canvasH - edgeSize, canvasW, edgeSize], // bottom
    [0, 0, edgeSize, 0, 0, 0, edgeSize, canvasH], // left
    [canvasW, 0, canvasW - edgeSize, 0, canvasW - edgeSize, 0, edgeSize, canvasH], // right
  ];

  for (const [gx0, gy0, gx1, gy1, rx, ry, rw, rh] of edges) {
    const grad = ctx.createLinearGradient(gx0, gy0, gx1, gy1);
    grad.addColorStop(0, solid);
    grad.addColorStop(1, clear);
    ctx.fillStyle = grad;
    ctx.fillRect(rx, ry, rw, rh);
  }
}

function drawCollageForegroundLayer(
  ctx: CanvasRenderingContext2D,
  canvasW: number,
  canvasH: number,
  frameWmm: number,
  frameHmm: number,
  slots: CollageSlotRect[],
  cells: CollageCell[],
  loadedImages: Record<string, HTMLImageElement>,
  config: CollageConfig,
  dpi: number
) {
  const radiusPx = mmToPx(config.cornerRadiusMm, dpi);
  const softMode = Boolean(config.softEdges);
  const overlapPx = softMode ? ((config.overlapMm ?? 12) / frameWmm) * canvasW : 0;
  const featherPx = softMode ? ((config.featherMm ?? 10) / frameWmm) * canvasW : 0;
  const heroMode = config.heroStyle || (config.heroCrispFrame ? 'both' : 'off');
  const activeHeroIdx =
    softMode && heroMode !== 'off'
      ? (config.heroIndex ?? (config.pinnedFocal ? config.pinnedFocal.index : -1))
      : -1;
  const topSlotIdx =
    activeHeroIdx >= 0
      ? activeHeroIdx
      : config.layoutLocked && config.lockedTopIndex != null && config.lockedTopIndex >= 0
        ? config.lockedTopIndex
        : config.pinnedFocal
          ? config.pinnedFocal.index
          : -1;

  // Draw hero/pinned slot last so it sits cleanly on top of neighbors
  const orderedSlots =
    topSlotIdx >= 0
      ? [
          ...slots.filter((s) => s.index !== topSlotIdx),
          ...slots.filter((s) => s.index === topSlotIdx),
        ]
      : slots;

  for (const slot of orderedSlots) {
    const cell = cells[slot.index];
    const img = cell?.imageSrc ? loadedImages[cell.imageSrc] : undefined;
    const x = Math.round((slot.xMm / frameWmm) * canvasW);
    const y = Math.round((slot.yMm / frameHmm) * canvasH);
    const w = Math.round((slot.wMm / frameWmm) * canvasW);
    const h = Math.round((slot.hMm / frameHmm) * canvasH);

    const isFramedHero = softMode && heroMode !== 'off' && slot.index === activeHeroIdx;

    if (isFramedHero) {
      if ((config.vignetteOpacity ?? 0) > 0) {
        drawSoftEdgeVignette(
          ctx,
          canvasW,
          canvasH,
          config.vignetteColor || '#FBCFE8',
          config.vignetteOpacity ?? 0
        );
      }
      const heroStyle = resolveCrispSlotStyle(config, frameWmm, canvasW, dpi, true);
      drawCrispSlot(ctx, x, y, w, h, cell, img, heroStyle);
      continue;
    }

    if (softMode) {
      drawFeatheredSlot(
        ctx,
        canvasW,
        canvasH,
        x,
        y,
        w,
        h,
        cell,
        img,
        overlapPx,
        featherPx,
        radiusPx
      );
    } else {
      const cardStyle = resolveCrispSlotStyle(config, frameWmm, canvasW, dpi, false);
      drawCrispSlot(ctx, x, y, w, h, cell, img, cardStyle);
    }
  }

  // If no framed hero is drawn on top, apply edge vignette on top of soft photos
  if (softMode && activeHeroIdx < 0 && (config.vignetteOpacity ?? 0) > 0) {
    drawSoftEdgeVignette(
      ctx,
      canvasW,
      canvasH,
      config.vignetteColor || '#FBCFE8',
      config.vignetteOpacity ?? 0
    );
  }
}

export const CURATED_STUDIO_FONTS: Array<{ group: string; fonts: string[] }> = [
  {
    group: 'Script & Wedding',
    fonts: [
      'Segoe Script',
      'Brush Script MT',
      'Gabriola',
      'Lucida Handwriting',
      'Monotype Corsiva',
      'Mistral',
      'Ink Free',
    ],
  },
  {
    group: 'Classic Serif',
    fonts: [
      'Georgia',
      'Palatino Linotype',
      'Garamond',
      'Times New Roman',
      'Constantia',
      'Cambria',
    ],
  },
  {
    group: 'Modern Sans',
    fonts: [
      'Segoe UI',
      'Century Gothic',
      'Trebuchet MS',
      'Calibri',
      'Arial',
      'Verdana',
      'Impact',
    ],
  },
  {
    group: 'Display & Mono',
    fonts: ['Copperplate Gothic Bold', 'Agency FB', 'Comic Sans MS', 'Consolas', 'Courier New'],
  },
];

let measureCanvasCache: HTMLCanvasElement | null = null;

function getMeasureCtx(): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null;
  if (!measureCanvasCache) measureCanvasCache = document.createElement('canvas');
  return measureCanvasCache.getContext('2d');
}

function buildCanvasFont(layer: CollageTextLayer, fontPx: number): string {
  const style = layer.italic ? 'italic' : 'normal';
  const weight = layer.bold ? '700' : '400';
  const escapedFamily = layer.fontFamily.includes(' ')
    ? `"${layer.fontFamily.replace(/"/g, '')}"`
    : layer.fontFamily;
  return `${style} ${weight} ${Math.max(1, fontPx)}px ${escapedFamily}, sans-serif`;
}

function applyLetterSpacing(
  ctx: CanvasRenderingContext2D,
  spacingPx: number
) {
  if ('letterSpacing' in ctx) {
    (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing =
      `${spacingPx.toFixed(2)}px`;
  }
}

export function measureTextLayerPx(
  ctx: CanvasRenderingContext2D,
  layer: CollageTextLayer,
  dpi: number
): { width: number; height: number; lineHeight: number; lines: string[]; fontPx: number; padPx: number } {
  const fontPx = Math.max(4, mmToPx(layer.fontSizeMm, dpi));
  const lineHeight = fontPx * 1.24;
  const lines = (layer.text || ' ').split('\n');
  const padPx = layer.bgOpacity > 0 ? mmToPx(layer.bgPaddingMm, dpi) : 0;

  ctx.save();
  ctx.font = buildCanvasFont(layer, fontPx);
  applyLetterSpacing(ctx, layer.letterSpacing * fontPx);
  let maxW = fontPx * 0.6;
  for (const line of lines) {
    const m = ctx.measureText(line || ' ');
    if (m.width > maxW) maxW = m.width;
  }
  ctx.restore();

  return {
    width: maxW + padPx * 2,
    height: lines.length * lineHeight + padPx * 2,
    lineHeight,
    lines,
    fontPx,
    padPx,
  };
}

export function getTextLayerNormalizedSize(
  layer: CollageTextLayer,
  frameWmm: number,
  frameHmm: number
): { w: number; h: number } {
  const ctx = getMeasureCtx();
  const refDpi = 96;
  if (!ctx) {
    const lines = (layer.text || ' ').split('\n');
    const approxH = (lines.length * layer.fontSizeMm * 1.25 + (layer.bgOpacity > 0 ? layer.bgPaddingMm * 2 : 0)) / Math.max(10, frameHmm);
    const maxLen = Math.max(3, ...lines.map((l) => l.length));
    const approxW = (maxLen * layer.fontSizeMm * 0.62 + (layer.bgOpacity > 0 ? layer.bgPaddingMm * 2 : 0)) / Math.max(10, frameWmm);
    return { w: Math.min(0.95, Math.max(0.06, approxW)), h: Math.min(0.9, Math.max(0.04, approxH)) };
  }
  const metrics = measureTextLayerPx(ctx, layer, refDpi);
  const framePxW = Math.max(1, mmToPx(frameWmm, refDpi));
  const framePxH = Math.max(1, mmToPx(frameHmm, refDpi));
  return {
    w: Math.max(0.06, metrics.width / framePxW),
    h: Math.max(0.04, metrics.height / framePxH),
  };
}

export function drawCollageTextLayer(
  ctx: CanvasRenderingContext2D,
  layer: CollageTextLayer,
  canvasW: number,
  canvasH: number,
  dpi: number
) {
  if (!layer.text || !layer.text.trim()) return;
  const { width, height, lineHeight, lines, fontPx, padPx } = measureTextLayerPx(ctx, layer, dpi);
  const cx = layer.x * canvasW;
  const cy = layer.y * canvasH;
  const strokePx = layer.strokeWidthMm > 0 ? mmToPx(layer.strokeWidthMm, dpi) : 0;

  ctx.save();
  ctx.globalAlpha = Math.max(0.05, Math.min(1, layer.opacity ?? 1));
  ctx.translate(cx, cy);
  if (layer.rotation) {
    ctx.rotate((layer.rotation * Math.PI) / 180);
  }

  // Optional rounded background pill
  if (layer.bgOpacity > 0) {
    const r = Math.min(height * 0.35, Math.max(4, mmToPx(2.5, dpi)));
    const bx = -width / 2;
    const by = -height / 2;
    ctx.save();
    ctx.globalAlpha *= Math.max(0, Math.min(1, layer.bgOpacity));
    ctx.fillStyle = layer.bgColor || '#000000';
    ctx.beginPath();
    ctx.roundRect(bx, by, width, height, r);
    ctx.fill();
    ctx.restore();
  }

  ctx.font = buildCanvasFont(layer, fontPx);
  applyLetterSpacing(ctx, layer.letterSpacing * fontPx);
  ctx.textBaseline = 'middle';
  ctx.textAlign = layer.align || 'center';

  const textAnchorX =
    layer.align === 'left'
      ? -width / 2 + padPx
      : layer.align === 'right'
        ? width / 2 - padPx
        : 0;
  const totalTextH = lines.length * lineHeight;
  const startY = -totalTextH / 2 + lineHeight / 2;

  if (layer.shadowEnabled && layer.shadowBlurMm > 0) {
    ctx.shadowColor = layer.shadowColor || 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = mmToPx(layer.shadowBlurMm, dpi);
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = Math.max(1, mmToPx(layer.shadowBlurMm * 0.2, dpi));
  }

  // Draw stroke outline behind fill so glyph stays crisp
  if (strokePx > 0) {
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;
    ctx.strokeStyle = layer.strokeColor || '#000000';
    ctx.lineWidth = strokePx * 2;
    for (let i = 0; i < lines.length; i++) {
      ctx.strokeText(lines[i], textAnchorX, startY + i * lineHeight);
    }
    // Disable shadow on fill when stroke already cast it
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
  }

  ctx.fillStyle = layer.color || '#FFFFFF';
  for (let i = 0; i < lines.length; i++) {
    ctx.fillText(lines[i], textAnchorX, startY + i * lineHeight);
  }

  ctx.restore();
}

export function drawCollageDecorationLayer(
  ctx: CanvasRenderingContext2D,
  deco: CollageDecorationLayer,
  loadedImages: Record<string, HTMLImageElement>,
  canvasW: number,
  canvasH: number,
  dpi: number
) {
  const cx = deco.x * canvasW;
  const cy = deco.y * canvasH;
  const sizePx = Math.max(8, mmToPx(deco.sizeMm, dpi));

  ctx.save();
  ctx.globalAlpha = Math.max(0.05, Math.min(1, deco.opacity ?? 1));
  ctx.translate(cx, cy);
  if (deco.rotation) ctx.rotate((deco.rotation * Math.PI) / 180);
  if (deco.flipH) ctx.scale(-1, 1);

  if (deco.shadowEnabled && deco.shadowBlurMm > 0) {
    ctx.shadowColor = deco.shadowColor || 'rgba(0,0,0,0.5)';
    ctx.shadowBlur = mmToPx(deco.shadowBlurMm, dpi);
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = Math.max(1, mmToPx(deco.shadowBlurMm * 0.2, dpi));
  }

  if (deco.kind === 'emoji') {
    ctx.font = `${sizePx}px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(deco.content, 0, 0);
  } else {
    const img = loadedImages[deco.content];
    if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
      const aspect = img.naturalWidth / img.naturalHeight;
      let drawW = sizePx;
      let drawH = sizePx;
      if (aspect >= 1) {
        drawH = sizePx / aspect;
      } else {
        drawW = sizePx * aspect;
      }
      ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
    }
  }

  ctx.restore();
}

export function getDecorationNormalizedSize(
  deco: CollageDecorationLayer,
  loadedImages: Record<string, HTMLImageElement>,
  frameWmm: number,
  frameHmm: number
): { w: number; h: number } {
  let wMm = deco.sizeMm;
  let hMm = deco.sizeMm;
  if (deco.kind !== 'emoji') {
    const img = loadedImages[deco.content];
    if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
      const aspect = img.naturalWidth / img.naturalHeight;
      if (aspect >= 1) hMm = deco.sizeMm / aspect;
      else wMm = deco.sizeMm * aspect;
    }
  }
  return {
    w: Math.max(0.05, wMm / Math.max(10, frameWmm)),
    h: Math.max(0.05, hMm / Math.max(10, frameHmm)),
  };
}

export function renderCollageToCanvas(
  canvas: HTMLCanvasElement,
  slots: CollageSlotRect[],
  cells: CollageCell[],
  loadedImages: Record<string, HTMLImageElement>,
  config: CollageConfig,
  dpi = 300,
  textLayers: CollageTextLayer[] = [],
  decorations: CollageDecorationLayer[] = []
) {
  const frameWmm = toMm(config.frameWidth, config.unit);
  const frameHmm = toMm(config.frameHeight, config.unit);

  const canvasW = mmToPx(frameWmm, dpi);
  const canvasH = mmToPx(frameHmm, dpi);
  canvas.width = canvasW;
  canvas.height = canvasH;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  drawCollageBackgroundLayer(ctx, canvasW, canvasH, frameWmm, loadedImages, config);
  drawCollageForegroundLayer(
    ctx,
    canvasW,
    canvasH,
    frameWmm,
    frameHmm,
    slots,
    cells,
    loadedImages,
    config,
    dpi
  );

  for (const deco of decorations) {
    drawCollageDecorationLayer(ctx, deco, loadedImages, canvasW, canvasH, dpi);
  }

  for (const layer of textLayers) {
    drawCollageTextLayer(ctx, layer, canvasW, canvasH, dpi);
  }
}

/**
 * Exports a Photoshop (.psd) file at 300 DPI with individual layers:
 * "Background" + each individual photo on its own editable layer (+ optional "Edge Vignette" + decorations + text layers).
 */
export function exportCollageToPsdBlob(
  slots: CollageSlotRect[],
  cells: CollageCell[],
  loadedImages: Record<string, HTMLImageElement>,
  config: CollageConfig,
  dpi = 300,
  individualLayers = true,
  textLayers: CollageTextLayer[] = [],
  decorations: CollageDecorationLayer[] = []
): Blob {
  const frameWmm = toMm(config.frameWidth, config.unit);
  const frameHmm = toMm(config.frameHeight, config.unit);
  const canvasW = mmToPx(frameWmm, dpi);
  const canvasH = mmToPx(frameHmm, dpi);

  const bgCanvas = document.createElement('canvas');
  bgCanvas.width = canvasW;
  bgCanvas.height = canvasH;
  const bgCtx = bgCanvas.getContext('2d');
  if (bgCtx) {
    drawCollageBackgroundLayer(bgCtx, canvasW, canvasH, frameWmm, loadedImages, config);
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

  if (!individualLayers) {
    const fgCanvas = document.createElement('canvas');
    fgCanvas.width = canvasW;
    fgCanvas.height = canvasH;
    const fgCtx = fgCanvas.getContext('2d');
    if (fgCtx) {
      drawCollageForegroundLayer(
        fgCtx,
        canvasW,
        canvasH,
        frameWmm,
        frameHmm,
        slots,
        cells,
        loadedImages,
        config,
        dpi
      );
      compCtx?.drawImage(fgCanvas, 0, 0);
    }
    children.push({ name: 'Collage Photos', canvas: fgCanvas });
  } else {
    const radiusPx = mmToPx(config.cornerRadiusMm, dpi);
    const borderPx =
      config.borderWidthMm > 0 ? Math.max(1, mmToPx(config.borderWidthMm, dpi)) : 0;
    const shadowBlurPx = (config.shadowBlurMm / frameWmm) * canvasW;
    const shadowOffsetPx = (config.shadowOffsetMm / frameWmm) * canvasW;
    const softMode = Boolean(config.softEdges);
    const overlapPx = softMode ? ((config.overlapMm ?? 12) / frameWmm) * canvasW : 0;
    const featherPx = softMode ? ((config.featherMm ?? 10) / frameWmm) * canvasW : 0;
    const heroMode = config.heroStyle || (config.heroCrispFrame ? 'both' : 'off');
    const activeHeroIdx =
      softMode && heroMode !== 'off'
        ? (config.heroIndex ?? (config.pinnedFocal ? config.pinnedFocal.index : -1))
        : -1;
    const topSlotIdx =
      activeHeroIdx >= 0
        ? activeHeroIdx
        : config.layoutLocked && config.lockedTopIndex != null && config.lockedTopIndex >= 0
          ? config.lockedTopIndex
          : config.pinnedFocal
            ? config.pinnedFocal.index
            : -1;

    const orderedSlots =
      topSlotIdx >= 0
        ? [
            ...slots.filter((s) => s.index !== topSlotIdx),
            ...slots.filter((s) => s.index === topSlotIdx),
          ]
        : slots;

    const addVignetteLayer = () => {
      if ((config.vignetteOpacity ?? 0) <= 0) return;
      const vCanvas = document.createElement('canvas');
      vCanvas.width = canvasW;
      vCanvas.height = canvasH;
      const vCtx = vCanvas.getContext('2d');
      if (vCtx) {
        drawSoftEdgeVignette(
          vCtx,
          canvasW,
          canvasH,
          config.vignetteColor || '#FBCFE8',
          config.vignetteOpacity ?? 0
        );
        compCtx?.drawImage(vCanvas, 0, 0);
        children.push({ name: 'Edge Vignette', canvas: vCanvas });
      }
    };

    for (const slot of orderedSlots) {
      const cell = cells[slot.index];
      const img = cell?.imageSrc ? loadedImages[cell.imageSrc] : undefined;
      const x = Math.round((slot.xMm / frameWmm) * canvasW);
      const y = Math.round((slot.yMm / frameHmm) * canvasH);
      const w = Math.round((slot.wMm / frameWmm) * canvasW);
      const h = Math.round((slot.hMm / frameHmm) * canvasH);

      const isFramedHero = softMode && heroMode !== 'off' && slot.index === activeHeroIdx;

      if (isFramedHero) {
        addVignetteLayer();
        const heroStyle = resolveCrispSlotStyle(config, frameWmm, canvasW, dpi, true);
        const effectExtent = Math.max(
          heroStyle.shadowBlurPx * 1.6 + heroStyle.shadowOffsetPx,
          heroStyle.glowEnabled ? heroStyle.glowBlurPx * 1.7 : 0
        );
        const pad = Math.ceil(heroStyle.borderPx + effectExtent);
        const lx = Math.max(0, x - pad);
        const ly = Math.max(0, y - pad);
        const lr = Math.min(canvasW, x + w + pad);
        const lb = Math.min(canvasH, y + h + pad);
        const lw = Math.max(4, lr - lx);
        const lh = Math.max(4, lb - ly);

        const heroCanvas = document.createElement('canvas');
        heroCanvas.width = lw;
        heroCanvas.height = lh;
        const hCtx = heroCanvas.getContext('2d');
        if (hCtx) {
          drawCrispSlot(hCtx, x - lx, y - ly, w, h, cell, img, heroStyle);
          compCtx?.drawImage(heroCanvas, lx, ly);
          children.push({
            name: `Hero - Photo #${slot.index + 1}`,
            left: lx,
            top: ly,
            canvas: heroCanvas,
          });
        }
        continue;
      }

      if (softMode) {
        const res = createFeatheredCellCanvas(
          canvasW,
          canvasH,
          x,
          y,
          w,
          h,
          cell,
          img,
          overlapPx,
          featherPx,
          radiusPx
        );
        if (res) {
          compCtx?.drawImage(res.canvas, res.left, res.top);
          children.push({
            name: `Photo #${slot.index + 1}`,
            left: res.left,
            top: res.top,
            canvas: res.canvas,
          });
        }
      } else {
        const cardStyle = resolveCrispSlotStyle(config, frameWmm, canvasW, dpi, false);
        const effectExtent = Math.max(
          cardStyle.shadowEnabled ? cardStyle.shadowBlurPx * 1.6 + cardStyle.shadowOffsetPx : 0,
          cardStyle.glowEnabled ? cardStyle.glowBlurPx * 1.7 : 0
        );
        const pad = Math.ceil(cardStyle.borderPx + effectExtent);
        const lx = Math.max(0, x - pad);
        const ly = Math.max(0, y - pad);
        const lr = Math.min(canvasW, x + w + pad);
        const lb = Math.min(canvasH, y + h + pad);
        const lw = Math.max(4, lr - lx);
        const lh = Math.max(4, lb - ly);

        const cellCanvas = document.createElement('canvas');
        cellCanvas.width = lw;
        cellCanvas.height = lh;
        const cCtx = cellCanvas.getContext('2d');
        if (cCtx) {
          drawCrispSlot(cCtx, x - lx, y - ly, w, h, cell, img, cardStyle);
          compCtx?.drawImage(cellCanvas, lx, ly);
          children.push({
            name: `Photo #${slot.index + 1}`,
            left: lx,
            top: ly,
            canvas: cellCanvas,
          });
        }
      }
    }

    if (softMode && activeHeroIdx < 0) {
      addVignetteLayer();
    }

    for (let di = 0; di < decorations.length; di++) {
      const deco = decorations[di];
      const dCanvas = document.createElement('canvas');
      dCanvas.width = canvasW;
      dCanvas.height = canvasH;
      const dCtx = dCanvas.getContext('2d');
      if (dCtx) {
        drawCollageDecorationLayer(dCtx, deco, loadedImages, canvasW, canvasH, dpi);
        compCtx?.drawImage(dCanvas, 0, 0);
        children.push({
          name: `Decor: ${deco.name || di + 1}`,
          canvas: dCanvas,
        });
      }
    }

    for (let ti = 0; ti < textLayers.length; ti++) {
      const tLayer = textLayers[ti];
      if (!tLayer.text || !tLayer.text.trim()) continue;
      const tCanvas = document.createElement('canvas');
      tCanvas.width = canvasW;
      tCanvas.height = canvasH;
      const tCtx = tCanvas.getContext('2d');
      if (tCtx) {
        drawCollageTextLayer(tCtx, tLayer, canvasW, canvasH, dpi);
        compCtx?.drawImage(tCanvas, 0, 0);
        const labelSnippet = tLayer.text.replace(/\s+/g, ' ').trim().slice(0, 20);
        children.push({
          name: `Text: ${labelSnippet || ti + 1}`,
          canvas: tCanvas,
        });
      }
    }
  }

  const arrayBuffer = writePsd(
    {
      width: canvasW,
      height: canvasH,
      canvas: compositeCanvas,
      imageResources: {
        resolutionInfo: {
          horizontalResolution: dpi,
          horizontalResolutionUnit: 'PPI',
          widthUnit: config.unit === 'in' ? 'Inches' : 'Centimeters',
          verticalResolution: dpi,
          verticalResolutionUnit: 'PPI',
          heightUnit: config.unit === 'in' ? 'Inches' : 'Centimeters',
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
