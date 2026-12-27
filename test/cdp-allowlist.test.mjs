import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { assertAllowedCdpMethod, assertLoopbackUrl } from '../src/cdp/allowlist.mjs';
import { readDevToolsActivePortFile, selectMainRendererTarget } from '../src/cdp/port-discovery.mjs';

test('CDP allowlist permits only minimal visual injection methods and blocks high-risk domains', () => {
  assert.equal(assertAllowedCdpMethod('Runtime.evaluate'), 'Runtime.evaluate');
  assert.equal(assertAllowedCdpMethod('Page.addScriptToEvaluateOnNewDocument'), 'Page.addScriptToEvaluateOnNewDocument');

  const blocked = [
    'Network.enable',
    'Network.getCookies',
    'Fetch.enable',
    'Debugger.enable',
    'DOM.getDocument',
    'Storage.getCookies',
    'Page.getCookies',
    'Runtime.callFunctionOn',
  ];
  for (const method of blocked) {
    assert.throws(() => assertAllowedCdpMethod(method), /Security gate/);
  }
});

test('CDP loopback guard allows 127.0.0.1/localhost and rejects external hosts', () => {
  assert.match(assertLoopbackUrl('ws://127.0.0.1:54321/devtools/page/1'), /^ws:\/\/127\.0\.0\.1:54321/);
  assert.match(assertLoopbackUrl('http://localhost:54321/json/list'), /^http:\/\/localhost:54321/);

  assert.throws(() => assertLoopbackUrl('ws://192.168.1.5:9222/devtools/page/1'), /non-loopback/);
  assert.throws(() => assertLoopbackUrl('https://example.com/json/list'), /Unsupported CDP protocol/);
});

test('DevToolsActivePort parser validates port bounds and selects main Antigravity page', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-cdp-test-'));
  const portFile = path.join(tmpDir, 'DevToolsActivePort');
  fs.writeFileSync(portFile, '51234\n/devtools/browser/abc-123\n', 'utf8');

  try {
    const parsed = readDevToolsActivePortFile(portFile);
    assert.equal(parsed.port, 51234);
    assert.equal(parsed.httpBase, 'http://127.0.0.1:51234');

    const selected = selectMainRendererTarget([
      { id: '1', type: 'page', title: 'DevTools', url: 'devtools://devtools/bundled/inspector.html', webSocketDebuggerUrl: 'ws://127.0.0.1:51234/devtools/page/1' },
      { id: '2', type: 'page', title: 'Antigravity', url: 'file:///index.html', webSocketDebuggerUrl: 'ws://127.0.0.1:51234/devtools/page/2' },
    ]);
    assert.equal(selected.id, '2');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
