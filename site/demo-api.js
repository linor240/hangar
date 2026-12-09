// Démo web de Ludyssey : remplace l'API d'Electron (window.hangar) par une bibliothèque d'exemple.
// L'interface est exactement celle de l'app ; seules les actions système (lancer, ouvrir un dossier…) sont simulées.
(() => {
  const now = Math.floor(Date.now() / 1000), DAY = 86400, GB = 1024 ** 3;
  const st = (id) => {
    const b = `https://shared.steamstatic.com/store_item_assets/steam/apps/${id}/`;
    return { cover: b + 'library_600x900.jpg', hero: b + 'library_hero.jpg', logo: b + 'logo.png', header: b + 'header.jpg' };
  };
  // [id, source, titre, appid Steam pour les visuels, installé, taille Go, heures Steam, couleur]
  const LIB = [
    ['riot:valorant', 'riot', 'VALORANT', null, true, 38, 0, '#ff4655'],
    ['steam:730', 'steam', 'Counter-Strike 2', 730, true, 34, 412, '#d9a43a'],
    ['steam:1145350', 'steam', 'Hades II', 1145350, true, 11, 46, '#c2413c'],
    ['steam:1086940', 'steam', "Baldur's Gate 3", 1086940, true, 128, 131, '#9a6b3c'],
    ['steam:2001120', 'steam', 'Split Fiction', 2001120, true, 79, 0, '#4f86c9'],
    ['epic:fortnite', 'epic', 'Rocket League', 252950, true, 26, 0, '#2c8bf0'],
    ['steam:1966720', 'steam', 'Lethal Company', 1966720, true, 1.2, 38, '#b8352c'],
    ['xbox:seaofthieves', 'xbox', 'Sea of Thieves', 1172620, true, 74, 0, '#2aa198'],
    ['steam:1245620', 'steam', 'ELDEN RING', 1245620, true, 49, 97, '#c9a24a'],
    ['steam:1091500', 'steam', 'Cyberpunk 2077', 1091500, false, 0, 63, '#f2e600'],
    ['steam:553850', 'steam', 'HELLDIVERS 2', 553850, false, 0, 22, '#e8c400'],
    ['steam:413150', 'steam', 'Stardew Valley', 413150, true, 0.6, 88, '#5fa83a'],
    ['steam:367520', 'steam', 'Hollow Knight', 367520, false, 0, 29, '#5a7fa8'],
    ['steam:548430', 'steam', 'Deep Rock Galactic', 548430, false, 0, 17, '#d8862c'],
    ['steam:1172470', 'steam', 'Apex Legends', 1172470, false, 0, 76, '#c63b3b'],
    ['steam:2767030', 'steam', 'Marvel Rivals', 2767030, false, 0, 9, '#e0b23a'],
    ['steam:2379780', 'steam', 'Balatro', 2379780, true, 0.2, 54, '#d4403a'],
    ['steam:2246340', 'steam', 'Monster Hunter Wilds', 2246340, false, 0, 14, '#8a6a3c'],
    ['steam:526870', 'steam', 'Satisfactory', 526870, false, 0, 41, '#e98a2a'],
    ['epic:hogwarts', 'epic', 'Hogwarts Legacy', 990080, false, 0, 0, '#a8843c'],
    ['epic:fallguys', 'epic', 'Fall Guys', 1097150, false, 0, 0, '#e85fb0'],
    ['xbox:forza5', 'xbox', 'Forza Horizon 5', 1551360, false, 0, 0, '#e8622c'],
    ['riot:league_of_legends', 'riot', 'League of Legends', null, false, 0, 0, '#c89b3c'],
  ];
  const valo = { cover: 'https://media.valorant-api.com/agents/add6443a-41bd-e414-f6ad-e58d267f4e95/fullportrait.png', hero: 'https://media.valorant-api.com/maps/7eaecc1b-4337-bbf6-6ab9-04b8f06b3319/splash.png', coverFit: 'portrait' };
  const lol = { cover: 'https://ddragon.leagueoflegends.com/cdn/img/champion/loading/Jinx_0.jpg', hero: 'https://ddragon.leagueoflegends.com/cdn/img/champion/splash/Jinx_0.jpg' };
  const folder = { steam: 'D:\\SteamLibrary\\steamapps\\common\\', epic: 'D:\\Epic Games\\', xbox: 'C:\\XboxGames\\', riot: 'C:\\Riot Games\\' };

  let games = LIB.map(([id, source, title, appid, installed, size, hours, color], i) => ({
    id, source, appid: appid || undefined, title, installed, color,
    installPath: installed ? folder[source] + title.replace(/[^\w ]/g, '') : null,
    size: Math.round(size * GB), playtime: hours * 3600,
    lastPlayed: installed ? now - (i * 4 + 1) * DAY * (i > 8 ? 9 : 1) : now - (60 + i * 11) * DAY,
    art: id === 'riot:valorant' ? valo : id === 'riot:league_of_legends' ? lol : st(appid),
    store: appid ? `https://store.steampowered.com/app/${appid}` : null,
    favorite: i === 2, hidden: false,
  }));

  // Six semaines de sessions, toujours les mêmes (graine fixe)
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const sessions = [];
  const weights = [['riot:valorant', 5], ['steam:1145350', 3], ['steam:730', 2], ['steam:2001120', 2], ['steam:1086940', 2], ['steam:2379780', 1], ['steam:1966720', 1], ['epic:fortnite', 1]];
  const pick = () => { let r = rnd() * 17; for (const [id, w] of weights) if ((r -= w) < 0) return id; return weights[0][0]; };
  for (let d = 42; d >= 0; d--) {
    const n = rnd() < .25 ? 0 : 1 + Math.floor(rnd() * 3);
    for (let k = 0; k < n; k++) {
      const start = now - d * DAY - Math.floor((2 + k * 3 + rnd() * 3) * 3600) - (d === 0 ? 0 : 0);
      if (start > now - 1800) continue;
      sessions.push({ id: pick(), start, end: Math.min(now - 600, start + Math.floor((25 + rnd() * 140) * 60)) });
    }
  }
  sessions.sort((a, b) => a.start - b.start);

  // Clips d'exemple : les visuels des jeux tiennent lieu de miniatures
  const clipSrc = [['riot:valorant', 'VALORANT', 'NVIDIA', 14], ['steam:730', 'Counter-Strike 2', 'NVIDIA', 6], ['epic:fortnite', 'Rocket League', 'Medal', 5], ['steam:1145350', 'Hades II', 'Xbox Game Bar', 3], ['steam:2001120', 'Split Fiction', 'Xbox Game Bar', 4]];
  const shots = {
    'riot:valorant': ['https://media.valorant-api.com/maps/7eaecc1b-4337-bbf6-6ab9-04b8f06b3319/splash.png', 'https://media.valorant-api.com/maps/2c9d57ec-4431-9c5e-2939-8f9ef6dd5cba/splash.png', 'https://media.valorant-api.com/maps/d960549e-485c-e861-8d71-aa9d1aed12a2/splash.png', 'https://media.valorant-api.com/maps/b529448b-4d60-346e-e89e-00a4c527a405/splash.png', 'https://media.valorant-api.com/maps/2fb9a4fd-47b8-4e7d-a969-74b4046ebd53/splash.png'],
  };
  const clips = [];
  let t = now - 3 * 3600;
  for (let r = 0; r < 4; r++) for (const [game, label, app, n] of clipSrc) for (let k = 0; k < Math.ceil(n / 4); k++) {
    t -= Math.floor((4 + rnd() * 40) * 3600);
    const g = games.find(x => x.id === game);
    const pics = shots[game] || [g.art.hero, `https://shared.steamstatic.com/store_item_assets/steam/apps/${g.appid}/header.jpg`];
    const d = new Date(t * 1000), p2 = (x) => String(x).padStart(2, '0');
    const name = `${label} ${d.getFullYear()}.${p2(d.getMonth() + 1)}.${p2(d.getDate())} - ${p2(d.getHours())}.${p2(d.getMinutes())}.mp4`;
    clips.push({ path: `D:\\Vidéos\\${app}\\${label}\\${name}`, name, size: Math.floor((60 + rnd() * 400) * 1024 ** 2), mtime: t, game, label, app, thumb: pics[(clips.length) % pics.length] });
  }
  clips.sort((a, b) => b.mtime - a.mtime);
  const thumbs = new Map(clips.map(c => [c.path, c.thumb]));

  const settings = { steamApiKey: '', minimizeOnLaunch: true, closeToTray: true, autostart: true, hotkey: 'Ctrl+Alt+Space', gameMode: { enabled: true, powerPlan: true, closeApps: [] }, discordClientId: '', clipDirs: [], welcomed: true };
  const sources = { steam: { name: 'Steam', status: 'ok', user: 'Joueur' }, epic: { name: 'Epic Games', status: 'ok' }, riot: { name: 'Riot Games', status: 'ok' }, xbox: { name: 'Xbox', status: 'ok' }, custom: { name: 'Ajoutés à la main', status: 'ok' } };

  // Actions simulées : un message explique ce que ferait l'app
  let toastCb = () => {}, couch = false;
  const say = (msg) => { toastCb(msg); return Promise.resolve(); };
  const title = (id) => games.find(g => g.id === id)?.title || 'Ce jeu';
  const ok = (v) => Promise.resolve(v);

  window.hangar = {
    version: () => ok('0.2.0'),
    scan: () => ok({ games, sources, settings, running: [] }),
    games: () => ok({ games, sources, settings, running: [] }),
    stats: () => ok({ sessions, running: [] }),
    launch: (id) => {
      const g = games.find(x => x.id === id);
      setTimeout(() => toastCb(g?.installed ? `Démo : dans l'app, ${g.title} se lancerait pour de vrai` : `Démo : dans l'app, son launcher s'ouvrirait pour l'installer`), 1800);
      return ok({ installing: !g?.installed });
    },
    icon: () => ok(null),
    palette: () => ok(null),
    toggle: (list, id) => { const g = games.find(x => x.id === id); if (g && list === 'favorites') g.favorite = !g.favorite; if (g && list === 'hidden') g.hidden = !g.hidden; return ok(true); },
    setCover: () => say('Démo : dans l\'app, tu choisirais une image sur ton PC'),
    addCustom: () => { toastCb('Démo : dans l’app, tu choisirais un .exe pour ajouter un jeu'); return ok([]); },
    renameCustom: () => ok(), removeCustom: () => ok(),
    measure: () => ok(0),
    clips: () => ok({ clips: clips.map(({ thumb, ...c }) => c), sources: [{ app: 'NVIDIA', dir: 'D:\\Vidéos\\NVIDIA', count: 20 }, { app: 'Xbox Game Bar', dir: 'C:\\Vidéos\\Captures', count: 7 }, { app: 'Medal', dir: 'C:\\Medal\\Clips', count: 5 }] }),
    clipThumb: (p) => ok(thumbs.get(p) || null),
    clipOpen: () => say('Démo : dans l\'app, le clip s\'ouvrirait dans ton lecteur vidéo'),
    clipReveal: () => say('Démo : dans l\'app, le dossier du clip s\'ouvrirait'),
    addClipDir: () => say('Démo : dans l\'app, tu choisirais un dossier de clips'),
    drives: () => ok([{ drive: 'C', total: 1000 * 1e9, free: 212 * 1e9 }, { drive: 'D', total: 2000 * 1e9, free: 640 * 1e9 }]),
    uninstall: (id) => say(`Démo : dans l'app, la désinstallation de ${title(id)} passerait par son launcher`),
    openFolder: () => say('Démo : dans l\'app, le dossier du jeu s\'ouvrirait'),
    openStore: (id) => { const g = games.find(x => x.id === id); if (g?.store) window.open(g.store, '_blank', 'noopener'); return ok(); },
    openUrl: (u) => { window.open(u, '_blank', 'noopener'); return ok(); },
    saveSettings: (s) => { Object.assign(settings, s); return ok({ settings, hotkeyOk: true }); },
    epicFree: () => ok([{ title: 'Hogwarts Legacy', upcoming: false, start: new Date((now - 2 * DAY) * 1000).toISOString(), end: new Date((now + 5 * DAY) * 1000).toISOString(), price: '59,99 €', image: st(990080).header, tall: st(990080).cover, url: 'https://store.epicgames.com/' }]),
    news: () => ok([
      { appid: 1145350, title: 'Hades II : la mise à jour des Enfers est là', date: now - 5 * 3600, url: 'https://store.steampowered.com/app/1145350', excerpt: 'Nouvelles armes, nouveaux dieux et une fin réécrite.', image: st(1145350).header },
      { appid: 730, title: 'Counter-Strike 2 : nouvelle opération', date: now - 2 * DAY, url: 'https://store.steampowered.com/app/730', excerpt: 'Une carte inédite et un pass de saison.', image: st(730).header },
    ]),
    wishlist: () => ok({ items: [{ title: 'Satisfactory', discount: 40, initial: '39,99 €', final: '23,99 €', url: 'https://store.steampowered.com/app/526870', image: st(526870).header }] }),
    quickHide: () => ok(), showMain: () => ok(),
    fullscreen: () => ok(couch = !couch),
    checkUpdate: () => ok(), downloadUpdate: () => ok(), installUpdate: () => ok(),
    onUpdateStatus: () => {}, onRunning: () => {}, onStatsChanged: () => {},
    onToast: (cb) => { toastCb = cb; }, onQuickOpen: () => {}, onQuickType: () => {}, onFullscreen: () => {},
  };

  // Le site pilote la démo : changer d'onglet, chercher
  addEventListener('message', (e) => {
    const m = e.data || {};
    if (m.type === 'go' && typeof App !== 'undefined') App.go(m.view);
  });
  // Liens externes : jamais dans le cadre
  document.addEventListener('click', (e) => { const a = e.target.closest?.('a[href^="http"]'); if (a) { e.preventDefault(); window.open(a.href, '_blank', 'noopener'); } }, true);
})();
