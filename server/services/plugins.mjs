import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { execFile, execFileSync } from 'node:child_process';
import { promisify } from 'node:util';

import {
  MANAGED_PLUGINS_ROOT,
  getSettings,
  getStoredAppById,
  addActivityLog,
} from '../store.mjs';

const execFileAsync = promisify(execFile);
const USER_HOME = os.homedir();
const META_FILENAME = '.aihub-meta.json';

/**
 * Built-in curated GitHub plugin catalog (PCL2-style featured list).
 */
const CURATED_CATALOG_BASE = [
  {
    id: 'agy-claude-studio',
    repo: 'eosglyph/agy-claude-studio',
    repoUrl: 'https://github.com/eosglyph/agy-claude-studio',
    name: 'Claude Studio（UI 美学与三栏控制室）',
    author: 'eosglyph',
    description:
      'Claude & Obsidian 质感主题、毛玻璃视觉、多语种全局汉化、像素小螃蟹伴侣、用量热力图与独立三栏侧栏控制室。',
    appId: 'antigravity',
    category: 'ui',
    tags: ['UI美学', '主题皮肤', '全局汉化', '控制室', '毛玻璃'],
    installType: 'cdp-ui',
    conflictGroup: 'agy-ui-cdp',
    conflictNote: '与 agy-powertools 同属 CDP 界面注入增强，不建议同时安装。',
    recommendedMethod: 'git',
    featured: true,
  },
  {
    id: 'agy-powertools',
    repo: 'WhiteBr1ck/agy-powertools',
    repoUrl: 'https://github.com/WhiteBr1ck/agy-powertools',
    name: 'AGY PowerTools（2.0 汉化与双环额度）',
    author: 'WhiteBr1ck',
    description:
      '专为 Antigravity 2.0 打造的深度中文界面汉化、紧凑排版优化、上下文进度与双环额度实时监控增强。',
    appId: 'antigravity',
    category: 'ui',
    tags: ['界面汉化', '紧凑排版', '双环额度', 'Antigravity 2.0'],
    installType: 'cdp-ui',
    conflictGroup: 'agy-ui-cdp',
    conflictNote: '与 agy-claude-studio 同属 CDP 界面注入增强，请仅保留其一；仓库含专用 install.ps1 启动脚本。',
    recommendedMethod: 'git',
    featured: true,
  },
  {
    id: 'agy-lens',
    repo: 'xukp20/agy-lens',
    repoUrl: 'https://github.com/xukp20/agy-lens',
    name: 'AGY Lens（缓存诊断与费用热力图）',
    author: 'xukp20',
    description:
      '原生只读 Sidecar 诊断面板：提供近 40 轮对话 Prompt 缓存命中诊断、掉缓存根因分析与 Token 费用热力图。',
    appId: 'antigravity',
    category: 'usage',
    tags: ['只读Sidecar', '缓存命中诊断', '掉缓存分析', '费用热力图'],
    installType: 'native-plugin',
    recommendedMethod: 'git',
    featured: true,
  },
  {
    id: 'agy-context',
    repo: 'ahmetdotsh/agy-context',
    repoUrl: 'https://github.com/ahmetdotsh/agy-context',
    name: 'AGY Context（上下文 10×10 占比网格）',
    author: 'ahmetdotsh',
    description:
      '原生监控 256k / 512k 上下文窗口上限，以直观的 10×10 占比网格实时展示上下文消耗与缓存命中率。',
    appId: 'antigravity',
    category: 'context',
    tags: ['上下文监控', '10x10网格', '256k/512k', '缓存命中'],
    installType: 'native-plugin',
    recommendedMethod: 'git',
    featured: true,
  },
  {
    id: 'agy-usage',
    repo: 'ahmetdotsh/agy-usage',
    repoUrl: 'https://github.com/ahmetdotsh/agy-usage',
    name: 'AGY Usage（Token 用量与缓存节省统计）',
    author: 'ahmetdotsh',
    description:
      '轻量原生插件，精确统计各模型 Token 消耗趋势、Prompt 缓存节省比例及会话开销汇总。',
    appId: 'antigravity',
    category: 'usage',
    tags: ['Token统计', '缓存节省', '用量报表', '轻量原生'],
    installType: 'native-plugin',
    recommendedMethod: 'git',
    featured: true,
  },
  {
    id: 'antigravity-plugin-context-mode',
    repo: 'Domush/antigravity-plugin-context-mode',
    repoUrl: 'https://github.com/Domush/antigravity-plugin-context-mode',
    name: 'Context Mode（防上下文膨胀降噪钩子）',
    author: 'Domush',
    description:
      '通过 Hook 与本地 FTS5 索引自动压缩冗长工具输出，最高节省 90%+ Token，显著延长单会话健康度。',
    appId: 'antigravity',
    category: 'context',
    tags: ['防膨胀钩子', 'FTS5降噪', '省90%Token', 'Hook'],
    installType: 'native-plugin',
    recommendedMethod: 'git',
    featured: true,
  },
  {
    id: 'antigravity-usage-monitor',
    repo: 'yuhuan-dev/antigravity-usage-monitor',
    repoUrl: 'https://github.com/yuhuan-dev/antigravity-usage-monitor',
    name: 'Antigravity Usage Monitor（独立用量搭档）',
    author: 'yuhuan-dev',
    description:
      '独立用量监控搭档工具，支持模型配额追踪、重置倒计时提醒与日/周统计视图。',
    appId: 'antigravity',
    category: 'usage',
    tags: ['独立监控', '配额追踪', '重置倒计时'],
    installType: 'native-plugin',
    recommendedMethod: 'git',
    featured: false,
  },
  {
    id: 'antigravity-context-monitor',
    repo: 'RazvanBugoi/antigravity-context-monitor',
    repoUrl: 'https://github.com/RazvanBugoi/antigravity-context-monitor',
    name: 'Context Monitor（75% 压缩预警 & 冷却计时）',
    author: 'RazvanBugoi',
    description:
      '在上下文接近 75% 压缩阈值时提前发出预警，并提供 Prompt 缓存冷却 TTL 倒计时，减少意外掉缓存。',
    appId: 'antigravity',
    category: 'context',
    tags: ['75%压缩预警', '缓存冷却倒计时', 'TTL提醒'],
    installType: 'native-plugin',
    recommendedMethod: 'git',
    featured: false,
  },
  {
    id: 'agy-cockpit',
    repo: 'subamanis/agy-cockpit',
    repoUrl: 'https://github.com/subamanis/agy-cockpit',
    name: 'AGY Cockpit（长会话压缩健康度与交接）',
    author: 'subamanis',
    description:
      '评估超长对话的上下文健康度与压缩衰减，支持生成结构化智能交接摘要，实现无损开新会话。',
    appId: 'antigravity',
    category: 'productivity',
    tags: ['压缩健康度', '智能交接', '长会话管理'],
    installType: 'native-plugin',
    recommendedMethod: 'git',
    featured: false,
  },
  {
    id: 'antigravity-panel',
    repo: 'n2ns/antigravity-panel',
    repoUrl: 'https://github.com/n2ns/antigravity-panel',
    name: 'Antigravity Panel（IDE 侧边扩展面板）',
    author: 'n2ns',
    description:
      '面向 Antigravity IDE 的多功能扩展面板，集中展示配额、代理状态与快捷控制开关。',
    appId: 'antigravity',
    category: 'ui',
    tags: ['IDE面板', '扩展视图', '快捷控制'],
    installType: 'ide-ext',
    recommendedMethod: 'git',
    featured: false,
  },
  {
    id: 'awesome-antigravity-plugins',
    repo: 'biTQ-m/awesome-antigravity-plugins',
    repoUrl: 'https://github.com/biTQ-m/awesome-antigravity-plugins',
    name: 'Awesome Antigravity Plugins（社区精选索引）',
    author: 'biTQ-m',
    description:
      '持续更新的 Antigravity 生态插件、Skills、MCP 与 Sidecar 精选合集索引仓库。',
    appId: 'antigravity',
    category: 'index',
    tags: ['精选索引', '生态导航', 'Awesome'],
    installType: 'native-plugin',
    recommendedMethod: 'git',
    featured: false,
  },
  // Curated Claude Code CLI Plugins
  {
    id: 'claude-plugins-official',
    repo: 'anthropics/claude-plugins-official',
    repoUrl: 'https://github.com/anthropics/claude-plugins-official',
    name: 'Claude Plugins Official（Anthropic 官方插件集）',
    author: 'anthropics',
    description:
      'Anthropic 官方维护的 Claude Code 插件与技能仓库，涵盖代码审查、工作流钩子与开发工具集成。',
    appId: 'claudecode',
    category: 'productivity',
    tags: ['Claude Code', '官方插件', 'Skills', 'Hooks'],
    installType: 'native-plugin',
    recommendedMethod: 'git',
    featured: true,
  },
  {
    id: 'superpowers',
    repo: 'obra/superpowers',
    repoUrl: 'https://github.com/obra/superpowers',
    name: 'Superpowers（Claude Code 工程化 TDD 与规划技能）',
    author: 'obra',
    description:
      '广受好评的 Claude Code 技能套件，内置头脑风暴、分步计划、子代理协作与测试驱动开发工作流。',
    appId: 'claudecode',
    category: 'productivity',
    tags: ['Claude Code', 'TDD', '工程工作流', '规划技能'],
    installType: 'native-plugin',
    recommendedMethod: 'git',
    featured: true,
  },
  {
    id: 'awesome-claude-code',
    repo: 'hesreallyhim/awesome-claude-code',
    repoUrl: 'https://github.com/hesreallyhim/awesome-claude-code',
    name: 'Awesome Claude Code（社区插件与命令精选）',
    author: 'hesreallyhim',
    description:
      '汇聚 Claude Code 热门 Slash Commands、Hooks、CLAUDE.md 模板与第三方插件的权威精选索引。',
    appId: 'claudecode',
    category: 'index',
    tags: ['Claude Code', '精选索引', 'Slash Commands', 'Hooks'],
    installType: 'native-plugin',
    recommendedMethod: 'git',
    featured: false,
  },
];

// Known conflict group definitions
const CONFLICT_RULES = {
  'agy-ui-cdp': {
    severity: 'error',
    title: '检测到 Antigravity 界面注入插件冲突（CDP UI 增强）',
    description: (names) =>
      `同时安装了 ${names.join('、')}，它们均通过 CDP 注入修改界面样式、汉化与悬浮控件，共存会导致样式错乱、脚本互相覆盖或页面卡顿。`,
    suggestion: '请仅保留其中一款界面增强插件，卸载另一款后重启 Antigravity。',
  },
};

// Repo / dirName aliases that belong to known conflict groups even if not in catalog
const KNOWN_CONFLICT_MAP = new Map([
  ['agy-claude-studio', 'agy-ui-cdp'],
  ['eosglyph/agy-claude-studio', 'agy-ui-cdp'],
  ['agy-claude-style', 'agy-ui-cdp'],
  ['0dnancy/agy-claude-style', 'agy-ui-cdp'],
  ['agy-powertools', 'agy-ui-cdp'],
  ['whitebr1ck/agy-powertools', 'agy-ui-cdp'],
]);

let gitAvailableCache = null;

function isGitAvailable() {
  if (gitAvailableCache !== null) return gitAvailableCache;
  try {
    execFileSync('git', ['--version'], {
      encoding: 'utf8',
      timeout: 3000,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    gitAvailableCache = true;
  } catch {
    gitAvailableCache = false;
  }
  return gitAvailableCache;
}

function resolvePluginDir(appId = 'antigravity', targetDirOverride) {
  if (typeof targetDirOverride === 'string' && targetDirOverride.trim()) {
    return path.resolve(targetDirOverride.trim());
  }
  const app = getStoredAppById(appId);
  if (app && app.pluginDir && app.pluginDir.trim()) {
    return path.resolve(app.pluginDir.trim());
  }
  if (appId === 'antigravity') {
    return path.join(USER_HOME, '.gemini', 'config', 'plugins');
  }
  if (appId === 'claudecode') {
    return path.join(USER_HOME, '.claude', 'plugins');
  }
  const safeId = String(appId || 'general').replace(/[^a-zA-Z0-9._-]/g, '_');
  return path.join(MANAGED_PLUGINS_ROOT, safeId);
}

function sanitizeDirName(name) {
  const cleaned = String(name || '')
    .trim()
    .replace(/\.git$/i, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!cleaned || cleaned === '.' || cleaned === '..') {
    return '';
  }
  return cleaned;
}

function isSafeSubdirName(dirName) {
  if (typeof dirName !== 'string') return false;
  const trimmed = dirName.trim();
  if (!trimmed || trimmed === '.' || trimmed === '..') return false;
  if (/[\\/:*?"<>|]/.test(trimmed)) return false;
  if (trimmed.includes('..')) return false;
  return true;
}

function normalizeGitHubUrl(raw) {
  if (!raw) return '';
  let str = typeof raw === 'string' ? raw.trim() : typeof raw?.url === 'string' ? raw.url.trim() : '';
  if (!str) return '';
  str = str.replace(/^git\+/, '');
  const sshMatch = str.match(/^git@github\.com:([^/]+)\/([^/]+?)(?:\.git)?$/i);
  if (sshMatch) {
    return `https://github.com/${sshMatch[1]}/${sshMatch[2]}`;
  }
  const httpsMatch = str.match(/^https?:\/\/github\.com\/([^/]+)\/([^/?#]+?)(?:\.git)?(?:[/?#].*)?$/i);
  if (httpsMatch) {
    return `https://github.com/${httpsMatch[1]}/${httpsMatch[2]}`;
  }
  return str.replace(/\.git$/i, '');
}

/**
 * Parse `owner/repo` from shorthand (`owner/repo`) or full GitHub URL.
 */
export function parseGitHubRepoSpec(input) {
  const raw = String(input || '').trim();
  if (!raw) return null;

  // Short form: owner/repo
  const shortMatch = raw.match(/^([a-zA-Z0-9_.-]+)\/([a-zA-Z0-9_.-]+?)(?:\.git)?$/);
  if (shortMatch) {
    return {
      owner: shortMatch[1],
      repo: shortMatch[2],
      fullName: `${shortMatch[1]}/${shortMatch[2]}`,
      htmlUrl: `https://github.com/${shortMatch[1]}/${shortMatch[2]}`,
      cloneUrl: `https://github.com/${shortMatch[1]}/${shortMatch[2]}.git`,
    };
  }

  // SSH URL: git@github.com:owner/repo.git
  const sshMatch = raw.match(/^git@github\.com:([a-zA-Z0-9_.-]+)\/([a-zA-Z0-9_.-]+?)(?:\.git)?$/i);
  if (sshMatch) {
    return {
      owner: sshMatch[1],
      repo: sshMatch[2],
      fullName: `${sshMatch[1]}/${sshMatch[2]}`,
      htmlUrl: `https://github.com/${sshMatch[1]}/${sshMatch[2]}`,
      cloneUrl: `https://github.com/${sshMatch[1]}/${sshMatch[2]}.git`,
    };
  }

  // HTTPS GitHub URL
  try {
    const url = new URL(raw);
    if (/^(www\.)?github\.com$/i.test(url.hostname)) {
      const parts = url.pathname.split('/').filter(Boolean);
      if (parts.length >= 2) {
        const owner = parts[0];
        const repo = parts[1].replace(/\.git$/i, '');
        if (/^[a-zA-Z0-9_.-]+$/.test(owner) && /^[a-zA-Z0-9_.-]+$/.test(repo)) {
          return {
            owner,
            repo,
            fullName: `${owner}/${repo}`,
            htmlUrl: `https://github.com/${owner}/${repo}`,
            cloneUrl: `https://github.com/${owner}/${repo}.git`,
          };
        }
      }
    }
  } catch {
    // not a valid URL
  }

  return null;
}

function readJsonSafe(filePath) {
  try {
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function extractRepoUrlFromGitConfig(pluginPath) {
  const gitConfigPath = path.join(pluginPath, '.git', 'config');
  try {
    if (!fs.existsSync(gitConfigPath)) return '';
    const content = fs.readFileSync(gitConfigPath, 'utf8');
    const match = content.match(/^\s*url\s*=\s*(.+)$/m);
    if (match && match[1]) {
      return normalizeGitHubUrl(match[1].trim());
    }
  } catch {
    // ignore
  }
  return '';
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

/**
 * Compute directory size quickly with a bounded file walk so huge node_modules never stall requests.
 */
function calculateDirSizeSync(dirPath, budget = { count: 0, maxFiles: 6000 }) {
  let total = 0;
  let entries;
  try {
    entries = fs.readdirSync(dirPath, { withFileTypes: true });
  } catch {
    return 0;
  }

  for (const entry of entries) {
    if (budget.count >= budget.maxFiles) break;
    budget.count++;
    const full = path.join(dirPath, entry.name);
    try {
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) {
        total += calculateDirSizeSync(full, budget);
      } else if (entry.isFile()) {
        total += fs.lstatSync(full).size || 0;
      }
    } catch {
      // ignore unreadable files
    }
  }
  return total;
}

function formatAuthor(authorField) {
  if (!authorField) return '';
  if (typeof authorField === 'string') return authorField.trim();
  if (typeof authorField === 'object' && authorField.name) {
    return String(authorField.name).trim();
  }
  return '';
}

function detectInstallScript(pluginPath) {
  const candidates = [
    'install.ps1',
    path.join('installer', 'install.ps1'),
    path.join('scripts', 'install.ps1'),
    'setup.ps1',
    'install.bat',
    'install.cmd',
  ];
  for (const rel of candidates) {
    const full = path.join(pluginPath, rel);
    if (fs.existsSync(full)) {
      return { hasInstallScript: true, installScriptPath: full };
    }
  }
  return { hasInstallScript: false, installScriptPath: undefined };
}

function matchCatalogEntry({ dirName, id, repoUrl }) {
  const lowerDir = String(dirName || '').toLowerCase();
  const lowerId = String(id || '').toLowerCase();
  const parsedRepo = parseGitHubRepoSpec(repoUrl || '');
  const lowerFull = parsedRepo ? parsedRepo.fullName.toLowerCase() : '';

  for (const item of CURATED_CATALOG_BASE) {
    if (lowerFull && item.repo.toLowerCase() === lowerFull) return item;
    if (item.id.toLowerCase() === lowerId || item.id.toLowerCase() === lowerDir) return item;
  }
  return null;
}

function resolveConflictGroup({ dirName, id, repoUrl, catalogMatch }) {
  if (catalogMatch?.conflictGroup) return catalogMatch.conflictGroup;
  const parsed = parseGitHubRepoSpec(repoUrl || '');
  const keys = [
    parsed?.fullName?.toLowerCase(),
    String(id || '').toLowerCase(),
    String(dirName || '').toLowerCase(),
  ].filter(Boolean);
  for (const k of keys) {
    if (KNOWN_CONFLICT_MAP.has(k)) return KNOWN_CONFLICT_MAP.get(k);
  }
  return undefined;
}

function detectCapabilities(pluginPath, pluginJson, catalogMatch) {
  const caps = new Set();
  if (fs.existsSync(path.join(pluginPath, 'sidecars')) || pluginJson?.sidecars) {
    caps.add('sidecar');
  }
  if (fs.existsSync(path.join(pluginPath, 'skills')) || pluginJson?.skills) {
    caps.add('skill');
  }
  if (
    fs.existsSync(path.join(pluginPath, 'hooks.json')) ||
    fs.existsSync(path.join(pluginPath, 'hooks')) ||
    pluginJson?.hooks
  ) {
    caps.add('hook');
  }
  if (
    fs.existsSync(path.join(pluginPath, 'mcp_config.json')) ||
    fs.existsSync(path.join(pluginPath, 'mcp.json')) ||
    pluginJson?.mcp
  ) {
    caps.add('mcp');
  }
  if (
    catalogMatch?.installType === 'cdp-ui' ||
    fs.existsSync(path.join(pluginPath, 'src', 'inject.js')) ||
    fs.existsSync(path.join(pluginPath, 'src', 'style.css'))
  ) {
    caps.add('ui');
  }
  if (caps.size === 0) {
    caps.add('extension');
  }
  return Array.from(caps);
}

function inspectSinglePluginDir(pluginPath, dirName, appId) {
  const pluginJson = readJsonSafe(path.join(pluginPath, 'plugin.json'));
  const pkgJson = readJsonSafe(path.join(pluginPath, 'package.json'));
  const aihubMeta = readJsonSafe(path.join(pluginPath, META_FILENAME));

  const id = String(pluginJson?.name || pkgJson?.name || dirName).trim();
  const name = String(pluginJson?.name || pkgJson?.name || dirName).trim();
  const displayName = String(
    pluginJson?.displayName || pluginJson?.name || pkgJson?.displayName || pkgJson?.name || dirName
  ).trim();
  const version = String(pluginJson?.version || pkgJson?.version || '0.0.0').trim();
  const description = String(pluginJson?.description || pkgJson?.description || '').trim();
  const author = formatAuthor(pluginJson?.author || pkgJson?.author) || '';

  const repoUrl =
    normalizeGitHubUrl(pluginJson?.repository) ||
    normalizeGitHubUrl(pluginJson?.homepage) ||
    normalizeGitHubUrl(pkgJson?.repository) ||
    extractRepoUrlFromGitConfig(pluginPath) ||
    normalizeGitHubUrl(aihubMeta?.repoUrl) ||
    '';

  const isGitRepo = fs.existsSync(path.join(pluginPath, '.git'));
  const sizeBytes = calculateDirSizeSync(pluginPath);
  const catalogMatch = matchCatalogEntry({ dirName, id, repoUrl });
  const capabilities = detectCapabilities(pluginPath, pluginJson, catalogMatch);
  const conflictGroup = resolveConflictGroup({ dirName, id, repoUrl, catalogMatch });
  const { hasInstallScript, installScriptPath } = detectInstallScript(pluginPath);

  let updatedAt;
  try {
    updatedAt = fs.statSync(pluginPath).mtime.toISOString();
  } catch {
    updatedAt = undefined;
  }

  return {
    dirName,
    id,
    name,
    displayName,
    version,
    description,
    author,
    appId,
    path: pluginPath,
    ...(repoUrl ? { repoUrl } : {}),
    isGitRepo,
    sizeBytes,
    sizeText: formatBytes(sizeBytes),
    capabilities,
    ...(catalogMatch?.installType ? { installType: catalogMatch.installType } : {}),
    ...(conflictGroup ? { conflictGroup } : {}),
    hasInstallScript,
    ...(installScriptPath ? { installScriptPath } : {}),
    ...(updatedAt ? { updatedAt } : {}),
  };
}

export function detectPluginConflicts(plugins) {
  const byGroup = new Map();
  for (const plugin of plugins) {
    if (!plugin.conflictGroup) continue;
    if (!byGroup.has(plugin.conflictGroup)) {
      byGroup.set(plugin.conflictGroup, []);
    }
    byGroup.get(plugin.conflictGroup).push(plugin);
  }

  const conflicts = [];
  for (const [group, items] of byGroup.entries()) {
    if (items.length < 2) continue;
    const rule = CONFLICT_RULES[group];
    const names = items.map((p) => p.displayName || p.dirName);
    conflicts.push({
      id: `conflict-${group}`,
      conflictGroup: group,
      severity: rule?.severity || 'warning',
      plugins: items.map((p) => p.dirName),
      title: rule?.title || `检测到插件冲突（${group}）`,
      description: rule?.description
        ? rule.description(names)
        : `同时安装了 ${names.join('、')}，这些插件功能重叠可能会互相干扰。`,
      suggestion: rule?.suggestion || '建议仅保留其中一个插件后重启对应软件。',
    });
  }

  return conflicts;
}

/**
 * Scan the target app's local plugin directory and detect conflicts.
 */
export async function getInstalledPlugins(appId = 'antigravity', { targetDirOverride } = {}) {
  const pluginDir = resolvePluginDir(appId, targetDirOverride);
  const plugins = [];

  if (fs.existsSync(pluginDir)) {
    try {
      const entries = fs.readdirSync(pluginDir, { withFileTypes: true });
      for (const entry of entries) {
        if (!entry.isDirectory()) continue;
        if (entry.name.startsWith('.')) continue;
        const fullPath = path.join(pluginDir, entry.name);
        plugins.push(inspectSinglePluginDir(fullPath, entry.name, appId));
      }
    } catch {
      // ignore unreadable directory
    }
  }

  plugins.sort((a, b) => a.displayName.localeCompare(b.displayName, 'zh-CN'));
  const conflicts = detectPluginConflicts(plugins);

  return {
    appId,
    pluginDir,
    plugins,
    conflicts,
  };
}

/**
 * Return curated GitHub plugin catalog annotated with local installed status.
 */
export async function getCuratedCatalog(appId) {
  const targetApps =
    appId && appId !== 'all'
      ? [appId]
      : Array.from(new Set(CURATED_CATALOG_BASE.map((item) => item.appId)));

  const installedByApp = new Map();
  for (const aid of targetApps) {
    const res = await getInstalledPlugins(aid);
    installedByApp.set(aid, res.plugins);
  }

  const filtered =
    appId && appId !== 'all'
      ? CURATED_CATALOG_BASE.filter((item) => item.appId === appId)
      : CURATED_CATALOG_BASE;

  return filtered.map((item) => {
    const installedList = installedByApp.get(item.appId) || [];
    const lowerRepo = item.repo.toLowerCase();
    const lowerId = item.id.toLowerCase();
    const matched = installedList.find((p) => {
      const pRepo = parseGitHubRepoSpec(p.repoUrl || '')?.fullName?.toLowerCase();
      return (
        (pRepo && pRepo === lowerRepo) ||
        p.dirName.toLowerCase() === lowerId ||
        p.id.toLowerCase() === lowerId
      );
    });

    return {
      ...item,
      installed: Boolean(matched),
      ...(matched ? { installedDirName: matched.dirName, installedVersion: matched.version } : {}),
    };
  });
}

function buildGitHubHeaders() {
  const token = getSettings()?.github?.token || '';
  const headers = {
    'User-Agent': 'AIHub-Launcher/1.0',
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

async function fetchGitHubJson(url, timeoutMs = 12000) {
  const res = await fetch(url, {
    headers: buildGitHubHeaders(),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const remaining = res.headers.get('x-ratelimit-remaining');
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  return {
    ok: res.ok,
    status: res.status,
    rateLimited: res.status === 403 && remaining === '0',
    data,
  };
}

function mapGitHubRepo(item) {
  return {
    fullName: item.full_name,
    name: item.name,
    owner: item.owner?.login || '',
    description: item.description || '',
    htmlUrl: item.html_url,
    cloneUrl: item.clone_url || `https://github.com/${item.full_name}.git`,
    stars: Number(item.stargazers_count) || 0,
    forks: Number(item.forks_count) || 0,
    language: item.language || null,
    topics: Array.isArray(item.topics) ? item.topics : [],
    updatedAt: item.updated_at || item.pushed_at || '',
    defaultBranch: item.default_branch || 'main',
    license: item.license?.spdx_id || item.license?.name || null,
  };
}

/**
 * Live GitHub Repositories Search API.
 */
export async function searchGitHubPlugins(query) {
  const q = String(query || '').trim();
  if (!q) {
    return {
      query: '',
      totalCount: 0,
      items: [],
      message: '请输入搜索关键词',
    };
  }

  try {
    const url = `https://api.github.com/search/repositories?q=${encodeURIComponent(q)}&sort=stars&order=desc&per_page=20`;
    const resp = await fetchGitHubJson(url, 14000);

    if (resp.rateLimited || resp.status === 429) {
      return {
        query: q,
        totalCount: 0,
        items: [],
        rateLimited: true,
        message: 'GitHub API 未认证请求已触发速率限制，请在「设置」中填入 GitHub Personal Access Token 提高限额。',
      };
    }

    if (!resp.ok) {
      return {
        query: q,
        totalCount: 0,
        items: [],
        message: `GitHub 搜索失败（HTTP ${resp.status}）：${resp.data?.message || '请稍后重试'}`,
      };
    }

    const items = Array.isArray(resp.data?.items) ? resp.data.items.map(mapGitHubRepo) : [];
    return {
      query: q,
      totalCount: Number(resp.data?.total_count) || items.length,
      items,
    };
  } catch (err) {
    return {
      query: q,
      totalCount: 0,
      items: [],
      message: `无法连接 GitHub API：${err?.message || '网络超时，请检查网络或代理设置'}`,
    };
  }
}

/**
 * Inspect any `owner/repo` or GitHub URL: repo metadata, latest release, plugin.json preview,
 * install script detection, and conflict warning.
 */
export async function inspectGitHubRepo(repoInput) {
  const spec = parseGitHubRepoSpec(repoInput);
  if (!spec) {
    return {
      ok: false,
      message: '无法识别 GitHub 仓库地址，请输入 owner/repo 或完整的 https://github.com/owner/repo 链接。',
    };
  }

  try {
    const base = `https://api.github.com/repos/${spec.owner}/${spec.repo}`;
    const [repoResp, releaseResp, pluginJsonResp, contentsResp] = await Promise.all([
      fetchGitHubJson(base, 12000),
      fetchGitHubJson(`${base}/releases/latest`, 10000).catch(() => ({ ok: false, status: 404, data: null })),
      fetchGitHubJson(`${base}/contents/plugin.json`, 10000).catch(() => ({ ok: false, status: 404, data: null })),
      fetchGitHubJson(`${base}/contents`, 10000).catch(() => ({ ok: false, status: 404, data: null })),
    ]);

    if (repoResp.rateLimited || repoResp.status === 429) {
      return {
        ok: false,
        message: 'GitHub API 触发速率限制，请在「设置」中配置 GitHub Token 后重试。',
      };
    }

    if (!repoResp.ok || !repoResp.data) {
      return {
        ok: false,
        message:
          repoResp.status === 404
            ? `未找到 GitHub 仓库 ${spec.fullName}（可能拼写错误或为私有仓库）。`
            : `获取仓库信息失败（HTTP ${repoResp.status}）：${repoResp.data?.message || ''}`,
      };
    }

    const repo = mapGitHubRepo(repoResp.data);

    let latestRelease = null;
    if (releaseResp.ok && releaseResp.data) {
      const assets = Array.isArray(releaseResp.data.assets)
        ? releaseResp.data.assets.map((a) => ({
            name: a.name,
            downloadUrl: a.browser_download_url,
            size: Number(a.size) || 0,
          }))
        : [];
      latestRelease = {
        tagName: releaseResp.data.tag_name || '',
        name: releaseResp.data.name || releaseResp.data.tag_name || '',
        publishedAt: releaseResp.data.published_at || '',
        htmlUrl: releaseResp.data.html_url || '',
        zipballUrl: releaseResp.data.zipball_url || '',
        assets,
      };
    }

    let pluginManifest = null;
    if (pluginJsonResp.ok && pluginJsonResp.data?.content) {
      try {
        const decoded = Buffer.from(pluginJsonResp.data.content, 'base64').toString('utf8');
        pluginManifest = JSON.parse(decoded);
      } catch {
        pluginManifest = null;
      }
    }

    const rootNames = Array.isArray(contentsResp.data)
      ? contentsResp.data.map((f) => String(f.name || '').toLowerCase())
      : [];
    const hasInstallScript = rootNames.some((n) => n === 'install.ps1' || n === 'setup.ps1');

    const catalogMatch = CURATED_CATALOG_BASE.find(
      (c) => c.repo.toLowerCase() === spec.fullName.toLowerCase()
    );
    const lowerText = `${repo.fullName} ${repo.description} ${repo.topics.join(' ')}`.toLowerCase();
    const suggestedAppId =
      catalogMatch?.appId ||
      (lowerText.includes('claude-code') || lowerText.includes('claude code') ? 'claudecode' : 'antigravity');

    const suggestedDirName =
      sanitizeDirName(pluginManifest?.name) || sanitizeDirName(repo.name) || spec.repo;

    // Check potential conflicts against currently installed plugins in suggestedAppId
    let conflictWarning = null;
    const conflictGroup = resolveConflictGroup({
      dirName: suggestedDirName,
      id: pluginManifest?.name || repo.name,
      repoUrl: repo.htmlUrl,
      catalogMatch,
    });
    if (conflictGroup) {
      const installed = await getInstalledPlugins(suggestedAppId);
      const conflicting = installed.plugins.filter(
        (p) =>
          p.conflictGroup === conflictGroup &&
          p.dirName.toLowerCase() !== suggestedDirName.toLowerCase()
      );
      if (conflicting.length > 0) {
        conflictWarning = `注意：该插件与已安装的 ${conflicting.map((p) => p.displayName).join('、')} 属于同一冲突组（${conflictGroup}），共存可能导致界面异常。`;
      }
    }

    const hasZipAsset = Boolean(latestRelease?.assets?.some((a) => a.name.toLowerCase().endsWith('.zip')));
    const recommendedMethod = isGitAvailable() ? 'git' : hasZipAsset ? 'release-zip' : 'release-zip';

    return {
      ok: true,
      repo,
      latestRelease,
      pluginManifest,
      hasInstallScript,
      recommendedMethod,
      suggestedDirName,
      suggestedAppId,
      conflictWarning,
    };
  } catch (err) {
    return {
      ok: false,
      message: `解析 GitHub 仓库失败：${err?.message || '网络超时'}`,
    };
  }
}

function clearReadOnlyRecursive(targetPath) {
  try {
    const stat = fs.lstatSync(targetPath);
    if (stat.isSymbolicLink()) return;
    if (stat.isDirectory()) {
      const entries = fs.readdirSync(targetPath);
      for (const entry of entries) {
        clearReadOnlyRecursive(path.join(targetPath, entry));
      }
    } else {
      try {
        fs.chmodSync(targetPath, 0o666);
      } catch {
        // ignore
      }
    }
  } catch {
    // ignore
  }
}

function removeDirRobustSync(targetPath) {
  if (!fs.existsSync(targetPath)) return { ok: true };
  clearReadOnlyRecursive(targetPath);
  try {
    fs.rmSync(targetPath, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 });
    return { ok: true };
  } catch (err) {
    const code = err?.code || '';
    const isLocked = code === 'EBUSY' || code === 'EPERM' || code === 'EACCES' || code === 'ENOTEMPTY';
    return { ok: false, locked: isLocked, error: err };
  }
}

function moveDirAtomicOrCopy(srcDir, destDir) {
  try {
    fs.renameSync(srcDir, destDir);
  } catch (err) {
    if (err?.code === 'EXDEV' || err?.code === 'EPERM') {
      fs.cpSync(srcDir, destDir, { recursive: true });
      removeDirRobustSync(srcDir);
    } else {
      throw err;
    }
  }
}

async function downloadAndExtractZip({ spec, rawUrl, stagingRoot, logs }) {
  let zipDownloadUrl = '';
  let zipSourceDesc = '';

  if (spec) {
    // Check latest release for a .zip asset first
    try {
      const releaseResp = await fetchGitHubJson(
        `https://api.github.com/repos/${spec.owner}/${spec.repo}/releases/latest`,
        8000
      );
      if (releaseResp.ok && releaseResp.data) {
        const zipAsset = (releaseResp.data.assets || []).find((a) =>
          String(a.name || '').toLowerCase().endsWith('.zip')
        );
        if (zipAsset?.browser_download_url) {
          zipDownloadUrl = zipAsset.browser_download_url;
          zipSourceDesc = `Release 压缩包 (${zipAsset.name})`;
        } else if (releaseResp.data.zipball_url) {
          zipDownloadUrl = releaseResp.data.zipball_url;
          zipSourceDesc = `Release 源码包 (${releaseResp.data.tag_name})`;
        }
      }
    } catch {
      // fall through to default branch zipball
    }

    if (!zipDownloadUrl) {
      zipDownloadUrl = `https://api.github.com/repos/${spec.owner}/${spec.repo}/zipball`;
      zipSourceDesc = `GitHub 默认分支源码压缩包 (${spec.fullName})`;
    }
  } else if (/^https?:\/\/.+\.zip(\?.*)?$/i.test(rawUrl)) {
    zipDownloadUrl = rawUrl;
    zipSourceDesc = 'ZIP 直链';
  } else {
    throw new Error('Release ZIP 模式仅支持 GitHub 仓库地址或 .zip 压缩包直链');
  }

  logs.push(`正在下载 ${zipSourceDesc}...`);
  const resp = await fetch(zipDownloadUrl, {
    headers: buildGitHubHeaders(),
    redirect: 'follow',
    signal: AbortSignal.timeout(90000),
  });

  if (!resp.ok) {
    throw new Error(`下载压缩包失败（HTTP ${resp.status}）`);
  }

  const zipBuffer = Buffer.from(await resp.arrayBuffer());
  const zipFile = path.join(stagingRoot, 'download.zip');
  const extractDir = path.join(stagingRoot, 'extracted');
  fs.writeFileSync(zipFile, zipBuffer);
  fs.mkdirSync(extractDir, { recursive: true });
  logs.push(`下载完成（${formatBytes(zipBuffer.length)}），正在解压...`);

  const psCmd = `Expand-Archive -LiteralPath '${zipFile.replace(/'/g, "''")}' -DestinationPath '${extractDir.replace(/'/g, "''")}' -Force`;
  await execFileAsync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', psCmd],
    {
      encoding: 'utf8',
      timeout: 60000,
      windowsHide: true,
    }
  );

  // If GitHub zipball wraps everything in a single top-level directory, unwrap it
  const topEntries = fs
    .readdirSync(extractDir, { withFileTypes: true })
    .filter((e) => !e.name.startsWith('__MACOSX'));

  let contentDir = extractDir;
  if (topEntries.length === 1 && topEntries[0].isDirectory()) {
    contentDir = path.join(extractDir, topEntries[0].name);
  }

  // Record lightweight metadata inside AIHub-installed zip directory for future updates
  try {
    fs.writeFileSync(
      path.join(contentDir, META_FILENAME),
      JSON.stringify(
        {
          repoUrl: spec ? spec.htmlUrl : rawUrl,
          owner: spec?.owner || '',
          repo: spec?.repo || '',
          method: 'release-zip',
          installedAt: new Date().toISOString(),
        },
        null,
        2
      ),
      'utf8'
    );
  } catch {
    // non-fatal
  }

  return contentDir;
}

/**
 * Install a plugin from GitHub (via `git clone --depth 1` or `release-zip`).
 * Uses an isolated temp staging folder first, then moves cleanly into the target plugin dir.
 * NEVER modifies `~/.gemini/config/config.json`.
 */
export async function installPlugin({
  repoUrl,
  appId = 'antigravity',
  method,
  dirName,
  targetDirOverride,
} = {}) {
  const logs = [];
  const rawInput = String(repoUrl || '').trim();
  if (!rawInput) {
    return { ok: false, message: '请提供有效的 GitHub 仓库地址或 owner/repo', logs };
  }

  const spec = parseGitHubRepoSpec(rawInput);
  const isHttpGit = /^https?:\/\/.+/i.test(rawInput);
  if (!spec && !isHttpGit) {
    return {
      ok: false,
      message: '仓库地址格式无效，请输入 owner/repo 或以 https:// 开头的 GitHub 链接。',
      logs,
    };
  }

  const cloneUrl = spec ? spec.cloneUrl : rawInput;
  const fallbackName = spec
    ? spec.repo
    : path.basename(rawInput.split('?')[0], '.git').replace(/\.zip$/i, '') || `plugin-${Date.now()}`;
  const safeDirName = sanitizeDirName(dirName || fallbackName);
  if (!safeDirName || !isSafeSubdirName(safeDirName)) {
    return { ok: false, message: '插件目录名非法，请使用字母、数字、连字符或下划线。', logs };
  }

  const pluginDir = resolvePluginDir(appId, targetDirOverride);
  fs.mkdirSync(pluginDir, { recursive: true });

  const finalDir = path.join(pluginDir, safeDirName);
  if (fs.existsSync(finalDir)) {
    return {
      ok: false,
      message: `目标目录 ${safeDirName} 已存在，请在「插件管理」中点击“更新”或更换自定义目录名。`,
      logs: [`目标路径已存在：${finalDir}`],
    };
  }

  const requestedMethod = method || getSettings()?.github?.defaultInstallMethod || 'auto';
  const preferGit =
    requestedMethod === 'git' || (requestedMethod === 'auto' && isGitAvailable());

  const stagingRoot = path.join(os.tmpdir(), `aihub-plugin-stage-${crypto.randomUUID()}`);
  fs.mkdirSync(stagingRoot, { recursive: true });
  logs.push(`目标软件：${appId} | 目标目录：${pluginDir}`);

  let methodUsed = preferGit ? 'git' : 'release-zip';
  let stagedPluginPath = '';

  try {
    if (preferGit) {
      const stagedClone = path.join(stagingRoot, safeDirName);
      logs.push(`正在通过 Git 浅克隆：${cloneUrl}`);
      try {
        const { stdout, stderr } = await execFileAsync(
          'git',
          ['clone', '--depth', '1', '--single-branch', cloneUrl, stagedClone],
          {
            encoding: 'utf8',
            timeout: 120000,
            maxBuffer: 8 * 1024 * 1024,
            windowsHide: true,
          }
        );
        if (stdout?.trim()) logs.push(...stdout.trim().split(/\r?\n/));
        if (stderr?.trim()) logs.push(...stderr.trim().split(/\r?\n/));
        stagedPluginPath = stagedClone;
        methodUsed = 'git';
      } catch (gitErr) {
        const errOut = `${gitErr?.stderr || ''}\n${gitErr?.message || ''}`.trim();
        logs.push(`Git 克隆失败：${errOut}`);
        if (requestedMethod === 'auto' && spec) {
          logs.push('自动回退至 Release ZIP 下载模式...');
          stagedPluginPath = await downloadAndExtractZip({ spec, rawUrl: rawInput, stagingRoot, logs });
          methodUsed = 'release-zip';
        } else {
          throw new Error(`Git 克隆失败：${errOut}`);
        }
      }
    } else {
      stagedPluginPath = await downloadAndExtractZip({ spec, rawUrl: rawInput, stagingRoot, logs });
      methodUsed = 'release-zip';
    }

    logs.push(`正在部署到：${finalDir}`);
    moveDirAtomicOrCopy(stagedPluginPath, finalDir);
    logs.push('文件部署完成（未改动宿主 config.json）。');

    const installedPlugin = inspectSinglePluginDir(finalDir, safeDirName, appId);
    const { conflicts } = await getInstalledPlugins(appId, { targetDirOverride });

    let needsManualSetup = false;
    let setupHint;
    if (installedPlugin.hasInstallScript) {
      needsManualSetup = true;
      setupHint = `检测到该插件包含专用安装脚本（${path.basename(installedPlugin.installScriptPath || 'install.ps1')}），如需启用额外启动器注入请按插件文档运行；AIHub 不会自动修改宿主 config.json。`;
      logs.push(`提示：${setupHint}`);
    } else {
      logs.push('重启对应软件后即可加载新部署的插件。');
    }

    if (conflicts.length > 0) {
      logs.push(`⚠️ 冲突提醒：${conflicts.map((c) => c.title).join('；')}`);
    }

    addActivityLog(
      'plugin',
      'success',
      `已安装插件：${installedPlugin.displayName}（${appId}）`,
      spec ? spec.htmlUrl : rawInput
    );

    return {
      ok: true,
      message: `已成功部署插件 ${installedPlugin.displayName}（${methodUsed === 'git' ? 'Git 克隆' : 'ZIP 解压'}）`,
      methodUsed,
      plugin: installedPlugin,
      logs,
      needsManualSetup,
      ...(setupHint ? { setupHint } : {}),
      conflicts,
    };
  } catch (err) {
    const errMsg = err?.message || String(err);
    logs.push(`安装失败：${errMsg}`);
    addActivityLog('plugin', 'error', `插件安装失败：${safeDirName}`, errMsg);
    return {
      ok: false,
      message: `插件部署失败：${errMsg}`,
      methodUsed,
      logs,
    };
  } finally {
    removeDirRobustSync(stagingRoot);
  }
}

/**
 * Update an installed plugin via `git pull --ff-only` (if Git repo) or re-downloading ZIP.
 */
export async function updatePlugin(dirName, appId = 'antigravity', targetDirOverride) {
  const logs = [];
  if (!isSafeSubdirName(dirName)) {
    return { ok: false, dirName, appId, message: '非法的插件目录名', logs };
  }

  const pluginDir = resolvePluginDir(appId, targetDirOverride);
  const pluginPath = path.resolve(pluginDir, dirName);
  if (!pluginPath.startsWith(pluginDir + path.sep) || !fs.existsSync(pluginPath)) {
    return { ok: false, dirName, appId, message: `未找到已安装插件：${dirName}`, logs };
  }

  const currentInfo = inspectSinglePluginDir(pluginPath, dirName, appId);

  // Case 1: Git repository -> git pull --ff-only
  if (currentInfo.isGitRepo) {
    logs.push(`检测到 Git 仓库，正在执行 git pull --ff-only（${dirName}）...`);
    try {
      const { stdout, stderr } = await execFileAsync(
        'git',
        ['-C', pluginPath, 'pull', '--ff-only'],
        {
          encoding: 'utf8',
          timeout: 90000,
          maxBuffer: 4 * 1024 * 1024,
          windowsHide: true,
        }
      );
      if (stdout?.trim()) logs.push(...stdout.trim().split(/\r?\n/));
      if (stderr?.trim()) logs.push(...stderr.trim().split(/\r?\n/));

      const updatedPlugin = inspectSinglePluginDir(pluginPath, dirName, appId);
      const upToDate = /already up to date/i.test(stdout || '');
      addActivityLog(
        'plugin',
        'success',
        upToDate ? `插件已是最新：${updatedPlugin.displayName}` : `已更新插件：${updatedPlugin.displayName}`
      );
      return {
        ok: true,
        dirName,
        appId,
        message: upToDate
          ? `${updatedPlugin.displayName} 已是最新版本`
          : `已成功更新 ${updatedPlugin.displayName}（当前版本 v${updatedPlugin.version}）`,
        logs,
        plugin: updatedPlugin,
      };
    } catch (err) {
      const detail = `${err?.stderr || ''}\n${err?.stdout || ''}\n${err?.message || ''}`.trim();
      logs.push(`Git 更新失败：${detail}`);
      const locked = /permission denied|unable to unlink|ebusy|eperm/i.test(detail);
      if (locked) {
        return {
          ok: false,
          locked: true,
          dirName,
          appId,
          message: '文件正被运行中的软件占用，请先停止或重启对应软件后再试',
          logs,
        };
      }
      addActivityLog('plugin', 'error', `更新插件失败：${dirName}`, detail);
      return {
        ok: false,
        dirName,
        appId,
        message: `更新失败：${detail || '请检查网络连接或本地改动冲突'}`,
        logs,
      };
    }
  }

  // Case 2: Non-git plugin with known GitHub repo URL -> re-download via release-zip
  if (currentInfo.repoUrl) {
    const spec = parseGitHubRepoSpec(currentInfo.repoUrl);
    if (!spec) {
      return {
        ok: false,
        dirName,
        appId,
        message: '该插件来源不是标准 GitHub 仓库，暂不支持自动重新下载更新。',
        logs,
      };
    }

    const stagingRoot = path.join(os.tmpdir(), `aihub-plugin-upd-${crypto.randomUUID()}`);
    const backupDir = `${pluginPath}.aihub-bak-${Date.now()}`;
    fs.mkdirSync(stagingRoot, { recursive: true });
    logs.push(`非 Git 仓库，将从 ${spec.fullName} 重新下载最新版本...`);

    try {
      const stagedContent = await downloadAndExtractZip({
        spec,
        rawUrl: currentInfo.repoUrl,
        stagingRoot,
        logs,
      });

      // Attempt atomic backup of existing dir (catches Windows file locks before deleting anything!)
      try {
        fs.renameSync(pluginPath, backupDir);
      } catch (lockErr) {
        const code = lockErr?.code || '';
        if (code === 'EBUSY' || code === 'EPERM' || code === 'EACCES') {
          return {
            ok: false,
            locked: true,
            dirName,
            appId,
            message: '文件正被运行中的软件占用，请先停止或重启对应软件后再试',
            logs,
          };
        }
        throw lockErr;
      }

      try {
        moveDirAtomicOrCopy(stagedContent, pluginPath);
        removeDirRobustSync(backupDir);
      } catch (swapErr) {
        // Restore backup on failure
        if (!fs.existsSync(pluginPath) && fs.existsSync(backupDir)) {
          try {
            fs.renameSync(backupDir, pluginPath);
          } catch {
            // ignore restore error
          }
        }
        throw swapErr;
      }

      const updatedPlugin = inspectSinglePluginDir(pluginPath, dirName, appId);
      addActivityLog('plugin', 'success', `已重新下载更新插件：${updatedPlugin.displayName}`);
      return {
        ok: true,
        dirName,
        appId,
        message: `已成功更新 ${updatedPlugin.displayName}（v${updatedPlugin.version}）`,
        logs,
        plugin: updatedPlugin,
      };
    } catch (err) {
      const msg = err?.message || String(err);
      logs.push(`更新失败：${msg}`);
      return { ok: false, dirName, appId, message: `更新失败：${msg}`, logs };
    } finally {
      removeDirRobustSync(stagingRoot);
    }
  }

  return {
    ok: false,
    dirName,
    appId,
    message: '该插件既不是 Git 仓库，也未在 plugin.json 中声明 GitHub 仓库地址，无法自动更新。',
    logs,
  };
}

/**
 * Uninstall a plugin directory cleanly; handles Windows file locks gracefully without crashing.
 */
export async function uninstallPlugin(dirName, appId = 'antigravity', targetDirOverride) {
  if (!isSafeSubdirName(dirName)) {
    return {
      ok: false,
      dirName,
      appId,
      message: '非法的插件目录名，已拒绝删除。',
    };
  }

  const pluginDir = resolvePluginDir(appId, targetDirOverride);
  const pluginPath = path.resolve(pluginDir, dirName);
  if (!pluginPath.startsWith(pluginDir + path.sep)) {
    return {
      ok: false,
      dirName,
      appId,
      message: '目标路径超出插件目录范围，已拒绝删除。',
    };
  }

  if (!fs.existsSync(pluginPath)) {
    return {
      ok: false,
      dirName,
      appId,
      message: `插件目录 ${dirName} 不存在或已被移除。`,
    };
  }

  const res = removeDirRobustSync(pluginPath);
  if (!res.ok) {
    if (res.locked) {
      addActivityLog('plugin', 'warn', `卸载插件 ${dirName} 被文件占用拦截`, res.error?.message);
      return {
        ok: false,
        locked: true,
        dirName,
        appId,
        message: '文件正被运行中的软件占用，请先停止或重启对应软件后再试',
      };
    }
    const errMsg = res.error?.message || '未知删除错误';
    addActivityLog('plugin', 'error', `卸载插件 ${dirName} 失败`, errMsg);
    return {
      ok: false,
      dirName,
      appId,
      message: `卸载插件失败：${errMsg}`,
    };
  }

  addActivityLog('plugin', 'warn', `已卸载插件：${dirName}（${appId}）`);
  return {
    ok: true,
    dirName,
    appId,
    message: `已成功卸载插件 ${dirName}`,
  };
}
