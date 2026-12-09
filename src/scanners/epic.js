const fs = require('fs');
const path = require('path');
const { exists, readText } = require('./util');

const DATA = path.join(process.env.PROGRAMDATA || 'C:\\ProgramData', 'Epic');
const MANIFESTS = path.join(DATA, 'EpicGamesLauncher', 'Data', 'Manifests');
// Liste des jeux installés tenue par le launcher (présente même quand les manifestes sont vides)
const INSTALLED = path.join(DATA, 'UnrealEngineLauncher', 'LauncherInstalled.dat');
// Le cache du catalogue a changé de place selon les versions du launcher
const CATCACHES = [
  path.join(DATA, 'EpicGamesLauncher', 'Data', 'Catalog', 'catcache.bin'),
  path.join(process.env.LOCALAPPDATA || '', 'EpicGamesLauncher', 'Saved', 'Data', 'Catalog', 'catcache.bin'),
];

// Exécutable d'un jeu Unreal (<jeu>/<Projet>/Binaries/Win64/*-Shipping.exe), pour suivre le temps de jeu
function findShipping(root) {
  try {
    for (const d of fs.readdirSync(root, { withFileTypes: true })) {
      if (!d.isDirectory() || d.name === 'Engine' || d.name.startsWith('.')) continue;
      const bin = path.join(root, d.name, 'Binaries', 'Win64');
      if (!exists(bin)) continue;
      const files = fs.readdirSync(bin);
      const exe = files.find(f => /-Shipping\.exe$/i.test(f) && !/_(EAC|BE)/i.test(f)) || files.find(f => /\.exe$/i.test(f));
      if (exe) return path.join(bin, exe);
    }
  } catch {}
  return null;
}

function pickImages(keyImages = []) {
  const by = t => keyImages.find(k => k.type === t)?.url;
  return {
    cover: by('DieselGameBoxTall') || by('OfferImageTall') || by('Thumbnail') || null,
    hero: by('DieselGameBox') || by('OfferImageWide') || null,
    logo: by('DieselGameBoxLogo') || null,
  };
}

function launchUri(ns, catalogId, appName) {
  return `com.epicgames.launcher://apps/${encodeURIComponent(`${ns}:${catalogId}:${appName}`)}?action=launch&silent=true`;
}

async function scan() {
  const CATCACHE = CATCACHES.find(exists);
  const launcherPresent = exists(MANIFESTS) || CATCACHE || exists(INSTALLED);
  if (!launcherPresent) return { games: [], status: 'absent' };

  // Catalogue local (jeux possédés, installés ou non) quand le launcher l'a mis en cache
  const catalog = new Map();
  if (CATCACHE) {
    try {
      const items = JSON.parse(Buffer.from(readText(CATCACHE), 'base64').toString('utf8'));
      for (const it of items) {
        const isGame = (it.categories || []).some(c => c.path === 'games');
        const appName = it.releaseInfo?.[0]?.appId;
        const cats = (it.categories || []).map(c => c.path);
        if (!isGame || !appName || cats.includes('addons') || cats.includes('digitalextras')) continue; // pas les DLC
        if (it.mainGameItem?.id && it.mainGameItem.id !== it.id) continue;
        if (/\b(demo|beta|playtest)\b/i.test(it.title || '')) continue;
        catalog.set(appName, it);
      }
    } catch {}
  }

  const games = new Map();
  if (exists(MANIFESTS)) {
    for (const f of fs.readdirSync(MANIFESTS)) {
      if (!f.endsWith('.item')) continue;
      try {
        const m = JSON.parse(readText(path.join(MANIFESTS, f)));
        if (m.bIsIncompleteInstall || (m.AppCategories || []).includes('plugins')) continue;
        if (m.MainGameAppName && m.MainGameAppName !== m.AppName) continue; // DLC
        const cat = catalog.get(m.AppName);
        games.set(m.AppName, {
          id: `epic:${m.AppName}`,
          source: 'epic',
          title: m.DisplayName,
          installed: true,
          installPath: m.InstallLocation,
          size: Number(m.InstallSize) || 0,
          lastPlayed: 0,
          art: { ...pickImages(cat?.keyImages), exe: path.join(m.InstallLocation, m.LaunchExecutable || '') },
          launch: { type: 'uri', target: launchUri(m.CatalogNamespace, m.CatalogItemId, m.AppName) },
        });
      } catch {}
    }
  }

  // Jeux installés connus seulement de LauncherInstalled.dat
  if (exists(INSTALLED)) {
    try {
      for (const e of JSON.parse(readText(INSTALLED)).InstallationList || []) {
        if (!e.AppName || games.has(e.AppName) || !exists(e.InstallLocation || '')) continue;
        const cat = catalog.get(e.AppName);
        if (!cat && e.NamespaceId === 'ue') continue; // moteur Unreal, pas un jeu
        games.set(e.AppName, {
          id: `epic:${e.AppName}`,
          source: 'epic',
          title: cat?.title || e.AppName,
          installed: true,
          installPath: e.InstallLocation,
          size: 0,
          lastPlayed: 0,
          art: { ...pickImages(cat?.keyImages), exe: findShipping(e.InstallLocation) },
          launch: { type: 'uri', target: launchUri(e.NamespaceId, e.ItemId, e.AppName) },
        });
      }
    } catch {}
  }

  for (const [appName, it] of catalog) {
    if (games.has(appName)) continue;
    games.set(appName, {
      id: `epic:${appName}`,
      source: 'epic',
      title: it.title,
      installed: false,
      art: pickImages(it.keyImages),
      launch: { type: 'uri', target: launchUri(it.namespace, it.id, appName) },
      install: { type: 'uri', target: `com.epicgames.launcher://apps/${encodeURIComponent(`${it.namespace}:${it.id}:${appName}`)}?action=install` },
    });
  }
  return { games: [...games.values()], status: 'ok' };
}

module.exports = { scan, name: 'Epic Games' };
