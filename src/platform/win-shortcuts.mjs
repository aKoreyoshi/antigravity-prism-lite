/**
 * Non-destructive Windows Antigravity shortcut (.lnk) patcher & restorer.
 * - Resolves real Shell Desktop (including redirected/OneDrive/custom drive folders like D:\Desktop),
 *   Public Desktop, Start Menu, and Taskbar pinned shortcuts pointing to Antigravity.exe.
 * - Appends --remote-debugging-port=0 in place while preserving icons, working dirs, and existing args.
 * - Records every modified .lnk path in a local ledger so uninstall cleanly strips our flag.
 */

import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { readJsonSafe, writeJsonAtomicSync } from '../shared/state-io.mjs';
import { CDP_OPT_IN_SWITCH } from './shortcut-flags.mjs';

const PATCH_PS_SCRIPT = `
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$dirs = @(
  [Environment]::GetFolderPath('Desktop'),
  [Environment]::GetFolderPath('CommonDesktopDirectory'),
  (Join-Path $env:APPDATA 'Microsoft\\Windows\\Start Menu\\Programs'),
  (Join-Path $env:ProgramData 'Microsoft\\Windows\\Start Menu\\Programs'),
  (Join-Path $env:APPDATA 'Microsoft\\Internet Explorer\\Quick Launch\\User Pinned\\TaskBar')
) | Where-Object { $_ -and (Test-Path -LiteralPath $_) } | Select-Object -Unique

$wsh = New-Object -ComObject WScript.Shell
$patched = New-Object System.Collections.Generic.List[string]
$alreadyOk = New-Object System.Collections.Generic.List[string]
$failed = New-Object System.Collections.Generic.List[string]
$seen = New-Object 'System.Collections.Generic.HashSet[string]' ([System.StringComparer]::OrdinalIgnoreCase)

foreach ($d in $dirs) {
  $lnks = Get-ChildItem -LiteralPath $d -Recurse -Filter '*.lnk' -File -ErrorAction SilentlyContinue
  foreach ($f in $lnks) {
    $p = $f.FullName
    if (-not $seen.Add($p)) { continue }
    try {
      $sc = $wsh.CreateShortcut($p)
      $target = [string]$sc.TargetPath
      if (-not $target) { continue }
      $leaf = [System.IO.Path]::GetFileName($target)
      if ($leaf -ine 'Antigravity.exe') { continue }
      $scArgs = [string]$sc.Arguments
      if ($scArgs -match '(?i)(?:^|\\s|["''])--remote-debugging-port(?:=|\\s|$|["''])') {
        $alreadyOk.Add($p)
        continue
      }
      $sc.Arguments = if ([string]::IsNullOrWhiteSpace($scArgs)) { '${CDP_OPT_IN_SWITCH}' } else { ($scArgs.Trim() + ' ${CDP_OPT_IN_SWITCH}') }
      $sc.Save()
      $patched.Add($p)
    } catch {
      $failed.Add($p)
    }
  }
}
[PSCustomObject]@{ patched = $patched; alreadyOk = $alreadyOk; failed = $failed } | ConvertTo-Json -Compress
`;

const RESTORE_PS_SCRIPT = `
$ErrorActionPreference = 'SilentlyContinue'
[Console]::InputEncoding = [System.Text.Encoding]::UTF8
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$raw = [Console]::In.ReadToEnd()
$paths = @()
if (-not [string]::IsNullOrWhiteSpace($raw)) {
  $paths = @($raw | ConvertFrom-Json)
}
if ($paths.Count -eq 0) {
  $dirs = @(
    [Environment]::GetFolderPath('Desktop'),
    [Environment]::GetFolderPath('CommonDesktopDirectory'),
    (Join-Path $env:APPDATA 'Microsoft\\Windows\\Start Menu\\Programs'),
    (Join-Path $env:ProgramData 'Microsoft\\Windows\\Start Menu\\Programs'),
    (Join-Path $env:APPDATA 'Microsoft\\Internet Explorer\\Quick Launch\\User Pinned\\TaskBar')
  ) | Where-Object { $_ -and (Test-Path -LiteralPath $_) } | Select-Object -Unique
  foreach ($d in $dirs) {
    $paths += @(Get-ChildItem -LiteralPath $d -Recurse -Filter '*.lnk' -File -ErrorAction SilentlyContinue | Select-Object -ExpandProperty FullName)
  }
}
$wsh = New-Object -ComObject WScript.Shell
$restored = New-Object System.Collections.Generic.List[string]
foreach ($p in ($paths | Select-Object -Unique)) {
  if (-not $p -or -not (Test-Path -LiteralPath $p)) { continue }
  try {
    $sc = $wsh.CreateShortcut($p)
    $target = [string]$sc.TargetPath
    if (-not $target -or ([System.IO.Path]::GetFileName($target) -ine 'Antigravity.exe')) { continue }
    $scArgs = [string]$sc.Arguments
    if ($scArgs -match '(?i)--remote-debugging-port=0') {
      $next = ($scArgs -replace '(?i)(?:^|\\s)--remote-debugging-port=0(?=\\s|$)', ' ').Trim()
      $next = ($next -replace '\\s{2,}', ' ').Trim()
      $sc.Arguments = $next
      $sc.Save()
      $restored.Add($p)
    }
  } catch {}
}
[PSCustomObject]@{ restored = $restored } | ConvertTo-Json -Compress
`;

function parseJsonStdout(raw) {
  const txt = String(raw || '').trim();
  if (!txt) return null;
  try {
    return JSON.parse(txt);
  } catch {
    return null;
  }
}

function asArray(val) {
  if (Array.isArray(val)) return val.filter((x) => typeof x === 'string');
  if (typeof val === 'string' && val) return [val];
  return [];
}

function recordPatchedLedger(ledgerFile, paths) {
  if (!ledgerFile || paths.length === 0) return;
  const existing = readJsonSafe(ledgerFile, { shortcuts: [] });
  const set = new Set(Array.isArray(existing?.shortcuts) ? existing.shortcuts : []);
  for (const p of paths) set.add(p);
  writeJsonAtomicSync(ledgerFile, {
    updatedAt: new Date().toISOString(),
    shortcuts: [...set],
  });
}

function runPowerShellAsync(script, stdinPayload = null) {
  return new Promise((resolve) => {
    const child = spawn(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', script],
      { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] },
    );
    let stdout = '';
    const timer = setTimeout(() => {
      try { child.kill(); } catch {}
      resolve('');
    }, 15_000);
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk) => { stdout += chunk; });
    child.on('error', () => {
      clearTimeout(timer);
      resolve('');
    });
    child.on('close', () => {
      clearTimeout(timer);
      resolve(stdout);
    });
    try {
      if (stdinPayload !== null) child.stdin.end(stdinPayload, 'utf8');
      else child.stdin.end();
    } catch {
      // Ignore broken pipe
    }
  });
}

export function patchWindowsAntigravityShortcutsSync({ ledgerFile = null } = {}) {
  if (process.platform !== 'win32') {
    return { supported: false, patched: [], alreadyOk: [], failed: [] };
  }
  try {
    const out = execFileSync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', PATCH_PS_SCRIPT],
      { encoding: 'utf8', timeout: 15_000, windowsHide: true },
    );
    const parsed = parseJsonStdout(out) || {};
    const patched = asArray(parsed.patched);
    const alreadyOk = asArray(parsed.alreadyOk);
    const failed = asArray(parsed.failed);
    recordPatchedLedger(ledgerFile, patched);
    return { supported: true, patched, alreadyOk, failed };
  } catch {
    return { supported: true, patched: [], alreadyOk: [], failed: [] };
  }
}

export async function patchWindowsAntigravityShortcutsAsync({ ledgerFile = null } = {}) {
  if (process.platform !== 'win32') {
    return { supported: false, patched: [], alreadyOk: [], failed: [] };
  }
  const out = await runPowerShellAsync(PATCH_PS_SCRIPT);
  const parsed = parseJsonStdout(out) || {};
  const patched = asArray(parsed.patched);
  const alreadyOk = asArray(parsed.alreadyOk);
  const failed = asArray(parsed.failed);
  recordPatchedLedger(ledgerFile, patched);
  return { supported: true, patched, alreadyOk, failed };
}

export function restoreWindowsAntigravityShortcutsSync({ ledgerFile = null } = {}) {
  if (process.platform !== 'win32') {
    return { supported: false, restored: [] };
  }
  const ledger = ledgerFile ? readJsonSafe(ledgerFile, null) : null;
  const fromLedger = Array.isArray(ledger?.shortcuts) ? ledger.shortcuts : [];
  try {
    const out = execFileSync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', RESTORE_PS_SCRIPT],
      { input: JSON.stringify(fromLedger), encoding: 'utf8', timeout: 15_000, windowsHide: true },
    );
    const parsed = parseJsonStdout(out) || {};
    const restored = asArray(parsed.restored);
    if (ledgerFile && fs.existsSync(ledgerFile)) {
      try { fs.unlinkSync(ledgerFile); } catch {}
    }
    return { supported: true, restored };
  } catch {
    return { supported: true, restored: [] };
  }
}

export function resolveAntigravityExePath(env = process.env) {
  if (process.platform !== 'win32') return null;
  const localAppData = env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  const candidates = [
    path.join(localAppData, 'Programs', 'antigravity', 'Antigravity.exe'),
    path.join(localAppData, 'Programs', 'Antigravity', 'Antigravity.exe'),
    path.join(env.ProgramFiles || 'C:\\Program Files', 'Antigravity', 'Antigravity.exe'),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return null;
}
