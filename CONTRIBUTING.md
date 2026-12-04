# 贡献指南 / Contributing to AIHub Launcher

感谢你关注并愿意参与 **AIHub Launcher** 的开源建设！无论是反馈 Bug、补充精选 AI 插件索引、优化视觉主题还是提交功能 PR，都非常欢迎。

## 开发环境要求

- **操作系统**：Windows 10 / 11（64 位）
- **Node.js**：v20+（推荐 v22+ / v24+）及配套 `npm`
- **Git**：用于拉取代码与测试 GitHub 插件安装/更新流程

## 本地开发流程

```powershell
# 1. 安装依赖
npm install

# 2. 启动本地后端服务（默认监听 http://127.0.0.1:18765）
npm run dev:server

# 3. 另开终端启动前端开发服务器（默认监听 http://127.0.0.1:5179，自动代理 /api）
npm run dev:web

# 4. 可选：以 Electron 桌面窗口运行（需先 npm run build，或设置 VITE_DEV_SERVER_URL）
npm run build
npm run dev:electron
```

## 目录分工

| 目录 / 文件 | 职责 |
| --- | --- |
| `electron/` | Electron 桌面外壳、自定义无边框标题栏与 IPC 桥接 |
| `server/` | 纯 Node.js 本地 HTTP 服务（`127.0.0.1`）、配置持久化与业务服务 |
| `server/services/` | 软件进程管理（`apps.mjs`）、GitHub 插件中心（`plugins.mjs`）、AI 管家（`aiAgent.mjs`） |
| `shared/types.ts` | 前后端与 Electron 共享的 TypeScript 类型契约 |
| `src/` | React + Vite 前端界面、页面与 4 套主题变量（`src/styles/themes.css`） |
| `scripts/` | 图标生成与构建辅助脚本 |

## 代码与安全规范

1. **严格本地监听**：后端 HTTP 服务必须仅绑定 `127.0.0.1`，严禁默认监听 `0.0.0.0` 或对外暴露未鉴权接口。
2. **绝不篡改宿主配置**：插件管理仅操作目标软件的插件目录（如 `~/.gemini/config/plugins`、`~/.claude/plugins` 或 `%APPDATA%\AIHub-Launcher\plugins`），**不得修改**宿主软件的核心配置文件（例如 `~/.gemini/config/config.json`）。
3. **无隐私与硬编码路径**：提交前请确认代码中不包含任何本机用户名、个人绝对路径（如个人盘符绝对路径或含用户名的目录）、API Key、Token 或未脱敏截图。
4. **保持类型同步**：修改 API 协议时请同步更新 `shared/types.ts`。
5. **尊重原创与开源许可**：请仅提交原创代码或与 MIT 许可证完全兼容的开源依赖；在精选插件目录中新增第三方仓库时，仅记录公开的 GitHub 仓库元数据与冲突分组，不要将第三方插件代码直接打包进本仓库。

## 提交 Pull Request 前的自检

请在提交 PR 前本地运行以下检查并确保全部通过：

```powershell
# TypeScript 类型检查（0 错误）
npm run typecheck

# 前端生产构建
npm run build

# 后端与 Electron 语法检查
node --check server/index.mjs
node --check server/store.mjs
node --check server/services/apps.mjs
node --check server/services/plugins.mjs
node --check server/services/aiAgent.mjs
node --check electron/main.cjs
node --check electron/preload.cjs
```

## 问题反馈（Issues）

提交 Bug 反馈时，请尽量附带：
- Windows 版本与 Node.js 版本（如源码运行）或 Portable `.exe` 版本号
- 复现步骤与预期行为
- 脱敏后的错误提示或活动日志（请先移除 API Key、GitHub Token 及本机用户名等敏感信息）

## 开源许可说明

向本仓库提交的所有代码、文档与资源贡献，默认同意按本项目的 [MIT License](LICENSE) 进行开源分发。
