# AIHub Launcher

**Windows 桌面端 AI 软件统一启动器、GitHub 插件中心与 DeepSeek AI 智能管家**

> A lightweight, Minecraft PCL2-inspired Windows desktop launcher, GitHub plugin hub, and DeepSeek-powered AI manager for local AI desktop & CLI tools (Antigravity, ChatGPT, WorkBuddy, Qoder, Claude Code, and custom apps).

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Platform: Windows x64](https://img.shields.io/badge/Platform-Windows%2010%2F11%20x64-0078D6.svg)](#快速开始)
[![Electron](https://img.shields.io/badge/Electron-35-47848F.svg)](#系统架构)
[![React + TypeScript](https://img.shields.io/badge/React%2019-TypeScript-61DAFB.svg)](#系统架构)

---

## 核心特性

### 1. 一站式 AI 软件启动台（内置 5 款主流 AI 工具 + 自定义扩展）
- **开箱自动检测**：自动识别本机已安装的 **Antigravity**、**ChatGPT Desktop**、**WorkBuddy**、**Qoder** 及 **Claude Code (CLI)**（支持 Windows 开始菜单 `.lnk` 快捷方式、Store 应用执行别名、标准安装目录与 `PATH` 探测）。
- **实时进程监控**：展示运行状态、PID、进程数、内存占用与已装插件数量，支持一键**启动 / 停止 / 重启 / 打开安装目录 / 打开插件目录**。
- **启动参数开关**：原生支持按需配置命令行启动参数（如 Antigravity 的 `--remote-debugging-port=0`）。
- **CLI 工具友好**：内置 **Claude Code** 专属支持——未安装时支持一键运行 `npm install -g @anthropic-ai/claude-code`，已安装时可在 Windows Terminal / PowerShell 中直接拉起交互会话。
- **自由扩展**：支持添加任意自定义桌面或 CLI AI 软件，自定义图标主题色、工作目录、启动参数与插件目录。

### 2. GitHub 插件市场（精选索引 + 实时检索 + 链接直装）
- **精选插件目录**：内置 **14 款** 社区精选插件条目（覆盖 Antigravity 与 Claude Code 生态），实时标注本地安装状态与版本。
- **GitHub 实时搜索与深度解析**：支持按关键词实时检索 GitHub 仓库，或直接粘贴任意 `owner/repo` / GitHub URL 解析仓库元数据、最新 Release、`plugin.json` 预览、是否包含安装脚本及潜在冲突预警。
- **双通道自动部署**：优先使用 `git clone` 部署以便后续一键 `git pull` 增量更新，在无 Git 或指定模式下自动回退至 GitHub Release / Zipball 解压。

### 3. 本地插件管理与冲突守卫
- **可视化清单**：集中浏览各 AI 软件的已安装插件，自动识别能力标签（`Sidecar` / `Skill` / `Hook` / `MCP` / `UI`）、目录体积与 Git 状态。
- **冲突自动检测**：自动识别已知互斥插件组合（例如 Antigravity 下同属 CDP 界面注入的 `agy-claude-studio` 与 `agy-powertools`），在顶栏与管理页发出明确预警与处理建议。
- **安全更新与卸载**：支持一键拉取更新与安全卸载；若插件文件正被运行中的进程占用，将安全拦截并提示而非破坏目录。

### 4. DeepSeek AI 智能管家（原生 Tool Calling）
- **13 项真实工具能力**：
  - **6 项只读巡检工具**：查看软件运行状态、列出本地插件、排查插件冲突、浏览精选目录、搜索 GitHub、深度解析仓库。
  - **7 项操作执行工具**：启动 / 停止 / 重启 / 安装软件，以及部署 / 更新 / 卸载 GitHub 插件。
- **安全确认护栏**：默认关闭自动放行（`autoApprove: false`），所有变更类操作先生成带风险等级的**确认卡片**，经用户点击「确认执行」后才会落地。
- **兼容多服务商**：默认预置 **DeepSeek**（`deepseek-chat` / `deepseek-reasoner`），同时支持任意 OpenAI 兼容接口（Base URL + Model + API Key）。

### 5. 4 套 PCL2 风格视觉主题
- 无边框自定义标题栏与左侧导航卡片布局，支持顶栏一键轮换或在「设置」中切换：
  - **晴空蓝 (`pcl-sky`)**：PCL2 经典清爽亮蓝
  - **暖纸白 (`warm-paper`)**：温润纸感赤陶浅色
  - **黑曜石 (`obsidian-dark`)**：深色玻璃态暗夜护眼
  - **森雾青 (`forest-mint`)**：柔和松青护眼视感

### 6. Windows 系统托盘后台常驻
- **关闭最小化至托盘**：默认开启（`closeToTray: true`），点击主窗口右上角 `×` 自动隐藏到任务栏右下角系统托盘后台保留，随时秒开不重复加载。
- **快捷托盘菜单**：单击/双击托盘图标立即恢复窗口；右键菜单支持一键快捷启动 **Antigravity / ChatGPT / WorkBuddy / Qoder** 或彻底退出程序。
- **随时可切换**：可在 **「设置 → 窗口与后台运行」** 中随时开关「关闭主窗口时最小化到系统托盘」，修改即时生效无需重启。

---

## 快速开始

### 方式一：直接运行便携版 `.exe`（推荐）
1. 前往本仓库的 [**Releases**](https://github.com/Crazy-chaos/AIHub-Launcher/releases) 页面，下载最新的 `AIHub-Launcher-<version>-Portable.exe`（Windows 10/11 64 位）。
2. 双击直接运行，**无需预先安装 Node.js**。
3. 首次启动会自动探测本机已安装的 AI 软件，并在 `%APPDATA%\AIHub-Launcher\config.json` 中保存你的个性化配置。

> 如需一键拉取 Git 仓库类插件并支持增量更新，建议本机已安装 [Git for Windows](https://git-scm.com/download/win)；未安装 Git 时也可自动通过 GitHub ZIP 包完成安装。

### 方式二：从源码运行（开发者）

**环境要求**：Windows 10/11（x64）、Node.js 20+、npm、Git。

```powershell
# 1. 克隆仓库
git clone https://github.com/Crazy-chaos/AIHub-Launcher.git
cd AIHub-Launcher

# 2. 安装依赖
npm install

# 3. 构建前端并启动 Electron 桌面端
npm run build
npm start
```

Windows 用户也可在安装好 Node.js 后直接双击仓库根目录的 `启动 AIHub Launcher.bat` 完成自动安装依赖、构建与启动。

**热更新开发模式**：
```powershell
# 终端 1：启动本地后端 HTTP 服务 (http://127.0.0.1:18765)
npm run dev:server

# 终端 2：启动 Vite 前端开发服务 (http://127.0.0.1:5179，自动代理 /api)
npm run dev:web

# 终端 3（可选）：以开发 URL 拉起 Electron 窗口
$env:VITE_DEV_SERVER_URL="http://127.0.0.1:5179"; npm run dev:electron
```

---

## DeepSeek AI 与 GitHub 配置

1. 打开 AIHub Launcher，进入顶部导航栏的 **「设置」** 页面。
2. **AI 管家接口配置**：
   - 服务商默认选择 **DeepSeek**，接口地址 `https://api.deepseek.com/v1`，推荐模型 `deepseek-chat`（或 `deepseek-reasoner`）。
   - 填入你在 [DeepSeek 开放平台](https://platform.deepseek.com/) 申请的 API Key，或切换为 **自定义 OpenAI 兼容服务商** 填写对应 Base URL 与模型名。
   - 点击 **「测试连接」** 验证延迟与模型可用性，确认无误后保存。
3. **GitHub Token（可选）**：
   - 留空即可正常浏览精选目录、搜索仓库与下载安装插件。
   - 若遇到 GitHub 匿名 API 速率限制（60 次/小时），可填入只读权限的 Personal Access Token 将限额提升至 5,000 次/小时。

---

## 系统架构

AIHub Launcher 采用轻量化的 **Electron 壳 + 嵌入式纯 Node.js 本地服务 + React 19 单页前端** 架构，后端零第三方 runtime 框架依赖：

```text
AIHub-Launcher/
├── electron/
│   ├── main.cjs              # Electron 主进程：单实例锁、无边框窗口、系统托盘、嵌入式服务启动与 IPC
│   └── preload.cjs           # 受控 ContextBridge 桥接（contextIsolation: true）
├── server/
│   ├── index.mjs             # 纯 Node.js 本地 HTTP 服务（仅绑定 127.0.0.1:18765）与静态托管
│   ├── store.mjs             # %APPDATA%\AIHub-Launcher\config.json 读写与 Windows 快捷方式发现
│   └── services/
│       ├── apps.mjs          # 进程探测、启动/停止/重启、CLI 终端拉起与一键安装
│       ├── plugins.mjs       # 本地插件扫描、冲突规则引擎、GitHub API 检索与部署/更新/卸载
│       └── aiAgent.mjs       # DeepSeek / OpenAI 兼容多轮 Tool Calling 与确认卡片状态机
├── shared/
│   └── types.ts              # 前后端与 Electron 共享的 TypeScript 类型契约
├── src/                      # React 19 + Vite 6 前端（5 大页面 + 4 套 CSS 变量主题）
├── scripts/
│   └── generate-icon.mjs     # 纯 Node.js 原创向量 SDF 图标生成器（输出 build/icon.png & .ico）
└── .github/workflows/
    └── build-release.yml     # GitHub Actions 自动类型检查、构建与 Windows .exe 发布流水线
```

---

## 安全与隐私设计

- **严格本地回环**：嵌入式后端仅监听 `127.0.0.1`（默认端口 `18765`，可通过环境变量 `PORT` 覆盖），不对局域网或公网开放。
- **绝不篡改宿主配置**：本工具**永不修改** Antigravity 的 `~/.gemini/config/config.json` 或其他宿主软件核心配置文件；所有启动器设置、自定义软件清单和活动日志均独立存放在 `%APPDATA%\AIHub-Launcher\config.json`。
- **零遥测与本地密钥**：不收集任何使用统计或崩溃遥测；API Key 与 GitHub Token 仅保存在你的本机配置中，仅发送至你主动配置的 API 端点。
- **变更操作二次确认**：AI 管家对软件启停、插件安装与删除等变更类工具默认启用人工审批；插件卸载自带路径穿越检查与进程文件锁检测。

更多细节请参阅 [SECURITY.md](SECURITY.md)。

---

## 自行构建 Windows `.exe`

```powershell
# 1. 安装全部依赖（含 electron 与 electron-builder）
npm install

# 2. 类型检查
npm run typecheck

# 3. 构建便携版单文件 .exe（输出到 release/AIHub-Launcher-1.0.0-Portable.exe）
npm run dist:portable

# 4. 或同时构建便携版 + NSIS 安装程序（Portable.exe & Setup.exe）
npm run dist
```

> `npm run dist:portable` 与 `npm run dist` 会自动依次执行 `npm run generate:icon`（生成原创图标）、`npm run build`（Vite 前端构建）与 `electron-builder` 打包。在本地无代码签名证书时，如需跳过签名探测可设置 `$env:CSC_IDENTITY_AUTO_DISCOVERY="false"`。

---

## 贡献与开源许可

- **开源协议**：本项目基于 [MIT License](LICENSE) 开源。
- **参与贡献**：欢迎提交 Issue 或 Pull Request，详见 [CONTRIBUTING.md](CONTRIBUTING.md)。
- **第三方声明与致谢**：
  - 界面交互与布局风格受 Minecraft PCL2 视觉理念启发，本项目所有源码、样式与图标均为 100% 原创实现，未包含任何 PCL2 代码或资源。
  - 文中涉及的 **ChatGPT / OpenAI**、**Google Antigravity**、**WorkBuddy**、**Qoder**、**Claude Code / Anthropic**、**DeepSeek** 等名称及商标均归其各自权利人所有；AIHub Launcher 为独立开源社区工具，与上述厂商无隶属或官方合作关系。
  - 精选市场中的插件均指向第三方上游开源仓库，由用户直接从 GitHub 获取并遵循各自仓库的开源许可。
  - 完整依赖许可清单与版权声明详见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
