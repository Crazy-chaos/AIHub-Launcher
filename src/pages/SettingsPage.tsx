import React, { useEffect, useState } from 'react';
import {
  Bot,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  GitBranch,
  Loader2,
  Monitor,
  Palette,
  PlugZap,
  Save,
  Settings2,
  Sliders,
  XCircle,
} from 'lucide-react';
import type {
  AiProviderPreset,
  AiTestResult,
  AppSettings,
  AppWithStatus,
  PluginInstallMethod,
  SettingsPatch,
  ThemeId,
} from '@shared/types';
import { api, desktop, GITHUB_RELEASES_URL, GITHUB_REPO_URL } from '@/api/client';
import { AIHubMark, AppBadgeIcon, GitHubMark } from '@/components/AppLogo';
import { THEME_META } from '@/components/TitleBar';

interface SettingsPageProps {
  settings: AppSettings;
  apps: AppWithStatus[];
  version?: string;
  onSaveSettings: (patch: SettingsPatch) => Promise<void>;
  onChangeTheme: (theme: ThemeId) => Promise<void>;
  onEditApp: (app: AppWithStatus) => void;
  onNotify: (level: 'success' | 'error' | 'warning' | 'info', title: string, detail?: string) => void;
}

const THEME_IDS: ThemeId[] = ['pcl-sky', 'warm-paper', 'obsidian-dark', 'forest-mint'];

export const SettingsPage: React.FC<SettingsPageProps> = ({
  settings,
  apps,
  version = '1.0.0',
  onSaveSettings,
  onChangeTheme,
  onEditApp,
  onNotify,
}) => {
  const [provider, setProvider] = useState<AiProviderPreset>(settings.ai.provider);
  const [baseUrl, setBaseUrl] = useState(settings.ai.baseUrl);
  const [apiKey, setApiKey] = useState(settings.ai.apiKey);
  const [model, setModel] = useState(settings.ai.model);
  const [autoApprove, setAutoApprove] = useState(settings.ai.autoApprove);
  const [showApiKey, setShowApiKey] = useState(false);

  const [githubToken, setGithubToken] = useState(settings.github.token);
  const [showGithubToken, setShowGithubToken] = useState(false);
  const [defaultInstallMethod, setDefaultInstallMethod] = useState<PluginInstallMethod>(
    settings.github.defaultInstallMethod
  );
  const [autoRefreshSec, setAutoRefreshSec] = useState<number>(settings.autoRefreshSec);
  const [closeToTray, setCloseToTray] = useState<boolean>(settings.closeToTray ?? true);
  const [savingTray, setSavingTray] = useState(false);
  const [copiedRepo, setCopiedRepo] = useState(false);

  const [savingAi, setSavingAi] = useState(false);
  const [savingGeneral, setSavingGeneral] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<AiTestResult | null>(null);

  useEffect(() => {
    setProvider(settings.ai.provider);
    setBaseUrl(settings.ai.baseUrl);
    setApiKey(settings.ai.apiKey);
    setModel(settings.ai.model);
    setAutoApprove(settings.ai.autoApprove);
    setGithubToken(settings.github.token);
    setDefaultInstallMethod(settings.github.defaultInstallMethod);
    setAutoRefreshSec(settings.autoRefreshSec);
    setCloseToTray(settings.closeToTray ?? true);
  }, [settings]);

  const handleToggleCloseToTray = async () => {
    const next = !closeToTray;
    setCloseToTray(next);
    setSavingTray(true);
    try {
      await onSaveSettings({ closeToTray: next });
      onNotify(
        'success',
        next ? '已开启最小化到系统托盘' : '已关闭系统托盘驻留',
        next
          ? '点击右上角 × 将隐藏到任务栏右下角托盘继续运行'
          : '点击右上角 × 将直接退出 AIHub Launcher'
      );
    } catch (err) {
      setCloseToTray(!next);
      onNotify('error', '保存托盘设置失败', err instanceof Error ? err.message : undefined);
    } finally {
      setSavingTray(false);
    }
  };

  const handleSelectProvider = (next: AiProviderPreset) => {
    setProvider(next);
    if (next === 'deepseek') {
      setBaseUrl('https://api.deepseek.com/v1');
      if (!model || !model.startsWith('deepseek')) {
        setModel('deepseek-chat');
      }
    }
  };

  const handleSaveAi = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAi(true);
    try {
      await onSaveSettings({
        ai: {
          provider,
          baseUrl: baseUrl.trim() || 'https://api.deepseek.com/v1',
          apiKey: apiKey.trim(),
          model: model.trim() || 'deepseek-chat',
          autoApprove,
        },
      });
      onNotify('success', 'AI 接口配置已保存');
    } catch (err) {
      onNotify('error', '保存 AI 配置失败', err instanceof Error ? err.message : undefined);
    } finally {
      setSavingAi(false);
    }
  };

  const handleTestAi = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await api.testAi({
        baseUrl: baseUrl.trim(),
        apiKey: apiKey.trim(),
        model: model.trim(),
      });
      setTestResult(res);
      if (res.ok) {
        onNotify('success', 'AI 接口连接成功', `响应延迟 ${res.latencyMs} ms`);
      } else {
        onNotify('warning', 'AI 接口连接未通过', res.message);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '网络请求异常';
      setTestResult({ ok: false, latencyMs: 0, model, message: msg });
      onNotify('error', '连接测试异常', msg);
    } finally {
      setTesting(false);
    }
  };

  const handleCopyRepoUrl = async () => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(GITHUB_REPO_URL);
      } else {
        const el = document.createElement('textarea');
        el.value = GITHUB_REPO_URL;
        el.style.position = 'fixed';
        el.style.opacity = '0';
        document.body.appendChild(el);
        el.select();
        document.execCommand('copy');
        document.body.removeChild(el);
      }
      setCopiedRepo(true);
      onNotify('success', '已复制开源仓库地址', GITHUB_REPO_URL);
      window.setTimeout(() => setCopiedRepo(false), 2000);
    } catch {
      onNotify('warning', '复制失败，请手动选中上方链接复制');
    }
  };

  const handleSaveGeneral = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingGeneral(true);
    try {
      await onSaveSettings({
        github: {
          token: githubToken.trim(),
          defaultInstallMethod,
        },
        autoRefreshSec,
        closeToTray,
      });
      onNotify('success', 'GitHub 与常规设置已保存');
    } catch (err) {
      onNotify('error', '保存常规设置失败', err instanceof Error ? err.message : undefined);
    } finally {
      setSavingGeneral(false);
    }
  };

  return (
    <div className="page-container">
      <div className="page-header">
        <div className="page-title-block">
          <h1>启动器设置</h1>
          <p>切换 PCL2 主题皮肤、配置 DeepSeek AI 管家接口与 GitHub 下载加速令牌</p>
        </div>
      </div>

      {/* Section 1: 4 Themes Selector */}
      <section className="card">
        <div className="card-header">
          <h2 className="card-title">
            <Palette size={16} style={{ color: 'var(--primary)' }} />
            <span>主题皮肤（即时生效并自动保存）</span>
          </h2>
          <span className="badge primary">当前：{THEME_META[settings.theme].name}</span>
        </div>

        <div className="theme-grid">
          {THEME_IDS.map((id) => {
            const meta = THEME_META[id];
            const active = settings.theme === id;
            return (
              <button
                key={id}
                type="button"
                className={`theme-card ${active ? 'active' : ''}`}
                onClick={() => onChangeTheme(id)}
              >
                <div className="theme-preview" style={{ background: meta.canvas }}>
                  <div className="theme-preview-bar" style={{ background: meta.bar }} />
                  <div className="theme-preview-body">
                    <div
                      style={{
                        width: '30%',
                        borderRadius: 5,
                        background: meta.card,
                        border: '1px solid rgba(128,128,128,0.16)',
                      }}
                    />
                    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 4 }}>
                      <div
                        style={{
                          height: 12,
                          borderRadius: 4,
                          background: meta.accent,
                          opacity: 0.85,
                        }}
                      />
                      <div
                        style={{
                          flex: 1,
                          borderRadius: 4,
                          background: meta.card,
                          border: '1px solid rgba(128,128,128,0.16)',
                        }}
                      />
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 13.5, color: 'var(--text-primary)' }}>
                      {meta.name}
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{meta.subtitle}</div>
                  </div>
                  {active ? (
                    <span
                      style={{
                        width: 22,
                        height: 22,
                        borderRadius: 99,
                        background: 'var(--primary)',
                        color: '#fff',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      <Check size={13} />
                    </span>
                  ) : null}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Section 2: Window & Background Tray Behavior */}
      <section className="card">
        <div className="card-header">
          <h2 className="card-title">
            <Monitor size={16} style={{ color: 'var(--primary)' }} />
            <span>窗口与后台运行</span>
          </h2>
          <span className={`badge ${closeToTray ? 'success' : ''}`}>
            {closeToTray ? '已开启 · 托盘后台驻留' : '已关闭 · 点击 × 直接退出'}
          </span>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 16,
            padding: '12px 14px',
            borderRadius: 12,
            background: 'var(--bg-surface-soft)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--text-primary)' }}>
              关闭主窗口时最小化到系统托盘
            </div>
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 3 }}>
              开启后点击右上角 × 会隐藏到右下角任务栏托盘继续后台运行；单击托盘图标恢复窗口，右键托盘图标可彻底退出。
            </div>
          </div>

          <label className="switch-wrap" style={{ flexShrink: 0 }}>
            <button
              type="button"
              role="switch"
              aria-checked={closeToTray}
              aria-label="关闭主窗口时最小化到系统托盘"
              className={`switch-track ${closeToTray ? 'on' : ''}`}
              disabled={savingTray}
              onClick={handleToggleCloseToTray}
            >
              <span className="switch-thumb" />
            </button>
            <span style={{ minWidth: 42 }}>{closeToTray ? '已开启' : '已关闭'}</span>
          </label>
        </div>
      </section>

      {/* Section 3: DeepSeek / OpenAI-Compatible AI Settings */}
      <section className="card">
        <div className="card-header">
          <h2 className="card-title">
            <Bot size={16} style={{ color: 'var(--primary)' }} />
            <span>DeepSeek / AI 管家接口配置</span>
          </h2>
          <div className="pill-tabs">
            <button
              type="button"
              className={`pill-tab ${provider === 'deepseek' ? 'active' : ''}`}
              onClick={() => handleSelectProvider('deepseek')}
            >
              DeepSeek 官方
            </button>
            <button
              type="button"
              className={`pill-tab ${provider === 'custom' ? 'active' : ''}`}
              onClick={() => handleSelectProvider('custom')}
            >
              自定义 OpenAI 兼容
            </button>
          </div>
        </div>

        <form onSubmit={handleSaveAi} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="form-grid">
            <div className="form-field">
              <label className="form-label">API Base URL</label>
              <input
                className="input mono"
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                placeholder="https://api.deepseek.com/v1"
              />
            </div>

            <div className="form-field">
              <label className="form-label">
                <span>模型名称 (Model)</span>
                <span style={{ display: 'inline-flex', gap: 5 }}>
                  <button
                    type="button"
                    className="btn btn-xs"
                    style={{ height: 22, fontSize: 11 }}
                    onClick={() => setModel('deepseek-chat')}
                  >
                    deepseek-chat
                  </button>
                  <button
                    type="button"
                    className="btn btn-xs"
                    style={{ height: 22, fontSize: 11 }}
                    onClick={() => setModel('deepseek-reasoner')}
                  >
                    deepseek-reasoner
                  </button>
                </span>
              </label>
              <input
                className="input mono"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder="deepseek-chat"
              />
            </div>

            <div className="form-field full">
              <label className="form-label">
                <span>API Key</span>
                <span style={{ fontSize: 11, fontWeight: 400, color: 'var(--text-muted)' }}>
                  仅保存在本机 %APPDATA%\AIHub-Launcher\config.json
                </span>
              </label>
              <div className="input-with-btn">
                <input
                  type={showApiKey ? 'text' : 'password'}
                  className="input mono"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder="sk-..."
                  autoComplete="off"
                />
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setShowApiKey((v) => !v)}
                  title={showApiKey ? '隐藏密钥' : '显示密钥'}
                >
                  {showApiKey ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              flexWrap: 'wrap',
              paddingTop: 2,
            }}
          >
            <label className="switch-wrap">
              <button
                type="button"
                className={`switch-track ${autoApprove ? 'on' : ''}`}
                onClick={() => setAutoApprove((v) => !v)}
              >
                <span className="switch-thumb" />
              </button>
              <span>允许 AI 管家默认自动执行变更操作（关闭则每次弹出确认卡片）</span>
            </label>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <button type="button" className="btn btn-sm" onClick={handleTestAi} disabled={testing}>
                {testing ? <Loader2 size={14} className="spin" /> : <PlugZap size={14} />}
                <span>{testing ? '测试中...' : '测试连接'}</span>
              </button>
              <button type="submit" className="btn btn-primary btn-sm" disabled={savingAi}>
                {savingAi ? <Loader2 size={14} className="spin" /> : <Save size={14} />}
                <span>保存 AI 配置</span>
              </button>
            </div>
          </div>

          {testResult ? (
            <div
              className={`conflict-banner ${testResult.ok ? '' : 'error'}`}
              style={
                testResult.ok
                  ? {
                      background: 'var(--success-soft)',
                      borderColor: 'var(--success-border)',
                      padding: '10px 13px',
                    }
                  : { padding: '10px 13px' }
              }
            >
              {testResult.ok ? (
                <CheckCircle2 size={16} style={{ color: 'var(--success)', flexShrink: 0, marginTop: 1 }} />
              ) : (
                <XCircle size={16} style={{ color: 'var(--danger)', flexShrink: 0, marginTop: 1 }} />
              )}
              <div style={{ fontSize: 12.5 }}>
                <strong>{testResult.ok ? '连接正常' : '连接失败'}</strong> · {testResult.message}
                {testResult.ok ? (
                  <span className="mono tabular" style={{ marginLeft: 8, color: 'var(--text-secondary)' }}>
                    ({testResult.latencyMs} ms · {testResult.model})
                  </span>
                ) : null}
              </div>
            </div>
          ) : null}
        </form>
      </section>

      {/* Section 3: GitHub & General Launcher Settings */}
      <section className="card">
        <div className="card-header">
          <h2 className="card-title">
            <GitBranch size={16} style={{ color: 'var(--primary)' }} />
            <span>GitHub 与启动器常规设置</span>
          </h2>
        </div>

        <form onSubmit={handleSaveGeneral} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="form-grid">
            <div className="form-field full">
              <label className="form-label">
                <span>GitHub Personal Access Token（可选）</span>
                <span style={{ fontSize: 11, fontWeight: 400, color: 'var(--text-muted)' }}>
                  填写后可将 GitHub 搜索与仓库解析限额从 60 次/小时提升至 5000 次/小时
                </span>
              </label>
              <div className="input-with-btn">
                <input
                  type={showGithubToken ? 'text' : 'password'}
                  className="input mono"
                  value={githubToken}
                  onChange={(e) => setGithubToken(e.target.value)}
                  placeholder="ghp_... 或 github_pat_...（留空也可正常使用）"
                  autoComplete="off"
                />
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setShowGithubToken((v) => !v)}
                >
                  {showGithubToken ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>
            </div>

            <div className="form-field">
              <label className="form-label">默认插件下载方式</label>
              <select
                className="select"
                value={defaultInstallMethod}
                onChange={(e) => setDefaultInstallMethod(e.target.value as PluginInstallMethod)}
              >
                <option value="auto">自动选择（优先 Git 克隆，自动降级 ZIP）</option>
                <option value="git">Git 克隆（便于一键更新）</option>
                <option value="release-zip">Release / 源码 ZIP 解压</option>
              </select>
            </div>

            <div className="form-field">
              <label className="form-label">进程状态轮询间隔</label>
              <select
                className="select"
                value={autoRefreshSec}
                onChange={(e) => setAutoRefreshSec(Number(e.target.value))}
              >
                <option value={3}>每 3 秒（高实时）</option>
                <option value={5}>每 5 秒（推荐）</option>
                <option value={10}>每 10 秒（省电）</option>
                <option value={30}>每 30 秒</option>
              </select>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="submit" className="btn btn-primary btn-sm" disabled={savingGeneral}>
              {savingGeneral ? <Loader2 size={14} className="spin" /> : <Save size={14} />}
              <span>保存常规设置</span>
            </button>
          </div>
        </form>
      </section>

      {/* Section 4: Quick App Paths Overview */}
      <section className="card">
        <div className="card-header">
          <h2 className="card-title">
            <Sliders size={16} style={{ color: 'var(--primary)' }} />
            <span>已注册软件路径快速编辑</span>
          </h2>
          <span className="badge tabular">{apps.length} 款软件</span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {apps.map((app) => (
            <div
              key={app.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 11,
                padding: '9px 11px',
                borderRadius: 11,
                background: 'var(--bg-surface-soft)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <AppBadgeIcon appId={app.id} accent={app.accent} kind={app.kind} size={32} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <strong style={{ fontSize: 13.5 }}>{app.name}</strong>
                  {app.kind === 'cli' ? <span className="badge cli">CLI</span> : null}
                  {!app.installed ? <span className="badge warning">未安装</span> : null}
                </div>
                <div
                  className="mono"
                  style={{
                    fontSize: 11.5,
                    color: 'var(--text-muted)',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                  title={app.executablePath || app.installCommand || ''}
                >
                  {app.executablePath || app.installCommand || '未设置路径'}
                </div>
              </div>
              <button type="button" className="btn btn-xs" onClick={() => onEditApp(app)}>
                <Settings2 size={12} />
                <span>编辑路径</span>
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Section 5: About & Open Source Repository */}
      <section className="card">
        <div className="card-header">
          <h2 className="card-title">
            <GitHubMark size={16} />
            <span>关于与开源仓库</span>
          </h2>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span className="badge primary tabular">v{version}</span>
            <span className="badge success">MIT License</span>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: 12,
                background: 'var(--primary-gradient)',
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                boxShadow: 'var(--primary-shadow)',
              }}
            >
              <AIHubMark size={22} />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: 15, color: 'var(--text-primary)' }}>
                AIHub Launcher v{version}
              </div>
              <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 1 }}>
                面向 Windows 桌面的开源 AI 启动台、GitHub 插件中心与 DeepSeek 智能管家，欢迎 Star、反馈建议或贡献代码。
              </div>
            </div>
          </div>

          <div className="app-path-box" style={{ padding: '10px 12px' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--text-secondary)', fontWeight: 600, flexShrink: 0 }}>
              <GitHubMark size={14} />
              <span>仓库地址：</span>
            </span>
            <button
              type="button"
              className="repo-url-link selectable"
              onClick={() => desktop.openExternal(GITHUB_REPO_URL)}
              title={`在浏览器中打开 ${GITHUB_REPO_URL}`}
            >
              {GITHUB_REPO_URL}
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => desktop.openExternal(GITHUB_REPO_URL)}
            >
              <ExternalLink size={14} />
              <span>打开仓库</span>
            </button>
            <button type="button" className="btn btn-sm" onClick={handleCopyRepoUrl}>
              {copiedRepo ? <Check size={14} style={{ color: 'var(--success)' }} /> : <Copy size={14} />}
              <span>{copiedRepo ? '已复制' : '复制地址'}</span>
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => desktop.openExternal(GITHUB_RELEASES_URL)}
            >
              <Download size={14} />
              <span>Releases 下载</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
