import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  Brain,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Loader2,
  Send,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';
import type {
  AiChatMessage,
  AiConfirmResponse,
  AiPendingAction,
  AiToolCallRecord,
  AppSettings,
} from '@shared/types';
import { api } from '@/api/client';

interface AiManagerPageProps {
  settings: AppSettings;
  onUpdateAutoApprove: (autoApprove: boolean) => Promise<void>;
  onGoSettings: () => void;
  onMutated: () => void;
  onNotify: (level: 'success' | 'error' | 'warning' | 'info', title: string, detail?: string) => void;
}

const QUICK_PROMPTS = [
  '查看 5 款 AI 软件当前运行与安装状态',
  '检查 Antigravity 已装插件和冲突情况',
  '搜索 GitHub 上热门的 Antigravity 插件',
  '检查 Claude Code CLI 状态并给出安装建议',
  '帮我重启 WorkBuddy',
];

const TOOL_NAME_LABELS: Record<string, string> = {
  list_apps: '查询软件列表与进程状态',
  list_plugins: '查询已安装插件',
  check_plugin_conflicts: '检测插件冲突',
  list_curated_catalog: '浏览内置精选插件库',
  search_github_plugins: '搜索 GitHub 插件仓库',
  inspect_github_repo: '解析 GitHub 仓库详情',
  launch_app: '启动 AI 软件',
  restart_app: '重启 AI 软件',
  stop_app: '停止 AI 软件',
  install_app: '安装 AI 软件 / CLI',
  install_github_plugin: '下载部署 GitHub 插件',
  update_plugin: '更新本地插件',
  uninstall_plugin: '卸载本地插件',
};

const RISK_META: Record<AiPendingAction['riskLevel'], { label: string; cls: string }> = {
  low: { label: '低风险', cls: 'primary' },
  medium: { label: '需确认', cls: 'warning' },
  high: { label: '高风险操作', cls: 'danger' },
};

const ToolCallCard: React.FC<{ call: AiToolCallRecord }> = ({ call }) => {
  const [expanded, setExpanded] = useState(false);

  const statusBadge = () => {
    switch (call.status) {
      case 'executed':
      case 'approved':
        return (
          <span className="badge success" style={{ fontSize: 10.5 }}>
            <CheckCircle2 size={11} />
            已执行
          </span>
        );
      case 'pending':
        return (
          <span className="badge warning" style={{ fontSize: 10.5 }}>
            <AlertTriangle size={11} />
            待你确认
          </span>
        );
      case 'rejected':
        return (
          <span className="badge" style={{ fontSize: 10.5 }}>
            已取消
          </span>
        );
      default:
        return (
          <span className="badge danger" style={{ fontSize: 10.5 }}>
            <XCircle size={11} />
            执行失败
          </span>
        );
    }
  };

  return (
    <div className="tool-call-card">
      <button type="button" className="tool-call-head" onClick={() => setExpanded((v) => !v)}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
          {expanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
          <Wrench size={13} style={{ color: 'var(--primary)', flexShrink: 0 }} />
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {TOOL_NAME_LABELS[call.name] || call.name}
          </span>
          <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 400 }}>
            {call.name}
          </span>
        </span>
        {statusBadge()}
      </button>

      {call.summary && !expanded ? (
        <div
          style={{
            padding: '6px 11px',
            borderTop: '1px solid var(--border-subtle)',
            fontSize: 11.5,
            color: 'var(--text-secondary)',
          }}
        >
          {call.summary}
        </div>
      ) : null}

      {expanded ? (
        <div className="tool-call-body">
          <div style={{ marginBottom: 6, color: 'var(--text-muted)' }}>参数：</div>
          {JSON.stringify(call.arguments ?? {}, null, 2)}
          {call.result !== undefined ? (
            <>
              <div style={{ margin: '8px 0 4px', color: 'var(--text-muted)' }}>返回结果：</div>
              {typeof call.result === 'string'
                ? call.result
                : JSON.stringify(call.result, null, 2)}
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
};

export const AiManagerPage: React.FC<AiManagerPageProps> = ({
  settings,
  onUpdateAutoApprove,
  onGoSettings,
  onMutated,
  onNotify,
}) => {
  const [messages, setMessages] = useState<AiChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [sending, setSending] = useState(false);
  const [actionStates, setActionStates] = useState<
    Record<string, { status: 'submitting' | 'done'; response?: AiConfirmResponse }>
  >({});
  const [expandedReasoning, setExpandedReasoning] = useState<Record<string, boolean>>({});
  const feedRef = useRef<HTMLDivElement | null>(null);

  const hasApiKey = Boolean(settings.ai.apiKey && settings.ai.apiKey.trim().length > 0);
  const autoApprove = settings.ai.autoApprove;

  useEffect(() => {
    if (feedRef.current) {
      feedRef.current.scrollTop = feedRef.current.scrollHeight;
    }
  }, [messages, sending, actionStates]);

  const sendMessage = async (rawContent?: string) => {
    const text = (rawContent ?? inputText).trim();
    if (!text || sending) return;

    const userMsg: AiChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: text,
      timestamp: new Date().toISOString(),
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    if (rawContent === undefined) setInputText('');
    setSending(true);

    try {
      const payloadMessages = nextHistory.map((m) => ({
        role: m.role,
        content: m.content,
      }));
      const res = await api.chatWithAi({
        messages: payloadMessages,
        autoApprove,
      });

      const assistantMsg: AiChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: res.reply || res.error || '未能获取回复。',
        reasoningContent: res.reasoningContent,
        toolCalls: res.toolCalls || [],
        pendingActions: res.pendingActions || [],
        timestamp: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, assistantMsg]);

      if (!res.ok && res.error) {
        onNotify('warning', 'AI 管家返回提示', res.error);
      }

      // If autoApprove executed any mutating tool, refresh app/plugin states
      if (autoApprove && (res.toolCalls || []).some((t) => t.status === 'executed')) {
        onMutated();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '请求 AI 管家失败';
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          content: `调用失败：${msg}`,
          timestamp: new Date().toISOString(),
        },
      ]);
      onNotify('error', 'AI 对话请求出错', msg);
    } finally {
      setSending(false);
    }
  };

  const handleConfirmAction = async (action: AiPendingAction, approved: boolean) => {
    setActionStates((prev) => ({ ...prev, [action.actionId]: { status: 'submitting' } }));
    try {
      const res = await api.confirmAiAction({ actionId: action.actionId, approved });
      setActionStates((prev) => ({
        ...prev,
        [action.actionId]: { status: 'done', response: res },
      }));
      if (approved) {
        if (res.ok) {
          onNotify('success', `已执行：${action.title}`, res.message);
          onMutated();
        } else {
          onNotify('warning', `执行未完成：${action.title}`, res.message);
        }
      } else {
        onNotify('info', `已取消操作：${action.title}`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '确认操作失败';
      setActionStates((prev) => ({
        ...prev,
        [action.actionId]: {
          status: 'done',
          response: { ok: false, actionId: action.actionId, approved, message: msg },
        },
      }));
      onNotify('error', '执行确认操作出错', msg);
    }
  };

  return (
    <div className="ai-workspace">
      {/* Top Status Strip */}
      <div className="ai-status-strip">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontWeight: 700, fontSize: 15 }}>
            <Bot size={18} style={{ color: 'var(--primary)' }} />
            <span>AI 智能管家</span>
          </div>

          <span className="badge primary mono">{settings.ai.model}</span>

          {hasApiKey ? (
            <span className="badge success">
              <CheckCircle2 size={12} />
              接口已配置
            </span>
          ) : (
            <button
              type="button"
              className="badge warning"
              onClick={onGoSettings}
              style={{ cursor: 'pointer' }}
            >
              <AlertTriangle size={12} />
              <span>尚未配置 API Key · 点击前往设置</span>
            </button>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <label
            className="switch-wrap"
            title={
              autoApprove
                ? '全自动执行：AI 可直接调用重启、安装、卸载等变更操作'
                : '安全确认模式：AI 变更操作前会弹出卡片请你确认'
            }
          >
            {autoApprove ? (
              <ShieldAlert size={15} style={{ color: 'var(--warning)' }} />
            ) : (
              <ShieldCheck size={15} style={{ color: 'var(--success)' }} />
            )}
            <span>{autoApprove ? '全自动执行' : '操作需我确认'}</span>
            <button
              type="button"
              className={`switch-track ${autoApprove ? 'on' : ''}`}
              onClick={() => onUpdateAutoApprove(!autoApprove)}
              aria-label="切换操作确认模式"
            >
              <span className="switch-thumb" />
            </button>
          </label>

          {messages.length > 0 ? (
            <button
              type="button"
              className="btn btn-xs"
              onClick={() => {
                setMessages([]);
                setActionStates({});
              }}
              disabled={sending}
            >
              <Trash2 size={12} />
              <span>清空对话</span>
            </button>
          ) : null}

          <button type="button" className="btn btn-xs" onClick={onGoSettings} title="配置 DeepSeek 接口">
            <Settings size={12} />
            <span>接口设置</span>
          </button>
        </div>
      </div>

      {/* Chat Messages Canvas */}
      <div className="ai-messages-box" ref={feedRef}>
        {messages.length === 0 ? (
          <div className="ai-empty-state">
            <div
              style={{
                width: 54,
                height: 54,
                borderRadius: 16,
                background: 'var(--primary-gradient)',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: 'var(--primary-shadow)',
              }}
            >
              <Sparkles size={26} />
            </div>
            <h2 style={{ margin: 0, fontSize: 18 }}>我是 AIHub 智能管家</h2>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)', maxWidth: 500 }}>
              我可以帮你实时查询 Antigravity、ChatGPT、WorkBuddy、Qoder、Claude Code 的状态，排查插件冲突，
              搜索 GitHub 热门扩展并按你的确认一键部署。
            </p>
            {!hasApiKey ? (
              <button type="button" className="btn btn-primary btn-sm" onClick={onGoSettings}>
                <Settings size={14} />
                <span>先去填入 DeepSeek API Key</span>
              </button>
            ) : null}

            <div className="ai-prompt-chips">
              {QUICK_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  className="ai-prompt-chip"
                  onClick={() => sendMessage(prompt)}
                  disabled={sending}
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg, idx) => {
            const msgKey = msg.id || String(idx);
            const isUser = msg.role === 'user';
            const reasoningOpen = Boolean(expandedReasoning[msgKey]);

            return (
              <div key={msgKey} className={`chat-row ${isUser ? 'user' : 'assistant'}`}>
                <div className={`chat-avatar ${isUser ? 'user' : 'assistant'}`}>
                  {isUser ? '我' : <Bot size={16} />}
                </div>

                <div className="chat-bubble-col">
                  {/* Optional Reasoning Trace for deepseek-reasoner */}
                  {!isUser && msg.reasoningContent ? (
                    <div className="reasoning-box">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedReasoning((prev) => ({ ...prev, [msgKey]: !prev[msgKey] }))
                        }
                        style={{
                          border: 'none',
                          background: 'transparent',
                          padding: 0,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 5,
                          fontWeight: 600,
                          fontSize: 12,
                          color: 'var(--text-secondary)',
                        }}
                      >
                        <Brain size={13} />
                        <span>深度思考过程</span>
                        {reasoningOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                      </button>
                      {reasoningOpen ? (
                        <div style={{ marginTop: 6, whiteSpace: 'pre-wrap' }}>{msg.reasoningContent}</div>
                      ) : null}
                    </div>
                  ) : null}

                  {/* Tool Call Cards */}
                  {!isUser && msg.toolCalls && msg.toolCalls.length > 0 ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {msg.toolCalls.map((call) => (
                        <ToolCallCard key={call.id} call={call} />
                      ))}
                    </div>
                  ) : null}

                  {/* Message Content */}
                  <div className="chat-bubble selectable">{msg.content}</div>

                  {/* Pending Action Confirmation Cards */}
                  {!isUser && msg.pendingActions && msg.pendingActions.length > 0 ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {msg.pendingActions.map((act) => {
                        const state = actionStates[act.actionId];
                        const risk = RISK_META[act.riskLevel] || RISK_META.medium;
                        return (
                          <div
                            key={act.actionId}
                            className={`pending-action-card ${act.riskLevel === 'high' ? 'high' : ''}`}
                          >
                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: 8,
                              }}
                            >
                              <strong style={{ fontSize: 13.5, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                                <ShieldAlert size={15} style={{ color: 'var(--warning)' }} />
                                <span>{act.title}</span>
                              </strong>
                              <span className={`badge ${risk.cls}`}>{risk.label}</span>
                            </div>

                            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                              {act.description}
                            </div>

                            <div
                              className="mono"
                              style={{
                                fontSize: 11.5,
                                padding: '6px 9px',
                                borderRadius: 8,
                                background: 'var(--bg-surface-soft)',
                                border: '1px solid var(--border-subtle)',
                                overflowX: 'auto',
                              }}
                            >
                              {act.toolName}({JSON.stringify(act.arguments)})
                            </div>

                            {state?.status === 'done' && state.response ? (
                              <div
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: 6,
                                  fontSize: 12.5,
                                  fontWeight: 600,
                                  color: !state.response.approved
                                    ? 'var(--text-muted)'
                                    : state.response.ok
                                      ? 'var(--success)'
                                      : 'var(--danger)',
                                }}
                              >
                                {state.response.approved ? (
                                  state.response.ok ? (
                                    <CheckCircle2 size={15} />
                                  ) : (
                                    <XCircle size={15} />
                                  )
                                ) : (
                                  <X size={15} />
                                )}
                                <span>{state.response.message}</span>
                              </div>
                            ) : (
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <button
                                  type="button"
                                  className="btn btn-primary btn-sm"
                                  disabled={state?.status === 'submitting'}
                                  onClick={() => handleConfirmAction(act, true)}
                                >
                                  {state?.status === 'submitting' ? (
                                    <Loader2 size={13} className="spin" />
                                  ) : (
                                    <Check size={14} />
                                  )}
                                  <span>确认执行</span>
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-sm"
                                  disabled={state?.status === 'submitting'}
                                  onClick={() => handleConfirmAction(act, false)}
                                >
                                  <X size={14} />
                                  <span>取消</span>
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ) : null}
                </div>
              </div>
            );
          })
        )}

        {sending ? (
          <div className="chat-row assistant">
            <div className="chat-avatar assistant">
              <Bot size={16} />
            </div>
            <div className="chat-bubble" style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <Loader2 size={15} className="spin" style={{ color: 'var(--primary)' }} />
              <span>AI 管家正在思考并调用工具...</span>
            </div>
          </div>
        ) : null}
      </div>

      {/* Bottom Message Composer */}
      <div className="ai-composer">
        <textarea
          rows={1}
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          placeholder="向 AI 管家下达指令，例如「查看所有 AI 软件状态」或「帮我搜索并安装 agy-lens」（Enter 发送，Shift+Enter 换行）"
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              sendMessage();
            }
          }}
        />
        <button
          type="button"
          className="btn btn-primary btn-sm"
          disabled={sending || !inputText.trim()}
          onClick={() => sendMessage()}
        >
          {sending ? <Loader2 size={14} className="spin" /> : <Send size={14} />}
          <span>发送</span>
        </button>
      </div>
    </div>
  );
};
