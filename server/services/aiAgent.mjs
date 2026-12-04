import crypto from 'node:crypto';

import { getSettings, addActivityLog } from '../store.mjs';
import {
  getAppsWithStatus,
  launchApp,
  stopApp,
  restartApp,
  installApp,
} from './apps.mjs';
import {
  getInstalledPlugins,
  getCuratedCatalog,
  searchGitHubPlugins,
  inspectGitHubRepo,
  installPlugin,
  updatePlugin,
  uninstallPlugin,
} from './plugins.mjs';

const MAX_TOOL_ROUNDS = 5;
const PENDING_ACTION_TTL_MS = 30 * 60 * 1000; // 30 minutes
const MAX_PENDING_ACTIONS = 100;

/**
 * In-memory pending mutating actions waiting for user confirmation.
 * Map<actionId, { action: AiPendingAction, expiresAt: number }>
 */
const pendingActionsMap = new Map();

const READ_ONLY_TOOLS = new Set([
  'list_apps',
  'list_plugins',
  'check_plugin_conflicts',
  'list_curated_catalog',
  'search_github_plugins',
  'inspect_github_repo',
]);

const MUTATING_TOOLS = new Set([
  'launch_app',
  'restart_app',
  'stop_app',
  'install_app',
  'install_github_plugin',
  'update_plugin',
  'uninstall_plugin',
]);

const SYSTEM_PROMPT = `你是 **AIHub 智能管家**，运行在 Windows 桌面启动器 AIHub Launcher 中，专门帮助用户统一管理本地 AI 软件与 GitHub 插件生态。

你管理的内置 AI 软件包括：
- \`antigravity\`：Antigravity（Google Agentic IDE，支持原生插件、Sidecar、Skills、Hooks、MCP 与 CDP 界面增强，插件目录位于 \`~/.gemini/config/plugins\`）
- \`chatgpt\`：ChatGPT 桌面版（OpenAI Windows 客户端）
- \`workbuddy\`：WorkBuddy（桌面 AI 协作工作流伙伴）
- \`qoder\`：Qoder / Qoder CN（AI 编程工作台）
- \`claudecode\`：Claude Code（Anthropic 官方终端 CLI 编程代理，未安装时可通过 \`install_app\` 一键运行 \`npm install -g @anthropic-ai/claude-code\`，插件目录位于 \`~/.claude/plugins\`）
- 以及用户自行添加的其他自定义软件。

工作准则：
1. **先查后答、据实汇报**：涉及软件运行状态、已安装插件、冲突排查或 GitHub 仓库信息时，请主动调用只读工具获取真实实时数据，不要猜测。
2. **冲突预警**：特别注意 Antigravity 的 CDP 界面注入插件冲突（例如 \`agy-claude-studio\` 与 \`agy-powertools\` 同时安装会导致界面样式错乱与脚本冲突）；发现冲突或用户试图安装冲突插件时必须明确提醒。
3. **安全与确认**：绝不修改宿主 \`~/.gemini/config/config.json\`。启动/停止/重启/安装软件以及安装/更新/卸载插件属于变更操作——当处于“操作需用户确认”模式时，系统会自动生成确认卡片，你只需用简洁友好的中文说明将执行什么操作、影响是什么，并提醒用户点击卡片上的「确认执行」或「取消」。
4. **中文简洁表达**：回复结构清晰、精炼实用，使用自然的简体中文。`;

const TOOL_DEFINITIONS = [
  {
    type: 'function',
    function: {
      name: 'list_apps',
      description:
        '列出所有内置和自定义 AI 软件（Antigravity、ChatGPT、WorkBuddy、Qoder、Claude Code 等）的安装状态、路径、运行状态、PID、内存占用与已装插件数量。',
      parameters: {
        type: 'object',
        properties: {},
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'list_plugins',
      description: '列出指定 AI 软件已安装的本地插件清单、版本、能力标签与目录大小。',
      parameters: {
        type: 'object',
        properties: {
          appId: {
            type: 'string',
            description: '目标软件 ID，例如 antigravity、claudecode、chatgpt、workbuddy、qoder，默认 antigravity。',
          },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'check_plugin_conflicts',
      description:
        '检查指定软件已安装的插件之间是否存在已知冲突（如 agy-claude-studio 与 agy-powertools 共存冲突）。',
      parameters: {
        type: 'object',
        properties: {
          appId: {
            type: 'string',
            description: '目标软件 ID，默认 antigravity。',
          },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'list_curated_catalog',
      description: '获取 AIHub 内置精选插件市场列表（包含 Antigravity 与 Claude Code 精选 GitHub 插件及本地安装状态）。',
      parameters: {
        type: 'object',
        properties: {
          appId: {
            type: 'string',
            description: '可选，按软件 ID 过滤（如 antigravity 或 claudecode），不传则返回全部精选插件。',
          },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'search_github_plugins',
      description: '在 GitHub 实时搜索相关 AI 插件仓库，按 Star 数排序返回仓库名、描述、Star 数与地址。',
      parameters: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: 'GitHub 搜索关键词，例如 "antigravity plugin"、"agy-" 或 "claude code plugin"。',
          },
        },
        required: ['query'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'inspect_github_repo',
      description:
        '深度解析某个 GitHub 仓库（支持 owner/repo 或完整链接），读取元数据、最新 Release、plugin.json 预览、是否有 install.ps1 脚本以及与本地已装插件的冲突预警。',
      parameters: {
        type: 'object',
        properties: {
          repo: {
            type: 'string',
            description: 'GitHub 仓库，格式为 owner/repo 或 https://github.com/owner/repo。',
          },
        },
        required: ['repo'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'launch_app',
      description: '启动指定的 AI 软件（桌面应用直接拉起，Claude Code CLI 在新终端窗口中启动）。',
      parameters: {
        type: 'object',
        properties: {
          appId: {
            type: 'string',
            description: '软件 ID，例如 antigravity、chatgpt、workbuddy、qoder、claudecode。',
          },
          extraArgs: {
            type: 'array',
            items: { type: 'string' },
            description: '可选，本次启动附加的命令行参数。',
          },
        },
        required: ['appId'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'stop_app',
      description: '停止正在运行的指定 AI 软件进程。注意：停止 Antigravity 会关闭当前主工作台窗口，请务必提醒用户。',
      parameters: {
        type: 'object',
        properties: {
          appId: {
            type: 'string',
            description: '软件 ID。',
          },
          force: {
            type: 'boolean',
            description: '是否直接强制结束进程树，默认 false（优先温和关闭）。',
          },
        },
        required: ['appId'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'restart_app',
      description: '重启指定的 AI 软件（先停止再重新启动，适用于安装或卸载插件后使变更生效）。',
      parameters: {
        type: 'object',
        properties: {
          appId: {
            type: 'string',
            description: '软件 ID。',
          },
          force: {
            type: 'boolean',
            description: '是否强制结束旧进程，默认 false。',
          },
        },
        required: ['appId'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'install_app',
      description:
        '安装尚未安装的 AI 软件（例如为 claudecode 自动执行 npm install -g @anthropic-ai/claude-code，或为桌面软件打开官方下载页面）。',
      parameters: {
        type: 'object',
        properties: {
          appId: {
            type: 'string',
            description: '软件 ID，例如 claudecode、chatgpt、antigravity。',
          },
        },
        required: ['appId'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'install_github_plugin',
      description: '从 GitHub 下载并部署插件到目标 AI 软件的插件目录（支持 git 克隆或 release-zip 解压）。',
      parameters: {
        type: 'object',
        properties: {
          repoUrl: {
            type: 'string',
            description: 'GitHub 仓库地址或 owner/repo，例如 xukp20/agy-lens。',
          },
          appId: {
            type: 'string',
            description: '目标软件 ID，默认 antigravity（Claude Code 插件填 claudecode）。',
          },
          method: {
            type: 'string',
            enum: ['auto', 'git', 'release-zip'],
            description: '部署方式，默认 auto。',
          },
          dirName: {
            type: 'string',
            description: '可选，自定义部署目录名。',
          },
        },
        required: ['repoUrl'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'update_plugin',
      description: '更新目标软件已安装的某个插件（Git 仓库执行 git pull --ff-only，否则尝试重新下载）。',
      parameters: {
        type: 'object',
        properties: {
          dirName: {
            type: 'string',
            description: '已安装插件的目录名（dirName）。',
          },
          appId: {
            type: 'string',
            description: '目标软件 ID，默认 antigravity。',
          },
        },
        required: ['dirName'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'uninstall_plugin',
      description: '卸载并删除目标软件插件目录中的指定插件。',
      parameters: {
        type: 'object',
        properties: {
          dirName: {
            type: 'string',
            description: '要卸载的插件目录名（dirName）。',
          },
          appId: {
            type: 'string',
            description: '目标软件 ID，默认 antigravity。',
          },
        },
        required: ['dirName'],
      },
    },
  },
];

function cleanupExpiredPendingActions() {
  const now = Date.now();
  for (const [key, entry] of pendingActionsMap.entries()) {
    if (entry.expiresAt <= now) {
      pendingActionsMap.delete(key);
    }
  }
  while (pendingActionsMap.size > MAX_PENDING_ACTIONS) {
    const firstKey = pendingActionsMap.keys().next().value;
    if (!firstKey) break;
    pendingActionsMap.delete(firstKey);
  }
}

function resolveChatCompletionsUrl(baseUrl) {
  const trimmed = String(baseUrl || 'https://api.deepseek.com/v1')
    .trim()
    .replace(/\/+$/, '');
  if (/\/chat\/completions$/i.test(trimmed)) {
    return trimmed;
  }
  return `${trimmed}/chat/completions`;
}

function getEffectiveAiConfig(override = {}) {
  const saved = getSettings().ai || {};
  return {
    baseUrl:
      typeof override?.baseUrl === 'string' && override.baseUrl.trim()
        ? override.baseUrl.trim()
        : saved.baseUrl || 'https://api.deepseek.com/v1',
    apiKey:
      typeof override?.apiKey === 'string' && override.apiKey.trim()
        ? override.apiKey.trim()
        : saved.apiKey || '',
    model:
      typeof override?.model === 'string' && override.model.trim()
        ? override.model.trim()
        : saved.model || 'deepseek-chat',
    autoApprove:
      typeof override?.autoApprove === 'boolean'
        ? override.autoApprove
        : Boolean(saved.autoApprove),
  };
}

function formatHttpErrorMessage(status, bodyJson, fallbackText) {
  const apiMsg = bodyJson?.error?.message || bodyJson?.message || fallbackText || '';
  if (status === 401) {
    return 'API Key 无效或已过期（HTTP 401），请前往「设置」核对密钥是否正确。';
  }
  if (status === 402) {
    return 'API 账户余额不足（HTTP 402），请先前往服务商控制台充值。';
  }
  if (status === 403) {
    return `没有权限访问该模型或接口（HTTP 403）${apiMsg ? `：${apiMsg}` : ''}`;
  }
  if (status === 404) {
    return `接口地址或模型名称不存在（HTTP 404），请检查 Base URL 与模型名称${apiMsg ? `：${apiMsg}` : ''}`;
  }
  if (status === 429) {
    return '请求触发速率限制或并发配额上限（HTTP 429），请稍后再试。';
  }
  if (status >= 500) {
    return `AI 服务端暂时异常（HTTP ${status}），请稍后重试。`;
  }
  return `请求失败（HTTP ${status}）${apiMsg ? `：${apiMsg}` : ''}`;
}

async function callChatCompletion({ baseUrl, apiKey, model, messages, tools, maxTokens, timeoutMs = 60000 }) {
  const endpoint = resolveChatCompletionsUrl(baseUrl);
  const payload = {
    model,
    messages,
  };
  if (Array.isArray(tools) && tools.length > 0) {
    payload.tools = tools;
    payload.tool_choice = 'auto';
  }
  if (Number.isFinite(maxTokens) && maxTokens > 0) {
    payload.max_tokens = maxTokens;
  }

  let res;
  try {
    res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    const msg =
      err?.name === 'TimeoutError'
        ? '连接 AI 接口超时，请检查网络连通性或代理设置。'
        : `无法连接到 AI 接口（${endpoint}）：${err?.message || '网络错误'}`;
    return { ok: false, status: 0, message: msg };
  }

  let data = null;
  let rawText = '';
  try {
    rawText = await res.text();
    data = rawText ? JSON.parse(rawText) : null;
  } catch {
    data = null;
  }

  if (!res.ok) {
    return {
      ok: false,
      status: res.status,
      message: formatHttpErrorMessage(res.status, data, rawText.slice(0, 200)),
      data,
    };
  }

  return { ok: true, status: res.status, data };
}

/**
 * Lightweight connectivity check against DeepSeek / OpenAI-compatible API.
 */
export async function testAiConnection(overrideConfig = {}) {
  const cfg = getEffectiveAiConfig(overrideConfig);
  if (!cfg.apiKey) {
    return {
      ok: false,
      latencyMs: 0,
      model: cfg.model,
      message: '尚未填写 API Key，请先输入 DeepSeek 或 OpenAI 兼容 API Key 再测试。',
    };
  }

  const t0 = Date.now();
  const resp = await callChatCompletion({
    baseUrl: cfg.baseUrl,
    apiKey: cfg.apiKey,
    model: cfg.model,
    messages: [{ role: 'user', content: 'Hi, reply OK.' }],
    maxTokens: 16,
    timeoutMs: 18000,
  });
  const latencyMs = Date.now() - t0;

  if (!resp.ok) {
    addActivityLog('ai', 'warn', `AI 接口连通测试失败（${cfg.model}）`, resp.message);
    return {
      ok: false,
      latencyMs,
      model: cfg.model,
      message: resp.message,
    };
  }

  const usedModel = resp.data?.model || cfg.model;
  addActivityLog('ai', 'success', `AI 接口连通测试成功（${usedModel}，${latencyMs} ms）`);
  return {
    ok: true,
    latencyMs,
    model: usedModel,
    message: `连接成功！模型 ${usedModel} 响应正常（耗时 ${latencyMs} ms）。`,
  };
}

function safeParseToolArgs(rawArgs) {
  if (!rawArgs) return {};
  if (typeof rawArgs === 'object') return rawArgs;
  try {
    const parsed = JSON.parse(String(rawArgs));
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

async function executeToolCall(toolName, args = {}) {
  switch (toolName) {
    case 'list_apps': {
      const apps = await getAppsWithStatus({ forceRefresh: true });
      const compact = apps.map((a) => ({
        id: a.id,
        name: a.name,
        kind: a.kind,
        installed: a.installed,
        status: a.status,
        running: a.running,
        pids: a.pids,
        memoryMb: a.memoryMb,
        processCount: a.processCount,
        pluginCount: a.pluginCount,
        executablePath: a.executablePath,
        pluginDir: a.pluginDir,
        launchArgsEnabled: a.launchArgsEnabled,
        launchArgs: a.launchArgs,
        installCommand: a.installCommand,
      }));
      const runningCount = compact.filter((a) => a.running).length;
      const installedCount = compact.filter((a) => a.installed).length;
      return {
        ok: true,
        summary: `已检测 ${compact.length} 款软件（已安装 ${installedCount} 款，运行中 ${runningCount} 款）`,
        result: { apps: compact },
      };
    }

    case 'list_plugins': {
      const appId = args.appId || 'antigravity';
      const data = await getInstalledPlugins(appId);
      const compactPlugins = data.plugins.map((p) => ({
        dirName: p.dirName,
        displayName: p.displayName,
        version: p.version,
        description: p.description.slice(0, 140),
        author: p.author,
        repoUrl: p.repoUrl,
        isGitRepo: p.isGitRepo,
        sizeText: p.sizeText,
        capabilities: p.capabilities,
        conflictGroup: p.conflictGroup,
        hasInstallScript: p.hasInstallScript,
      }));
      return {
        ok: true,
        summary: `${appId} 共发现 ${compactPlugins.length} 个已装插件${data.conflicts.length > 0 ? `（存在 ${data.conflicts.length} 项冲突）` : ''}`,
        result: {
          appId: data.appId,
          pluginDir: data.pluginDir,
          count: compactPlugins.length,
          plugins: compactPlugins,
          conflicts: data.conflicts,
        },
      };
    }

    case 'check_plugin_conflicts': {
      const appId = args.appId || 'antigravity';
      const data = await getInstalledPlugins(appId);
      return {
        ok: true,
        summary:
          data.conflicts.length > 0
            ? `在 ${appId} 发现 ${data.conflicts.length} 项插件冲突`
            : `${appId} 当前已装的 ${data.plugins.length} 个插件无已知冲突`,
        result: {
          appId,
          pluginCount: data.plugins.length,
          hasConflicts: data.conflicts.length > 0,
          conflicts: data.conflicts,
        },
      };
    }

    case 'list_curated_catalog': {
      const items = await getCuratedCatalog(args.appId);
      return {
        ok: true,
        summary: `已获取 ${items.length} 款精选插件`,
        result: {
          items: items.map((c) => ({
            id: c.id,
            repo: c.repo,
            name: c.name,
            appId: c.appId,
            category: c.category,
            installType: c.installType,
            conflictGroup: c.conflictGroup,
            conflictNote: c.conflictNote,
            installed: c.installed,
            installedVersion: c.installedVersion,
          })),
        },
      };
    }

    case 'search_github_plugins': {
      const query = String(args.query || '').trim();
      const res = await searchGitHubPlugins(query);
      const topItems = (res.items || []).slice(0, 10).map((r) => ({
        fullName: r.fullName,
        description: r.description,
        stars: r.stars,
        language: r.language,
        htmlUrl: r.htmlUrl,
        updatedAt: r.updatedAt,
        topics: r.topics,
      }));
      return {
        ok: !res.rateLimited && !res.message,
        summary: res.message || `GitHub 搜索 "${query}" 返回 ${topItems.length} 条热门仓库`,
        result: { ...res, items: topItems },
      };
    }

    case 'inspect_github_repo': {
      const repo = String(args.repo || '').trim();
      const res = await inspectGitHubRepo(repo);
      return {
        ok: Boolean(res.ok),
        summary: res.ok
          ? `已解析仓库 ${res.repo?.fullName}（★${res.repo?.stars || 0}）${res.conflictWarning ? ' [含冲突预警]' : ''}`
          : res.message || '仓库解析失败',
        result: res,
      };
    }

    case 'launch_app': {
      const res = await launchApp(args.appId, { extraArgs: args.extraArgs });
      return { ok: res.ok, summary: res.message, result: res };
    }

    case 'stop_app': {
      const res = await stopApp(args.appId, { force: Boolean(args.force) });
      return { ok: res.ok, summary: res.message, result: res };
    }

    case 'restart_app': {
      const res = await restartApp(args.appId, { force: Boolean(args.force) });
      return { ok: res.ok, summary: res.message, result: res };
    }

    case 'install_app': {
      const res = await installApp(args.appId);
      return { ok: res.ok, summary: res.message, result: res };
    }

    case 'install_github_plugin': {
      const res = await installPlugin({
        repoUrl: args.repoUrl,
        appId: args.appId || 'antigravity',
        method: args.method,
        dirName: args.dirName,
      });
      return { ok: res.ok, summary: res.message, result: res };
    }

    case 'update_plugin': {
      const res = await updatePlugin(args.dirName, args.appId || 'antigravity');
      return { ok: res.ok, summary: res.message, result: res };
    }

    case 'uninstall_plugin': {
      const res = await uninstallPlugin(args.dirName, args.appId || 'antigravity');
      return { ok: res.ok, summary: res.message, result: res };
    }

    default:
      return {
        ok: false,
        summary: `未知工具：${toolName}`,
        result: { ok: false, message: `未知工具：${toolName}` },
      };
  }
}

function buildPendingAction(toolName, args = {}) {
  const actionId = crypto.randomUUID();
  let title = `执行操作：${toolName}`;
  let description = JSON.stringify(args);
  let riskLevel = 'medium';

  switch (toolName) {
    case 'launch_app':
      title = `启动软件：${args.appId}`;
      description = `将启动本地 AI 软件 ${args.appId}${Array.isArray(args.extraArgs) && args.extraArgs.length ? `（附加参数：${args.extraArgs.join(' ')}）` : ''}。`;
      riskLevel = 'low';
      break;
    case 'stop_app':
      title = `停止软件：${args.appId}`;
      description = `将结束 ${args.appId} 的运行进程${args.force ? '（强制模式）' : '（优先温和关闭）'}。${args.appId === 'antigravity' ? ' 注意：这会关闭当前运行的 Antigravity 窗口！' : ''}`;
      riskLevel = 'high';
      break;
    case 'restart_app':
      title = `重启软件：${args.appId}`;
      description = `将先关闭并重新启动 ${args.appId}，以便加载最新配置或插件变更。`;
      riskLevel = args.appId === 'antigravity' ? 'high' : 'medium';
      break;
    case 'install_app':
      title = `安装软件：${args.appId}`;
      description =
        args.appId === 'claudecode'
          ? '将执行 npm install -g @anthropic-ai/claude-code 全局安装 Claude Code CLI。'
          : `将触发 ${args.appId} 的安装流程或打开官方下载页面。`;
      riskLevel = 'medium';
      break;
    case 'install_github_plugin':
      title = `部署 GitHub 插件：${args.repoUrl}`;
      description = `将从 GitHub 下载 ${args.repoUrl} 并部署到 ${args.appId || 'antigravity'} 插件目录（方式：${args.method || 'auto'}，不修改宿主 config.json）。`;
      riskLevel = 'medium';
      break;
    case 'update_plugin':
      title = `更新插件：${args.dirName}`;
      description = `将拉取并更新 ${args.appId || 'antigravity'} 中的插件 ${args.dirName}。`;
      riskLevel = 'low';
      break;
    case 'uninstall_plugin':
      title = `卸载插件：${args.dirName}`;
      description = `将从 ${args.appId || 'antigravity'} 插件目录永久删除 ${args.dirName}（若文件被运行中进程占用将安全拦截）。`;
      riskLevel = 'high';
      break;
  }

  return {
    actionId,
    toolName,
    title,
    description,
    riskLevel,
    arguments: args,
    createdAt: new Date().toISOString(),
  };
}

/**
 * Multi-turn DeepSeek / OpenAI-compatible chat with real tool calling and
 * confirmation-gated mutating actions.
 */
export async function chatWithAgent({ messages = [], autoApprove } = {}) {
  const cfg = getEffectiveAiConfig({ autoApprove });
  const toolCallsLog = [];
  const pendingActions = [];

  if (!cfg.apiKey) {
    return {
      ok: false,
      reply:
        '尚未配置 DeepSeek / AI API Key。请先点击顶部或侧边栏的「设置」，填入 API Key 并点击「测试连接」，即可开启 AI 管家自动巡检软件状态与部署 GitHub 插件。',
      model: cfg.model,
      toolCalls: [],
      pendingActions: [],
      error: 'API Key 未配置',
    };
  }

  const sanitizedHistory = (Array.isArray(messages) ? messages : [])
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .slice(-24)
    .map((m) => ({ role: m.role, content: m.content }));

  if (sanitizedHistory.length === 0) {
    return {
      ok: false,
      reply: '请输入您想让 AI 管家协助处理的问题或指令。',
      model: cfg.model,
      toolCalls: [],
      pendingActions: [],
      error: 'Empty messages',
    };
  }

  const conversation = [{ role: 'system', content: SYSTEM_PROMPT }, ...sanitizedHistory];
  const reasoningParts = [];
  let finalReply = '';
  let usedModel = cfg.model;

  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    const resp = await callChatCompletion({
      baseUrl: cfg.baseUrl,
      apiKey: cfg.apiKey,
      model: cfg.model,
      messages: conversation,
      tools: TOOL_DEFINITIONS,
      timeoutMs: 65000,
    });

    if (!resp.ok) {
      addActivityLog('ai', 'error', `AI 管家对话失败（${cfg.model}）`, resp.message);
      return {
        ok: false,
        reply: `AI 管家请求失败：${resp.message}`,
        ...(reasoningParts.length ? { reasoningContent: reasoningParts.join('\n\n') } : {}),
        model: usedModel,
        toolCalls: toolCallsLog,
        pendingActions,
        error: resp.message,
      };
    }

    usedModel = resp.data?.model || usedModel;
    const choice = resp.data?.choices?.[0];
    const msg = choice?.message;
    if (!msg) {
      return {
        ok: false,
        reply: 'AI 服务返回了空响应，请稍后重试。',
        model: usedModel,
        toolCalls: toolCallsLog,
        pendingActions,
        error: 'Empty choice',
      };
    }

    if (typeof msg.reasoning_content === 'string' && msg.reasoning_content.trim()) {
      reasoningParts.push(msg.reasoning_content.trim());
    }

    const rawToolCalls = Array.isArray(msg.tool_calls) ? msg.tool_calls : [];
    if (rawToolCalls.length === 0) {
      finalReply = typeof msg.content === 'string' ? msg.content.trim() : '';
      break;
    }

    // Push assistant tool_calls turn back into conversation (preserve reasoning_content for deepseek-reasoner)
    const assistantMsg = {
      role: 'assistant',
      content: msg.content ?? '',
      tool_calls: rawToolCalls,
    };
    if (typeof msg.reasoning_content === 'string') {
      assistantMsg.reasoning_content = msg.reasoning_content;
    }
    conversation.push(assistantMsg);

    let hasNewPendingActions = false;

    for (const tc of rawToolCalls) {
      const tcId = tc.id || crypto.randomUUID();
      const toolName = tc.function?.name || '';
      const parsedArgs = safeParseToolArgs(tc.function?.arguments);

      if (READ_ONLY_TOOLS.has(toolName) || (MUTATING_TOOLS.has(toolName) && cfg.autoApprove)) {
        try {
          const execRes = await executeToolCall(toolName, parsedArgs);
          toolCallsLog.push({
            id: tcId,
            name: toolName,
            arguments: parsedArgs,
            status: execRes.ok ? 'executed' : 'error',
            summary: execRes.summary,
            result: execRes.result,
          });
          conversation.push({
            role: 'tool',
            tool_call_id: tcId,
            content: JSON.stringify(execRes.result),
          });
        } catch (err) {
          const errMsg = err?.message || String(err);
          toolCallsLog.push({
            id: tcId,
            name: toolName,
            arguments: parsedArgs,
            status: 'error',
            summary: `执行出错：${errMsg}`,
            result: { ok: false, message: errMsg },
          });
          conversation.push({
            role: 'tool',
            tool_call_id: tcId,
            content: JSON.stringify({ ok: false, message: errMsg }),
          });
        }
      } else if (MUTATING_TOOLS.has(toolName)) {
        cleanupExpiredPendingActions();
        const pending = buildPendingAction(toolName, parsedArgs);
        pendingActionsMap.set(pending.actionId, {
          action: pending,
          expiresAt: Date.now() + PENDING_ACTION_TTL_MS,
        });
        pendingActions.push(pending);
        hasNewPendingActions = true;

        toolCallsLog.push({
          id: tcId,
          name: toolName,
          arguments: parsedArgs,
          status: 'pending',
          summary: `等待用户确认：${pending.title}`,
          result: { pendingActionId: pending.actionId },
        });
        conversation.push({
          role: 'tool',
          tool_call_id: tcId,
          content: JSON.stringify({
            status: 'pending_user_confirmation',
            actionId: pending.actionId,
            title: pending.title,
            message:
              '该操作需要用户手动确认，系统已在前端生成操作确认卡片。请勿重复调用该工具，直接向用户简洁说明此操作内容并提示点击确认按钮。',
          }),
        });
      } else {
        toolCallsLog.push({
          id: tcId,
          name: toolName,
          arguments: parsedArgs,
          status: 'error',
          summary: `不支持的工具：${toolName}`,
        });
        conversation.push({
          role: 'tool',
          tool_call_id: tcId,
          content: JSON.stringify({ ok: false, message: `Unknown tool: ${toolName}` }),
        });
      }
    }

    // If pending actions were queued, ask the model for one clean final summary without tools
    if (hasNewPendingActions) {
      const summaryResp = await callChatCompletion({
        baseUrl: cfg.baseUrl,
        apiKey: cfg.apiKey,
        model: cfg.model,
        messages: conversation,
        tools: [],
        timeoutMs: 45000,
      });
      if (summaryResp.ok) {
        const summaryMsg = summaryResp.data?.choices?.[0]?.message;
        if (typeof summaryMsg?.reasoning_content === 'string' && summaryMsg.reasoning_content.trim()) {
          reasoningParts.push(summaryMsg.reasoning_content.trim());
        }
        finalReply = typeof summaryMsg?.content === 'string' ? summaryMsg.content.trim() : '';
      }
      if (!finalReply) {
        finalReply = `我已为你准备好以下待确认操作，请在下方卡片中点击「确认执行」或「取消」：\n${pendingActions
          .map((a) => `- **${a.title}**：${a.description}`)
          .join('\n')}`;
      }
      break;
    }
  }

  if (!finalReply) {
    finalReply =
      toolCallsLog.length > 0
        ? `已完成 ${toolCallsLog.length} 项工具调用，结果如上方卡片所示。`
        : '已完成处理，但模型未返回文本内容。';
  }

  return {
    ok: true,
    reply: finalReply,
    ...(reasoningParts.length ? { reasoningContent: reasoningParts.join('\n\n') } : {}),
    model: usedModel,
    toolCalls: toolCallsLog,
    pendingActions,
  };
}

/**
 * Confirm or reject a previously queued mutating agent action.
 */
export async function confirmAgentAction({ actionId, approved }) {
  cleanupExpiredPendingActions();
  const entry = pendingActionsMap.get(actionId);
  if (!entry) {
    return {
      ok: false,
      actionId,
      approved: Boolean(approved),
      message: '该待确认操作不存在、已执行或已过期，请重新向 AI 管家发起指令。',
    };
  }

  pendingActionsMap.delete(actionId);
  const { action } = entry;

  if (!approved) {
    addActivityLog('ai', 'info', `已取消 AI 待确认操作：${action.title}`);
    return {
      ok: true,
      actionId,
      approved: false,
      toolName: action.toolName,
      message: `已取消操作：${action.title}`,
    };
  }

  try {
    addActivityLog('ai', 'info', `用户已确认执行 AI 操作：${action.title}`);
    const execRes = await executeToolCall(action.toolName, action.arguments);
    return {
      ok: execRes.ok,
      actionId,
      approved: true,
      toolName: action.toolName,
      message: execRes.summary || (execRes.ok ? `已执行：${action.title}` : `执行失败：${action.title}`),
      result: execRes.result,
    };
  } catch (err) {
    const errMsg = err?.message || String(err);
    addActivityLog('ai', 'error', `执行 AI 确认操作失败：${action.title}`, errMsg);
    return {
      ok: false,
      actionId,
      approved: true,
      toolName: action.toolName,
      message: `执行失败：${errMsg}`,
    };
  }
}
