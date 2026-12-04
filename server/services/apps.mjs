import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFile, execFileSync, spawn } from 'node:child_process';
import { promisify } from 'node:util';

import {
  MANAGED_PLUGINS_ROOT,
  pathExists,
  scanWindowsShortcuts,
  getStoredApps,
  getStoredAppById,
  saveAppConfig,
  deleteAppConfig,
  addActivityLog,
} from '../store.mjs';

const execFileAsync = promisify(execFile);

const PROCESS_CACHE_TTL_MS = 1500;
const GENERIC_SHELL_NAMES = new Set([
  'cmd',
  'powershell',
  'pwsh',
  'wt',
  'windowsterminal',
  'conhost',
  'explorer',
  'node',
  'npm',
  'npx',
]);

let processSnapshotCache = {
  timestamp: 0,
  processes: [],
};

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function normalizeProcName(name) {
  return String(name || '')
    .trim()
    .replace(/\.exe$/i, '')
    .toLowerCase();
}

function parseCsvLine(line) {
  const fields = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      fields.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  fields.push(current);
  return fields;
}

/**
 * Query running Windows processes quickly using `tasklist /FO CSV /NH` (~40-80ms),
 * with PowerShell Get-Process fallback. Results are cached for 1.5s.
 */
async function getRunningProcesses(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && now - processSnapshotCache.timestamp < PROCESS_CACHE_TTL_MS) {
    return processSnapshotCache.processes;
  }

  if (process.platform !== 'win32') {
    processSnapshotCache = { timestamp: now, processes: [] };
    return [];
  }

  let processes = [];

  try {
    const { stdout } = await execFileAsync('tasklist', ['/FO', 'CSV', '/NH'], {
      encoding: 'utf8',
      timeout: 5000,
      maxBuffer: 8 * 1024 * 1024,
      windowsHide: true,
    });

    const lines = stdout.split(/\r?\n/);
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || !line.startsWith('"')) continue;
      const cols = parseCsvLine(line);
      if (cols.length < 5) continue;
      const imageName = cols[0].trim();
      const pid = Number.parseInt(cols[1].replace(/[^\d]/g, ''), 10);
      const memKb = Number.parseInt(cols[4].replace(/[^\d]/g, ''), 10) || 0;
      if (!imageName || !Number.isFinite(pid)) continue;
      processes.push({
        name: imageName,
        normName: normalizeProcName(imageName),
        pid,
        memoryMb: memKb / 1024,
      });
    }
  } catch {
    // Fallback to PowerShell Get-Process
    try {
      const { stdout } = await execFileAsync(
        'powershell.exe',
        [
          '-NoProfile',
          '-NonInteractive',
          '-ExecutionPolicy',
          'Bypass',
          '-Command',
          'Get-Process | Select-Object ProcessName, Id, WorkingSet64 | ConvertTo-Json -Compress',
        ],
        {
          encoding: 'utf8',
          timeout: 6000,
          maxBuffer: 8 * 1024 * 1024,
          windowsHide: true,
        }
      );
      const trimmed = stdout.trim();
      if (trimmed) {
        const parsed = JSON.parse(trimmed);
        const list = Array.isArray(parsed) ? parsed : [parsed];
        for (const item of list) {
          if (!item || !item.ProcessName) continue;
          processes.push({
            name: `${item.ProcessName}.exe`,
            normName: normalizeProcName(item.ProcessName),
            pid: Number(item.Id) || 0,
            memoryMb: (Number(item.WorkingSet64) || 0) / (1024 * 1024),
          });
        }
      }
    } catch {
      processes = [];
    }
  }

  processSnapshotCache = {
    timestamp: Date.now(),
    processes,
  };
  return processes;
}

function invalidateProcessCache() {
  processSnapshotCache.timestamp = 0;
}

/**
 * Dynamically re-check Claude Code CLI installation in case user just installed it.
 */
function detectClaudeCliPath() {
  const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
  const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  const userHome = os.homedir();

  const candidates = [
    path.join(appData, 'npm', 'claude.cmd'),
    path.join(appData, 'npm', 'claude.exe'),
    path.join(userHome, '.local', 'bin', 'claude.exe'),
    path.join(localAppData, 'Programs', 'claude-code', 'claude.exe'),
  ];

  for (const candidate of candidates) {
    if (pathExists(candidate)) return candidate;
  }

  if (process.platform === 'win32') {
    try {
      const out = execFileSync('where.exe', ['claude'], {
        encoding: 'utf8',
        timeout: 2500,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'ignore'],
      });
      const found = out
        .split(/\r?\n/)
        .map((line) => line.trim())
        .find((line) => line && pathExists(line));
      if (found) return found;
    } catch {
      // claude not on PATH
    }
  }

  return '';
}

function countPluginsInDir(pluginDir) {
  if (!pluginDir || !fs.existsSync(pluginDir)) return 0;
  try {
    const entries = fs.readdirSync(pluginDir, { withFileTypes: true });
    let count = 0;
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      if (entry.name.startsWith('.')) continue;
      count++;
    }
    return count;
  } catch {
    return 0;
  }
}

function getCandidateProcessNames(app) {
  const names = new Set();
  if (Array.isArray(app.processNames)) {
    for (const pn of app.processNames) {
      const norm = normalizeProcName(pn);
      if (norm && !GENERIC_SHELL_NAMES.has(norm)) {
        names.add(norm);
      }
    }
  }
  if (app.executablePath) {
    const base = normalizeProcName(path.basename(app.executablePath, path.extname(app.executablePath)));
    if (base && !GENERIC_SHELL_NAMES.has(base)) {
      names.add(base);
    }
  }
  return names;
}

function resolveDetectedSource(app, installed, shortcuts) {
  if (!installed) return 'missing';
  if (!app.builtin) return 'configured';
  const normExe = path.normalize(app.executablePath).toLowerCase();
  if (
    Array.isArray(shortcuts) &&
    shortcuts.some((s) => s?.target && path.normalize(s.target).toLowerCase() === normExe)
  ) {
    return 'shortcut';
  }
  return 'auto';
}

function enrichAppWithStatus(app, processes, shortcuts, checkedAt) {
  let effectiveExe = app.executablePath || '';
  let installed = Boolean(effectiveExe && pathExists(effectiveExe));

  // If Claude Code was not detected at startup, re-check lazily on refresh
  if (!installed && app.id === 'claudecode') {
    const detected = detectClaudeCliPath();
    if (detected) {
      effectiveExe = detected;
      installed = true;
      try {
        saveAppConfig({ id: app.id, executablePath: detected });
      } catch {
        // non-fatal
      }
    }
  }

  const candidateNames = getCandidateProcessNames({ ...app, executablePath: effectiveExe });
  const matched = processes.filter((p) => candidateNames.has(p.normName));
  const pids = matched.map((p) => p.pid);
  const totalMemoryMb = matched.reduce((sum, p) => sum + p.memoryMb, 0);
  const running = pids.length > 0;
  const status = !installed ? 'not_installed' : running ? 'running' : 'stopped';

  return {
    ...app,
    executablePath: effectiveExe,
    installed,
    status,
    detectedSource: resolveDetectedSource(
      { ...app, executablePath: effectiveExe },
      installed,
      shortcuts
    ),
    running,
    pids,
    memoryMb: Math.round(totalMemoryMb * 10) / 10,
    processCount: pids.length,
    pluginCount: app.supportsPlugins ? countPluginsInDir(app.pluginDir) : 0,
    lastCheckedAt: checkedAt,
  };
}

/**
 * Return all built-in + custom apps merged with live installation, process, and plugin status.
 */
export async function getAppsWithStatus({ forceRefresh = false } = {}) {
  const [processes, apps] = await Promise.all([
    getRunningProcesses(forceRefresh),
    Promise.resolve(getStoredApps()),
  ]);
  const shortcuts = scanWindowsShortcuts(false);
  const checkedAt = new Date().toISOString();

  return apps.map((app) => enrichAppWithStatus(app, processes, shortcuts, checkedAt));
}

export async function getAppWithStatusById(id, { forceRefresh = false } = {}) {
  const apps = await getAppsWithStatus({ forceRefresh });
  return apps.find((a) => a.id === id) || null;
}

/**
 * Add a custom app or update an existing built-in/custom app config.
 */
export async function addOrUpdateApp(input) {
  const saved = saveAppConfig(input || {});
  invalidateProcessCache();
  const withStatus = await getAppWithStatusById(saved.id, { forceRefresh: true });
  return withStatus || saved;
}

/**
 * Remove a user-added custom app (built-in apps are protected by store.mjs).
 */
export async function removeCustomApp(id) {
  const result = deleteAppConfig(id);
  invalidateProcessCache();
  return result;
}

function buildEffectiveLaunchArgs(app, extraArgs) {
  const args = [];
  if (app.launchArgsEnabled && Array.isArray(app.launchArgs)) {
    for (const arg of app.launchArgs) {
      const trimmed = String(arg || '').trim();
      if (trimmed) args.push(trimmed);
    }
  }
  if (Array.isArray(extraArgs)) {
    for (const arg of extraArgs) {
      const trimmed = String(arg || '').trim();
      if (trimmed) args.push(trimmed);
    }
  } else if (typeof extraArgs === 'string' && extraArgs.trim()) {
    args.push(...extraArgs.trim().split(/\s+/));
  }
  return args;
}

function hasWindowsTerminal() {
  if (process.platform !== 'win32') return false;
  try {
    execFileSync('where.exe', ['wt.exe'], {
      encoding: 'utf8',
      timeout: 1500,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return true;
  } catch {
    return false;
  }
}

function psSingleQuote(str) {
  return `'${String(str).replace(/'/g, "''")}'`;
}

/**
 * Launch an installed desktop or CLI app in a detached process.
 */
export async function launchApp(id, { extraArgs } = {}) {
  const app = getStoredAppById(id);
  if (!app) {
    return {
      ok: false,
      appId: id,
      action: 'launch',
      message: `未找到软件：${id}`,
    };
  }

  let exePath = app.executablePath || '';
  if (!exePath && app.id === 'claudecode') {
    exePath = detectClaudeCliPath();
    if (exePath) {
      saveAppConfig({ id: app.id, executablePath: exePath });
    }
  }

  if (!exePath || !pathExists(exePath)) {
    const hint = app.installCommand
      ? `可点击“一键安装”或在终端运行 ${app.installCommand}`
      : app.downloadUrl
        ? '可点击“前往安装”下载，或点击“编辑路径”手动指定可执行文件'
        : '请点击“编辑路径”指定有效的可执行文件路径';
    return {
      ok: false,
      appId: id,
      action: 'launch',
      message: `${app.name} 尚未安装或路径无效。${hint}`,
    };
  }

  const args = buildEffectiveLaunchArgs(app, extraArgs);
  const cwd =
    app.workingDir && fs.existsSync(app.workingDir)
      ? app.workingDir
      : fs.existsSync(path.dirname(exePath))
        ? path.dirname(exePath)
        : os.homedir();

  try {
    let child;
    const lowerExe = exePath.toLowerCase();
    const isWindowsAppsAlias = lowerExe.includes('\\microsoft\\windowsapps\\');
    const isShortcutOrBatch =
      lowerExe.endsWith('.lnk') || lowerExe.endsWith('.bat') || lowerExe.endsWith('.cmd');

    if (app.kind === 'cli') {
      // Launch CLI tools (e.g. Claude Code) in an interactive terminal window
      const argFragment = args.length > 0 ? ' ' + args.map(psSingleQuote).join(' ') : '';
      const psCmd = `& ${psSingleQuote(exePath)}${argFragment}`;

      if (hasWindowsTerminal()) {
        child = spawn(
          'wt.exe',
          ['-d', cwd, '--title', app.name, 'powershell.exe', '-NoExit', '-Command', psCmd],
          {
            cwd,
            detached: true,
            stdio: 'ignore',
            windowsHide: false,
          }
        );
      } else {
        child = spawn(
          'cmd.exe',
          ['/c', 'start', app.name, 'powershell.exe', '-NoExit', '-Command', psCmd],
          {
            cwd,
            detached: true,
            stdio: 'ignore',
            windowsHide: true,
          }
        );
      }
    } else if (isWindowsAppsAlias || isShortcutOrBatch) {
      // WindowsApps MSIX execution aliases & .lnk shortcuts launch most reliably through cmd start
      child = spawn('cmd.exe', ['/c', 'start', '', exePath, ...args], {
        cwd,
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
      });
    } else {
      child = spawn(exePath, args, {
        cwd,
        detached: true,
        stdio: 'ignore',
        windowsHide: false,
      });
    }

    const launchError = await new Promise((resolve) => {
      let settled = false;
      const done = (err) => {
        if (!settled) {
          settled = true;
          resolve(err || null);
        }
      };
      child.once('error', done);
      setTimeout(() => done(null), 250);
    });

    if (launchError) {
      throw launchError;
    }

    child.unref();
    invalidateProcessCache();

    const argsSummary = args.length > 0 ? `（参数：${args.join(' ')}）` : '';
    addActivityLog('app', 'success', `已启动 ${app.name}${argsSummary}`, exePath);

    // Wait briefly so status refresh can pick up the new process
    await sleep(600);
    const updatedApp = await getAppWithStatusById(id, { forceRefresh: true });

    return {
      ok: true,
      appId: id,
      action: 'launch',
      pid: child.pid || updatedApp?.pids?.[0],
      path: exePath,
      message: `已启动 ${app.name}${argsSummary}`,
      app: updatedApp || undefined,
    };
  } catch (err) {
    const errMsg = err?.message || String(err);
    addActivityLog('app', 'error', `启动 ${app.name} 失败`, errMsg);
    return {
      ok: false,
      appId: id,
      action: 'launch',
      path: exePath,
      message: `启动 ${app.name} 失败：${errMsg}`,
    };
  }
}

async function runTaskkill(pids, force = false) {
  const args = [];
  if (force) args.push('/F');
  args.push('/T');
  for (const pid of pids) {
    args.push('/PID', String(pid));
  }
  try {
    const { stdout, stderr } = await execFileAsync('taskkill.exe', args, {
      encoding: 'utf8',
      timeout: 8000,
      windowsHide: true,
    });
    return { ok: true, output: `${stdout || ''}\n${stderr || ''}`.trim() };
  } catch (err) {
    return {
      ok: false,
      output: `${err?.stdout || ''}\n${err?.stderr || ''}\n${err?.message || ''}`.trim(),
    };
  }
}

/**
 * Stop a running app gracefully via taskkill, falling back to /F if needed.
 */
export async function stopApp(id, { force = false } = {}) {
  const current = await getAppWithStatusById(id, { forceRefresh: true });
  if (!current) {
    return {
      ok: false,
      appId: id,
      action: 'stop',
      message: `未找到软件：${id}`,
    };
  }

  if (!current.running || current.pids.length === 0) {
    return {
      ok: true,
      appId: id,
      action: 'stop',
      message: `${current.name} 当前未运行`,
      app: current,
    };
  }

  const logs = [];
  logs.push(`检测到 ${current.name} 运行中（${current.pids.length} 个进程：${current.pids.join(', ')}）`);

  if (!force) {
    logs.push('正在尝试温和关闭进程...');
    const graceful = await runTaskkill(current.pids, false);
    if (graceful.output) logs.push(graceful.output);

    // Poll up to 2.5s for clean exit
    for (let i = 0; i < 5; i++) {
      await sleep(500);
      const check = await getAppWithStatusById(id, { forceRefresh: true });
      if (!check?.running) {
        invalidateProcessCache();
        addActivityLog('app', 'info', `已停止 ${current.name}`);
        return {
          ok: true,
          appId: id,
          action: 'stop',
          message: `已停止 ${current.name}`,
          logs,
          app: check,
        };
      }
    }
    logs.push('温和关闭超时，切换为强制结束进程树 (/F /T)...');
  } else {
    logs.push('正在强制结束进程树 (/F /T)...');
  }

  const stillAlive = await getAppWithStatusById(id, { forceRefresh: true });
  const targetPids = stillAlive?.pids?.length ? stillAlive.pids : current.pids;
  const forced = await runTaskkill(targetPids, true);
  if (forced.output) logs.push(forced.output);

  for (let i = 0; i < 4; i++) {
    await sleep(400);
    const check = await getAppWithStatusById(id, { forceRefresh: true });
    if (!check?.running) {
      invalidateProcessCache();
      addActivityLog('app', 'info', `已停止 ${current.name}`);
      return {
        ok: true,
        appId: id,
        action: 'stop',
        message: `已停止 ${current.name}`,
        logs,
        app: check,
      };
    }
  }

  const finalCheck = await getAppWithStatusById(id, { forceRefresh: true });
  addActivityLog('app', 'warn', `未能完全停止 ${current.name}`, `剩余进程：${finalCheck?.pids?.join(', ')}`);
  return {
    ok: false,
    appId: id,
    action: 'stop',
    message: `未能完全停止 ${current.name}，可能有权限更高的残留进程，请手动关闭。`,
    logs,
    app: finalCheck || undefined,
  };
}

/**
 * Restart an app: stop if running -> wait for exit -> relaunch.
 */
export async function restartApp(id, { force = false } = {}) {
  const current = await getAppWithStatusById(id, { forceRefresh: true });
  if (!current) {
    return {
      ok: false,
      appId: id,
      action: 'restart',
      message: `未找到软件：${id}`,
    };
  }

  const logs = [];
  if (current.running) {
    const stopRes = await stopApp(id, { force });
    if (stopRes.logs) logs.push(...stopRes.logs);
    if (!stopRes.ok) {
      return {
        ok: false,
        appId: id,
        action: 'restart',
        message: `重启中止：${stopRes.message}`,
        logs,
        app: stopRes.app,
      };
    }
    await sleep(500);
  } else {
    logs.push(`${current.name} 当前未运行，将直接启动`);
  }

  const launchRes = await launchApp(id);
  if (launchRes.logs) logs.push(...launchRes.logs);
  return {
    ok: launchRes.ok,
    appId: id,
    action: 'restart',
    pid: launchRes.pid,
    path: launchRes.path,
    message: launchRes.ok ? `已重启 ${current.name}` : `重启失败：${launchRes.message}`,
    logs,
    app: launchRes.app,
  };
}

/**
 * Open app installation directory or plugin directory in Windows Explorer.
 */
export async function openAppDir(id, target = 'install') {
  const app = getStoredAppById(id);
  if (!app) {
    return {
      ok: false,
      appId: id,
      action: 'open-dir',
      message: `未找到软件：${id}`,
    };
  }

  let dirPath = '';
  if (target === 'plugins') {
    dirPath = app.pluginDir || path.join(MANAGED_PLUGINS_ROOT, app.id);
    if (!fs.existsSync(dirPath)) {
      try {
        fs.mkdirSync(dirPath, { recursive: true });
      } catch (err) {
        return {
          ok: false,
          appId: id,
          action: 'open-dir',
          path: dirPath,
          message: `无法创建插件目录：${err?.message || err}`,
        };
      }
    }
  } else {
    if (app.executablePath && pathExists(app.executablePath)) {
      dirPath = path.dirname(app.executablePath);
    } else if (app.workingDir && fs.existsSync(app.workingDir)) {
      dirPath = app.workingDir;
    }
  }

  if (!dirPath || !fs.existsSync(dirPath)) {
    return {
      ok: false,
      appId: id,
      action: 'open-dir',
      path: dirPath,
      message: target === 'plugins' ? `${app.name} 的插件目录不存在` : `${app.name} 尚未安装或安装目录不存在`,
    };
  }

  try {
    const child = spawn('explorer.exe', [dirPath], {
      detached: true,
      stdio: 'ignore',
      windowsHide: false,
    });
    child.unref();
    addActivityLog(
      'app',
      'info',
      `已打开 ${app.name} 的${target === 'plugins' ? '插件' : '安装'}目录`,
      dirPath
    );
    return {
      ok: true,
      appId: id,
      action: 'open-dir',
      path: dirPath,
      message: `已在资源管理器中打开：${dirPath}`,
    };
  } catch (err) {
    return {
      ok: false,
      appId: id,
      action: 'open-dir',
      path: dirPath,
      message: `打开目录失败：${err?.message || err}`,
    };
  }
}

/**
 * Install an uninstalled app:
 * - For CLI apps with `installCommand` (e.g. Claude Code -> `npm install -g @anthropic-ai/claude-code`),
 *   runs the install command directly and updates the detected binary path.
 * - For desktop apps with `downloadUrl`, opens the official download URL in the default browser.
 */
export async function installApp(id) {
  const app = getStoredAppById(id);
  if (!app) {
    return {
      ok: false,
      appId: id,
      action: 'install',
      message: `未找到软件：${id}`,
      logs: [],
    };
  }

  const logs = [];

  if (app.installCommand && app.installCommand.trim()) {
    const command = app.installCommand.trim();
    logs.push(`开始执行安装命令：${command}`);
    addActivityLog('app', 'info', `正在安装 ${app.name}...`, command);

    try {
      const { stdout, stderr } = await execFileAsync('cmd.exe', ['/d', '/s', '/c', command], {
        encoding: 'utf8',
        timeout: 180000,
        maxBuffer: 8 * 1024 * 1024,
        windowsHide: true,
      });

      if (stdout && stdout.trim()) {
        logs.push(...stdout.trim().split(/\r?\n/).slice(-30));
      }
      if (stderr && stderr.trim()) {
        logs.push(...stderr.trim().split(/\r?\n/).slice(-15));
      }

      let detectedPath = '';
      if (app.id === 'claudecode') {
        detectedPath = detectClaudeCliPath();
      }
      if (detectedPath) {
        saveAppConfig({ id: app.id, executablePath: detectedPath });
        logs.push(`已自动检测到可执行文件：${detectedPath}`);
      }

      invalidateProcessCache();
      const updatedApp = await getAppWithStatusById(id, { forceRefresh: true });
      addActivityLog('app', 'success', `已成功安装 ${app.name}`, detectedPath || command);

      return {
        ok: true,
        appId: id,
        action: 'install',
        path: detectedPath || updatedApp?.executablePath || undefined,
        message: `${app.name} 安装完成${detectedPath ? '，可直接点击启动！' : '。'}`,
        logs,
        app: updatedApp || undefined,
      };
    } catch (err) {
      if (err?.stdout) logs.push(...String(err.stdout).trim().split(/\r?\n/).slice(-20));
      if (err?.stderr) logs.push(...String(err.stderr).trim().split(/\r?\n/).slice(-20));
      const errMsg = err?.message || '安装命令执行失败';
      logs.push(`错误：${errMsg}`);
      addActivityLog('app', 'error', `安装 ${app.name} 失败`, errMsg);
      return {
        ok: false,
        appId: id,
        action: 'install',
        message: `安装 ${app.name} 失败：请检查网络连接或 npm 全局权限后重试。`,
        logs,
      };
    }
  }

  if (app.downloadUrl && /^https?:\/\//i.test(app.downloadUrl)) {
    try {
      const child = spawn('cmd.exe', ['/c', 'start', '', app.downloadUrl], {
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
      });
      child.unref();
      logs.push(`已调用默认浏览器打开官方下载页面：${app.downloadUrl}`);
      addActivityLog('app', 'info', `已打开 ${app.name} 官方下载页面`, app.downloadUrl);
      return {
        ok: true,
        appId: id,
        action: 'install',
        path: app.downloadUrl,
        message: `已在浏览器打开 ${app.name} 官方下载页，安装完成后点击刷新即可自动识别。`,
        logs,
      };
    } catch (err) {
      return {
        ok: false,
        appId: id,
        action: 'install',
        message: `无法打开下载链接：${err?.message || err}`,
        logs,
      };
    }
  }

  return {
    ok: false,
    appId: id,
    action: 'install',
    message: `${app.name} 暂未配置自动安装命令或官方下载链接，请手动安装后在卡片中编辑路径。`,
    logs,
  };
}
