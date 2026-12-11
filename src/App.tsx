import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Loader2, RefreshCw } from 'lucide-react';
import type {
  ActivityLogEntry,
  AppActionResult,
  AppSettings,
  AppUpsertInput,
  AppWithStatus,
  SettingsPatch,
  ThemeId,
} from '@shared/types';
import { api } from '@/api/client';
import { AppConfigModal } from '@/components/AppConfigModal';
import { LeftRail } from '@/components/LeftRail';
import { TitleBar, type NavTab } from '@/components/TitleBar';
import { ToastContainer, type ToastItem } from '@/components/ToastContainer';
import { AiManagerPage } from '@/pages/AiManagerPage';
import { HomePage } from '@/pages/HomePage';
import { MarketPage } from '@/pages/MarketPage';
import { PluginsPage } from '@/pages/PluginsPage';
import { SettingsPage } from '@/pages/SettingsPage';

const DEFAULT_SETTINGS: AppSettings = {
  theme: 'pcl-sky',
  closeToTray: true,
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
};

function getInitialTheme(): ThemeId {
  try {
    const saved = window.localStorage.getItem('aihub-theme');
    if (
      saved === 'pcl-sky' ||
      saved === 'warm-paper' ||
      saved === 'obsidian-dark' ||
      saved === 'forest-mint'
    ) {
      return saved;
    }
  } catch {
    // ignore storage errors
  }
  return 'pcl-sky';
}

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [railCompact, setRailCompact] = useState(false);
  const [version, setVersion] = useState('1.0.0');

  const [settings, setSettings] = useState<AppSettings>(() => ({
    ...DEFAULT_SETTINGS,
    theme: getInitialTheme(),
  }));
  const [apps, setApps] = useState<AppWithStatus[]>([]);
  const [selectedAppId, setSelectedAppId] = useState<string>('antigravity');
  const [logs, setLogs] = useState<ActivityLogEntry[]>([]);
  const [conflictCount, setConflictCount] = useState(0);

  const [bootLoading, setBootLoading] = useState(true);
  const [bootError, setBootError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [busyAppId, setBusyAppId] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingApp, setEditingApp] = useState<AppWithStatus | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [lastInstallOutput, setLastInstallOutput] = useState<{
    appName: string;
    ok: boolean;
    message: string;
    logs: string[];
  } | null>(null);

  const pollTimerRef = useRef<number | null>(null);

  // Apply theme to root element immediately
  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme;
    try {
      window.localStorage.setItem('aihub-theme', settings.theme);
    } catch {
      // ignore
    }
  }, [settings.theme]);

  const notify = useCallback(
    (level: ToastItem['level'], title: string, detail?: string) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, level, title, detail }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4600);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const refreshConflicts = useCallback(async () => {
    try {
      const res = await api.getInstalledPlugins('antigravity');
      setConflictCount(res.conflicts?.length || 0);
    } catch {
      // ignore background conflict refresh errors
    }
  }, []);

  const refreshAppsAndLogs = useCallback(
    async (force = false) => {
      if (force) setRefreshing(true);
      try {
        const [appList, logList] = await Promise.all([api.getApps(force), api.getLogs(80)]);
        setApps(appList);
        setLogs(logList);
        setSelectedAppId((prev) => {
          if (appList.some((a) => a.id === prev)) return prev;
          return appList[0]?.id || 'antigravity';
        });
      } catch (err) {
        if (force) {
          notify('error', '刷新状态失败', err instanceof Error ? err.message : undefined);
        }
      } finally {
        if (force) setRefreshing(false);
      }
    },
    [notify]
  );

  const bootstrap = useCallback(async () => {
    setBootLoading(true);
    setBootError(null);
    try {
      const [healthRes, settingsRes, appList, logList] = await Promise.all([
        api.health(),
        api.getSettings(),
        api.getApps(true),
        api.getLogs(80),
      ]);
      if (healthRes.version) setVersion(healthRes.version);
      setSettings(settingsRes);
      setApps(appList);
      setLogs(logList);
      if (appList.length > 0 && !appList.some((a) => a.id === 'antigravity')) {
        setSelectedAppId(appList[0].id);
      }
      refreshConflicts();
    } catch (err) {
      setBootError(
        err instanceof Error
          ? err.message
          : '无法连接到 AIHub 本地服务（127.0.0.1:18765），请确认后端服务已启动。'
      );
    } finally {
      setBootLoading(false);
    }
  }, [refreshConflicts]);

  useEffect(() => {
    bootstrap();
    window.electronAPI
      ?.getAppVersion()
      .then((v) => {
        if (v) setVersion(v);
      })
      .catch(() => {});
  }, [bootstrap]);

  // Periodic background status refresh
  useEffect(() => {
    if (bootLoading || bootError) return;
    const ms = Math.max(2, settings.autoRefreshSec || 5) * 1000;
    pollTimerRef.current = window.setInterval(() => {
      refreshAppsAndLogs(false);
    }, ms);
    return () => {
      if (pollTimerRef.current !== null) {
        window.clearInterval(pollTimerRef.current);
      }
    };
  }, [bootLoading, bootError, settings.autoRefreshSec, refreshAppsAndLogs]);

  // Auto-compact rail when entering AI Manager so chat gets generous breathing room
  const handleSelectTab = (tab: NavTab) => {
    setActiveTab(tab);
    if (tab === 'ai') {
      setRailCompact(true);
    } else if (activeTab === 'ai') {
      setRailCompact(false);
    }
  };

  const selectedApp = useMemo(
    () => apps.find((a) => a.id === selectedAppId) || apps[0] || null,
    [apps, selectedAppId]
  );

  const totalPlugins = useMemo(
    () => apps.reduce((sum, a) => sum + (a.pluginCount || 0), 0),
    [apps]
  );

  // Settings & Theme handlers
  const handleSaveSettings = async (patch: SettingsPatch) => {
    const updated = await api.updateSettings(patch);
    setSettings(updated);
  };

  const handleChangeTheme = async (theme: ThemeId) => {
    setSettings((prev) => ({ ...prev, theme }));
    try {
      const updated = await api.updateSettings({ theme });
      setSettings(updated);
    } catch {
      // Keep local theme applied even if persistence fails momentarily
    }
  };

  // App lifecycle handlers
  const handleLaunchApp = async (app: AppWithStatus) => {
    setBusyAppId(app.id);
    try {
      const res = await api.launchApp(app.id);
      if (res.ok) {
        notify('success', `已启动 ${app.name}`, res.message);
      } else {
        notify('warning', `无法启动 ${app.name}`, res.message);
      }
      await refreshAppsAndLogs(false);
    } catch (err) {
      notify('error', `启动 ${app.name} 出错`, err instanceof Error ? err.message : undefined);
    } finally {
      setBusyAppId(null);
    }
  };

  const handleStopApp = async (app: AppWithStatus) => {
    setBusyAppId(app.id);
    try {
      const res = await api.stopApp(app.id);
      if (res.ok) {
        notify('success', `已停止 ${app.name}`, res.message);
      } else {
        notify('warning', `停止 ${app.name} 提示`, res.message);
      }
      await refreshAppsAndLogs(false);
    } catch (err) {
      notify('error', `停止 ${app.name} 出错`, err instanceof Error ? err.message : undefined);
    } finally {
      setBusyAppId(null);
    }
  };

  const handleRestartApp = async (app: AppWithStatus) => {
    setBusyAppId(app.id);
    try {
      const res = await api.restartApp(app.id);
      if (res.ok) {
        notify('success', `已重启 ${app.name}`, res.message);
      } else {
        notify('warning', `重启 ${app.name} 提示`, res.message);
      }
      await refreshAppsAndLogs(false);
    } catch (err) {
      notify('error', `重启 ${app.name} 出错`, err instanceof Error ? err.message : undefined);
    } finally {
      setBusyAppId(null);
    }
  };

  const handleInstallApp = async (app: AppWithStatus): Promise<AppActionResult | null> => {
    setBusyAppId(app.id);
    notify('info', `正在安装 ${app.name}`, app.installCommand || '正在执行安装命令，请稍候...');
    try {
      const res = await api.installApp(app.id);
      setLastInstallOutput({
        appName: app.name,
        ok: res.ok,
        message: res.message,
        logs: res.logs || [res.message],
      });
      if (res.ok) {
        notify('success', `${app.name} 安装完成`, res.message);
      } else {
        notify('warning', `${app.name} 安装未完成`, res.message);
      }
      await refreshAppsAndLogs(true);
      return res;
    } catch (err) {
      const msg = err instanceof Error ? err.message : '安装执行失败';
      setLastInstallOutput({
        appName: app.name,
        ok: false,
        message: msg,
        logs: [`[错误] ${msg}`],
      });
      notify('error', `安装 ${app.name} 出错`, msg);
      return null;
    } finally {
      setBusyAppId(null);
    }
  };

  const handleOpenDir = async (app: AppWithStatus, target: 'install' | 'plugins') => {
    try {
      const res = await api.openAppDir(app.id, target);
      if (!res.ok) {
        notify('warning', '无法打开目录', res.message);
      }
    } catch (err) {
      notify('error', '打开目录失败', err instanceof Error ? err.message : undefined);
    }
  };

  const handleToggleLaunchArgs = async (app: AppWithStatus) => {
    try {
      const nextEnabled = !app.launchArgsEnabled;
      const argsToKeep =
        app.launchArgs && app.launchArgs.length > 0
          ? app.launchArgs
          : app.defaultLaunchArgs || [];
      await api.saveApp({
        id: app.id,
        name: app.name,
        executablePath: app.executablePath,
        launchArgs: argsToKeep,
        launchArgsEnabled: nextEnabled,
      });
      notify(
        'info',
        `${app.name} 启动参数已${nextEnabled ? '开启' : '关闭'}`,
        argsToKeep.join(' ')
      );
      await refreshAppsAndLogs(false);
    } catch (err) {
      notify('error', '切换启动参数失败', err instanceof Error ? err.message : undefined);
    }
  };

  const handleSaveAppConfig = async (input: AppUpsertInput) => {
    const saved = await api.saveApp(input);
    notify('success', editingApp ? `已更新 ${saved.name}` : `已添加 ${saved.name}`);
    setSelectedAppId(saved.id);
    await refreshAppsAndLogs(true);
  };

  const handleDeleteApp = async (id: string) => {
    const res = await api.deleteApp(id);
    if (res.ok) {
      notify('success', res.message || '已移除自定义软件');
      await refreshAppsAndLogs(true);
    } else {
      throw new Error(res.message || '删除失败');
    }
  };

  const handlePluginMutated = useCallback(() => {
    refreshAppsAndLogs(false);
    refreshConflicts();
  }, [refreshAppsAndLogs, refreshConflicts]);

  return (
    <div className="app-shell">
      <TitleBar
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        theme={settings.theme}
        onChangeTheme={handleChangeTheme}
        closeToTray={settings.closeToTray ?? true}
        conflictCount={conflictCount}
        version={version}
      />

      {bootLoading ? (
        <div
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 12,
          }}
        >
          <Loader2 size={30} className="spin" style={{ color: 'var(--primary)' }} />
          <div style={{ fontWeight: 700, fontSize: 15 }}>正在连接 AIHub 本地引擎并扫描本机 AI 软件...</div>
        </div>
      ) : bootError ? (
        <div
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 14,
            padding: 24,
            textAlign: 'center',
          }}
        >
          <AlertTriangle size={36} style={{ color: 'var(--warning)' }} />
          <div style={{ fontWeight: 700, fontSize: 16 }}>本地后端服务暂未就绪</div>
          <div style={{ fontSize: 13, color: 'var(--text-secondary)', maxWidth: 460 }}>{bootError}</div>
          <button type="button" className="btn btn-primary btn-sm" onClick={bootstrap}>
            <RefreshCw size={14} />
            <span>重新连接</span>
          </button>
        </div>
      ) : (
        <div className="app-body">
          <LeftRail
            apps={apps}
            selectedApp={selectedApp}
            onSelectApp={setSelectedAppId}
            compact={railCompact}
            onToggleCompact={() => setRailCompact((v) => !v)}
            busyAppId={busyAppId}
            onLaunch={handleLaunchApp}
            onRestart={handleRestartApp}
            onStop={handleStopApp}
            onInstallApp={handleInstallApp}
            onOpenDir={handleOpenDir}
            onEditApp={(app) => {
              setEditingApp(app);
              setModalOpen(true);
            }}
            totalPlugins={totalPlugins}
            conflictCount={conflictCount}
            settings={settings}
            onNavigate={handleSelectTab}
          />

          <main className={`main-canvas ${activeTab === 'ai' ? 'no-pad-bottom' : ''}`}>
            {activeTab === 'home' ? (
              <HomePage
                apps={apps}
                selectedAppId={selectedApp?.id || ''}
                onSelectApp={setSelectedAppId}
                busyAppId={busyAppId}
                refreshing={refreshing}
                onRefresh={() => refreshAppsAndLogs(true)}
                onLaunch={handleLaunchApp}
                onRestart={handleRestartApp}
                onStop={handleStopApp}
                onInstallApp={handleInstallApp}
                onOpenDir={handleOpenDir}
                onToggleLaunchArgs={handleToggleLaunchArgs}
                onEditApp={(app) => {
                  setEditingApp(app);
                  setModalOpen(true);
                }}
                onAddCustomApp={() => {
                  setEditingApp(null);
                  setModalOpen(true);
                }}
                logs={logs}
                totalPlugins={totalPlugins}
                lastInstallOutput={lastInstallOutput}
                onClearInstallOutput={() => setLastInstallOutput(null)}
              />
            ) : null}

            {activeTab === 'market' ? (
              <MarketPage
                apps={apps}
                defaultInstallMethod={settings.github.defaultInstallMethod}
                onPluginChanged={handlePluginMutated}
                onNotify={notify}
              />
            ) : null}

            {activeTab === 'plugins' ? (
              <PluginsPage
                apps={apps}
                initialAppId={selectedApp?.id || 'antigravity'}
                onStopApp={handleStopApp}
                onRestartApp={handleRestartApp}
                onOpenAppPluginDir={(app) => handleOpenDir(app, 'plugins')}
                onPluginsChanged={handlePluginMutated}
                onGoMarket={() => handleSelectTab('market')}
                onNotify={notify}
              />
            ) : null}

            {activeTab === 'ai' ? (
              <AiManagerPage
                settings={settings}
                onUpdateAutoApprove={async (val) => {
                  await handleSaveSettings({ ai: { autoApprove: val } });
                  notify('info', val ? '已切换为全自动执行模式' : '已切换为操作需确认模式');
                }}
                onGoSettings={() => handleSelectTab('settings')}
                onMutated={handlePluginMutated}
                onNotify={notify}
              />
            ) : null}

            {activeTab === 'settings' ? (
              <SettingsPage
                settings={settings}
                apps={apps}
                version={version}
                onSaveSettings={handleSaveSettings}
                onChangeTheme={handleChangeTheme}
                onEditApp={(app) => {
                  setEditingApp(app);
                  setModalOpen(true);
                }}
                onNotify={notify}
              />
            ) : null}
          </main>
        </div>
      )}

      <AppConfigModal
        open={modalOpen}
        app={editingApp}
        onClose={() => setModalOpen(false)}
        onSave={handleSaveAppConfig}
        onDelete={handleDeleteApp}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
};
export default App;
