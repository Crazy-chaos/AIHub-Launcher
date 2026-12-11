import React from 'react';
import type { AppAccent, AppKind } from '@shared/types';

export function AIHubMark({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 2.4L20.4 7.2V16.8L12 21.6L3.6 16.8V7.2L12 2.4Z"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinejoin="round"
        fill="rgba(255,255,255,0.16)"
      />
      <path d="M12 2.4V12M12 12L20.4 7.2M12 12L3.6 7.2M12 12V21.6" stroke="currentColor" strokeWidth="1.5" strokeOpacity="0.82" />
      <circle cx="12" cy="12" r="2.4" fill="currentColor" />
    </svg>
  );
}

export function GitHubMark({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z" />
    </svg>
  );
}

export const ACCENT_GRADIENTS: Record<AppAccent, [string, string]> = {
  indigo: ['#4f46e5', '#7c3aed'],
  emerald: ['#10a37f', '#059669'],
  amber: ['#d97706', '#f59e0b'],
  cyan: ['#0891b2', '#2563eb'],
  orange: ['#d96b38', '#ea580c'],
  violet: ['#7c3aed', '#9333ea'],
  rose: ['#e11d48', '#f43f5e'],
  slate: ['#475569', '#64748b'],
};

interface AppBadgeIconProps {
  appId: string;
  accent?: AppAccent;
  kind?: AppKind;
  size?: number;
}

export const AppBadgeIcon: React.FC<AppBadgeIconProps> = ({
  appId,
  accent = 'indigo',
  kind = 'desktop',
  size = 42,
}) => {
  const [c1, c2] = ACCENT_GRADIENTS[accent] || ACCENT_GRADIENTS.indigo;
  const radius = Math.round(size * 0.28);
  const iconSize = Math.round(size * 0.56);

  const renderGlyph = () => {
    switch (appId) {
      case 'antigravity':
        // Floating orbital prism representing Antigravity
        return (
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
              d="M12 3.5L19.5 18.5H15.8L12 10.6L8.2 18.5H4.5L12 3.5Z"
              fill="white"
              fillOpacity="0.96"
            />
            <ellipse
              cx="12"
              cy="15.2"
              rx="8.2"
              ry="2.6"
              stroke="white"
              strokeWidth="1.7"
              strokeOpacity="0.88"
            />
          </svg>
        );
      case 'chatgpt':
        // Geometric hexagonal weave inspired by ChatGPT
        return (
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <circle cx="12" cy="12" r="3.1" stroke="white" strokeWidth="1.8" />
            <path
              d="M12 3.6C14.7 3.6 16.8 5.7 16.8 8.3C19.3 8.8 20.9 11.4 20.1 14C20.5 16.5 18.7 19 16.1 19.3C14.4 21.1 11.4 21.2 9.5 19.5C7 19.7 4.7 17.8 4.4 15.2C2.9 13.1 3.4 10 5.6 8.6C6.1 6.1 8.6 4.4 11.2 4.8"
              stroke="white"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          </svg>
        );
      case 'workbuddy':
        // Collaborative twin-spark workspace mark
        return (
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <rect x="3.8" y="6.2" width="16.4" height="12.6" rx="3.2" stroke="white" strokeWidth="1.9" />
            <path d="M9 6.2V4.8C9 4 9.7 3.4 10.5 3.4H13.5C14.3 3.4 15 4 15 4.8V6.2" stroke="white" strokeWidth="1.8" />
            <path d="M9.5 12.6L11.3 14.4L15 10.7" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        );
      case 'qoder':
        // Crisp Q + code angle bracket emblem
        return (
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <circle cx="11.2" cy="11.2" r="6.4" stroke="white" strokeWidth="2.1" />
            <path d="M15.8 15.8L20 20" stroke="white" strokeWidth="2.3" strokeLinecap="round" />
            <path d="M9.6 9.3L7.8 11.2L9.6 13.1M12.8 9.3L14.6 11.2L12.8 13.1" stroke="white" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        );
      case 'claudecode':
        // Warm terracotta sunburst + terminal prompt mark for Claude Code CLI
        return (
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
              d="M5.5 8.5L9.8 12L5.5 15.5"
              stroke="white"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path d="M12.2 15.8H18.5" stroke="white" strokeWidth="2.2" strokeLinecap="round" />
            <path
              d="M16.2 5.2V9.8M13.9 7.5H18.5M14.6 5.9L17.8 9.1M17.8 5.9L14.6 9.1"
              stroke="white"
              strokeWidth="1.65"
              strokeLinecap="round"
            />
          </svg>
        );
      default:
        // Generic custom desktop or CLI app glyph
        return kind === 'cli' ? (
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M5 8L10 12L5 16" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M12.5 16H19" stroke="white" strokeWidth="2.2" strokeLinecap="round" />
          </svg>
        ) : (
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <rect x="4.5" y="4.5" width="6.5" height="6.5" rx="1.8" fill="white" fillOpacity="0.95" />
            <rect x="13" y="4.5" width="6.5" height="6.5" rx="1.8" fill="white" fillOpacity="0.65" />
            <rect x="4.5" y="13" width="6.5" height="6.5" rx="1.8" fill="white" fillOpacity="0.65" />
            <rect x="13" y="13" width="6.5" height="6.5" rx="1.8" fill="white" fillOpacity="0.95" />
          </svg>
        );
    }
  };

  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        background: `linear-gradient(135deg, ${c1}, ${c2})`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        boxShadow: `0 6px 14px -5px ${c1}88, inset 0 1px 0 rgba(255,255,255,0.34)`,
      }}
    >
      {renderGlyph()}
    </div>
  );
};
