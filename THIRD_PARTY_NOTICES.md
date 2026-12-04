# Third-Party Notices, Licenses & Attributions / 第三方许可与商标声明

**AIHub Launcher** is licensed under the [MIT License](LICENSE) (`Copyright (c) 2026 AIHub Launcher Contributors`).

This document records the open-source licenses of third-party software dependencies used by AIHub Launcher, along with trademark, visual-inspiration, and upstream plugin repository notices.

---

## 1. Direct Runtime Dependencies (Bundled in Frontend `dist/`)

| Package | Version Audited | License | Upstream / Author |
| --- | --- | --- | --- |
| `react` | `19.3.1` (`^19.1.0`) | MIT | Meta Platforms, Inc. — https://react.dev/ |
| `react-dom` | `19.3.1` (`^19.1.0`) | MIT | Meta Platforms, Inc. — https://react.dev/ |
| `lucide-react` | `0.511.0` (`^0.511.0`) | ISC (portions MIT / Feather Icons) | Lucide Contributors — https://lucide.dev/ |

**Transitive Runtime Dependency**
- `scheduler` (`0.28.0`) — MIT — Meta Platforms, Inc.

**Embedded Local Backend (`server/`)**
- Uses **zero** third-party npm runtime dependencies (built exclusively on Node.js built-in modules).

---

## 2. Desktop Application Shell (Packaged in Windows `.exe`)

| Package | Version Audited | License | Upstream / Notes |
| --- | --- | --- | --- |
| `electron` | `35.7.5` (`^35.2.0`) | MIT | OpenJS Foundation / Electron Contributors — https://www.electronjs.org/ |

Electron embeds **Chromium**, **Node.js**, and **V8**, which include components under BSD, MIT, Apache-2.0, and other permissive open-source licenses. Packaged Electron distributions automatically include Electron's `LICENSE` and `LICENSES.chromium.html` files alongside the executable.

---

## 3. Direct Build & Development Dependencies (Not Shipped as App Source)

| Package | Version Audited | License | Upstream / Author |
| --- | --- | --- | --- |
| `vite` | `6.4.6` (`^6.3.2`) | MIT | Evan You & Vite Contributors — https://vite.dev/ |
| `@vitejs/plugin-react` | `4.7.0` (`^4.4.1`) | MIT | Vite Contributors |
| `typescript` | `5.9.3` (`^5.8.3`) | Apache-2.0 | Microsoft Corporation — https://www.typescriptlang.org/ |
| `@types/react` | `19.3.3` (`^19.1.2`) | MIT | DefinitelyTyped Contributors |
| `@types/react-dom` | `19.3.0` (`^19.1.2`) | MIT | DefinitelyTyped Contributors |
| `electron-builder` | `26.18.0` (`^26.0.12`) | MIT | Electron Userland / Vladimir Krivosheev — https://www.electron.build/ |

### Full Transitive Dependency License Audit Summary
All **373** resolved packages across the full recursive `node_modules` tree (direct + transitive + nested dev tooling) were audited:
- **Permissive licenses only**: MIT, ISC, BSD-2-Clause, BSD-3-Clause, Apache-2.0, BlueOak-1.0.0, Python-2.0, 0BSD, CC0-1.0 / MIT dual, WTFPL / ISC (dev-only packaging helpers in `electron-builder`), and CC-BY-4.0 (dev-only `caniuse-lite` browser-support table used during CSS/JS build).
- **Zero** copyleft (GPL / LGPL / AGPL / SSPL) or proprietary packages exist in either runtime or dev dependencies. All dependencies are fully compatible with distributing **AIHub Launcher** under the **MIT License**.

---

## 4. Trademark, Inspiration & Attribution Notice / 商标与原创致谢声明

### UI Design Inspiration (Minecraft PCL2)
- AIHub Launcher's desktop launcher layout, navigation hierarchy, and card aesthetics draw visual inspiration from **Minecraft PCL2 (Plain Craft Launcher 2)**.
- **100% of AIHub Launcher's source code, stylesheets, React components, and application icons (`scripts/generate-icon.mjs`, `build/icon.png`, `build/icon.ico`) are original works.** No PCL2 source code, binaries, themes, or graphical assets are copied or included in this repository.
- 界面布局与交互理念受 Minecraft PCL2 启发，但本项目全部源码、样式与图标均为 100% 原创实现，不包含任何 PCL2 代码或素材资源。

### Third-Party Trademarks & Non-Affiliation
- All third-party product names, service names, and trademarks referenced in AIHub Launcher or its documentation belong to their respective owners, including but not limited to:
  - **ChatGPT** and **OpenAI** — trademarks of OpenAI, Inc.
  - **Google Antigravity** — product/trademark of Google LLC.
  - **WorkBuddy** — product/trademark of its respective owner.
  - **Qoder** / **Qoder CN** — product/trademark of its respective owner.
  - **Claude Code** and **Anthropic** — trademarks of Anthropic, PBC.
  - **DeepSeek** — trademark of DeepSeek AI.
  - **GitHub** — trademark of GitHub, Inc.
  - **Windows** — trademark of Microsoft Corporation.
- **AIHub Launcher is an independent community open-source tool** with no affiliation, endorsement, partnership, or sponsorship from any of the above companies or products.
- 上述提及的第三方软件与服务商标均归各自权利人所有；AIHub Launcher 为独立社区开源工具，与上述厂商无任何隶属或官方合作关系。

### Curated GitHub Plugin Links & Upstream Repositories
- AIHub Launcher's built-in curated market (`server/services/plugins.mjs`) lists public repository metadata and links to upstream open-source projects on GitHub (covering community plugins for Antigravity and Claude Code).
- **No third-party plugin code, scripts, or release archives are bundled into this repository or its compiled `.exe` packages.**
- Plugins are fetched directly from their upstream GitHub repositories by the user at runtime and remain subject to each upstream repository's respective open-source license and copyright notices.
- 精选插件市场仅收录公开 GitHub 仓库索引链接，**不打包任何第三方插件源码或发行包**；用户安装时均直接从上游 GitHub 仓库拉取，并遵循各插件自身的开源协议。
