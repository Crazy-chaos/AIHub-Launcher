import React, { useState } from 'react';
import {
  Activity,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cpu,
  Download,
  ExternalLink,
  FolderOpen,
  Loader2,
  Package,
  Play,
  Plus,
  RefreshCw,
  RotateCw,
  Settings2,
  Square,
  Terminal,
  Wrench,
  X,
} from 'lucide-react';
import type { ActivityLogEntry, AppActionResult, AppWithStatus } from '@shared/types';
import { desktop } from '@/api/client';
import { AppBadgeIcon } from '@/components/AppLogo';

interface HomePageProps {
  apps: AppWithStatus[];
  selectedAppId: string;
  onSelectApp: (id: string) => void;
  busyAppId: string | null;
  refreshing: boolean;
  onRefresh: () => void;
  onLaunch: (app: AppWithStatus) => void;
  onRestart: (app: AppWithStatus) => void;
  onStop: (app: AppWithStatus) => void;
  onInstallApp: (app: AppWithStatus) => Promise<AppActionResult | null>;
  onOpenDir: (app: AppWithStatus, target: 'install' | 'plugins') => void;
  onToggleLaunchArgs: (app: AppWithStatus) => void;
  onEditApp: (app: AppWithStatus) => void;
  onAddCustomApp: () => void;
  logs: ActivityLogEntry[];
  totalPlugins: number;
  lastInstallOutput: { appName: string; ok: boolean; message: string; logs: string[] } | null;
  onClearInstallOutput: () => void;
}

const SOURCE_LABELS: Record<AppWithStatus['detectedSource'], string> = {
  auto: '自动检出',
  shortcut: '开始菜单快捷方式',
  configured: '手动配置',
  missing: '未检测到安装',
};

const LOG_CAT_LABELS: Record<ActivityLogEntry['category'], string> = {
  system: '系统',
  app: '软件',
  plugin: '插件',
  ai: 'AI 管家',
  settings: '设置',
};

function formatTime(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleTimeString('zh-CN', { hour12: false });
  } catch {
    return '--:--:--';
  }
}

export const HomePage: React.FC<HomePageProps> = ({
  apps,
  selectedAppId,
  onSelectApp,
  busyAppId,
  refreshing,
  onRefresh,
  onLaunch,
  onRestart,
  onStop,
  onInstallApp,
  onOpenDir,
  onToggleLaunchArgs,
  onEditApp,
  onAddCustomApp,
  logs,
  totalPlugins,
  lastInstallOutput,
  onClearInstallOutput,
}) => {
  const [logsExpanded, setLogsExpanded] = useState(true);

  const runningCount = apps.filter((a) => a.running).length;
  const installedCount = apps.filter((a) => a.installed).length;
  const missingCount = apps.filter((a) => !a.installed).length;

  return (
    <div className="page-container">
      {/* Header */}
      <div className="page-header">
        <div className="page-title-block">
          <h1>AI 软件启动台</h1>
          <p>统一检测、启动与管理本机桌面 AI 客户端、CLI 代理及自定义工具</p>
        </div>
        <div className="header-actions">
          <button type="button" className="btn btn-sm" onClick={onRefresh} disabled={refreshing}>
            <RefreshCw size={14} className={refreshing ? 'spin' : ''} />
            <span>{refreshing ? '扫描中...' : '刷新状态'}</span>
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={onAddCustomApp}>
            <Plus size={15} />
            <span>添加自定义软件</span>
          </button>
        </div>
      </div>

      {/* Telemetry Summary Strip */}
      <div className="summary-strip">
        <div className="stat-tile">
          <div className="stat-icon" style={{ background: 'var(--success-soft)', color: 'var(--success)' }}>
            <Activity size={18} />
          </div>
          <div>
            <div className="stat-val tabular">{runningCount}</div>
            <div className="stat-lbl">正在运行</div>
          </div>
        </div>

        <div className="stat-tile">
          <div className="stat-icon" style={{ background: 'var(--primary-soft)', color: 'var(--primary)' }}>
            <CheckCircle2 size={18} />
          </div>
          <div>
            <div className="stat-val tabular">
              {installedCount} / {apps.length}
            </div>
            <div className="stat-lbl">已安装软件</div>
          </div>
        </div>

        <div className="stat-tile">
          <div className="stat-icon" style={{ background: 'var(--info-soft)', color: 'var(--info)' }}>
            <Package size={18} />
          </div>
          <div>
            <div className="stat-val tabular">{totalPlugins}</div>
            <div className="stat-lbl">托管插件总数</div>
          </div>
        </div>

        <div className="stat-tile">
          <div
            className="stat-icon"
            style={{
              background: missingCount > 0 ? 'var(--warning-soft)' : 'var(--success-soft)',
              color: missingCount > 0 ? 'var(--warning)' : 'var(--success)',
            }}
          >
            <Download size={18} />
          </div>
          <div>
            <div className="stat-val tabular">{missingCount}</div>
            <div className="stat-lbl">待安装软件</div>
          </div>
        </div>
      </div>

      {/* CLI Install Output Banner (shown after one-click install like Claude Code) */}
      {lastInstallOutput ? (
        <div className="card" style={{ borderColor: lastInstallOutput.ok ? 'var(--success-border)' : 'var(--warning-border)' }}>
          <div className="card-header" style={{ marginBottom: 8 }}>
            <h3 className="card-title" style={{ fontSize: 14 }}>
              <Terminal size={15} />
              <span>
                {lastInstallOutput.appName} 安装输出 — {lastInstallOutput.message}
              </span>
            </h3>
            <button type="button" className="btn btn-ghost btn-xs" onClick={onClearInstallOutput}>
              <X size={14} />
            </button>
          </div>
          {lastInstallOutput.logs.length > 0 ? (
            <div className="log-terminal">{lastInstallOutput.logs.join('\n')}</div>
          ) : null}
        </div>
      ) : null}

      {/* Main 5+ App Cards Grid */}
      <div className="apps-grid">
        {apps.map((app) => {
          const isSelected = app.id === selectedAppId;
          const isBusy = busyAppId === app.id;
          const hasArgsOption =
            (app.launchArgs && app.launchArgs.length > 0) ||
            (app.defaultLaunchArgs && app.defaultLaunchArgs.length > 0);
          const displayArgs =
            app.launchArgs && app.launchArgs.length > 0
              ? app.launchArgs
              : app.defaultLaunchArgs || [];

          return (
            <article
              key={app.id}
              className={`app-card ${isSelected ? 'selected' : ''}`}
              onClick={() => onSelectApp(app.id)}
            >
              <div className="app-card-top">
                <AppBadgeIcon appId={app.id} accent={app.accent} kind={app.kind} size={46} />
                <div className="app-card-head-meta">
                  <div className="app-card-title-row">
                    <div className="app-card-name">
                      <span>{app.name}</span>
                      {app.kind === 'cli' ? <span className="badge cli">CLI</span> : null}
                      {!app.builtin ? <span className="badge">自定义</span> : null}
                    </div>

                    {app.running ? (
                      <span className="badge running tabular">
                        <span className="status-dot running" />
                        运行中
                      </span>
                    ) : app.installed ? (
                      <span className="badge">
                        <span className="status-dot stopped" />
                        已就绪
                      </span>
                    ) : (
                      <span className="badge warning">
                        <span className="status-dot missing" />
                        未安装
                      </span>
                    )}
                  </div>
                  <div className="app-card-sub" title={app.subtitle}>
                    {app.subtitle}
                  </div>
                </div>
              </div>

              {/* Path / Telemetry Info */}
              <div className="app-path-box" onClick={(e) => e.stopPropagation()}>
                <span
                  className="app-path-text"
                  title={
                    app.executablePath ||
                    app.installCommand ||
                    '尚未检测到可执行路径，请点击配置或一键安装'
                  }
                >
                  {app.executablePath
                    ? app.executablePath
                    : app.installCommand
                      ? `安装命令: ${app.installCommand}`
                      : '未检测到安装路径'}
                </span>
                <span className="badge" style={{ fontSize: 10.5, flexShrink: 0 }}>
                  {SOURCE_LABELS[app.detectedSource]}
                </span>
              </div>

              {/* Running telemetry or Launch Args quick toggle */}
              {app.running ? (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    fontSize: 12,
                    color: 'var(--text-secondary)',
                    padding: '2px 2px',
                  }}
                >
                  <span className="tabular" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <Cpu size={13} style={{ color: 'var(--success)' }} />
                    <span>
                      {app.processCount} 进程 · {app.memoryMb} MB · PID {app.pids[0] ?? '-'}
                    </span>
                  </span>
                  <span className="tabular" style={{ color: 'var(--text-muted)' }}>
                    {app.pluginCount ?? 0} 插件
                  </span>
                </div>
              ) : null}

              {app.installed && hasArgsOption ? (
                <div className="app-args-bar" onClick={(e) => e.stopPropagation()}>
                  <span className="mono" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    参数：{displayArgs.join(' ')}
                  </span>
                  <label className="switch-wrap" style={{ fontSize: 11.5 }}>
                    <button
                      type="button"
                      className={`switch-track ${app.launchArgsEnabled ? 'on' : ''}`}
                      onClick={() => onToggleLaunchArgs(app)}
                      aria-label={`切换 ${app.name} 启动参数`}
                    >
                      <span className="switch-thumb" />
                    </button>
                    <span>{app.launchArgsEnabled ? '开启' : '关闭'}</span>
                  </label>
                </div>
              ) : null}

              {/* Action Row */}
              <div className="app-card-actions" onClick={(e) => e.stopPropagation()}>
                {!app.installed ? (
                  <>
                    {app.installCommand ? (
                      <button
                        type="button"
                        className="btn btn-accent-orange btn-sm grow"
                        disabled={isBusy}
                        onClick={() => onInstallApp(app)}
                      >
                        {isBusy ? <Loader2 size={14} className="spin" /> : <Download size={14} />}
                        <span>{isBusy ? '安装中...' : '一键安装 CLI'}</span>
                      </button>
                    ) : null}
                    {app.downloadUrl ? (
                      <button
                        type="button"
                        className={`btn btn-sm ${!app.installCommand ? 'btn-primary grow' : ''}`}
                        onClick={() => desktop.openExternal(app.downloadUrl!)}
                      >
                        <ExternalLink size={13} />
                        <span>官网下载</span>
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => onEditApp(app)}
                      title="手动指定可执行路径"
                    >
                      <Wrench size={13} />
                      <span>指定路径</span>
                    </button>
                  </>
                ) : app.running ? (
                  <>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm grow"
                      disabled={isBusy}
                      onClick={() => onRestart(app)}
                    >
                      {isBusy ? <Loader2 size={14} className="spin" /> : <RotateCw size={14} />}
                      <span>重启</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      disabled={isBusy}
                      onClick={() => onStop(app)}
                    >
                      <Square size={13} />
                      <span>停止</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => onOpenDir(app, 'install')}
                      title="打开安装目录"
                    >
                      <FolderOpen size={14} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => onEditApp(app)}
                      title="编辑路径与参数"
                    >
                      <Settings2 size={14} />
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm grow"
                      disabled={isBusy}
                      onClick={() => onLaunch(app)}
                    >
                      {isBusy ? (
                        <Loader2 size={14} className="spin" />
                      ) : app.kind === 'cli' ? (
                        <Terminal size={14} />
                      ) : (
                        <Play size={14} />
                      )}
                      <span>{app.kind === 'cli' ? '终端启动' : '立即启动'}</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => onOpenDir(app, 'install')}
                      title="打开安装目录"
                    >
                      <FolderOpen size={14} />
                      <span>目录</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => onEditApp(app)}
                      title="编辑路径与参数"
                    >
                      <Settings2 size={14} />
                    </button>
                  </>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {/* Collapsible Recent Activity Logs */}
      <section className="activity-panel">
        <button
          type="button"
          className="activity-header"
          onClick={() => setLogsExpanded((v) => !v)}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <Activity size={15} style={{ color: 'var(--primary)' }} />
            <span>近期活动日志</span>
            <span className="badge tabular">{logs.length}</span>
          </span>
          {logsExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>

        {logsExpanded ? (
          <div className="activity-list">
            {logs.length === 0 ? (
              <div style={{ padding: '14px 8px', textAlign: 'center', fontSize: 12.5, color: 'var(--text-muted)' }}>
                暂无操作记录，启动软件或安装插件后将在此实时显示。
              </div>
            ) : (
              logs.slice(0, 20).map((entry) => (
                <div key={entry.id} className="activity-row">
                  <span className="activity-time tabular">{formatTime(entry.timestamp)}</span>
                  <span
                    className={`badge ${
                      entry.level === 'success'
                        ? 'success'
                        : entry.level === 'warn'
                          ? 'warning'
                          : entry.level === 'error'
                            ? 'danger'
                            : ''
                    }`}
                    style={{ justifyContent: 'center', fontSize: 10.5, padding: '1px 6px' }}
                  >
                    {LOG_CAT_LABELS[entry.category] || entry.category}
                  </span>
                  <span style={{ color: 'var(--text-primary)', wordBreak: 'break-word' }}>
                    {entry.message}
                    {entry.detail ? (
                      <span style={{ color: 'var(--text-muted)', marginLeft: 6 }}>({entry.detail})</span>
                    ) : null}
                  </span>
                </div>
              ))
            )}
          </div>
        ) : null}
      </section>
    </div>
  );
};
