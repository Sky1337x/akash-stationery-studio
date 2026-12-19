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
  onUpdateStatus: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('app-update-status', listener);
    return () => ipcRenderer.removeListener('app-update-status', listener);
  },
});
