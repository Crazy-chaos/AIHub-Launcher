import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

const APP_DATA_ROOT = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
const LOCAL_APP_DATA = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
const USER_HOME = os.homedir();

export const DATA_DIR = path.join(APP_DATA_ROOT, 'AIHub-Launcher');
export const CONFIG_PATH = path.join(DATA_DIR, 'config.json');
export const MANAGED_PLUGINS_ROOT = path.join(DATA_DIR, 'plugins');

const MAX_ACTIVITY_LOGS = 200;
const VALID_THEMES = new Set(['pcl-sky', 'warm-paper', 'obsidian-dark', 'forest-mint']);
const VALID_INSTALL_METHODS = new Set(['auto', 'git', 'release-zip']);

const DEFAULT_SETTINGS = {
  theme: 'pcl-sky',
  ai: {
    provider: 'deepseek',
    baseUrl: 'https://api.deepseek.com/v1',
    apiKey: '',
    model: 'deepseek-chat',
    autoApprove: false,
  },
  github: {
    token: '',
    defaultInstallMethod: 'auto',
  },
  autoRefreshSec: 5,
  closeToTray: true,
};

/**
 * Safely resolve Windows Start Menu .lnk shortcuts matching a regex pattern.
 * Read-only, fast, and fault-tolerant.
 */
let shortcutCache = null;

export function scanWindowsShortcuts(forceRefresh = false) {
  if (shortcutCache && !forceRefresh) return shortcutCache;
  if (process.platform !== 'win32') {
    shortcutCache = [];
    return shortcutCache;
  }
  try {
    const psScript = [
      '$ErrorActionPreference = "SilentlyContinue"',
      '$shell = New-Object -ComObject WScript.Shell',
      '$dirs = @("$env:APPDATA\\Microsoft\\Windows\\Start Menu\\Programs", "$env:ProgramData\\Microsoft\\Windows\\Start Menu\\Programs", "$env:USERPROFILE\\Desktop")',
      '$results = @()',
      'foreach ($d in $dirs) {',
      '  if (Test-Path $d) {',
      '    Get-ChildItem -Path $d -Recurse -Filter "*.lnk" | Where-Object { $_.Name -match "ChatGPT|Antigravity|WorkBuddy|Qoder|Claude|Cursor|Trae|Windsurf" } | ForEach-Object {',
      '      $sc = $shell.CreateShortcut($_.FullName)',
      '      if ($sc.TargetPath) {',
      '        $results += [PSCustomObject]@{ name = $_.BaseName; lnk = $_.FullName; target = $sc.TargetPath; args = $sc.Arguments; workdir = $sc.WorkingDirectory }',
      '      }',
      '    }',
      '  }',
      '}',
      '$results | ConvertTo-Json -Compress',
    ].join('; ');

    const raw = execFileSync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', psScript],
      { encoding: 'utf8', timeout: 5000, windowsHide: true }
    ).trim();

    if (!raw) {
      shortcutCache = [];
    } else {
      const parsed = JSON.parse(raw);
      shortcutCache = Array.isArray(parsed) ? parsed : [parsed];
    }
  } catch {
    shortcutCache = [];
  }
  return shortcutCache;
}

/**
 * Windows-safe existence check that also detects Store App Execution Aliases
 * (e.g. %LOCALAPPDATA%\Microsoft\WindowsApps\chatgpt-desktop.exe) where
 * fs.existsSync() returns false on reparse points while fs.lstatSync() succeeds.
 */
export function pathExists(targetPath) {
  if (!targetPath || typeof targetPath !== 'string') return false;
  try {
    if (fs.existsSync(targetPath)) return true;
  } catch {
    // fallback to lstatSync
  }
  try {
    fs.lstatSync(targetPath);
    return true;
  } catch {
    return false;
  }
}

function firstExistingPath(candidates) {
  for (const candidate of candidates) {
    if (!candidate) continue;
    if (pathExists(candidate)) {
      return candidate;
    }
  }
  return '';
}

function findShortcutTarget(regex) {
  const shortcuts = scanWindowsShortcuts();
  for (const item of shortcuts) {
    if (regex.test(item.name || '') || regex.test(item.target || '')) {
      if (item.target && pathExists(item.target)) {
        return item;
      }
    }
  }
  return null;
}

/**
 * Build default built-in app definitions with live Windows auto-detection.
 */
export function buildDefaultBuiltinApps() {
  // 1. ChatGPT Desktop
  const chatgptCandidates = [
    path.join(LOCAL_APP_DATA, 'Microsoft', 'WindowsApps', 'chatgpt-desktop.exe'),
    path.join(LOCAL_APP_DATA, 'Programs', 'ChatGPT', 'ChatGPT.exe'),
  ];
  const chatgptShortcut = findShortcutTarget(/chatgpt/i);
  const chatgptExe =
    firstExistingPath(chatgptCandidates) || (chatgptShortcut ? chatgptShortcut.target : '');

  // 2. Antigravity
  const agyCandidates = [
    path.join(LOCAL_APP_DATA, 'Programs', 'antigravity', 'Antigravity.exe'),
    path.join(LOCAL_APP_DATA, 'Programs', 'Antigravity', 'Antigravity.exe'),
  ];
  const agyShortcut = findShortcutTarget(/antigravity/i);
  const agyExe = firstExistingPath(agyCandidates) || (agyShortcut ? agyShortcut.target : '');
  const agyWorkdir = agyExe ? path.dirname(agyExe) : '';

  // 3. WorkBuddy (resolved dynamically from Start Menu .lnk or standard Windows paths)
  const workbuddyShortcut = findShortcutTarget(/workbuddy/i);
  const workbuddyCandidates = [
    workbuddyShortcut ? workbuddyShortcut.target : '',
    path.join(LOCAL_APP_DATA, 'Programs', 'WorkBuddy', 'WorkBuddy.exe'),
    path.join(LOCAL_APP_DATA, 'WorkBuddy', 'WorkBuddy.exe'),
    path.join(process.env.ProgramFiles || 'C:\\Program Files', 'WorkBuddy', 'WorkBuddy.exe'),
  ];
  const workbuddyExe = firstExistingPath(workbuddyCandidates);
  const workbuddyWorkdir =
    (workbuddyShortcut && workbuddyShortcut.workdir && fs.existsSync(workbuddyShortcut.workdir)
      ? workbuddyShortcut.workdir
      : '') || (workbuddyExe ? path.dirname(workbuddyExe) : '');

  // 4. Qoder / Qoder CN (resolved dynamically from Start Menu .lnk or standard Windows paths)
  const qoderShortcut = findShortcutTarget(/qoder/i);
  const qoderCandidates = [
    qoderShortcut ? qoderShortcut.target : '',
    path.join(LOCAL_APP_DATA, 'Qoder CN', 'Qoder CN Launcher', 'Qoder CN Launcher.exe'),
    path.join(LOCAL_APP_DATA, 'Programs', 'Qoder', 'Qoder.exe'),
    path.join(LOCAL_APP_DATA, 'Programs', 'Qoder CN', 'Qoder CN.exe'),
    path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Qoder', 'Qoder.exe'),
  ];
  const qoderExe = firstExistingPath(qoderCandidates);
  const qoderWorkdir =
    (qoderShortcut && qoderShortcut.workdir && fs.existsSync(qoderShortcut.workdir)
      ? qoderShortcut.workdir
      : '') || (qoderExe ? path.dirname(qoderExe) : '');

  // 5. Claude Code (CLI)
  const claudeCandidates = [
    path.join(APP_DATA_ROOT, 'npm', 'claude.cmd'),
    path.join(APP_DATA_ROOT, 'npm', 'claude.exe'),
    path.join(USER_HOME, '.local', 'bin', 'claude.exe'),
    path.join(LOCAL_APP_DATA, 'Programs', 'claude-code', 'claude.exe'),
  ];
  let claudeExe = firstExistingPath(claudeCandidates);
  if (!claudeExe && process.platform === 'win32') {
    try {
      const found = execFileSync('where.exe', ['claude'], {
        encoding: 'utf8',
        timeout: 2500,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'ignore'],
      })
        .split(/\r?\n/)
        .map((line) => line.trim())
        .find((line) => line && fs.existsSync(line));
      if (found) claudeExe = found;
    } catch {
      // Not installed yet — expected on PCs without Claude Code
    }
  }

  return [
    {
      id: 'antigravity',
      name: 'Antigravity',
      subtitle: 'Google Agentic IDE & 插件生态中心',
      description: '支持原生插件、Sidecar 监控、Skills 与 CDP 界面增强（可开启远程调试参数）。',
      builtin: true,
      kind: 'desktop',
      accent: 'indigo',
      executablePath: agyExe,
      workingDir: agyWorkdir,
      launchArgs: ['--remote-debugging-port=0'],
      launchArgsEnabled: true,
      defaultLaunchArgs: ['--remote-debugging-port=0'],
      pluginDir: path.join(USER_HOME, '.gemini', 'config', 'plugins'),
      processNames: ['Antigravity'],
      supportsPlugins: true,
      downloadUrl: 'https://antigravity.google/',
    },
    {
      id: 'chatgpt',
      name: 'ChatGPT',
      subtitle: 'OpenAI 桌面对话与 Codex 助手',
      description: 'OpenAI 官方 Windows 桌面客户端，一键快速拉起与进程状态监控。',
      builtin: true,
      kind: 'desktop',
      accent: 'emerald',
      executablePath: chatgptExe,
      workingDir: chatgptExe ? path.dirname(chatgptExe) : '',
      launchArgs: [],
      launchArgsEnabled: false,
      defaultLaunchArgs: [],
      pluginDir: path.join(MANAGED_PLUGINS_ROOT, 'chatgpt'),
      processNames: ['ChatGPT', 'chatgpt-desktop'],
      supportsPlugins: true,
      downloadUrl: 'https://openai.com/chatgpt/download/',
    },
    {
      id: 'workbuddy',
      name: 'WorkBuddy',
      subtitle: '桌面 AI 协作与工作流伙伴',
      description: '智能办公协作终端，支持插件扩展目录管理与快速重启。',
      builtin: true,
      kind: 'desktop',
      accent: 'amber',
      executablePath: workbuddyExe,
      workingDir: workbuddyWorkdir,
      launchArgs: [],
      launchArgsEnabled: false,
      defaultLaunchArgs: [],
      pluginDir: path.join(MANAGED_PLUGINS_ROOT, 'workbuddy'),
      processNames: ['WorkBuddy'],
      supportsPlugins: true,
    },
    {
      id: 'qoder',
      name: 'Qoder',
      subtitle: 'Qoder CN 智能编程工作台',
      description: 'AI 驱动的研发 IDE 与编码代理，支持快捷启动、重启与扩展管理。',
      builtin: true,
      kind: 'desktop',
      accent: 'cyan',
      executablePath: qoderExe,
      workingDir: qoderWorkdir,
      launchArgs: [],
      launchArgsEnabled: false,
      defaultLaunchArgs: [],
      pluginDir: path.join(MANAGED_PLUGINS_ROOT, 'qoder'),
      processNames: ['Qoder CN', 'Qoder CN Launcher', 'Qoder'],
      supportsPlugins: true,
    },
    {
      id: 'claudecode',
      name: 'Claude Code',
      subtitle: 'Anthropic 终端 AI 编程代理 (CLI)',
      description: 'Anthropic 官方 CLI 编程代理，支持一键 npm 全局安装、终端拉起与插件扩展目录。',
      builtin: true,
      kind: 'cli',
      accent: 'orange',
      executablePath: claudeExe,
      workingDir: USER_HOME,
      launchArgs: [],
      launchArgsEnabled: false,
      defaultLaunchArgs: [],
      pluginDir: path.join(USER_HOME, '.claude', 'plugins'),
      processNames: ['claude', 'claude.exe'],
      supportsPlugins: true,
      installCommand: 'npm install -g @anthropic-ai/claude-code',
      downloadUrl: 'https://docs.anthropic.com/en/docs/claude-code',
    },
  ];
}

// In-memory state & ring buffer for activity logs
let cachedConfig = null;
const activityLogs = [];

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function deepMergeSettings(base, override) {
  const merged = {
    theme: VALID_THEMES.has(override?.theme) ? override.theme : base.theme,
    autoRefreshSec:
      typeof override?.autoRefreshSec === 'number' &&
      override.autoRefreshSec >= 2 &&
      override.autoRefreshSec <= 60
        ? Math.round(override.autoRefreshSec)
        : base.autoRefreshSec,
    closeToTray:
      typeof override?.closeToTray === 'boolean' ? override.closeToTray : base.closeToTray,
    ai: {
      provider:
        override?.ai?.provider === 'custom' || override?.ai?.provider === 'deepseek'
          ? override.ai.provider
          : base.ai.provider,
      baseUrl:
        typeof override?.ai?.baseUrl === 'string' && override.ai.baseUrl.trim()
          ? override.ai.baseUrl.trim().replace(/\/+$/, '')
          : base.ai.baseUrl,
      apiKey: typeof override?.ai?.apiKey === 'string' ? override.ai.apiKey.trim() : base.ai.apiKey,
      model:
        typeof override?.ai?.model === 'string' && override.ai.model.trim()
          ? override.ai.model.trim()
          : base.ai.model,
      autoApprove:
        typeof override?.ai?.autoApprove === 'boolean'
          ? override.ai.autoApprove
          : base.ai.autoApprove,
    },
    github: {
      token:
        typeof override?.github?.token === 'string'
          ? override.github.token.trim()
          : base.github.token,
      defaultInstallMethod: VALID_INSTALL_METHODS.has(override?.github?.defaultInstallMethod)
        ? override.github.defaultInstallMethod
        : base.github.defaultInstallMethod,
    },
  };
  return merged;
}

function mergeApps(savedApps) {
  const builtins = buildDefaultBuiltinApps();
  const savedMap = new Map();
  if (Array.isArray(savedApps)) {
    for (const item of savedApps) {
      if (item && typeof item.id === 'string' && item.id.trim()) {
        savedMap.set(item.id, item);
      }
    }
  }

  const merged = builtins.map((def) => {
    const saved = savedMap.get(def.id);
    if (!saved) return def;
    // Keep auto-detected path if saved executablePath is empty or missing on disk while auto-detected exists
    let exePath = typeof saved.executablePath === 'string' ? saved.executablePath : '';
    if ((!exePath || !pathExists(exePath)) && def.executablePath) {
      exePath = def.executablePath;
    }
    return {
      ...def,
      name: typeof saved.name === 'string' && saved.name.trim() ? saved.name.trim() : def.name,
      subtitle: typeof saved.subtitle === 'string' ? saved.subtitle : def.subtitle,
      description: typeof saved.description === 'string' ? saved.description : def.description,
      accent: saved.accent || def.accent,
      executablePath: exePath,
      workingDir: saved.workingDir || (exePath ? path.dirname(exePath) : def.workingDir),
      launchArgs: Array.isArray(saved.launchArgs) ? saved.launchArgs : def.launchArgs,
      launchArgsEnabled:
        typeof saved.launchArgsEnabled === 'boolean'
          ? saved.launchArgsEnabled
          : def.launchArgsEnabled,
      pluginDir:
        typeof saved.pluginDir === 'string' && saved.pluginDir.trim()
          ? saved.pluginDir.trim()
          : def.pluginDir,
      processNames:
        Array.isArray(saved.processNames) && saved.processNames.length > 0
          ? saved.processNames
          : def.processNames,
      supportsPlugins:
        typeof saved.supportsPlugins === 'boolean' ? saved.supportsPlugins : def.supportsPlugins,
      kind: saved.kind === 'cli' || saved.kind === 'desktop' ? saved.kind : def.kind,
      installCommand:
        typeof saved.installCommand === 'string' && saved.installCommand.trim()
          ? saved.installCommand.trim()
          : def.installCommand,
      downloadUrl:
        typeof saved.downloadUrl === 'string' && saved.downloadUrl.trim()
          ? saved.downloadUrl.trim()
          : def.downloadUrl,
      builtin: true,
    };
  });

  // Append custom user apps
  if (Array.isArray(savedApps)) {
    const builtinIds = new Set(builtins.map((b) => b.id));
    for (const item of savedApps) {
      if (item && typeof item.id === 'string' && !builtinIds.has(item.id)) {
        merged.push({
          id: item.id,
          name: item.name || item.id,
          subtitle: item.subtitle || '自定义 AI 软件',
          description: item.description || '用户自定义添加的桌面应用。',
          builtin: false,
          kind: item.kind === 'cli' ? 'cli' : 'desktop',
          accent: item.accent || 'violet',
          executablePath: item.executablePath || '',
          workingDir:
            item.workingDir || (item.executablePath ? path.dirname(item.executablePath) : ''),
          launchArgs: Array.isArray(item.launchArgs) ? item.launchArgs : [],
          launchArgsEnabled: Boolean(item.launchArgsEnabled),
          defaultLaunchArgs: Array.isArray(item.defaultLaunchArgs) ? item.defaultLaunchArgs : [],
          pluginDir: item.pluginDir || path.join(MANAGED_PLUGINS_ROOT, item.id),
          processNames:
            Array.isArray(item.processNames) && item.processNames.length > 0
              ? item.processNames
              : item.executablePath
                ? [path.basename(item.executablePath, path.extname(item.executablePath))]
                : [item.name || item.id],
          supportsPlugins: item.supportsPlugins !== false,
          ...(item.installCommand ? { installCommand: item.installCommand } : {}),
          ...(item.downloadUrl ? { downloadUrl: item.downloadUrl } : {}),
        });
      }
    }
  }

  return merged;
}

function loadConfigFromDisk() {
  ensureDataDir();
  let raw = {};
  if (fs.existsSync(CONFIG_PATH)) {
    try {
      raw = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
    } catch {
      raw = {};
    }
  }

  const config = {
    version: 1,
    settings: deepMergeSettings(DEFAULT_SETTINGS, raw.settings),
    apps: mergeApps(raw.apps),
  };

  if (Array.isArray(raw.logs) && activityLogs.length === 0) {
    for (const entry of raw.logs.slice(-MAX_ACTIVITY_LOGS)) {
      if (entry && entry.message) activityLogs.push(entry);
    }
  }

  return config;
}

function persistConfig(config) {
  ensureDataDir();
  const payload = {
    version: 1,
    settings: config.settings,
    apps: config.apps,
    logs: activityLogs.slice(-80),
  };
  const tmpPath = `${CONFIG_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(payload, null, 2), 'utf8');
  fs.renameSync(tmpPath, CONFIG_PATH);
}

export function getConfig() {
  if (!cachedConfig) {
    cachedConfig = loadConfigFromDisk();
    try {
      persistConfig(cachedConfig);
    } catch {
      // ignore initial write issue
    }
  }
  return cachedConfig;
}

export function getSettings() {
  return structuredClone(getConfig().settings);
}

export function updateSettings(patch) {
  const cfg = getConfig();
  cfg.settings = deepMergeSettings(cfg.settings, patch || {});
  persistConfig(cfg);
  addActivityLog('settings', 'info', '已更新应用设置');
  return structuredClone(cfg.settings);
}

export function getStoredApps() {
  return structuredClone(getConfig().apps);
}

export function getStoredAppById(id) {
  const found = getConfig().apps.find((a) => a.id === id);
  return found ? structuredClone(found) : null;
}

export function saveAppConfig(input) {
  const cfg = getConfig();
  const rawId =
    typeof input.id === 'string' && input.id.trim()
      ? input.id.trim()
      : (input.name || 'custom-app')
          .toLowerCase()
          .replace(/[^a-z0-9\u4e00-\u9fa5_-]+/g, '-')
          .replace(/^-+|-+$/g, '') || `app-${Date.now()}`;

  const existingIdx = cfg.apps.findIndex((a) => a.id === rawId);
  const exePath = typeof input.executablePath === 'string' ? input.executablePath.trim() : '';
  const defaultProcName = exePath ? path.basename(exePath, path.extname(exePath)) : input.name || rawId;

  if (existingIdx >= 0) {
    const prev = cfg.apps[existingIdx];
    const updated = {
      ...prev,
      name: typeof input.name === 'string' && input.name.trim() ? input.name.trim() : prev.name,
      subtitle: typeof input.subtitle === 'string' ? input.subtitle : prev.subtitle,
      description: typeof input.description === 'string' ? input.description : prev.description,
      accent: input.accent || prev.accent,
      executablePath: input.executablePath !== undefined ? exePath : prev.executablePath,
      workingDir:
        input.workingDir !== undefined
          ? input.workingDir.trim()
          : exePath
            ? path.dirname(exePath)
            : prev.workingDir,
      launchArgs: Array.isArray(input.launchArgs)
        ? input.launchArgs.map((s) => String(s).trim()).filter(Boolean)
        : prev.launchArgs,
      launchArgsEnabled:
        typeof input.launchArgsEnabled === 'boolean'
          ? input.launchArgsEnabled
          : prev.launchArgsEnabled,
      pluginDir:
        typeof input.pluginDir === 'string' && input.pluginDir.trim()
          ? input.pluginDir.trim()
          : prev.pluginDir,
      processNames:
        Array.isArray(input.processNames) && input.processNames.length > 0
          ? input.processNames.map((s) => String(s).trim()).filter(Boolean)
          : prev.processNames,
      supportsPlugins:
        typeof input.supportsPlugins === 'boolean' ? input.supportsPlugins : prev.supportsPlugins,
      kind: input.kind === 'cli' || input.kind === 'desktop' ? input.kind : prev.kind,
      installCommand:
        input.installCommand !== undefined ? input.installCommand.trim() : prev.installCommand,
      downloadUrl: input.downloadUrl !== undefined ? input.downloadUrl.trim() : prev.downloadUrl,
    };
    cfg.apps[existingIdx] = updated;
    persistConfig(cfg);
    addActivityLog('app', 'info', `已更新软件配置：${updated.name}`);
    return structuredClone(updated);
  }

  const created = {
    id: rawId,
    name: (input.name || rawId).trim(),
    subtitle: (input.subtitle || '自定义 AI 软件').trim(),
    description: (input.description || '用户自定义添加的桌面 AI 工具。').trim(),
    builtin: false,
    kind: input.kind === 'cli' ? 'cli' : 'desktop',
    accent: input.accent || 'violet',
    executablePath: exePath,
    workingDir: (input.workingDir || (exePath ? path.dirname(exePath) : '')).trim(),
    launchArgs: Array.isArray(input.launchArgs)
      ? input.launchArgs.map((s) => String(s).trim()).filter(Boolean)
      : [],
    launchArgsEnabled: Boolean(input.launchArgsEnabled),
    defaultLaunchArgs: [],
    pluginDir:
      typeof input.pluginDir === 'string' && input.pluginDir.trim()
        ? input.pluginDir.trim()
        : path.join(MANAGED_PLUGINS_ROOT, rawId),
    processNames:
      Array.isArray(input.processNames) && input.processNames.length > 0
        ? input.processNames.map((s) => String(s).trim()).filter(Boolean)
        : [defaultProcName],
    supportsPlugins: input.supportsPlugins !== false,
    ...(input.installCommand ? { installCommand: input.installCommand.trim() } : {}),
    ...(input.downloadUrl ? { downloadUrl: input.downloadUrl.trim() } : {}),
  };

  cfg.apps.push(created);
  persistConfig(cfg);
  addActivityLog('app', 'success', `已添加自定义软件：${created.name}`);
  return structuredClone(created);
}

export function deleteAppConfig(id) {
  const cfg = getConfig();
  const idx = cfg.apps.findIndex((a) => a.id === id);
  if (idx < 0) {
    return { ok: false, status: 404, message: `未找到 ID 为 ${id} 的软件` };
  }
  if (cfg.apps[idx].builtin) {
    return { ok: false, status: 400, message: `内置软件 ${cfg.apps[idx].name} 不可删除，但可编辑路径与参数` };
  }
  const [removed] = cfg.apps.splice(idx, 1);
  persistConfig(cfg);
  addActivityLog('app', 'warn', `已移除自定义软件：${removed.name}`);
  return { ok: true, id: removed.id, message: `已删除 ${removed.name}` };
}

export function addActivityLog(category, level, message, detail) {
  const entry = {
    id: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    level: level || 'info',
    category: category || 'system',
    message: String(message || ''),
    ...(detail ? { detail: String(detail) } : {}),
  };
  activityLogs.push(entry);
  if (activityLogs.length > MAX_ACTIVITY_LOGS) {
    activityLogs.splice(0, activityLogs.length - MAX_ACTIVITY_LOGS);
  }
  return entry;
}

export function getActivityLogs(limit = 100) {
  const safeLimit = Math.max(1, Math.min(MAX_ACTIVITY_LOGS, Number(limit) || 100));
  return activityLogs.slice(-safeLimit).reverse();
}
