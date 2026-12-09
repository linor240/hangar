# Publie une nouvelle version de Ludyssey sur GitHub Releases.
# Les Ludyssey installés la verront via le bouton « Mettre à jour ».
#   .\release.ps1          → version suivante (0.1.0 → 0.1.1)
#   .\release.ps1 minor    → 0.1.0 → 0.2.0
#   .\release.ps1 -Build   → construit l'installeur sans rien publier
param([ValidateSet('patch', 'minor', 'major')] [string]$Bump = 'patch', [switch]$Build)
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

if (-not $Build) {
  npm version $Bump --no-git-tag-version | Out-Null
  $v = (Get-Content package.json -Raw | ConvertFrom-Json).version
  git add -A; git commit -q -m "Ludyssey $v"; git tag "v$v"; git push -q --follow-tags
}
$version = (Get-Content package.json -Raw | ConvertFrom-Json).version

# NSIS ne supporte pas les chemins longs : on construit depuis un lecteur virtuel.
$drive = (68..90 | ForEach-Object { [char]$_ } | Where-Object { -not (Test-Path "${_}:\") } | Select-Object -Last 1) + ':'
subst $drive $PSScriptRoot
try {
  Push-Location "$drive\"
  npm run dist
  if ($LASTEXITCODE) { throw "Le build a échoué" }
} finally { Pop-Location; subst $drive /D }

if (-not $Build) {
  $files = "dist/Ludyssey-Setup-$version.exe", "dist/Ludyssey-Setup-$version.exe.blockmap", "dist/latest.yml"
  gh release create "v$version" @files --title "Ludyssey $version" --generate-notes
  if ($LASTEXITCODE) { throw "La publication de la Release a échoué" }
  Write-Host "Ludyssey $version publié. Clique sur « Mettre à jour » dans l'app." -ForegroundColor Green
} else {
  Write-Host "Installeur prêt : dist\Ludyssey-Setup-$version.exe" -ForegroundColor Green
}
