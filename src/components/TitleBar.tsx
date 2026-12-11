import React, { useEffect, useState } from 'react';
import {
  Bot,
  Copy,
  Minus,
  Package,
  Palette,
  Rocket,
  Settings,
  Square,
  Store,
  X,
} from 'lucide-react';
import type { ThemeId } from '@shared/types';
import { desktop, GITHUB_REPO_URL } from '@/api/client';
import { AIHubMark, GitHubMark } from './AppLogo';

export type NavTab = 'home' | 'market' | 'plugins' | 'ai' | 'settings';

export const THEME_META: Record<
  ThemeId,
  {
    name: string;
    subtitle: string;
    bar: string;
    canvas: string;
    card: string;
    accent: string;
  }
> = {
  'pcl-sky': {
    name: '晴空蓝',
    subtitle: 'PCL2 经典清爽亮蓝',
    bar: 'linear-gradient(90deg, #1d5fd6, #1890d8)',
    canvas: '#eef4fb',
    card: '#ffffff',
    accent: '#2563eb',
  },
  'warm-paper': {
    name: '暖纸白',
    subtitle: 'Claude 温润纸感赤陶',
    bar: 'linear-gradient(90deg, #b85428, #d97a41)',
    canvas: '#f5f0e6',
    card: '#fffdf9',
    accent: '#c2592a',
  },
  'obsidian-dark': {
    name: '黑曜石',
    subtitle: '深色玻璃态暗夜护眼',
    bar: 'linear-gradient(90deg, #131b2e, #19243d)',
    canvas: '#0d111a',
    card: '#182133',
    accent: '#4f8cff',
  },
  'forest-mint': {
    name: '森雾青',
    subtitle: '柔和松青护眼视感',
    bar: 'linear-gradient(90deg, #0d7a60, #139b86)',
    canvas: '#ebf5f1',
    card: '#fbfefd',
    accent: '#0f8a6c',
  },
};

const THEME_ORDER: ThemeId[] = ['pcl-sky', 'warm-paper', 'obsidian-dark', 'forest-mint'];

interface TitleBarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  theme: ThemeId;
  onChangeTheme: (theme: ThemeId) => void;
  closeToTray?: boolean;
  conflictCount: number;
  version: string;
}

export const TitleBar: React.FC<TitleBarProps> = ({
  activeTab,
  onSelectTab,
  theme,
  onChangeTheme,
  closeToTray = true,
  conflictCount,
  version,
}) => {
  const [isMaximized, setIsMaximized] = useState(false);

  useEffect(() => {
    const api = window.electronAPI;
    if (!api) return;
    api
      .isMaximized()
      .then((val) => setIsMaximized(Boolean(val)))
      .catch(() => {});
    const unsubscribe = api.onMaximizeChange((val) => setIsMaximized(val));
    return () => {
      unsubscribe?.();
    };
  }, []);

  const handleCycleTheme = () => {
    const idx = THEME_ORDER.indexOf(theme);
    const next = THEME_ORDER[(idx + 1) % THEME_ORDER.length];
    onChangeTheme(next);
  };

  const navItems: Array<{ id: NavTab; label: string; icon: React.ReactNode; badge?: number }> = [
    { id: 'home', label: '启动台', icon: <Rocket size={14} /> },
    { id: 'market', label: '插件市场', icon: <Store size={14} /> },
    {
      id: 'plugins',
      label: '插件管理',
      icon: <Package size={14} />,
      badge: conflictCount > 0 ? conflictCount : undefined,
    },
    { id: 'ai', label: 'AI 管家', icon: <Bot size={14} /> },
    { id: 'settings', label: '设置', icon: <Settings size={14} /> },
  ];

  const handleMinimize = () => {
    window.electronAPI?.minimize().catch(() => {});
  };

  const handleToggleMaximize = () => {
    window.electronAPI
      ?.toggleMaximize()
      .then((val) => setIsMaximized(Boolean(val)))
      .catch(() => {});
  };

  const handleClose = () => {
    window.electronAPI?.close().catch(() => {});
  };

  return (
    <header className="titlebar" onDoubleClick={handleToggleMaximize}>
      <div className="titlebar-brand">
        <div className="titlebar-logo-wrap">
          <AIHubMark size={18} />
        </div>
        <span className="titlebar-name">AIHub Launcher</span>
        <span className="titlebar-version">v{version}</span>
      </div>

      <nav className="titlebar-nav" aria-label="主导航">
        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`titlebar-nav-pill ${activeTab === item.id ? 'active' : ''}`}
            onClick={() => onSelectTab(item.id)}
          >
            {item.icon}
            <span>{item.label}</span>
            {item.badge ? <span className="titlebar-nav-badge">{item.badge}</span> : null}
          </button>
        ))}
      </nav>

      <div className="titlebar-right">
        <button
          type="button"
          className="titlebar-tool-btn titlebar-icon-btn"
          onClick={() => desktop.openExternal(GITHUB_REPO_URL)}
          title={`GitHub 开源仓库：${GITHUB_REPO_URL}`}
          aria-label={`打开 GitHub 开源仓库 ${GITHUB_REPO_URL}`}
        >
          <GitHubMark size={14} />
        </button>

        <button
          type="button"
          className="titlebar-tool-btn"
          onClick={handleCycleTheme}
          title={`当前皮肤：${THEME_META[theme].name}（点击切换下一套皮肤）`}
        >
          <Palette size={13} />
          <span>{THEME_META[theme].name}</span>
        </button>

        <div className="titlebar-win-controls">
          <button
            type="button"
            className="win-ctrl-btn"
            onClick={handleMinimize}
            title="最小化"
            aria-label="最小化"
          >
            <Minus size={14} />
          </button>
          <button
            type="button"
            className="win-ctrl-btn"
            onClick={handleToggleMaximize}
            title={isMaximized ? '还原窗口' : '最大化'}
            aria-label={isMaximized ? '还原窗口' : '最大化'}
          >
            {isMaximized ? <Copy size={12} /> : <Square size={12} />}
          </button>
          <button
            type="button"
            className="win-ctrl-btn close"
            onClick={handleClose}
            title={closeToTray ? '最小化到系统托盘' : '退出程序'}
            aria-label={closeToTray ? '最小化到系统托盘' : '退出程序'}
          >
            <X size={15} />
          </button>
        </div>
      </div>
    </header>
  );
};
