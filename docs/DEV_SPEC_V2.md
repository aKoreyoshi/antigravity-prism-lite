# antigravity-prism-lite v2.0 架构设计规格（已对齐最终需求）

> 基于 REA MCP 对 `RMvdesi/obsidian-prism` v1.1.3 的静态逆向分析，结合用户最终确认的取舍方案，形成 `antigravity-prism-lite` v2.0（MIT 协议、100% 独立洁净实现、零外部运行时依赖）设计规格。**注：当前仅沉淀规格文档，尚未开始重构代码。**

---

## 1. 最终产品定位与承载形态

- **插件承载（对齐 Obsidian Prism）**：
  - **移除** v1 的 MCP Server / MCP App（官方侧栏/辅助栏看板入口）。
  - 采用纯标准 Antigravity **Sidecar 插件**（`plugin.json` + `sidecars/daemon/sidecar.json` + 轻量 `hooks.json`），零修改 `app.asar`。
  - 宿主窗口右上角标题栏注入极简触发按钮 + 快捷键 `Alt+Shift+P` 唤起右侧可折叠 **Prism Dock**（支持浮层 / 钉住双布局）。

---

## 2. 用量配额双引擎（用户自主切换）

在 Dock 设置中提供配额来源单选切换，两种引擎共享统一 60 秒强制冷却护栏（`QuotaForceRefreshGuard`）与前端 1s 本地重置倒计时：

1. **引擎 A：官方 `agy` CLI（`agy usage --json`）**
   - 异步调用未修改的官方 CLI，零依赖宿主内部对象结构，冷启动约 9 秒（配合本地缓存秒开）。
2. **引擎 B：Obsidian 同款 Renderer-Proxy 宿主只读代理**
   - 参考 Obsidian Prism v1.1.3 的 `renderer-proxy` 思路独立洁净实现：在已连接的 Antigravity 渲染进程内只读定位宿主内部只读状态接口并调用 `getUserStatus`，在页面内仅提取配额窗口（5h / Weekly 剩余比例与重置时间）后跨 CDP 返回。
   - **安全底线**：零进程/日志 `--csrf_token` 嗅探、零裸连外部/未授权网络、零 OAuth 凭证提取、零代理/反代/共享、严格本机个人只读。

---

## 3. 模块清单与最终取舍

### 纳入的核心架构与功能通道（声明式按需注入，关闭即 `0 B`）
1. **三层弹性宿主选择器契约**（`Primary` / `Fallback` / `Structural`）
2. **统一 `DOM Bus` 观察总线 + 三档性能自降级**（`performance` / `balanced` / `quality`）
3. **多套精品主题体系 + L1 语义 Token 契约**：Classic 经典系列（黑曜暗 / 暖炭 / 森屿暗绿 / 晴空水晶 / 暖宣纸）+ Ceramic 哑光陶瓷双极性系列（赤陶 / 深夜釉面 / 天青白瓷 / 丁香薄荷）+ 一键还原官方默认
4. **右侧可折叠 `Prism Dock`**：主题封面画廊、外观调校（圆角/毛玻璃/强调色/字体/性能档位）、壁纸与自定义 CSS 编辑器、模块独立开关与配额引擎切换
5. **底栏棱镜微胶囊**：512K 上下文进度 + 缓存命中率 + 剩余配额与 1s 重置倒计时 + 快捷切主题/唤起 Dock
6. **干净对话流与代码块美化**：弱化冗杂边框、柔和翡翠左侧条 Diff 样式、长代码块吸顶标题栏 + 一键折叠、流式输出防抢焦点
7. **本地只读静态/视频壁纸**：JPG/PNG/WebP/GIF/AVIF/MP4/WebM + 对话遮罩透明度（0%–100%）+ 失焦自动暂停 + 严格本地目录与魔数安全校验
8. **侧栏会话双模式无损拖拽排序**：0 React DOM 移动（兼容普通 Flex `order` 与 AGY 2.42+ 虚拟滚动 `translateY` 重映射）
9. **空态首页数据看板 & 轻量 `0/1` 背景动效**：保留现有成果并纳入独立可开关通道
10. **桌宠（Mascot）空扩展分支**：预留独立通道槽位与 Dock 可隐藏空标签接口，后续随时可接

### 明确砍掉的模块
- ❌ `periodic-picker`（2D 元素周期表 / 3D WebGL 机械键盘模型选择器）
- ❌ `host-i18n`（强行正则替换宿主 UI 文本）
- ❌ `thought-translator`（外接第三方 LLM API 思考链翻译）
- ❌ Steam Wallpaper Engine + WGC 录屏管线
- ❌ 官方 MCP App 独立看板入口（改为纯 Sidecar + 右侧 Prism Dock）
