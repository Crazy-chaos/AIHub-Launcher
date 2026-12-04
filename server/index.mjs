import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  DATA_DIR,
  getSettings,
  updateSettings,
  getActivityLogs,
  addActivityLog,
} from './store.mjs';
import {
  getAppsWithStatus,
  addOrUpdateApp,
  removeCustomApp,
  launchApp,
  stopApp,
  restartApp,
  openAppDir,
  installApp,
} from './services/apps.mjs';
import {
  getInstalledPlugins,
  getCuratedCatalog,
  searchGitHubPlugins,
  inspectGitHubRepo,
  installPlugin,
  updatePlugin,
  uninstallPlugin,
} from './services/plugins.mjs';
import {
  testAiConnection,
  chatWithAgent,
  confirmAgentAction,
} from './services/aiAgent.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');
const DIST_DIR = path.join(PROJECT_ROOT, 'dist');

const PKG_VERSION = (() => {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(PROJECT_ROOT, 'package.json'), 'utf8'));
    return pkg.version || '1.0.0';
  } catch {
    return '1.0.0';
  }
})();

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
};

const MAX_BODY_BYTES = 2 * 1024 * 1024; // 2 MB
const startedAtMs = Date.now();
let activeServer = null;
let activePort = Number(process.env.PORT) || 18765;

function setCorsHeaders(req, res) {
  const origin = req.headers.origin;
  if (
    origin &&
    (/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(origin) || origin === 'null')
  ) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  } else {
    res.setHeader('Access-Control-Allow-Origin', 'http://127.0.0.1:5179');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;

    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(Object.assign(new Error('请求体过大（超过 2MB 限制）'), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(Object.assign(new Error('无效的 JSON 请求体'), { statusCode: 400 }));
      }
    });

    req.on('error', reject);
  });
}

async function serveStaticFile(req, res, pathname) {
  if (!fs.existsSync(DIST_DIR)) {
    sendJson(res, 404, {
      ok: false,
      message: '前端构建产物 dist/ 尚未生成，请先运行 npm run build 或通过 Vite 开发服务器访问。',
    });
    return;
  }

  let relPath;
  try {
    relPath = decodeURIComponent(pathname || '/');
  } catch {
    sendJson(res, 400, { ok: false, message: 'Bad Request' });
    return;
  }
  if (relPath === '/' || relPath === '') {
    relPath = '/index.html';
  }

  const normalized = path.normalize(relPath).replace(/^(\.\.[/\\])+/, '');
  let filePath = path.resolve(DIST_DIR, normalized.replace(/^[/\\]+/, ''));

  if (filePath !== DIST_DIR && !filePath.startsWith(DIST_DIR + path.sep)) {
    sendJson(res, 403, { ok: false, message: 'Forbidden' });
    return;
  }

  try {
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      // SPA fallback for client routes
      filePath = path.join(DIST_DIR, 'index.html');
    }

    if (!fs.existsSync(filePath)) {
      sendJson(res, 404, { ok: false, message: 'Not Found' });
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const mime = MIME_TYPES[ext] || 'application/octet-stream';
    // Use fs.promises.readFile for 100% compatibility with Electron app.asar archives
    const content = await fs.promises.readFile(filePath);
    res.writeHead(200, {
      'Content-Type': mime,
      'Content-Length': content.length,
      'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600',
    });
    if ((req.method || 'GET').toUpperCase() === 'HEAD') {
      res.end();
    } else {
      res.end(content);
    }
  } catch (err) {
    sendJson(res, 500, { ok: false, message: err?.message || '读取静态资源失败' });
  }
}

async function handleApiRequest(req, res, urlObj) {
  const method = (req.method || 'GET').toUpperCase();
  const pathname = urlObj.pathname.replace(/\/+$/, '') || '/';
  const searchParams = urlObj.searchParams;

  // Health
  if (method === 'GET' && pathname === '/api/health') {
    return sendJson(res, 200, {
      ok: true,
      version: PKG_VERSION,
      uptimeSec: Math.floor((Date.now() - startedAtMs) / 1000),
      port: activePort,
      platform: process.platform,
      dataDir: DATA_DIR,
      timestamp: new Date().toISOString(),
    });
  }

  // Activity Logs
  if (method === 'GET' && pathname === '/api/logs') {
    const limit = Number(searchParams.get('limit') || 100);
    return sendJson(res, 200, { logs: getActivityLogs(limit) });
  }

  // Settings
  if (method === 'GET' && pathname === '/api/settings') {
    return sendJson(res, 200, getSettings());
  }
  if (method === 'PUT' && pathname === '/api/settings') {
    const body = await readJsonBody(req);
    const settings = updateSettings(body);
    return sendJson(res, 200, { ok: true, settings });
  }

  // Apps: list & upsert
  if (method === 'GET' && pathname === '/api/apps') {
    const forceRefresh = searchParams.get('refresh') === '1' || searchParams.get('force') === '1';
    const apps = await getAppsWithStatus({ forceRefresh });
    return sendJson(res, 200, { apps });
  }
  if (method === 'POST' && pathname === '/api/apps') {
    const body = await readJsonBody(req);
    const hasId = typeof body?.id === 'string' && body.id.trim().length > 0;
    const hasName = typeof body?.name === 'string' && body.name.trim().length > 0;
    if (!body || (!hasId && !hasName)) {
      return sendJson(res, 400, { ok: false, message: '缺少软件名称 name 或软件 ID' });
    }
    const app = await addOrUpdateApp(body);
    return sendJson(res, 200, { ok: true, app });
  }

  // Apps: actions & delete by id
  const appActionMatch = pathname.match(/^\/api\/apps\/([^/]+)\/(launch|stop|restart|open-dir|install)$/);
  if (method === 'POST' && appActionMatch) {
    const appId = decodeURIComponent(appActionMatch[1]);
    const action = appActionMatch[2];
    const body = await readJsonBody(req);

    if (action === 'launch') {
      const result = await launchApp(appId, { extraArgs: body.extraArgs });
      return sendJson(res, 200, result);
    }
    if (action === 'stop') {
      const result = await stopApp(appId, { force: Boolean(body.force) });
      return sendJson(res, 200, result);
    }
    if (action === 'restart') {
      const result = await restartApp(appId, { force: Boolean(body.force) });
      return sendJson(res, 200, result);
    }
    if (action === 'open-dir') {
      const target = body.target === 'plugins' ? 'plugins' : 'install';
      const result = await openAppDir(appId, target);
      return sendJson(res, 200, result);
    }
    if (action === 'install') {
      const result = await installApp(appId);
      return sendJson(res, 200, result);
    }
  }

  const appIdMatch = pathname.match(/^\/api\/apps\/([^/]+)$/);
  if (method === 'DELETE' && appIdMatch) {
    const appId = decodeURIComponent(appIdMatch[1]);
    const result = await removeCustomApp(appId);
    const status = result.ok ? 200 : result.status || 400;
    return sendJson(res, status, result);
  }

  // Plugins: installed, catalog, github search & inspect, install, update, uninstall
  if (method === 'GET' && pathname === '/api/plugins/installed') {
    const appId = searchParams.get('appId') || 'antigravity';
    const targetDirOverride = searchParams.get('targetDirOverride') || undefined;
    const data = await getInstalledPlugins(appId, { targetDirOverride });
    return sendJson(res, 200, data);
  }

  if (method === 'GET' && pathname === '/api/plugins/catalog') {
    const appId = searchParams.get('appId') || undefined;
    const items = await getCuratedCatalog(appId);
    return sendJson(res, 200, { items });
  }

  if (method === 'GET' && pathname === '/api/plugins/github/search') {
    const q = (searchParams.get('q') || '').trim();
    if (!q) {
      return sendJson(res, 400, { ok: false, message: '缺少搜索关键词 q', query: '', totalCount: 0, items: [] });
    }
    const result = await searchGitHubPlugins(q);
    return sendJson(res, 200, result);
  }

  if (method === 'GET' && pathname === '/api/plugins/github/inspect') {
    const repo = (searchParams.get('repo') || '').trim();
    if (!repo) {
      return sendJson(res, 400, { ok: false, message: '缺少仓库参数 repo' });
    }
    const result = await inspectGitHubRepo(repo);
    return sendJson(res, 200, result);
  }

  if (method === 'POST' && pathname === '/api/plugins/install') {
    const body = await readJsonBody(req);
    const repoUrl = typeof body?.repoUrl === 'string' && body.repoUrl.trim()
      ? body.repoUrl.trim()
      : typeof body?.repo === 'string'
        ? body.repo.trim()
        : '';
    if (!repoUrl) {
      return sendJson(res, 400, { ok: false, message: '缺少仓库地址 repoUrl', logs: [] });
    }
    const result = await installPlugin({
      repoUrl,
      appId: body.appId || 'antigravity',
      method: body.method,
      dirName: body.dirName,
      targetDirOverride: body.targetDirOverride,
    });
    return sendJson(res, 200, result);
  }

  const pluginUpdateMatch = pathname.match(/^\/api\/plugins\/([^/]+)\/update$/);
  if (method === 'POST' && pluginUpdateMatch) {
    const dirName = decodeURIComponent(pluginUpdateMatch[1]);
    const body = await readJsonBody(req);
    const result = await updatePlugin(
      dirName,
      body.appId || 'antigravity',
      body.targetDirOverride
    );
    return sendJson(res, 200, result);
  }

  const pluginDeleteMatch = pathname.match(/^\/api\/plugins\/([^/]+)$/);
  if (method === 'DELETE' && pluginDeleteMatch) {
    const dirName = decodeURIComponent(pluginDeleteMatch[1]);
    const appId = searchParams.get('appId') || 'antigravity';
    const targetDirOverride = searchParams.get('targetDirOverride') || undefined;
    const result = await uninstallPlugin(dirName, appId, targetDirOverride);
    return sendJson(res, 200, result);
  }

  // AI Agent (DeepSeek / OpenAI-compatible)
  if (method === 'POST' && pathname === '/api/ai/test') {
    const body = await readJsonBody(req);
    const result = await testAiConnection(body);
    return sendJson(res, 200, result);
  }

  if (method === 'POST' && pathname === '/api/ai/chat') {
    const body = await readJsonBody(req);
    if (!Array.isArray(body.messages)) {
      return sendJson(res, 400, {
        ok: false,
        reply: '请求缺少 messages 数组',
        toolCalls: [],
        pendingActions: [],
        error: 'Missing messages array',
      });
    }
    const result = await chatWithAgent({
      messages: body.messages,
      autoApprove: typeof body.autoApprove === 'boolean' ? body.autoApprove : undefined,
    });
    return sendJson(res, 200, result);
  }

  if (method === 'POST' && pathname === '/api/ai/confirm') {
    const body = await readJsonBody(req);
    if (!body.actionId || typeof body.approved !== 'boolean') {
      return sendJson(res, 400, {
        ok: false,
        actionId: body.actionId || '',
        approved: Boolean(body.approved),
        message: '请求缺少 actionId 或 approved 布尔值',
      });
    }
    const result = await confirmAgentAction({
      actionId: body.actionId,
      approved: body.approved,
    });
    return sendJson(res, 200, result);
  }

  return sendJson(res, 404, { ok: false, message: `未找到 API 路由：${method} ${pathname}` });
}

export function createHttpServer() {
  return http.createServer(async (req, res) => {
    setCorsHeaders(req, res);

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    let urlObj;
    try {
      urlObj = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`);
    } catch {
      sendJson(res, 400, { ok: false, message: '非法 URL' });
      return;
    }

    if (urlObj.pathname.startsWith('/api/')) {
      try {
        await handleApiRequest(req, res, urlObj);
      } catch (err) {
        const statusCode = err?.statusCode || 500;
        const message = err?.message || '服务器内部错误';
        addActivityLog('system', 'error', `API 错误 (${req.method} ${urlObj.pathname})`, message);
        sendJson(res, statusCode, { ok: false, message, error: message });
      }
      return;
    }

    if (req.method === 'GET' || req.method === 'HEAD') {
      await serveStaticFile(req, res, urlObj.pathname);
      return;
    }

    sendJson(res, 405, { ok: false, message: 'Method Not Allowed' });
  });
}

export function startServer(options = {}) {
  const host = options.host || '127.0.0.1';
  const port = Number(options.port ?? process.env.PORT) || 18765;

  if (activeServer) {
    return Promise.resolve({ server: activeServer, host, port: activePort });
  }

  return new Promise((resolve, reject) => {
    const server = createHttpServer();
    server.once('error', reject);
    server.listen(port, host, () => {
      activeServer = server;
      activePort = port;
      addActivityLog('system', 'success', `AIHub 本地服务已启动：http://${host}:${port}`);
      resolve({ server, host, port });
    });
  });
}

export function stopServer() {
  if (!activeServer) return Promise.resolve();
  const srv = activeServer;
  activeServer = null;
  return new Promise((resolve) => {
    srv.close(() => resolve());
  });
}

// Auto-start when executed directly via `node server/index.mjs`
const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectRun) {
  startServer()
    .then(({ host, port }) => {
      console.log(`[AIHub Server] Listening on http://${host}:${port}`);
    })
    .catch((err) => {
      console.error('[AIHub Server] Failed to start:', err);
      process.exit(1);
    });

  const gracefulShutdown = () => {
    stopServer().finally(() => process.exit(0));
  };
  process.on('SIGINT', gracefulShutdown);
  process.on('SIGTERM', gracefulShutdown);
}
