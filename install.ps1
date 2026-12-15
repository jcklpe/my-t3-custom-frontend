# Minimal Usage Display installer for Windows. Unofficial; not affiliated with T3 Tools, Inc.
#
#   irm https://raw.githubusercontent.com/juliobsz/minimal-usage-display/main/install.ps1 | iex
#
# Builds T3 Code's web frontend from the official source at the exact version you have
# installed, adds the usage rings, and puts the result in a fixed folder you pick once in
# View > Use Custom Frontend. Run it again after T3 Code updates.
#
# Environment overrides:
#   T3_VERSION         version to build (default: the one T3 Code last started)
#   MINIMAL_USAGE_DISPLAY_HOME   where the source and frontend live (default: ~\.minimal-usage-display)
#   T3CODE_HOME        T3 Code's data folder (default: ~\.t3)

$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"

$Repo = "juliobsz/minimal-usage-display"
$Upstream = "https://github.com/pingdotgg/t3code.git"
$PatchUrl = "https://raw.githubusercontent.com/$Repo/main/patches/minimal-usage-display.patch"

function Write-Step($text) { Write-Host "`n> $text" -ForegroundColor Cyan }
function Stop-Install($text) { Write-Host "`nx $text" -ForegroundColor Red; exit 1 }

# Run a native command and stop on a non-zero exit code.
function Invoke-Checked {
  param([string]$File, [string[]]$Arguments)
  & $File @Arguments
  if ($LASTEXITCODE -ne 0) { Stop-Install "'$File $($Arguments -join ' ')' failed (exit $LASTEXITCODE)." }
}

$UserHome = [Environment]::GetFolderPath("UserProfile")
$Home_ = if ($env:MINIMAL_USAGE_DISPLAY_HOME) { $env:MINIMAL_USAGE_DISPLAY_HOME } else { Join-Path $UserHome ".minimal-usage-display" }
$T3Home = if ($env:T3CODE_HOME) { $env:T3CODE_HOME } else { Join-Path $UserHome ".t3" }
$Src = Join-Path $Home_ "src"
$Frontend = Join-Path $Home_ "frontend"

Write-Host "Minimal Usage Display for T3 Code (unofficial)" -ForegroundColor White

# 1. Which T3 Code version is installed?
Write-Step "Finding your T3 Code version"
$Version = $env:T3_VERSION
if (-not $Version) {
  $marker = Join-Path $T3Home "userdata\desktop-last-started-version"
  if (Test-Path $marker) { $Version = (Get-Content $marker -Raw).Trim() }
}
if (-not $Version -and (Get-Command t3 -ErrorAction SilentlyContinue)) {
  $Version = ((t3 --version) -replace "^t3\s+v?", "").Trim()
}
if (-not $Version) { Stop-Install "Couldn't find T3 Code. Open the desktop app once, or set `$env:T3_VERSION (see Help > About T3 Code)." }
$Version = $Version.TrimStart("v")
$Tag = "v$Version"
Write-Host "  T3 Code $Version"

# 2. Tools: git and Vite+ (vp), which T3 Code builds with.
Write-Step "Checking tools"
if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
  Stop-Install "Git is required. Install it from https://git-scm.com/download/win and run this again."
}
if (-not (Get-Command vp -ErrorAction SilentlyContinue)) {
  Write-Host "  Installing Vite+ (https://viteplus.dev)"
  Invoke-RestMethod https://vite.plus/ps1 | Invoke-Expression
  $envScript = Join-Path $env:APPDATA "vite-plus\env.ps1"
  if (Test-Path $envScript) { . $envScript }
  $env:Path = "$(Join-Path $env:LOCALAPPDATA 'vite-plus\bin');$env:Path"
  if (-not (Get-Command vp -ErrorAction SilentlyContinue)) {
    Stop-Install "Vite+ installed, but this window can't see it yet. Open a new PowerShell window and run the installer again."
  }
}
Write-Host "  git and vp found"

# 3. Official source at that exact version.
Write-Step "Getting T3 Code $Tag from github.com/pingdotgg/t3code"
New-Item -ItemType Directory -Force $Home_ | Out-Null
if (-not (Test-Path (Join-Path $Src ".git"))) {
  & git -c core.autocrlf=false clone --quiet --depth 1 --branch $Tag $Upstream $Src
  if ($LASTEXITCODE -ne 0) {
    Stop-Install "No release tag $Tag upstream. A local or preview build of T3 Code can't be matched."
  }
} else {
  & git -C $Src -c core.autocrlf=false fetch --quiet --depth 1 origin "refs/tags/${Tag}:refs/tags/$Tag"
  if ($LASTEXITCODE -ne 0) {
    Stop-Install "No release tag $Tag upstream. A local or preview build of T3 Code can't be matched."
  }
  Invoke-Checked git @("-C", $Src, "-c", "core.autocrlf=false", "checkout", "--quiet", "--force", $Tag)
  # Keeps node_modules (ignored) so updates install faster.
  Invoke-Checked git @("-C", $Src, "clean", "--quiet", "-fd")
}
& git -C $Src config core.autocrlf false

# 4. The patch: from this checkout when run locally, else from GitHub.
Write-Step "Adding the usage rings"
$localPatch = if ($PSScriptRoot) { Join-Path $PSScriptRoot "plugins\usage-rings\patches\minimal-usage-display.patch" } else { $null }
$Patch = Join-Path $Home_ "minimal-usage-display.patch"
if ($localPatch -and (Test-Path $localPatch)) {
  Copy-Item $localPatch $Patch -Force
} else {
  Invoke-WebRequest -UseBasicParsing $PatchUrl -OutFile $Patch
}
& git -C $Src apply --whitespace=nowarn $Patch
if ($LASTEXITCODE -ne 0) {
  Stop-Install "The patch doesn't fit T3 Code $Version yet. Check https://github.com/$Repo/issues, or open one with your version."
}

# 5. Build.
Write-Step "Installing dependencies (first run takes a few minutes)"
Push-Location $Src
try {
  Invoke-Checked vp @("install")
  Write-Step "Building the frontend"
  Push-Location (Join-Path $Src "apps\web")
  try { Invoke-Checked vp @("build") } finally { Pop-Location }
} finally { Pop-Location }

$Built = Join-Path $Src "apps\web\dist"
if (-not (Test-Path (Join-Path $Built "index.html"))) { Stop-Install "The build finished without apps\web\dist\index.html." }

# 6. Publish to the fixed folder T3 Code watches; it reloads when index.html lands.
Write-Step "Installing to $Frontend"
if (Test-Path $Frontend) { Get-ChildItem $Frontend -Force | Remove-Item -Recurse -Force }
New-Item -ItemType Directory -Force $Frontend | Out-Null
Copy-Item (Join-Path $Built "*") $Frontend -Recurse -Force
Set-Content -Path (Join-Path $Home_ "version") -Value $Version -NoNewline

try { Set-Clipboard -Value $Frontend } catch {}

Write-Host ""
Write-Host "Done. Built for T3 Code $Version." -ForegroundColor Green
Write-Host ""
Write-Host "First time? In T3 Code: press Alt, open View > Use Custom Frontend..."
Write-Host "paste this folder (already copied to your clipboard) and choose Trust and Use:"
Write-Host ""
Write-Host "  $Frontend" -ForegroundColor White
Write-Host ""
Write-Host "Already using it? T3 Code reloads by itself."
Write-Host "After T3 Code updates, run this command again."
