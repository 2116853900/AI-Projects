Write-Host "=== Checking port 9222 ==="
$connections = Get-NetTCPConnection -LocalPort 9222 -ErrorAction SilentlyContinue
if ($connections) {
    Write-Host "Port 9222 is LISTENING"
    $connections | Select-Object LocalAddress, LocalPort, State, OwningProcess | Format-Table
} else {
    Write-Host "Port 9222 is NOT listening"
}

Write-Host "`n=== Testing HTTP ==="
try {
    $r = Invoke-WebRequest -Uri 'http://localhost:9222/json/version' -UseBasicParsing -TimeoutSec 5
    Write-Host "localhost works: $($r.StatusCode)"
    Write-Host $r.Content
} catch {
    Write-Host "localhost failed: $($_.Exception.Message)"
}

try {
    $r = Invoke-WebRequest -Uri 'http://127.0.0.1:9222/json/version' -UseBasicParsing -TimeoutSec 5
    Write-Host "127.0.0.1 works: $($r.StatusCode)"
} catch {
    Write-Host "127.0.0.1 failed: $($_.Exception.Message)"
}
