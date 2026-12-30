# Starts abou.ai: the Python server and the site, each in its own window.
Set-Location $PSScriptRoot
Get-NetTCPConnection -LocalPort 5000,5173,5174 -State Listen -ErrorAction SilentlyContinue |
  ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }

# Keys are asked once, then kept in this file, encrypted by Windows for your user account only.
$saved = Join-Path $PSScriptRoot "server\data\keys.xml"
$keys = $null
if (Test-Path $saved) { try { $keys = Import-Clixml $saved } catch { $keys = $null } }

if (-not $keys) {
  Write-Host "First start: these are asked once and saved encrypted on this PC."
  Write-Host "Paste with a right-click, then press Enter. Hidden text does not show, that is normal."
  $gemini = Read-Host "Gemini key" -AsSecureString
  if ($gemini.Length -eq 0) { Write-Host "No key entered."; Read-Host "Press Enter to close"; exit 1 }
  $mail = (Read-Host "Gmail address that sends the codes (Enter to skip)").Trim()
  $app = New-Object System.Security.SecureString
  if ($mail) { $app = Read-Host "Gmail app password" -AsSecureString }
  $keys = [pscustomobject]@{ Gemini = $gemini; Mail = $mail; MailPassword = $app }
  New-Item -ItemType Directory -Force (Split-Path $saved) | Out-Null
  $keys | Export-Clixml $saved
}

if (-not $keys.PSObject.Properties['CfAccount']) {
  Write-Host ""
  Write-Host "Pictures (Cloudflare). Press Enter twice to skip."
  # Accepts the bare ID or the dashboard address that contains it.
  $text = Read-Host "Cloudflare Account ID"
  $account = [regex]::Match($text, '[0-9a-fA-F]{32}').Value
  if ($text -and -not $account) { Write-Host "No account ID found in that text, pictures stay off for now." }
  $token = Read-Host "Cloudflare API token" -AsSecureString
  if ($account -and $token.Length -gt 0) {
    $keys | Add-Member -NotePropertyName CfAccount -NotePropertyValue $account
    $keys | Add-Member -NotePropertyName CfToken -NotePropertyValue $token
    $keys | Export-Clixml $saved
  }
}

function Show-Secret($secure) { [System.Net.NetworkCredential]::new('', $secure).Password.Trim() }
$env:AI_API_KEY = Show-Secret $keys.Gemini
$env:SMTP_USER = $keys.Mail
$env:SMTP_PASSWORD = Show-Secret $keys.MailPassword
$env:AI_MODEL = "gemini-3.5-flash-lite"
$env:CF_ACCOUNT_ID = $keys.CfAccount
$env:CF_API_TOKEN = if ($keys.CfToken) { Show-Secret $keys.CfToken } else { "" }
Write-Host "Starting abou.ai... To type the keys again, delete server\data\keys.xml"

# Both run hidden; what they print goes to log files. stop.bat turns them off.
New-Item -ItemType Directory -Force "server\data" | Out-Null
$env:PYTHONUNBUFFERED = "1"
Start-Process cmd -WindowStyle Hidden -ArgumentList '/c', 'python server/app.py > server\data\server.log 2>&1'
Start-Process cmd -WindowStyle Hidden -ArgumentList '/c', 'npx vite --host --open > server\data\site.log 2>&1'

# Stay open only if something failed to start.
$up = @()
for ($i = 0; $i -lt 30; $i++) {
  Start-Sleep -Seconds 1
  $up = @(Get-NetTCPConnection -LocalPort 5000,5173 -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty LocalPort -Unique)
  if ($up.Count -ge 2) { exit 0 }
}
Write-Host "abou.ai did not start. Last lines from the logs:"
Get-Content "server\data\server.log", "server\data\site.log" -Tail 15 -ErrorAction SilentlyContinue
Read-Host "Press Enter to close"
