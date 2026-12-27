# `antigravity-prism-lite` 开发设计文档（Development Specification）

> **文档状态**：v1.5（已纳入 UI/UX v2.3 精修：仅空态首屏的紧密淡雅纯 `0/1` 矩阵波纹、彻底移除输入框外层黑框并新增双态炫彩棱镜动态边框）  
> **最后更新**：2026-12-15  
> **关联文件**：[AGENTS.md](../AGENTS.md)（永久安全红线） · [MEMORY.md](../MEMORY.md)（长期项目记忆）

---

## 1. 项目概述与技术基线

### 1.1 产品定位
**`antigravity-prism-lite`** 是一款面向 **Google Antigravity 2.0 桌面端** 的社区第三方轻量 UI 美化与只读数据可视插件：
- **`prism`（棱镜）**：将官方单一的亮/暗双色界面折射为多套克制、高质感、护眼的光学配色主题。
- **`lite`（轻盈）**：克制不臃肿，零第三方运行时依赖，不改官方安装包，随时可一键无损恢复默认。

### 1.2 环境与运行基线
| 维度 | 基线要求 | 当前本机实测基线 |
| :--- | :--- | :--- |
| 目标宿主 | Google Antigravity 2.0 桌面端（Windows 优先，结构兼容 macOS/Linux） | `44.9.1`（`%LOCALAPPDATA%\Programs\antigravity`） |
| 运行时 | Node.js `>= 22.0.0`（原生 `WebSocket` / `fetch` / `node:test`，**零外部运行时 npm 依赖**） | `v22.19.0` |
| 官方 CLI（配额可选源） | `agy` CLI `>= 1.5.22`（支持 `agy usage --json`） | `v1.5.30`（`%LOCALAPPDATA%\agy\bin\agy.exe`） |
| 开源与代码洁净度 | 100% 独立洁净编写（建议 MIT 协议）；仅借鉴社区架构理念，**严禁复制 GPL-3.0 项目源码** | — |

---

## 2. 安全与合规红线（开发硬约束）

本节约束具有最高优先级，任何功能设计与代码实现均不得违背（详见 [AGENTS.md](../AGENTS.md)）：

1. **绝不触碰账号凭证**：严禁读取、提取、缓存或转发 OAuth Token（`refresh_token` / `access_token`）、登录 Cookie 或宿主凭证数据库（`state.vscdb`）；严禁直连 Google 远端私有接口。
2. **绝不修改或绕过官方运行时**：严禁解包或篡改官方安装文件（`Antigravity.exe`、`app.asar` 等）；严禁 Hook/拦截 `fetch` / `XHR` / SSE 网络流；严禁修改模型推理参数、请求头、鉴权或会话逻辑；严禁实现代理、号池或自动发消息。
3. **美化严格限于视觉层且可逆**：皮肤仅作用于外观 CSS 变量与 Shadow DOM 展示微件，提供一键切换回“官方默认”与一键彻底卸载。
4. **数据源 100% 走公开合规与只读路径**：
   - 账号配额与重置时间：**仅通过官方未修改的 `agy usage --json`** 获取，且强制实施事件驱动 + 冷却节流，绝不短间隔高频轮询。
   - 会话上下文、缓存命中率与活跃统计：**仅以只读方式解析本机标准日志 `transcript.jsonl`**，绝不对官方目录执行写入或删除操作。
5. **自动化安全门禁（CI / 本地 `npm test` 强制校验）**：
   - `zero-runtime-deps`：`package.json` 不得包含运行时 `dependencies`。
   - `cdp-allowlist-gate`：静态扫描 + 单元测试双重验证 CDP 客户端永久拒绝 `Network.*`、`Fetch.*`、`Debugger.*`、`DOM.*`、`Storage.*` 等高危域，且仅允许连接 `127.0.0.1` / `localhost`。
   - `zero-innerhtml-gate`：所有渲染层代码严禁使用 `innerHTML`、`outerHTML`、`insertAdjacentHTML`、`eval`、`new Function`（原生 DOM API 构建，完全兼容 Trusted Types / CSP）。
   - `readonly-host-gate`：日志统计与配额模块严禁调用任何删除/写入官方数据目录的 API。

---

## 3. 功能范围定义（In Scope vs Out of Scope）

### 3.1 纳入范围（In Scope）

#### A. 桌面端整窗无损换肤
- 首批提供 **4 套高质感主题**（亮暗各两套）+ **一键恢复官方默认**：
  1. **黑曜深蓝（`obsidian-night`）**：深邃冷暗底色 + 冰蓝棱镜高光 + 微磨砂卡片（夜间编码首选）
  2. **森屿暗绿（`evergreen-slate`）**：柔和墨绿深底 + 鼠尾草青点缀（长时间阅读极护眼）
  3. **晴空水晶（`daylight-crystal`）**：通透瓷白微冷底 + 清澈靛蓝强调色（白天干净通透）
  4. **暖纸柔光（`warm-paper`）**：羊皮纸米白暖底 + 陶土琥珀点缀（消除纯白刺眼感）
  5. **官方默认（`official-default`）**：完整移除注入样式，无损还原官方原貌
- 主题完全数据驱动（`themes/*.json`），支持热切换无需重启 Antigravity。
- **跨亮/暗宿主模式自动极性同步（根治暗色宿主切亮色主题或反向反差失效）**：
  - 针对 Antigravity 2.0 依赖 `body.dark / .dark-theme / .theme-dark` 控制内部 `.surface-composer`、`.surface-composer-card`、`.agy-sidebar-row[data-active="true"]`、`[data-testid="new-conversation-button"]` 与代码语法高亮的机制：
  - 启用非默认皮肤前先快照保存 `<body>` 原始主题类名；应用亮色皮肤（`mode: "light"`）时同步切换 `<body>` 为亮色极性类，应用暗色皮肤（`mode: "dark"`）时同步为暗色极性类，并在 [host-adapter.css](../src/theme-engine/host-adapter.css) 中以高优先级显式覆盖输入框内外双层槽、侧栏选中行、新建按钮与配套亮/暗 `--syntax-*` 语法配色；
  - 切回 `official-default` 或卸载插件时 100% 原样还原 `<body>` 原始快照类名，零残留。
- **空态专属紧密纯 `0 / 1` 矩阵波纹背景（Empty-Only Tight Binary Matrix）**：
  - **严格限定仅在新对话空白首屏生效**（`data-prism-empty-chat="1"`）：切入任意已有对话记录后立刻清屏停帧，绝不干扰正文与代码阅读；
  - **纯 `0 / 1` 紧密字阵、无彩色背景光晕团**：彻底移除地平线光晕与光标径向色块光晕，将格点加密至近乎贴合的 `9.5 × 11.5px` 高密度编织字阵，并以极克制的浅淡透明度呈现，光标扫过或点击仅在 `0 / 1` 字符本身激起轻盈扩散波纹与动态翻转，静止后自动停帧 `0%` 耗电；同时以 Canvas `evenodd` 精确抠除输入框与欢迎看板区域。
- **原生输入框去黑框 + 双态炫彩棱镜动态边框**：
  - 零重写原生 React 输入框，彻底移除 Antigravity 宿主 `.surface-composer` 硬编码的 `4px` 深灰/黑外框阴影（`0 0 0 4px`），重构为同心 `2px` 边框槽（外圆角 `22px` + 内卡 `20px`）；
  - **状态 1（空闲悬停 · 上下边框随光标亮起炫彩）**：非回复状态下，鼠标悬停并滑过输入框时，实时追踪光标横向位置 `--prism-cx`，仅点亮光标对应横坐标范围内的**上边框与下边框**流动炫彩光带，离开输入框即柔和消隐；
  - **状态 2（回复输出中 · 整圈外框流光）**：提交对话后实时感知宿主 `[data-testid="input-cancel-button"]`（辅以官方 Hook 状态），输入框整圈 `360°` 外边框亮起顺时针旋转的棱镜炫彩光束（`@property --prism-beam-angle` + `conic-gradient`），回复结束瞬间自动熄灭还原。

#### B. 主窗口内原生感「棱镜微胶囊」（路线 A：底栏内联插槽 + 独立上展弹窗）
- **挂载策略（路线 A · 零 React 节点改写）**：
  - 通过轻量 `MutationObserver` 识别原生输入框底栏（`[data-testid="model-selector-trigger"]` 所在 Flex 组），在其右侧紧邻插入一个独立封闭 Shadow DOM 微胶囊插槽（`#ag-prism-lite-inline-slot[data-prism-lite="1"]`），绝不包裹、移动或改写任何宿主 React 节点。
  - **三档响应式防撞与自动回退**：实时监测模型按钮与权限按钮之间的净空隙：宽屏展示完整短标 → 偏窄自动缩略为精简版 → 极窄或切至 `Settings / Plugins / Automations / Insights` 等无输入框页面时，自动平滑回退至窗口右上角浮动胶囊（同时允许用户在弹窗中手动切换停靠模式：`composer-inline` / `top-right`）。
- **收起态（定宽防抖 + 全 SVG 严格水平对齐，高度严格对齐原生 `26–28px` 底栏按钮）**：
  - 完整形态：`[SVG棱镜星标] [SVG环形上下文进度] 0% 0.0K · 额度 76% · [SVG重置箭头] 3h41m`
    - **全状态固定宽度**：无论新对话空态（固定展示 `0% 0.0K`）还是长对话（如 `78% 398K`）、或数字位数变化，借助等宽 `tabular-nums` 槽位与固定 `width/min-width` 保持胶囊总长度纹丝不动；
    - **全 SVG 图标统一中线对齐**：弃用易在 Windows 字体下基线错位的 Unicode 符号（`✦`、`↻`），全部改用统一尺寸 `12×12` / `13×13` 纯 DOM SVG 图标（`createElementNS`，零 `innerHTML`），与数字、中文标签严格居中于同一水平轴线；
    - **零悬停干扰**：底栏微胶囊不挂载原生浏览器 `title` 悬停提示（彻底避免每秒更新倒计时导致的系统 tooltip 闪烁跳动），点击胶囊直接向上展开完整详情面板。
- **展开态（挂载于 `document.body` 独立封闭 Shadow Root，点击向上展开，不被输入框裁切，点外部或 `Esc` 自动收起）**：
  1. **皮肤速切区**：4 套主题快捷色块 + 「恢复官方默认」按钮。
  2. **双模型组配额区**（来自官方 `agy usage --json`）：
     - `Gemini Models`（5h 窗口 + 周限额进度条 + 每秒实时倒计时）
     - `Claude and GPT models`（5h 窗口 + 周限额，满额未消耗显示「满额 · 未计时」）
     - 数据新鲜度标签（`刚刚同步` / `X分钟前` / `同步中…` / `已过期，点击刷新`）+ 手动刷新按钮（带防连点冷却）。
  3. **当前会话上下文微条**（来自只读 `transcript.jsonl`，毫秒级实时）：
     - 当前上下文进度条（如 `38.2K / 512K`，接近 512K 自动压缩线柔和预警；空白新对话显示 `0 / 512K · 新对话就绪`）
     - 当前会话缓存命中率（`缓存命中 XX%`）+ 当前活跃模型名。
  4. **交互偏好开关**：`新对话空态欢迎面板` 开关、`光标棱镜背景` 开关、`胶囊位置（输入框底栏 / 右上角）` 切换。

#### C. 新对话空态欢迎面板 v2.1（空态页上下解耦重构 + 居中放大左右分栏）
- **触发条件与空态页架构解耦**：
  - **无论当前是否处于某个 Project 中**，只要新开启空白对话（不依赖 `conversation-view`，直接以 `[data-testid="overview-panel-host"]` / `[data-testid="agent-input-box"]` 所在主工作区作为基准），即通过可逆 CSS 将官方原本垂直居中绑定的空态页解耦为三层：
    1. **隐藏**原生大号 `A` Logo 与下方 3 条快捷提示词；
    2. **顶部固定问候语**：原封不动保留原生 `Hey Alex, what should we build today?`（绝不搬运 React DOM），固定于主工作区顶部居中（不再随输入框高度增长往上推）；
    3. **底部锚定输入框**：原生输入框沉底停靠（`z-index: 12`），输入多行文本/附件时从底部平稳向上生长。
  - **主区严格居中 + 全链路问候语置顶 + 严格位于问候语下方**：
  - 对问候语向上至其空态主面板分支的**全部祖先容器**施加可逆顶部对齐样式（消除宿主 `justify-center / justify-end / my-auto` 导致的居中下沉与随输入框挤压位移），确保原生问候语稳固锁定在画布顶部（距顶约 `80–86px`）；
  - 欢迎看板移除过低上限夹紧，严格锚定在 `greeting.bottom + 20px` 正下方（数学上永不遮挡问候语），水平中心与原生输入框严格对齐，`z-index: 5` 低于输入框与所有官方下拉菜单；输入框向上伸展触及看板底边时自然覆盖并平滑裁切/淡出。
- **扁平舒展左右结构与 GitHub 风格热力图**（宽度放大至 `740–768px` 与原生输入框齐平，高度约 `200–215px`）：
  - 顶部单行纤细切换栏：左侧 **`概览`** ｜ **`模型`** ｜ **`模型配额`**；右侧 **`全部`** ｜ **`30天`** ｜ **`7天`**（切换至 `模型配额` 时自动隐藏无关的时间窗口切换器）。
  - **`概览` 页签（左右分栏）**：
    - **左栏（约 43%）**：舒展紧凑 `3 × 2` 指标卡（`会话数`、`消息数`、`Token 总量`、`活跃天数`、`缓存命中率`、`最常用模型` 智能精简名 + 悬停完整名）。
    - **右栏（约 57%）**：GitHub 风格 **26 周（约半年）**热力图（`10.5px` 格点）——按真实周日–周六周列对齐，补齐顶部月份坐标、左侧 `Mon / Wed / Fri` 坐标、底部《瓦尔登湖》换算与 `Less □□□□□ More` 图例；切换 `7天 / 30天` 时保留完整半年历史轨迹并通过高亮/降暗清晰标出所选区间。
  - **`模型` / `模型配额` 页签**：采用横向 **2 列舒展网格**，保持与 `概览` 一致的扁平高度，切换页签不剧烈跳动。

#### D. 独立「Insights 只读统计看板」（官方原生 MCP App，免 CDP 亦可用）
- 通过 Antigravity 原生 MCP App（`aux_pane` 右侧辅助栏 & `global` 左侧边栏入口）展示，纯本地只读汇总，零额外网络请求：
  1. **来源切换**：`全部` / `App` / `CLI`（按日志目录自动分类）。
  2. **4 张核心汇总 KPI 卡**：
     - 累计总 Token（拆分 `In` / `Cache` / `Out`）
     - 活跃天数 & 连续活跃天数（当前连续 / 最长连续）
     - 总会话数（拆分主会话与子智能体）
     - 单日最高用量 & 全局平均缓存命中率
  3. **52 周 / 30 天活跃热力图**（随所选主题强调色联动）。
  4. **近 14 天用量趋势图** + **趣味成长摘要**（如「相当于写下 X 本《瓦尔登湖》」· 高峰时段 · 主力模型）。
  5. **完整双组配额详情**（与棱镜胶囊、欢迎面板共享同一份 Sidecar 缓存）。
  6. **本地日志体积只读展示**（仅统计大小如 `142 MB`，不提供危险删文件操作）。

#### E. 标准插件安装与无损卸载
- 标准安装目录：`~/.gemini/config/plugins/antigravity-prism-lite/`（官方“自定义 / 插件”页可见可开关）。
- 提供一键脚本完成：插件安装/更新、Windows 无损快捷方式配置（仅添加标准 `--remote-debugging-port=0` 参数）、一键彻底卸载与快捷方式还原。

### 3.2 明确不做（Out of Scope）
- ❌ 推理等级滑块或任何修改模型/会话参数的控制项（触碰红线）。
- ❌ Hook 网络 SSE 流测精准 TTFT / 流式 `tok/s` / 私有 `language_server` RPC 探测（触碰红线）。
- ❌ 解包修改 `app.asar` 或清理/删除官方数据文件（触碰红线与数据安全）。
- ❌ 像素桌宠、复杂流体物理动效、壁纸 DLC 商城、大型半屏常驻抽屉（违背 `lite` 定位）。

---

## 4. 系统架构与低耦合模块设计

### 4.1 整体架构图（路线 C：混合双模标准插件）

```mermaid
flowchart TB
  subgraph Host["Antigravity 2.0 Desktop (Official Host)"]
    UI["Main Renderer Window"]
    Hooks["Official Lifecycle Hooks (PreInvocation / Stop)"]
    MCPHost["Official MCP App Surface (Sidebar / Aux Pane)"]
    Logs["Local Read-Only Logs (transcript.jsonl)"]
  end

  subgraph Plugin["antigravity-prism-lite Plugin Bundle"]
    HookScript["hooks/signal.mjs (< 10ms)"]
    Sidecar["sidecars/prism-daemon (Zero-Dep Node 22+)"]
    ThemeEngine["src/theme-engine + themes/*.json"]
    QuotaMod["src/quota (AgyCliProvider + Cooldown Store)"]
    TelMod["src/telemetry (Read-Only Transcript Reader)"]
    CDPMod["src/cdp (Minimal Allowlist Loopback Injector)"]
    MCPServer["src/mcp/server.mjs + src/ui/mcp-app"]
  end

  CLI["Official agy CLI (agy usage --json)"]

  Hooks -->|"stdin metadata"| HookScript
  HookScript -->|"write hook-signal.json"| Sidecar
  Sidecar -->|"debounced async exec"| CLI
  Sidecar -->|"incremental read-only"| Logs
  Sidecar --> ThemeEngine
  Sidecar --> QuotaMod
  Sidecar --> TelMod
  Sidecar -->|"optional 127.0.0.1 CDP"| CDPMod
  CDPMod -->|"CSS + Shadow DOM Capsule & Welcome Card"| UI
  MCPHost <-->|"MCP JSON-RPC + ui://"| MCPServer
  MCPServer -->|"read shared cache"| Sidecar
```

### 4.2 仓库目录结构规范

```text
antigravity-prism-lite/
├── AGENTS.md                           # 项目永久规则与安全红线
├── MEMORY.md                           # 跨会话长期记忆库
├── README.md                           # 项目说明、安装与安全边界声明
├── package.json                        # 元信息与脚本（零 runtime dependencies）
├── plugin.json                         # Antigravity 标准插件清单
├── hooks.json                          # 官方生命周期钩子（PreInvocation / Stop）
├── mcp_config.json                     # 官方 MCP App 服务配置（Phase 2）
├── docs\
│   └── DEV_SPEC.md                     # 本开发设计文档
├── sidecars\
│   └── prism-daemon\
│       ├── sidecar.json                # Antigravity Sidecar 托管声明
│       └── main.mjs                    # 守护进程总调度入口
├── themes\                             # 【模块 1】纯声明式配色主题包（零逻辑）
│   ├── obsidian-night.json
│   ├── evergreen-slate.json
│   ├── daylight-crystal.json
│   └── warm-paper.json
├── src\
│   ├── shared\                         # 公共轻量工具（路径解析、原子写、格式化）
│   │   ├── paths.mjs
│   │   └── state-io.mjs
│   ├── theme-engine\                   # 【模块 2】主题加载与宿主 CSS 适配层
│   │   ├── loader.mjs                  # 校验并加载 themes/*.json，生成 :root 变量表
│   │   └── host-adapter.css            # 唯一负责映射 Antigravity 宿主界面的 CSS 适配表
│   ├── quota\                          # 【模块 3】配额采集与节流缓存层
│   │   ├── provider.mjs                # QuotaProvider 接口约定与数据归一化
│   │   ├── agy-cli-provider.mjs        # agy usage --json 执行器与默认路径兜底
│   │   └── store.mjs                   # 冷却节流（30-60s）、并发锁与持久化缓存
│   ├── telemetry\                      # 【模块 4】本地只读日志洞察分析层
│   │   ├── transcript-reader.mjs       # 流式逐行只读解析 transcript.jsonl
│   │   └── insights-aggregator.mjs     # 增量缓存聚合：上下文/缓存命中/热力图/KPI/14天趋势
│   ├── cdp\                            # 【模块 5】最小权限本机无损投递层
│   │   ├── allowlist.mjs               # CDP 命令白名单与 127.0.0.1 环回强校验
│   │   ├── port-discovery.mjs          # 读取 DevToolsActivePort 发现本机调试端口
│   │   └── injector.mjs                # 幂等注入/更新/卸载样式与 Shadow DOM 胶囊
│   ├── ui\                             # 【模块 6】纯展示层（零 innerHTML）
│   │   ├── capsule\
│   │   │   └── runtime.js              # 注入主窗口的 Shadow DOM 棱镜胶囊与迷你浮卡
│   │   ├── welcome-card\
│   │   │   └── runtime.js              # 新对话空态居中欢迎参数面板（概览/模型/模型配额）
│   │   └── mcp-app\
│   │       └── insights.html           # 自包含单页 MCP App（Insights + 配额详情看板）
│   └── mcp\
│       └── server.mjs                  # 零依赖 stdio MCP Server（提供 ui:// 与只读工具）
├── hooks\
│   └── signal.mjs                      # < 10ms 极速钩子脚本（写信号文件即退出）
├── scripts\
│   ├── install-plugin.mjs              # 一键安装/链接至 ~/.gemini/config/plugins/
│   ├── uninstall-plugin.mjs            # 一键卸载并清理快捷方式与注入态
│   ├── setup-shortcut.ps1              # Windows 无损调试快捷方式创建/恢复脚本
│   └── probe-theme-tokens.mjs          # 开发辅助：只读采集宿主 CSS 变量名（不采隐私内容）
└── test\
    ├── theme-engine.test.mjs
    ├── quota-store.test.mjs
    ├── telemetry.test.mjs
    ├── cdp-allowlist.test.mjs
    └── security-gates.test.mjs         # 自动化红线门禁测试
```

### 4.3 模块解耦契约矩阵

| 模块 | 输入 | 输出 | 允许依赖 | 严禁依赖 |
| :--- | :--- | :--- | :--- | :--- |
| `themes/` | 无 | 静态 JSON 配色包 | 无 | 任何 JS/CSS 运行时 |
| `src/theme-engine/` | `themes/*.json` + 选中主题 ID | 编译后的纯 CSS 字符串 | `node:fs`, `node:path` | `quota`, `telemetry`, `cdp` |
| `src/quota/` | 刷新触发事件 | 标准化 `QuotaSnapshot` | `node:child_process`, `shared` | `cdp`, `ui`, `theme-engine` |
| `src/telemetry/` | 本地只读日志根目录 | `SessionContextSnapshot` + `InsightsReport` | `node:fs`, `node:readline`, `shared` | 网络 API、`quota`, `cdp` |
| `src/cdp/` | CSS 字符串 + UI 脚本 + 状态推流 | 本机环回安全注入/清理 | `node:fs`, `WebSocket` (原生), `allowlist` | 凭证目录、非环回网络 |
| `src/ui/` | 主题列表 + 配额快照 + 遥测快照 | 纯 DOM 渲染与用户操作回调 | 无外部依赖 | `innerHTML`, 直接磁盘/CLI 调用 |

---

## 5. 核心模块技术规约与数据契约

### 5.1 主题 JSON 契约（`themes/*.json`）

每套主题独立存放，新增或微调主题无需修改任何业务逻辑代码：

```json
{
  "id": "obsidian-night",
  "name": "黑曜深蓝",
  "shortName": "黑曜",
  "mode": "dark",
  "description": "深邃冷暗底色 + 冰蓝棱镜高光 + 微磨砂卡片",
  "tokens": {
    "canvas": "#0B0F19",
    "sidebar": "#0E1424",
    "surface": "rgba(21, 29, 48, 0.84)",
    "surfaceSolid": "#151D30",
    "composer": "rgba(18, 26, 44, 0.88)",
    "codeBg": "#070B14",
    "text": "#E8EEF9",
    "muted": "#8E9EB8",
    "border": "rgba(125, 162, 255, 0.18)",
    "accent": "#60A5FA",
    "accentEnd": "#818CF8",
    "accentFg": "#091120",
    "capsuleBg": "rgba(15, 23, 42, 0.82)",
    "capsuleBorder": "rgba(147, 197, 253, 0.30)",
    "aura": "radial-gradient(ellipse 65% 50% at 85% 0%, rgba(96, 165, 250, 0.16), transparent 65%)"
  }
}
```

- **宿主适配策略（`host-adapter.css`）**：
  1. 优先覆盖宿主文档根节点的语义 CSS 变量（抗版本升级能力最强）。
  2. 其次覆盖侧边栏、对话画布、消息卡片、代码块、输入框、滚动条等稳定语义区域。
  3. 实际编码前先用只读脚本 `scripts/probe-theme-tokens.mjs` 采样 Antigravity `44.9.1` 真实变量表与容器结构，确保零盲写、高贴合。

### 5.2 配额采集与事件驱动刷新契约（`src/quota/`）

#### 1. `agy` 可执行文件发现顺序
1. 检查环境变量覆盖（开发测试用 `PRISM_AGY_BIN`）。
2. 检查系统 `PATH` 中的 `agy` / `agy.exe`。
3. 平台默认路径兜底：
   - Windows：`%LOCALAPPDATA%\agy\bin\agy.exe`
   - macOS / Linux：`~/.local/bin/agy`
4. 若均未找到，返回状态 `cli_missing`（不抛未捕获异常，换肤与本地 Insights 正常可用）。

#### 2. 标准化输出对象 `QuotaSnapshot`
```json
{
  "status": "ok",
  "source": "agy-cli",
  "fetchedAt": "2026-12-14T08:55:08.000Z",
  "freshnessState": "fresh",
  "turnActive": false,
  "errorCode": null,
  "groups": [
    {
      "id": "gemini",
      "name": "Gemini Models",
      "description": "Models within this group: ...",
      "buckets": [
        {
          "id": "gemini-5h",
          "window": "5h",
          "remainingFraction": 0.8250284,
          "remainingPercent": 83,
          "resetTime": "2026-12-14T12:13:00Z",
          "timerState": "counting"
        },
        {
          "id": "gemini-weekly",
          "window": "weekly",
          "remainingFraction": 0.9426058,
          "remainingPercent": 94,
          "resetTime": "2026-12-20T15:47:53Z",
          "timerState": "counting"
        }
      ]
    }
  ]
}
```
- **边界归一化规则**（基于 `agy v1.5.30` 实测）：
  - 若 `reset_time` 缺失、`null`、空字符串或等于 `1970-01-01T00:00:00Z`，统一标为 `timerState: "idle"`（UI 展示为「满额 · 未计时」）。
  - 子进程异步执行超时设为 `30_000 ms`（实测冷启动 ~9.2s），超时返回上次缓存快照并标注状态，绝不卡死 UI。

#### 3. 准实时事件驱动刷新与防刷保护
| 触发源 | 延迟 / 冷却策略 | 说明 |
| :--- | :--- | :--- |
| `PreInvocation` Hook（仅 `invocationNum === 0`） | 不发 CLI 请求，仅标 `turnActive = true` | 胶囊呼吸微光提示“本轮消耗中” |
| `Stop` Hook（对话结束） | 延迟 `2.5s` 等服务端落账后请求；受全局冷却 `45s` 约束 | 若处于冷却期内，则预约冷却结束瞬间补拉 1 次（尾随防抖，绝不丢失最新余额） |
| 倒计时本地归零 | 归零后延迟 `4s` 自动校准 1 次 | 同步新一轮满额状态 |
| 用户手动点击刷新 | 独立防连点冷却 `20s` | 满足发大任务前即时核验诉求 |
| 窗口活跃低频兜底 | 每 `4 分钟` 仅在宿主窗口活跃时检查 | 兼顾多端消耗同步；闲置挂机时 `0` 请求 |
| 本地倒计时渲染 | 前端每秒 `resetTime - Date.now()` | `100%` 实时精确到秒，`0` 网络开销 |

### 5.3 本地只读日志遥测契约（`src/telemetry/`）

- **只读扫描源**（自动跳过不存在目录，严格只读）：
  - App 日志：`~/.gemini/antigravity/brain/*/.system_generated/logs/transcript.jsonl`
  - CLI 日志：`~/.gemini/antigravity-cli/...`（如存在对应 `transcript.jsonl`）
- **高性能增量索引机制**：
  - 使用 `${PLUGIN_DATA}/telemetry-cache.json` 记录每个会话文件的 `{ mtimeMs, size, summary }`。
  - 仅对 `mtimeMs` 或 `size` 发生变化的会话文件执行流式逐行解析（`readline`），避免启动卡顿与重复 IO。
- **核心指标计算口径（透明可验证）**：
  - **时间窗口聚合**：支持按 `all`（全部）、`30d`（近 30 天）、`7d`（近 7 天）快速切片，同时服务新对话空态欢迎面板与独立 Insights 看板。
  - **当前会话上下文**：读取最近更新会话的最后一条 `PLANNER_RESPONSE`，计算 `contextTokens = (input_tokens || 0) + (cache_read_tokens || 0)`，对照 `512_000` 自动压缩参考线给出百分比。
  - **当前会话与全局缓存命中率**：`cacheHitRate = cache_read_tokens / Math.max(1, input_tokens + cache_read_tokens)`。
  - **累计总 Token 与消息数**：累加所有 `PLANNER_RESPONSE` 的 `input_tokens`、`cache_read_tokens`、`output_tokens`，以及统计用户/模型交互消息总数。
  - **按模型维度分布**：按 `model` 字段汇总每个模型的总 Token、占比、会话数与缓存命中率，识别「最常用模型」。
  - **52 周 / 26 周 / 30 天热力图**：按本地日期（`YYYY-MM-DD`）聚合每日总 Token 与会话数，提供按真实星期（周一为首行 `0`、周日为末行 `6`，支持未来尾日留空占位 `future: true`）严格对齐的 `heatmap26w`（含 `date`、`weekday`、`month`、`inRange`、`level` 元数据，用于 GitHub 风格月份/星期坐标渲染），同时保留 52 周与 30 天序列、活跃天数、当前/最长连续天数与高峰小时段。
  - **主会话 vs 子智能体**：统计各会话及 `tool_calls` 中 `invoke_subagent` 记录。
  - **趣味名著换算**：按清晰可验证的字数/Token 基准（如《瓦尔登湖》约 150K tokens / 本）折算并在底部诚实标注「仅统计本机已保存会话（不含云端）」。

### 5.4 最小权限本地 CDP 投递契约（`src/cdp/`）

1. **安全白名单（`allowlist.mjs`）**：
   - 允许连接地址：**仅限 `127.0.0.1` 或 `localhost`**，拒绝任何外部 IP / 域名。
   - 允许 CDP 方法白名单（所有调用必须经过统一网关校验，未在列表一律抛错拒绝）：
     - `Target.getTargets` / `Target.attachToTarget`（定位 Antigravity 主渲染窗口）
     - `Page.enable` / `Page.addScriptToEvaluateOnNewDocument`（确保页面刷新后主题仍自动保持）
     - `Runtime.evaluate` / `Runtime.addBinding` / `Runtime.enable`（注入/移除带标识的 `<style>` 与 Shadow DOM 胶囊，以及双向传递主题切换/手动刷新事件）
   - **永久黑名单校验**（测试门禁锁定）：严禁 `Network.*`、`Fetch.*`、`Debugger.*`、`DOM.*`、`Storage.*`、`Page.getCookies` 等域。
2. **端口发现与优雅降级**：
   - 通过 Antigravity Electron 用户数据目录下的 `DevToolsActivePort` 发现随机本机调试端口（`--remote-debugging-port=0`）。
   - 若未发现端口（用户以普通官方方式启动），Sidecar 保持安静运行（只维护配额与本地日志缓存，服务 MCP App 看板），每隔一段低频间隔检测一次端口是否就绪，**零弹窗报错**。
3. **幂等注入、空态感知与一键无损移除**：
   - 主题样式挂载为 `<style id="ag-prism-lite-style" data-prism-lite="1">`，光标互动背景通过 `document.documentElement` CSS 变量（`--prism-mx` / `--prism-my`）与 `[data-testid="conversation-view"]` 伪元素零额外节点渲染。
   - 棱镜微胶囊采用「路线 A」受控内联插槽（`#ag-prism-lite-inline-slot[data-prism-lite="1"]` 封闭 Shadow Root 嵌于输入框底栏模型选择器右侧，无输入框或极窄时自动切换至右上角兜底宿主 `#ag-prism-lite-host[data-prism-lite="1"]`）；展开面板独立挂载于 `document.body` 顶层封闭 Shadow Root（`#ag-prism-lite-popover-host[data-prism-lite="1"]`），避免被输入框裁切。
   - 新对话空态欢迎面板挂载为 `<div id="ag-prism-lite-welcome" data-prism-lite="1">` 封闭 Shadow Root（`z-index: 5`，低于原生输入框 `z-index: 10` 及所有官方下拉菜单），固定锚定在原生问候语下方，输入框上升时自然覆盖并平滑淡出。
   - 切换回 `official-default` 时立即清空主题样式表与光标属性；退出 Sidecar 或卸载插件时完整移除全部 `data-prism-lite="1"` 节点与临时 `data-prism-*` 属性，恢复 100% 原生界面。

### 5.5 生命周期钩子契约（`hooks.json` & `hooks/signal.mjs`）

- 严格遵守 `hooks.md` 协议：输出合法 JSON `{}` 至 `stdout`，耗时控制在 **< 10ms**（绝不阻塞对话）：
  - `PreInvocation`：解析 `stdin`，仅当 `invocationNum === 0` 时，向 `${PLUGIN_DATA}/hook-signal.json` 原子写入 `{ event: "turn_start", conversationId, transcriptPath, ts }`。
  - `Stop`：向 `${PLUGIN_DATA}/hook-signal.json` 原子写入 `{ event: "turn_stop", conversationId, transcriptPath, ts }`。
- Sidecar 通过 `fs.watch`（带防抖）监听 `hook-signal.json`：
  - 收到 `turn_start` → 立即推送呼吸灯状态 + 追踪当前活跃 `transcriptPath`；
  - 收到 `turn_stop` → 立即重读该会话最新上下文与缓存命中率（毫秒级更新）+ 触发延迟 2.5s 的配额刷新调度（走 45s 冷却阀）。

### 5.6 持久化数据文件布局（`${PLUGIN_DATA}`）

所有插件运行时数据集中写入 Antigravity 分配的 `${PLUGIN_DATA}` 目录，绝不散落污染用户目录：
- `settings.json`：`{ activeThemeId, capsulePosition, capsuleExpanded, cursorAmbient, showWelcomeCard, welcomeDefaultTab, welcomeDefaultRange, cooldownSeconds }`（其中 `capsulePosition` 默认 `'composer-inline'`，可选 `'top-right'`；`cursorAmbient` 默认 `true`）
- `quota-cache.json`：最近一次标准化 `QuotaSnapshot`
- `telemetry-cache.json`：增量解析后的会话摘要与统计缓存
- `hook-signal.json`：`hooks/signal.mjs` 与 Sidecar 之间的轻量事件信号文件

---

## 6. 分阶段研发路线图与验收清单

后续所有代码实现严格按照以下 5 个里程碑顺序推进，每完成一个里程碑同步验收并更新 [MEMORY.md](../MEMORY.md)：

### Milestone 0：仓库初始化与项目底座
- [x] 初始化 `package.json`（ESM `"type": "module"`、`engines.node >= 22.0.0`、零 `dependencies`）、`.gitignore`、`LICENSE`（MIT）、`README.md`
- [x] 创建 `plugin.json`、`hooks.json`、`mcp_config.json`、`sidecars/prism-daemon/sidecar.json`、`assets/logo.svg` 基础清单
- [x] 通过官方 `agy plugin validate --strict` 校验（打包产物 0 错误、0 警告）

### Milestone 1：核心纯模块开发与单元测试（零 UI 耦合）
- [x] 落地 `themes/` 首批 4 套主题 JSON + `src/theme-engine/loader.mjs`
- [x] 落地 `src/quota/`（`provider.mjs` + `agy-cli-provider.mjs` + `store.mjs` 冷却/并发锁/持久化）
- [x] 落地 `src/telemetry/`（`transcript-reader.mjs` + `insights-aggregator.mjs` 增量缓存 + 上下文/缓存命中/52 周热力图/KPI）
- [x] 落地 `hooks/signal.mjs`（极速钩子信号输出 `{}`）
- [x] 编写并跑通上述模块的 `node --test` 单元测试

### Milestone 2：桌面端整窗深度集成闭环（Phase 1 核心里程碑）
- [x] 落地 `src/cdp/`（`allowlist.mjs` + `port-discovery.mjs` + `injector.mjs`）
- [x] 落地 `scripts/setup-shortcut.ps1`（Windows 无损快捷方式创建/还原）与 `scripts/probe-theme-tokens.mjs`（只读采样宿主变量）
- [x] 落地初版 `src/theme-engine/host-adapter.css`（待实机挂载后按 `probe:tokens` 结果针对 Antigravity `44.9.1` 细调）
- [x] 落地 `src/ui/capsule/runtime.js`（Shadow DOM 棱镜胶囊 + 迷你浮卡，100% 零 `innerHTML`）
- [x] 落地 `src/ui/welcome-card/runtime.js`（新对话空态居中欢迎面板：`概览/模型/模型配额` + `全部/30天/7天`，支持项目内与无项目双场景空态自动显隐，100% 零 `innerHTML`）
- [x] 落地 `sidecars/prism-daemon/main.mjs` 串联全链路 + `scripts/install-plugin.mjs` / `uninstall-plugin.mjs`
- [x] **UI/UX v2 深度优化**：光标交互棱镜背景 + 原生输入框玻璃精修 + 问候语置顶净化 + 扁平左右结构欢迎面板（26 周真实周对齐 GitHub 风格热力图、固定 `top` 低层级让位修复遮挡菜单与上飘截断 Bug）+ 路线 A 底栏内嵌微胶囊（环形上下文进度圈 + 短标 + 独立上展弹窗 + 自动回退）
- [x] **UI/UX v2.1 实测反馈深修**：跨亮/暗模式 `body` 极性类快照同步 + `.surface-composer` / `.surface-composer-card` / 侧栏选中行 / 语法高亮全覆盖；底层轻量 `0 / 1` 二进制矩阵光标 `<canvas>`（全工作区、静止 0 耗电）；空态页上下解耦架构重构 + 欢迎看板严格居中放大（~760×210px）；底栏微胶囊全状态定宽（含 `0% 0.0K`）与全 SVG 图标水平居中对齐
- [ ] **实机验收**：安装插件并带调试快捷方式启动 Antigravity 2.0，验证 4 套皮肤真实适配度（并按需精调 `host-adapter.css`）、一键还原默认、胶囊每秒倒计时、对话结束后自动更新配额，以及**在 Project 内与非 Project 状态下新建空白对话均自动展示欢迎面板、发出首条消息后自动隐藏**

### Milestone 3：官方原生 MCP App 完整 Insights 看板（Phase 2 里程碑）
- [x] 落地 `mcp_config.json`（server 键名 `ui`，工具名精简避免超长警告）与零依赖 `src/mcp/server.mjs`（注册 `ui://prism-lite/insights.html` 资源及 `aux_pane` / `global` 入口）
- [x] 落地 `src/ui/mcp-app/insights.html` 自包含单页看板（52 周热力图、4 张 KPI 卡片、近 14 天趋势、App/CLI 切换、双组配额详情、名著换算、无 `agy` 友好引导）
- [ ] **实机验收**：在**不开 CDP 调试端口**的纯原生模式下，验证 MCP App 看板独立正常工作

### Milestone 4：安全红线门禁测试与文档收尾
- [x] 完成 `test/security-gates.test.mjs`（零依赖、CDP 白名单/黑名单、零 `innerHTML`、只读目录守卫、MCP 协议与 Hook 信号全绿，16/16 PASS）
- [ ] 完整演练「全新安装 → 换肤 → 还原默认 → 彻底卸载」实机全流程，确认零残留并补充截图至 `README.md`

---

## 7. 已知风险与缓解策略

| 风险项 | 影响 | 缓解与兜底方案 |
| :--- | :--- | :--- |
| Antigravity 桌面端升级修改内部 DOM/CSS | 部分皮肤元素颜色错位 | 优先覆盖根级 CSS 变量；将宿主选择器集中在 `host-adapter.css` 单文件维护；提供一键恢复官方默认 |
| 用户未通过带调试参数快捷方式启动 | 换肤与胶囊暂不挂载 | CDP 层静默降级不报错；MCP App Insights & 配额看板依然 100% 可用 |
| 用户未安装 `agy` CLI 或切为 API Key 模式 | 无法获取官方配额余量 | 换肤与本地只读 Insights 零影响；配额区温和展示一行官方安装命令与状态说明 |
| 本地历史 `transcript.jsonl` 数量大 | 统计聚合耗时偏高 | 按 `mtimeMs + size` 增量缓存会话摘要 + 流式逐行读取 + 后台异步计算 |
| `agy usage --json` 冷启动耗时 ~9 秒 | 同步拉取会造成卡顿 | 全异步执行 + 30s 超时保护 + 先秒展本地缓存再无感替换数字 |
