<#
.SYNOPSIS
  Cleanly restarts Google Antigravity 2.0 with `--remote-debugging-port=0` and verifies
  whether Antigravity creates `DevToolsActivePort` for Prism Lite visual injection.
  Run this from an external PowerShell window (outside Antigravity).
  Never modifies official Antigravity.exe or app.asar binaries.
#>

$ErrorActionPreference = 'Stop'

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
  Write-Error 'Could not locate Antigravity.exe under %LOCALAPPDATA%\Programs\antigravity.'
  exit 1
}

Write-Output '1/4 Closing existing Antigravity processes so single-instance lock releases...'
Get-Process -Name 'Antigravity' -ErrorAction SilentlyContinue | ForEach-Object {
  try { $_.CloseMainWindow() | Out-Null } catch {}
}
Start-Sleep -Seconds 2

$stillRunning = Get-Process -Name 'Antigravity' -ErrorAction SilentlyContinue
if ($stillRunning) {
  Write-Output '    Waiting for background Antigravity tray/helper processes to exit...'
  $stillRunning | Stop-Process -Force -ErrorAction SilentlyContinue
  Start-Sleep -Seconds 2
}

$portFile = Join-Path $env:APPDATA 'Antigravity\DevToolsActivePort'
if (Test-Path $portFile) {
  Remove-Item $portFile -Force -ErrorAction SilentlyContinue
}

Write-Output "2/4 Launching: `"$targetExe`" --remote-debugging-port=0"
Start-Process -FilePath $targetExe -ArgumentList '--remote-debugging-port=0'

Write-Output '3/4 Waiting up to 12 seconds for Antigravity startup & DevToolsActivePort...'
$foundPort = $false
for ($i = 0; $i -lt 24; $i++) {
  Start-Sleep -Milliseconds 500
  if (Test-Path $portFile) {
    $foundPort = $true
    break
  }
}

Write-Output '4/4 Diagnostic Result:'
$mainProc = Get-CimInstance Win32_Process -Filter "Name='Antigravity.exe'" |
  Where-Object { $_.CommandLine -notmatch '--type=' -and $_.CommandLine -notmatch 'sidecar_sdk' } |
  Select-Object -First 1

if ($mainProc) {
  Write-Output "    Main PID     : $($mainProc.ProcessId)"
  Write-Output "    CommandLine  : $($mainProc.CommandLine)"
} else {
  Write-Output '    Main PID     : not detected yet'
}

if ($foundPort) {
  $lines = Get-Content $portFile
  Write-Output "    DevToolsPort : OK (127.0.0.1:$($lines[0]))"
  Write-Output '    Prism Lite Sidecar will attach automatically within a few seconds!'
} else {
  Write-Output '    DevToolsPort : NOT FOUND'
  Write-Output '    Note: Antigravity 44.9.1 may restrict or ignore --remote-debugging-port=0 on Windows.'
}
