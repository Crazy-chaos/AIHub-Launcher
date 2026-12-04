import React from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';

export interface ToastItem {
  id: string;
  level: 'success' | 'error' | 'warning' | 'info';
  title: string;
  detail?: string;
}

interface ToastContainerProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

export const ToastContainer: React.FC<ToastContainerProps> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  const renderIcon = (level: ToastItem['level']) => {
    switch (level) {
      case 'success':
        return <CheckCircle2 size={17} style={{ color: 'var(--success)', flexShrink: 0, marginTop: 1 }} />;
      case 'error':
        return <XCircle size={17} style={{ color: 'var(--danger)', flexShrink: 0, marginTop: 1 }} />;
      case 'warning':
        return <AlertTriangle size={17} style={{ color: 'var(--warning)', flexShrink: 0, marginTop: 1 }} />;
      default:
        return <Info size={17} style={{ color: 'var(--info)', flexShrink: 0, marginTop: 1 }} />;
    }
  };

  return (
    <div className="toast-stack" aria-live="polite">
      {toasts.map((toast) => (
        <div key={toast.id} className={`toast-item ${toast.level}`}>
          {renderIcon(toast.level)}
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{toast.title}</div>
            {toast.detail ? (
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2, wordBreak: 'break-word' }}>
                {toast.detail}
              </div>
            ) : null}
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-xs"
            onClick={() => onDismiss(toast.id)}
            style={{ width: 22, height: 22, padding: 0 }}
            aria-label="关闭通知"
          >
            <X size={13} />
          </button>
        </div>
      ))}
    </div>
  );
};
