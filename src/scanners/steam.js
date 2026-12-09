const fs = require('fs');
const path = require('path');
const { readReg, readText, exists } = require('./util');
const { parseText, parseAppInfo } = require('./vdf');

// Applis Steam qui ne sont pas des jeux mais que Steam installe comme tels.
const NOT_GAMES = new Set([480, 228980, 1070560, 1391110, 1493710, 1628350, 1826330, 1887720, 2180100, 2348590, 961940, 1580130]);

function steamRoot() {
  const p = readReg('HKCU\\Software\\Valve\\Steam', 'SteamPath');
  return p && exists(p) ? path.normalize(p) : null;
}

function currentUser(root) {
  try {
    const users = parseText(readText(path.join(root, 'config', 'loginusers.vdf'))).users || {};
    const ids = Object.keys(users);
    const id64 = ids.find(k => users[k].MostRecent === '1') || ids[0];
    if (!id64) return null;
    return { id64, id32: String(BigInt(id64) - 76561197960265728n), name: users[id64].PersonaName };
  } catch { return null; }
}

function art(root, appid) {
  const base = path.join(root, 'appcache', 'librarycache');
  const found = {};
  const want = { cover: 'library_600x900.jpg', hero: 'library_hero.jpg', logo: 'logo.png', header: 'header.jpg' };
  const dir = path.join(base, String(appid));
  if (exists(dir)) {
    // Nouveau format : un dossier par appid, parfois avec des sous-dossiers nommés par hash.
    const look = (d, depth) => {
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        const full = path.join(d, e.name);
        if (e.isDirectory() && depth < 2) look(full, depth + 1);
        else for (const [k, f] of Object.entries(want)) if (e.name === f && !found[k]) found[k] = full;
      }
    };
    try { look(dir, 0); } catch {}
  } else {
    for (const [k, f] of Object.entries(want)) {
      const old = path.join(base, `${appid}_${f}`);
      if (exists(old)) found[k] = old;
    }
  }
  const cdn = `https://shared.steamstatic.com/store_item_assets/steam/apps/${appid}`;
  return {
    cover: found.cover || `${cdn}/library_600x900.jpg`,
    hero: found.hero || `${cdn}/library_hero.jpg`,
    logo: found.logo || null,
    header: found.header || `${cdn}/header.jpg`,
  };
}

async function scan({ steamApiKey } = {}) {
  const root = steamRoot();
  if (!root) return { games: [], status: 'absent' };

  // 1) Jeux installés, sur toutes les bibliothèques Steam
  const installed = new Map();
  let libs = [root];
  try {
    const lf = parseText(readText(path.join(root, 'steamapps', 'libraryfolders.vdf'))).libraryfolders || {};
    libs = Object.values(lf).map(l => l.path).filter(Boolean);
  } catch {}
  for (const lib of libs) {
    const sa = path.join(lib, 'steamapps');
    if (!exists(sa)) continue;
    for (const f of fs.readdirSync(sa)) {
      if (!/^appmanifest_\d+\.acf$/.test(f)) continue;
      try {
        const m = parseText(readText(path.join(sa, f))).AppState;
        const flags = Number(m.StateFlags);
        installed.set(Number(m.appid), {
          name: m.name,
          installPath: path.join(sa, 'common', m.installdir || ''),
          size: Number(m.SizeOnDisk) || 0,
          lastPlayed: Number(m.LastPlayed) || 0,
          ready: (flags & 4) === 4,
        });
      } catch {}
    }
  }

  // 2) Bibliothèque : applis dont Steam a mis les visuels en cache + celles de localconfig
  const user = currentUser(root);
  const owned = new Set(installed.keys());
  const played = new Map();
  const cacheDir = path.join(root, 'appcache', 'librarycache');
  if (exists(cacheDir)) {
    for (const e of fs.readdirSync(cacheDir)) {
      const m = /^(\d+)/.exec(e);
      if (m) owned.add(Number(m[1]));
    }
  }
  if (user) {
    try {
      const lc = parseText(readText(path.join(root, 'userdata', user.id32, 'config', 'localconfig.vdf')));
      const apps = lc.UserLocalConfigStore?.Software?.Valve?.Steam?.apps
        || lc.UserLocalConfigStore?.Software?.valve?.Steam?.apps || {};
      for (const [id, a] of Object.entries(apps)) {
        owned.add(Number(id));
        played.set(Number(id), { lastPlayed: Number(a.LastPlayed) || 0, playtime: Number(a.Playtime) || 0 });
      }
    } catch {}
  }

  // 3) Optionnel : liste exacte via l'API Web Steam (clé perso dans les réglages)
  let apiNames = new Map();
  if (steamApiKey && user) {
    try {
      const url = `https://api.steampowered.com/IPlayerService/GetOwnedGames/v1/?key=${encodeURIComponent(steamApiKey)}&steamid=${user.id64}&include_appinfo=1&include_played_free_games=1`;
      const res = await fetch(url);
      const data = await res.json();
      for (const g of data.response?.games || []) {
        owned.add(g.appid);
        apiNames.set(g.appid, g.name);
        played.set(g.appid, { lastPlayed: g.rtime_last_played || 0, playtime: (g.playtime_forever || 0) * 60 });
      }
    } catch {}
  }

  // 4) Noms et types depuis appinfo.vdf (aucun appel réseau)
  let info = new Map();
  try { info = parseAppInfo(fs.readFileSync(path.join(root, 'appcache', 'appinfo.vdf')), owned); } catch {}

  const games = [];
  for (const appid of owned) {
    if (NOT_GAMES.has(appid)) continue;
    const meta = info.get(appid);
    const inst = installed.get(appid);
    const fromApi = apiNames.get(appid);
    // Hors API, on ne garde que les vrais jeux (pas les démos, outils, BO, DLC…)
    if (!inst && !fromApi && (!meta || meta.type !== 'game')) continue;
    if (inst && meta && meta.type && !['game', 'application'].includes(meta.type)) continue;
    const name = inst?.name || fromApi || meta?.name;
    if (!name) continue;
    const p = played.get(appid) || {};
    games.push({
      id: `steam:${appid}`,
      source: 'steam',
      appid,
      tool: meta?.type === 'application',
      title: name,
      installed: !!inst && inst.ready,
      installPath: inst?.installPath || null,
      size: inst?.size || 0,
      lastPlayed: Math.max(inst?.lastPlayed || 0, p.lastPlayed || 0),
      playtime: p.playtime || 0,
      art: art(root, appid),
      launch: { type: 'uri', target: `steam://rungameid/${appid}` },
      install: { type: 'uri', target: `steam://install/${appid}` },
      store: `https://store.steampowered.com/app/${appid}`,
    });
  }
  return { games, status: 'ok', user: user?.name, steamid: user?.id64 || null };
}

module.exports = { scan, name: 'Steam' };
