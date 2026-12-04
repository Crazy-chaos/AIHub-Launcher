# 安全策略 / Security Policy

## 支持的版本

| 版本 | 是否提供安全更新 |
| --- | --- |
| `1.x` | 是（持续维护） |

## 安全架构与隐私边界

**AIHub Launcher** 在设计上坚持本地优先、最小权限与操作可确认原则：

1. **纯本地服务绑定**
   - 内置后端 HTTP 服务严格绑定于 `127.0.0.1`（默认端口 `18765`，可通过 `PORT` 环境变量覆盖），不向局域网或公网开放，且 CORS 仅允许 `localhost` / `127.0.0.1` 来源。
2. **Electron 隔离与协议限制**
   - 渲染进程启用 `contextIsolation: true` 且关闭 `nodeIntegration`，仅通过 `electron/preload.cjs` 暴露最小化窗口、文件选择与外链能力。
   - 外链跳转仅放行 `http://` 与 `https://` 协议。
3. **宿主配置零侵入**
   - 启动器自身配置与日志仅存储在 `%APPDATA%\AIHub-Launcher\config.json`，不会写入安装包 / `app.asar` 目录，也**绝不修改** Antigravity 等宿主软件的核心配置文件（如 `~/.gemini/config/config.json`）。
4. **本地密钥与零遥测**
   - DeepSeek / OpenAI 兼容 API Key 与可选 GitHub Personal Access Token 仅保存在用户本机 `%APPDATA%\AIHub-Launcher\config.json` 中，仅用于向用户配置的对应接口发起请求，无任何第三方遥测、埋点或云端同步。
   - **提示**：请勿将 `%APPDATA%\AIHub-Launcher\config.json` 分享给他人或提交至任何代码仓库。
5. **AI 管家变更二次确认**
   - AI 管家默认关闭自动执行（`autoApprove: false`）。只读巡检工具可直接返回实时状态，而启动/停止/重启/安装软件、安装/更新/卸载插件等变更类工具必须先生成风险确认卡片，经用户明确点击「确认执行」后才会运行。
6. **路径校验与文件锁保护**
   - 插件安装与卸载均对目录名执行严格的路径穿越校验，仅允许操作目标插件目录内的直接子目录；若目标文件正被运行中的进程占用，将安全中止并给出提示。
7. **第三方 GitHub 插件安全提醒**
   - 精选市场与 GitHub 搜索中展示的插件均为独立的第三方开源项目，由用户主动触发从 GitHub 下载。安装或手动执行插件仓库自带的脚本（例如 `install.ps1` / `setup.ps1`）前，请务必审查上游仓库源码与许可协议。

## 报告安全漏洞

如果你在 AIHub Launcher 中发现安全漏洞（例如命令注入、路径穿越、Electron 提权、本地 API 越权等），**请勿通过公开 Issue 直接披露细节**，以免影响其他用户。

请通过以下方式私密上报：
1. 在本项目的 GitHub 仓库页面点击 **Security → Advisories → Report a vulnerability**（GitHub Private Vulnerability Reporting）提交详细报告；
2. 报告中请尽量包含受影响版本、漏洞类型、最小复现步骤及潜在影响评估。

维护者将在收到报告后尽快确认并评估修复方案，并在修复发布后于 Release Notes 中致谢（如你希望署名）。
