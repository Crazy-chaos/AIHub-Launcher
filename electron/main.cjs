const { app, BrowserWindow, ipcMain, shell, dialog, Tray, Menu, nativeImage } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const http = require('node:http');
const { pathToFileURL } = require('node:url');
const { spawn } = require('node:child_process');

const PROJECT_ROOT = path.resolve(__dirname, '..');
const SERVER_ENTRY = path.join(PROJECT_ROOT, 'server', 'index.mjs');
const STORE_ENTRY = path.join(PROJECT_ROOT, 'server', 'store.mjs');
const DIST_INDEX = path.join(PROJECT_ROOT, 'dist', 'index.html');
const SERVER_HOST = '127.0.0.1';
const SERVER_PORT = Number(process.env.PORT) || 18765;
const VITE_DEV_URL = process.env.VITE_DEV_SERVER_URL || '';

const APP_DATA_ROOT = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
const FALLBACK_CONFIG_PATH = path.join(APP_DATA_ROOT, 'AIHub-Launcher', 'config.json');

let mainWindow = null;
let tray = null;
let isQuitting = false;
let hasShownTrayBalloon = false;
let embeddedServerStop = null;
let embeddedGetSettings = null;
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

function resolveIconPath(preferIco = process.platform === 'win32') {
  const unpackedRoot = PROJECT_ROOT.replace(/app\.asar([\\/]?)$/i, 'app.asar.unpacked$1');
  const names = preferIco ? ['icon.ico', 'icon.png'] : ['icon.png', 'icon.ico'];
  const bases = [];

  if (app.isPackaged) {
    bases.push(path.join(unpackedRoot, 'build'));
    if (process.resourcesPath) {
      bases.push(path.join(process.resourcesPath, 'app.asar.unpacked', 'build'));
    }
  }
  bases.push(path.join(PROJECT_ROOT, 'build'));

  for (const base of bases) {
    for (const name of names) {
      const candidate = path.join(base, name);
      try {
        if (fs.existsSync(candidate)) {
          return candidate;
        }
      } catch {
        // continue
      }
    }
  }
  return '';
}

function shouldCloseToTray() {
  try {
    if (typeof embeddedGetSettings === 'function') {
      const settings = embeddedGetSettings();
      if (settings && typeof settings.closeToTray === 'boolean') {
        return settings.closeToTray;
      }
    }
  } catch {
    // fallback to disk config below
  }

  try {
    if (fs.existsSync(FALLBACK_CONFIG_PATH)) {
      const raw = JSON.parse(fs.readFileSync(FALLBACK_CONFIG_PATH, 'utf8'));
      if (raw?.settings && typeof raw.settings.closeToTray === 'boolean') {
        return raw.settings.closeToTray;
      }
    }
  } catch {
    // fallback to default true
  }

  return true;
}

function showAndFocusMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    void createMainWindow();
    return;
  }
  if (mainWindow.isMinimized()) {
    mainWindow.restore();
  }
  if (!mainWindow.isVisible()) {
    mainWindow.show();
  }
  mainWindow.focus();
}

function destroyTray() {
  if (tray && !tray.isDestroyed()) {
    try {
      tray.destroy();
    } catch {
      // ignore
    }
  }
  tray = null;
}

function quitApplication() {
  isQuitting = true;
  destroyTray();
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.close();
  }
  app.quit();
}

function triggerQuickLaunch(appId, displayName) {
  const payload = JSON.stringify({});
  const req = http.request(
    {
      hostname: SERVER_HOST,
      port: SERVER_PORT,
      path: `/api/apps/${encodeURIComponent(appId)}/launch`,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(payload),
      },
      timeout: 5000,
    },
    (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        try {
          const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
          if (parsed && parsed.ok === false && tray && !tray.isDestroyed() && process.platform === 'win32') {
            tray.displayBalloon({
              iconType: 'warning',
              title: `启动 ${displayName} 失败`,
              content: parsed.message || '请打开 AIHub Launcher 检查软件路径配置。',
            });
          }
        } catch {
          // ignore non-json response
        }
      });
    }
  );
  req.on('error', (err) => {
    console.warn(`[AIHub Tray] Failed to launch ${appId}:`, err?.message || err);
  });
  req.on('timeout', () => req.destroy());
  req.write(payload);
  req.end();
}

function setupTray() {
  if (tray && !tray.isDestroyed()) return tray;

  const iconPath = resolveIconPath(true);
  let trayImage = iconPath ? nativeImage.createFromPath(iconPath) : nativeImage.createEmpty();
  if (trayImage.isEmpty()) {
    const pngFallback = resolveIconPath(false);
    if (pngFallback) {
      trayImage = nativeImage.createFromPath(pngFallback);
    }
  }

  tray = new Tray(trayImage);
  tray.setToolTip('AIHub Launcher');

  const contextMenu = Menu.buildFromTemplate([
    {
      label: '显示主窗口',
      click: () => showAndFocusMainWindow(),
    },
    { type: 'separator' },
    {
      label: '启动 Antigravity',
      click: () => triggerQuickLaunch('antigravity', 'Antigravity'),
    },
    {
      label: '启动 ChatGPT',
      click: () => triggerQuickLaunch('chatgpt', 'ChatGPT'),
    },
    {
      label: '启动 WorkBuddy',
      click: () => triggerQuickLaunch('workbuddy', 'WorkBuddy'),
    },
    {
      label: '启动 Qoder',
      click: () => triggerQuickLaunch('qoder', 'Qoder'),
    },
    { type: 'separator' },
    {
      label: '退出 AIHub Launcher',
      click: () => quitApplication(),
    },
  ]);

  tray.setContextMenu(contextMenu);
  tray.on('click', () => showAndFocusMainWindow());
  tray.on('double-click', () => showAndFocusMainWindow());

  return tray;
}

app.on('second-instance', () => {
  showAndFocusMainWindow();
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
    const [serverMod, storeMod] = await Promise.all([
      import(pathToFileURL(SERVER_ENTRY).href),
      import(pathToFileURL(STORE_ENTRY).href).catch(() => null),
    ]);
    if (storeMod && typeof storeMod.getSettings === 'function') {
      embeddedGetSettings = storeMod.getSettings;
    }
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

  ipcMain.handle('window:quit', () => {
    quitApplication();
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
  const iconPath = resolveIconPath(true);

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

  mainWindow.on('close', (event) => {
    if (!isQuitting && shouldCloseToTray()) {
      event.preventDefault();
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.hide();
      }
      if (!hasShownTrayBalloon && tray && !tray.isDestroyed() && process.platform === 'win32') {
        hasShownTrayBalloon = true;
        try {
          tray.displayBalloon({
            iconType: 'info',
            title: 'AIHub Launcher',
            content: '已最小化到系统托盘后台运行，点击右下角图标可恢复窗口，右键可彻底退出。',
          });
        } catch {
          // ignore balloon failures on restricted Windows configs
        }
      }
      return;
    }

    isQuitting = true;
    destroyTray();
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
  setupTray();
  await createMainWindow();

  app.on('activate', async () => {
    showAndFocusMainWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    isQuitting = true;
    destroyTray();
    app.quit();
  }
});

app.on('before-quit', () => {
  isQuitting = true;
  destroyTray();
  void stopBackend();
});

app.on('will-quit', () => {
  destroyTray();
  if (spawnedServerProc && !spawnedServerProc.killed) {
    try {
      spawnedServerProc.kill();
    } catch {
      // ignore
    }
    spawnedServerProc = null;
  }
});
