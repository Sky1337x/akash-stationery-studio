const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('akashDesktop', {
  platform: process.platform,
  isDesktop: true,
  openLegacyWindowsPrint: (dataUrl, filenamePrefix) =>
    ipcRenderer.invoke('open-legacy-windows-print', { dataUrl, filenamePrefix }),
  getAppVersion: () => ipcRenderer.invoke('get-app-version'),
  checkForUpdates: () => ipcRenderer.invoke('check-for-app-updates'),
  downloadUpdate: () => ipcRenderer.invoke('download-app-update'),
  installUpdate: () => ipcRenderer.invoke('install-app-update'),
  listCustomStickers: () => ipcRenderer.invoke('stickers:list'),
  saveCustomSticker: (name, dataUrl) =>
    ipcRenderer.invoke('stickers:save', { name, dataUrl }),
  deleteCustomSticker: (id) => ipcRenderer.invoke('stickers:delete', id),
  openCustomStickersFolder: () => ipcRenderer.invoke('stickers:open-folder'),
  listCustomBackgrounds: () => ipcRenderer.invoke('backgrounds:list'),
  saveCustomBackground: (name, dataUrl) =>
    ipcRenderer.invoke('backgrounds:save', { name, dataUrl }),
  deleteCustomBackground: (id) => ipcRenderer.invoke('backgrounds:delete', id),
  openCustomBackgroundsFolder: () => ipcRenderer.invoke('backgrounds:open-folder'),
  onUpdateStatus: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('app-update-status', listener);
    return () => ipcRenderer.removeListener('app-update-status', listener);
  },
});
