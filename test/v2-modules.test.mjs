import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import {
  CHANNEL_REGISTRY,
  buildChannelTeardownExpression,
  resolveEnabledChannelIds,
} from '../src/channels/registry.mjs';
import { HOST_SELECTOR_CONTRACTS, resolveContract } from '../src/compat/host-selectors.mjs';
import { ComposerDraftStore, sanitizeDraftKey } from '../src/drafts/store.mjs';
import {
  CDP_OPT_IN_SWITCH,
  appendCdpFlagToArguments,
  hasRemoteDebuggingPortSwitch,
  stripCdpFlagFromArguments,
} from '../src/platform/shortcut-flags.mjs';
import { loadSettings, normalizeSettings, saveSettings } from '../src/shared/state-io.mjs';
import {
  LocalWallpaperAssetServer,
  validateWallpaperMediaFile,
} from '../src/wallpaper/asset-server.mjs';

test('v6 settings model migrates legacy preferences cleanly, defaults wallpaper to full-window fade, and enforces theme/wallpaper exclusivity', () => {
  const migrated = normalizeSettings({
    settingsSchemaVersion: 1,
    activeThemeId: 'warm-paper',
    showWelcomeCard: false,
    cursorAmbient: false,
    cooldownSeconds: 10,
    wallpaper: { scrimOpacity: 0.42, blurPx: 4, fadeReach: 200, mediaOpacity: 0.05, scope: 'main', maskMode: 'bad', position: 'left' },
    appearance: { glassBlur: 99, fontScale: 50, accentOverride: 'not-a-color' },
  });

  assert.equal(migrated.settingsSchemaVersion, 6);
  assert.equal(migrated.activeThemeId, 'warm-paper');
  assert.equal(migrated.channels.welcomeCard, false);
  assert.equal(migrated.channels.ambient, false);
  assert.equal(migrated.channels.composerDrafts, true);
  assert.equal(migrated.wallpaper.maskMode, 'fade');
  assert.equal(migrated.wallpaper.fadeReach, 100);
  assert.equal(migrated.wallpaper.mediaOpacity, 0.2);
  assert.equal(migrated.wallpaper.scope, 'full');
  assert.equal(migrated.wallpaper.position, 'center');
  assert.equal(migrated.wallpaper.scrimOpacity, 0);
  assert.equal(migrated.wallpaper.blurPx, 0);
  assert.equal(migrated.cooldownSeconds, 60);
  assert.equal(migrated.appearance.glassBlur, 24);
  assert.equal(migrated.appearance.fontScale, 90);
  assert.equal(migrated.appearance.accentOverride, '');
  assert.equal(migrated.channels.mascot, false);

  // Enabling wallpaper forces activeThemeId -> official-default (native Light/Dark)
  const wpMode = normalizeSettings({
    settingsSchemaVersion: 6,
    activeThemeId: 'ceramic-lilac-mint',
    channels: { wallpaper: true },
    wallpaper: { sourcePath: 'F:/pic.jpg', maskMode: 'uniform', fadeReach: 65, mediaOpacity: 0.75, scope: 'home', position: 'top', fit: 'contain' },
  });
  assert.equal(wpMode.channels.wallpaper, true);
  assert.equal(wpMode.activeThemeId, 'official-default');
  assert.equal(wpMode.wallpaper.maskMode, 'uniform');
  assert.equal(wpMode.wallpaper.fadeReach, 65);
  assert.equal(wpMode.wallpaper.mediaOpacity, 0.75);
  assert.equal(wpMode.wallpaper.scope, 'home');
  assert.equal(wpMode.wallpaper.position, 'top');
  assert.equal(wpMode.wallpaper.fit, 'contain');

  // Mutual exclusivity + remember/restore round-trip via saveSettings
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-exclusive-test-'));
  const file = path.join(tmpDir, 'settings.json');
  try {
    // 1. User selects ceramic-lilac-mint theme
    const sInit = saveSettings(file, { activeThemeId: 'ceramic-lilac-mint' });
    assert.equal(sInit.activeThemeId, 'ceramic-lilac-mint');
    assert.equal(sInit.lastPluginThemeId, 'ceramic-lilac-mint');
    assert.equal(sInit.channels.wallpaper, false);

    // 2. User enables wallpaper -> remembers ceramic-lilac-mint, disables plugin theme
    const sWp = saveSettings(file, {
      channels: { wallpaper: true },
      wallpaper: { sourcePath: 'F:/pic.jpg', fadeReach: 75 },
    });
    assert.equal(sWp.channels.wallpaper, true);
    assert.equal(sWp.activeThemeId, 'official-default');
    assert.equal(sWp.lastPluginThemeId, 'ceramic-lilac-mint');

    // 3. User turns OFF wallpaper -> automatically restores ceramic-lilac-mint & preserves wallpaper config
    const sRestored = saveSettings(file, { channels: { wallpaper: false } });
    assert.equal(sRestored.channels.wallpaper, false);
    assert.equal(sRestored.activeThemeId, 'ceramic-lilac-mint');
    assert.equal(sRestored.wallpaper.sourcePath, 'F:/pic.jpg');
    assert.equal(sRestored.wallpaper.fadeReach, 75);

    // 4. User switches directly from wallpaper to daylight-crystal -> updates lastPluginThemeId
    saveSettings(file, { channels: { wallpaper: true } });
    const sTheme = saveSettings(file, { activeThemeId: 'daylight-crystal' });
    assert.equal(sTheme.activeThemeId, 'daylight-crystal');
    assert.equal(sTheme.lastPluginThemeId, 'daylight-crystal');
    assert.equal(sTheme.channels.wallpaper, false);
    assert.equal(sTheme.wallpaper.sourcePath, 'F:/pic.jpg');

    // 5. Re-enabling then disabling wallpaper now restores daylight-crystal
    saveSettings(file, { channels: { wallpaper: true } });
    const sRestored2 = saveSettings(file, { channels: { wallpaper: false } });
    assert.equal(sRestored2.activeThemeId, 'daylight-crystal');

    // 6. Explicitly resetting to official-default clears wallpaper and stays official-default
    const sDefault = saveSettings(file, { activeThemeId: 'official-default', channels: { wallpaper: false } });
    assert.equal(sDefault.activeThemeId, 'official-default');
    assert.equal(sDefault.lastPluginThemeId, 'official-default');
    assert.equal(sDefault.channels.wallpaper, false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('channel registry implements 0 B disabled policy and explicit teardown expressions', () => {
  const defaults = normalizeSettings({});
  const enabledDefault = resolveEnabledChannelIds(defaults);
  assert.ok(enabledDefault.includes('dock'));
  assert.ok(enabledDefault.includes('capsule'));
  assert.ok(enabledDefault.includes('conversation'));
  assert.ok(enabledDefault.includes('sidebar-reorder'));
  assert.equal(enabledDefault.includes('wallpaper'), false);
  assert.equal(enabledDefault.includes('mascot'), false);

  // Enabling wallpaper auto-yields ambient 0/1 matrix channel
  const withWp = normalizeSettings({
    channels: { wallpaper: true, ambient: true, mascot: true },
    wallpaper: { sourcePath: 'C:/Pictures/bg.png' },
  });
  const enabledWp = resolveEnabledChannelIds(withWp);
  assert.ok(enabledWp.includes('wallpaper'));
  assert.equal(enabledWp.includes('ambient'), false);
  assert.ok(enabledWp.includes('mascot'));

  for (const ch of CHANNEL_REGISTRY) {
    const expr = buildChannelTeardownExpression(ch);
    assert.match(expr, /teardown/);
  }
});

test('resilient host selector contract falls back across Primary -> Fallback -> Structural', () => {
  const fakeNode = { id: 'hit' };
  const fakeDoc = {
    querySelector(sel) {
      if (sel === HOST_SELECTOR_CONTRACTS.composerFooter.fallback) return fakeNode;
      return null;
    },
  };
  assert.equal(resolveContract(fakeDoc, 'composerFooter'), fakeNode);
  assert.equal(resolveContract(fakeDoc, 'nonexistent'), null);
});

test('wallpaper validator blocks sensitive dirs and invalid magic headers, serves valid PNG with Range', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-wp-test-'));
  const server = new LocalWallpaperAssetServer();
  try {
    // 1. Fake PNG (bad magic header) rejected
    const fakePng = path.join(tmpDir, 'fake.png');
    fs.writeFileSync(fakePng, Buffer.from('not-a-real-png-file'));
    assert.equal(validateWallpaperMediaFile(fakePng).error, 'invalid_magic_header');

    // 2. Sensitive directory segment (.ssh) rejected
    const sshDir = path.join(tmpDir, '.ssh');
    fs.mkdirSync(sshDir, { recursive: true });
    const secretPng = path.join(sshDir, 'id.png');
    const validPngBytes = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
      0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
    ]);
    fs.writeFileSync(secretPng, validPngBytes);
    assert.equal(validateWallpaperMediaFile(secretPng).error, 'blocked_sensitive_directory');

    // 3. Valid regular PNG accepted and served over loopback with token + Range support
    const okPng = path.join(tmpDir, 'sky.png');
    fs.writeFileSync(okPng, validPngBytes);
    const reg = await server.setMediaFile(okPng);
    assert.equal(reg.ok, true);
    assert.match(reg.descriptor.url, /^http:\/\/127\.0\.0\.1:\d+\/wallpaper\?t=/);

    const resFull = await fetch(reg.descriptor.url);
    assert.equal(resFull.status, 200);
    assert.equal(resFull.headers.get('content-type'), 'image/png');

    const resRange = await fetch(reg.descriptor.url, { headers: { Range: 'bytes=0-3' } });
    assert.equal(resRange.status, 206);
    const slice = Buffer.from(await resRange.arrayBuffer());
    assert.deepEqual(slice, validPngBytes.subarray(0, 4));

    // Wrong token rejected
    const badTokenUrl = reg.descriptor.url.replace(/t=[^&]+/, 't=wrong');
    const resForbidden = await fetch(badTokenUrl);
    assert.equal(resForbidden.status, 403);
  } finally {
    await server.stop();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('saveSettings persists nested appearance and channels atomically', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-settings-test-'));
  const file = path.join(tmpDir, 'settings.json');
  try {
    const s1 = saveSettings(file, {
      quotaEngine: 'agy-cli',
      appearance: { radiusScale: 'compact' },
      channels: { sidebarReorder: false },
    });
    assert.equal(s1.quotaEngine, 'agy-cli');
    assert.equal(s1.appearance.radiusScale, 'compact');
    assert.equal(s1.channels.sidebarReorder, false);

    const reloaded = loadSettings(file);
    assert.equal(reloaded.quotaEngine, 'agy-cli');
    assert.equal(reloaded.appearance.radiusScale, 'compact');
    assert.equal(reloaded.channels.sidebarReorder, false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('shortcut-flags appends and strips --remote-debugging-port=0 losslessly without breaking quoted args', () => {
  assert.equal(hasRemoteDebuggingPortSwitch(''), false);
  assert.equal(hasRemoteDebuggingPortSwitch('--foo --remote-debugging-port=9222'), true);

  const appended = appendCdpFlagToArguments('--user-data-dir="C:\\My Data" --lang=zh-CN');
  assert.equal(appended.changed, true);
  assert.equal(appended.args, `--user-data-dir="C:\\My Data" --lang=zh-CN ${CDP_OPT_IN_SWITCH}`);

  // Already has custom port -> untouched
  const keepCustom = appendCdpFlagToArguments('--remote-debugging-port=9333');
  assert.equal(keepCustom.changed, false);
  assert.equal(keepCustom.args, '--remote-debugging-port=9333');

  // Stripping our flag preserves quoted path & other args verbatim
  const stripped = stripCdpFlagFromArguments(appended.args);
  assert.equal(stripped.changed, true);
  assert.equal(stripped.args, '--user-data-dir="C:\\My Data" --lang=zh-CN');
});

test('ComposerDraftStore persists per-conversation drafts across restarts, prunes capacity, and clears on send', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-drafts-test-'));
  const file = path.join(tmpDir, 'composer-drafts.json');
  let clock = 1_700_000_000_000;
  try {
    assert.equal(sanitizeDraftKey('__new_chat__'), '__new_chat__');
    assert.equal(sanitizeDraftKey('conv:0D81BB68-F1E6-4DC8-9236-4B31983EB7D9'), 'conv:0d81bb68-f1e6-4dc8-9236-4b31983eb7d9');
    assert.equal(sanitizeDraftKey('invalid-key'), '');

    const store1 = new ComposerDraftStore({ filePath: file, maxEntries: 2, now: () => ++clock });
    assert.equal(store1.set('__new_chat__', 'unsent new chat idea'), true);
    assert.equal(store1.set('conv:11111111-1111-1111-1111-111111111111', 'draft A\nline 2'), true);
    assert.equal(store1.set('conv:22222222-2222-2222-2222-222222222222', 'draft B'), true);

    // Pruned oldest (__new_chat__) due to maxEntries: 2
    assert.equal(store1.get('__new_chat__'), null);

    // Simulate client restart by instantiating fresh store from disk
    const store2 = new ComposerDraftStore({ filePath: file, maxEntries: 2, now: () => ++clock });
    assert.equal(store2.get('conv:11111111-1111-1111-1111-111111111111')?.text, 'draft A\nline 2');
    assert.equal(store2.get('conv:22222222-2222-2222-2222-222222222222')?.text, 'draft B');

    // Empty string clears draft (e.g. after submit)
    assert.equal(store2.set('conv:11111111-1111-1111-1111-111111111111', '   '), true);
    assert.equal(store2.get('conv:11111111-1111-1111-1111-111111111111'), null);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('all injected browser runtime scripts parse with zero syntax errors', () => {
  const roots = [path.resolve('src/ui'), path.resolve('src/runtime')];
  const files = [];
  const walk = (dir) => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(full);
      else if (ent.name.endsWith('.js')) files.push(full);
    }
  };
  roots.forEach(walk);
  assert.ok(files.length >= 8, 'expected at least 8 browser runtime scripts');
  for (const file of files) {
    const src = fs.readFileSync(file, 'utf8');
    assert.doesNotThrow(() => new vm.Script(src, { filename: file }), `syntax error in ${file}`);
  }
});

test('wallpaper layer punches transparent evenodd cutout for native Electron browser holes and theme CSS preserves hole transparency', () => {
  const wpSrc = fs.readFileSync(path.resolve('src/ui/wallpaper/runtime.js'), 'utf8');
  assert.match(wpSrc, /syncBrowserHoleCutout/, 'wallpaper runtime must implement browser-hole cutout');
  assert.match(wpSrc, /polygon\(evenodd,/, 'wallpaper cutout must use polygon(evenodd, ...)');
  assert.match(wpSrc, /data-has-browser-hole/, 'wallpaper runtime must watch body[data-has-browser-hole]');
  assert.match(wpSrc, /\[data-browser-hole\]:not\(\[data-browser-hole="false"\]\)/, 'wallpaper runtime must protect [data-browser-hole]');

  const hostCss = fs.readFileSync(path.resolve('src/theme-engine/host-adapter.css'), 'utf8');
  assert.match(
    hostCss,
    /body\[data-prism-theme\]\[data-has-browser-hole="true"\][\s\S]*background-color:\s*transparent\s*!important/,
    'host-adapter.css must keep body transparent when native browser hole is open',
  );
  assert.match(
    hostCss,
    /\[data-browser-hole\]:not\(\[data-browser-hole="false"\]\)/,
    'host-adapter.css must keep [data-browser-hole] transparent',
  );
});

test('composer .surface-composer never clips native slash-command or mention popups with overflow: hidden', () => {
  const hostCss = fs.readFileSync(path.resolve('src/theme-engine/host-adapter.css'), 'utf8');
  const wpSrc = fs.readFileSync(path.resolve('src/ui/wallpaper/runtime.js'), 'utf8');
  for (const [label, src] of [['host-adapter.css', hostCss], ['wallpaper/runtime.js', wpSrc]]) {
    const blocks = src.match(/\.surface-composer\s*\{[^}]*\}/g) || [];
    assert.ok(blocks.length > 0, `expected .surface-composer rule in ${label}`);
    for (const blk of blocks) {
      assert.doesNotMatch(blk, /overflow\s*:\s*hidden/i, `${label} must not set overflow: hidden on .surface-composer`);
    }
  }
});

