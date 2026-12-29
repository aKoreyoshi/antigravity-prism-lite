import { execFile } from 'node:child_process';
import fs from 'node:fs';
import { CdpThemeInjector } from '../../src/cdp/injector.mjs';
import { ComposerDraftStore } from '../../src/drafts/store.mjs';
import { RelaunchGuard } from '../../src/platform/relaunch-guard.mjs';
import { AgyCliProvider } from '../../src/quota/agy-cli-provider.mjs';
import { RendererProxyQuotaProvider } from '../../src/quota/renderer-proxy-provider.mjs';
import { QuotaStore } from '../../src/quota/store.mjs';
import { resolveDataFiles } from '../../src/shared/paths.mjs';
import {
  ensureDirSync,
  loadSettings,
  readJsonSafe,
  readTextFileSafe,
  saveSettings,
  writeTextAtomicSync,
} from '../../src/shared/state-io.mjs';
import { TelemetryAggregator } from '../../src/telemetry/insights-aggregator.mjs';
import {
  compileThemeCss,
  getThemeById,
  loadFeaturedThemes,
  resolveThemeForHostPolarity,
  sanitizeCustomCss,
} from '../../src/theme-engine/loader.mjs';
import { LocalWallpaperAssetServer } from '../../src/wallpaper/asset-server.mjs';

const RECONNECT_INTERVAL_MS = 8_000;
const ACTIVE_FALLBACK_QUOTA_MS = 2 * 60 * 1000;
const TELEMETRY_PERIODIC_MS = 60_000;

function openNativeMediaFileDialog() {
  return new Promise((resolve) => {
    if (process.platform !== 'win32') {
      resolve('');
      return;
    }
    const psScript = [
      'Add-Type -AssemblyName System.Windows.Forms;',
      '$dlg = New-Object System.Windows.Forms.OpenFileDialog;',
      '$dlg.Title = "选择 Prism Lite 本地图片壁纸";',
      '$dlg.Filter = "图片文件 (*.jpg;*.jpeg;*.png;*.webp;*.gif;*.avif)|*.jpg;*.jpeg;*.png;*.webp;*.gif;*.avif";',
      '$dlg.CheckFileExists = $true;',
      '$dlg.Multiselect = $false;',
      'if ($dlg.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) { Write-Output $dlg.FileName }',
    ].join(' ');
    execFile('powershell.exe', ['-NoProfile', '-STA', '-Command', psScript], { timeout: 120_000 }, (err, stdout) => {
      if (err) return resolve('');
      resolve(String(stdout || '').trim());
    });
  });
}

async function startDaemon() {
  const files = resolveDataFiles();
  ensureDirSync(files.dataDir);

  let settings = loadSettings(files.settingsFile);
  let themes = loadFeaturedThemes();
  let customCssRaw = readTextFileSafe(files.customCssFile);
  let telemetrySnapshot = null;
  let activeTranscriptPath = null;
  let lastSignalTs = 0;
  let wallpaperStatus = null;
  let shortcutSyncNote = '';

  const telemetry = new TelemetryAggregator({ cacheFile: files.telemetryCacheFile });
  const wallpaperServer = new LocalWallpaperAssetServer();
  const draftStore = new ComposerDraftStore({ filePath: files.composerDraftsFile });

  const injector = new CdpThemeInjector({
    onAction: handleUiAction,
    onPageLoad: async () => {
      await syncAllToPageSafe();
    },
    onDisconnect: () => {
      // Quietly await next loopback discovery cycle
    },
  });

  const relaunchGuard = new RelaunchGuard({
    ledgerFile: files.patchedShortcutsFile,
    isConnected: () => injector.connected,
    getSettings: () => settings,
  });

  const quotaStore = new QuotaStore({
    providers: {
      'agy-cli': new AgyCliProvider(),
      'renderer-proxy': new RendererProxyQuotaProvider({
        invokeRenderer: (expr) => injector.evaluateReadOnly(expr),
      }),
    },
    activeEngine: settings.quotaEngine,
    cacheFile: files.quotaCacheFile,
    cooldownMs: settings.cooldownSeconds * 1000,
    onChange: () => {
      pushStateSafe();
    },
  });

  function buildUiState() {
    const rawDesc = settings.channels?.wallpaper ? wallpaperServer.getMediaDescriptor() : null;
    // Keep high-frequency state payload tiny (omit large base64 dataUrl; pushed once via pushWallpaperMedia)
    const wpDescriptor = rawDesc
      ? {
          url: rawDesc.url,
          mediaType: rawDesc.mediaType,
          mimeType: rawDesc.mimeType,
          fileName: rawDesc.fileName,
          sourcePath: rawDesc.sourcePath,
        }
      : null;
    return {
      settings,
      themes: themes.map((t) => ({
        id: t.id,
        name: t.name,
        shortName: t.shortName,
        collection: t.collection,
        surfaceStyle: t.surfaceStyle,
        mode: t.mode,
        description: t.description,
        preview: t.preview,
        tokens: t.tokens,
        heatScale: t.heatScale,
      })),
      customCss: customCssRaw,
      wallpaperMedia: wpDescriptor,
      wallpaperStatus,
      shortcutSyncNote,
      composerDrafts: settings.channels?.composerDrafts !== false ? draftStore.getAll() : {},
      quota: quotaStore.getSnapshot(),
      telemetry: telemetrySnapshot,
    };
  }

  async function pushWallpaperMediaSafe() {
    if (!injector.connected) return;
    try {
      const desc = settings.channels?.wallpaper ? wallpaperServer.getMediaDescriptor() : null;
      await injector.pushWallpaperMedia(desc);
    } catch {
      // Ignore transient CDP error
    }
  }

  async function syncWallpaperServer() {
    if (!settings.channels?.wallpaper || !settings.wallpaper?.sourcePath) {
      await wallpaperServer.stop();
      wallpaperStatus = null;
      return;
    }
    const res = await wallpaperServer.setMediaFile(settings.wallpaper.sourcePath);
    if (res.ok && res.descriptor) {
      wallpaperStatus = {
        fileName: res.descriptor.fileName,
        mediaType: res.descriptor.mediaType,
        error: null,
      };
    } else {
      wallpaperStatus = {
        fileName: null,
        mediaType: null,
        error: res.error || 'wallpaper_load_failed',
      };
    }
  }

  async function applyActiveThemeSafe() {
    if (!injector.connected) return;
    try {
      const theme = getThemeById(settings.activeThemeId);
      const css = compileThemeCss(theme, undefined, { appearance: settings.appearance });
      await injector.applyThemeCss(theme.id, css, theme.mode, settings.appearance);
      const effectiveCustomCss = settings.customCssEnabled ? sanitizeCustomCss(customCssRaw) : '';
      await injector.applyCustomCss(effectiveCustomCss);
    } catch {
      // Ignore transient CDP error during page reload
    }
  }

  async function pushStateSafe() {
    if (!injector.connected) return;
    try {
      await injector.pushState(buildUiState());
    } catch {
      // Ignore transient CDP error during navigation
    }
  }

  async function syncAllToPageSafe() {
    if (!injector.connected) return;
    try {
      await syncWallpaperServer();
      await injector.syncChannels(settings);
      await applyActiveThemeSafe();
      await pushWallpaperMediaSafe();
      await pushStateSafe();
    } catch {
      // Ignore transient CDP error during navigation
    }
  }

  async function handleUiAction(action) {
    if (!action || typeof action !== 'object') return;
    switch (action.type) {
      case 'set_theme': {
        if (typeof action.themeId === 'string') {
          themes = loadFeaturedThemes();
          const chosen = getThemeById(action.themeId);
          // Mutually exclusive: picking any theme (or resetting to official default) disables wallpaper
          settings = saveSettings(files.settingsFile, {
            activeThemeId: chosen.id,
            channels: { wallpaper: false },
          });
          await syncWallpaperServer();
          await injector.syncChannels(settings);
          await applyActiveThemeSafe();
          await pushWallpaperMediaSafe();
          await pushStateSafe();
        }
        break;
      }
      case 'set_appearance': {
        if (action.patch && typeof action.patch === 'object') {
          settings = saveSettings(files.settingsFile, { appearance: action.patch });
          await applyActiveThemeSafe();
          await pushStateSafe();
        }
        break;
      }
      case 'set_channel': {
        if (typeof action.channel === 'string' && Object.prototype.hasOwnProperty.call(settings.channels, action.channel)) {
          const enabled = Boolean(action.enabled);
          settings = saveSettings(files.settingsFile, {
            channels: { [action.channel]: enabled },
          });
          await syncWallpaperServer();
          await injector.syncChannels(settings);
          if (action.channel === 'wallpaper') {
            await applyActiveThemeSafe();
          }
          await pushWallpaperMediaSafe();
          await pushStateSafe();
        }
        break;
      }
      case 'set_dock_prefs': {
        const patch = {};
        if (typeof action.pinned === 'boolean') patch.dockPinned = action.pinned;
        if (typeof action.tab === 'string') patch.dockTab = action.tab;
        if (typeof action.width === 'number') patch.dockWidth = action.width;
        if (Object.keys(patch).length > 0) {
          settings = saveSettings(files.settingsFile, patch);
          await pushStateSafe();
        }
        break;
      }
      case 'set_wallpaper': {
        const wpPatch = action.patch && typeof action.patch === 'object' ? action.patch : {};
        const nextPartial = { wallpaper: wpPatch };
        if (typeof action.enable === 'boolean') {
          nextPartial.channels = { wallpaper: action.enable };
        }
        settings = saveSettings(files.settingsFile, nextPartial);
        await syncWallpaperServer();
        await injector.syncChannels(settings);
        if (typeof action.enable === 'boolean') {
          await applyActiveThemeSafe();
        }
        await pushWallpaperMediaSafe();
        await pushStateSafe();
        break;
      }
      case 'set_native_theme_mode': {
        if (action.mode === 'light' || action.mode === 'dark' || action.mode === 'system') {
          await injector.setNativeThemeMode(action.mode);
          await pushStateSafe();
        }
        break;
      }
      case 'host_theme_polarity_changed': {
        if (action.mode === 'light' || action.mode === 'dark') {
          const nextThemeId = resolveThemeForHostPolarity(
            action.mode,
            settings.activeThemeId,
            Boolean(settings.channels?.wallpaper),
          );
          if (nextThemeId && nextThemeId !== settings.activeThemeId) {
            settings = saveSettings(files.settingsFile, { activeThemeId: nextThemeId });
            await applyActiveThemeSafe();
            await pushStateSafe();
          }
        }
        break;
      }
      case 'pick_wallpaper_file': {
        const picked = await openNativeMediaFileDialog();
        if (picked) {
          settings = saveSettings(files.settingsFile, {
            wallpaper: { sourcePath: picked },
            channels: { wallpaper: true },
          });
          await syncWallpaperServer();
          await injector.syncChannels(settings);
          await applyActiveThemeSafe();
          await pushWallpaperMediaSafe();
          await pushStateSafe();
        }
        break;
      }
      case 'save_custom_css': {
        try {
          customCssRaw = writeTextAtomicSync(files.customCssFile, String(action.css ?? ''));
          await applyActiveThemeSafe();
          await pushStateSafe();
        } catch {
          // Ignore oversized payload
        }
        break;
      }
      case 'set_custom_css_enabled': {
        settings = saveSettings(files.settingsFile, { customCssEnabled: Boolean(action.enabled) });
        await applyActiveThemeSafe();
        await pushStateSafe();
        break;
      }
      case 'set_quota_engine': {
        if (action.engine === 'agy-cli' || action.engine === 'renderer-proxy') {
          settings = saveSettings(files.settingsFile, { quotaEngine: action.engine });
          quotaStore.setEngine(settings.quotaEngine);
          await pushStateSafe();
          quotaStore.requestRefresh({ reason: 'engine_switch', manual: true });
        }
        break;
      }
      case 'set_sidebar_order': {
        if (Array.isArray(action.order)) {
          settings = saveSettings(files.settingsFile, { sidebarOrder: action.order });
          await pushStateSafe();
        }
        break;
      }
      case 'reset_sidebar_order': {
        settings = saveSettings(files.settingsFile, { sidebarOrder: [], sidebarPinned: [] });
        await pushStateSafe();
        break;
      }
      case 'set_capsule_expanded': {
        settings = saveSettings(files.settingsFile, { capsuleExpanded: Boolean(action.expanded) });
        if (settings.capsuleExpanded) {
          quotaStore.requestRefresh({ reason: 'capsule_open' });
        }
        await pushStateSafe();
        break;
      }
      case 'set_show_welcome_card': {
        settings = saveSettings(files.settingsFile, {
          showWelcomeCard: Boolean(action.enabled),
          channels: { welcomeCard: Boolean(action.enabled) },
        });
        await injector.syncChannels(settings);
        await pushStateSafe();
        break;
      }
      case 'set_cursor_ambient': {
        settings = saveSettings(files.settingsFile, {
          cursorAmbient: Boolean(action.enabled),
          channels: { ambient: Boolean(action.enabled) },
        });
        await injector.syncChannels(settings);
        await pushStateSafe();
        break;
      }
      case 'set_capsule_position': {
        if (['composer-inline', 'top-right'].includes(action.position)) {
          settings = saveSettings(files.settingsFile, { capsulePosition: action.position });
          await pushStateSafe();
        }
        break;
      }
      case 'set_welcome_prefs': {
        const patch = {};
        if (['overview', 'models', 'quota'].includes(action.tab)) patch.welcomeDefaultTab = action.tab;
        if (['all', '30d', '7d'].includes(action.range)) patch.welcomeDefaultRange = action.range;
        if (Object.keys(patch).length > 0) {
          settings = saveSettings(files.settingsFile, patch);
          await pushStateSafe();
        }
        break;
      }
      case 'set_relaunch_prefs': {
        const patch = {};
        if (typeof action.prompt === 'boolean') patch.promptRelaunchOnBareLaunch = action.prompt;
        if (typeof action.auto === 'boolean') patch.autoRelaunchOnBareLaunch = action.auto;
        if (Object.keys(patch).length > 0) {
          settings = saveSettings(files.settingsFile, patch);
          await pushStateSafe();
        }
        break;
      }
      case 'sync_shortcuts_now': {
        const res = await relaunchGuard.syncShortcuts(true);
        if (res) {
          const total = (res.patched?.length || 0) + (res.alreadyOk?.length || 0);
          shortcutSyncNote = res.patched?.length > 0
            ? `已自动修补 ${res.patched.length} 个原版快捷方式（共 ${total} 个已就绪）`
            : total > 0
              ? `全部 ${total} 个原版快捷方式均已就绪`
              : '未在桌面/开始菜单/任务栏找到 Antigravity 快捷方式';
          await pushStateSafe();
        }
        break;
      }
      case 'refresh_quota': {
        await quotaStore.requestRefresh({ reason: 'manual_click', manual: true });
        break;
      }
      case 'soft_refresh_quota': {
        const reason = typeof action.reason === 'string' && action.reason ? action.reason : 'soft';
        quotaStore.requestRefresh({ reason, manual: false });
        break;
      }
      case 'save_composer_draft': {
        if (settings.channels?.composerDrafts !== false && typeof action.key === 'string') {
          draftStore.set(action.key, String(action.text ?? ''));
        }
        break;
      }
      case 'clear_composer_draft': {
        if (typeof action.key === 'string') {
          draftStore.delete(action.key);
        }
        break;
      }
      case 'clear_all_composer_drafts': {
        draftStore.clearAll();
        await pushStateSafe();
        break;
      }
      default:
        break;
    }
  }

  async function refreshTelemetrySafe() {
    try {
      telemetrySnapshot = await telemetry.refresh(activeTranscriptPath);
      await pushStateSafe();
    } catch {
      // Keep running even if local log directory is absent
    }
  }

  async function tryAttachCdp() {
    if (injector.connected) return;
    try {
      const ok = await injector.attach(settings);
      if (ok) {
        await syncAllToPageSafe();
        quotaStore.requestRefresh({ reason: 'cdp_attached' });
      }
    } catch {
      // Non-debug launch or transient Electron startup; silently stay idle
    }
  }

  function pollHookSignal() {
    const signal = readJsonSafe(files.hookSignalFile, null);
    if (!signal || !signal.ts || signal.ts <= lastSignalTs) return;
    lastSignalTs = signal.ts;

    if (typeof signal.transcriptPath === 'string' && signal.transcriptPath.trim()) {
      activeTranscriptPath = signal.transcriptPath.trim();
    }

    if (signal.event === 'turn_start') {
      quotaStore.onTurnStart();
    } else if (signal.event === 'turn_stop') {
      quotaStore.onTurnStop();
      refreshTelemetrySafe();
    }
  }

  function pollExternalSettingsChange() {
    const latest = loadSettings(files.settingsFile);
    if (JSON.stringify(latest) !== JSON.stringify(settings)) {
      settings = latest;
      quotaStore.setEngine(settings.quotaEngine);
      syncAllToPageSafe();
    }
  }

  // Initial startup sequence (all async, non-blocking)
  // Persist normalized v3 settings if migrating from older schema
  settings = saveSettings(files.settingsFile, {});
  await syncWallpaperServer();
  relaunchGuard.syncShortcuts(false);
  refreshTelemetrySafe();
  await tryAttachCdp();
  if (settings.quotaEngine === 'agy-cli') {
    quotaStore.requestRefresh({ reason: 'startup' });
  }

  const reconnectTimer = setInterval(async () => {
    await tryAttachCdp();
    if (!injector.connected) {
      await relaunchGuard.checkBareLaunch();
    }
  }, RECONNECT_INTERVAL_MS);
  const shortcutKeepAliveTimer = setInterval(() => {
    relaunchGuard.syncShortcuts(false);
  }, 30 * 60 * 1000);
  const signalTimer = setInterval(pollHookSignal, 1_500);
  const settingsTimer = setInterval(pollExternalSettingsChange, 3_000);
  const telemetryTimer = setInterval(refreshTelemetrySafe, TELEMETRY_PERIODIC_MS);
  const fallbackQuotaTimer = setInterval(() => {
    if (injector.connected) {
      quotaStore.requestRefresh({ reason: 'active_fallback' });
    }
  }, ACTIVE_FALLBACK_QUOTA_MS);

  async function shutdown() {
    clearInterval(reconnectTimer);
    clearInterval(shortcutKeepAliveTimer);
    clearInterval(signalTimer);
    clearInterval(settingsTimer);
    clearInterval(telemetryTimer);
    clearInterval(fallbackQuotaTimer);
    quotaStore.dispose();
    injector.disconnect();
    await wallpaperServer.stop();
    process.exit(0);
  }

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
  process.on('uncaughtException', () => {
    // Keep sidecar alive on transient socket/fs errors
  });
  process.on('unhandledRejection', () => {
    // Keep sidecar alive on transient async CDP errors
  });
}

startDaemon().catch((err) => {
  process.stderr.write(`[antigravity-prism-lite] daemon error: ${err?.message || err}\n`);
  process.exit(1);
});
