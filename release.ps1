# Publie une nouvelle version de Hangar sur GitHub Releases.
# Les Hangar installés la verront via le bouton « Mettre à jour ».
#   .\release.ps1          → version suivante (0.1.0 → 0.1.1)
#   .\release.ps1 minor    → 0.1.0 → 0.2.0
#   .\release.ps1 -Build   → construit l'installeur sans rien publier
param([ValidateSet('patch', 'minor', 'major')] [string]$Bump = 'patch', [switch]$Build)
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

if (-not $Build) {
  npm version $Bump --no-git-tag-version | Out-Null
  $env:GH_TOKEN = (gh auth token)
  $v = (Get-Content package.json -Raw | ConvertFrom-Json).version
  git add -A; git commit -q -m "Hangar $v"; git push -q
}
$version = (Get-Content package.json -Raw | ConvertFrom-Json).version

# NSIS ne supporte pas les chemins longs : on construit depuis un lecteur virtuel.
$drive = (68..90 | ForEach-Object { [char]$_ } | Where-Object { -not (Test-Path "${_}:\") } | Select-Object -Last 1) + ':'
subst $drive $PSScriptRoot
try {
  Push-Location "$drive\"
  if ($Build) { npm run dist } else { npm run release }
  if ($LASTEXITCODE) { throw "Le build a échoué" }
} finally { Pop-Location; subst $drive /D }

if (-not $Build) {
  Write-Host "Hangar $version publié. Clique sur « Mettre à jour » dans l'app." -ForegroundColor Green
} else {
  Write-Host "Installeur prêt : dist\Hangar-Setup-$version.exe" -ForegroundColor Green
}
