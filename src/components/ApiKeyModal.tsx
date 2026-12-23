import React from 'react';
import { RefreshCw, Settings, ShieldCheck, X } from 'lucide-react';
import type { AppUpdateStatusPayload } from '../types';

interface ApiKeyModalProps {
  isOpen: boolean;
  onClose: () => void;
  isWindowsDesktop: boolean;
  appVersion: string;
  updateStatus: AppUpdateStatusPayload;
  onCheckUpdates: () => void;
}

export const ApiKeyModal: React.FC<ApiKeyModalProps> = ({
  isOpen,
  onClose,
  isWindowsDesktop,
  appVersion,
  updateStatus,
  onCheckUpdates,
}) => {
  if (!isOpen) return null;

  return (
    <div className="studio-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="studio-modal-in w-full max-w-lg rounded-2xl border border-zinc-800 bg-zinc-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/20 text-indigo-400">
              <Settings className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-zinc-100">Settings</h2>
              <p className="text-xs text-zinc-400">Offline privacy &amp; app updates</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs text-emerald-200">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            <div>
              <div className="font-semibold text-emerald-300">100% Local &amp; Offline</div>
              <p className="mt-0.5 text-emerald-200/80">
                All photo editing, background removal, collage rendering, and exports run locally on
                your device with no external API keys required.
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold text-zinc-200">
                  <RefreshCw className="h-3.5 w-3.5 text-indigo-400" />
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

          <div className="flex justify-end border-t border-zinc-800 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl bg-indigo-600 px-5 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
