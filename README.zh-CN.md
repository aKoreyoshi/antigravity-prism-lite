<div align="center">

<img src="assets/logo.svg" width="96" height="96" alt="antigravity-prism-lite logo" />

# antigravity-prism-lite

**为 Google Antigravity 2.0 桌面端打造的轻量、模块化、100% 本地可逆 UI 美化套件与个人配额监控插件**

[English](./README.md) · **简体中文（当前）**

精选 4 套暗/亮原创主题 · 点击处径向 `View Transition` 丝滑切肤 · 官方亮/暗双向联动 · 独立自定义壁纸工作室 · 空态 `0/1` 光标波纹与双态炫彩边框 · 双引擎个人配额监控 · 关闭即 `0 B` 卸载

[精选主题](#-01--精选原创主题与径向丝滑切肤) · [独立壁纸](#-02--独立自定义壁纸工作室) · [交互与对话体验](#-03--空态微交互与无边界对话流) · [Prism Dock 与配额](#-04--右侧-prism-dock-与双引擎配额监控) · [安全与合规](#-05--安全隐私与合规边界) · [快速安装](#-06--快速安装与使用) · [更新日志](./CHANGELOG.md)

<p>
  <a href="https://github.com/aKoreyoshi/antigravity-prism-lite/releases"><img src="https://img.shields.io/badge/Release-v2.2.0-3b82f6?style=flat-square" alt="Release v2.2.0" /></a>
  <img src="https://img.shields.io/badge/Node.js-%3E%3D22.0-16a34a?style=flat-square" alt="Node.js >= 22" />
  <img src="https://img.shields.io/badge/Runtime%20Deps-0-0f172a?style=flat-square" alt="零外部运行时依赖" />
  <img src="https://img.shields.io/badge/Platform-Windows%20%7C%20macOS%20%7C%20Linux-1e293b?style=flat-square" alt="Platform" />
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-7c3aed?style=flat-square" alt="MIT License" /></a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/hero-dark.webp" />
  <source media="(prefers-color-scheme: light)" srcset="docs/media/hero-light.webp" />
  <img src="docs/media/hero-dark.webp" width="100%" alt="antigravity-prism-lite v2.2.0 视觉总览" />
</picture>

<sub>以上预览图均基于本仓库真实主题令牌与界面架构在离线舞台渲染生成；展示中的所有工作区、历史会话与配额数据均为虚构示例，不含任何真实个人隐私。</sub>

</div>

> **独立社区开源声明**
>
> `antigravity-prism-lite` 是基于 **MIT 协议** 开源的社区第三方美化插件，与 **Google LLC 无任何官方隶属或背书关系**。本项目绝不修改官方 `app.asar`、绝不触碰 OAuth 凭证或 Cookie、绝不 Hook/拦截网络请求，且保持**零外部 npm 运行时依赖**。

---

## ✨ 01 · 精选原创主题与径向丝滑切肤

打破官方仅提供「基础浅色 / 深色」两种模式的限制，内置 **4 套精心调校的精选旗舰主题**（2 套暗色 + 2 套亮色，仓库 `src/themes/` 内另保留 5 套可扩展色板），兼顾长时间编码护眼体验与精致层次感。

<p align="center">
  <img src="docs/media/themes-gallery.webp" width="100%" alt="四套精选原创主题对比：黑曜深蓝、星釉深夜、晴空水晶、丁香薄荷" />
</p>

- **点击处径向 `View Transition` 切肤**：在 Prism Dock 点击切换主题时，以鼠标点击坐标为圆心平滑径向揭示新主题（自动兼容 CSS 平滑过渡兜底）。
- **官方亮/暗模式双向联动**：选择亮色或暗色插件主题时自动同步官方客户端原生极性；在 Antigravity 原生外观设置中切亮/暗色时，也会自动联动映射至 **晴空水晶（亮）** / **黑曜深蓝（暗）**，彻底消除控件反差错位。
- **一键无损还原**：随时在 Dock 底部点击「恢复默认」，无需重启即可 100% 回到官方原版外观。

<p align="center">
  <img src="docs/media/themes-switch.webp" width="100%" alt="Prism Dock 内实时径向扩散切换四套主题动图展示" />
</p>

| 精选主题 | 主题 ID | 极性与质感 | 核心色板 | 适用场景 |
| :--- | :--- | :--- | :--- | :--- |
| **黑曜深蓝**（Obsidian Night） | `obsidian-night` | 暗色 · 微磨砂 | `#0B0F19` · `#151D30` · `#60A5FA` | 深邃冷暗底色 + 冰蓝棱镜高光，夜间编码首选 |
| **星釉深夜**（Starlight Ceramic） | `ceramic-deep-night` | 暗色 · 陶瓷哑光 | `#10121B` · `#1A1E2E` · `#9B8AFB` | 静谧深靛陶瓷釉面 + 薰衣草微光，低眩光夜读 |
| **晴空水晶**（Daylight Crystal） | `daylight-crystal` | 亮色 · 通透玻璃 | `#F3F6FB` · `#FFFFFF` · `#3B6EF5` | 通透瓷白微冷底 + 清澈靛蓝强调色，白天干净利落 |
| **丁香薄荷**（Lilac Mint） | `ceramic-lilac-mint` | 亮色 · 陶瓷哑光 | `#F4F2F8` · `#FCFBFE` · `#7C5CE6` | 淡紫丁香陶瓷柔底 + 薄荷紫罗兰双色点缀，轻盈舒缓 |

---

## 🖼️ 02 · 独立自定义壁纸工作室

无需牺牲文字可读性，也不波及官方设置弹窗，为桌面端打造媲美原生质感的沉浸式壁纸体验。

<p align="center">
  <img src="docs/media/wallpaper-studio.webp" width="100%" alt="独立自定义壁纸工作室：原生深色与原生浅色双模式对比展示" />
</p>

- **主题与壁纸严格互斥 + 状态自动记忆**：开启壁纸会自动暂停 4 套插件主题并释放 **原生浅色 / 原生深色** 自由切换；关闭或清除壁纸时自动恢复回进入壁纸前正在使用的插件主题，并完整保留壁纸参数配置。
- **双向非线性渐隐 + 顶栏弧形透出**：
  - **中心对中心构图**：全窗模式下壁纸自适应横向偏移对齐右侧对话主区，主体画面不偏心。
  - **顶栏倒置椭圆弧形渐隐 + 底部 5 阶非线性羽化**：顶部正中向上拱起让位主视觉、两侧弧形压暗保护顶栏按钮可读性；底部平滑融回原生底色，确保输入框始终清晰。
  - **左侧会话栏 80% 原生磨砂羽化**：兼顾全窗沉浸透出与历史会话列表的清晰辨识度。
- **灵活参数与本地安全校验**：支持 `JPG / PNG / WebP / GIF / AVIF` 本地环回读取，内置敏感目录拦截与文件头魔数校验；提供 **全窗口 / 仅首页 / 仅右侧区**、**顶部 / 居中 / 底部锚点**、**底部渐隐 / 均匀遮罩**、渐隐覆盖高度、壁纸可见强度与背景模糊调节，以及自动拦截远端 `@import` / `url(http…)` 的安全本地自定义 CSS。*（动态视频壁纸当前标注为暂未实现，预留后续版本规划。）*

---

## ⚡ 03 · 空态微交互与无边界对话流

每一项交互视觉增强都遵循 **「静止 0 耗电、阅读零打扰」** 的克制设计原则。

<p align="center">
  <img src="docs/media/interactive-effects.webp" width="100%" alt="空态 0/1 二进制光标波纹、悬停光标追踪炫彩边框与回复生成中 360 度旋转边框动图展示" />
</p>

- **空态专属 `0 / 1` 二进制波纹字阵**：仅在新建空白对话首屏优雅呈现，采用 Canvas `evenodd` 反向圆角裁切精准避开欢迎看板与输入框内部，鼠标停下自动停帧（`0%` 闲置 CPU）。
- **双态空心炫彩棱镜边框**：
  - **悬停聚光**：鼠标悬停输入框时，随光标横坐标 `--prism-cx` 精准点亮对应区域的 2px 棱镜光带。
  - **生成流光**：提交回复生成期间自动点亮整圈 `360°` 顺时针旋转炫彩边框，输出结束自动柔和熄灭。
- **新建空白页居中数据看板**：提供 `概览 / 模型 / 模型配额` × `全部 / 30天 / 7天` 紧凑面板，包含 6 宫格只读统计、主题联动 26 周活跃热力图、实时双窗口配额视图，以及 **8 档动态进阶书名换算**（从《小王子》《瓦尔登湖》《三体》一路进阶至《永乐大典》《四库全书》与维基百科全库）。
- **无边界对话流与顺手效率细节**：
  - **上下双向真 Alpha `mask-image` 渐隐**：彻底消除对话记录与输入框之间的横向色差断层。
  - **跨客户端重启输入框草稿记忆**：按会话本地隔离保存未发送草稿（`ComposerDraftStore`，权限 `0600`），重开客户端后无感恢复，发送或清空后自动擦除。
  - **安静的代码与阅读体验**：柔和 Diff 翡翠左侧条、超 14 行长代码块吸顶折叠、流式输出防抢焦点、侧栏会话无损拖拽排序。

---

## 🎛️ 04 · 右侧 Prism Dock 与双引擎配额监控

点击 Antigravity 右上角标题栏的 **悬浮晶棱图标**，或直接按下 **`Alt + Shift + P`**，即可唤起 Shadow DOM 样式隔离的 **Prism Dock**（支持浮层 / 钉住两种布局）。

<p align="center">
  <img src="docs/media/prism-dock-showcase.webp" width="100%" alt="Prism Dock v2 三联面板展示：主题与外观、独立壁纸、双引擎配额与按需通道" />
</p>

### 用户自选双引擎个人配额监控（纯本机只读 · 60 秒冷却护栏）

| 引擎方案 | 实现机制 | 响应速度 | 环境要求 |
| :--- | :--- | :--- | :--- |
| **`Renderer-Proxy`（默认）** | 在当前已连接的宿主渲染页内只读获取个人配额与重置时间（零 Token 嗅探、零外部直连） | 毫秒级 | 开箱即用，无需安装任何 CLI |
| **官方 `agy` CLI** | 异步调用未修改的官方 `agy usage --json` 二进制 | 冷启动约 9 秒（闲置 `0 MB`） | 可选安装官方 `agy` CLI（`v1.5.22+`） |

- **底栏内联棱镜微胶囊**：自然嵌入原生输入框底栏（`✦ [环形进度] 8% 42.8K · 额度 84% · ↻ 42m`），精确统计 `input + cache_read + output` 对齐官方 512K 上下文口径，本地每秒倒计时零请求开销，对 100% 满额未消耗的 5h 窗口精准展示「未计时 / 满额」，悬停或点击向上展开详情气泡。
- **6 种低频事件自动刷新 + 60 秒防刷护栏**：在启动、每轮对话结束（`Stop` 钩子）、重置倒计时归零校准、切回窗口、打开面板与活跃期 2 分钟兜底时自动同步，严格受 `QuotaForceRefreshGuard` 节流保护。
- **声明式按需通道（关闭即 `0 B` 卸载）**：底栏微胶囊、跨重启草稿记忆、干净对话流与柔和 Diff、长代码块吸顶折叠、流式防抢焦点、侧栏无损拖拽排序、空态首页看板、光标波纹矩阵均可逐项按需启停；另保留「桌宠」静态占位扩展槽位供后续共创。

---

## 🛡️ 05 · 安全、隐私与合规边界

项目内置 **7 道自动化安全与架构门禁**，每次执行 `npm test` 均自动校验：

| 安全门禁 | 核心保障 |
| :--- | :--- |
| **零外部运行时依赖** | 100% 基于 Node.js 22+ 原生内置模块（`node:*`、原生 `WebSocket`），杜绝第三方 npm 供应链风险。 |
| **零 `innerHTML` / `eval`** | 全部界面严格使用安全 DOM API + Shadow DOM 隔离构建，完全兼容 Trusted Types 与 CSP。 |
| **绝不触碰账号凭证** | 不读取、提取、缓存或转发任何 OAuth Token、登录 Cookie 或凭证库，不发起任何远端私有请求。 |
| **最小权限本机环回 CDP** | 仅允许连接 `127.0.0.1` / `localhost` 且采用严格方法白名单，永久封禁 `Network.*`、`Fetch.*`、`Debugger.*`、`DOM.*`。 |
| **绝不篡改 `app.asar`** | 不修改官方安装包核心文件、不破坏数字签名、不 Hook/拦截 `fetch` 或 `XHR`。 |
| **极速不阻塞生命周期钩子** | `hooks/signal.mjs` 仅耗时 `< 10ms` 写入轻量信号后立刻返回 `{}`，绝不拖慢对话。 |
| **100% 可逆无损卸载** | 禁用或卸载插件即可彻底清除所有注入样式，并自动还原所有被修补的 Windows 原版快捷方式。 |

---

## 🚀 06 · 快速安装与使用

### 环境要求
- **Google Antigravity 2.0 桌面端**（Windows 已深度实测并支持无感一键安装；支持 macOS / Linux）
- **Node.js `>= 22.0.0`**（无需执行 `npm install`）

### 1. 下载代码、自检并安装插件

```bash
git clone https://github.com/aKoreyoshi/antigravity-prism-lite.git
cd antigravity-prism-lite

# 运行全部 30 项单元测试与 7 道安全门禁自检
npm test

# 安装到 Antigravity 2.0 标准插件目录（~/.gemini/config/plugins/antigravity-prism-lite）
npm run install:plugin
```

### 2. 重启 Antigravity 激活视觉通道

- **Windows 用户（开箱无感启动）**：
  - 执行 `npm run install:plugin` 时会自动识别桌面（含 OneDrive / 自定义盘符重定向桌面）、开始菜单和任务栏中指向 `Antigravity.exe` 的原版快捷方式，原位无损追加 `--remote-debugging-port=0` 并记录账本。
  - **完全退出 Antigravity，再直接双击原本的桌面 / 开始菜单图标启动即可生效。**
  - 如遇官方版本更新覆盖快捷方式导致裸启动，后台 Sidecar 的 `RelaunchGuard` 会自动补回参数并询问是否一键平滑重启。
- **macOS / Linux 用户**：
  ```bash
  # macOS 启动示例
  open -a "Antigravity" --args --remote-debugging-port=0
  ```

### 3. 可选：安装官方 `agy` CLI（用于切换至引擎 B）

默认 `Renderer-Proxy` 引擎免装任何额外工具即可直接读取配额；如需切换为官方 `agy usage --json` 引擎，安装一次官方 CLI 即可：

```powershell
# Windows PowerShell
irm https://antigravity.google/cli/install.ps1 | iex
```

### 4. 卸载与无损还原

```bash
# 卸载插件并自动还原全部被修补的 Windows 原版快捷方式
npm run uninstall:plugin

# 如需同时清除本机配置文件、自定义 CSS 与输入框草稿缓存：
npm run uninstall:plugin -- --purge-data
```

---

## ❓ 07 · 常见问题与共同创作

<details>
<summary><strong>安装后没有看到右上角晶棱图标或皮肤未生效？</strong></summary>

请确认已**完全退出** Antigravity（含系统托盘残留进程），再从修补过的桌面 / 开始菜单快捷方式重新启动（或附带 `--remote-debugging-port=0`）。可重新运行 `npm run install:plugin` 查看实际修补的快捷方式路径。
</details>

<details>
<summary><strong>同时安装了其他换肤插件会冲突吗？</strong></summary>

多个视觉注入类插件（如 `obsidian-prism` 或其他主题插件）同时启用时会向同一窗口重复注入样式，可能导致闪烁或布局异常；建议在 Antigravity 插件管理中**仅启用一个**美化插件。
</details>

<details>
<summary><strong>本地配置、自定义 CSS 与输入框草稿存放在哪里？</strong></summary>

全部个人数据仅保存在本机 `~/.gemini/antigravity/plugin_data/antigravity-prism-lite/`（权限 `0600`），绝不上传任何远端服务器。
</details>

### 问题反馈与共同创作

如果在使用的过程中遇到任何 Bug、宿主升级兼容问题或有新主题 / 功能灵感，欢迎直接提交 **Issue** 或 **Pull Request**！提交代码前请确保全量自检通过：

```bash
npm test
```

所有贡献须共同遵守项目核心红线：零外部运行时依赖、零 `innerHTML` / `eval`、绝不触碰账号凭证、绝不修改 `app.asar`。

---

## 📄 许可证

本项目基于 [MIT License](./LICENSE) 开源。
