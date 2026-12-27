#!/usr/bin/env node
/**
 * Cleanly uninstalls antigravity-prism-lite from ~/.gemini/config/plugins/antigravity-prism-lite,
 * and restores any native Windows shortcuts patched with --remote-debugging-port=0.
 * Preserves all official Antigravity files untouched.
 */

import fs from 'node:fs';
import { restoreWindowsAntigravityShortcutsSync } from '../src/platform/win-shortcuts.mjs';
import { resolveDataFiles, resolvePluginDataDir, resolvePluginInstallDir } from '../src/shared/paths.mjs';

function main() {
  const purgeData = process.argv.includes('--purge-data');
  const installDir = resolvePluginInstallDir();
  const dataFiles = resolveDataFiles();

  if (process.platform === 'win32') {
    const res = restoreWindowsAntigravityShortcutsSync({ ledgerFile: dataFiles.patchedShortcutsFile });
    if (res.restored.length > 0) {
      process.stdout.write(`Restored ${res.restored.length} native Antigravity shortcut(s) to original arguments:\n`);
      for (const p of res.restored) process.stdout.write(`  - ${p}\n`);
    }
  }

  if (fs.existsSync(installDir)) {
    fs.rmSync(installDir, { recursive: true, force: true });
    process.stdout.write(`Removed plugin directory:\n  ${installDir}\n`);
  } else {
    process.stdout.write(`Plugin directory not found (already uninstalled):\n  ${installDir}\n`);
  }

  if (purgeData) {
    const dataDir = resolvePluginDataDir();
    if (fs.existsSync(dataDir)) {
      fs.rmSync(dataDir, { recursive: true, force: true });
      process.stdout.write(`Purged plugin data directory:\n  ${dataDir}\n`);
    }
  }
}

main();
