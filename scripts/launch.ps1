$ErrorActionPreference = 'Stop'
$lfaRoot = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $lfaRoot
$nodeCommand = (Get-Command node -ErrorAction Stop).Source
& $nodeCommand build-site.js
if ($LASTEXITCODE -ne 0) { throw 'The site could not be built.' }
$lfaUrl = 'http://127.0.0.1:3456'
try { $running = Invoke-RestMethod -Uri "$lfaUrl/api/league" -TimeoutSec 2 } catch { $running = $null }
if ($running.teams) { Start-Process $lfaUrl; exit }
$lfaProcess = Start-Process -FilePath $nodeCommand -ArgumentList 'serve-cards.js' -WorkingDirectory $lfaRoot -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $lfaRoot 'server.log') -RedirectStandardError (Join-Path $lfaRoot 'server-error.log')
try {
    $ready = $false
    for ($attempt = 0; $attempt -lt 20; $attempt++) {
        if ($lfaProcess.HasExited) { throw 'Server failed. See server-error.log.' }
        try { $null = Invoke-RestMethod -Uri "$lfaUrl/api/league" -TimeoutSec 1; $ready = $true; break } catch { Start-Sleep -Milliseconds 500 }
    }
    if (-not $ready) { throw 'Server did not become ready.' }
    Start-Process $lfaUrl
    Write-Host "Simulator is running at $lfaUrl"
    $null = Read-Host 'Press Enter to stop this simulator'
} finally {
    if (-not $lfaProcess.HasExited) { Stop-Process -InputObject $lfaProcess }
}
