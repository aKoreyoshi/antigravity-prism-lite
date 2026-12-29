import fs from 'node:fs';
import path from 'node:path';
import { HOST_ADAPTER_CSS_PATH, THEMES_DIR } from '../shared/paths.mjs';
import { DEFAULT_APPEARANCE, MAX_CUSTOM_CSS_BYTES } from '../shared/state-io.mjs';

export const OFFICIAL_DEFAULT_THEME = Object.freeze({
  id: 'official-default',
  name: '官方默认',
  shortName: '默认',
  collection: 'system',
  surfaceStyle: 'native',
  mode: 'system',
  description: '无损还原 Google Antigravity 官方原版外观',
  preview: ['#18181B', '#27272A', '#3B82F6'],
  tokens: null,
  heatScale: null,
});

/**
 * Curated 4 featured themes shown in the Dock selector (2 dark + 2 light):
 * 黑曜深蓝 / 星釉深夜 / 晴空水晶 / 丁香薄荷.
 * All remaining theme JSON definitions stay preserved in themes/ for future expansion.
 */
export const FEATURED_THEME_IDS = Object.freeze([
  'obsidian-night',
  'ceramic-deep-night',
  'daylight-crystal',
  'ceramic-lilac-mint',
]);

export const DEFAULT_DARK_THEME_ID = 'obsidian-night';
export const DEFAULT_LIGHT_THEME_ID = 'daylight-crystal';

/**
 * Resolves the target plugin theme when the user switches Antigravity's own native
 * Appearance Light/Dark mode while a plugin theme is active:
 * - Native Light -> daylight-crystal (晴空水晶)
 * - Native Dark  -> obsidian-night (黑曜深蓝)
 * Returns null if wallpaper mode or official-default is active, or if polarity already matches.
 */
export function resolveThemeForHostPolarity(hostMode, currentThemeId, wallpaperEnabled = false, themesDir = THEMES_DIR) {
  if (wallpaperEnabled) return null;
  if (!currentThemeId || currentThemeId === OFFICIAL_DEFAULT_THEME.id) return null;
  if (hostMode !== 'light' && hostMode !== 'dark') return null;
  const current = getThemeById(currentThemeId, themesDir);
  if (!current || current.id === OFFICIAL_DEFAULT_THEME.id) return null;
  if (current.mode === hostMode) return null;
  return hostMode === 'light' ? DEFAULT_LIGHT_THEME_ID : DEFAULT_DARK_THEME_ID;
}

const REQUIRED_TOKENS = [
  'canvas',
  'sidebar',
  'surface',
  'surfaceSolid',
  'subcard',
  'composer',
  'codeBg',
  'codeText',
  'text',
  'muted',
  'border',
  'accent',
  'accentEnd',
  'accentFg',
  'accentSoft',
  'accentBorder',
  'capsuleBg',
  'capsuleBorder',
  'popoverBg',
  'track',
  'aura',
];

const SAFE_CSS_VALUE_RE = /^[^;{}<>\\]+$/;
const SAFE_HEX_RE = /^#[0-9a-fA-F]{6}$/;

const RADIUS_PRESET_MAP = Object.freeze({
  compact: { sm: '6px', md: '10px', lg: '14px' },
  default: { sm: '8px', md: '14px', lg: '20px' },
  rounded: { sm: '12px', md: '18px', lg: '26px' },
});

export function validateThemeDefinition(theme) {
  if (!theme || typeof theme !== 'object') {
    throw new Error('Theme definition must be a JSON object');
  }
  if (typeof theme.id !== 'string' || !/^[a-z0-9-]+$/.test(theme.id)) {
    throw new Error(`Invalid theme id: ${String(theme.id)}`);
  }
  if (theme.id === OFFICIAL_DEFAULT_THEME.id) {
    throw new Error('Reserved theme id: official-default');
  }
  if (theme.mode !== 'dark' && theme.mode !== 'light') {
    throw new Error(`Theme "${theme.id}" mode must be "dark" or "light"`);
  }
  if (typeof theme.name !== 'string' || !theme.name.trim()) {
    throw new Error(`Theme "${theme.id}" missing name`);
  }
  if (!theme.tokens || typeof theme.tokens !== 'object') {
    throw new Error(`Theme "${theme.id}" missing tokens`);
  }

  for (const key of REQUIRED_TOKENS) {
    const val = theme.tokens[key];
    if (typeof val !== 'string' || !val.trim() || !SAFE_CSS_VALUE_RE.test(val)) {
      throw new Error(`Theme "${theme.id}" has invalid token "${key}"`);
    }
  }

  if (!Array.isArray(theme.heatScale) || theme.heatScale.length !== 5) {
    throw new Error(`Theme "${theme.id}" must define 5 heatScale colors`);
  }
  for (const color of theme.heatScale) {
    if (typeof color !== 'string' || !SAFE_CSS_VALUE_RE.test(color)) {
      throw new Error(`Theme "${theme.id}" has invalid heatScale color`);
    }
  }

  const collection = theme.collection === 'ceramic' ? 'ceramic' : 'classic';
  const surfaceStyle = theme.surfaceStyle === 'matte' ? 'matte' : 'glass';
  const preview = Array.isArray(theme.preview) && theme.preview.length === 3
    ? theme.preview
    : [theme.tokens.canvas, theme.tokens.surfaceSolid, theme.tokens.accent];

  return {
    ...theme,
    collection,
    surfaceStyle,
    preview,
  };
}

export function loadThemes(themesDir = THEMES_DIR) {
  const list = [];
  if (fs.existsSync(themesDir)) {
    const files = fs.readdirSync(themesDir)
      .filter((name) => name.endsWith('.json'))
      .sort((a, b) => a.localeCompare(b));

    for (const file of files) {
      const fullPath = path.join(themesDir, file);
      const parsed = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
      list.push(validateThemeDefinition(parsed));
    }
  }
  // Stable curation order: Classic dark -> Classic light -> Ceramic dark -> Ceramic light
  const orderIndex = [
    'obsidian-night',
    'warm-charcoal',
    'evergreen-slate',
    'daylight-crystal',
    'warm-paper',
    'ceramic-terracotta',
    'ceramic-deep-night',
    'ceramic-porcelain',
    'ceramic-lilac-mint',
  ];
  list.sort((a, b) => {
    const ia = orderIndex.indexOf(a.id);
    const ib = orderIndex.indexOf(b.id);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.id.localeCompare(b.id);
  });
  return [...list, OFFICIAL_DEFAULT_THEME];
}

export function loadFeaturedThemes(themesDir = THEMES_DIR) {
  const all = loadThemes(themesDir);
  const byId = new Map(all.map((t) => [t.id, t]));
  const featured = FEATURED_THEME_IDS.map((id) => byId.get(id)).filter(Boolean);
  return [...featured, OFFICIAL_DEFAULT_THEME];
}

export function getThemeById(themeId, themesDir = THEMES_DIR) {
  const themes = loadThemes(themesDir);
  return themes.find((item) => item.id === themeId) || OFFICIAL_DEFAULT_THEME;
}

function camelToKebab(str) {
  return str.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
}

/**
 * Sanitizes user-authored Custom CSS to prevent style-tag breakouts and
 * accidental outbound telemetry/exfiltration via remote @import or url(http...).
 */
export function sanitizeCustomCss(rawCss) {
  const text = String(rawCss ?? '');
  if (!text.trim()) return '';
  if (Buffer.byteLength(text, 'utf8') > MAX_CUSTOM_CSS_BYTES) {
    throw new Error(`Custom CSS exceeds maximum size of ${MAX_CUSTOM_CSS_BYTES} bytes`);
  }
  return text
    .replace(/<\/style/gi, '/* blocked-style-close */')
    .replace(/@import\s+(?:url\s*\([^)]*\)|['"][^'"]*['"])\s*;?/gi, '/* @import blocked for local-only safety */')
    .replace(/url\(\s*['"]?\s*https?:\/\/[^)]+\)/gi, 'none /* remote url() blocked */');
}

export function compileThemeCss(theme, adapterCssPath = HOST_ADAPTER_CSS_PATH, options = {}) {
  if (!theme || theme.id === OFFICIAL_DEFAULT_THEME.id || !theme.tokens) {
    return '';
  }
  const validated = validateThemeDefinition(theme);
  const appearance = { ...DEFAULT_APPEARANCE, ...(options.appearance || {}) };

  const isDark = validated.mode === 'dark';
  const isMatte = validated.surfaceStyle === 'matte';
  const effectiveAccent = SAFE_HEX_RE.test(appearance.accentOverride || '')
    ? appearance.accentOverride
    : validated.tokens.accent;
  const effectiveAccentEnd = SAFE_HEX_RE.test(appearance.accentOverride || '')
    ? `color-mix(in srgb, ${appearance.accentOverride} 76%, ${isDark ? '#FFFFFF' : '#0EA5E9'})`
    : validated.tokens.accentEnd;
  const effectiveAccentSoft = SAFE_HEX_RE.test(appearance.accentOverride || '')
    ? `color-mix(in srgb, ${appearance.accentOverride} ${isDark ? '17%' : '12%'}, transparent)`
    : validated.tokens.accentSoft;
  const effectiveAccentBorder = SAFE_HEX_RE.test(appearance.accentOverride || '')
    ? `color-mix(in srgb, ${appearance.accentOverride} ${isDark ? '38%' : '30%'}, transparent)`
    : validated.tokens.accentBorder;

  const radii = RADIUS_PRESET_MAP[appearance.radiusScale] || RADIUS_PRESET_MAP.default;
  const rawBlur = Number.isFinite(Number(appearance.glassBlur)) ? Math.min(24, Math.max(0, Number(appearance.glassBlur))) : 16;
  const effectiveBlur = appearance.perfMode === 'performance' ? 0 : (isMatte ? Math.min(rawBlur, 10) : rawBlur);
  const fontScale = Number.isFinite(Number(appearance.fontScale))
    ? Math.min(115, Math.max(90, Number(appearance.fontScale)))
    : 100;

  const tokenOverrides = {
    ...validated.tokens,
    accent: effectiveAccent,
    accentEnd: effectiveAccentEnd,
    accentSoft: effectiveAccentSoft,
    accentBorder: effectiveAccentBorder,
  };

  const varLines = [
    `  --prism-color-scheme: ${validated.mode};`,
    `  --prism-surface-style: ${validated.surfaceStyle};`,
    `  --prism-radius-sm: ${radii.sm};`,
    `  --prism-radius-md: ${radii.md};`,
    `  --prism-radius-lg: ${radii.lg};`,
    `  --prism-glass-blur: ${effectiveBlur}px;`,
    `  --prism-font-scale: ${(fontScale / 100).toFixed(2)};`,
    `  --prism-accent-grad: linear-gradient(135deg, ${effectiveAccent}, ${effectiveAccentEnd});`,
    `  --prism-cursor-glow: color-mix(in srgb, ${effectiveAccent} ${isDark ? '18%' : '12%'}, transparent);`,
    `  --prism-cursor-glow-2: color-mix(in srgb, ${effectiveAccentEnd} ${isDark ? '11%' : '8%'}, transparent);`,
    `  --prism-dot-color: color-mix(in srgb, ${effectiveAccent} ${isDark ? '46%' : '32%'}, transparent);`,
    `  --prism-sidebar-active-bg: color-mix(in srgb, ${effectiveAccent} ${isDark ? '18%' : '14%'}, ${validated.tokens.surfaceSolid});`,
    `  --prism-sidebar-hover-bg: color-mix(in srgb, ${effectiveAccent} ${isDark ? '10%' : '8%'}, transparent);`,
    `  --prism-new-chat-bg: ${isDark ? `color-mix(in srgb, ${effectiveAccent} 13%, ${validated.tokens.surfaceSolid})` : validated.tokens.surfaceSolid};`,
    `  --prism-onyx-frame: ${isDark ? `color-mix(in srgb, #FFFFFF 3%, ${validated.tokens.canvas})` : `color-mix(in srgb, #0F172A 3%, ${validated.tokens.canvas})`};`,
    `  --prism-onyx-well: ${isDark ? `color-mix(in srgb, #FFFFFF 6%, ${validated.tokens.canvas})` : `color-mix(in srgb, #0F172A 6%, ${validated.tokens.canvas})`};`,
    `  --prism-onyx-raised: ${isDark ? `color-mix(in srgb, #FFFFFF 10%, ${validated.tokens.surfaceSolid})` : validated.tokens.surfaceSolid};`,
    `  --prism-onyx-selected: ${isDark ? `color-mix(in srgb, ${effectiveAccent} 17%, ${validated.tokens.surfaceSolid})` : `color-mix(in srgb, ${effectiveAccent} 13%, ${validated.tokens.surfaceSolid})`};`,
    `  --prism-onyx-key: ${isDark ? `color-mix(in srgb, #FFFFFF 14%, ${validated.tokens.surfaceSolid})` : validated.tokens.surfaceSolid};`,
    `  --prism-toggle-border: ${isDark ? 'rgba(255, 255, 255, 0.10)' : 'rgba(15, 23, 42, 0.10)'};`,
    `  --prism-toggle-key-shadow: ${isDark ? 'inset 0 1px 0 rgba(255, 255, 255, 0.12), 0 1px 3px rgba(0, 0, 0, 0.45)' : 'inset 0 1px 0 rgba(255, 255, 255, 0.92), 0 1px 3px rgba(15, 23, 42, 0.10)'};`,
    `  --prism-nux-chip-shadow: ${isDark ? '0 4px 12px -4px rgba(0, 0, 0, 0.50), 0 1px 2px rgba(0, 0, 0, 0.30)' : '0 4px 12px -4px rgba(16, 24, 40, 0.14), 0 1px 2px rgba(16, 24, 40, 0.06)'};`,
    `  --prism-scrim: ${isDark ? 'rgba(0, 0, 0, 0.64)' : 'rgba(15, 23, 42, 0.30)'};`,
    `  --prism-glass-shadow: ${isDark ? '0 20px 44px -12px rgba(0, 0, 0, 0.45), 0 3px 10px -2px rgba(0, 0, 0, 0.30)' : '0 14px 34px -10px rgba(15, 23, 42, 0.14), 0 2px 8px -2px rgba(15, 23, 42, 0.08)'};`,
    `  --prism-composer-shadow: ${isDark ? '0 12px 38px rgba(0, 0, 0, 0.44), inset 0 1px 0 rgba(255, 255, 255, 0.06)' : '0 8px 28px rgba(15, 23, 42, 0.09), inset 0 1px 0 rgba(255, 255, 255, 0.90)'};`,
    `  --prism-composer-focus-shadow: 0 0 0 1px ${effectiveAccentBorder}, ${isDark ? '0 14px 44px rgba(0, 0, 0, 0.52), inset 0 1px 0 rgba(255, 255, 255, 0.08)' : '0 10px 32px rgba(15, 23, 42, 0.14), inset 0 1px 0 rgba(255, 255, 255, 0.95)'};`,
    `  --prism-syn-keyword: ${isDark ? '#C678DD' : '#7C3AED'};`,
    `  --prism-syn-string: ${isDark ? '#98C379' : '#15803D'};`,
    `  --prism-syn-function: ${isDark ? '#61AFEF' : '#1D4ED8'};`,
    `  --prism-syn-number: ${isDark ? '#D19A66' : '#B45309'};`,
    `  --prism-syn-comment: ${isDark ? '#6B7A94' : '#64748B'};`,
    `  --prism-syn-operator: ${isDark ? '#56B6C2' : '#0E7490'};`,
    `  --prism-syn-variable: ${isDark ? '#E06C75' : '#BE123C'};`,
    `  --prism-syn-type: ${isDark ? '#E5C07B' : '#A16207'};`,
  ];

  for (const [key, val] of Object.entries(tokenOverrides)) {
    varLines.push(`  --prism-${camelToKebab(key)}: ${val};`);
  }

  const adapterCss = fs.existsSync(adapterCssPath)
    ? fs.readFileSync(adapterCssPath, 'utf8')
    : '';

  return [
    `/* antigravity-prism-lite v2 compiled theme: ${validated.id} (${validated.collection}/${validated.mode}) */`,
    `:root[data-prism-theme="${validated.id}"],`,
    `html[data-prism-theme="${validated.id}"],`,
    `body[data-prism-theme="${validated.id}"],`,
    `html[data-prism-theme="${validated.id}"] body[data-agy-theme][data-prism-theme="${validated.id}"] {`,
    ...varLines,
    '}',
    '',
    adapterCss,
  ].join('\n');
}
