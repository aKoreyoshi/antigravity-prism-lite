import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { PLUGIN_ROOT } from '../src/shared/paths.mjs';

function collectSourceFiles(dirs) {
  const out = [];
  for (const rel of dirs) {
    const abs = path.join(PLUGIN_ROOT, rel);
    if (!fs.existsSync(abs)) continue;
    const walk = (dir) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.(mjs|js|html|css)$/.test(entry.name)) out.push(full);
      }
    };
    walk(abs);
  }
  return out;
}

test('Gate 1 (zero-runtime-deps): package.json has no runtime dependencies', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(PLUGIN_ROOT, 'package.json'), 'utf8'));
  assert.equal(pkg.dependencies, undefined);
  assert.equal(pkg.optionalDependencies, undefined);
});

test('Gate 2 (zero-innerhtml-gate): no innerHTML / outerHTML / insertAdjacentHTML / eval in runtime code', () => {
  const files = collectSourceFiles(['src', 'sidecars', 'hooks']);
  const forbiddenPatterns = [
    /\.innerHTML\b/,
    /\.outerHTML\b/,
    /insertAdjacentHTML\b/,
    /\beval\s*\(/,
    /\bnew\s+Function\s*\(/,
  ];
  for (const file of files) {
    const content = fs.readFileSync(file, 'utf8');
    for (const pattern of forbiddenPatterns) {
      assert.equal(pattern.test(content), false, `Forbidden sink ${pattern} found in ${file}`);
    }
  }
});

test('Gate 3 (readonly-host-gate): telemetry and quota modules never touch credentials, OAuth tokens, or delete host files', () => {
  const files = collectSourceFiles(['src/telemetry', 'src/quota']);
  const forbidden = [
    /state\.vscdb/i,
    /refresh_token/i,
    /access_token/i,
    /--csrf_token/i,
    /language_server\.log/i,
    /\brmSync\b/,
    /\bunlinkSync\b/,
    /\brm\s*\(/,
  ];
  for (const file of files) {
    const content = fs.readFileSync(file, 'utf8');
    for (const pattern of forbidden) {
      assert.equal(pattern.test(content), false, `Forbidden reference ${pattern} found in ${file}`);
    }
  }
});

test('Gate 4 (cdp-allowlist-gate): no forbidden CDP domain invocations exist in runtime code', () => {
  const files = collectSourceFiles(['src/cdp', 'sidecars', 'scripts']);
  const forbidden = [
    /['"`]Network\./,
    /['"`]Fetch\./,
    /['"`]Debugger\./,
    /['"`]DOM\./,
    /['"`]Storage\./,
    /['"`]Page\.getCookies/,
  ];
  for (const file of files) {
    if (file.endsWith('allowlist.mjs')) continue;
    const content = fs.readFileSync(file, 'utf8');
    for (const pattern of forbidden) {
      assert.equal(pattern.test(content), false, `Forbidden CDP call ${pattern} found in ${file}`);
    }
  }
});

test('Gate 5 (sidecar-only-carrier-gate): plugin omits retired MCP App manifest and ships standard Sidecar + Dock', () => {
  assert.equal(fs.existsSync(path.join(PLUGIN_ROOT, 'mcp_config.json')), false);
  assert.equal(fs.existsSync(path.join(PLUGIN_ROOT, 'sidecars', 'prism-daemon', 'sidecar.json')), true);
  assert.equal(fs.existsSync(path.join(PLUGIN_ROOT, 'src', 'ui', 'dock', 'runtime.js')), true);
  assert.equal(fs.existsSync(path.join(PLUGIN_ROOT, 'src', 'ui', 'mascot', 'runtime.js')), true);
});

test('Gate 6 (hook-signal-gate): hooks/signal.mjs emits {} and writes turn signals fast', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-hook-test-'));
  const signalScript = path.join(PLUGIN_ROOT, 'hooks', 'signal.mjs');
  const signalFile = path.join(tmpDir, 'hook-signal.json');

  try {
    const outSkip = execFileSync(process.execPath, [signalScript], {
      input: JSON.stringify({ hookEventName: 'PreInvocation', invocationNum: 1 }),
      env: { ...process.env, PLUGIN_DATA: tmpDir },
      encoding: 'utf8',
    });
    assert.equal(outSkip.trim(), '{}');
    assert.equal(fs.existsSync(signalFile), false);

    const outStart = execFileSync(process.execPath, [signalScript], {
      input: JSON.stringify({ hookEventName: 'PreInvocation', invocationNum: 0, conversationId: 'c1', transcriptPath: '/tmp/t.jsonl' }),
      env: { ...process.env, PLUGIN_DATA: tmpDir },
      encoding: 'utf8',
    });
    assert.equal(outStart.trim(), '{}');
    assert.equal(JSON.parse(fs.readFileSync(signalFile, 'utf8')).event, 'turn_start');

    const outStop = execFileSync(process.execPath, [signalScript], {
      input: JSON.stringify({ hookEventName: 'Stop', conversationId: 'c1', transcriptPath: '/tmp/t.jsonl' }),
      env: { ...process.env, PLUGIN_DATA: tmpDir },
      encoding: 'utf8',
    });
    assert.equal(outStop.trim(), '{}');
    assert.equal(JSON.parse(fs.readFileSync(signalFile, 'utf8')).event, 'turn_stop');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Gate 7 (zero-asar-tamper-gate): no runtime code modifies app.asar or hooks fetch/XHR', () => {
  const files = collectSourceFiles(['src', 'sidecars', 'hooks']);
  const forbidden = [
    /app\.asar/i,
    /window\.fetch\s*=/,
    /XMLHttpRequest\.prototype/,
  ];
  for (const file of files) {
    const content = fs.readFileSync(file, 'utf8');
    for (const pattern of forbidden) {
      assert.equal(pattern.test(content), false, `Forbidden tamper pattern ${pattern} found in ${file}`);
    }
  }
});
