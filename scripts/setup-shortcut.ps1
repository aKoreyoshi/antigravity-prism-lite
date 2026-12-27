<#
.SYNOPSIS
  Creates or removes a dedicated, non-destructive Windows shortcut for launching
  Google Antigravity 2.0 with local loopback `--remote-debugging-port=0` enabled.
  Never modifies official Antigravity.exe or app.asar binaries.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts/setup-shortcut.ps1 -Action create
  powershell -ExecutionPolicy Bypass -File scripts/setup-shortcut.ps1 -Action remove
#>
param(
  [ValidateSet('create', 'remove')]
  [string]$Action = 'create'
)

$ErrorActionPreference = 'Stop'

$desktopDir = [Environment]::GetFolderPath('Desktop')
$shortcutPath = Join-Path $desktopDir 'Antigravity (Prism Lite).lnk'

if ($Action -eq 'remove') {
  if (Test-Path $shortcutPath) {
    Remove-Item -Path $shortcutPath -Force
    Write-Output "Removed shortcut: $shortcutPath"
  } else {
    Write-Output "Shortcut not found: $shortcutPath"
  }
  exit 0
}

$exeCandidates = @(
  (Join-Path $env:LOCALAPPDATA 'Programs\antigravity\Antigravity.exe'),
  (Join-Path $env:LOCALAPPDATA 'Programs\Antigravity\Antigravity.exe')
)

$targetExe = $null
foreach ($candidate in $exeCandidates) {
  if (Test-Path $candidate) {
    $targetExe = $candidate
    break
  }
}

if (-not $targetExe) {
  Write-Error "Could not locate Antigravity.exe under %LOCALAPPDATA%\Programs\antigravity."
  exit 1
}

$wsh = New-Object -ComObject WScript.Shell
$shortcut = $wsh.CreateShortcut($shortcutPath)
$shortcut.TargetPath = $targetExe
$shortcut.Arguments = '--remote-debugging-port=0'
$shortcut.WorkingDirectory = Split-Path -Parent $targetExe
$shortcut.IconLocation = "$targetExe,0"
$shortcut.Description = 'Launch Google Antigravity 2.0 with loopback-only debugging for Prism Lite visual themes'
$shortcut.Save()

Write-Output "Created non-destructive shortcut: $shortcutPath"
Write-Output "Target: `"$targetExe`" --remote-debugging-port=0"
