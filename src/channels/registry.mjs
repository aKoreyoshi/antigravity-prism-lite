import {
  AMBIENT_RUNTIME_PATH,
  CAPSULE_RUNTIME_PATH,
  COMPOSER_DRAFTS_RUNTIME_PATH,
  CONVERSATION_RUNTIME_PATH,
  DOCK_RUNTIME_PATH,
  MASCOT_RUNTIME_PATH,
  SIDEBAR_REORDER_RUNTIME_PATH,
  WALLPAPER_RUNTIME_PATH,
  WELCOME_RUNTIME_PATH,
} from '../shared/paths.mjs';

/**
 * Declarative on-demand channel registry (Single Source of Truth).
 * Disabled channels incur 0 B injection overhead and execute explicit teardown when toggled off.
 */
export const CHANNEL_REGISTRY = Object.freeze([
  Object.freeze({
    id: 'dock',
    tier: 'core',
    alwaysOn: true,
    label: '右侧 Prism Dock',
    description: '标题栏触发按钮与 Alt+Shift+P 右侧抽屉中枢',
    runtimePath: DOCK_RUNTIME_PATH,
    globalKey: '__prismDockController',
    shouldEnable: () => true,
  }),
  Object.freeze({
    id: 'capsule',
    tier: 'core',
    alwaysOn: false,
    label: '底栏棱镜微胶囊',
    description: '输入框底栏实时 512K 上下文、配额与 1s 重置倒计时',
    runtimePath: CAPSULE_RUNTIME_PATH,
    globalKey: '__prismCapsuleController',
    shouldEnable: (s) => s?.channels?.capsule !== false,
  }),
  Object.freeze({
    id: 'composer-drafts',
    tier: 'interaction',
    alwaysOn: false,
    label: '输入框跨重启草稿记忆',
    description: '按会话自动持久化输入框未发送文本，关闭客户端重开后无感恢复',
    runtimePath: COMPOSER_DRAFTS_RUNTIME_PATH,
    globalKey: '__prismComposerDraftsController',
    shouldEnable: (s) => s?.channels?.composerDrafts !== false,
  }),
  Object.freeze({
    id: 'conversation',
    tier: 'visual',
    alwaysOn: false,
    label: '干净对话流与代码块美化',
    description: '柔和 Diff 翡翠左侧条、长代码块吸顶折叠、流式输出防抢焦点',
    runtimePath: CONVERSATION_RUNTIME_PATH,
    globalKey: '__prismConversationController',
    shouldEnable: (s) => Boolean(
      s?.channels?.conversationPolish || s?.channels?.codeBlockCollapse || s?.channels?.focusGuard,
    ),
  }),
  Object.freeze({
    id: 'wallpaper',
    tier: 'studio',
    alwaysOn: false,
    label: '本地静态 / 视频壁纸',
    description: '只读本地图片或 MP4/WebM 循环壁纸 + 遮罩透明度 + 失焦暂停',
    runtimePath: WALLPAPER_RUNTIME_PATH,
    globalKey: '__prismWallpaperController',
    shouldEnable: (s) => Boolean(s?.channels?.wallpaper && s?.wallpaper?.sourcePath),
  }),
  Object.freeze({
    id: 'sidebar-reorder',
    tier: 'interaction',
    alwaysOn: false,
    label: '侧栏会话无损拖拽排序',
    description: '0 React DOM 移动，兼容普通 Flex 与虚拟列表拖拽排布',
    runtimePath: SIDEBAR_REORDER_RUNTIME_PATH,
    globalKey: '__prismSidebarReorderController',
    shouldEnable: (s) => s?.channels?.sidebarReorder !== false,
  }),
  Object.freeze({
    id: 'welcome-card',
    tier: 'studio',
    alwaysOn: false,
    label: '空态首页数据看板',
    description: '新对话首屏 6 宫格统计、26 周活跃热力图与配额概览',
    runtimePath: WELCOME_RUNTIME_PATH,
    globalKey: '__prismWelcomeCardController',
    shouldEnable: (s) => s?.channels?.welcomeCard !== false,
  }),
  Object.freeze({
    id: 'ambient',
    tier: 'studio',
    alwaysOn: false,
    label: '空态 0/1 扩散波纹背景',
    description: '仅新对话首屏出现的轻量波纹字阵，静止 0 耗电',
    runtimePath: AMBIENT_RUNTIME_PATH,
    globalKey: '__prismAmbientController',
    shouldEnable: (s) => s?.channels?.ambient !== false && !(s?.channels?.wallpaper && s?.wallpaper?.sourcePath),
  }),
  Object.freeze({
    id: 'mascot',
    tier: 'extension',
    alwaysOn: false,
    placeholder: true,
    label: '桌宠扩展槽（预留）',
    description: '预留空白扩展通道接口，后续可无缝接入自定义桌宠模块',
    runtimePath: MASCOT_RUNTIME_PATH,
    globalKey: '__prismMascotController',
    shouldEnable: (s) => Boolean(s?.channels?.mascot),
  }),
]);

export function getChannelById(id) {
  return CHANNEL_REGISTRY.find((c) => c.id === id) || null;
}

export function resolveEnabledChannelIds(settings) {
  return CHANNEL_REGISTRY.filter((ch) => ch.shouldEnable(settings)).map((ch) => ch.id);
}

export function buildChannelTeardownExpression(channel) {
  const key = JSON.stringify(channel.globalKey);
  return `(() => {
    try {
      const ctrl = window[${key}];
      if (ctrl && typeof ctrl.teardown === 'function') ctrl.teardown();
      delete window[${key}];
    } catch {}
  })();`;
}
