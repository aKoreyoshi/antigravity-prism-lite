import fs from 'node:fs';
import path from 'node:path';

export const MAX_CUSTOM_CSS_BYTES = 64 * 1024;
export const QUOTA_ENGINES = Object.freeze(['agy-cli', 'renderer-proxy']);
export const RADIUS_SCALES = Object.freeze(['compact', 'default', 'rounded']);
export const PERF_MODES = Object.freeze(['auto', 'performance', 'balanced', 'quality']);
export const DOCK_TABS = Object.freeze(['themes', 'appearance', 'wallpaper', 'modules', 'mascot']);
export const WALLPAPER_FITS = Object.freeze(['cover', 'contain']);
export const WALLPAPER_MASK_MODES = Object.freeze(['fade', 'uniform']);
export const WALLPAPER_SCOPES = Object.freeze(['home', 'main', 'full']);
export const WALLPAPER_POSITIONS = Object.freeze(['top', 'center', 'bottom']);
export const ACCENT_PRESETS = Object.freeze([
  '',
  '#60A5FA',
  '#34D399',
  '#F59E0B',
  '#A78BFA',
  '#FB7185',
  '#38BDF8',
]);

export const DEFAULT_APPEARANCE = Object.freeze({
  radiusScale: 'default',
  glassBlur: 16,
  accentOverride: '',
  fontScale: 100,
  perfMode: 'auto',
});

export const DEFAULT_CHANNELS = Object.freeze({
  capsule: true,
  conversationPolish: true,
  codeBlockCollapse: true,
  focusGuard: true,
  composerDrafts: true,
  wallpaper: false,
  sidebarReorder: true,
  welcomeCard: true,
  ambient: true,
  mascot: false,
});

export const DEFAULT_WALLPAPER = Object.freeze({
  sourcePath: '',
  maskMode: 'fade',
  fadeReach: 85,
  mediaOpacity: 1,
  scope: 'full',
  position: 'center',
  scrimOpacity: 0,
  blurPx: 0,
  fit: 'cover',
  pauseWhenHidden: true,
});

export const DEFAULT_SETTINGS = Object.freeze({
  settingsSchemaVersion: 6,
  activeThemeId: 'obsidian-night',
  lastPluginThemeId: 'obsidian-night',
  quotaEngine: 'renderer-proxy',
  appearance: DEFAULT_APPEARANCE,
  channels: DEFAULT_CHANNELS,
  wallpaper: DEFAULT_WALLPAPER,
  customCssEnabled: true,
  capsulePosition: 'composer-inline',
  capsuleExpanded: false,
  dockPinned: false,
  dockWidth: 408,
  dockTab: 'themes',
  showWelcomeCard: true,
  cursorAmbient: true,
  welcomeDefaultTab: 'overview',
  welcomeDefaultRange: 'all',
  sidebarOrder: [],
  sidebarPinned: [],
  promptRelaunchOnBareLaunch: true,
  autoRelaunchOnBareLaunch: false,
  cooldownSeconds: 60,
});

const SAFE_HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export function ensureDirSync(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

export function readJsonSafe(filePath, fallback = null) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf8');
    if (!raw.trim()) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function writeJsonAtomicSync(filePath, value) {
  const dir = path.dirname(filePath);
  ensureDirSync(dir);
  const tmpFile = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  const payload = JSON.stringify(value, null, 2);
  fs.writeFileSync(tmpFile, payload, { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmpFile, filePath);
}

export function readTextFileSafe(filePath, maxBytes = MAX_CUSTOM_CSS_BYTES) {
  try {
    if (!filePath || !fs.existsSync(filePath)) return '';
    const stat = fs.statSync(filePath);
    if (!stat.isFile() || stat.size > maxBytes) return '';
    return fs.readFileSync(filePath, 'utf8');
  } catch {
    return '';
  }
}

export function writeTextAtomicSync(filePath, content, maxBytes = MAX_CUSTOM_CSS_BYTES) {
  const text = String(content ?? '');
  if (Buffer.byteLength(text, 'utf8') > maxBytes) {
    throw new Error(`Text payload exceeds limit of ${maxBytes} bytes`);
  }
  const dir = path.dirname(filePath);
  ensureDirSync(dir);
  const tmpFile = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpFile, text, { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmpFile, filePath);
  return text;
}

function clamp(val, min, max, fallback) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function sanitizeStringArray(arr, maxLen = 400) {
  if (!Array.isArray(arr)) return [];
  const seen = new Set();
  const out = [];
  for (const item of arr) {
    const s = typeof item === 'string' ? item.trim() : '';
    if (!s || s.length > 128 || seen.has(s)) continue;
    seen.add(s);
    out.push(s);
    if (out.length >= maxLen) break;
  }
  return out;
}

export function normalizeSettings(raw) {
  const stored = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const prevVersion = Number(stored.settingsSchemaVersion) || 1;

  const rawAppearance = stored.appearance && typeof stored.appearance === 'object' ? stored.appearance : {};
  const rawChannels = stored.channels && typeof stored.channels === 'object' ? stored.channels : {};
  const rawWallpaper = stored.wallpaper && typeof stored.wallpaper === 'object' ? stored.wallpaper : {};

  // Smoothly migrate v1/v2 flat booleans into v3 channels
  const welcomeCardEnabled = rawChannels.welcomeCard !== undefined
    ? Boolean(rawChannels.welcomeCard)
    : (stored.showWelcomeCard !== undefined ? Boolean(stored.showWelcomeCard) : DEFAULT_CHANNELS.welcomeCard);
  const ambientEnabled = rawChannels.ambient !== undefined
    ? Boolean(rawChannels.ambient)
    : (stored.cursorAmbient !== undefined ? Boolean(stored.cursorAmbient) : DEFAULT_CHANNELS.ambient);

  const appearance = {
    radiusScale: RADIUS_SCALES.includes(rawAppearance.radiusScale) ? rawAppearance.radiusScale : DEFAULT_APPEARANCE.radiusScale,
    glassBlur: Math.round(clamp(rawAppearance.glassBlur, 0, 24, DEFAULT_APPEARANCE.glassBlur)),
    accentOverride: typeof rawAppearance.accentOverride === 'string' && SAFE_HEX_COLOR_RE.test(rawAppearance.accentOverride.trim())
      ? rawAppearance.accentOverride.trim().toUpperCase()
      : '',
    fontScale: Math.round(clamp(rawAppearance.fontScale, 90, 115, DEFAULT_APPEARANCE.fontScale)),
    perfMode: PERF_MODES.includes(rawAppearance.perfMode) ? rawAppearance.perfMode : DEFAULT_APPEARANCE.perfMode,
  };

  const channels = {
    capsule: rawChannels.capsule !== undefined ? Boolean(rawChannels.capsule) : DEFAULT_CHANNELS.capsule,
    conversationPolish: rawChannels.conversationPolish !== undefined ? Boolean(rawChannels.conversationPolish) : DEFAULT_CHANNELS.conversationPolish,
    codeBlockCollapse: rawChannels.codeBlockCollapse !== undefined ? Boolean(rawChannels.codeBlockCollapse) : DEFAULT_CHANNELS.codeBlockCollapse,
    focusGuard: rawChannels.focusGuard !== undefined ? Boolean(rawChannels.focusGuard) : DEFAULT_CHANNELS.focusGuard,
    composerDrafts: rawChannels.composerDrafts !== undefined ? Boolean(rawChannels.composerDrafts) : DEFAULT_CHANNELS.composerDrafts,
    wallpaper: rawChannels.wallpaper !== undefined ? Boolean(rawChannels.wallpaper) : DEFAULT_CHANNELS.wallpaper,
    sidebarReorder: rawChannels.sidebarReorder !== undefined ? Boolean(rawChannels.sidebarReorder) : DEFAULT_CHANNELS.sidebarReorder,
    welcomeCard: welcomeCardEnabled,
    ambient: ambientEnabled,
    mascot: rawChannels.mascot !== undefined ? Boolean(rawChannels.mascot) : DEFAULT_CHANNELS.mascot,
  };

  const migrateLegacyScrim = stored.settingsSchemaVersion !== undefined && prevVersion < 4;
  const migrateScopeToFull = stored.settingsSchemaVersion !== undefined && prevVersion < 6;
  const wallpaper = {
    sourcePath: typeof rawWallpaper.sourcePath === 'string' ? rawWallpaper.sourcePath.trim().slice(0, 1024) : '',
    maskMode: WALLPAPER_MASK_MODES.includes(rawWallpaper.maskMode) ? rawWallpaper.maskMode : DEFAULT_WALLPAPER.maskMode,
    fadeReach: Math.round(clamp(rawWallpaper.fadeReach, 45, 100, DEFAULT_WALLPAPER.fadeReach)),
    mediaOpacity: Math.round(clamp(rawWallpaper.mediaOpacity, 0.2, 1, DEFAULT_WALLPAPER.mediaOpacity) * 100) / 100,
    scope: migrateScopeToFull
      ? 'full'
      : (WALLPAPER_SCOPES.includes(rawWallpaper.scope) ? rawWallpaper.scope : DEFAULT_WALLPAPER.scope),
    position: WALLPAPER_POSITIONS.includes(rawWallpaper.position) ? rawWallpaper.position : DEFAULT_WALLPAPER.position,
    scrimOpacity: migrateLegacyScrim
      ? 0
      : Math.round(clamp(rawWallpaper.scrimOpacity, 0, 1, DEFAULT_WALLPAPER.scrimOpacity) * 100) / 100,
    blurPx: migrateLegacyScrim
      ? 0
      : Math.round(clamp(rawWallpaper.blurPx, 0, 24, DEFAULT_WALLPAPER.blurPx)),
    fit: WALLPAPER_FITS.includes(rawWallpaper.fit) ? rawWallpaper.fit : DEFAULT_WALLPAPER.fit,
    pauseWhenHidden: rawWallpaper.pauseWhenHidden !== undefined ? Boolean(rawWallpaper.pauseWhenHidden) : DEFAULT_WALLPAPER.pauseWhenHidden,
  };

  let capsulePosition = ['composer-inline', 'top-right'].includes(stored.capsulePosition)
    ? stored.capsulePosition
    : DEFAULT_SETTINGS.capsulePosition;
  if (prevVersion < 2) {
    capsulePosition = 'composer-inline';
  }

  // Strict mutual exclusivity: Custom Wallpaper mode disables plugin themes so
  // native Antigravity Light/Dark polarity works cleanly without theme conflicts.
  let activeThemeId = typeof stored.activeThemeId === 'string' && stored.activeThemeId.trim()
    ? stored.activeThemeId.trim()
    : DEFAULT_SETTINGS.activeThemeId;
  let lastPluginThemeId = typeof stored.lastPluginThemeId === 'string' && stored.lastPluginThemeId.trim()
    ? stored.lastPluginThemeId.trim()
    : (activeThemeId !== 'official-default' ? activeThemeId : DEFAULT_SETTINGS.lastPluginThemeId);
  if (channels.wallpaper) {
    if (activeThemeId !== 'official-default') {
      lastPluginThemeId = activeThemeId;
    }
    activeThemeId = 'official-default';
  }

  return {
    settingsSchemaVersion: 6,
    activeThemeId,
    lastPluginThemeId,
    quotaEngine: QUOTA_ENGINES.includes(stored.quotaEngine)
      ? stored.quotaEngine
      : DEFAULT_SETTINGS.quotaEngine,
    appearance,
    channels,
    wallpaper,
    customCssEnabled: stored.customCssEnabled !== undefined ? Boolean(stored.customCssEnabled) : DEFAULT_SETTINGS.customCssEnabled,
    capsulePosition,
    capsuleExpanded: Boolean(stored.capsuleExpanded),
    dockPinned: Boolean(stored.dockPinned),
    dockWidth: Math.round(clamp(stored.dockWidth, 340, 560, DEFAULT_SETTINGS.dockWidth)),
    dockTab: DOCK_TABS.includes(stored.dockTab) ? stored.dockTab : DEFAULT_SETTINGS.dockTab,
    // Keep legacy mirrors in sync for backwards compatibility
    showWelcomeCard: channels.welcomeCard,
    cursorAmbient: channels.ambient,
    welcomeDefaultTab: ['overview', 'models', 'quota'].includes(stored.welcomeDefaultTab)
      ? stored.welcomeDefaultTab
      : DEFAULT_SETTINGS.welcomeDefaultTab,
    welcomeDefaultRange: ['all', '30d', '7d'].includes(stored.welcomeDefaultRange)
      ? stored.welcomeDefaultRange
      : DEFAULT_SETTINGS.welcomeDefaultRange,
    sidebarOrder: sanitizeStringArray(stored.sidebarOrder, 400),
    sidebarPinned: sanitizeStringArray(stored.sidebarPinned, 64),
    promptRelaunchOnBareLaunch: stored.promptRelaunchOnBareLaunch !== undefined
      ? Boolean(stored.promptRelaunchOnBareLaunch)
      : DEFAULT_SETTINGS.promptRelaunchOnBareLaunch,
    autoRelaunchOnBareLaunch: Boolean(stored.autoRelaunchOnBareLaunch),
    cooldownSeconds: Math.round(clamp(stored.cooldownSeconds, 60, 300, DEFAULT_SETTINGS.cooldownSeconds)),
  };
}

export function loadSettings(settingsFile) {
  return normalizeSettings(readJsonSafe(settingsFile, {}));
}

export function saveSettings(settingsFile, partial) {
  const current = loadSettings(settingsFile);
  const patch = partial && typeof partial === 'object' ? partial : {};
  const merged = {
    ...current,
    ...patch,
    appearance: patch.appearance ? { ...current.appearance, ...patch.appearance } : current.appearance,
    channels: patch.channels ? { ...current.channels, ...patch.channels } : current.channels,
    wallpaper: patch.wallpaper ? { ...current.wallpaper, ...patch.wallpaper } : current.wallpaper,
  };
  // Enforce mutual exclusivity and remember/restore latest theme & wallpaper state:
  // - Enabling wallpaper remembers the current plugin theme in lastPluginThemeId and switches to official-default
  // - Disabling wallpaper (without explicitly picking another theme) automatically restores lastPluginThemeId
  // - Selecting a theme disables wallpaper (preserving all wallpaper settings) and updates lastPluginThemeId
  const explicitTheme = typeof patch.activeThemeId === 'string' && patch.activeThemeId.trim()
    ? patch.activeThemeId.trim()
    : '';
  if (patch.channels?.wallpaper === true) {
    if (current.activeThemeId && current.activeThemeId !== 'official-default') {
      merged.lastPluginThemeId = current.activeThemeId;
    }
    merged.activeThemeId = 'official-default';
  } else if (patch.channels?.wallpaper === false && !explicitTheme) {
    if (current.channels?.wallpaper) {
      merged.activeThemeId = current.lastPluginThemeId || DEFAULT_SETTINGS.lastPluginThemeId;
    }
  } else if (explicitTheme) {
    merged.lastPluginThemeId = explicitTheme;
    if (explicitTheme !== 'official-default') {
      merged.channels = { ...merged.channels, wallpaper: false };
    }
  }
  // Mirror legacy keys if caller patched them directly
  if (typeof patch.showWelcomeCard === 'boolean' && (!patch.channels || patch.channels.welcomeCard === undefined)) {
    merged.channels = { ...merged.channels, welcomeCard: patch.showWelcomeCard };
  }
  if (typeof patch.cursorAmbient === 'boolean' && (!patch.channels || patch.channels.ambient === undefined)) {
    merged.channels = { ...merged.channels, ambient: patch.cursorAmbient };
  }
  const normalized = normalizeSettings(merged);
  writeJsonAtomicSync(settingsFile, normalized);
  return normalized;
}
