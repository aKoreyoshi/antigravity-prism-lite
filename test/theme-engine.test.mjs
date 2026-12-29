import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_DARK_THEME_ID,
  DEFAULT_LIGHT_THEME_ID,
  FEATURED_THEME_IDS,
  OFFICIAL_DEFAULT_THEME,
  compileThemeCss,
  getThemeById,
  loadFeaturedThemes,
  loadThemes,
  resolveThemeForHostPolarity,
  sanitizeCustomCss,
  validateThemeDefinition,
} from '../src/theme-engine/loader.mjs';

test('loads all 9 curated Classic & Ceramic themes plus official-default', () => {
  const themes = loadThemes();
  const ids = themes.map((t) => t.id);

  assert.equal(themes.length, 10);
  assert.ok(ids.includes('obsidian-night'));
  assert.ok(ids.includes('warm-charcoal'));
  assert.ok(ids.includes('evergreen-slate'));
  assert.ok(ids.includes('daylight-crystal'));
  assert.ok(ids.includes('warm-paper'));
  assert.ok(ids.includes('ceramic-terracotta'));
  assert.ok(ids.includes('ceramic-deep-night'));
  assert.ok(ids.includes('ceramic-porcelain'));
  assert.ok(ids.includes('ceramic-lilac-mint'));
  assert.equal(ids.at(-1), 'official-default');

  const featured = loadFeaturedThemes().map((t) => t.id);
  assert.deepEqual(featured, [...FEATURED_THEME_IDS, 'official-default']);
  assert.deepEqual(featured, [
    'obsidian-night',
    'ceramic-deep-night',
    'daylight-crystal',
    'ceramic-lilac-mint',
    'official-default',
  ]);

  for (const t of themes.filter((x) => x.id !== 'official-default')) {
    assert.ok(['classic', 'ceramic'].includes(t.collection));
    assert.ok(['glass', 'matte'].includes(t.surfaceStyle));
    assert.equal(t.preview.length, 3);
  }
});

test('compiles theme CSS with appearance overrides (radius, blur, accent, fontScale)', () => {
  const theme = getThemeById('ceramic-porcelain');
  const css = compileThemeCss(theme, undefined, {
    appearance: {
      radiusScale: 'rounded',
      glassBlur: 18,
      accentOverride: '#34D399',
      fontScale: 110,
      perfMode: 'balanced',
    },
  });

  assert.match(css, /data-prism-theme="ceramic-porcelain"/);
  assert.match(css, /--prism-radius-lg: 26px;/);
  assert.match(css, /--prism-accent: #34D399;/);
  assert.match(css, /--prism-font-scale: 1\.10;/);
  // Matte ceramic caps blur at 10px for authentic matte texture
  assert.match(css, /--prism-glass-blur: 10px;/);
});

test('official-default compiles to empty CSS for lossless restoration', () => {
  assert.equal(compileThemeCss(OFFICIAL_DEFAULT_THEME), '');
});

test('sanitizeCustomCss blocks style tag breakout and remote @import/url exfiltration', () => {
  const raw = `@import url("https://evil.example/steal.css");\nbody { background: url(https://evil.example/x.png); }\n</style><script>alert(1)</script>`;
  const safe = sanitizeCustomCss(raw);
  assert.equal(safe.includes('</style'), false);
  assert.equal(safe.includes('https://evil.example'), false);
});

test('rejects unsafe CSS injection values in theme tokens', () => {
  const valid = getThemeById('obsidian-night');
  const tampered = structuredClone(valid);
  tampered.tokens.canvas = '#000; } body { display: none; }';

  assert.throws(() => validateThemeDefinition(tampered), /invalid token/);
});

test('resolveThemeForHostPolarity maps native Light->daylight-crystal and Dark->obsidian-night in plugin theme mode only', () => {
  // Dark plugin theme + user switches native Appearance to Light -> daylight-crystal
  assert.equal(resolveThemeForHostPolarity('light', 'obsidian-night', false), DEFAULT_LIGHT_THEME_ID);
  assert.equal(resolveThemeForHostPolarity('light', 'ceramic-deep-night', false), DEFAULT_LIGHT_THEME_ID);

  // Light plugin theme + user switches native Appearance to Dark -> obsidian-night
  assert.equal(resolveThemeForHostPolarity('dark', 'daylight-crystal', false), DEFAULT_DARK_THEME_ID);
  assert.equal(resolveThemeForHostPolarity('dark', 'ceramic-lilac-mint', false), DEFAULT_DARK_THEME_ID);

  // Already matching polarity -> keep current curated theme untouched
  assert.equal(resolveThemeForHostPolarity('light', 'ceramic-lilac-mint', false), null);
  assert.equal(resolveThemeForHostPolarity('dark', 'ceramic-deep-night', false), null);

  // Wallpaper mode or official-default -> never interfere with native Appearance
  assert.equal(resolveThemeForHostPolarity('light', 'obsidian-night', true), null);
  assert.equal(resolveThemeForHostPolarity('dark', 'official-default', false), null);
});
