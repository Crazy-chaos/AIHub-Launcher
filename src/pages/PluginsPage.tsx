import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ExternalLink,
  FolderOpen,
  GitBranch,
  HardDrive,
  Loader2,
  Package,
  RefreshCw,
  RotateCw,
  Square,
  Store,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AppWithStatus,
  InstalledPlugin,
  InstalledPluginsResponse,
  PluginCapability,
} from '@shared/types';
import { api, desktop } from '@/api/client';

interface PluginsPageProps {
  apps: AppWithStatus[];
  initialAppId: string;
  onStopApp: (app: AppWithStatus) => Promise<void>;
  onRestartApp: (app: AppWithStatus) => Promise<void>;
  onOpenAppPluginDir: (app: AppWithStatus) => void;
  onPluginsChanged: () => void;
  onGoMarket: () => void;
  onNotify: (level: 'success' | 'error' | 'warning' | 'info', title: string, detail?: string) => void;
}

const CAP_LABELS: Record<PluginCapability, { label: string; cls: string }> = {
  sidecar: { label: 'Sidecar', cls: 'primary' },
  skill: { label: 'Skill', cls: 'success' },
  hook: { label: 'Hook', cls: 'warning' },
  mcp: { label: 'MCP', cls: 'primary' },
  ui: { label: 'UI 增强', cls: 'warning' },
  extension: { label: '扩展', cls: '' },
};

export const PluginsPage: React.FC<PluginsPageProps> = ({
  apps,
  initialAppId,
  onStopApp,
  onRestartApp,
  onOpenAppPluginDir,
  onPluginsChanged,
  onGoMarket,
  onNotify,
}) => {
  const [activeAppId, setActiveAppId] = useState<string>(initialAppId || 'antigravity');
  const [data, setData] = useState<InstalledPluginsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [updatingDir, setUpdatingDir] = useState<string | null>(null);

  // Uninstall modal state (supports Windows file-lock recovery flow)
  const [confirmPlugin, setConfirmPlugin] = useState<InstalledPlugin | null>(null);
  const [uninstalling, setUninstalling] = useState(false);
  const [lockError, setLockError] = useState<string | null>(null);
  const [stoppingTarget, setStoppingTarget] = useState(false);

  const activeApp = apps.find((a) => a.id === activeAppId) || apps[0] || null;

  const loadPlugins = async (appId: string) => {
    setLoading(true);
    try {
      const res = await api.getInstalledPlugins(appId);
      setData(res);
    } catch (err) {
      onNotify('error', '读取插件列表失败', err instanceof Error ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPlugins(activeAppId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeAppId]);

  const handleUpdate = async (plugin: InstalledPlugin) => {
    setUpdatingDir(plugin.dirName);
    try {
      const res = await api.updatePlugin(plugin.dirName, activeAppId);
      if (res.ok) {
        onNotify('success', `已更新 ${plugin.displayName}`, res.message);
        await loadPlugins(activeAppId);
        onPluginsChanged();
      } else {
        onNotify('warning', `无法自动更新 ${plugin.displayName}`, res.message);
      }
    } catch (err) {
      onNotify('error', '更新失败', err instanceof Error ? err.message : undefined);
    } finally {
      setUpdatingDir(null);
    }
  };

  const handleConfirmUninstall = async () => {
    if (!confirmPlugin) return;
    setUninstalling(true);
    setLockError(null);
    try {
      const res = await api.uninstallPlugin(confirmPlugin.dirName, activeAppId);
      if (res.ok) {
        onNotify('success', `已卸载 ${confirmPlugin.displayName}`, res.message);
        setConfirmPlugin(null);
        await loadPlugins(activeAppId);
        onPluginsChanged();
      } else if (res.locked) {
        setLockError(
          res.message || '插件目录内的文件正被运行中的软件占用，请先停止或重启对应软件后再重试。'
        );
      } else {
        onNotify('error', '卸载失败', res.message);
      }
    } catch (err) {
      onNotify('error', '卸载异常', err instanceof Error ? err.message : undefined);
    } finally {
      setUninstalling(false);
    }
  };

  const handleStopAndPrepareRetry = async (mode: 'stop' | 'restart') => {
    if (!activeApp) return;
    setStoppingTarget(true);
    try {
      if (mode === 'stop') {
        await onStopApp(activeApp);
      } else {
        await onRestartApp(activeApp);
      }
      setLockError(null);
      onNotify('info', `已执行${mode === 'stop' ? '停止' : '重启'}操作`, '现在可以点击「确认卸载」重试删除。');
    } finally {
      setStoppingTarget(false);
    }
  };

  const conflictPluginSet = new Set<string>();
  for (const c of data?.conflicts || []) {
    for (const p of c.plugins) conflictPluginSet.add(p.toLowerCase());
  }

  return (
    <div className="page-container">
      <div className="page-header">
        <div className="page-title-block">
          <h1>本地插件管理</h1>
          <p>按软件分目录管理已安装插件、识别界面冲突、执行一键更新与安全卸载</p>
        </div>
        <div className="header-actions">
          {activeApp ? (
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => onOpenAppPluginDir(activeApp)}
            >
              <FolderOpen size={14} />
              <span>打开插件目录</span>
            </button>
          ) : null}
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => loadPlugins(activeAppId)}
            disabled={loading}
          >
            <RefreshCw size={14} className={loading ? 'spin' : ''} />
            <span>刷新</span>
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={onGoMarket}>
            <Store size={14} />
            <span>前往市场安装</span>
          </button>
        </div>
      </div>

      {/* Software Tabs */}
      <div className="pill-tabs" role="tablist" aria-label="按目标软件查看插件">
        {apps.map((app) => (
          <button
            key={app.id}
            type="button"
            role="tab"
            aria-selected={activeAppId === app.id}
            className={`pill-tab ${activeAppId === app.id ? 'active' : ''}`}
            onClick={() => setActiveAppId(app.id)}
          >
            <span>{app.name}</span>
            {typeof app.pluginCount === 'number' ? (
              <span
                className="tabular"
                style={{
                  fontSize: 11,
                  padding: '0 6px',
                  borderRadius: 99,
                  background:
                    activeAppId === app.id ? 'rgba(255,255,255,0.24)' : 'var(--bg-surface-soft)',
                }}
              >
                {app.pluginCount}
              </span>
            ) : null}
          </button>
        ))}
      </div>

      {/* Directory Path Strip */}
      {data?.pluginDir ? (
        <div className="app-path-box">
          <span style={{ fontWeight: 600, color: 'var(--text-primary)', flexShrink: 0 }}>
            当前目录：
          </span>
          <span className="app-path-text" title={data.pluginDir}>
            {data.pluginDir}
          </span>
          <span className="badge tabular">共 {data.plugins.length} 个插件</span>
        </div>
      ) : null}

      {/* Conflict Warning Banners */}
      {data && data.conflicts.length > 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {data.conflicts.map((conflict) => (
            <div
              key={conflict.id}
              className={`conflict-banner ${conflict.severity === 'error' ? 'error' : ''}`}
            >
              <AlertTriangle
                size={19}
                style={{
                  color: conflict.severity === 'error' ? 'var(--danger)' : 'var(--warning)',
                  flexShrink: 0,
                  marginTop: 2,
                }}
              />
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--text-primary)' }}>
                  {conflict.title}
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 3 }}>
                  {conflict.description}
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-primary)', marginTop: 5, fontWeight: 600 }}>
                  建议处理：{conflict.suggestion}
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {/* Installed Plugins Grid */}
      {loading ? (
        <div className="empty-box">
          <Loader2 size={22} className="spin" style={{ color: 'var(--primary)' }} />
          <span>正在扫描 {activeApp?.name || activeAppId} 的插件目录...</span>
        </div>
      ) : !data || data.plugins.length === 0 ? (
        <div className="empty-box">
          <Package size={30} style={{ color: 'var(--text-muted)' }} />
          <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
            {activeApp?.name || activeAppId} 暂无已安装插件
          </div>
          <div style={{ fontSize: 12.5 }}>
            前往「插件市场」即可一键部署精选扩展，或直接粘贴任意 GitHub 仓库链接。
          </div>
          <button type="button" className="btn btn-primary btn-sm" onClick={onGoMarket}>
            <Store size={14} />
            <span>浏览插件市场</span>
          </button>
        </div>
      ) : (
        <div className="installed-list">
          {data.plugins.map((plugin) => {
            const isConflicting =
              conflictPluginSet.has(plugin.dirName.toLowerCase()) ||
              conflictPluginSet.has(plugin.id.toLowerCase());
            const isUpdating = updatingDir === plugin.dirName;

            return (
              <article
                key={plugin.dirName}
                className={`installed-card ${isConflicting ? 'has-conflict' : ''}`}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: 15 }}>{plugin.displayName || plugin.name}</strong>
                      <span className="badge tabular">v{plugin.version}</span>
                      {isConflicting ? (
                        <span className="badge warning">
                          <AlertTriangle size={11} />
                          冲突风险
                        </span>
                      ) : null}
                    </div>
                    <div className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
                      {plugin.dirName} · 作者 {plugin.author || '未知'}
                    </div>
                  </div>
                  <span className="badge tabular" style={{ flexShrink: 0 }}>
                    <HardDrive size={11} />
                    {plugin.sizeText}
                  </span>
                </div>

                <p className="market-card-desc">
                  {plugin.description || '该插件未在 manifest 中填写描述信息。'}
                </p>

                {/* Capabilities + Git/Script Indicators */}
                <div className="tag-row">
                  {plugin.capabilities.map((cap) => {
                    const meta = CAP_LABELS[cap] || { label: cap, cls: '' };
                    return (
                      <span key={cap} className={`badge ${meta.cls}`} style={{ fontSize: 11 }}>
                        {meta.label}
                      </span>
                    );
                  })}
                  {plugin.isGitRepo ? (
                    <span className="tag-chip" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <GitBranch size={11} />
                      Git 托管
                    </span>
                  ) : null}
                  {plugin.hasInstallScript ? (
                    <span className="tag-chip" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <Terminal size={11} />
                      含安装脚本
                    </span>
                  ) : null}
                </div>

                {/* Actions */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginTop: 'auto', paddingTop: 2 }}>
                  <button
                    type="button"
                    className="btn btn-soft btn-sm"
                    disabled={isUpdating}
                    onClick={() => handleUpdate(plugin)}
                    title={plugin.isGitRepo ? '执行 git pull 更新' : '尝试从来源仓库重新拉取'}
                  >
                    {isUpdating ? <Loader2 size={13} className="spin" /> : <RefreshCw size={13} />}
                    <span>{isUpdating ? '更新中...' : '更新'}</span>
                  </button>

                  {activeApp ? (
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => onOpenAppPluginDir(activeApp)}
                      title={plugin.path}
                    >
                      <FolderOpen size={13} />
                      <span>目录</span>
                    </button>
                  ) : null}

                  {plugin.repoUrl ? (
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => desktop.openExternal(plugin.repoUrl!)}
                      title="打开源码仓库"
                    >
                      <ExternalLink size={13} />
                    </button>
                  ) : null}

                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    style={{ marginLeft: 'auto' }}
                    onClick={() => {
                      setConfirmPlugin(plugin);
                      setLockError(null);
                    }}
                  >
                    <Trash2 size={13} />
                    <span>卸载</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Uninstall Confirmation & File-Lock Recovery Modal */}
      {confirmPlugin ? (
        <div
          className="modal-backdrop"
          onClick={() => {
            if (!uninstalling && !stoppingTarget) setConfirmPlugin(null);
          }}
        >
          <div className="modal-card" style={{ maxWidth: 480 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>确认卸载插件</h2>
              <button
                type="button"
                className="btn btn-ghost btn-xs"
                onClick={() => setConfirmPlugin(null)}
                disabled={uninstalling || stoppingTarget}
              >
                <X size={16} />
              </button>
            </div>
            <div className="modal-body">
              <div style={{ fontSize: 13.5 }}>
                即将删除 <strong>{confirmPlugin.displayName}</strong>（文件夹{' '}
                <code className="mono">{confirmPlugin.dirName}</code>），该操作不会修改宿主软件的主配置文件。
              </div>
              <div className="app-path-box">
                <span className="app-path-text" title={confirmPlugin.path}>
                  {confirmPlugin.path}
                </span>
              </div>

              {lockError ? (
                <div className="conflict-banner error" style={{ flexDirection: 'column', gap: 9 }}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                    <AlertTriangle size={16} style={{ color: 'var(--danger)', flexShrink: 0, marginTop: 2 }} />
                    <div style={{ fontSize: 12.5, color: 'var(--text-primary)' }}>
                      <strong>文件被占用：</strong>
                      {lockError}
                    </div>
                  </div>
                  {activeApp ? (
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="btn btn-danger btn-xs"
                        disabled={stoppingTarget}
                        onClick={() => handleStopAndPrepareRetry('stop')}
                      >
                        {stoppingTarget ? <Loader2 size={12} className="spin" /> : <Square size={12} />}
                        <span>先停止 {activeApp.name}</span>
                      </button>
                      <button
                        type="button"
                        className="btn btn-xs"
                        disabled={stoppingTarget}
                        onClick={() => handleStopAndPrepareRetry('restart')}
                      >
                        <RotateCw size={12} />
                        <span>重启 {activeApp.name}</span>
                      </button>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setConfirmPlugin(null)}
                disabled={uninstalling || stoppingTarget}
              >
                取消
              </button>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={handleConfirmUninstall}
                disabled={uninstalling || stoppingTarget}
              >
                {uninstalling ? <Loader2 size={14} className="spin" /> : <Trash2 size={14} />}
                <span>{lockError ? '重试卸载' : '确认卸载'}</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};
