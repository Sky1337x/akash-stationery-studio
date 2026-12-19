import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Crop,
  Download,
  Eraser,
  FlipHorizontal,
  Grid2x2,
  KeyRound,
  Layers,
  Loader2,
  Printer,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Sliders,
  Sparkles,
  Sun,
  Undo2,
  Upload,
  Wand2,
} from 'lucide-react';
import { removeBackground } from '@imgly/background-removal';
import {
  BACKDROP_SWATCHES,
  DEFAULT_BACKGROUND,
  DEFAULT_CROP,
  DEFAULT_LIGHTING,
  GEMINI_MODELS,
  GEMINI_QUICK_ACTIONS,
  LIGHTING_PRESETS,
  PAPER_SIZES,
  PASSPORT_PRESETS,
} from './constants/presets';
import type {
  AppMode,
  AppUpdateStatusPayload,
  BackgroundSettings,
  BgRemovalModel,
  CropTransform,
  EditorTab,
  HistorySnapshot,
  LightingSettings,
  PassportPreset,
  PrintSheetConfig,
} from './types';
import type { EdgeRefineResponse } from './workers/edgeRefine.worker';
import { loadImage, mmToPx, renderPassportToCanvas } from './utils/imageProcessing';
import { isWindowsDesktopApp, printImageDataUrl } from './utils/printHelper';
import { ApiKeyModal } from './components/ApiKeyModal';
import { CollageMaker } from './components/CollageMaker';
import { PassportCanvas } from './components/PassportCanvas';
import { PrintSheetView } from './components/PrintSheetView';
import { WebcamModal } from './components/WebcamModal';

const STORAGE_KEY_API = 'passport_studio_gemini_key';
const STORAGE_KEY_MODEL = 'passport_studio_gemini_model';
const STORAGE_KEY_PASSPORT_PREFS = 'akash_studio_passport_prefs_v1';

function loadSavedPassportPrefs() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_PASSPORT_PREFS);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

const SliderControl: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (v: number) => void;
}> = ({ label, value, min, max, step = 1, unit = '', onChange }) => (
  <div className="space-y-1">
    <div className="flex items-center justify-between text-xs">
      <span className="text-zinc-300">{label}</span>
      <span className="font-mono text-[11px] text-zinc-400">
        {value > 0 && min < 0 ? `+${value}` : value}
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

export function App() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Image sources
  const [originalSrc, setOriginalSrc] = useState<string | null>(null);
  const [rawCutoutSrc, setRawCutoutSrc] = useState<string | null>(null);
  const [cutoutSrc, setCutoutSrc] = useState<string | null>(null);
  const [sourceImg, setSourceImg] = useState<HTMLImageElement | null>(null);
  const [cutoutImg, setCutoutImg] = useState<HTMLImageElement | null>(null);

  const refineWorkerRef = useRef<Worker | null>(null);
  const refineReqIdRef = useRef<number>(0);
  const rawPixelsCacheRef = useRef<{
    src: string;
    width: number;
    height: number;
    data: Uint8ClampedArray;
  } | null>(null);
  const refinedBlobUrlRef = useRef<string | null>(null);

  const savedPrefs = useMemo(() => loadSavedPassportPrefs(), []);

  // Editor state
  const [appMode, setAppMode] = useState<AppMode>('passport');
  const [activeTab, setActiveTab] = useState<EditorTab>('crop');
  const [presetId, setPresetId] = useState<string>(
    savedPrefs?.presetId || PASSPORT_PRESETS[0].id
  );
  const [customMm, setCustomMm] = useState<{ w: number; h: number }>(
    savedPrefs?.customMm || { w: 35, h: 45 }
  );
  const [crop, setCrop] = useState<CropTransform>(DEFAULT_CROP);
  const [background, setBackground] = useState<BackgroundSettings>(DEFAULT_BACKGROUND);
  const [lighting, setLighting] = useState<LightingSettings>(DEFAULT_LIGHTING);
  const [showGuides, setShowGuides] = useState<boolean>(
    typeof savedPrefs?.showGuides === 'boolean' ? savedPrefs.showGuides : true
  );
  const [history, setHistory] = useState<HistorySnapshot[]>([]);

  // Print sheet state
  const [printConfig, setPrintConfig] = useState<PrintSheetConfig>({
    paperId: '5x7',
    customWidth: 5,
    customHeight: 7,
    customUnit: 'in',
    orientation: 'auto',
    copies: 10,
    gapMm: 1,
    marginMm: 1,
    showCutMarks: true,
    showBorder: false,
    borderWidthMm: 0.3,
    borderColor: '#D4D4D8',
    autoRotateForFit: true,
    ...(savedPrefs?.printConfig || {}),
  });

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY_PASSPORT_PREFS,
        JSON.stringify({ presetId, customMm, showGuides, printConfig })
      );
    } catch {
      // Ignore storage errors
    }
  }, [presetId, customMm, showGuides, printConfig]);

  // Modals & async statuses
  const [isWebcamOpen, setIsWebcamOpen] = useState(false);
  const [isApiModalOpen, setIsApiModalOpen] = useState(false);
  const [bgProgress, setBgProgress] = useState<string | null>(null);
  const [geminiPrompt, setGeminiPrompt] = useState('');
  const [geminiLoading, setGeminiLoading] = useState(false);
  const [geminiNote, setGeminiNote] = useState<string | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [hasServerKey, setHasServerKey] = useState(false);
  const [appVersion, setAppVersion] = useState<string>('1.0.0');
  const [updateStatus, setUpdateStatus] = useState<AppUpdateStatusPayload>({ state: 'idle' });

  useEffect(() => {
    const desktop = window.akashDesktop;
    if (!desktop || desktop.platform !== 'win32') return;
    desktop.getAppVersion?.().then((v) => {
      if (v) setAppVersion(v);
    });
    const unsub = desktop.onUpdateStatus?.((payload) => {
      setUpdateStatus(payload);
      if (payload.state === 'available') {
        desktop.downloadUpdate?.();
      }
      if (payload.state === 'up-to-date') {
        setTimeout(() => {
          setUpdateStatus((prev) => (prev.state === 'up-to-date' ? { state: 'idle' } : prev));
        }, 4000);
      }
    });
    return () => unsub?.();
  }, []);

  const handleUpdateClick = async () => {
    const desktop = window.akashDesktop;
    if (!desktop) return;
    if (updateStatus.state === 'downloaded') {
      await desktop.installUpdate?.();
      return;
    }
    if (updateStatus.state === 'checking' || updateStatus.state === 'downloading') {
      return;
    }
    setUpdateStatus({ state: 'checking', message: 'Checking GitHub...' });
    await desktop.checkForUpdates?.();
  };

  const [apiKey, setApiKey] = useState<string>(() => localStorage.getItem(STORAGE_KEY_API) || '');
  const [geminiModel, setGeminiModel] = useState<string>(
    () => localStorage.getItem(STORAGE_KEY_MODEL) || GEMINI_MODELS[0].id
  );

  // Check backend health / server key availability
  useEffect(() => {
    fetch('/api/health')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.hasServerApiKey) setHasServerKey(true);
        if (data?.defaultModel && !localStorage.getItem(STORAGE_KEY_MODEL)) {
          setGeminiModel(data.defaultModel);
        }
      })
      .catch(() => {
        // Ignore if running standalone frontend
      });
  }, []);

  // Load source HTMLImageElement when URL changes
  useEffect(() => {
    if (!originalSrc) {
      setSourceImg(null);
      return;
    }
    let active = true;
    loadImage(originalSrc)
      .then((img) => {
        if (active) setSourceImg(img);
      })
      .catch(() => setStatusError('Could not decode the selected image.'));
    return () => {
      active = false;
    };
  }, [originalSrc]);

  // Load cutout HTMLImageElement when URL changes
  useEffect(() => {
    if (!cutoutSrc) {
      setCutoutImg(null);
      return;
    }
    let active = true;
    loadImage(cutoutSrc)
      .then((img) => {
        if (active) setCutoutImg(img);
      })
      .catch(() => setStatusError('Could not decode background cutout image.'));
    return () => {
      active = false;
    };
  }, [cutoutSrc]);

  // Run edge tightening, crispness & halo decontamination in background Web Worker
  useEffect(() => {
    if (!rawCutoutSrc) {
      rawPixelsCacheRef.current = null;
      setCutoutSrc(null);
      return;
    }

    const needRefine =
      background.edgeTighten > 0 ||
      background.edgeDecontaminate > 0 ||
      background.edgeCrispness > 0;

    if (!needRefine) {
      setCutoutSrc(rawCutoutSrc);
      return;
    }

    let cancelled = false;

    const runWorkerRefine = async () => {
      if (!rawPixelsCacheRef.current || rawPixelsCacheRef.current.src !== rawCutoutSrc) {
        const img = await loadImage(rawCutoutSrc);
        if (cancelled) return;
        const c = document.createElement('canvas');
        c.width = img.naturalWidth || img.width;
        c.height = img.naturalHeight || img.height;
        const ctx = c.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0);
        const imgData = ctx.getImageData(0, 0, c.width, c.height);
        rawPixelsCacheRef.current = {
          src: rawCutoutSrc,
          width: c.width,
          height: c.height,
          data: new Uint8ClampedArray(imgData.data),
        };
      }

      const cached = rawPixelsCacheRef.current;
      if (!cached || cancelled) return;

      if (!refineWorkerRef.current) {
        refineWorkerRef.current = new Worker(
          new URL('./workers/edgeRefine.worker.ts', import.meta.url),
          { type: 'module' }
        );
      }

      const reqId = ++refineReqIdRef.current;
      const worker = refineWorkerRef.current;

      worker.onmessage = (ev: MessageEvent<EdgeRefineResponse>) => {
        if (cancelled || ev.data.requestId !== refineReqIdRef.current) return;
        const outCanvas = document.createElement('canvas');
        outCanvas.width = ev.data.width;
        outCanvas.height = ev.data.height;
        const outCtx = outCanvas.getContext('2d');
        if (!outCtx) return;
        const clamped = new Uint8ClampedArray(ev.data.buffer);
        const outImgData = new ImageData(clamped, ev.data.width, ev.data.height);
        outCtx.putImageData(outImgData, 0, 0);
        outCanvas.toBlob((blob) => {
          if (!blob || cancelled) return;
          const nextUrl = URL.createObjectURL(blob);
          if (refinedBlobUrlRef.current) {
            URL.revokeObjectURL(refinedBlobUrlRef.current);
          }
          refinedBlobUrlRef.current = nextUrl;
          setCutoutSrc(nextUrl);
        }, 'image/png');
      };

      const copy = new Uint8ClampedArray(cached.data);
      worker.postMessage(
        {
          requestId: reqId,
          width: cached.width,
          height: cached.height,
          buffer: copy.buffer,
          edgeTighten: background.edgeTighten,
          edgeDecontaminate: background.edgeDecontaminate,
          edgeCrispness: background.edgeCrispness,
        },
        [copy.buffer]
      );
    };

    const timer = window.setTimeout(() => {
      runWorkerRefine().catch(() => {
        if (!cancelled) setCutoutSrc(rawCutoutSrc);
      });
    }, 35);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    rawCutoutSrc,
    background.edgeTighten,
    background.edgeDecontaminate,
    background.edgeCrispness,
  ]);

  useEffect(() => {
    return () => {
      refineWorkerRef.current?.terminate();
      if (refinedBlobUrlRef.current) {
        URL.revokeObjectURL(refinedBlobUrlRef.current);
      }
    };
  }, []);

  const activePreset: PassportPreset = useMemo(() => {
    const base = PASSPORT_PRESETS.find((p) => p.id === presetId) || PASSPORT_PRESETS[0];
    if (base.id === 'custom') {
      return {
        ...base,
        widthMm: Math.max(10, customMm.w),
        heightMm: Math.max(10, customMm.h),
      };
    }
    return base;
  }, [presetId, customMm]);

  const pushHistory = useCallback(
    (label: string) => {
      if (!originalSrc) return;
      setHistory((prev) => [
        ...prev.slice(-14),
        {
          label,
          originalSrc,
          cutoutSrc: rawCutoutSrc,
          crop: { ...crop },
          background: { ...background },
          lighting: { ...lighting },
        },
      ]);
    },
    [originalSrc, rawCutoutSrc, crop, background, lighting]
  );

  const handleUndo = () => {
    if (history.length === 0) return;
    const last = history[history.length - 1];
    setHistory((prev) => prev.slice(0, -1));
    setOriginalSrc(last.originalSrc);
    setRawCutoutSrc(last.cutoutSrc);
    setCutoutSrc(last.cutoutSrc);
    setCrop(last.crop);
    setBackground(last.background);
    setLighting(last.lighting);
    setStatusError(null);
  };

  const loadNewPhoto = (src: string) => {
    setStatusError(null);
    setGeminiNote(null);
    setHistory([]);
    setOriginalSrc(src);
    setRawCutoutSrc(null);
    setCutoutSrc(null);
    setCrop(DEFAULT_CROP);
    setBackground(DEFAULT_BACKGROUND);
    setLighting(DEFAULT_LIGHTING);
    setActiveTab('crop');
  };

  const handleFileChange = (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setStatusError('Please select a valid image file (JPG, PNG, or WEBP).');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        loadNewPhoto(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const renderCurrentPassportDataUrl = useCallback(
    (mimeType: 'image/png' | 'image/jpeg' = 'image/png'): string | null => {
      if (!sourceImg) return null;
      const canvas = document.createElement('canvas');
      renderPassportToCanvas(
        canvas,
        sourceImg,
        cutoutImg,
        activePreset,
        crop,
        background,
        lighting,
        1
      );
      return canvas.toDataURL(mimeType, 0.96);
    },
    [sourceImg, cutoutImg, activePreset, crop, background, lighting]
  );

  // Memoized DataURL for PrintSheetView whenever activeTab === 'print'
  const printPassportDataUrl = useMemo(() => {
    if (activeTab !== 'print') return null;
    return renderCurrentPassportDataUrl('image/png');
  }, [activeTab, renderCurrentPassportDataUrl]);

  const handleDownloadSingle = (format: 'image/jpeg' | 'image/png') => {
    const dataUrl = renderCurrentPassportDataUrl(format);
    if (!dataUrl) return;
    const ext = format === 'image/png' ? 'png' : 'jpg';
    const link = document.createElement('a');
    link.download = `passport-${activePreset.id}-${mmToPx(activePreset.widthMm)}x${mmToPx(activePreset.heightMm)}.${ext}`;
    link.href = dataUrl;
    link.click();
  };

  const handlePrintSingle = async () => {
    const dataUrl = renderCurrentPassportDataUrl('image/png');
    if (!dataUrl) return;
    try {
      await printImageDataUrl(dataUrl, `passport-${activePreset.id}`, () => window.print());
    } catch (err: unknown) {
      setStatusError(err instanceof Error ? err.message : 'Failed to open Windows print dialog.');
    }
  };

  const handleRemoveBackground = async () => {
    if (!originalSrc) return;
    setStatusError(null);
    setBgProgress('Loading AI matting model...');
    try {
      const blob = await removeBackground(originalSrc, {
        model: background.bgModel,
        proxyToWorker: true,
        rescale: true,
        progress: (key, current, total) => {
          if (total > 0) {
            const pct = Math.min(100, Math.round((current / total) * 100));
            setBgProgress(
              key.includes('fetch')
                ? `Downloading AI model (${pct}%)...`
                : `Removing background in worker (${pct}%)...`
            );
          }
        },
      });
      const url = URL.createObjectURL(blob);
      pushHistory('Remove Background');
      setRawCutoutSrc(url);
      setCutoutSrc(url);
      setBackground((prev) => ({ ...prev, removed: true }));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Background removal failed.';
      setStatusError(msg);
    } finally {
      setBgProgress(null);
    }
  };

  const handleRunGeminiFix = async (promptToRun: string) => {
    if (!sourceImg) return;
    if (!promptToRun.trim()) {
      setStatusError('Enter an editing instruction for Gemini first.');
      return;
    }
    if (!apiKey && !hasServerKey) {
      setIsApiModalOpen(true);
      return;
    }

    setStatusError(null);
    setGeminiNote(null);
    setGeminiLoading(true);

    try {
      // Send the current cropped & lit photo (or high-res composite) to Gemini
      const currentDataUrl = renderCurrentPassportDataUrl('image/png');
      if (!currentDataUrl) throw new Error('Unable to export current frame.');

      const res = await fetch('/api/gemini-edit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: currentDataUrl,
          mimeType: 'image/png',
          prompt: promptToRun,
          model: geminiModel,
          apiKey: apiKey || undefined,
        }),
      });

      const payload = await res.json();
      if (!res.ok) {
        throw new Error(payload?.error || 'Gemini photo fix failed.');
      }

      pushHistory('Gemini AI Fix');
      // Since we sent the already-framed passport canvas, reset crop/lighting to neutral on the returned frame
      setOriginalSrc(payload.imageDataUrl);
      setRawCutoutSrc(null);
      setCutoutSrc(null);
      setCrop(DEFAULT_CROP);
      setBackground(DEFAULT_BACKGROUND);
      setLighting(DEFAULT_LIGHTING);
      setGeminiNote(payload.note || `Edited with ${payload.modelUsed}`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gemini request failed.';
      setStatusError(msg);
    } finally {
      setGeminiLoading(false);
    }
  };

  const handleSaveApiSettings = (newKey: string, newModel: string) => {
    setApiKey(newKey);
    setGeminiModel(newModel);
    if (newKey) {
      localStorage.setItem(STORAGE_KEY_API, newKey);
    } else {
      localStorage.removeItem(STORAGE_KEY_API);
    }
    localStorage.setItem(STORAGE_KEY_MODEL, newModel);
  };

  const hasApiReady = Boolean(apiKey || hasServerKey);

  return (
    <div className="flex min-h-screen flex-col bg-zinc-950 text-zinc-100">
      {/* Top Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800/80 bg-zinc-900/70 px-5 py-3 backdrop-blur">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-3">
            <img
              src="/logo.png"
              alt="Akash Stationery Studio logo"
              className="h-9 w-9 rounded-xl bg-zinc-800/70 object-contain p-0.5 ring-1 ring-zinc-700/70 shadow-lg shadow-cyan-500/10"
            />
            <div>
              <h1 className="text-sm font-bold tracking-tight text-white">
                Akash Stationery Studio
              </h1>
              <p className="text-[11px] text-zinc-400">
                Passport Photos, Collage Maker & Soft Blend Collage
              </p>
            </div>
          </div>

          {/* Tool Mode Switcher */}
          <div className="inline-flex rounded-xl border border-zinc-800 bg-zinc-950 p-1">
            <button
              type="button"
              onClick={() => setAppMode('passport')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                appMode === 'passport'
                  ? 'bg-indigo-600 text-white shadow'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Crop className="h-3.5 w-3.5" />
              Passport Photo
            </button>
            <button
              type="button"
              onClick={() => setAppMode('collage')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                appMode === 'collage'
                  ? 'bg-indigo-600 text-white shadow'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Grid2x2 className="h-3.5 w-3.5" />
              Collage Maker
            </button>
            <button
              type="button"
              onClick={() => setAppMode('blend')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                appMode === 'blend'
                  ? 'bg-pink-600 text-white shadow'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              Blend Collage
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {appMode === 'passport' && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleFileChange(e.target.files?.[0])}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-800/80 px-3 py-1.5 text-xs font-medium text-zinc-100 hover:bg-zinc-700"
              >
                <Upload className="h-3.5 w-3.5" />
                Upload Photo
              </button>
              <button
                type="button"
                onClick={() => setIsWebcamOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-800/80 px-3 py-1.5 text-xs font-medium text-zinc-100 hover:bg-zinc-700"
              >
                <Camera className="h-3.5 w-3.5" />
                Camera
              </button>

              {sourceImg && (
                <>
                  <button
                    type="button"
                    disabled={history.length === 0}
                    onClick={handleUndo}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800 disabled:opacity-35"
                  >
                    <Undo2 className="h-3.5 w-3.5" />
                    Undo
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadSingle('image/jpeg')}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Save Single JPG
                  </button>
                  {isWindowsDesktopApp() && (
                    <button
                      type="button"
                      title="Open legacy Windows Print Pictures dialog with photo preview"
                      onClick={handlePrintSingle}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      Print
                    </button>
                  )}
                </>
              )}
            </>
          )}

          {isWindowsDesktopApp() && (
            <button
              type="button"
              onClick={handleUpdateClick}
              title={updateStatus.message || `Installed v${appVersion} — click to check GitHub for updates`}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                updateStatus.state === 'downloaded'
                  ? 'border-emerald-500/60 bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30'
                  : updateStatus.state === 'up-to-date'
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                    : updateStatus.state === 'error'
                      ? 'border-rose-500/40 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20'
                      : 'border-zinc-700 bg-zinc-800/80 text-zinc-200 hover:bg-zinc-700'
              }`}
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${
                  updateStatus.state === 'checking' || updateStatus.state === 'downloading'
                    ? 'animate-spin text-sky-400'
                    : ''
                }`}
              />
              {updateStatus.state === 'checking'
                ? 'Checking...'
                : updateStatus.state === 'downloading'
                  ? `Updating ${updateStatus.percent ?? 0}%`
                  : updateStatus.state === 'downloaded'
                    ? `Install v${updateStatus.version || ''}`
                    : updateStatus.state === 'up-to-date'
                      ? 'Up to Date'
                      : updateStatus.state === 'error'
                        ? 'Update Error'
                        : `Update (v${appVersion})`}
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsApiModalOpen(true)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
              hasApiReady
                ? 'border-indigo-500/40 bg-indigo-500/15 text-indigo-300 hover:bg-indigo-500/25'
                : 'border-amber-500/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20'
            }`}
          >
            <KeyRound className="h-3.5 w-3.5" />
            {hasApiReady ? 'Gemini Key Ready' : 'Set Gemini Key'}
          </button>
        </div>
      </header>

      {/* Main Workspace */}
      <CollageMaker key="normal" mode="normal" hidden={appMode !== 'collage'} />
      <CollageMaker key="blend" mode="blend" hidden={appMode !== 'blend'} />
      {appMode !== 'passport' ? null : !sourceImg ? (
        <main
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            handleFileChange(e.dataTransfer.files?.[0]);
          }}
          className="flex flex-1 flex-col items-center justify-center p-6"
        >
          <div className="w-full max-w-xl rounded-3xl border-2 border-dashed border-zinc-800 bg-zinc-900/40 p-10 text-center">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-400">
              <Upload className="h-8 w-8" />
            </div>
            <h2 className="text-xl font-bold text-white">Drop a customer photo to begin</h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-zinc-400">
              Crop to official India, US, UK, EU, or custom passport sizes, remove backgrounds
              instantly, balance studio lighting, enhance with Gemini AI, and print multi-photo sheets.
            </p>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/20 hover:bg-indigo-500"
              >
                <Upload className="h-4 w-4" />
                Choose Photo
              </button>
              <button
                type="button"
                onClick={() => setIsWebcamOpen(true)}
                className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-800 px-5 py-2.5 text-sm font-semibold text-zinc-100 hover:bg-zinc-700"
              >
                <Camera className="h-4 w-4" />
                Take Photo via Camera
              </button>
            </div>

            <div className="mt-8 grid grid-cols-2 gap-3 text-left text-xs sm:grid-cols-4">
              <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-3">
                <Crop className="mb-1.5 h-4 w-4 text-indigo-400" />
                <div className="font-semibold text-zinc-200">Biometric Crop</div>
                <div className="text-zinc-500">35×45mm, 2×2in & custom</div>
              </div>
              <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-3">
                <Eraser className="mb-1.5 h-4 w-4 text-emerald-400" />
                <div className="font-semibold text-zinc-200">BG Removal</div>
                <div className="text-zinc-500">On-device AI cutout</div>
              </div>
              <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-3">
                <Sun className="mb-1.5 h-4 w-4 text-amber-400" />
                <div className="font-semibold text-zinc-200">Studio Lighting</div>
                <div className="text-zinc-500">Shadows, warmth & sharp</div>
              </div>
              <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-3">
                <Sparkles className="mb-1.5 h-4 w-4 text-violet-400" />
                <div className="font-semibold text-zinc-200">Gemini AI Fix</div>
                <div className="text-zinc-500">Retouch, suit & lighting</div>
              </div>
            </div>
          </div>
        </main>
      ) : (
        <div className="flex flex-1 flex-col overflow-hidden lg:flex-row">
          {/* Left Navigation Rail */}
          <nav className="flex shrink-0 border-b border-zinc-800 bg-zinc-900/50 lg:w-20 lg:flex-col lg:border-r lg:border-b-0">
            {(
              [
                { id: 'crop', label: 'Crop', icon: Crop },
                { id: 'background', label: 'Backdrop', icon: Layers },
                { id: 'lighting', label: 'Lighting', icon: Sliders },
                { id: 'gemini', label: 'Gemini AI', icon: Sparkles },
                { id: 'print', label: 'Print Sheet', icon: Printer },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex flex-1 flex-col items-center justify-center gap-1 py-3 text-[11px] font-medium transition lg:flex-none lg:py-4 ${
                    active
                      ? 'border-b-2 border-indigo-500 bg-indigo-500/10 text-indigo-300 lg:border-b-0 lg:border-l-2'
                      : 'text-zinc-400 hover:bg-zinc-800/50 hover:text-zinc-200'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Center Preview Stage */}
          <section className="relative flex flex-1 flex-col items-center justify-center overflow-auto bg-zinc-950 p-5">
            {statusError && (
              <div className="mb-3 w-full max-w-xl rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-300">
                {statusError}
              </div>
            )}

            {activeTab === 'print' ? (
              <PrintSheetView
                passportDataUrl={printPassportDataUrl}
                preset={activePreset}
                config={printConfig}
                onChangeConfig={setPrintConfig}
              />
            ) : (
              <PassportCanvas
                sourceImg={sourceImg}
                cutoutImg={cutoutImg}
                preset={activePreset}
                crop={crop}
                background={background}
                lighting={lighting}
                showGuides={showGuides}
                onToggleGuides={() => setShowGuides((s) => !s)}
                onChangeCrop={setCrop}
              />
            )}

            {/* Loading Overlay for BG removal or Gemini */}
            {(bgProgress || geminiLoading) && (
              <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-zinc-950/75 backdrop-blur-sm">
                <Loader2 className="h-8 w-8 animate-spin text-indigo-400" />
                <p className="text-sm font-medium text-zinc-100">
                  {geminiLoading ? 'Gemini AI is enhancing the photo...' : bgProgress}
                </p>
              </div>
            )}
          </section>

          {/* Right Inspector Panel */}
          <aside className="w-full shrink-0 overflow-y-auto border-t border-zinc-800 bg-zinc-900/70 p-5 lg:w-88 lg:border-t-0 lg:border-l">
            {activeTab === 'crop' && (
              <div className="space-y-5">
                <div>
                  <h3 className="text-xs font-semibold tracking-wider text-zinc-400 uppercase">
                    Passport Size Preset
                  </h3>
                  <select
                    value={presetId}
                    onChange={(e) => setPresetId(e.target.value)}
                    className="mt-2 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-indigo-500 focus:outline-none"
                  >
                    {PASSPORT_PRESETS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.region})
                      </option>
                    ))}
                  </select>
                  <p className="mt-1.5 text-[11px] text-zinc-400">{activePreset.note}</p>
                </div>

                {presetId === 'custom' && (
                  <div className="grid grid-cols-2 gap-3 rounded-xl border border-zinc-800 bg-zinc-950/60 p-3">
                    <div>
                      <label className="text-[11px] text-zinc-400">Width (mm)</label>
                      <input
                        type="number"
                        min={10}
                        max={200}
                        value={customMm.w}
                        onChange={(e) =>
                          setCustomMm((prev) => ({ ...prev, w: Number(e.target.value) || 35 }))
                        }
                        className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-zinc-400">Height (mm)</label>
                      <input
                        type="number"
                        min={10}
                        max={200}
                        value={customMm.h}
                        onChange={(e) =>
                          setCustomMm((prev) => ({ ...prev, h: Number(e.target.value) || 45 }))
                        }
                        className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs text-white"
                      />
                    </div>
                  </div>
                )}

                <div className="space-y-3 border-t border-zinc-800 pt-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold tracking-wider text-zinc-400 uppercase">
                      Framing & Alignment
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        pushHistory('Reset Crop');
                        setCrop(DEFAULT_CROP);
                      }}
                      className="text-[11px] text-indigo-400 hover:text-indigo-300"
                    >
                      Reset
                    </button>
                  </div>

                  <SliderControl
                    label="Zoom"
                    value={Number(crop.zoom.toFixed(2))}
                    min={0.5}
                    max={3.5}
                    step={0.02}
                    unit="×"
                    onChange={(v) => setCrop((c) => ({ ...c, zoom: v }))}
                  />
                  <SliderControl
                    label="Straighten / Rotate"
                    value={crop.rotation}
                    min={-45}
                    max={45}
                    step={0.5}
                    unit="°"
                    onChange={(v) => setCrop((c) => ({ ...c, rotation: v }))}
                  />

                  <div className="grid grid-cols-3 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        setCrop((c) => ({ ...c, rotation: ((c.rotation - 90 + 180) % 360) - 180 }))
                      }
                      className="inline-flex items-center justify-center gap-1 rounded-xl border border-zinc-700 bg-zinc-800/80 py-2 text-xs text-zinc-200 hover:bg-zinc-700"
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> -90°
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setCrop((c) => ({ ...c, rotation: ((c.rotation + 90 + 180) % 360) - 180 }))
                      }
                      className="inline-flex items-center justify-center gap-1 rounded-xl border border-zinc-700 bg-zinc-800/80 py-2 text-xs text-zinc-200 hover:bg-zinc-700"
                    >
                      <RotateCw className="h-3.5 w-3.5" /> +90°
                    </button>
                    <button
                      type="button"
                      onClick={() => setCrop((c) => ({ ...c, flipH: !c.flipH }))}
                      className={`inline-flex items-center justify-center gap-1 rounded-xl border py-2 text-xs ${
                        crop.flipH
                          ? 'border-indigo-500 bg-indigo-500/20 text-indigo-300'
                          : 'border-zinc-700 bg-zinc-800/80 text-zinc-200 hover:bg-zinc-700'
                      }`}
                    >
                      <FlipHorizontal className="h-3.5 w-3.5" /> Flip
                    </button>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'background' && (
              <div className="space-y-5">
                <div>
                  <h3 className="text-xs font-semibold tracking-wider text-zinc-400 uppercase">
                    Background Removal (Worker Thread)
                  </h3>
                  <p className="mt-1 text-xs text-zinc-400">
                    Runs in a background worker with edge tightening & halo removal so the UI stays
                    smooth.
                  </p>

                  <div className="mt-3">
                    <label className="mb-1 block text-[11px] font-medium text-zinc-300">
                      AI Segmentation Precision
                    </label>
                    <select
                      value={background.bgModel}
                      onChange={(e) =>
                        setBackground((b) => ({
                          ...b,
                          bgModel: e.target.value as BgRemovalModel,
                        }))
                      }
                      className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 focus:border-indigo-500 focus:outline-none"
                    >
                      <option value="isnet_fp16">Tight Edges (FP16 Precision — Recommended)</option>
                      <option value="isnet">Max Detail (FP32 — Slower / Larger)</option>
                      <option value="isnet_quint8">Fast Mode (8-bit Quantized)</option>
                    </select>
                  </div>

                  <button
                    type="button"
                    disabled={Boolean(bgProgress)}
                    onClick={handleRemoveBackground}
                    className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
                  >
                    <Eraser className="h-4 w-4" />
                    {rawCutoutSrc ? 'Re-run Background Removal' : 'Remove Background (AI)'}
                  </button>

                  {rawCutoutSrc && (
                    <button
                      type="button"
                      onClick={() =>
                        setBackground((b) => ({ ...b, removed: !b.removed }))
                      }
                      className="mt-2 w-full rounded-xl border border-zinc-700 bg-zinc-800/70 py-2 text-xs text-zinc-200 hover:bg-zinc-700"
                    >
                      {background.removed ? 'Restore Original Background' : 'Use Removed Background'}
                    </button>
                  )}
                </div>

                <div className="space-y-3 border-t border-zinc-800 pt-4">
                  <h3 className="text-xs font-semibold tracking-wider text-zinc-400 uppercase">
                    Tighter Edge Refinement
                  </h3>
                  <SliderControl
                    label="Edge Tighten (Shrink Halo)"
                    value={background.edgeTighten}
                    min={0}
                    max={4}
                    step={0.25}
                    unit="px"
                    onChange={(v) => setBackground((b) => ({ ...b, edgeTighten: v }))}
                  />
                  <SliderControl
                    label="Remove Color Fringe (Decontaminate)"
                    value={background.edgeDecontaminate}
                    min={0}
                    max={100}
                    step={5}
                    unit="%"
                    onChange={(v) => setBackground((b) => ({ ...b, edgeDecontaminate: v }))}
                  />
                  <SliderControl
                    label="Edge Crispness"
                    value={background.edgeCrispness}
                    min={0}
                    max={100}
                    step={5}
                    unit="%"
                    onChange={(v) => setBackground((b) => ({ ...b, edgeCrispness: v }))}
                  />
                  <SliderControl
                    label="Edge Softness / Feather"
                    value={background.edgeFeather}
                    min={0}
                    max={6}
                    step={0.5}
                    unit="px"
                    onChange={(v) => setBackground((b) => ({ ...b, edgeFeather: v }))}
                  />
                </div>

                <div className="space-y-3 border-t border-zinc-800 pt-4">
                  <h3 className="text-xs font-semibold tracking-wider text-zinc-400 uppercase">
                    Studio Backdrop Color
                  </h3>
                  <div className="grid grid-cols-3 gap-2">
                    {BACKDROP_SWATCHES.map((swatch) => {
                      const selected =
                        background.removed &&
                        background.bgColor.toLowerCase() === swatch.color.toLowerCase();
                      return (
                        <button
                          key={swatch.label}
                          type="button"
                          onClick={() => {
                            if (!rawCutoutSrc) {
                              handleRemoveBackground();
                            }
                            setBackground((b) => ({ ...b, removed: true, bgColor: swatch.color }));
                          }}
                          className={`flex items-center gap-2 rounded-xl border p-2 text-left text-[11px] transition ${
                            selected
                              ? 'border-indigo-500 bg-indigo-500/15 text-white'
                              : 'border-zinc-800 bg-zinc-950/60 text-zinc-300 hover:border-zinc-700'
                          }`}
                        >
                          <span
                            className="h-4 w-4 shrink-0 rounded-full border border-zinc-600"
                            style={{ backgroundColor: swatch.color }}
                          />
                          <span className="truncate">{swatch.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <span className="text-xs text-zinc-300">Custom Color</span>
                    <input
                      type="color"
                      value={background.bgColor}
                      onChange={(e) =>
                        setBackground((b) => ({
                          ...b,
                          removed: rawCutoutSrc ? true : b.removed,
                          bgColor: e.target.value,
                        }))
                      }
                      className="h-8 w-14 cursor-pointer rounded border border-zinc-700 bg-transparent"
                    />
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'lighting' && (
              <div className="space-y-5">
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold tracking-wider text-zinc-400 uppercase">
                      Quick Studio Presets
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        pushHistory('Reset Lighting');
                        setLighting(DEFAULT_LIGHTING);
                      }}
                      className="text-[11px] text-indigo-400 hover:text-indigo-300"
                    >
                      Reset
                    </button>
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    {LIGHTING_PRESETS.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          pushHistory(`Preset: ${p.label}`);
                          setLighting({ ...p.values });
                        }}
                        className="rounded-xl border border-zinc-800 bg-zinc-950/70 px-3 py-2 text-xs font-medium text-zinc-200 hover:border-indigo-500/60 hover:bg-indigo-500/10"
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-3 border-t border-zinc-800 pt-4">
                  <h3 className="text-xs font-semibold tracking-wider text-zinc-400 uppercase">
                    Manual Adjustments
                  </h3>
                  <SliderControl
                    label="Brightness"
                    value={lighting.brightness}
                    min={-50}
                    max={50}
                    onChange={(v) => setLighting((l) => ({ ...l, brightness: v }))}
                  />
                  <SliderControl
                    label="Exposure"
                    value={lighting.exposure}
                    min={-50}
                    max={50}
                    onChange={(v) => setLighting((l) => ({ ...l, exposure: v }))}
                  />
                  <SliderControl
                    label="Shadow Recovery"
                    value={lighting.shadows}
                    min={-50}
                    max={50}
                    onChange={(v) => setLighting((l) => ({ ...l, shadows: v }))}
                  />
                  <SliderControl
                    label="Contrast"
                    value={lighting.contrast}
                    min={-50}
                    max={50}
                    onChange={(v) => setLighting((l) => ({ ...l, contrast: v }))}
                  />
                  <SliderControl
                    label="Warmth"
                    value={lighting.warmth}
                    min={-50}
                    max={50}
                    onChange={(v) => setLighting((l) => ({ ...l, warmth: v }))}
                  />
                  <SliderControl
                    label="Saturation"
                    value={lighting.saturation}
                    min={-50}
                    max={50}
                    onChange={(v) => setLighting((l) => ({ ...l, saturation: v }))}
                  />
                  <SliderControl
                    label="Sharpness"
                    value={lighting.sharpness}
                    min={0}
                    max={100}
                    onChange={(v) => setLighting((l) => ({ ...l, sharpness: v }))}
                  />
                  <SliderControl
                    label="Skin Soften"
                    value={lighting.soften}
                    min={0}
                    max={100}
                    onChange={(v) => setLighting((l) => ({ ...l, soften: v }))}
                  />
                </div>
              </div>
            )}

            {activeTab === 'gemini' && (
              <div className="space-y-5">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-xs font-semibold tracking-wider text-zinc-400 uppercase">
                      Gemini AI Photo Fix
                    </h3>
                    <p className="mt-0.5 text-[11px] text-zinc-500">Model: {geminiModel}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsApiModalOpen(true)}
                    className="rounded-lg border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-[11px] font-medium text-zinc-200 hover:bg-zinc-700"
                  >
                    API Settings
                  </button>
                </div>

                {!hasApiReady && (
                  <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">
                    Add your Gemini API key in{' '}
                    <button
                      type="button"
                      onClick={() => setIsApiModalOpen(true)}
                      className="font-semibold underline"
                    >
                      API Settings
                    </button>{' '}
                    to run AI edits.
                  </div>
                )}

                <div className="space-y-2">
                  <div className="text-xs font-medium text-zinc-300">One-Click Shop Repairs</div>
                  {GEMINI_QUICK_ACTIONS.map((action) => (
                    <button
                      key={action.id}
                      type="button"
                      disabled={geminiLoading}
                      onClick={() => handleRunGeminiFix(action.prompt)}
                      className="w-full rounded-xl border border-zinc-800 bg-zinc-950/70 p-3 text-left transition hover:border-indigo-500/50 hover:bg-indigo-500/10 disabled:opacity-50"
                    >
                      <div className="flex items-center justify-between text-xs font-semibold text-zinc-100">
                        <span>{action.label}</span>
                        <Wand2 className="h-3.5 w-3.5 text-indigo-400" />
                      </div>
                      <p className="mt-1 text-[11px] text-zinc-400">{action.description}</p>
                    </button>
                  ))}
                </div>

                <div className="space-y-2 border-t border-zinc-800 pt-4">
                  <label className="block text-xs font-medium text-zinc-300">
                    Custom Gemini Instruction
                  </label>
                  <textarea
                    rows={3}
                    value={geminiPrompt}
                    onChange={(e) => setGeminiPrompt(e.target.value)}
                    placeholder="e.g. Remove glasses glare, brighten face shadows, keep white studio background..."
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-950 p-3 text-xs text-zinc-100 placeholder-zinc-500 focus:border-indigo-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={geminiLoading || !geminiPrompt.trim()}
                    onClick={() => handleRunGeminiFix(geminiPrompt)}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 py-2.5 text-xs font-semibold text-white hover:from-indigo-500 hover:to-violet-500 disabled:opacity-45"
                  >
                    <Sparkles className="h-4 w-4" />
                    Apply Gemini Edit
                  </button>
                  {geminiNote && (
                    <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-[11px] text-emerald-300">
                      {geminiNote}
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'print' && (
              <div className="space-y-5">
                <div>
                  <h3 className="text-xs font-semibold tracking-wider text-zinc-400 uppercase">
                    Paper Sheet Size
                  </h3>
                  <select
                    value={printConfig.paperId}
                    onChange={(e) =>
                      setPrintConfig((c) => ({ ...c, paperId: e.target.value }))
                    }
                    className="mt-2 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-indigo-500 focus:outline-none"
                  >
                    {PAPER_SIZES.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>

                  {/* Quick shop sheet shortcuts */}
                  <div className="mt-2 grid grid-cols-3 gap-1.5">
                    {[
                      { id: '3.5x5', label: '3.5×5 in' },
                      { id: '4x6', label: '4×6 in' },
                      { id: '5x7', label: '5×7 in' },
                    ].map((quick) => (
                      <button
                        key={quick.id}
                        type="button"
                        onClick={() => setPrintConfig((c) => ({ ...c, paperId: quick.id }))}
                        className={`rounded-lg border py-1.5 text-[11px] font-medium transition ${
                          printConfig.paperId === quick.id
                            ? 'border-indigo-500 bg-indigo-500/20 text-indigo-300'
                            : 'border-zinc-800 bg-zinc-950/60 text-zinc-300 hover:border-zinc-700'
                        }`}
                      >
                        {quick.label}
                      </button>
                    ))}
                  </div>

                  {printConfig.paperId === 'custom' && (
                    <div className="mt-3 space-y-2 rounded-xl border border-zinc-800 bg-zinc-950/60 p-3">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-medium text-zinc-300">
                          Custom Dimensions
                        </span>
                        <div className="inline-flex overflow-hidden rounded-lg border border-zinc-700 text-[11px]">
                          {(['in', 'mm'] as const).map((unit) => (
                            <button
                              key={unit}
                              type="button"
                              onClick={() =>
                                setPrintConfig((c) => {
                                  if (c.customUnit === unit) return c;
                                  const factor = unit === 'mm' ? 25.4 : 1 / 25.4;
                                  return {
                                    ...c,
                                    customUnit: unit,
                                    customWidth: Number((c.customWidth * factor).toFixed(1)),
                                    customHeight: Number((c.customHeight * factor).toFixed(1)),
                                  };
                                })
                              }
                              className={`px-2.5 py-0.5 font-medium ${
                                printConfig.customUnit === unit
                                  ? 'bg-indigo-600 text-white'
                                  : 'bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                              }`}
                            >
                              {unit}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-[11px] text-zinc-400">
                            Width ({printConfig.customUnit})
                          </label>
                          <input
                            type="number"
                            step="0.1"
                            min={1}
                            max={600}
                            value={printConfig.customWidth}
                            onChange={(e) =>
                              setPrintConfig((c) => ({
                                ...c,
                                customWidth: Math.max(1, Number(e.target.value) || 1),
                              }))
                            }
                            className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs text-white"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] text-zinc-400">
                            Height ({printConfig.customUnit})
                          </label>
                          <input
                            type="number"
                            step="0.1"
                            min={1}
                            max={600}
                            value={printConfig.customHeight}
                            onChange={(e) =>
                              setPrintConfig((c) => ({
                                ...c,
                                customHeight: Math.max(1, Number(e.target.value) || 1),
                              }))
                            }
                            className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs text-white"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Sheet Orientation */}
                  <div className="mt-3">
                    <span className="mb-1.5 block text-[11px] text-zinc-400">
                      Sheet Orientation
                    </span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'auto', label: 'Auto Fit' },
                          { id: 'portrait', label: 'Portrait' },
                          { id: 'landscape', label: 'Landscape' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            setPrintConfig((c) => ({ ...c, orientation: opt.id }))
                          }
                          className={`rounded-lg border py-1.5 text-[11px] font-medium transition ${
                            printConfig.orientation === opt.id
                              ? 'border-indigo-500 bg-indigo-500/20 text-indigo-300'
                              : 'border-zinc-800 bg-zinc-950/60 text-zinc-300 hover:border-zinc-700'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="space-y-3 border-t border-zinc-800 pt-4">
                  <h3 className="text-xs font-semibold tracking-wider text-zinc-400 uppercase">
                    Sheet Layout
                  </h3>

                  <div>
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="text-zinc-300">Number of Copies</span>
                      <span className="font-mono text-[11px] text-zinc-400">
                        {printConfig.copies === 0 ? 'Auto Max' : printConfig.copies}
                      </span>
                    </div>
                    <div className="mb-2 grid grid-cols-5 gap-1.5">
                      {[4, 6, 8, 10, 0].map((qty) => (
                        <button
                          key={qty}
                          type="button"
                          onClick={() => setPrintConfig((c) => ({ ...c, copies: qty }))}
                          className={`rounded-lg border py-1 text-[11px] font-medium ${
                            printConfig.copies === qty
                              ? 'border-indigo-500 bg-indigo-500/20 text-indigo-300'
                              : 'border-zinc-800 bg-zinc-950/60 text-zinc-300 hover:border-zinc-700'
                          }`}
                        >
                          {qty === 0 ? 'Max' : qty}
                        </button>
                      ))}
                    </div>
                    <input
                      type="number"
                      min={0}
                      max={80}
                      value={printConfig.copies}
                      onChange={(e) =>
                        setPrintConfig((c) => ({
                          ...c,
                          copies: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-100"
                    />
                    <p className="mt-1 text-[11px] text-zinc-500">0 = fill sheet automatically</p>
                  </div>

                  <SliderControl
                    label="Photo Gap"
                    value={printConfig.gapMm}
                    min={0}
                    max={8}
                    step={0.5}
                    unit=" mm"
                    onChange={(v) => setPrintConfig((c) => ({ ...c, gapMm: v }))}
                  />
                  <SliderControl
                    label="Sheet Margin"
                    value={printConfig.marginMm}
                    min={0}
                    max={15}
                    step={0.5}
                    unit=" mm"
                    onChange={(v) => setPrintConfig((c) => ({ ...c, marginMm: v }))}
                  />

                  <label className="flex items-center justify-between pt-1 text-xs text-zinc-300">
                    <span>Corner Cut Marks</span>
                    <input
                      type="checkbox"
                      checked={printConfig.showCutMarks}
                      onChange={(e) =>
                        setPrintConfig((c) => ({ ...c, showCutMarks: e.target.checked }))
                      }
                      className="h-4 w-4 accent-indigo-500"
                    />
                  </label>
                  <label className="flex items-center justify-between text-xs text-zinc-300">
                    <span>Photo Border</span>
                    <input
                      type="checkbox"
                      checked={printConfig.showBorder}
                      onChange={(e) =>
                        setPrintConfig((c) => ({ ...c, showBorder: e.target.checked }))
                      }
                      className="h-4 w-4 accent-indigo-500"
                    />
                  </label>
                  {printConfig.showBorder && (
                    <div className="space-y-2.5 rounded-xl border border-zinc-800 bg-zinc-950/60 p-2.5">
                      <SliderControl
                        label="Border Size"
                        value={printConfig.borderWidthMm ?? 0.3}
                        min={0.1}
                        max={3}
                        step={0.1}
                        unit=" mm"
                        onChange={(v) =>
                          setPrintConfig((c) => ({ ...c, borderWidthMm: v }))
                        }
                      />
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] text-zinc-400">Border Color</span>
                        <div className="flex items-center gap-1.5">
                          {['#D4D4D8', '#FFFFFF', '#52525B', '#000000', '#1D4ED8'].map(
                            (swatch) => (
                              <button
                                key={swatch}
                                type="button"
                                title={swatch}
                                onClick={() =>
                                  setPrintConfig((c) => ({ ...c, borderColor: swatch }))
                                }
                                className={`h-4 w-4 rounded-full border transition ${
                                  (printConfig.borderColor || '#D4D4D8').toUpperCase() ===
                                  swatch.toUpperCase()
                                    ? 'scale-110 border-indigo-400 ring-1 ring-indigo-400'
                                    : 'border-zinc-600'
                                }`}
                                style={{ backgroundColor: swatch }}
                              />
                            )
                          )}
                          <input
                            type="color"
                            aria-label="Custom border color"
                            value={printConfig.borderColor || '#D4D4D8'}
                            onChange={(e) =>
                              setPrintConfig((c) => ({
                                ...c,
                                borderColor: e.target.value,
                              }))
                            }
                            className="h-5 w-6 cursor-pointer rounded border border-zinc-700 bg-transparent p-0"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                  <label className="flex items-center justify-between text-xs text-zinc-300">
                    <span>Auto-Rotate for Max Fit</span>
                    <input
                      type="checkbox"
                      checked={printConfig.autoRotateForFit}
                      onChange={(e) =>
                        setPrintConfig((c) => ({ ...c, autoRotateForFit: e.target.checked }))
                      }
                      className="h-4 w-4 accent-indigo-500"
                    />
                  </label>
                </div>

                <div className="space-y-2 border-t border-zinc-800 pt-4">
                  <button
                    type="button"
                    onClick={() => handleDownloadSingle('image/png')}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-800 py-2 text-xs font-medium text-zinc-100 hover:bg-zinc-700"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download Single Photo (300 DPI PNG)
                  </button>
                </div>
              </div>
            )}
          </aside>
        </div>
      )}

      <ApiKeyModal
        isOpen={isApiModalOpen}
        onClose={() => setIsApiModalOpen(false)}
        apiKey={apiKey}
        model={geminiModel}
        hasServerKey={hasServerKey}
        onSave={handleSaveApiSettings}
      />

      <WebcamModal
        isOpen={isWebcamOpen}
        onClose={() => setIsWebcamOpen(false)}
        onCapture={(dataUrl) => loadNewPhoto(dataUrl)}
      />
    </div>
  );
}

export default App;
