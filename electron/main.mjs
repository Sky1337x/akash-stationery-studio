import { app, BrowserWindow, ipcMain, session, shell } from 'electron';
import updaterPkg from 'electron-updater';
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer } from '../server/index.mjs';

const { autoUpdater } = updaterPkg;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const PREFERRED_PORT = 47832;

let mainWindow = null;
let httpServer = null;

// Keep a single desktop instance running
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}

async function bootLocalServer() {
  try {
    return await startServer({
      port: PREFERRED_PORT,
      host: '127.0.0.1',
      distDir: DIST_DIR,
    });
  } catch (err) {
    if (err && err.code === 'EADDRINUSE') {
      // Fallback to OS-assigned free port if 47832 is busy
      return await startServer({
        port: 0,
        host: '127.0.0.1',
        distDir: DIST_DIR,
      });
    }
    throw err;
  }
}

async function createWindow() {
  const { server, port } = await bootLocalServer();
  httpServer = server;

  // Allow webcam permission cleanly for shop camera capture
  session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    if (permission === 'media' || permission === 'camera') {
      callback(true);
      return;
    }
    callback(false);
  });

  const windowIconPath = [
    path.join(DIST_DIR, 'logo.png'),
    path.join(ROOT_DIR, 'build', 'icon.png'),
    path.join(ROOT_DIR, 'public', 'logo.png'),
  ].find((p) => fs.existsSync(p));

  mainWindow = new BrowserWindow({
    width: 1380,
    height: 880,
    minWidth: 1024,
    minHeight: 700,
    title: 'Akash Stationery Studio',
    icon: windowIconPath,
    backgroundColor: '#09090b',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  await mainWindow.loadURL(`http://127.0.0.1:${port}`);
}

function cleanupStalePrintFiles() {
  try {
    const tmpDir = os.tmpdir();
    const cutoff = Date.now() - 30 * 60 * 1000;
    for (const name of fs.readdirSync(tmpDir)) {
      if (!name.startsWith('akash-print-')) continue;
      const fullPath = path.join(tmpDir, name);
      const stat = fs.statSync(fullPath);
      if (stat.mtimeMs < cutoff) {
        fs.unlinkSync(fullPath);
      }
    }
  } catch {
    // Ignore cleanup errors
  }
}

ipcMain.handle('open-legacy-windows-print', async (_event, payload) => {
  if (process.platform !== 'win32') {
    return { ok: false, error: 'Legacy Windows Print Pictures dialog is only available on Windows.' };
  }

  const dataUrl = typeof payload?.dataUrl === 'string' ? payload.dataUrl : '';
  const match = dataUrl.match(/^data:image\/(png|jpeg|jpg);base64,(.+)$/);
  if (!match) {
    return { ok: false, error: 'Invalid image payload for printing.' };
  }

  cleanupStalePrintFiles();

  const ext = match[1] === 'png' ? 'png' : 'jpg';
  const rawPrefix = typeof payload?.filenamePrefix === 'string' ? payload.filenamePrefix : 'photo';
  const safePrefix = rawPrefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'photo';
  const id = crypto.randomBytes(6).toString('hex');
  const tmpDir = os.tmpdir();
  const imgPath = path.join(tmpDir, `akash-print-${safePrefix}-${id}.${ext}`);
  const vbsPath = path.join(tmpDir, `akash-print-${safePrefix}-${id}.vbs`);

  try {
    const buffer = Buffer.from(match[2], 'base64');
    fs.writeFileSync(imgPath, buffer);

    const safeVbsImgPath = imgPath.replace(/"/g, '""');
    const vbsScript = [
      'Set v = CreateObject("WIA.Vector")',
      `v.Add "${safeVbsImgPath}"`,
      'Set d = CreateObject("WIA.CommonDialog")',
      'd.ShowPhotoPrintingWizard v',
      '',
    ].join('\r\n');
    fs.writeFileSync(vbsPath, vbsScript, 'ascii');

    const wscriptExe = path.join(
      process.env.SystemRoot || 'C:\\Windows',
      'System32',
      'wscript.exe'
    );

    await new Promise((resolve, reject) => {
      const child = spawn(wscriptExe, ['//B', '//Nologo', vbsPath], {
        detached: false,
        windowsHide: false,
        stdio: 'ignore',
      });

      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          resolve(true);
        }
      }, 250);

      child.once('error', (err) => {
        clearTimeout(timer);
        if (!settled) {
          settled = true;
          reject(err);
        }
      });

      child.once('exit', () => {
        clearTimeout(timer);
        try {
          if (fs.existsSync(vbsPath)) fs.unlinkSync(vbsPath);
        } catch {
          // Ignore cleanup errors
        }
        setTimeout(() => {
          try {
            if (fs.existsSync(imgPath)) fs.unlinkSync(imgPath);
          } catch {
            // Ignore cleanup errors
          }
        }, 20000);
        if (!settled) {
          settled = true;
          resolve(true);
        }
      });
    });

    return { ok: true };
  } catch (err) {
    try {
      if (fs.existsSync(vbsPath)) fs.unlinkSync(vbsPath);
      if (fs.existsSync(imgPath)) fs.unlinkSync(imgPath);
    } catch {
      // Ignore cleanup errors
    }
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to launch Windows Print Pictures dialog.',
    };
  }
});

function sendUpdateStatus(payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('app-update-status', payload);
  }
}

autoUpdater.autoDownload = false;
autoUpdater.autoInstallOnAppQuit = true;

autoUpdater.on('checking-for-update', () => {
  sendUpdateStatus({ state: 'checking', message: 'Checking GitHub for updates...' });
});

autoUpdater.on('update-available', (info) => {
  sendUpdateStatus({
    state: 'available',
    version: info?.version,
    message: `Update v${info?.version || ''} available`,
  });
});

autoUpdater.on('update-not-available', (info) => {
  sendUpdateStatus({
    state: 'up-to-date',
    version: info?.version || app.getVersion(),
    message: `You are on the latest version (v${app.getVersion()})`,
  });
});

autoUpdater.on('download-progress', (progress) => {
  sendUpdateStatus({
    state: 'downloading',
    percent: Math.round(progress?.percent || 0),
    message: `Downloading update (${Math.round(progress?.percent || 0)}%)...`,
  });
});

autoUpdater.on('update-downloaded', (info) => {
  sendUpdateStatus({
    state: 'downloaded',
    version: info?.version,
    message: `v${info?.version || ''} ready to install`,
  });
});

autoUpdater.on('error', (err) => {
  sendUpdateStatus({
    state: 'error',
    message: err instanceof Error ? err.message : 'Update check failed.',
  });
});

ipcMain.handle('get-app-version', () => app.getVersion());

ipcMain.handle('check-for-app-updates', async () => {
  if (!app.isPackaged) {
    const msg = 'In-app updates apply to the packaged Windows installer version.';
    sendUpdateStatus({ state: 'error', message: msg });
    return { ok: false, error: msg };
  }
  if (process.env.PORTABLE_EXECUTABLE_DIR) {
    const msg = 'Portable EXE cannot auto-update; please use the Windows Setup installer.';
    sendUpdateStatus({ state: 'error', message: msg });
    return { ok: false, error: msg };
  }
  try {
    const result = await autoUpdater.checkForUpdates();
    return { ok: true, version: result?.updateInfo?.version };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to check for updates.';
    sendUpdateStatus({ state: 'error', message: msg });
    return { ok: false, error: msg };
  }
});

ipcMain.handle('download-app-update', async () => {
  try {
    await autoUpdater.downloadUpdate();
    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to download update.';
    sendUpdateStatus({ state: 'error', message: msg });
    return { ok: false, error: msg };
  }
});

ipcMain.handle('install-app-update', () => {
  setImmediate(() => autoUpdater.quitAndInstall());
  return { ok: true };
});

// Persistent custom assets folders inside Windows %APPDATA%\Akash Stationery Studio
function getAssetDir(folderName) {
  const dir = path.join(app.getPath('userData'), folderName);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

function getAssetManifestPath(dir) {
  return path.join(dir, 'manifest.json');
}

function readAssetManifest(dir) {
  const manifestPath = getAssetManifestPath(dir);
  if (!fs.existsSync(manifestPath)) return [];
  try {
    const raw = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

function writeAssetManifest(dir, entries) {
  fs.writeFileSync(getAssetManifestPath(dir), JSON.stringify(entries, null, 2), 'utf8');
}

const MIME_TO_EXT = {
  'image/png': 'png',
  'image/svg+xml': 'svg',
  'image/webp': 'webp',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/gif': 'gif',
};

const EXT_TO_MIME = {
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
};

function registerAssetIpc(channelPrefix, folderName, idPrefix, fallbackName) {
  ipcMain.handle(`${channelPrefix}:list`, () => {
    try {
      const dir = getAssetDir(folderName);
      const entries = readAssetManifest(dir);
      const results = [];
      for (const entry of entries) {
        if (!entry || typeof entry.fileName !== 'string') continue;
        const safeName = path.basename(entry.fileName);
        const filePath = path.join(dir, safeName);
        if (!fs.existsSync(filePath)) continue;
        const ext = path.extname(safeName).toLowerCase();
        const mimeType = entry.mimeType || EXT_TO_MIME[ext] || 'image/png';
        const base64 = fs.readFileSync(filePath).toString('base64');
        results.push({
          id: String(entry.id || safeName),
          name: String(entry.name || fallbackName),
          mimeType,
          dataUrl: `data:${mimeType};base64,${base64}`,
        });
      }
      return results;
    } catch {
      return [];
    }
  });

  ipcMain.handle(`${channelPrefix}:save`, (_event, payload) => {
    try {
      const dataUrl = typeof payload?.dataUrl === 'string' ? payload.dataUrl : '';
      const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
      if (!match) {
        return { ok: false, error: 'Unsupported image format.' };
      }
      const mimeType = match[1].toLowerCase();
      const ext = MIME_TO_EXT[mimeType];
      if (!ext) {
        return { ok: false, error: 'Unsupported image file type.' };
      }

      const dir = getAssetDir(folderName);
      const id = `${idPrefix}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
      const fileName = `${id}.${ext}`;
      const filePath = path.join(dir, fileName);
      fs.writeFileSync(filePath, Buffer.from(match[2], 'base64'));

      const rawName = typeof payload?.name === 'string' ? payload.name.trim() : fallbackName;
      const name = rawName.slice(0, 40) || fallbackName;
      const manifest = readAssetManifest(dir);
      manifest.push({ id, name, fileName, mimeType, createdAt: Date.now() });
      writeAssetManifest(dir, manifest);

      return {
        ok: true,
        item: {
          id,
          name,
          mimeType,
          dataUrl: `data:${mimeType};base64,${match[2]}`,
        },
      };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : `Failed to save ${fallbackName.toLowerCase()}.`,
      };
    }
  });

  ipcMain.handle(`${channelPrefix}:delete`, (_event, id) => {
    try {
      const targetId = String(id || '');
      if (!targetId) return { ok: false };
      const dir = getAssetDir(folderName);
      const manifest = readAssetManifest(dir);
      const keep = [];
      for (const entry of manifest) {
        if (String(entry.id) === targetId) {
          const safeName = path.basename(String(entry.fileName || ''));
          const filePath = path.join(dir, safeName);
          if (safeName && fs.existsSync(filePath)) {
            fs.unlinkSync(filePath);
          }
        } else {
          keep.push(entry);
        }
      }
      writeAssetManifest(dir, keep);
      return { ok: true };
    } catch {
      return { ok: false };
    }
  });

  ipcMain.handle(`${channelPrefix}:open-folder`, async () => {
    try {
      const dir = getAssetDir(folderName);
      await shell.openPath(dir);
      return { ok: true, path: dir };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to open folder.',
      };
    }
  });
}

registerAssetIpc('stickers', 'custom-stickers', 'stk', 'Sticker');
registerAssetIpc('backgrounds', 'custom-backgrounds', 'bg', 'Background');

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (httpServer) {
    httpServer.close();
    httpServer = null;
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});
