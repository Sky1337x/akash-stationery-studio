export interface EdgeRefineRequest {
  requestId: number;
  width: number;
  height: number;
  buffer: ArrayBuffer;
  edgeTighten: number; // 0..4 px
  edgeDecontaminate: number; // 0..100
  edgeCrispness: number; // 0..100
}

export interface EdgeRefineResponse {
  requestId: number;
  width: number;
  height: number;
  buffer: ArrayBuffer;
}

self.onmessage = (event: MessageEvent<EdgeRefineRequest>) => {
  const { requestId, width, height, buffer, edgeTighten, edgeDecontaminate, edgeCrispness } =
    event.data;

  const src = new Uint8ClampedArray(buffer);
  const totalPixels = width * height;
  const out = new Uint8ClampedArray(src);

  // 1. Alpha crispness / contrast tightening
  const crispRatio = Math.max(0, Math.min(1, edgeCrispness / 100));
  const lowCut = crispRatio * 0.35;
  const highCut = 1 - crispRatio * 0.15;
  const span = Math.max(0.05, highCut - lowCut);

  const alphaBuf = new Uint8ClampedArray(totalPixels);
  for (let i = 0; i < totalPixels; i++) {
    const aNorm = src[i * 4 + 3] / 255;
    if (crispRatio > 0) {
      const stretched = Math.max(0, Math.min(1, (aNorm - lowCut) / span));
      alphaBuf[i] = Math.round(stretched * 255);
    } else {
      alphaBuf[i] = src[i * 4 + 3];
    }
  }

  // 2. Sub-pixel morphological alpha erosion (edge tightening)
  const erodeAmt = Math.max(0, Math.min(4, edgeTighten));
  const finalAlpha = new Uint8ClampedArray(alphaBuf);

  if (erodeAmt > 0.05) {
    const maxR = Math.ceil(erodeAmt);
    const frac = erodeAmt - Math.floor(erodeAmt);
    const floorR = Math.floor(erodeAmt);

    // Precompute circular kernel offsets for floorR and maxR
    const offsetsMax: Array<{ dx: number; dy: number; dist: number }> = [];
    for (let dy = -maxR; dy <= maxR; dy++) {
      for (let dx = -maxR; dx <= maxR; dx++) {
        if (dx === 0 && dy === 0) continue;
        const dist = Math.hypot(dx, dy);
        if (dist <= maxR + 0.25) {
          offsetsMax.push({ dx, dy, dist });
        }
      }
    }

    for (let y = 0; y < height; y++) {
      const rowOff = y * width;
      for (let x = 0; x < width; x++) {
        const idx = rowOff + x;
        const centerA = alphaBuf[idx];
        // Skip fully transparent pixels or deep interior pixels? Check quickly
        if (centerA === 0) continue;

        let minFloor = centerA;
        let minCeil = centerA;

        for (let k = 0; k < offsetsMax.length; k++) {
          const { dx, dy, dist } = offsetsMax[k];
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
          const na = alphaBuf[ny * width + nx];
          if (dist <= floorR + 0.25 && na < minFloor) minFloor = na;
          if (na < minCeil) minCeil = na;
          if (minCeil === 0 && minFloor === 0) break;
        }

        finalAlpha[idx] =
          floorR === maxR
            ? minFloor
            : Math.round(minFloor * (1 - frac) + minCeil * frac);
      }
    }
  }

  for (let i = 0; i < totalPixels; i++) {
    out[i * 4 + 3] = finalAlpha[i];
  }

  // 3. Edge color decontamination (remove background color spill/halo on fringe pixels)
  const decontam = Math.max(0, Math.min(1, edgeDecontaminate / 100));
  if (decontam > 0.01) {
    const searchRadius = 4;
    for (let y = 0; y < height; y++) {
      const rowOff = y * width;
      for (let x = 0; x < width; x++) {
        const idx = rowOff + x;
        const a = finalAlpha[idx];
        // Only refine semi-transparent or near-edge fringe pixels
        if (a <= 4 || a >= 242) continue;

        let sumR = 0;
        let sumG = 0;
        let sumB = 0;
        let weightSum = 0;

        for (let dy = -searchRadius; dy <= searchRadius; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= height) continue;
          const nRow = ny * width;
          for (let dx = -searchRadius; dx <= searchRadius; dx++) {
            const nx = x + dx;
            if (nx < 0 || nx >= width) continue;
            const nIdx = nRow + nx;
            const na = finalAlpha[nIdx];
            if (na < 235) continue;
            const distSq = dx * dx + dy * dy;
            if (distSq === 0) continue;
            const w = (na / 255) / distSq;
            const p = nIdx * 4;
            sumR += src[p] * w;
            sumG += src[p + 1] * w;
            sumB += src[p + 2] * w;
            weightSum += w;
          }
        }

        if (weightSum > 0) {
          const cleanR = sumR / weightSum;
          const cleanG = sumG / weightSum;
          const cleanB = sumB / weightSum;
          // Stronger replacement as alpha gets lower (closer to outer edge)
          const mix = decontam * (1 - (a / 255) * 0.4);
          const p = idx * 4;
          out[p] = Math.round(src[p] * (1 - mix) + cleanR * mix);
          out[p + 1] = Math.round(src[p + 1] * (1 - mix) + cleanG * mix);
          out[p + 2] = Math.round(src[p + 2] * (1 - mix) + cleanB * mix);
        }
      }
    }
  }

  const response: EdgeRefineResponse = {
    requestId,
    width,
    height,
    buffer: out.buffer,
  };
  (self as unknown as Worker).postMessage(response, [out.buffer]);
};
