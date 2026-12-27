/**
 * Bare-launch Relaunch Guard (Windows seamless activation):
 * - Automatically keeps native Antigravity shortcuts patched with --remote-debugging-port=0
 *   (surviving Antigravity auto-updates).
 * - If Antigravity was launched bare (no active loopback CDP port after grace window),
 *   prompts once per host session (or auto-relaunches if user opted in) and cleanly restarts
 *   Antigravity with --remote-debugging-port=0 via a detached helper process.
 */

import { execFile, spawn } from 'node:child_process';
import { CDP_OPT_IN_SWITCH } from './shortcut-flags.mjs';
import {
  patchWindowsAntigravityShortcutsAsync,
  resolveAntigravityExePath,
} from './win-shortcuts.mjs';

function detectAntigravityMainPid() {
  if (process.platform !== 'win32') return Promise.resolve(0);
  const ps = `
$procs = Get-CimInstance Win32_Process -Filter "Name='Antigravity.exe'" -ErrorAction SilentlyContinue
$main = $procs | Where-Object { $_.CommandLine -notmatch '--type=' } | Select-Object -First 1
if ($main) { [PSCustomObject]@{ pid = $main.ProcessId; exe = $main.ExecutablePath } | ConvertTo-Json -Compress }
`;
  return new Promise((resolve) => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { timeout: 6000, windowsHide: true }, (err, stdout) => {
      if (err) return resolve(0);
      try {
        const obj = JSON.parse(String(stdout || '').trim());
        resolve(Number(obj?.pid) || 0);
      } catch {
        resolve(0);
      }
    });
  });
}

function showWindowsRelaunchPrompt() {
  if (process.platform !== 'win32') return Promise.resolve(false);
  const ps = [
    'Add-Type -AssemblyName System.Windows.Forms;',
    '$msg = "检测到本次启动的 Antigravity 未开启本地皮肤通道（--remote-debugging-port=0）。`n`n已自动为您修补原版桌面/开始菜单快捷方式，下次直接点击原图标即可生效。`n`n是否立即无损平滑重启 Antigravity 以马上启用 Prism Lite 皮肤与 Dock？";',
    '$res = [System.Windows.Forms.MessageBox]::Show($msg, "Prism Lite — 激活 UI 皮肤", [System.Windows.Forms.MessageBoxButtons]::YesNo, [System.Windows.Forms.MessageBoxIcon]::Information, [System.Windows.Forms.MessageBoxDefaultButton]::Button1, [System.Windows.Forms.MessageBoxOptions]::DefaultDesktopOnly);',
    'if ($res -eq [System.Windows.Forms.DialogResult]::Yes) { Write-Output "YES" } else { Write-Output "NO" }',
  ].join(' ');
  return new Promise((resolve) => {
    execFile('powershell.exe', ['-NoProfile', '-STA', '-Command', ps], { timeout: 120_000, windowsHide: true }, (err, stdout) => {
      if (err) return resolve(false);
      resolve(String(stdout || '').trim() === 'YES');
    });
  });
}

export function spawnDetachedRelaunch(exePath) {
  if (process.platform !== 'win32' || !exePath) return false;
  // Detached PowerShell script waits for Antigravity main window to close gracefully,
  // then relaunches it with --remote-debugging-port=0 so this sidecar can exit cleanly.
  const escapedExe = exePath.replace(/'/g, "''");
  const ps = `
$exe = '${escapedExe}'
$procs = Get-Process -Name 'Antigravity' -ErrorAction SilentlyContinue
foreach ($p in $procs) {
  try { $null = $p.CloseMainWindow() } catch {}
}
for ($i = 0; $i -lt 20; $i++) {
  Start-Sleep -Milliseconds 250
  if (-not (Get-Process -Name 'Antigravity' -ErrorAction SilentlyContinue)) { break }
}
$left = Get-Process -Name 'Antigravity' -ErrorAction SilentlyContinue
if ($left) {
  foreach ($p in $left) { try { Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue } catch {} }
  Start-Sleep -Milliseconds 400
}
Start-Process -FilePath $exe -ArgumentList '${CDP_OPT_IN_SWITCH}'
`;
  const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command', ps], {
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  });
  child.unref();
  return true;
}

export class RelaunchGuard {
  constructor(options = {}) {
    this.ledgerFile = options.ledgerFile || null;
    this.isConnected = options.isConnected || (() => false);
    this.getSettings = options.getSettings || (() => ({}));
    this.graceMs = options.graceMs ?? 6_500;
    this.shortcutSyncIntervalMs = options.shortcutSyncIntervalMs ?? 30 * 60 * 1000;
    this.promptedPids = new Set();
    this.inFlight = false;
    this.lastShortcutSyncAt = 0;
    this.startedAt = Date.now();
  }

  async syncShortcuts(force = false) {
    if (process.platform !== 'win32') return { supported: false, patched: [], alreadyOk: [], failed: [] };
    const now = Date.now();
    if (!force && now - this.lastShortcutSyncAt < this.shortcutSyncIntervalMs) {
      return null;
    }
    this.lastShortcutSyncAt = now;
    return patchWindowsAntigravityShortcutsAsync({ ledgerFile: this.ledgerFile });
  }

  async checkBareLaunch() {
    if (process.platform !== 'win32') return;
    if (process.env.PRISM_NO_RELAUNCH_PROMPT === '1') return;
    if (this.inFlight || this.isConnected()) return;
    if (Date.now() - this.startedAt < this.graceMs) return;

    this.inFlight = true;
    try {
      // Keep shortcuts up to date first (handles official auto-updates overwriting .lnk)
      await this.syncShortcuts(true);
      if (this.isConnected()) return;

      const settings = this.getSettings();
      const autoRelaunch = Boolean(settings?.autoRelaunchOnBareLaunch);
      const allowPrompt = settings?.promptRelaunchOnBareLaunch !== false;
      if (!autoRelaunch && !allowPrompt) return;

      const mainPid = await detectAntigravityMainPid();
      if (!mainPid || this.promptedPids.has(mainPid)) return;
      this.promptedPids.add(mainPid);

      const exePath = resolveAntigravityExePath();
      if (!exePath) return;

      if (autoRelaunch) {
        spawnDetachedRelaunch(exePath);
        return;
      }

      const accepted = await showWindowsRelaunchPrompt();
      if (accepted && !this.isConnected()) {
        spawnDetachedRelaunch(exePath);
      }
    } finally {
      this.inFlight = false;
    }
  }
}
