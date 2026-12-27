import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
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

test('v4 settings model migrates v1/v2/v3 preferences cleanly, resets legacy wallpaper scrim to 0, and clamps bounds', () => {
  const migrated = normalizeSettings({
    settingsSchemaVersion: 1,
    activeThemeId: 'warm-paper',
    showWelcomeCard: false,
    cursorAmbient: false,
    cooldownSeconds: 10,
    wallpaper: { scrimOpacity: 0.42, blurPx: 4 },
    appearance: { glassBlur: 99, fontScale: 50, accentOverride: 'not-a-color' },
  });

  assert.equal(migrated.settingsSchemaVersion, 4);
  assert.equal(migrated.activeThemeId, 'warm-paper');
  assert.equal(migrated.channels.welcomeCard, false);
  assert.equal(migrated.channels.ambient, false);
  assert.equal(migrated.channels.composerDrafts, true);
  assert.equal(migrated.wallpaper.scrimOpacity, 0);
  assert.equal(migrated.wallpaper.blurPx, 0);
  assert.equal(migrated.cooldownSeconds, 60);
  assert.equal(migrated.appearance.glassBlur, 24);
  assert.equal(migrated.appearance.fontScale, 90);
  assert.equal(migrated.appearance.accentOverride, '');
  assert.equal(migrated.channels.mascot, false);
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

