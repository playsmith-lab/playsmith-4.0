# Start the PLAYSMITH public mirror: local static server + Cloudflare Quick Tunnel.
# Usage:
#   powershell -ExecutionPolicy Bypass -File tools/start-mirror.ps1
#   powershell -ExecutionPolicy Bypass -File tools/start-mirror.ps1 -Port 8124 -Cloudflared "C:\tools\cloudflared.exe"
#
# It does not stop other processes. If the port is already owned by serve.mjs,
# it reuses that server and only starts the tunnel.

param(
  [int]$Port = 8123,
  [string]$Cloudflared = "cloudflared"
)

$ErrorActionPreference = "Stop"
$repo = Split-Path -Parent $PSScriptRoot
$evidence = Join-Path $repo "evidence"
New-Item -ItemType Directory -Force -Path $evidence | Out-Null

$serverLog = Join-Path $evidence "mirror-server.log"
$serverErr = Join-Path $evidence "mirror-server.err.log"
$tunnelOut = Join-Path $evidence "mirror-tunnel.out.log"
$tunnelErr = Join-Path $evidence "mirror-tunnel.err.log"

$listener = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
if (-not $listener) {
  $node = (Get-Command node -ErrorAction Stop).Source
  $servePath = Join-Path $repo "tools\serve.mjs"
  $server = Start-Process -FilePath $node `
    -ArgumentList @("`"$servePath`"", "--port", "$Port") `
    -WorkingDirectory $repo -RedirectStandardOutput $serverLog -RedirectStandardError $serverErr `
    -WindowStyle Hidden -PassThru
  Write-Output "server pid=$($server.Id) port=$Port"
} else {
  Write-Output "server already listening on $Port (pid=$($listener.OwningProcess)); reusing it"
}

$probe = $null
for ($i = 0; $i -lt 15; $i++) {
  Start-Sleep -Milliseconds 500
  try {
    $probe = Invoke-WebRequest -Uri "http://127.0.0.1:$Port/" -UseBasicParsing -TimeoutSec 3
    if ($probe.StatusCode -eq 200) { break }
  } catch { }
}
if (-not $probe -or $probe.StatusCode -ne 200) {
  throw "local server did not return 200 on port $Port; see $serverErr"
}

$cf = $Cloudflared
if (-not (Test-Path -LiteralPath $cf)) {
  $cmd = Get-Command $Cloudflared -ErrorAction SilentlyContinue
  if (-not $cmd) { throw "cloudflared not found. Pass -Cloudflared <absolute path> or put it on PATH." }
  $cf = $cmd.Source
}

$tunnel = Start-Process -FilePath $cf `
  -ArgumentList @("tunnel", "--url", "http://127.0.0.1:$Port", "--no-autoupdate") `
  -WorkingDirectory $repo -RedirectStandardOutput $tunnelOut -RedirectStandardError $tunnelErr `
  -WindowStyle Hidden -PassThru
Write-Output "tunnel pid=$($tunnel.Id)"

$url = $null
for ($i = 0; $i -lt 40; $i++) {
  Start-Sleep -Seconds 2
  $text = Get-Content -LiteralPath $tunnelErr -Raw -ErrorAction SilentlyContinue
  if ($text -match "https://[a-z0-9-]+\.trycloudflare\.com") { $url = $Matches[0]; break }
  if ($text -match "status 429|provisioning failed") {
    throw "Cloudflare refused a new Quick Tunnel (429 / provisioning failed). Wait a few minutes and retry; the already-running tunnel is unaffected. For production use a named tunnel."
  }
}
if (-not $url) { throw "tunnel URL not found in $tunnelErr (see log)" }

Write-Output "URL $url"
Write-Output "  /              workbench"
Write-Output "  /examples/gate-doctor/   Gate Doctor"
Write-Output "  /README.md     repo readme"
Write-Output "Stop: Stop-Process -Id $($tunnel.Id) and the server pid above."
