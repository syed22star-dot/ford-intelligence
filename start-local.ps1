# Ford Intelligence — Local Restart Launcher (FINAL LOCAL PORTFOLIO RELEASE)
# Starts FastAPI Backend (:8000) and Next.js Frontend (:3005) cleanly after reboot.
param(
    [int]$BackendPort = 8000,
    [int]$FrontendPort = 3005,
    [switch]$OpenBrowser
)

$ErrorActionPreference = "Stop"
$Root = $PSScriptRoot
$BackendDir = Join-Path $Root "backend"
$FrontendDir = Join-Path $Root "frontend"
$PidFile = Join-Path $Root ".local-pids.json"

# Stop any prior instance tracked by this launcher
if (Test-Path $PidFile) {
    try {
        $prev = Get-Content $PidFile -Raw | ConvertFrom-Json
        foreach ($p in @($prev.backend_pid, $prev.frontend_pid)) {
            if ($p) {
                $proc = Get-Process -Id $p -ErrorAction SilentlyContinue
                if ($proc) { Stop-Process -Id $p -Force -ErrorAction SilentlyContinue }
            }
        }
    } catch {}
    Remove-Item $PidFile -Force -ErrorAction SilentlyContinue
}

# Resolve Python interpreter (prefer local .venv if present, fallback to global python)
$VenvPython = Join-Path $BackendDir ".venv\Scripts\python.exe"
$PythonExe = if (Test-Path $VenvPython) { $VenvPython } else { "python" }

# Bootstrap frontend dependencies/build automatically if restored from a clean snapshot
if (-not (Test-Path (Join-Path $FrontendDir "node_modules"))) {
    Write-Host "[1/4] Installing frontend dependencies (npm ci)..." -ForegroundColor Cyan
    Push-Location $FrontendDir
    npm ci
    Pop-Location
}
if (-not (Test-Path (Join-Path $FrontendDir ".next"))) {
    Write-Host "[2/4] Building Next.js production bundle (npm run build)..." -ForegroundColor Cyan
    Push-Location $FrontendDir
    $env:NEXT_PUBLIC_API_BASE_URL = "http://127.0.0.1:$BackendPort"
    npm run build
    Pop-Location
}

# Secure non-secret runtime environment for local session
if (-not $env:ALLOWED_ORIGINS) {
    $env:ALLOWED_ORIGINS = "http://localhost:$FrontendPort,http://127.0.0.1:$FrontendPort,http://localhost:3000,http://127.0.0.1:3000"
}
if (-not $env:LOG_LEVEL) { $env:LOG_LEVEL = "INFO" }
if (-not $env:RATE_LIMIT_PER_MIN) { $env:RATE_LIMIT_PER_MIN = "180" }
if (-not $env:MAX_REQUEST_BYTES) { $env:MAX_REQUEST_BYTES = "1048576" }
if (-not $env:NEXT_PUBLIC_API_BASE_URL) { $env:NEXT_PUBLIC_API_BASE_URL = "http://127.0.0.1:$BackendPort" }

$LogsDir = Join-Path $Root "logs"
New-Item -ItemType Directory -Force -Path $LogsDir | Out-Null
$BeOut = Join-Path $LogsDir "backend-local.out.log"
$BeErr = Join-Path $LogsDir "backend-local.err.log"
$FeOut = Join-Path $LogsDir "frontend-local.out.log"
$FeErr = Join-Path $LogsDir "frontend-local.err.log"

Write-Host "[3/4] Starting FastAPI Backend on http://127.0.0.1:$BackendPort ..." -ForegroundColor Cyan
$beProc = Start-Process -FilePath $PythonExe `
    -ArgumentList "-m", "uvicorn", "ford.api:app", "--host", "127.0.0.1", "--port", "$BackendPort" `
    -WorkingDirectory $BackendDir `
    -RedirectStandardOutput $BeOut -RedirectStandardError $BeErr `
    -WindowStyle Hidden -PassThru

Write-Host "[4/4] Starting Next.js Frontend on http://127.0.0.1:$FrontendPort ..." -ForegroundColor Cyan
$feProc = Start-Process -FilePath "cmd.exe" `
    -ArgumentList "/c", "npx next start -p $FrontendPort -H 127.0.0.1" `
    -WorkingDirectory $FrontendDir `
    -RedirectStandardOutput $FeOut -RedirectStandardError $FeErr `
    -WindowStyle Hidden -PassThru

@{
    started_at_utc = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
    backend_pid = $beProc.Id
    frontend_pid = $feProc.Id
    backend_url = "http://127.0.0.1:$BackendPort"
    frontend_url = "http://127.0.0.1:$FrontendPort"
} | ConvertTo-Json | Set-Content -Path $PidFile -Encoding UTF8

function Wait-Http200([string]$Url, [int]$TimeoutSec = 60) {
    $deadline = (Get-Date).AddSeconds($TimeoutSec)
    while ((Get-Date) -lt $deadline) {
        try {
            $r = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 3
            if ($r.StatusCode -eq 200) { return $true }
        } catch {}
        Start-Sleep -Milliseconds 400
    }
    return $false
}

$beOk = Wait-Http200 "http://127.0.0.1:$BackendPort/health" 60
$feOk = Wait-Http200 "http://127.0.0.1:$FrontendPort/" 60

if ($beOk -and $feOk) {
    Write-Host ""
    Write-Host "Ford Intelligence is running (FINAL LOCAL PORTFOLIO RELEASE):" -ForegroundColor Green
    Write-Host "  Web App (Overview):  http://127.0.0.1:$FrontendPort/"
    Write-Host "  Luxury 3D Showroom:  http://127.0.0.1:$FrontendPort/showroom/experience"
    Write-Host "  Backend API Health:  http://127.0.0.1:$BackendPort/health"
    Write-Host "  OpenAPI Docs:        http://127.0.0.1:$BackendPort/docs"
    Write-Host "To stop both servers cleanly: .\stop-local.ps1" -ForegroundColor Yellow
    if ($OpenBrowser) { Start-Process "http://127.0.0.1:$FrontendPort/" }
} else {
    Write-Error "Startup timed out (backend=$beOk, frontend=$feOk). Inspect logs under $LogsDir."
    exit 1
}
