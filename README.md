<div align="center">

<img src="assets/logo.svg" width="88" height="88" alt="antigravity-prism-lite logo" />

# antigravity-prism-lite

给 Google Antigravity 2.0 桌面端做的一套轻量换肤插件，顺带在界面里看一眼剩余配额和重置时间。

**简体中文** · [English](./README.en.md)

<p>
  <a href="https://github.com/aKoreyoshi/antigravity-prism-lite/releases"><img src="https://img.shields.io/badge/Release-v2.2.1-3b82f6?style=flat-square" alt="Release v2.2.1" /></a>
  <img src="https://img.shields.io/badge/Node.js-%3E%3D22.0-16a34a?style=flat-square" alt="Node.js >= 22" />
  <img src="https://img.shields.io/badge/Dependencies-0-0f172a?style=flat-square" alt="零外部运行时依赖" />
  <img src="https://img.shields.io/badge/Platform-Windows%20%7C%20macOS%20%7C%20Linux-1e293b?style=flat-square" alt="Platform" />
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-7c3aed?style=flat-square" alt="MIT License" /></a>
</p>

[主题与切换](#主题与切换) · [自定义壁纸](#自定义壁纸) · [空态看板与交互](#空态看板与交互) · [控制面板与配额](#控制面板与配额) · [安装与卸载](#安装与卸载) · [更新日志](./CHANGELOG.md)

<br />

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/hero-dark.webp" />
  <source media="(prefers-color-scheme: light)" srcset="docs/media/hero-light.webp" />
  <img src="docs/media/hero-dark.webp" width="100%" alt="antigravity-prism-lite 实际界面效果" />
</picture>

<sub>实机截图，仅隐去了左侧个人历史对话列表。</sub>

</div>

---

## 为什么做这个插件

Antigravity 官方自带的外观只有基础浅色和深色两档，平时写代码看久了有点单调；同时我又经常想顺手看一眼当前账号的 5 小时 / 周额度还剩多少、什么时候重置。市面上有些工具功能做得很全，但我自己只想留一个干净、轻一点、不折腾 `app.asar` 也不碰账号 Token 的小插件，用不惯随时能一键恢复原样。

于是就有了 `antigravity-prism-lite`：

- 纯 Node.js 22+ 编写，**零外部 npm 运行时依赖**；
- 不改安装包、不拦截网络请求、不读任何登录凭证；
- 每个小功能都能单独开关，关掉就不会往页面里注入代码（`0 B`）；
- 禁用或卸载后无损还原官方默认外观和快捷方式。

---

## 主题与切换

内置 4 套比较耐看的深/浅主题（仓库 `src/themes/` 里另外留了 5 套备选色板）：

<p align="center">
  <img src="docs/media/themes-gallery.webp" width="100%" alt="四套主题实拍对比：黑曜深蓝、星釉深夜、晴空水晶、丁香薄荷" />
</p>

| 主题名称 | ID | 风格 | 说明 |
| :--- | :--- | :--- | :--- |
| **黑曜深蓝** | `obsidian-night` | 暗色 · 微磨砂 | 冷暗底色配冰蓝高光，晚上写代码对比度舒服 |
| **星釉深夜** | `ceramic-deep-night` | 暗色 · 哑光陶瓷 | 偏柔和的深靛釉面 + 薰衣草点缀，眩光更低 |
| **晴空水晶** | `daylight-crystal` | 亮色 · 通透 | 偏冷的瓷白底色 + 靛蓝强调色，白天干净利落 |
| **丁香薄荷** | `ceramic-lilac-mint` | 亮色 · 哑光陶瓷 | 淡丁香柔底配紫罗兰和薄荷色，长时间看比较轻松 |

在右侧面板点击切肤时，会从点击位置做一圈平滑过渡，并自动把 Antigravity 客户端自身的浅/深色一起同步过来；反过来你在客户端原生设置里切浅/深色，插件也会自动跟着切到「晴空水晶」或「黑曜深蓝」。想用回原版，点一下「恢复默认」就行。

<p align="center">
  <img src="docs/media/themes-switch.webp" width="100%" alt="四套主题实时切换实拍" />
</p>

---

## 自定义壁纸

壁纸采用了**独立互斥模式**：打开壁纸会自动停用上面的 4 套插件主题，把客户端原生的「浅色 / 深色」切换交还给你；关掉或清除壁纸时，会自动恢复回你之前正在用的那套主题，壁纸路径和滑块设置也都会帮你记着。

<p align="center">
  <img src="docs/media/wallpaper-dark.webp" width="100%" alt="深色模式自定义壁纸与双向渐隐效果" />
</p>

<p align="center">
  <img src="docs/media/wallpaper-light.webp" width="100%" alt="浅色模式自定义壁纸与左侧磨砂效果" />
</p>

主要做了几处避免挡字的小细节：
- **底部渐隐 + 顶部弧形微遮罩**：画面主体对齐右侧主区域，底部平滑融回原生底色不挡输入框，顶部左右两侧压暗保护顶栏按钮，中间尽量让给画面。
- **左侧栏磨砂透出**：会话列表背景保留约 80% 原生底色加轻磨砂，既能透一点壁纸颜色，又不影响看清标题。
- **显示范围与参数可调**：支持全窗口 / 仅首页 / 仅右侧区、顶部 / 居中 / 底部构图锚点，以及「底部渐隐 / 均匀遮罩」两种融合方式；支持 `JPG / PNG / WebP / GIF / AVIF` 本地图片读取（附带敏感目录拦截和文件头校验），也支持写一点本地自定义 CSS（会拦截远端 `@import` 和外链 `url(...)`）。
- *说明：动态视频壁纸目前还没做，面板里有标注「暂未实现」，留给后续版本。*

---

## 空态看板与交互

日常对话界面尽量保持干净不打扰，视觉小细节主要放在新建空白对话和输入框上：

<p align="center">
  <img src="docs/media/interactive-effects.webp" width="100%" alt="空态背景、悬停边框与点击底栏胶囊实拍" />
</p>

- **底栏棱镜微胶囊**：直接嵌在输入框底栏里，顺手看当前上下文占用（512K 口径，按 `input + cache_read + output` 计算）、剩余额度和重置倒计时；点一下向上展开详情弹窗，可以查看各模型组周/5h 配额、手动刷新，或者快速开关常用项。
- **空态首页数据看板**：新建空白对话时居中展示，包含「概览 / 模型 / 模型配额」和「全部 / 30天 / 7天」切换，只读汇总本地对话记录的 6 项统计、26 周活跃热力图以及字数对应书本换算（从《小王子》一路往《三体》《永乐大典》《四库全书》进阶）；发消息或切到已有对话后自动收起。
- **克制的动态效果**：
  - 空态页背景带一层很淡的 `0/1` 鼠标波纹，鼠标不动时自动停帧不占 CPU，且精准避开看板和输入框内部；
  - 鼠标移到输入框边缘会跟着亮起一小段细彩色边框，模型正在回复时会绕边框转一圈，输出完自动熄灭。
- **顺手的实用小改动**：
  - **跨重启草稿记忆**：每个会话输入框里没发出去的字会自动存一份在本地，重启客户端重新点回来时自动还原，发送或清空后擦除；
  - 对话区上下平滑渐隐（去掉输入框上方那条生硬的色块断层）、柔和的 Diff 绿条、超 14 行长代码块吸顶折叠、流式输出防抢焦点、侧栏会话拖拽排序。

---

## 控制面板与配额

点 Antigravity 右上角标题栏的棱镜图标，或者按快捷键 **`Alt + Shift + P`** 就能呼出右侧 **Prism Dock**（可以浮层也可以钉住）：

<p align="center">
  <img src="docs/media/prism-dock-showcase.webp" width="100%" alt="Prism Dock 四联面板实拍：主题、壁纸、双引擎配额、按需功能通道" />
</p>

### 两种配额获取方式（可随时切换）

| 方式 | 原理 | 特点 |
| :--- | :--- | :--- |
| **`Renderer-Proxy`（默认）** | 在当前已打开的客户端页面内只读获取个人状态 | 开箱即用，不用装额外工具，响应很快 |
| **官方 `agy` CLI** | 异步调用未修改的官方命令 `agy usage --json` | 不依赖前端内部结构，需要自己先装官方 CLI（单次查询约 9 秒，闲置不占内存） |

两种方式都带 **60 秒冷却护栏**，不会高频刷接口；只在启动、对话结束、倒计时归零校准、切回窗口、打开面板以及活跃期每 2 分钟低频同步一次。对于 100% 满额还没开始消耗的 5h 窗口，会直接显示「未计时 / 满额待计」，避免误报倒计时。

另外面板里还留了一个「桌宠」空标签位，目前没有实现也不占资源，留着以后折腾或交给社区扩展。

---

## 安装与卸载

### 环境要求
- **Google Antigravity 2.0 桌面端**（Windows 实测最完整，支持自动修补原版快捷方式；macOS / Linux 也可用）
- **Node.js `>= 22.0.0`**（纯原生模块，不需要执行 `npm install`）

### 1. 下载并安装

```bash
git clone https://github.com/aKoreyoshi/antigravity-prism-lite.git
cd antigravity-prism-lite
npm run install:plugin
```

命令会把插件文件复制到 Antigravity 的标准插件目录 `~/.gemini/config/plugins/antigravity-prism-lite`。

### 2. 重启 Antigravity 生效

- **Windows**：
  - 安装脚本会自动查找桌面（兼容 OneDrive 或自定义盘符桌面）、开始菜单和任务栏里指向 `Antigravity.exe` 的原版快捷方式，无损补上 `--remote-debugging-port=0` 并记录账本。
  - **完全退出 Antigravity（确认托盘里没有残留）**，然后像平时一样双击你原来的图标打开就行。
  - 以后如果 Antigravity 自动更新把快捷方式覆盖了，后台 Sidecar 会自动补回参数，并弹窗问你要不要一键重启生效（在面板最底部也能切静默自动重启）。
- **macOS / Linux**：
  - 启动时带上 `--remote-debugging-port=0` 即可，例如 macOS：
    ```bash
    open -a "Antigravity" --args --remote-debugging-port=0
    ```

### 3. 如果想改用官方 `agy` CLI 引擎（可选）

默认的 `Renderer-Proxy` 已经能直接看配额；如果你更习惯走官方命令行，装一次官方 `agy` CLI 即可：

```powershell
# Windows PowerShell
irm https://antigravity.google/cli/install.ps1 | iex
```

### 4. 卸载与还原

```bash
# 卸载插件，并自动还原所有被修补过的 Windows 原版快捷方式
npm run uninstall:plugin

# 如果想连本地配置、自定义 CSS 和未发送草稿一起删掉：
npm run uninstall:plugin -- --purge-data
```

---

## 安全边界与常见问题

插件只在本机渲染层工作，代码里自带 7 项自动化检查：
- 零外部 npm 运行时依赖，不碰 `app.asar`、不破坏签名、不 Hook `fetch` / `XHR`；
- 不读取、缓存或上传任何 OAuth Token、Cookie 或账号凭证；
- 本地调试连接锁死 `127.0.0.1` / `localhost` 与最小权限白名单（永久禁用 `Network.*`、`Fetch.*`、`Debugger.*`、`DOM.*`）；
- 界面全部用安全 DOM API + Shadow DOM 构建，零 `innerHTML` / `eval`；
- 生命周期钩子脚本 `< 10ms` 返回 `{}`，不阻塞对话。

<details>
<summary><strong>装完之后没看到右上角的棱镜图标，或者主题没生效？</strong></summary>

先确认 Antigravity 已经彻底退出（看看右下角系统托盘有没有后台图标），再重新从桌面或开始菜单快捷方式打开。如果还不生效，重新跑一遍 `npm run install:plugin` 看看终端里有没有成功识别并修补你的快捷方式。
</details>

<details>
<summary><strong>能和其他换肤插件一起开吗？</strong></summary>

不建议同时开多个换肤/注入类插件（比如 `obsidian-prism` 等），两边往同一个窗口写样式容易互相打架或闪烁，在插件管理里保留开启一个就好。
</details>

<details>
<summary><strong>我的设置、自定义 CSS 和草稿存在哪里？</strong></summary>

全部只存在你本机的 `~/.gemini/antigravity/plugin_data/antigravity-prism-lite/`（权限 `0600`），不会往外面发任何数据。
</details>

---

## 反馈与参与

使用中碰到 Bug、官方更新后样式错位，或者有新配色和想法，欢迎直接提 Issue 或 PR。提 PR 前跑一下本地测试确认 30 项单测与安全门禁都通过即可：

```bash
npm test
```

---

## 声明与许可证

> **独立社区开源声明**
>
> `antigravity-prism-lite` 是个人发起的社区第三方开源美化插件，与 **Google LLC 无任何官方隶属或背书关系**。本项目不修改官方 `app.asar`、不触碰账号登录凭证与 Cookie、不拦截网络请求，所有本地改动均可随时无损卸载还原。

基于 [MIT License](./LICENSE) 开源。
