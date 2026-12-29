#!/usr/bin/env node
/**
 * Installs antigravity-prism-lite as a standard Antigravity 2.0 Sidecar plugin under:
 *   ~/.gemini/config/plugins/antigravity-prism-lite
 * Automatically patches existing native Antigravity Windows shortcuts (.lnk) with
 * --remote-debugging-port=0 (recorded for lossless uninstall restoration) so users
 * can keep launching from their normal Antigravity icon.
 */

import fs from 'node:fs';
import path from 'node:path';
import { patchWindowsAntigravityShortcutsSync } from '../src/platform/win-shortcuts.mjs';
import { PLUGIN_ROOT, resolveDataFiles, resolvePluginInstallDir } from '../src/shared/paths.mjs';

const INCLUDE_ENTRIES = [
  'plugin.json',
  'package.json',
  'hooks.json',
  'README.md',
  'LICENSE',
  'assets',
  'hooks',
  'sidecars',
  'src',
];

const RETIRED_ENTRIES = [
  'mcp_config.json',
  'themes',
  path.join('src', 'mcp'),
  path.join('src', 'ui', 'mcp-app'),
];

function copyRecursive(src, dest) {
  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    fs.mkdirSync(dest, { recursive: true });
    for (const entry of fs.readdirSync(src)) {
      if (path.basename(src) === 'assets' && entry === 'img') continue;
      copyRecursive(path.join(src, entry), path.join(dest, entry));
    }
  } else {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
  }
}

function main() {
  const targetDir = resolvePluginInstallDir();
  const dataFiles = resolveDataFiles();
  fs.mkdirSync(targetDir, { recursive: true });

  for (const rel of RETIRED_ENTRIES) {
    const retired = path.join(targetDir, rel);
    if (fs.existsSync(retired)) {
      try {
        fs.rmSync(retired, { recursive: true, force: true });
      } catch {
        // Ignore locked files during hot upgrade
      }
    }
  }

  for (const rel of INCLUDE_ENTRIES) {
    const src = path.join(PLUGIN_ROOT, rel);
    if (!fs.existsSync(src)) continue;
    copyRecursive(src, path.join(targetDir, rel));
  }

  const pkg = JSON.parse(fs.readFileSync(path.join(PLUGIN_ROOT, 'package.json'), 'utf8'));
  process.stdout.write(`Installed antigravity-prism-lite v${pkg.version} to:\n  ${targetDir}\n`);

  if (process.platform === 'win32' && !process.argv.includes('--no-patch-shortcuts')) {
    const res = patchWindowsAntigravityShortcutsSync({ ledgerFile: dataFiles.patchedShortcutsFile });
    if (res.patched.length > 0) {
      process.stdout.write(`\n[Seamless Launch] Patched ${res.patched.length} native Antigravity shortcut(s) with --remote-debugging-port=0:\n`);
      for (const p of res.patched) process.stdout.write(`  + ${p}\n`);
    } else if (res.alreadyOk.length > 0) {
      process.stdout.write(`\n[Seamless Launch] ${res.alreadyOk.length} native Antigravity shortcut(s) already configured.\n`);
    } else {
      process.stdout.write('\n[Seamless Launch] No native Antigravity .lnk shortcuts found (sidecar will keep watching automatically).\n');
    }
  }

  process.stdout.write('\nNext steps:\n');
  process.stdout.write('  1. Restart Antigravity directly from your normal Desktop / Start Menu / Taskbar icon.\n');
  process.stdout.write('  2. Press Alt+Shift+P or click the Prism icon in the titlebar to open Prism Dock.\n');
}

main();
