import React, { useEffect, useState } from 'react';
import { FolderOpen, Loader2, Save, Trash2, X } from 'lucide-react';
import type { AppAccent, AppKind, AppUpsertInput, AppWithStatus } from '@shared/types';
import { desktop } from '@/api/client';
import { ACCENT_GRADIENTS } from './AppLogo';

interface AppConfigModalProps {
  open: boolean;
  app: AppWithStatus | null; // null => Add Custom App
  onClose: () => void;
  onSave: (input: AppUpsertInput) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
}

const ACCENT_OPTIONS: Array<{ value: AppAccent; label: string }> = [
  { value: 'indigo', label: '靛蓝' },
  { value: 'emerald', label: '翡翠' },
  { value: 'amber', label: '琥珀' },
  { value: 'cyan', label: '青蓝' },
  { value: 'orange', label: '赤陶' },
  { value: 'violet', label: '紫晶' },
  { value: 'rose', label: '绯红' },
  { value: 'slate', label: '岩灰' },
];

export const AppConfigModal: React.FC<AppConfigModalProps> = ({
  open,
  app,
  onClose,
  onSave,
  onDelete,
}) => {
  const [name, setName] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [description, setDescription] = useState('');
  const [kind, setKind] = useState<AppKind>('desktop');
  const [accent, setAccent] = useState<AppAccent>('violet');
  const [executablePath, setExecutablePath] = useState('');
  const [workingDir, setWorkingDir] = useState('');
  const [launchArgsText, setLaunchArgsText] = useState('');
  const [launchArgsEnabled, setLaunchArgsEnabled] = useState(false);
  const [pluginDir, setPluginDir] = useState('');
  const [processNamesText, setProcessNamesText] = useState('');
  const [installCommand, setInstallCommand] = useState('');
  const [downloadUrl, setDownloadUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (app) {
      setName(app.name);
      setSubtitle(app.subtitle || '');
      setDescription(app.description || '');
      setKind(app.kind || 'desktop');
      setAccent(app.accent || 'indigo');
      setExecutablePath(app.executablePath || '');
      setWorkingDir(app.workingDir || '');
      setLaunchArgsText((app.launchArgs || []).join(' '));
      setLaunchArgsEnabled(Boolean(app.launchArgsEnabled));
      setPluginDir(app.pluginDir || '');
      setProcessNamesText((app.processNames || []).join(', '));
      setInstallCommand(app.installCommand || '');
      setDownloadUrl(app.downloadUrl || '');
    } else {
      setName('');
      setSubtitle('');
      setDescription('');
      setKind('desktop');
      setAccent('violet');
      setExecutablePath('');
      setWorkingDir('');
      setLaunchArgsText('');
      setLaunchArgsEnabled(false);
      setPluginDir('');
      setProcessNamesText('');
      setInstallCommand('');
      setDownloadUrl('');
    }
  }, [open, app]);

  if (!open) return null;

  const isElectron = desktop.isElectron();

  const handleBrowseExe = async () => {
    const picked = await desktop.selectFile('选择软件可执行文件 (.exe / .cmd / .lnk)');
    if (picked) setExecutablePath(picked);
  };

  const handleBrowsePluginDir = async () => {
    const picked = await desktop.selectDirectory('选择插件目录');
    if (picked) setPluginDir(picked);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('请填写软件名称');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const launchArgs = launchArgsText
        .split(/\s+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const processNames = processNamesText
        .split(/[,，\s]+/)
        .map((s) => s.trim())
        .filter(Boolean);

      await onSave({
        ...(app ? { id: app.id } : {}),
        name: name.trim(),
        subtitle: subtitle.trim() || undefined,
        description: description.trim() || undefined,
        kind,
        accent,
        executablePath: executablePath.trim(),
        workingDir: workingDir.trim() || undefined,
        launchArgs,
        launchArgsEnabled,
        pluginDir: pluginDir.trim() || undefined,
        processNames: processNames.length > 0 ? processNames : undefined,
        supportsPlugins: true,
        installCommand: installCommand.trim() || undefined,
        downloadUrl: downloadUrl.trim() || undefined,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存失败');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!app || app.builtin || !onDelete) return;
    setSaving(true);
    setError(null);
    try {
      await onDelete(app.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除失败');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="modal-header">
          <h2>{app ? `配置软件 · ${app.name}` : '添加自定义 AI 软件'}</h2>
          <button type="button" className="btn btn-ghost btn-xs" onClick={onClose} aria-label="关闭">
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', minHeight: 0 }}>
          <div className="modal-body">
            {error ? (
              <div className="conflict-banner error" style={{ padding: '9px 12px' }}>
                <span style={{ fontSize: 12.5, color: 'var(--danger)', fontWeight: 600 }}>{error}</span>
              </div>
            ) : null}

            <div className="form-grid">
              <div className="form-field">
                <label className="form-label">软件名称 *</label>
                <input
                  className="input"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="例如：Cursor / Trae / Claude Desktop"
                  required
                />
              </div>

              <div className="form-field">
                <label className="form-label">应用类型</label>
                <select
                  className="select"
                  value={kind}
                  onChange={(e) => setKind(e.target.value as AppKind)}
                >
                  <option value="desktop">桌面客户端 (Desktop GUI)</option>
                  <option value="cli">命令行工具 (CLI 终端)</option>
                </select>
              </div>

              <div className="form-field full">
                <label className="form-label">副标题 / 简介</label>
                <input
                  className="input"
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  placeholder="一句话描述这个 AI 工具的用途"
                />
              </div>

              <div className="form-field full">
                <label className="form-label">
                  <span>可执行文件路径 (.exe / .cmd / .lnk)</span>
                  <span style={{ fontSize: 11, fontWeight: 400, color: 'var(--text-muted)' }}>
                    留空将显示为未安装
                  </span>
                </label>
                <div className="input-with-btn">
                  <input
                    className="input mono"
                    value={executablePath}
                    onChange={(e) => setExecutablePath(e.target.value)}
                    placeholder="C:\Users\...\App.exe 或 %APPDATA%\npm\claude.cmd"
                  />
                  {isElectron ? (
                    <button type="button" className="btn btn-sm" onClick={handleBrowseExe}>
                      <FolderOpen size={14} />
                      <span>浏览</span>
                    </button>
                  ) : null}
                </div>
              </div>

              <div className="form-field full">
                <label className="form-label">插件管理目录</label>
                <div className="input-with-btn">
                  <input
                    className="input mono"
                    value={pluginDir}
                    onChange={(e) => setPluginDir(e.target.value)}
                    placeholder="留空将使用 AIHub 托管插件目录"
                  />
                  {isElectron ? (
                    <button type="button" className="btn btn-sm" onClick={handleBrowsePluginDir}>
                      <FolderOpen size={14} />
                      <span>浏览</span>
                    </button>
                  ) : null}
                </div>
              </div>

              <div className="form-field full">
                <label className="form-label">
                  <span>启动附加参数（空格分隔）</span>
                  <label className="switch-wrap" style={{ fontSize: 11.5 }}>
                    <button
                      type="button"
                      className={`switch-track ${launchArgsEnabled ? 'on' : ''}`}
                      onClick={() => setLaunchArgsEnabled((v) => !v)}
                    >
                      <span className="switch-thumb" />
                    </button>
                    <span>{launchArgsEnabled ? '已启用' : '未启用'}</span>
                  </label>
                </label>
                <input
                  className="input mono"
                  value={launchArgsText}
                  onChange={(e) => setLaunchArgsText(e.target.value)}
                  placeholder="例如：--remote-debugging-port=0"
                />
              </div>

              <div className="form-field">
                <label className="form-label">检测进程名（逗号分隔）</label>
                <input
                  className="input mono"
                  value={processNamesText}
                  onChange={(e) => setProcessNamesText(e.target.value)}
                  placeholder="例如：Cursor, Cursor.exe"
                />
              </div>

              <div className="form-field">
                <label className="form-label">官方下载页 URL</label>
                <input
                  className="input"
                  value={downloadUrl}
                  onChange={(e) => setDownloadUrl(e.target.value)}
                  placeholder="https://..."
                />
              </div>

              <div className="form-field full">
                <label className="form-label">一键安装命令（可选，适用于 CLI）</label>
                <input
                  className="input mono"
                  value={installCommand}
                  onChange={(e) => setInstallCommand(e.target.value)}
                  placeholder="例如：npm install -g @anthropic-ai/claude-code"
                />
              </div>

              <div className="form-field full">
                <label className="form-label">图标主题色</label>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {ACCENT_OPTIONS.map((opt) => {
                    const [c1, c2] = ACCENT_GRADIENTS[opt.value];
                    const active = accent === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setAccent(opt.value)}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 6,
                          padding: '5px 10px',
                          borderRadius: 9,
                          border: active
                            ? '2px solid var(--primary)'
                            : '1px solid var(--border-subtle)',
                          background: active ? 'var(--primary-soft)' : 'var(--bg-surface-soft)',
                          fontSize: 12,
                          fontWeight: 600,
                        }}
                      >
                        <span
                          style={{
                            width: 12,
                            height: 12,
                            borderRadius: 99,
                            background: `linear-gradient(135deg, ${c1}, ${c2})`,
                          }}
                        />
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          <div className="modal-footer" style={{ justifyContent: 'space-between' }}>
            <div>
              {app && !app.builtin && onDelete ? (
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={handleDelete}
                  disabled={saving}
                >
                  <Trash2 size={14} />
                  <span>移除该自定义软件</span>
                </button>
              ) : null}
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="btn btn-sm" onClick={onClose} disabled={saving}>
                取消
              </button>
              <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
                {saving ? <Loader2 size={14} className="spin" /> : <Save size={14} />}
                <span>{app ? '保存配置' : '添加软件'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
