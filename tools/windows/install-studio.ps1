# Studio: one-time install on Windows (the local studio, with renders on this computer's graphics card).
#
# Run it in PowerShell:  Right-click the file > "Run with PowerShell"
# or, in a PowerShell window in the folder that holds it:
#   powershell -ExecutionPolicy Bypass -File .\install-studio.ps1
#
# It installs what's missing (Git, Node.js LTS, ffmpeg) with winget, gets the studio into
# %USERPROFILE%\Studio (or updates it), installs its parts and its headless browser, and puts
# a "Studio" launcher on the desktop that starts it and opens it in the browser.
# Safe to run again: it skips what is already there.

$ErrorActionPreference = 'Stop'
$repo = 'https://github.com/steelhere11/STUDIO.git'
$dir = Join-Path $env:USERPROFILE 'Studio'

function Say($msg) { Write-Host "`n== $msg" -ForegroundColor Cyan }
function Has($cmd) { [bool](Get-Command $cmd -ErrorAction SilentlyContinue) }
function RefreshPath {
  $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
}

if (-not (Has 'winget')) {
  Write-Host 'winget is missing: install "App Installer" from the Microsoft Store, then run this again.' -ForegroundColor Yellow
  exit 1
}

$tools = @(
  @{ cmd = 'git';    id = 'Git.Git';            name = 'Git' },
  @{ cmd = 'node';   id = 'OpenJS.NodeJS.LTS';  name = 'Node.js LTS' },
  @{ cmd = 'ffmpeg'; id = 'Gyan.FFmpeg';        name = 'ffmpeg' }
)
foreach ($t in $tools) {
  if (Has $t.cmd) { Write-Host "$($t.name): already installed" }
  else {
    Say "Installing $($t.name)"
    winget install --id $t.id -e --accept-package-agreements --accept-source-agreements
    RefreshPath
  }
}
RefreshPath
foreach ($t in $tools) {
  if (-not (Has $t.cmd)) {
    Write-Host "$($t.name) was installed but this window can't see it yet: close PowerShell, open a new one and run this script again." -ForegroundColor Yellow
    exit 1
  }
}

if (Test-Path (Join-Path $dir '.git')) {
  Say "Updating the studio in $dir"
  git -C $dir pull --ff-only
} else {
  Say "Getting the studio into $dir (sign in to GitHub if a window asks)"
  git clone $repo $dir
}

Set-Location $dir
Say 'Installing the studio''s parts (a few minutes the first time)'
npm install
Say 'Installing the browser the studio renders with'
npx playwright install chromium

Say 'Putting a "Studio" launcher on the desktop'
# The launcher names the folder through %USERPROFILE%, so a user name with accents can't break it.
$launcher = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Studio.cmd'
@"
@echo off
title Studio
cd /d "%USERPROFILE%\Studio"
set STUDIO_GPU=1
start "" http://localhost:5190
npm run studio
"@ | Set-Content -Path $launcher -Encoding ASCII

Say 'Done'
Write-Host "Double-click 'Studio' on the desktop: it starts the studio and opens http://localhost:5190 in the browser."
Write-Host "Keep its black window open while you work; close it to stop the studio."
