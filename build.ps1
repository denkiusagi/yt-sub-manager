$ErrorActionPreference = 'Stop'

$root = $PSScriptRoot
if (-not $root) { $root = (Get-Location).Path }

$chromeManifestPath = Join-Path $root 'manifest.json'
$firefoxManifestPath = Join-Path $root 'manifest.firefox.json'
$chromeManifest = Get-Content -LiteralPath $chromeManifestPath -Raw | ConvertFrom-Json
$firefoxManifest = Get-Content -LiteralPath $firefoxManifestPath -Raw | ConvertFrom-Json

if ($chromeManifest.version -ne $firefoxManifest.version) {
  throw "Manifest versions differ: manifest.json is $($chromeManifest.version), manifest.firefox.json is $($firefoxManifest.version)."
}
$version = [string]$chromeManifest.version
if ($version -notmatch '^\d+\.\d+\.\d+([-.][0-9A-Za-z.-]+)?$') {
  throw "Invalid manifest version: $version"
}
if (-not $chromeManifest.background.service_worker) {
  throw 'manifest.json must define background.service_worker.'
}
if (-not $firefoxManifest.background.scripts) {
  throw 'manifest.firefox.json must define background.scripts.'
}

$dist = Join-Path $root 'dist'
$chromeDir = Join-Path $dist 'chrome'
$firefoxDir = Join-Path $dist 'firefox'

if (Test-Path -LiteralPath $dist) {
  Remove-Item -LiteralPath $dist -Recurse -Force
}
New-Item -ItemType Directory -Path $chromeDir, $firefoxDir -Force | Out-Null

$items = @('background.js', 'content', 'options', 'icons')
foreach ($target in @($chromeDir, $firefoxDir)) {
  foreach ($item in $items) {
    $source = Join-Path $root $item
    if (-not (Test-Path -LiteralPath $source)) {
      throw "Missing required file or folder: $item"
    }
    Copy-Item -LiteralPath $source -Destination (Join-Path $target $item) -Recurse -Force
  }
}

Copy-Item -LiteralPath $chromeManifestPath -Destination (Join-Path $chromeDir 'manifest.json') -Force
Copy-Item -LiteralPath $firefoxManifestPath -Destination (Join-Path $firefoxDir 'manifest.json') -Force

$chromeZip = Join-Path $dist "yt-sub-manager-$version-chrome.zip"
$firefoxZip = Join-Path $dist "yt-sub-manager-$version-firefox.zip"
Compress-Archive -Path (Join-Path $chromeDir '*') -DestinationPath $chromeZip -CompressionLevel Optimal
Compress-Archive -Path (Join-Path $firefoxDir '*') -DestinationPath $firefoxZip -CompressionLevel Optimal

Write-Host "Built dist/chrome and dist/firefox"
Write-Host "Built dist/yt-sub-manager-$version-chrome.zip"
Write-Host "Built dist/yt-sub-manager-$version-firefox.zip"
