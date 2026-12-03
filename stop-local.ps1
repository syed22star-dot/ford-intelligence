# Stops local Ford Intelligence backend and frontend processes launched by start-local.ps1
$Root = $PSScriptRoot
$PidFile = Join-Path $Root ".local-pids.json"

if (-not (Test-Path $PidFile)) {
    Write-Host "No .local-pids.json found. Checking ports 8000 and 3005..." -ForegroundColor Yellow
    foreach ($port in @(8000, 3005)) {
        Get-NetTCPConnection -LocalPort $port -ErrorAction SilentlyContinue | ForEach-Object {
            if ($_.OwningProcess -gt 4) {
                taskkill /F /T /PID $_.OwningProcess 2>$null | Out-Null
                Write-Host "Stopped PID $($_.OwningProcess) on port $port"
            }
        }
    }
    exit 0
}

$data = Get-Content $PidFile -Raw | ConvertFrom-Json
foreach ($p in @($data.backend_pid, $data.frontend_pid)) {
    if ($p) {
        taskkill /F /T /PID $p 2>$null | Out-Null
        Write-Host "Stopped process tree PID $p"
    }
}
Remove-Item $PidFile -Force -ErrorAction SilentlyContinue
Write-Host "Ford Intelligence local servers stopped." -ForegroundColor Green
