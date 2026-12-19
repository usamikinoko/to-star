$ErrorActionPreference = "Stop"
$ProjectRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$DevPort = 1420
$TotalSteps = 5

function Write-Step {
    param(
        [int]$Step,
        [string]$Message
    )
    Write-Host ""
    Write-Host "[To Star] [$Step/$TotalSteps] $Message" -ForegroundColor Cyan
}

function Stop-DevPortProcess {
    param([int]$Port)
    $connections = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
    foreach ($connection in $connections) {
        $ownerPid = $connection.OwningProcess
        if ($ownerPid -and $ownerPid -ne $PID) {
            & taskkill.exe /PID $ownerPid /T /F *> $null
        }
    }
}

function Stop-ProjectAppProcess {
    $appProcesses = Get-CimInstance Win32_Process -Filter "Name = 'to-star.exe'" -ErrorAction SilentlyContinue
    foreach ($appProcess in $appProcesses) {
        if ($appProcess.ExecutablePath -like "$ProjectRoot\src-tauri\target\*") {
            & taskkill.exe /PID $appProcess.ProcessId /T /F *> $null
        }
    }
}

$Host.UI.RawUI.WindowTitle = "To Star - Development"
Set-Location $ProjectRoot

Write-Step 1 "Checking toolchain and project files"
$pnpmCommand = Get-Command pnpm -ErrorAction SilentlyContinue
if (-not $pnpmCommand) {
    Write-Host "[To Star] pnpm was not found in PATH." -ForegroundColor Red
    exit 1
}
if (-not (Get-Command cargo -ErrorAction SilentlyContinue)) {
    Write-Host "[To Star] cargo was not found in PATH." -ForegroundColor Red
    exit 1
}
if (-not (Test-Path (Join-Path $ProjectRoot "src-tauri\tauri.conf.json"))) {
    Write-Host "[To Star] Tauri configuration is missing." -ForegroundColor Red
    exit 1
}
Write-Host "  pnpm and Rust toolchain are ready."

Write-Step 2 "Preparing frontend dependencies"
$nodeModulesPath = Join-Path $ProjectRoot "node_modules"
if (-not (Test-Path $nodeModulesPath)) {
    & $pnpmCommand.Source install
    if ($LASTEXITCODE -ne 0) {
        Write-Host "[To Star] Dependency installation failed." -ForegroundColor Red
        exit $LASTEXITCODE
    }
} else {
    Write-Host "  node_modules already exists."
}

Write-Step 3 "Checking development port $DevPort"
$portListeners = Get-NetTCPConnection -LocalPort $DevPort -State Listen -ErrorAction SilentlyContinue
if ($portListeners) {
    Write-Host "  Releasing stale listener on port $DevPort."
    Stop-DevPortProcess -Port $DevPort
} else {
    Write-Host "  Port $DevPort is available."
}

Write-Step 4 "Starting Tauri development session"
Write-Host "  Close the app window or press Ctrl+C to stop."
$devProcess = Start-Process -FilePath "cmd.exe" -ArgumentList "/d /c pnpm tauri dev" -WorkingDirectory $ProjectRoot -NoNewWindow -PassThru
$exitCode = 0

try {
    Wait-Process -Id $devProcess.Id -ErrorAction SilentlyContinue
    $devProcess.Refresh()
    if ($null -ne $devProcess.ExitCode) {
        $exitCode = $devProcess.ExitCode
    }
} finally {
    Write-Step 5 "Cleaning up development processes"
    $devProcess.Refresh()
    if (-not $devProcess.HasExited) {
        & taskkill.exe /PID $devProcess.Id /T /F *> $null
    }
    Stop-DevPortProcess -Port $DevPort
    Stop-ProjectAppProcess
    Write-Host "  Development processes stopped."
}

exit $exitCode
