import React from 'react';
import {
  AlertTriangle,
  Bot,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  FolderOpen,
  Loader2,
  Package,
  Play,
  RotateCw,
  Settings2,
  Square,
  Terminal,
} from 'lucide-react';
import type { AppSettings, AppWithStatus } from '@shared/types';
import { desktop } from '@/api/client';
import { ACCENT_GRADIENTS, AppBadgeIcon } from './AppLogo';
import type { NavTab } from './TitleBar';

interface LeftRailProps {
  apps: AppWithStatus[];
  selectedApp: AppWithStatus | null;
  onSelectApp: (id: string) => void;
  compact: boolean;
  onToggleCompact: () => void;
  busyAppId: string | null;
  onLaunch: (app: AppWithStatus) => void;
  onRestart: (app: AppWithStatus) => void;
  onStop: (app: AppWithStatus) => void;
  onInstallApp: (app: AppWithStatus) => void;
  onOpenDir: (app: AppWithStatus, target: 'install' | 'plugins') => void;
  onEditApp: (app: AppWithStatus) => void;
  totalPlugins: number;
  conflictCount: number;
  settings: AppSettings;
  onNavigate: (tab: NavTab) => void;
}

export const LeftRail: React.FC<LeftRailProps> = ({
  apps,
  selectedApp,
  onSelectApp,
  compact,
  onToggleCompact,
  busyAppId,
  onLaunch,
  onRestart,
  onStop,
  onInstallApp,
  onOpenDir,
  onEditApp,
  totalPlugins,
  conflictCount,
  settings,
  onNavigate,
}) => {
  const aiConfigured = Boolean(settings.ai.apiKey && settings.ai.apiKey.trim().length > 0);
  const isBusy = selectedApp ? busyAppId === selectedApp.id : false;

  if (compact) {
    return (
      <aside className="left-rail compact" aria-label="快捷软件切换栏">
        <button
          type="button"
          className="btn btn-ghost btn-xs"
          onClick={onToggleCompact}
          title="展开左侧启动栏"
          style={{ width: 38, height: 32, padding: 0 }}
        >
          <ChevronRight size={16} />
        </button>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'center', flex: 1 }}>
          {apps.map((app) => {
            const isSel = selectedApp?.id === app.id;
            const dotColor = app.running ? '#10b981' : app.installed ? '#94a3b8' : '#f59e0b';
            return (
              <button
                key={app.id}
                type="button"
                className={`rail-compact-btn ${isSel ? 'selected' : ''}`}
                onClick={() => onSelectApp(app.id)}
                title={`${app.name} — ${app.running ? '运行中' : app.installed ? '已就绪' : '未安装'}`}
              >
                <AppBadgeIcon appId={app.id} accent={app.accent} kind={app.kind} size={34} />
                <span className="rail-compact-dot" style={{ background: dotColor }} />
              </button>
            );
          })}
        </div>

        <button
          type="button"
          className="btn btn-ghost btn-xs"
          onClick={() => onNavigate(conflictCount > 0 ? 'plugins' : 'ai')}
          title={conflictCount > 0 ? `检测到 ${conflictCount} 项插件冲突` : '前往 AI 管家'}
          style={{
            width: 40,
            height: 36,
            padding: 0,
            color: conflictCount > 0 ? 'var(--warning)' : 'var(--primary)',
          }}
        >
          {conflictCount > 0 ? <AlertTriangle size={17} /> : <Bot size={17} />}
        </button>
      </aside>
    );
  }

  const [glowC1] = selectedApp
    ? ACCENT_GRADIENTS[selectedApp.accent] || ACCENT_GRADIENTS.indigo
    : ACCENT_GRADIENTS.indigo;

  const renderPrimaryAction = () => {
    if (!selectedApp) return null;

    // Uninstalled app (e.g., Claude Code CLI not yet installed)
    if (!selectedApp.installed) {
      return (
        <>
          {selectedApp.installCommand ? (
            <button
              type="button"
              className="pcl-launch-btn install-mode"
              disabled={isBusy}
              onClick={() => onInstallApp(selectedApp)}
            >
              <span className="pcl-launch-main">
                {isBusy ? <Loader2 size={16} className="spin" /> : <Download size={16} />}
                <span>{isBusy ? '正在安装 CLI...' : `安装 ${selectedApp.name}`}</span>
              </span>
              <span className="pcl-launch-sub mono">{selectedApp.installCommand}</span>
            </button>
          ) : (
            <button
              type="button"
              className="pcl-launch-btn install-mode"
              onClick={() => onEditApp(selectedApp)}
            >
              <span className="pcl-launch-main">
                <Settings2 size={16} />
                <span>手动指定路径</span>
              </span>
              <span className="pcl-launch-sub">定位可执行文件以启用启动</span>
            </button>
          )}

          <div className={`rail-quick-actions ${selectedApp.downloadUrl ? 'two-col' : ''}`}>
            {selectedApp.downloadUrl ? (
              <button
                type="button"
                className="rail-mini-btn"
                onClick={() => desktop.openExternal(selectedApp.downloadUrl!)}
              >
                <ExternalLink size={12} />
                <span>官网下载</span>
              </button>
            ) : null}
            <button
              type="button"
              className="rail-mini-btn"
              onClick={() => onEditApp(selectedApp)}
              style={!selectedApp.downloadUrl ? { gridColumn: '1 / -1' } : undefined}
            >
              <Settings2 size={12} />
              <span>指定路径</span>
            </button>
          </div>
        </>
      );
    }

    // Installed & Running
    if (selectedApp.running) {
      return (
        <>
          <button
            type="button"
            className="pcl-launch-btn"
            disabled={isBusy}
            onClick={() => onRestart(selectedApp)}
          >
            <span className="pcl-launch-main">
              {isBusy ? <Loader2 size={16} className="spin" /> : <RotateCw size={16} />}
              <span>{isBusy ? '正在处理...' : `重启 ${selectedApp.name}`}</span>
            </span>
            <span className="pcl-launch-sub tabular">
              运行中 · {selectedApp.processCount} 进程 · {selectedApp.memoryMb} MB
            </span>
          </button>

          <div className="rail-quick-actions">
            <button
              type="button"
              className="rail-mini-btn danger"
              disabled={isBusy}
              onClick={() => onStop(selectedApp)}
              title={`停止 ${selectedApp.name}`}
            >
              <Square size={12} />
              <span>停止</span>
            </button>
            <button
              type="button"
              className="rail-mini-btn"
              disabled={isBusy}
              onClick={() => onLaunch(selectedApp)}
              title="新建窗口 / 再次拉起"
            >
              <Play size={12} />
              <span>拉起</span>
            </button>
            <button
              type="button"
              className="rail-mini-btn"
              onClick={() => onOpenDir(selectedApp, 'install')}
              title="打开安装目录"
            >
              <FolderOpen size={12} />
              <span>目录</span>
            </button>
          </div>
        </>
      );
    }

    // Installed & Ready (not running)
    const argsHint =
      selectedApp.launchArgsEnabled && selectedApp.launchArgs.length > 0
        ? `附带 ${selectedApp.launchArgs.join(' ')}`
        : selectedApp.kind === 'cli'
          ? '在独立终端窗口启动 CLI'
          : '点击立即拉起桌面客户端';

    return (
      <>
        <button
          type="button"
          className="pcl-launch-btn"
          disabled={isBusy}
          onClick={() => onLaunch(selectedApp)}
        >
          <span className="pcl-launch-main">
            {isBusy ? (
              <Loader2 size={16} className="spin" />
            ) : selectedApp.kind === 'cli' ? (
              <Terminal size={16} />
            ) : (
              <Play size={16} />
            )}
            <span>{isBusy ? '正在启动...' : `启动 ${selectedApp.name}`}</span>
          </span>
          <span className="pcl-launch-sub">{argsHint}</span>
        </button>

        <div className="rail-quick-actions">
          <button
            type="button"
            className="rail-mini-btn"
            onClick={() => onOpenDir(selectedApp, 'install')}
            title="打开安装目录"
          >
            <FolderOpen size={12} />
            <span>安装目录</span>
          </button>
          <button
            type="button"
            className="rail-mini-btn"
            onClick={() => onOpenDir(selectedApp, 'plugins')}
            title="打开插件目录"
          >
            <Package size={12} />
            <span>插件</span>
          </button>
          <button
            type="button"
            className="rail-mini-btn"
            onClick={() => onEditApp(selectedApp)}
            title="编辑路径与参数"
          >
            <Settings2 size={12} />
            <span>配置</span>
          </button>
        </div>
      </>
    );
  };

  return (
    <aside className="left-rail" aria-label="PCL2 左侧启动控制台">
      <div className="rail-collapse-row">
        <span className="rail-section-label">当前启动目标</span>
        <button
          type="button"
          className="btn btn-ghost btn-xs"
          onClick={onToggleCompact}
          title="折叠左侧栏"
          style={{ height: 22, padding: '0 6px' }}
        >
          <ChevronLeft size={14} />
        </button>
      </div>

      {/* Selected App Hero Card */}
      {selectedApp ? (
        <section className="rail-hero-card">
          <div className="rail-hero-glow" style={{ background: glowC1 }} />
          <div className="rail-hero-head">
            <AppBadgeIcon
              appId={selectedApp.id}
              accent={selectedApp.accent}
              kind={selectedApp.kind}
              size={44}
            />
            <div className="rail-hero-meta">
              <div className="rail-hero-title-row">
                <span className="rail-hero-name">{selectedApp.name}</span>
                {selectedApp.kind === 'cli' ? <span className="badge cli">CLI</span> : null}
              </div>
              <div className="rail-hero-sub" title={selectedApp.subtitle}>
                {selectedApp.subtitle}
              </div>
            </div>
          </div>

          <div className="rail-hero-status-bar">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
              <span
                className={`status-dot ${
                  selectedApp.running ? 'running' : selectedApp.installed ? 'stopped' : 'missing'
                }`}
              />
              <span>
                {selectedApp.running
                  ? '运行中'
                  : selectedApp.installed
                    ? '已安装 · 待命'
                    : '未安装'}
              </span>
            </span>
            <span className="mono tabular" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              {selectedApp.running && selectedApp.pids.length > 0
                ? `PID ${selectedApp.pids[0]}`
                : selectedApp.installed
                  ? `${selectedApp.pluginCount ?? 0} 插件`
                  : '待部署'}
            </span>
          </div>

          {renderPrimaryAction()}
        </section>
      ) : null}

      {/* Quick App Switcher */}
      <div className="rail-collapse-row" style={{ marginTop: 2 }}>
        <span className="rail-section-label">AI 软件列表 ({apps.length})</span>
      </div>

      <div className="rail-switcher">
        {apps.map((app) => {
          const isSel = selectedApp?.id === app.id;
          return (
            <button
              key={app.id}
              type="button"
              className={`rail-app-item ${isSel ? 'selected' : ''}`}
              onClick={() => onSelectApp(app.id)}
            >
              <AppBadgeIcon appId={app.id} accent={app.accent} kind={app.kind} size={32} />
              <div className="rail-app-info">
                <div className="rail-app-name-row">
                  <span className="rail-app-name">{app.name}</span>
                  {app.kind === 'cli' ? (
                    <span className="badge cli" style={{ padding: '0px 5px', fontSize: 10 }}>
                      CLI
                    </span>
                  ) : null}
                </div>
                <div className="rail-app-state">
                  <span
                    className={`status-dot ${
                      app.running ? 'running' : app.installed ? 'stopped' : 'missing'
                    }`}
                  />
                  <span>
                    {app.running
                      ? `运行中 · ${app.memoryMb}MB`
                      : app.installed
                        ? '已就绪'
                        : '未安装'}
                  </span>
                </div>
              </div>
              {typeof app.pluginCount === 'number' && app.pluginCount > 0 ? (
                <span className="badge tabular" style={{ fontSize: 10.5, padding: '1px 6px' }}>
                  {app.pluginCount}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {/* Bottom Quick Health Strip */}
      <div className="rail-health">
        <div className="rail-health-row">
          <button
            type="button"
            className="health-pill"
            onClick={() => onNavigate('plugins')}
            style={{ flex: 1, justifyContent: 'center' }}
          >
            <Package size={12} />
            <span className="tabular">已装 {totalPlugins} 插件</span>
          </button>

          <button
            type="button"
            className={`health-pill ${conflictCount > 0 ? 'warn' : 'ok'}`}
            onClick={() => onNavigate('plugins')}
            title={conflictCount > 0 ? '点击前往处理插件冲突' : '未发现插件冲突'}
          >
            {conflictCount > 0 ? <AlertTriangle size={12} /> : null}
            <span>{conflictCount > 0 ? `${conflictCount} 冲突` : '无冲突'}</span>
          </button>
        </div>

        <button
          type="button"
          className={`health-pill ${aiConfigured ? 'ok' : 'warn'}`}
          onClick={() => onNavigate(aiConfigured ? 'ai' : 'settings')}
          style={{ width: '100%', justifyContent: 'space-between' }}
          title={aiConfigured ? '打开 AI 管家对话' : '前往设置填入 DeepSeek API Key'}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <Bot size={13} />
            <span>DeepSeek AI</span>
          </span>
          <span>{aiConfigured ? settings.ai.model : '未配置 Key'}</span>
        </button>
      </div>
    </aside>
  );
};
