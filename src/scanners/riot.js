const fs = require('fs');
const path = require('path');
const { exists, readText } = require('./util');

const ROOT = 'C:\\ProgramData\\Riot Games';

// Tous les jeux Riot sont gratuits : ils font donc tous partie de « la bibliothèque ».
const PRODUCTS = [
  { product: 'valorant', title: 'VALORANT', exe: ['VALORANT.exe', 'live/VALORANT.exe'], color: '#ff4655',
    art: { cover: 'https://media.valorant-api.com/agents/add6443a-41bd-e414-f6ad-e58d267f4e95/fullportrait.png', hero: 'https://media.valorant-api.com/maps/7eaecc1b-4337-bbf6-6ab9-04b8f06b3319/splash.png', coverFit: 'portrait' } },
  { product: 'league_of_legends', title: 'League of Legends', exe: ['LeagueClient.exe'], color: '#c89b3c',
    art: { cover: 'https://ddragon.leagueoflegends.com/cdn/img/champion/loading/Jinx_0.jpg', hero: 'https://ddragon.leagueoflegends.com/cdn/img/champion/splash/Jinx_0.jpg' } },
  { product: 'bacon', title: 'Legends of Runeterra', exe: ['LoR.exe'], color: '#0ac8b9' },
  { product: 'lion', title: '2XKO', exe: ['2XKO.exe'], color: '#e8b923' },
];

function riotClient() {
  try {
    const j = JSON.parse(readText(path.join(ROOT, 'RiotClientInstalls.json')));
    const p = j.rc_live || j.rc_default;
    return p && exists(p) ? path.normalize(p) : null;
  } catch { return null; }
}

function installPathOf(product) {
  const f = path.join(ROOT, 'Metadata', `${product}.live`, `${product}.live.product_settings.yaml`);
  if (!exists(f)) return null;
  const m = /product_install_full_path:\s*"([^"]+)"/.exec(readText(f));
  return m && exists(m[1]) ? path.normalize(m[1]) : null;
}

async function scan() {
  const client = riotClient();
  if (!client) return { games: [], status: 'absent' };
  const games = PRODUCTS.map(p => {
    const dir = installPathOf(p.product);
    const exe = dir && p.exe.map(e => path.join(dir, e)).find(exists);
    const args = [`--launch-product=${p.product}`, '--launch-patchline=live'];
    return {
      id: `riot:${p.product}`,
      source: 'riot',
      title: p.title,
      installed: !!dir,
      installPath: dir,
      lastPlayed: 0,
      color: p.color,
      art: { ...(p.art || {}), exe: exe || null },
      launch: { type: 'exe', target: client, args },
      install: { type: 'exe', target: client, args },
    };
  });
  return { games, status: 'ok' };
}

module.exports = { scan, name: 'Riot Games' };
