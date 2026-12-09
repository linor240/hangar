const fs = require('fs');
const path = require('path');
const { exists, readText } = require('./util');

const MANIFESTS = 'C:\\ProgramData\\Epic\\EpicGamesLauncher\\Data\\Manifests';
const CATCACHE = path.join(process.env.LOCALAPPDATA || '', 'EpicGamesLauncher', 'Saved', 'Data', 'Catalog', 'catcache.bin');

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
  const launcherPresent = exists(MANIFESTS) || exists(CATCACHE);
  if (!launcherPresent) return { games: [], status: 'absent' };

  // Catalogue local (jeux possédés, installés ou non) quand le launcher l'a mis en cache
  const catalog = new Map();
  if (exists(CATCACHE)) {
    try {
      const items = JSON.parse(Buffer.from(readText(CATCACHE), 'base64').toString('utf8'));
      for (const it of items) {
        const isGame = (it.categories || []).some(c => c.path === 'games');
        const appName = it.releaseInfo?.[0]?.appId;
        if (!isGame || !appName || it.mainGameItem) continue; // pas les DLC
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
