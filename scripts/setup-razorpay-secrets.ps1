<#
.SYNOPSIS
  Pushes Razorpay & Firebase Admin credentials from .env.razorpay.local to Azure Static Web Apps
  (xora-website in rg-xora-web) and syncs api/local.settings.json for local testing.
#>
param(
  [string]$StaticWebApp = "xora-website",
  [string]$ResourceGroup = "rg-xora-web"
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$envFile = Join-Path $root ".env.razorpay.local"
if (-not (Test-Path $envFile)) {
  throw "Missing $envFile. Fill in your Razorpay & Firebase values first."
}

$vars = @{}
Get-Content $envFile | ForEach-Object {
  $line = $_.Trim()
  if (-not $line -or $line.StartsWith("#")) { return }
  $parts = $line -split "=", 2
  if ($parts.Count -eq 2) {
    $vars[$parts[0].Trim()] = $parts[1].Trim()
  }
}

foreach ($k in @("RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "RAZORPAY_WEBHOOK_SECRET")) {
  if (-not $vars[$k]) {
    throw "Missing $k in .env.razorpay.local"
  }
}

$saPath = $vars["FIREBASE_SERVICE_ACCOUNT_PATH"]
if (-not $saPath) { $saPath = "firebase-service-account.json" }
if (-not [System.IO.Path]::IsPathRooted($saPath)) {
  $saPath = Join-Path $root $saPath
}
if (-not (Test-Path $saPath)) {
  throw "Firebase service account JSON not found at $saPath"
}

$saRaw = Get-Content $saPath -Raw
$saMinified = ($saRaw | ConvertFrom-Json | ConvertTo-Json -Compress -Depth 20)
$saBase64 = [Convert]::ToBase64String([System.Text.Encoding]::UTF8.GetBytes($saMinified))

# Update api/local.settings.json for local Azure Functions Core Tools runs
$localSettingsPath = Join-Path $root "api\local.settings.json"
$localSettings = @{
  IsEncrypted = $false
  Values = @{
    AzureWebJobsStorage = ""
    FUNCTIONS_WORKER_RUNTIME = "node"
    RAZORPAY_KEY_ID = $vars["RAZORPAY_KEY_ID"]
    RAZORPAY_KEY_SECRET = $vars["RAZORPAY_KEY_SECRET"]
    RAZORPAY_WEBHOOK_SECRET = $vars["RAZORPAY_WEBHOOK_SECRET"]
    FIREBASE_SERVICE_ACCOUNT_JSON = $saBase64
  }
}
$localSettings | ConvertTo-Json -Depth 5 | Set-Content -Path $localSettingsPath -Encoding UTF8
Write-Host "Updated api/local.settings.json"

# Push to Azure Static Web App settings
az staticwebapp appsettings set `
  --name $StaticWebApp `
  --resource-group $ResourceGroup `
  --setting-names `
    "RAZORPAY_KEY_ID=$($vars['RAZORPAY_KEY_ID'])" `
    "RAZORPAY_KEY_SECRET=$($vars['RAZORPAY_KEY_SECRET'])" `
    "RAZORPAY_WEBHOOK_SECRET=$($vars['RAZORPAY_WEBHOOK_SECRET'])" `
    "FIREBASE_SERVICE_ACCOUNT_JSON=$saBase64" | Out-Null

Write-Host "Synced Razorpay & Firebase Admin app settings to Azure Static Web App '$StaticWebApp' ($ResourceGroup)."
