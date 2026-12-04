const { app, BrowserWindow, ipcMain, shell, dialog } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const http = require('node:http');
const { pathToFileURL } = require('node:url');
const { spawn } = require('node:child_process');

const PROJECT_ROOT = path.resolve(__dirname, '..');
const SERVER_ENTRY = path.join(PROJECT_ROOT, 'server', 'index.mjs');
const DIST_INDEX = path.join(PROJECT_ROOT, 'dist', 'index.html');
const WINDOW_ICON = path.join(
  PROJECT_ROOT,
  'build',
  process.platform === 'win32' ? 'icon.ico' : 'icon.png'
);
const SERVER_HOST = '127.0.0.1';
const SERVER_PORT = Number(process.env.PORT) || 18765;
const VITE_DEV_URL = process.env.VITE_DEV_SERVER_URL || '';

let mainWindow = null;
let embeddedServerStop = null;
let spawnedServerProc = null;

// When explicitly launched on a non-default PORT (e.g. side-by-side testing),
// isolate Chromium userData so it does not collide with the primary 18765 instance lock.
if (process.env.PORT && SERVER_PORT !== 18765) {
  app.setPath('userData', path.join(app.getPath('temp'), `aihub-launcher-port-${SERVER_PORT}`));
}

// Single-instance lock
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
  process.exit(0);
}

app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
});

function checkHealth(port) {
  return new Promise((resolve) => {
    const req = http.get(
      {
        hostname: SERVER_HOST,
        port,
        path: '/api/health',
        timeout: 1200,
      },
      (res) => {
        res.resume();
        resolve(res.statusCode === 200);
      }
    );
    req.on('error', () => resolve(false));
    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function waitForServer(port, timeoutMs = 8000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await checkHealth(port)) return true;
    await new Promise((r) => setTimeout(r, 200));
  }
  return false;
}

async function ensureBackendRunning() {
  if (await checkHealth(SERVER_PORT)) {
    return true;
  }

  // Prefer importing the ESM server directly inside Electron's built-in Node runtime
  // (works seamlessly both in dev and when packaged inside app.asar with zero external node.exe required)
  try {
    const serverMod = await import(pathToFileURL(SERVER_ENTRY).href);
    if (typeof serverMod.startServer === 'function') {
      await serverMod.startServer({ host: SERVER_HOST, port: SERVER_PORT });
      embeddedServerStop = serverMod.stopServer || null;
      return true;
    }
  } catch (err) {
    console.warn(
      '[AIHub Electron] In-process server start failed, falling back to ELECTRON_RUN_AS_NODE child:',
      err?.message || err
    );
  }

  // Fallback: spawn Electron's own built-in Node runtime (supports app.asar, no external node.exe needed)
  try {
    spawnedServerProc = spawn(process.execPath, [SERVER_ENTRY], {
      cwd: app.isPackaged ? path.dirname(process.execPath) : PROJECT_ROOT,
      env: {
        ...process.env,
        ELECTRON_RUN_AS_NODE: '1',
        PORT: String(SERVER_PORT),
      },
      stdio: 'ignore',
      windowsHide: true,
    });
    spawnedServerProc.on('exit', () => {
      spawnedServerProc = null;
    });
    return await waitForServer(SERVER_PORT, 8000);
  } catch (err) {
    console.error('[AIHub Electron] Failed to start backend server:', err);
    return false;
  }
}

async function stopBackend() {
  if (embeddedServerStop) {
    try {
      await embeddedServerStop();
    } catch {
      // ignore
    }
    embeddedServerStop = null;
  }
  if (spawnedServerProc && !spawnedServerProc.killed) {
    try {
      spawnedServerProc.kill();
    } catch {
      // ignore
    }
    spawnedServerProc = null;
  }
}

function registerIpcHandlers() {
  ipcMain.handle('window:minimize', () => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.minimize();
  });

  ipcMain.handle('window:maximize', () => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.maximize();
  });

  ipcMain.handle('window:unmaximize', () => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.unmaximize();
  });

  ipcMain.handle('window:toggle-maximize', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return false;
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
      return false;
    }
    mainWindow.maximize();
    return true;
  });

  ipcMain.handle('window:close', () => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.close();
  });

  ipcMain.handle('window:is-maximized', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return false;
    return mainWindow.isMaximized();
  });

  ipcMain.handle('shell:open-external', async (_event, url) => {
    if (typeof url !== 'string' || !/^https?:\/\//i.test(url.trim())) {
      return false;
    }
    await shell.openExternal(url.trim());
    return true;
  });

  ipcMain.handle('dialog:select-file', async (_event, options) => {
    if (!mainWindow || mainWindow.isDestroyed()) return null;
    const result = await dialog.showOpenDialog(mainWindow, {
      title: options?.title || '选择可执行文件',
      properties: ['openFile'],
      filters: options?.filters || [
        { name: '可执行文件', extensions: ['exe', 'lnk', 'cmd', 'bat'] },
        { name: '所有文件', extensions: ['*'] },
      ],
    });
    if (result.canceled || !result.filePaths.length) return null;
    return result.filePaths[0];
  });

  ipcMain.handle('dialog:select-directory', async (_event, options) => {
    if (!mainWindow || mainWindow.isDestroyed()) return null;
    const result = await dialog.showOpenDialog(mainWindow, {
      title: options?.title || '选择文件夹',
      properties: ['openDirectory', 'createDirectory'],
    });
    if (result.canceled || !result.filePaths.length) return null;
    return result.filePaths[0];
  });

  ipcMain.handle('app:get-version', () => app.getVersion());
}

async function createMainWindow() {
  const backendReady = await ensureBackendRunning();

  const iconPath = fs.existsSync(WINDOW_ICON) ? WINDOW_ICON : undefined;

  mainWindow = new BrowserWindow({
    width: 1240,
    height: 820,
    minWidth: 980,
    minHeight: 640,
    frame: false,
    show: false,
    title: 'AIHub Launcher',
    ...(iconPath ? { icon: iconPath } : {}),
    backgroundColor: '#eef5fc',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.on('maximize', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('window:maximize-changed', true);
    }
  });

  mainWindow.on('unmaximize', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('window:maximize-changed', false);
    }
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  mainWindow.once('ready-to-show', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.show();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  if (VITE_DEV_URL) {
    await mainWindow.loadURL(VITE_DEV_URL);
  } else if (backendReady && fs.existsSync(DIST_INDEX)) {
    await mainWindow.loadURL(`http://${SERVER_HOST}:${SERVER_PORT}/`);
  } else if (fs.existsSync(DIST_INDEX)) {
    await mainWindow.loadFile(DIST_INDEX);
  } else {
    await mainWindow.loadURL(`http://${SERVER_HOST}:5179/`);
  }
}

app.whenReady().then(async () => {
  registerIpcHandlers();
  await createMainWindow();

  app.on('activate', async () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      await createMainWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  void stopBackend();
});

app.on('will-quit', () => {
  if (spawnedServerProc && !spawnedServerProc.killed) {
    try {
      spawnedServerProc.kill();
    } catch {
      // ignore
    }
    spawnedServerProc = null;
  }
});
