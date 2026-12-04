import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  GitBranch,
  Loader2,
  RefreshCw,
  Search,
  Sparkles,
  Star,
  Terminal,
  X,
} from 'lucide-react';
import type {
  AppWithStatus,
  CatalogPlugin,
  GitHubRepoInspectResult,
  GitHubRepoItem,
  PluginCategory,
  PluginInstallMethod,
  PluginInstallResult,
} from '@shared/types';
import { api, desktop } from '@/api/client';

interface MarketPageProps {
  apps: AppWithStatus[];
  defaultInstallMethod: PluginInstallMethod;
  onPluginChanged: () => void;
  onNotify: (level: 'success' | 'error' | 'warning' | 'info', title: string, detail?: string) => void;
}

const CATEGORY_TABS: Array<{ id: 'all' | PluginCategory; label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'ui', label: '界面美学' },
  { id: 'context', label: '上下文与缓存' },
  { id: 'usage', label: '额度监控' },
  { id: 'productivity', label: '效率工具' },
  { id: 'index', label: '精选索引' },
];

const INSTALL_TYPE_LABELS: Record<CatalogPlugin['installType'], { text: string; cls: string }> = {
  'native-plugin': { text: '原生插件', cls: 'primary' },
  'cdp-ui': { text: 'CDP 界面增强', cls: 'warning' },
  'ide-ext': { text: 'IDE 扩展', cls: '' },
};

export const MarketPage: React.FC<MarketPageProps> = ({
  apps,
  defaultInstallMethod,
  onPluginChanged,
  onNotify,
}) => {
  // Direct GitHub install bar state
  const [repoInput, setRepoInput] = useState('');
  const [targetAppId, setTargetAppId] = useState('antigravity');
  const [installMethod, setInstallMethod] = useState<PluginInstallMethod>(defaultInstallMethod || 'auto');
  const [customDirName, setCustomDirName] = useState('');
  const [inspecting, setInspecting] = useState(false);
  const [inspectResult, setInspectResult] = useState<GitHubRepoInspectResult | null>(null);
  const [installingKey, setInstallingKey] = useState<string | null>(null);
  const [installOutput, setInstallOutput] = useState<PluginInstallResult | null>(null);
  const logBoxRef = useRef<HTMLDivElement | null>(null);

  // Curated catalog & filter state
  const [catalog, setCatalog] = useState<CatalogPlugin[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState<'all' | PluginCategory>('all');
  const [appFilter, setAppFilter] = useState<string>('all');

  // Live GitHub search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<GitHubRepoItem[] | null>(null);
  const [searchMeta, setSearchMeta] = useState<{ totalCount: number; message?: string } | null>(null);

  useEffect(() => {
    setInstallMethod(defaultInstallMethod || 'auto');
  }, [defaultInstallMethod]);

  const loadCatalog = async () => {
    setLoadingCatalog(true);
    try {
      const items = await api.getCatalog();
      setCatalog(items);
    } catch (err) {
      onNotify('error', '加载精选插件列表失败', err instanceof Error ? err.message : undefined);
    } finally {
      setLoadingCatalog(false);
    }
  };

  useEffect(() => {
    loadCatalog();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (logBoxRef.current) {
      logBoxRef.current.scrollTop = logBoxRef.current.scrollHeight;
    }
  }, [installOutput]);

  const filteredCatalog = useMemo(() => {
    return catalog.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (appFilter !== 'all' && item.appId !== appFilter) return false;
      return true;
    });
  }, [catalog, categoryFilter, appFilter]);

  const handleInspectRepo = async () => {
    const trimmed = repoInput.trim();
    if (!trimmed) {
      onNotify('warning', '请先输入 GitHub 仓库地址', '支持 owner/repo 或完整 https://github.com/... 链接');
      return;
    }
    setInspecting(true);
    setInspectResult(null);
    try {
      const res = await api.inspectGitHubRepo(trimmed);
      setInspectResult(res);
      if (res.ok) {
        if (res.suggestedAppId) setTargetAppId(res.suggestedAppId);
        if (res.suggestedDirName) setCustomDirName(res.suggestedDirName);
        if (res.recommendedMethod) setInstallMethod(res.recommendedMethod);
      } else {
        onNotify('warning', '仓库解析未成功', res.message);
      }
    } catch (err) {
      onNotify('error', '仓库解析失败', err instanceof Error ? err.message : undefined);
    } finally {
      setInspecting(false);
    }
  };

  const runInstall = async (params: {
    key: string;
    repoUrl: string;
    appId: string;
    method?: PluginInstallMethod;
    dirName?: string;
  }) => {
    setInstallingKey(params.key);
    setInstallOutput({
      ok: true,
      message: `正在部署 ${params.repoUrl} 到 ${params.appId}...`,
      logs: [`> 开始安装 ${params.repoUrl} (方式: ${params.method || 'auto'})...`],
    });
    try {
      const res = await api.installPlugin({
        repoUrl: params.repoUrl,
        appId: params.appId,
        method: params.method,
        dirName: params.dirName || undefined,
      });
      setInstallOutput(res);
      if (res.ok) {
        onNotify('success', '插件部署成功', res.message);
        await loadCatalog();
        onPluginChanged();
      } else {
        onNotify('error', '插件部署失败', res.message);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '未知安装错误';
      setInstallOutput({ ok: false, message: msg, logs: [`[错误] ${msg}`] });
      onNotify('error', '插件部署出错', msg);
    } finally {
      setInstallingKey(null);
    }
  };

  const handleDirectInstall = async () => {
    const trimmed = repoInput.trim();
    if (!trimmed) {
      onNotify('warning', '请输入要安装的 GitHub 仓库地址');
      return;
    }
    await runInstall({
      key: '__direct__',
      repoUrl: trimmed,
      appId: targetAppId,
      method: installMethod,
      dirName: customDirName.trim() || undefined,
    });
  };

  const handleCatalogUpdate = async (item: CatalogPlugin) => {
    if (!item.installedDirName) return;
    setInstallingKey(item.id);
    try {
      const res = await api.updatePlugin(item.installedDirName, item.appId);
      setInstallOutput({
        ok: res.ok,
        message: res.message,
        logs: res.logs || [res.message],
      });
      if (res.ok) {
        onNotify('success', `${item.name} 已更新`, res.message);
        await loadCatalog();
        onPluginChanged();
      } else {
        onNotify('warning', `${item.name} 更新提示`, res.message);
      }
    } catch (err) {
      onNotify('error', '更新插件失败', err instanceof Error ? err.message : undefined);
    } finally {
      setInstallingKey(null);
    }
  };

  const handleSearchGitHub = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const q = searchQuery.trim();
    if (!q) {
      setSearchResults(null);
      setSearchMeta(null);
      return;
    }
    setSearching(true);
    try {
      const res = await api.searchGitHub(q);
      setSearchResults(res.items || []);
      setSearchMeta({ totalCount: res.totalCount, message: res.message });
      if (res.rateLimited) {
        onNotify('warning', 'GitHub API 触发速率限制', '可在设置页面填写个人 GitHub Token 提高额度');
      }
    } catch (err) {
      onNotify('error', 'GitHub 实时搜索失败', err instanceof Error ? err.message : undefined);
    } finally {
      setSearching(false);
    }
  };

  const getAppName = (appId: string) => apps.find((a) => a.id === appId)?.name || appId;

  return (
    <div className="page-container">
      {/* Page Header */}
      <div className="page-header">
        <div className="page-title-block">
          <h1>GitHub 插件市场</h1>
          <p>粘贴任意 GitHub 仓库一键直装，或实时搜索与部署 Antigravity / Claude Code 等精选扩展</p>
        </div>
        <div className="header-actions">
          <button type="button" className="btn btn-sm" onClick={loadCatalog} disabled={loadingCatalog}>
            <RefreshCw size={14} className={loadingCatalog ? 'spin' : ''} />
            <span>刷新精选库</span>
          </button>
        </div>
      </div>

      {/* Top Card: Direct GitHub Install Bar */}
      <section className="direct-install-card">
        <div className="card-header" style={{ marginBottom: 0 }}>
          <h2 className="card-title">
            <GitBranch size={16} style={{ color: 'var(--primary)' }} />
            <span>GitHub 仓库直装（支持 owner/repo 或完整链接）</span>
          </h2>
          <span className="badge primary">自动隔离临时目录 · 安全写入</span>
        </div>

        <div className="direct-install-row">
          <input
            className="input mono"
            value={repoInput}
            onChange={(e) => setRepoInput(e.target.value)}
            placeholder="例如：xukp20/agy-lens 或 https://github.com/eosglyph/agy-claude-studio"
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleInspectRepo();
            }}
          />

          <select
            className="select"
            value={targetAppId}
            onChange={(e) => setTargetAppId(e.target.value)}
            aria-label="目标软件"
          >
            {apps.map((app) => (
              <option key={app.id} value={app.id}>
                安装到：{app.name}
              </option>
            ))}
          </select>

          <select
            className="select"
            value={installMethod}
            onChange={(e) => setInstallMethod(e.target.value as PluginInstallMethod)}
            aria-label="安装方式"
          >
            <option value="auto">自动选择方式</option>
            <option value="git">Git 克隆 (推荐)</option>
            <option value="release-zip">Release ZIP 包</option>
          </select>

          <button
            type="button"
            className="btn btn-sm"
            onClick={handleInspectRepo}
            disabled={inspecting || installingKey !== null}
          >
            {inspecting ? <Loader2 size={14} className="spin" /> : <Search size={14} />}
            <span>解析仓库</span>
          </button>

          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={handleDirectInstall}
            disabled={installingKey !== null}
          >
            {installingKey === '__direct__' ? (
              <Loader2 size={14} className="spin" />
            ) : (
              <Download size={14} />
            )}
            <span>直接下载部署</span>
          </button>
        </div>

        {/* Inspect Preview Box */}
        {inspectResult ? (
          <div className="inspect-preview">
            {inspectResult.ok && inspectResult.repo ? (
              <>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <strong style={{ fontSize: 14 }}>{inspectResult.repo.fullName}</strong>
                    <span className="badge tabular">
                      <Star size={11} />
                      {inspectResult.repo.stars}
                    </span>
                    {inspectResult.latestRelease ? (
                      <span className="badge primary">{inspectResult.latestRelease.tagName}</span>
                    ) : null}
                    {inspectResult.hasInstallScript ? (
                      <span className="badge warning">含安装脚本</span>
                    ) : null}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <input
                      className="input mono"
                      style={{ width: 170, height: 28, fontSize: 12 }}
                      value={customDirName}
                      onChange={(e) => setCustomDirName(e.target.value)}
                      placeholder="安装文件夹名"
                    />
                    <button
                      type="button"
                      className="btn btn-ghost btn-xs"
                      onClick={() => desktop.openExternal(inspectResult.repo!.htmlUrl)}
                    >
                      <ExternalLink size={13} />
                      <span>GitHub</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-xs"
                      onClick={() => setInspectResult(null)}
                      aria-label="关闭解析预览"
                    >
                      <X size={14} />
                    </button>
                  </div>
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                  {inspectResult.repo.description || '该仓库暂无简介。'}
                </div>
                {inspectResult.conflictWarning ? (
                  <div className="conflict-banner" style={{ padding: '8px 11px' }}>
                    <AlertTriangle size={15} style={{ color: 'var(--warning)', flexShrink: 0, marginTop: 1 }} />
                    <span style={{ fontSize: 12 }}>{inspectResult.conflictWarning}</span>
                  </div>
                ) : null}
              </>
            ) : (
              <div style={{ fontSize: 12.5, color: 'var(--danger)' }}>
                {inspectResult.message || '未能解析该仓库，请检查仓库名是否正确或网络连通性。'}
              </div>
            )}
          </div>
        ) : null}

        {/* Live Install Log Output Panel */}
        {installOutput ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: 12.5,
                  fontWeight: 700,
                  color: installOutput.ok ? 'var(--success)' : 'var(--danger)',
                }}
              >
                <Terminal size={14} />
                <span>{installOutput.message}</span>
              </span>
              <button
                type="button"
                className="btn btn-ghost btn-xs"
                onClick={() => setInstallOutput(null)}
              >
                <X size={13} />
                <span>收起日志</span>
              </button>
            </div>
            {installOutput.setupHint ? (
              <div className="conflict-banner" style={{ padding: '9px 12px' }}>
                <AlertTriangle size={15} style={{ color: 'var(--warning)', flexShrink: 0, marginTop: 1 }} />
                <span style={{ fontSize: 12.5 }}>{installOutput.setupHint}</span>
              </div>
            ) : null}
            <div className="log-terminal" ref={logBoxRef}>
              {(installOutput.logs || []).join('\n')}
            </div>
          </div>
        ) : null}
      </section>

      {/* Search & Filter Toolbar */}
      <div className="filter-toolbar">
        <form className="search-bar-box" onSubmit={handleSearchGitHub}>
          <input
            className="input"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="实时搜索 GitHub 仓库（如 antigravity / claude-code / mcp）..."
          />
          {searchResults !== null ? (
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setSearchQuery('');
                setSearchResults(null);
                setSearchMeta(null);
              }}
            >
              <X size={14} />
              <span>清除</span>
            </button>
          ) : null}
          <button type="submit" className="btn btn-primary btn-sm" disabled={searching}>
            {searching ? <Loader2 size={14} className="spin" /> : <Search size={14} />}
            <span>搜索 GitHub</span>
          </button>
        </form>

        <div className="pill-tabs" aria-label="目标软件筛选">
          <button
            type="button"
            className={`pill-tab ${appFilter === 'all' ? 'active' : ''}`}
            onClick={() => setAppFilter('all')}
          >
            全部软件
          </button>
          {apps.slice(0, 6).map((app) => (
            <button
              key={app.id}
              type="button"
              className={`pill-tab ${appFilter === app.id ? 'active' : ''}`}
              onClick={() => setAppFilter(app.id)}
            >
              {app.name}
            </button>
          ))}
        </div>
      </div>

      {/* Live GitHub Search Results */}
      {searchResults !== null ? (
        <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="card-header" style={{ marginBottom: 0 }}>
            <h2 className="card-title">
              <Search size={15} style={{ color: 'var(--primary)' }} />
              <span>
                GitHub 实时搜索结果（找到 {searchMeta?.totalCount ?? searchResults.length} 项，展示前{' '}
                {searchResults.length} 项）
              </span>
            </h2>
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              当前直装目标：<strong>{getAppName(targetAppId)}</strong>
            </span>
          </div>

          {searchResults.length === 0 ? (
            <div className="empty-box" style={{ padding: 24 }}>
              <div>{searchMeta?.message || '未找到匹配的 GitHub 仓库，试试更简短的英文关键词。'}</div>
            </div>
          ) : (
            <div className="plugin-grid">
              {searchResults.map((repo) => {
                const key = `gh:${repo.fullName}`;
                const isInstalling = installingKey === key;
                return (
                  <article key={repo.fullName} className="market-card">
                    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 700, fontSize: 14.5, wordBreak: 'break-word' }}>
                          {repo.name}
                        </div>
                        <div className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                          {repo.fullName}
                        </div>
                      </div>
                      <span className="badge tabular">
                        <Star size={11} style={{ color: '#f59e0b' }} />
                        {repo.stars}
                      </span>
                    </div>

                    <p className="market-card-desc">{repo.description || '该仓库未提供描述信息。'}</p>

                    <div className="tag-row">
                      {repo.language ? <span className="tag-chip">{repo.language}</span> : null}
                      {repo.topics.slice(0, 3).map((t) => (
                        <span key={t} className="tag-chip">
                          {t}
                        </span>
                      ))}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginTop: 'auto' }}>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        style={{ flex: 1 }}
                        disabled={installingKey !== null}
                        onClick={() =>
                          runInstall({
                            key,
                            repoUrl: repo.htmlUrl,
                            appId: targetAppId,
                            method: installMethod,
                          })
                        }
                      >
                        {isInstalling ? <Loader2 size={14} className="spin" /> : <Download size={14} />}
                        <span>{isInstalling ? '部署中...' : `安装到 ${getAppName(targetAppId)}`}</span>
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => desktop.openExternal(repo.htmlUrl)}
                        title="在浏览器中查看仓库"
                      >
                        <ExternalLink size={13} />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      ) : null}

      {/* Category Filter Strip for Curated Wall */}
      <div className="filter-toolbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Sparkles size={16} style={{ color: 'var(--primary)' }} />
          <strong style={{ fontSize: 15 }}>精选插件推荐墙</strong>
          <span className="badge tabular">{filteredCatalog.length}</span>
        </div>

        <div className="pill-tabs" aria-label="插件分类筛选">
          {CATEGORY_TABS.map((cat) => (
            <button
              key={cat.id}
              type="button"
              className={`pill-tab ${categoryFilter === cat.id ? 'active' : ''}`}
              onClick={() => setCategoryFilter(cat.id)}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      {/* Curated Plugin Cards */}
      {loadingCatalog ? (
        <div className="empty-box">
          <Loader2 size={22} className="spin" style={{ color: 'var(--primary)' }} />
          <span>正在加载精选插件列表...</span>
        </div>
      ) : filteredCatalog.length === 0 ? (
        <div className="empty-box">
          <div>当前筛选条件下暂无精选插件，可切换「全部软件」或使用上方 GitHub 直装任意仓库。</div>
        </div>
      ) : (
        <div className="plugin-grid">
          {filteredCatalog.map((item) => {
            const typeMeta = INSTALL_TYPE_LABELS[item.installType] || { text: item.installType, cls: '' };
            const isWorking = installingKey === item.id;
            return (
              <article key={item.id} className="market-card">
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: 15 }}>{item.name}</strong>
                      {item.installed ? (
                        <span className="badge success">
                          <CheckCircle2 size={11} />
                          已安装
                        </span>
                      ) : null}
                    </div>
                    <div className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
                      {item.repo}
                    </div>
                  </div>
                  <span className={`badge ${typeMeta.cls}`}>{typeMeta.text}</span>
                </div>

                <p className="market-card-desc">{item.description}</p>

                {item.conflictNote ? (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: 6,
                      padding: '6px 9px',
                      borderRadius: 9,
                      background: 'var(--warning-soft)',
                      border: '1px solid var(--warning-border)',
                      fontSize: 11.5,
                      color: 'var(--text-primary)',
                    }}
                  >
                    <AlertTriangle size={13} style={{ color: 'var(--warning)', flexShrink: 0, marginTop: 2 }} />
                    <span>{item.conflictNote}</span>
                  </div>
                ) : null}

                <div className="tag-row">
                  <span className="badge" style={{ fontSize: 10.5 }}>
                    {getAppName(item.appId)}
                  </span>
                  {item.tags.slice(0, 3).map((tag) => (
                    <span key={tag} className="tag-chip">
                      {tag}
                    </span>
                  ))}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginTop: 'auto', paddingTop: 2 }}>
                  {item.installed ? (
                    <button
                      type="button"
                      className="btn btn-soft btn-sm"
                      style={{ flex: 1 }}
                      disabled={installingKey !== null}
                      onClick={() => handleCatalogUpdate(item)}
                    >
                      {isWorking ? <Loader2 size={14} className="spin" /> : <RefreshCw size={14} />}
                      <span>{isWorking ? '更新中...' : '检查并更新'}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      style={{ flex: 1 }}
                      disabled={installingKey !== null}
                      onClick={() =>
                        runInstall({
                          key: item.id,
                          repoUrl: item.repoUrl,
                          appId: item.appId,
                          method: item.recommendedMethod || installMethod,
                        })
                      }
                    >
                      {isWorking ? <Loader2 size={14} className="spin" /> : <Download size={14} />}
                      <span>{isWorking ? '正在部署...' : '一键部署安装'}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => desktop.openExternal(item.repoUrl)}
                    title="打开 GitHub 仓库主页"
                  >
                    <ExternalLink size={13} />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
