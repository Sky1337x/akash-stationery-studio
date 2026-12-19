import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  RefreshCw,
  Server,
  Settings,
  X,
} from 'lucide-react';
import { GEMINI_MODELS } from '../constants/presets';
import type { AppUpdateStatusPayload } from '../types';

interface ApiKeyModalProps {
  isOpen: boolean;
  onClose: () => void;
  apiKey: string;
  model: string;
  hasServerKey: boolean;
  onSave: (apiKey: string, model: string) => void;
  isWindowsDesktop: boolean;
  appVersion: string;
  updateStatus: AppUpdateStatusPayload;
  onCheckUpdates: () => void;
}

export const ApiKeyModal: React.FC<ApiKeyModalProps> = ({
  isOpen,
  onClose,
  apiKey,
  model,
  hasServerKey,
  onSave,
  isWindowsDesktop,
  appVersion,
  updateStatus,
  onCheckUpdates,
}) => {
  const [draftKey, setDraftKey] = useState(apiKey);
  const [draftModel, setDraftModel] = useState(model);
  const [customModel, setCustomModel] = useState(
    GEMINI_MODELS.some((m) => m.id === model) ? '' : model
  );
  const [showKey, setShowKey] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setDraftKey(apiKey);
    setDraftModel(model);
    setCustomModel(GEMINI_MODELS.some((m) => m.id === model) ? '' : model);
  }, [isOpen, apiKey, model]);

  if (!isOpen) return null;

  const isCustom = customModel.trim().length > 0;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const chosenModel = isCustom ? customModel.trim() : draftModel;
    onSave(draftKey.trim(), chosenModel);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl border border-zinc-800 bg-zinc-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/20 text-indigo-400">
              <Settings className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-zinc-100">Settings</h2>
              <p className="text-xs text-zinc-400">Gemini AI configuration &amp; app updates</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-4 p-5">
          {hasServerKey && (
            <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-300">
              <Server className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                A server-side <code className="font-mono">GEMINI_API_KEY</code> is configured in{' '}
                <code className="font-mono">.env</code>. Leaving the field below blank will use the
                server key automatically.
              </div>
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              Gemini API Key (saved locally in this browser)
            </label>
            <div className="relative">
              <input
                type={showKey ? 'text' : 'password'}
                value={draftKey}
                onChange={(e) => setDraftKey(e.target.value)}
                placeholder="AIzaSy..."
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 pr-10 text-sm text-zinc-100 placeholder-zinc-500 focus:border-indigo-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowKey((s) => !s)}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-zinc-400 hover:text-zinc-200"
              >
                {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <p className="mt-1.5 text-[11px] text-zinc-500">
              For public production deployment, set <code className="text-zinc-400">GEMINI_API_KEY</code>{' '}
              in your server environment instead of entering it in the browser.
            </p>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              Gemini Image Editing Model
            </label>
            <select
              value={draftModel}
              onChange={(e) => {
                setDraftModel(e.target.value);
                setCustomModel('');
              }}
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 focus:border-indigo-500 focus:outline-none"
            >
              {GEMINI_MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label} ({m.id})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              Custom Model Override (optional)
            </label>
            <input
              type="text"
              value={customModel}
              onChange={(e) => setCustomModel(e.target.value)}
              placeholder="e.g. gemini-2.5-flash-image"
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold text-zinc-200">
                  <KeyRound className="h-3.5 w-3.5 text-indigo-400" />
                  Application Updates
                </div>
                <p className="mt-0.5 text-[11px] text-zinc-400">
                  {updateStatus.message ||
                    (isWindowsDesktop
                      ? `Installed version v${appVersion} — checks GitHub Releases`
                      : `Web version v${appVersion} — Windows installer updates via GitHub`)}
                </p>
              </div>
              {isWindowsDesktop ? (
                <button
                  type="button"
                  onClick={onCheckUpdates}
                  disabled={
                    updateStatus.state === 'checking' || updateStatus.state === 'downloading'
                  }
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                    updateStatus.state === 'downloaded'
                      ? 'border-emerald-500/60 bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30'
                      : updateStatus.state === 'up-to-date'
                        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                        : updateStatus.state === 'error'
                          ? 'border-rose-500/40 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20'
                          : 'border-zinc-700 bg-zinc-800 text-zinc-100 hover:bg-zinc-700'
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
                          : 'Check for Updates'}
                </button>
              ) : (
                <a
                  href="https://sky1337x.github.io/akash-stationery-studio/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-700"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Get Windows App
                </a>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-zinc-800 pt-4">
            <button
              type="button"
              onClick={() => {
                setDraftKey('');
              }}
              className="text-xs text-zinc-400 hover:text-zinc-200"
            >
              Clear saved key
            </button>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-zinc-700 px-4 py-2 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Save Settings
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
