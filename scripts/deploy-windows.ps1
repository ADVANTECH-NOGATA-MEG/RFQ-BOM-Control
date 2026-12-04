<#
.SYNOPSIS
  Build RFQ-BOM-Control and publish it to a folder, running as an NSSM Windows service.

.DESCRIPTION
  Run this from the repo after `git pull`. It:
    1. installs dependencies and builds the frontend (the repo's dist/ is not touched)
    2. stages backend + frontend + production node_modules
    3. stops the service, backs up the data folder, swaps in the new app
    4. (re)configures and starts the NSSM service, then health-checks it
       - if the health check fails it rolls back to the previous app automatically

  Publish folder layout:
    <PublishDir>\app\              server\, web\ (built frontend), node_modules\, package.json
    <PublishDir>\app.previous\     the app from the last deploy (used for rollback)
    <PublishDir>\data\             rfq.db + json data; created once, NEVER overwritten by deploys
    <PublishDir>\data-backups\     zip of data\ taken before every deploy
    <PublishDir>\logs\             service log (rotated by NSSM)

.EXAMPLE
  # First deploy, copying the repo's current data/ into the publish folder
  powershell -ExecutionPolicy Bypass -File scripts\deploy-windows.ps1 -PublishDir D:\RFQ-BOM -SeedData

.EXAMPLE
  # Normal update after git pull
  powershell -ExecutionPolicy Bypass -File scripts\deploy-windows.ps1 -PublishDir D:\RFQ-BOM
#>
[CmdletBinding()]
param(
  # Folder everything is published to.
  [Parameter(Mandatory = $true)]
  [string]$PublishDir,

  # Windows service name.
  [string]$ServiceName = 'RFQ-BOM',

  # Port the app listens on (browser URL: http://<server>:<Port>).
  [int]$Port = 3001,

  # Run the unit tests before publishing; abort if they fail.
  [switch]$RunTests,

  # First deploy only: copy the repo's data\ (rfq.db, users, roles...) into <PublishDir>\data.
  # Ignored if <PublishDir>\data already contains data.
  [switch]$SeedData,

  # Create an inbound firewall rule for -Port if one does not exist.
  [switch]$OpenFirewall,

  # Publish files only; do not touch the Windows service (for testing).
  [switch]$NoService,

  # How many data backup zips to keep.
  [int]$KeepDataBackups = 20,

  # URL users' browsers use to open the Forecast system, e.g. http://forecast-server:5190/#/login
  # Baked into the frontend at build time. Leave empty and the menu shows "not configured".
  # Must NOT be localhost/127.0.0.1 (that would be each user's own PC).
  [string]$ForecastUrl = ''
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version 2.0

# ---------------------------------------------------------------- helpers
function Write-Step([string]$msg) { Write-Host "`n==> $msg" -ForegroundColor Cyan }

function Invoke-Native {
  param([string]$Exe, [string[]]$Arguments, [string]$WorkDir = $null)
  $prev = Get-Location
  try {
    if ($WorkDir) { Set-Location $WorkDir }
    & $Exe @Arguments
    if ($LASTEXITCODE -ne 0) { throw "'$Exe $($Arguments -join ' ')' failed with exit code $LASTEXITCODE" }
  } finally {
    Set-Location $prev
  }
}

function Get-ServiceState([string]$name) {
  $svc = Get-Service -Name $name -ErrorAction SilentlyContinue
  if ($svc) { return $svc.Status.ToString() } else { return $null }
}

function Stop-AppService([string]$name) {
  if (-not (Get-ServiceState $name)) { return }
  if ((Get-ServiceState $name) -ne 'Stopped') {
    Write-Host "Stopping service $name (state: $(Get-ServiceState $name)) ..."
    # Non-blocking stop request. `nssm stop` can wait forever when the service is stuck in
    # START_PENDING (app crash-looping), because such a service does not accept stop controls.
    & sc.exe stop $name 2>&1 | Out-Null
    $global:LASTEXITCODE = 0
    $deadline = (Get-Date).AddSeconds(30)
    while ((Get-ServiceState $name) -ne 'Stopped' -and (Get-Date) -lt $deadline) { Start-Sleep -Milliseconds 500 }

    if ((Get-ServiceState $name) -ne 'Stopped') {
      $svcPid = (Get-CimInstance Win32_Service -Filter "Name='$name'").ProcessId
      Write-Warning "Service $name did not stop (state: $(Get-ServiceState $name)); killing process tree PID $svcPid."
      if ($svcPid) { & taskkill.exe /PID $svcPid /T /F 2>&1 | Out-Null; $global:LASTEXITCODE = 0 }
      $deadline = (Get-Date).AddSeconds(30)
      while ((Get-ServiceState $name) -ne 'Stopped') {
        if ((Get-Date) -gt $deadline) { throw "Service $name could not be stopped; stop it manually and re-run." }
        Start-Sleep -Milliseconds 500
      }
    }
  }
  # give Windows a moment to release file locks on node_modules\*.node
  Start-Sleep -Seconds 2
}

function Start-AppService([string]$name) {
  # `nssm start` exits 1 with "Unexpected status SERVICE_START_PENDING" when the app
  # simply needs a few seconds to come up, so don't trust its exit code; wait for the real state.
  & $script:Nssm start $name 2>&1 | ForEach-Object { Write-Host $_ }
  $global:LASTEXITCODE = 0
  $deadline = (Get-Date).AddSeconds(60)
  while ((Get-ServiceState $name) -ne 'Running') {
    if ((Get-Date) -gt $deadline) {
      Write-Warning "Service $name is '$(Get-ServiceState $name)' after 60s (the app is probably crashing on start)."
      return $false
    }
    Start-Sleep -Milliseconds 500
  }
  return $true
}

function Test-AppHealth([int]$port, [int]$timeoutSec = 45) {
  $deadline = (Get-Date).AddSeconds($timeoutSec)
  while ((Get-Date) -lt $deadline) {
    try {
      $api = Invoke-WebRequest -UseBasicParsing -TimeoutSec 5 "http://127.0.0.1:$port/api/health"
      $web = Invoke-WebRequest -UseBasicParsing -TimeoutSec 5 "http://127.0.0.1:$port/"
      if ($api.StatusCode -eq 200 -and $web.StatusCode -eq 200 -and $web.Content -match '<div id="root">') { return $true }
    } catch { }
    Start-Sleep -Seconds 1
  }
  return $false
}

function Copy-Tree([string]$from, [string]$to, [string[]]$excludeDirs = @(), [string[]]$excludeFiles = @()) {
  $rcArgs = @($from, $to, '/E', '/NFL', '/NDL', '/NJH', '/NJS', '/NP', '/R:2', '/W:2')
  if ($excludeDirs.Count)  { $rcArgs += '/XD'; $rcArgs += $excludeDirs }
  if ($excludeFiles.Count) { $rcArgs += '/XF'; $rcArgs += $excludeFiles }
  & robocopy.exe @rcArgs | Out-Null
  if ($LASTEXITCODE -ge 8) { throw "robocopy $from -> $to failed (exit $LASTEXITCODE)" }
  $global:LASTEXITCODE = 0
}

# ---------------------------------------------------------------- paths & checks
$SourceDir   = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$PublishDir  = [IO.Path]::GetFullPath($PublishDir)
$AppDir      = Join-Path $PublishDir 'app'
$PrevDir     = Join-Path $PublishDir 'app.previous'
$StageDir    = Join-Path $PublishDir 'staging'
$DataDir     = Join-Path $PublishDir 'data'
$DataBakDir  = Join-Path $PublishDir 'data-backups'
$LogDir      = Join-Path $PublishDir 'logs'

if ($PublishDir.StartsWith($SourceDir, [StringComparison]::OrdinalIgnoreCase)) {
  throw "PublishDir must be outside the source folder ($SourceDir)."
}

$Npm  = (Get-Command npm.cmd -ErrorAction Stop).Source
$Node = (Get-Command node.exe -ErrorAction Stop).Source
$script:Nssm = $null
if (-not $NoService) {
  $cmd = Get-Command nssm.exe -ErrorAction SilentlyContinue
  if (-not $cmd) { throw 'nssm.exe not found on PATH.' }
  $script:Nssm = $cmd.Source
  $isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
  if (-not $isAdmin) { throw 'Run this script from an Administrator PowerShell (needed to manage the service).' }
}

$commit = 'unknown'
try {
  $commit = (& git -C $SourceDir rev-parse --short HEAD 2>$null)
  $dirty = (& git -C $SourceDir status --porcelain --untracked-files=no 2>$null)
  if ($dirty) { Write-Warning 'Source folder has uncommitted changes; they will be included in this build.' }
} catch { }

Write-Host "Source : $SourceDir (commit $commit)"
Write-Host "Publish: $PublishDir"
Write-Host "Node   : $Node ($(& $Node -v))"

foreach ($d in @($PublishDir, $DataDir, $DataBakDir, $LogDir)) {
  New-Item -ItemType Directory -Force -Path $d | Out-Null
}
if (Test-Path $StageDir) { Remove-Item -Recurse -Force $StageDir }
New-Item -ItemType Directory -Force -Path $StageDir | Out-Null

# ---------------------------------------------------------------- 1. build
Write-Step 'Installing build dependencies (npm ci)'
Invoke-Native $Npm @('ci', '--no-audit', '--no-fund') $SourceDir

if ($RunTests) {
  Write-Step 'Running tests'
  Invoke-Native $Npm @('test') $SourceDir
}

Write-Step 'Building frontend'
$StageApp = Join-Path $StageDir 'app'
$StageWeb = Join-Path $StageApp 'web'
if ($ForecastUrl -match '^https?://(localhost|127\.|\[::1\])') {
  throw "-ForecastUrl must be an address users' PCs can reach, not $ForecastUrl"
}
if ($ForecastUrl) { Write-Host "Forecast URL: $ForecastUrl" } else { Write-Warning 'No -ForecastUrl given: the Forecast menu will show "not configured".' }
$env:VITE_FORECAST_URL = $ForecastUrl
try {
  # Build straight into staging so the repo's (tracked) dist\ folder is left untouched.
  Invoke-Native $Npm @('run', 'build', '--', '--outDir', $StageWeb, '--emptyOutDir') $SourceDir
} finally {
  Remove-Item Env:\VITE_FORECAST_URL -ErrorAction SilentlyContinue
}
if (-not (Test-Path (Join-Path $StageWeb 'index.html'))) { throw 'Frontend build produced no index.html' }

# ---------------------------------------------------------------- 2. stage backend
Write-Step 'Staging backend'
Copy-Tree (Join-Path $SourceDir 'server') (Join-Path $StageApp 'server') -excludeDirs @('__tests__', 'tests')
Copy-Item (Join-Path $SourceDir 'package.json')      $StageApp
Copy-Item (Join-Path $SourceDir 'package-lock.json') $StageApp
"commit=$commit`r`nbuilt=$(Get-Date -Format s)`r`nsource=$SourceDir" | Set-Content -Encoding ASCII (Join-Path $StageApp 'VERSION.txt')

Write-Step 'Installing production dependencies'
Invoke-Native $Npm @('ci', '--omit=dev', '--no-audit', '--no-fund') $StageApp
# Fail early if the native SQLite module did not install (e.g. install script blocked).
Invoke-Native $Node @('-e', "require('better-sqlite3')(':memory:').prepare('select 1').get()") $StageApp

# ---------------------------------------------------------------- 3. data (first deploy)
$hasData = @(Get-ChildItem -Path $DataDir -File -ErrorAction SilentlyContinue).Count -gt 0
if (-not $hasData) {
  if ($SeedData) {
    Write-Step 'Seeding data folder from repo data\ (first deploy)'
    # rfq.db, rfq.db-wal and rfq.db-shm must be copied together.
    Copy-Tree (Join-Path $SourceDir 'data') $DataDir -excludeDirs @('backups')
  } else {
    Write-Host 'Data folder is empty: the app will start with an empty database and default admin/admin user.'
  }
} elseif ($SeedData) {
  Write-Warning "-SeedData ignored: $DataDir already contains data."
}

# ---------------------------------------------------------------- 4. stop, back up, swap
if (-not $NoService) { Stop-AppService $ServiceName }

if (@(Get-ChildItem -Path $DataDir -Recurse -File -ErrorAction SilentlyContinue).Count -gt 0) {
  Write-Step 'Backing up data folder'
  $zip = Join-Path $DataBakDir ("data-{0}-{1}.zip" -f (Get-Date -Format 'yyyyMMdd-HHmmss'), $commit)
  $toZip = Get-ChildItem -Path $DataDir | Where-Object { $_.Name -ne 'backups' }
  if ($toZip) { Compress-Archive -Path $toZip.FullName -DestinationPath $zip -CompressionLevel Optimal }
  Write-Host "Saved $zip"
  Get-ChildItem $DataBakDir -Filter 'data-*.zip' | Sort-Object LastWriteTime -Descending |
    Select-Object -Skip $KeepDataBackups | Remove-Item -Force
}

Write-Step 'Switching to new version'
if (Test-Path $PrevDir) { Remove-Item -Recurse -Force $PrevDir }
if (Test-Path $AppDir)  { Rename-Item $AppDir $PrevDir }
Move-Item $StageApp $AppDir
Remove-Item -Recurse -Force $StageDir

if ($NoService) {
  Write-Step 'Done (-NoService: service not touched)'
  Write-Host "Start manually:  cd `"$AppDir`"; `$env:RFQ_DATA_DIR='$DataDir'; `$env:RFQ_WEB_DIR='$AppDir\web'; `$env:PORT='$Port'; node server\index.mjs"
  return
}

# ---------------------------------------------------------------- 5. service
Write-Step "Configuring service $ServiceName"
if (-not (Get-ServiceState $ServiceName)) {
  Invoke-Native $script:Nssm @('install', $ServiceName, $Node, 'server\index.mjs')
}
$nssmSettings = @(
  @('Application', $Node),
  @('AppParameters', 'server\index.mjs'),
  @('AppDirectory', $AppDir),
  @('DisplayName', 'RFQ BOM Control'),
  @('Description', 'RFQ BOM Control web app (API + frontend)'),
  @('Start', 'SERVICE_AUTO_START'),
  @('AppStdout', (Join-Path $LogDir 'rfq.log')),
  @('AppStderr', (Join-Path $LogDir 'rfq.log')),
  @('AppRotateFiles', '1'),
  @('AppRotateOnline', '1'),
  @('AppRotateBytes', '10485760'),
  @('AppExit', 'Default', 'Restart'),
  @('AppRestartDelay', '5000')
)
foreach ($s in $nssmSettings) { Invoke-Native $script:Nssm (@('set', $ServiceName) + $s) | Out-Null }
Invoke-Native $script:Nssm @('set', $ServiceName, 'AppEnvironmentExtra',
  "PORT=$Port", 'HOST=0.0.0.0', 'NODE_ENV=production',
  "RFQ_DATA_DIR=$DataDir", "RFQ_WEB_DIR=$(Join-Path $AppDir 'web')") | Out-Null

if ($OpenFirewall) {
  $ruleName = "$ServiceName (TCP $Port)"
  if (-not (Get-NetFirewallRule -DisplayName $ruleName -ErrorAction SilentlyContinue)) {
    New-NetFirewallRule -DisplayName $ruleName -Direction Inbound -Protocol TCP -LocalPort $Port -Action Allow | Out-Null
    Write-Host "Firewall rule '$ruleName' created."
  }
}

Write-Step 'Starting service'
$started = Start-AppService $ServiceName

if ($started -and (Test-AppHealth $Port)) {
  Write-Step "Deployed $commit"
  Write-Host "Open http://$($env:COMPUTERNAME):$Port/"
  Write-Host "Logs: $LogDir"
  exit 0
}

# ---------------------------------------------------------------- rollback
Write-Warning "Health check failed. Last log lines:"
Get-Content (Join-Path $LogDir 'rfq.log') -Tail 30 -ErrorAction SilentlyContinue
if (Test-Path $PrevDir) {
  Write-Warning 'Rolling back to previous version...'
  Stop-AppService $ServiceName
  $failed = Join-Path $PublishDir ('app.failed-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
  Rename-Item $AppDir $failed
  Rename-Item $PrevDir $AppDir
  $restarted = Start-AppService $ServiceName
  if ($restarted -and (Test-AppHealth $Port)) { Write-Warning "Rolled back; failed build kept at $failed" }
  else { Write-Warning 'Previous version did not come up either; check the log.' }
}
exit 1
