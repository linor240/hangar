const { powershell } = require('./util');

// Jeux Xbox / Microsoft Store : paquets Appx qui contiennent un MicrosoftGame.config.
const SCRIPT = `
$ErrorActionPreference = 'SilentlyContinue'
$out = foreach ($p in Get-AppxPackage) {
  if (-not $p.InstallLocation) { continue }
  $cfgPath = Join-Path $p.InstallLocation 'MicrosoftGame.config'
  if (-not (Test-Path $cfgPath)) { continue }
  [xml]$cfg = Get-Content $cfgPath -Raw
  [xml]$man = Get-Content (Join-Path $p.InstallLocation 'AppxManifest.xml') -Raw
  $app = @($man.Package.Applications.Application)[0]
  $sv = $cfg.Game.ShellVisuals
  $logo = $null
  foreach ($l in @($sv.Square480x480Logo, $sv.Square150x150Logo, $sv.StoreLogo)) {
    if ($l) { $f = Join-Path $p.InstallLocation $l; if (Test-Path $f) { $logo = $f; break } }
  }
  $splash = $null
  if ($sv.SplashScreenImage) { $f = Join-Path $p.InstallLocation $sv.SplashScreenImage; if (Test-Path $f) { $splash = $f } }
  [pscustomobject]@{
    name = $sv.DefaultDisplayName; pfn = $p.PackageFamilyName; appId = $app.Id
    path = $p.InstallLocation; logo = $logo; splash = $splash; bg = $sv.BackgroundColor
  }
}
@($out) | ConvertTo-Json -Compress
`;

async function scan() {
  const raw = (await powershell(SCRIPT)).trim();
  if (!raw) return { games: [], status: 'ok' };
  let list;
  try { list = JSON.parse(raw); } catch { return { games: [], status: 'error' }; }
  if (!Array.isArray(list)) list = [list];
  const games = list.filter(g => g && g.name && g.appId).map(g => ({
    id: `xbox:${g.pfn}`,
    source: 'xbox',
    title: g.name,
    installed: true,
    installPath: g.path,
    lastPlayed: 0,
    color: g.bg || null,
    art: { icon: g.logo, hero: g.splash },
    launch: { type: 'shell', target: `shell:AppsFolder\\${g.pfn}!${g.appId}` },
  }));
  return { games, status: 'ok' };
}

module.exports = { scan, name: 'Xbox' };
