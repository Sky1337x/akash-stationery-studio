import React, { useEffect, useRef, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { PsdIcon } from './PsdIcon';
import { PAPER_SIZES } from '../constants/presets';
import type { PassportPreset, PrintSheetConfig } from '../types';
import {
  computePrintLayout,
  exportPrintSheetToPsdBlob,
  loadImage,
  renderPrintSheetToCanvas,
  resolvePaperDimensionsMm,
} from '../utils/imageProcessing';
import { isWindowsDesktopApp, printImageDataUrl } from '../utils/printHelper';

interface PrintSheetViewProps {
  passportDataUrl: string | null;
  preset: PassportPreset;
  config: PrintSheetConfig;
  onChangeConfig: (next: PrintSheetConfig) => void;
}

export const PrintSheetView: React.FC<PrintSheetViewProps> = ({
  passportDataUrl,
  preset,
  config,
}) => {
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [sheetPreviewUrl, setSheetPreviewUrl] = useState<string | null>(null);

  const paper = PAPER_SIZES.find((p) => p.id === config.paperId) || PAPER_SIZES[0];
  const resolved = resolvePaperDimensionsMm(paper, config);
  const layout = computePrintLayout(preset, paper, config);

  useEffect(() => {
    let active = true;
    if (!passportDataUrl) return;
    loadImage(passportDataUrl).then((img) => {
      if (!active || !previewCanvasRef.current) return;
      renderPrintSheetToCanvas(previewCanvasRef.current, img, preset, paper, config);
      setSheetPreviewUrl(previewCanvasRef.current.toDataURL('image/jpeg', 0.95));
    });
    return () => {
      active = false;
    };
  }, [passportDataUrl, preset, paper, config]);

  const handleDownloadSheet = (format: 'image/jpeg' | 'image/png') => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const ext = format === 'image/png' ? 'png' : 'jpg';
    const link = document.createElement('a');
    link.download = `passport-sheet-${paper.id}-${layout.renderedCopies}x.${ext}`;
    link.href = canvas.toDataURL(format, 0.96);
    link.click();
  };

  const handleDownloadPsd = async () => {
    if (!passportDataUrl || layout.renderedCopies === 0) return;
    const img = await loadImage(passportDataUrl);
    const blob = exportPrintSheetToPsdBlob(img, preset, paper, config, 300);
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.download = `passport-sheet-${paper.id}-${layout.renderedCopies}x.psd`;
    link.href = url;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  const handlePrint = async () => {
    const canvas = previewCanvasRef.current;
    if (isWindowsDesktopApp() && canvas && layout.renderedCopies > 0) {
      await printImageDataUrl(
        canvas.toDataURL('image/png'),
        `passport-sheet-${paper.id}`,
        () => window.print()
      );
      return;
    }
    window.print();
  };

  const widthIn = (layout.paperWidthMm / 25.4).toFixed(1).replace(/\.0$/, '');
  const heightIn = (layout.paperHeightMm / 25.4).toFixed(1).replace(/\.0$/, '');

  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-900/90 px-4 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-zinc-300">
            Sheet: <strong className="text-white">{resolved.label}</strong>{' '}
            <span className="text-zinc-500">
              ({widthIn} × {heightIn} in)
            </span>
          </span>
          <span className="text-zinc-400">
            Photos:{' '}
            <strong className="text-indigo-300">
              {layout.renderedCopies} / {layout.maxCopies} max
            </strong>
          </span>
          {layout.mixedOrientation ? (
            <span className="rounded bg-indigo-500/20 px-2 py-0.5 text-[11px] text-indigo-300">
              Smart mixed-orientation fit
            </span>
          ) : layout.rotatedTile ? (
            <span className="rounded bg-indigo-500/20 px-2 py-0.5 text-[11px] text-indigo-300">
              Rotated 90° for max fit
            </span>
          ) : null}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleDownloadSheet('image/jpeg')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 font-medium text-zinc-100 hover:bg-zinc-700"
          >
            <Download className="h-3.5 w-3.5" />
            Save JPG (300 DPI)
          </button>
          <button
            type="button"
            onClick={() => handleDownloadSheet('image/png')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 font-medium text-zinc-100 hover:bg-zinc-700"
          >
            <Download className="h-3.5 w-3.5" />
            Save PNG
          </button>
          <button
            type="button"
            title="Download layered Photoshop file: Background + individual photo layers (300 DPI)"
            disabled={!passportDataUrl || layout.renderedCopies === 0}
            onClick={handleDownloadPsd}
            className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 px-3 py-1.5 font-semibold text-sky-300 hover:bg-sky-500/25 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <PsdIcon className="h-4 w-4 shrink-0" />
            PSD (Individual Layers)
          </button>
          <button
            type="button"
            disabled={!passportDataUrl || layout.renderedCopies === 0}
            title={
              isWindowsDesktopApp()
                ? 'Open legacy Windows Print Pictures dialog with sheet preview'
                : 'Print Sheet'
            }
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 font-semibold text-white hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Printer className="h-3.5 w-3.5" />
            Print Sheet
          </button>
        </div>
      </div>

      {/* Sheet preview */}
      <div className="flex max-h-[64vh] w-full flex-1 items-center justify-center overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900/50 p-4">
        {layout.renderedCopies === 0 ? (
          <div className="text-center text-xs text-amber-300">
            The passport photo size does not fit on this sheet with the current margins. Increase
            sheet dimensions or reduce margin/photo size.
          </div>
        ) : (
          <canvas
            ref={previewCanvasRef}
            className="max-h-full max-w-full rounded bg-white object-contain shadow-2xl"
          />
        )}
      </div>

      {/* Hidden printable image for clean @media print output */}
      {sheetPreviewUrl && (
        <div id="print-sheet-printable" className="hidden">
          <img src={sheetPreviewUrl} alt="Printable Passport Sheet" />
        </div>
      )}
    </div>
  );
};
