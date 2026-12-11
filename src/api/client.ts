import type {
  ActivityLogEntry,
  AiChatRequest,
  AiChatResponse,
  AiConfirmRequest,
  AiConfirmResponse,
  AiTestRequest,
  AiTestResult,
  AppActionResult,
  AppSettings,
  AppUpsertInput,
  AppWithStatus,
  CatalogPlugin,
  GitHubRepoInspectResult,
  GitHubSearchResponse,
  HealthResponse,
  InstalledPluginsResponse,
  PluginActionResult,
  PluginInstallRequest,
  PluginInstallResult,
  SettingsPatch,
} from '@shared/types';

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const headers: Record<string, string> = {
    ...(init?.headers as Record<string, string> | undefined),
  };
  if (init?.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(url, { ...init, headers });
  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error(`接口返回了非 JSON 内容 (${res.status})`);
    }
  }

  if (!res.ok) {
    const errMsg =
      (data && typeof data === 'object' && 'message' in data && typeof (data as { message?: unknown }).message === 'string'
        ? (data as { message: string }).message
        : null) ||
      `请求失败 (HTTP ${res.status})`;
    throw new Error(errMsg);
  }

  return data as T;
}

export const api = {
  // System & Logs
  health(): Promise<HealthResponse> {
    return requestJson<HealthResponse>('/api/health');
  },

  async getLogs(limit = 80): Promise<ActivityLogEntry[]> {
    const data = await requestJson<{ logs: ActivityLogEntry[] }>(`/api/logs?limit=${limit}`);
    return Array.isArray(data.logs) ? data.logs : [];
  },

  // Settings
  getSettings(): Promise<AppSettings> {
    return requestJson<AppSettings>('/api/settings');
  },

  async updateSettings(patch: SettingsPatch): Promise<AppSettings> {
    const data = await requestJson<{ ok: boolean; settings: AppSettings }>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(patch),
    });
    return data.settings;
  },

  // Apps
  async getApps(forceRefresh = false): Promise<AppWithStatus[]> {
    const suffix = forceRefresh ? '?refresh=1' : '';
    const data = await requestJson<{ apps: AppWithStatus[] }>(`/api/apps${suffix}`);
    return Array.isArray(data.apps) ? data.apps : [];
  },

  async saveApp(input: AppUpsertInput): Promise<AppWithStatus> {
    const data = await requestJson<{ ok: boolean; app: AppWithStatus }>('/api/apps', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return data.app;
  },

  deleteApp(id: string): Promise<{ ok: boolean; id?: string; message: string }> {
    return requestJson<{ ok: boolean; id?: string; message: string }>(
      `/api/apps/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    );
  },

  launchApp(id: string, extraArgs?: string[]): Promise<AppActionResult> {
    return requestJson<AppActionResult>(`/api/apps/${encodeURIComponent(id)}/launch`, {
      method: 'POST',
      body: JSON.stringify(extraArgs ? { extraArgs } : {}),
    });
  },

  stopApp(id: string, force = false): Promise<AppActionResult> {
    return requestJson<AppActionResult>(`/api/apps/${encodeURIComponent(id)}/stop`, {
      method: 'POST',
      body: JSON.stringify({ force }),
    });
  },

  restartApp(id: string, force = false): Promise<AppActionResult> {
    return requestJson<AppActionResult>(`/api/apps/${encodeURIComponent(id)}/restart`, {
      method: 'POST',
      body: JSON.stringify({ force }),
    });
  },

  openAppDir(id: string, target: 'install' | 'plugins'): Promise<AppActionResult> {
    return requestJson<AppActionResult>(`/api/apps/${encodeURIComponent(id)}/open-dir`, {
      method: 'POST',
      body: JSON.stringify({ target }),
    });
  },

  installApp(id: string): Promise<AppActionResult> {
    return requestJson<AppActionResult>(`/api/apps/${encodeURIComponent(id)}/install`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },

  // Plugins & GitHub Market
  getInstalledPlugins(appId: string): Promise<InstalledPluginsResponse> {
    return requestJson<InstalledPluginsResponse>(
      `/api/plugins/installed?appId=${encodeURIComponent(appId)}`
    );
  },

  async getCatalog(appId?: string): Promise<CatalogPlugin[]> {
    const qs = appId ? `?appId=${encodeURIComponent(appId)}` : '';
    const data = await requestJson<{ items: CatalogPlugin[] }>(`/api/plugins/catalog${qs}`);
    return Array.isArray(data.items) ? data.items : [];
  },

  searchGitHub(query: string): Promise<GitHubSearchResponse> {
    return requestJson<GitHubSearchResponse>(
      `/api/plugins/github/search?q=${encodeURIComponent(query)}`
    );
  },

  inspectGitHubRepo(repo: string): Promise<GitHubRepoInspectResult> {
    return requestJson<GitHubRepoInspectResult>(
      `/api/plugins/github/inspect?repo=${encodeURIComponent(repo)}`
    );
  },

  installPlugin(req: PluginInstallRequest): Promise<PluginInstallResult> {
    return requestJson<PluginInstallResult>('/api/plugins/install', {
      method: 'POST',
      body: JSON.stringify(req),
    });
  },

  updatePlugin(dirName: string, appId: string): Promise<PluginActionResult> {
    return requestJson<PluginActionResult>(
      `/api/plugins/${encodeURIComponent(dirName)}/update`,
      {
        method: 'POST',
        body: JSON.stringify({ appId }),
      }
    );
  },

  uninstallPlugin(dirName: string, appId: string): Promise<PluginActionResult> {
    return requestJson<PluginActionResult>(
      `/api/plugins/${encodeURIComponent(dirName)}?appId=${encodeURIComponent(appId)}`,
      { method: 'DELETE' }
    );
  },

  // AI Manager
  testAi(payload?: AiTestRequest): Promise<AiTestResult> {
    return requestJson<AiTestResult>('/api/ai/test', {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    });
  },

  chatWithAi(payload: AiChatRequest): Promise<AiChatResponse> {
    return requestJson<AiChatResponse>('/api/ai/chat', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  confirmAiAction(payload: AiConfirmRequest): Promise<AiConfirmResponse> {
    return requestJson<AiConfirmResponse>('/api/ai/confirm', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};

// Official open-source repository URLs
export const GITHUB_REPO_URL = 'https://github.com/Crazy-chaos/AIHub-Launcher';
export const GITHUB_RELEASES_URL = 'https://github.com/Crazy-chaos/AIHub-Launcher/releases';

// Safe Electron bridge helpers (graceful no-op or fallback in browser preview)
export const desktop = {
  isElectron(): boolean {
    return Boolean(window.electronAPI?.isElectron);
  },

  async openExternal(url: string): Promise<void> {
    if (!url) return;
    if (window.electronAPI?.openExternal) {
      await window.electronAPI.openExternal(url);
      return;
    }
    window.open(url, '_blank', 'noopener,noreferrer');
  },

  async selectFile(title: string): Promise<string | null> {
    if (window.electronAPI?.selectFile) {
      return window.electronAPI.selectFile({
        title,
        filters: [
          { name: '可执行文件与快捷方式', extensions: ['exe', 'cmd', 'bat', 'lnk'] },
          { name: '所有文件', extensions: ['*'] },
        ],
      });
    }
    return null;
  },

  async selectDirectory(title: string): Promise<string | null> {
    if (window.electronAPI?.selectDirectory) {
      return window.electronAPI.selectDirectory({ title });
    }
    return null;
  },
};
