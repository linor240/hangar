const { app, BrowserWindow, ipcMain, shell, dialog, protocol, net, Menu, Tray, globalShortcut, screen, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { spawn } = require('child_process');
const { pathToFileURL } = require('url');
const { Tracker } = require('./tracker');
const { GameMode } = require('./gamemode');
const { Feeds } = require('./feeds');
const { DiscordPresence } = require('./discord');
const { scanClips } = require('./clips');

const SCANNERS = ['steam', 'epic', 'riot', 'xbox'].map(n => [n, require(`./scanners/${n}`)]);
const ICON = path.join(__dirname, '..', 'build', 'icon.png');
const SNAPSHOT = process.env.HANGAR_SNAPSHOT;

protocol.registerSchemesAsPrivileged([
  { scheme: 'hangar', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true } },
]);

// ---------- Réglages persistants ----------
const userFile = (f) => path.join(app.getPath('userData'), f);
const DEFAULTS = {
  favorites: [], hidden: [], covers: {}, custom: [], played: {},
  steamApiKey: '',
  minimizeOnLaunch: true,
  closeToTray: true,
  autostart: false,
  hotkey: 'Ctrl+Alt+Space',
  gameMode: { enabled: false, powerPlan: true, closeApps: [] },
  discordClientId: '',
  clipDirs: [],
  welcomed: false,
};
let config = structuredClone(DEFAULTS);

function loadConfig() {
  try {
    const saved = JSON.parse(fs.readFileSync(userFile('hangar.json'), 'utf8'));
    config = { ...structuredClone(DEFAULTS), ...saved, gameMode: { ...DEFAULTS.gameMode, ...(saved.gameMode || {}) } };
  } catch {}
}
function saveConfig() {
  fs.mkdirSync(app.getPath('userData'), { recursive: true });
  fs.writeFileSync(userFile('hangar.json'), JSON.stringify(config, null, 2));
}
function publicSettings() {
  const { steamApiKey, minimizeOnLaunch, closeToTray, autostart, hotkey, gameMode, discordClientId, clipDirs, welcomed } = config;
  return { steamApiKey, minimizeOnLaunch, closeToTray, autostart, hotkey, gameMode, discordClientId, clipDirs, welcomed };
}

// ---------- Scan ----------
let lastGames = [];
let lastSources = {};
let steamid = null;

function customGames() {
  return config.custom.map(c => ({
    id: c.id,
    source: 'custom',
    title: c.title,
    installed: fs.existsSync(c.target),
    installPath: path.dirname(c.target),
    lastPlayed: 0,
    art: { exe: c.target },
    launch: { type: /\.(url|lnk)$/i.test(c.target) ? 'open' : 'exe', target: c.target, args: c.args || [] },
  }));
}

function decorate(g) {
  return {
    ...g,
    lastPlayed: Math.max(g.lastPlayed || 0, config.played[g.id] || 0),
    favorite: config.favorites.includes(g.id),
    hidden: config.hidden.includes(g.id),
    art: config.covers[g.id] ? { ...g.art, cover: config.covers[g.id] } : g.art,
  };
}

async function scanAll() {
  const sources = {};
  const results = await Promise.all(SCANNERS.map(async ([key, s]) => {
    try {
      const r = await s.scan({ steamApiKey: config.steamApiKey });
      sources[key] = { name: s.name, status: r.status, user: r.user || null };
      if (key === 'steam') steamid = r.steamid || null;
      return r.games;
    } catch (e) {
      sources[key] = { name: s.name, status: 'error', error: String(e.message || e) };
      return [];
    }
  }));
  sources.custom = { name: 'Ajoutés à la main', status: 'ok' };
  // Un même jeu vu par deux launchers (VALORANT chez Riot et Epic…) : on garde celui qui est installé
  const key = (t) => String(t || '').normalize('NFD').replace(/[^\w]/g, '').toLowerCase();
  const all = results.flat();
  const installedTitles = new Set(all.filter(g => g.installed).map(g => key(g.title)));
  const seen = new Set();
  const unique = all.filter(g => {
    const k = key(g.title);
    if (!g.installed && installedTitles.has(k)) return false;
    if (!g.installed && seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  lastGames = unique.concat(customGames()).map(decorate);
  lastSources = sources;
  tracker?.setGames(lastGames);
  refreshTray();
  // Gardé sur le disque : au prochain lancement, Ludyssey s'ouvre tout de suite avec ce scan, puis rescanne
  fs.promises.writeFile(userFile('games-cache.json'), JSON.stringify({ games: lastGames, sources: lastSources, steamid })).catch(() => {});
  return payload();
}
function loadGamesCache() {
  try {
    const c = JSON.parse(fs.readFileSync(userFile('games-cache.json'), 'utf8'));
    if (Array.isArray(c.games) && c.games.length) { lastGames = c.games.map(decorate); lastSources = c.sources || {}; steamid = c.steamid || null; }
  } catch {}
}

function payload() {
  return { games: lastGames.map(decorate), sources: lastSources, settings: publicSettings(), running: tracker?.snapshot() || [] };
}

// ---------- Lancement ----------
function run(action) {
  if (!action) throw new Error('Aucune action pour ce jeu');
  switch (action.type) {
    case 'uri': return shell.openExternal(action.target);
    case 'open': return shell.openPath(action.target);
    case 'shell': spawn('explorer.exe', [action.target], { detached: true, stdio: 'ignore' }).unref(); return;
    case 'exe':
      spawn(action.target, action.args || [], { cwd: path.dirname(action.target), detached: true, stdio: 'ignore' }).unref();
      return;
    default: throw new Error('Type de lancement inconnu : ' + action.type);
  }
}

function find(id) {
  const g = lastGames.find(x => x.id === id);
  if (!g) throw new Error('Jeu introuvable : ' + id);
  return g;
}

async function launch(id) {
  const g = find(id);
  if (g.installed && config.gameMode.enabled) {
    const done = await gameMode.enable(config.gameMode);
    if (done.length) broadcast('toast', `Mode jeu : ${done.join(', ')}`);
  }
  await run(g.installed ? g.launch : (g.install || g.launch));
  if (g.installed) {
    config.played[id] = Math.floor(Date.now() / 1000);
    saveConfig();
    refreshTray();
    if (config.minimizeOnLaunch && win && !win.isDestroyed()) win.minimize();
  }
  return { ok: true, installing: !g.installed };
}

// ---------- Fenêtres ----------
let win = null;
let quick = null;
let tray = null;
let quitting = false;
let tracker = null;
const gameMode = new GameMode();
const discord = new DiscordPresence();
let feeds = null;

function broadcast(channel, data) {
  for (const w of [win, quick]) if (w && !w.isDestroyed()) w.webContents.send(channel, data);
}

function createWindow(show = true) {
  win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1020,
    minHeight: 640,
    ...(process.env.HANGAR_OFFSCREEN ? { x: -3200, y: 0 } : {}), // démo enregistrée hors écran
    show: false,
    backgroundColor: '#15120e',
    title: 'Ludyssey',
    icon: ICON,
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#00000000', symbolColor: '#efe6d4', height: 60 },
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, backgroundThrottling: !process.env.HANGAR_OFFSCREEN },
  });
  Menu.setApplicationMenu(null);
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'), { hash: process.env.HANGAR_VIEW || '' });
  win.once('ready-to-show', () => { if (show) win.show(); });
  win.on('close', (e) => {
    if (!quitting && config.closeToTray && !SNAPSHOT) { e.preventDefault(); win.hide(); }
  });
  win.on('enter-full-screen', () => win.webContents.send('fullscreen', true));
  win.on('leave-full-screen', () => win.webContents.send('fullscreen', false));

  if (SNAPSHOT && !process.env.HANGAR_SNAPSHOT_QUICK) {
    win.webContents.once('did-finish-load', () => setTimeout(async () => {
      const shot = await win.webContents.capturePage();
      fs.writeFileSync(SNAPSHOT, shot.toPNG());
      quitting = true;
      app.quit();
    }, Number(process.env.HANGAR_SNAPSHOT_DELAY || 7000)));
  }
}

function showMain() {
  if (!win || win.isDestroyed()) createWindow();
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

function createQuick() {
  quick = new BrowserWindow({
    width: 720,
    height: 480,
    show: false,
    frame: false,
    transparent: true,
    resizable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    backgroundColor: '#00000000',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, backgroundThrottling: !process.env.HANGAR_OFFSCREEN },
  });
  quick.loadFile(path.join(__dirname, 'renderer', 'quick.html'));
  quick.on('blur', () => { if (!SNAPSHOT) quick.hide(); });
}

function toggleQuick() {
  if (!quick || quick.isDestroyed()) createQuick();
  if (quick.isVisible()) { quick.hide(); return; }
  const d = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
  const [w] = quick.getSize();
  quick.setPosition(Math.round(d.workArea.x + (d.workArea.width - w) / 2), Math.round(d.workArea.y + d.workArea.height * 0.2));
  quick.show();
  quick.focus();
  quick.webContents.send('quick-open');
}

function registerHotkey() {
  globalShortcut.unregisterAll();
  if (!config.hotkey) return true;
  try { return globalShortcut.register(config.hotkey, toggleQuick); } catch { return false; }
}

function refreshTray() {
  if (!tray) return;
  const recent = lastGames.filter(g => g.installed && !config.hidden.includes(g.id))
    .map(decorate).sort((a, b) => (b.lastPlayed || 0) - (a.lastPlayed || 0)).slice(0, 6);
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Ouvrir Ludyssey', click: showMain },
    { label: `Lancement rapide${config.hotkey ? '  (' + config.hotkey + ')' : ''}`, click: toggleQuick },
    { type: 'separator' },
    ...(recent.length ? [{ label: 'Jouer à…', enabled: false }, ...recent.map(g => ({ label: g.title, click: () => launch(g.id).catch(() => {}) }))] : []),
    { type: 'separator' },
    { label: 'Quitter Ludyssey', click: () => { quitting = true; app.quit(); } },
  ]));
}

function createTray() {
  tray = new Tray(nativeImage.createFromPath(ICON).resize({ width: 16, height: 16 }));
  tray.setToolTip('Ludyssey');
  tray.on('click', showMain);
  refreshTray();
}

function applyAutostart() {
  if (!app.isPackaged) return;
  app.setLoginItemSettings({ openAtLogin: !!config.autostart, args: ['--hidden'] });
}

// ---------- Démarrage ----------
if (process.env.HANGAR_USERDATA) app.setPath('userData', process.env.HANGAR_USERDATA); // profil de test séparé
else {
  // L'app s'appelait Hangar : au premier lancement de Ludyssey, on reprend ses données (réglages, temps de jeu, jaquettes)
  const cur = app.getPath('userData'), old = path.join(app.getPath('appData'), 'Hangar');
  try {
    if (old.toLowerCase() !== cur.toLowerCase() && fs.existsSync(path.join(old, 'hangar.json')) && !fs.existsSync(path.join(cur, 'hangar.json'))) {
      fs.cpSync(old, cur, { recursive: true, filter: (src) => !/[\\/](Cache|Code Cache|GPUCache|DawnCache|blob_storage|Crashpad)([\\/]|$)/i.test(src) });
    }
  } catch {}
}
if (process.env.HANGAR_OFFSCREEN) app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');
if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', showMain);
app.setAppUserModelId('com.l1nor.hangar');

app.whenReady().then(() => {
  loadConfig();
  loadGamesCache();
  feeds = new Feeds(userFile('cache.json'));
  discord.setClientId(config.discordClientId);
  require('./updater').setupUpdater(() => win);

  tracker = new Tracker(userFile('stats.json'));
  if (lastGames.length) tracker.setGames(lastGames);
  tracker.on('start', (id, start) => {
    const g = lastGames.find(x => x.id === id);
    if (g) discord.playing(g, start);
    if (config.gameMode.enabled && !gameMode.active) gameMode.enable(config.gameMode);
    broadcast('running', tracker.snapshot());
  });
  tracker.on('stop', (id) => {
    config.played[id] = Math.floor(Date.now() / 1000);
    saveConfig();
    if (!tracker.running.size) { discord.clear(); gameMode.restore(); }
    broadcast('running', tracker.snapshot());
    broadcast('stats-changed');
    refreshTray();
  });
  if (!SNAPSHOT) tracker.start();
  if (SNAPSHOT && process.env.HANGAR_FAKE_RUNNING) { const t = Math.floor(Date.now() / 1000); tracker.running.set(process.env.HANGAR_FAKE_RUNNING, { start: t - 1680, lastSeen: t }); }

  // hangar://file/<chemin encodé> → image locale (jaquettes Steam en cache, logos Xbox, jaquettes perso)
  protocol.handle('hangar', async (req) => {
    const u = new URL(req.url);
    const file = decodeURIComponent(u.pathname.slice(1));
    // Vidéos : on sert des morceaux (Range) pour que l'interface puisse sauter au milieu sans tout lire
    // (en-têtes CORS : l'interface peut ainsi tirer une image d'une vidéo pour en faire l'aperçu)
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Range' };
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (/\.(mp4|mkv|webm|mov)$/i.test(file)) {
      try {
        const { size } = await fs.promises.stat(file);
        const m = /bytes=(\d*)-(\d*)/.exec(req.headers.get('range') || '') || [];
        let start = m[1] ? Number(m[1]) : 0, end = m[2] ? Number(m[2]) : size - 1;
        if (!m[1] && m[2]) { start = Math.max(0, size - Number(m[2])); end = size - 1; }
        end = Math.min(end, size - 1);
        // Lu en flux : le lecteur s'arrête de lire quand il a ce qu'il lui faut
        const body = require('stream').Readable.toWeb(fs.createReadStream(file, { start, end, highWaterMark: 256 * 1024 }));
        return new Response(body, { status: 206, headers: { ...cors, 'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes', 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': String(end - start + 1) } });
      } catch { return new Response(null, { status: 404, headers: cors }); }
    }
    const res = await net.fetch(pathToFileURL(file).toString());
    return new Response(res.body, { status: res.status, headers: { ...Object.fromEntries(res.headers), ...cors } });
  });

  ipcMain.handle('version', () => app.getVersion());
  ipcMain.handle('scan', () => scanAll());
  ipcMain.handle('games', () => (lastGames.length ? payload() : scanAll()));
  ipcMain.handle('launch', async (e, id) => {
    const r = await launch(id);
    if (quick && e.sender === quick.webContents) quick.hide();
    return r;
  });
  ipcMain.handle('stats', () => ({ sessions: tracker.sessions(), running: tracker.snapshot() }));
  ipcMain.handle('feed-epic', () => feeds.epicFree());
  ipcMain.handle('feed-news', () => {
    const ids = lastGames.filter(g => g.source === 'steam' && g.appid && !config.hidden.includes(g.id))
      .map(decorate).sort((a, b) => (b.installed - a.installed) || (b.lastPlayed || 0) - (a.lastPlayed || 0))
      .slice(0, 8).map(g => g.appid);
    return feeds.news(ids);
  });
  ipcMain.handle('feed-wishlist', () => feeds.wishlist(steamid));
  ipcMain.handle('palette', (_e, src) => feeds.palette(src));
  ipcMain.handle('open-url', (_e, url) => { if (/^https:\/\//.test(url)) shell.openExternal(url); });
  ipcMain.handle('quick-hide', () => quick?.hide());
  ipcMain.handle('show-main', () => { quick?.hide(); showMain(); });
  ipcMain.handle('fullscreen', () => { if (win) win.setFullScreen(!win.isFullScreen()); return win?.isFullScreen(); });

  const iconCache = new Map();
  ipcMain.handle('icon', async (_e, file) => {
    if (!file || !fs.existsSync(file)) return null;
    if (iconCache.has(file)) return iconCache.get(file);
    try {
      const url = (await app.getFileIcon(file, { size: 'large' })).toDataURL();
      iconCache.set(file, url);
      return url;
    } catch { return null; }
  });

  ipcMain.handle('toggle', (_e, list, id) => {
    if (!['favorites', 'hidden'].includes(list)) return;
    const arr = config[list];
    const i = arr.indexOf(id);
    if (i >= 0) arr.splice(i, 1); else arr.push(id);
    saveConfig();
    refreshTray();
    return i < 0;
  });

  ipcMain.handle('set-cover', async (_e, id, reset) => {
    if (reset) { delete config.covers[id]; saveConfig(); return null; }
    const r = await dialog.showOpenDialog(win, {
      title: 'Choisir une jaquette',
      filters: [{ name: 'Images', extensions: ['jpg', 'jpeg', 'png', 'webp', 'gif'] }],
      properties: ['openFile'],
    });
    if (r.canceled || !r.filePaths[0]) return undefined;
    config.covers[id] = r.filePaths[0];
    saveConfig();
    return r.filePaths[0];
  });

  ipcMain.handle('add-custom', async () => {
    const r = await dialog.showOpenDialog(win, {
      title: 'Ajouter un jeu',
      filters: [{ name: 'Jeux et raccourcis', extensions: ['exe', 'lnk', 'url', 'bat'] }],
      properties: ['openFile', 'multiSelections'],
    });
    if (r.canceled) return [];
    const added = r.filePaths.map(p => {
      let target = p;
      let args = [];
      if (/\.lnk$/i.test(p)) {
        try { const s = shell.readShortcutLink(p); target = s.target || p; args = s.args ? s.args.match(/"[^"]*"|\S+/g).map(a => a.replace(/^"|"$/g, '')) : []; } catch {}
      }
      const entry = { id: 'custom:' + crypto.randomUUID(), title: path.basename(p).replace(/\.(exe|lnk|url|bat)$/i, ''), target, args };
      config.custom.push(entry);
      return entry.id;
    });
    saveConfig();
    return added;
  });

  ipcMain.handle('rename-custom', (_e, id, title) => {
    const c = config.custom.find(x => x.id === id);
    if (c && title.trim()) { c.title = title.trim(); saveConfig(); }
  });
  ipcMain.handle('remove-custom', (_e, id) => {
    config.custom = config.custom.filter(x => x.id !== id);
    saveConfig();
  });
  // Taille d'un jeu que son launcher ne donne pas (Riot, Xbox, ajoutés) : on mesure le dossier, une fois par semaine
  ipcMain.handle('measure', async (_e, id) => {
    const g = find(id);
    if (!g?.installed || !g.installPath) return 0;
    const file = path.join(app.getPath('userData'), 'sizes.json');
    let cache = {};
    try { cache = JSON.parse(fs.readFileSync(file, 'utf8')); } catch {}
    const hit = cache[g.installPath];
    if (hit && Date.now() - hit.t < 7 * 864e5) return hit.size;
    let size = 0, n = 0;
    const stack = [g.installPath];
    while (stack.length && n < 300000) {
      const dir = stack.pop();
      let ents;
      try { ents = await fs.promises.readdir(dir, { withFileTypes: true }); } catch { continue; }
      for (const e of ents) {
        n++;
        const p = path.join(dir, e.name);
        if (e.isDirectory()) stack.push(p);
        else if (e.isFile()) { try { size += (await fs.promises.stat(p)).size; } catch {} }
      }
    }
    cache[g.installPath] = { size, t: Date.now() };
    try { fs.writeFileSync(file, JSON.stringify(cache)); } catch {}
    return size;
  });
  // ---------- Clips ----------
  let clipCache = null;
  const clipPaths = new Set();
  ipcMain.handle('clips', async (_e, fresh) => {
    if (!clipCache || fresh || Date.now() - clipCache.t > 60000) {
      const r = await scanClips({ videos: app.getPath('videos'), home: app.getPath('home'), extra: config.clipDirs, games: lastGames });
      clipCache = { ...r, t: Date.now() };
      clipPaths.clear();
      for (const c of r.clips) clipPaths.add(c.path);
    }
    return { clips: clipCache.clips, sources: clipCache.sources };
  });
  // Aperçus des clips : une image tirée de la vidéo par l'interface, gardée en JPEG dans userData/clip-thumbs
  const thumbDir = userFile('clip-thumbs');
  const thumbFile = (p) => {
    let st; try { st = fs.statSync(p); } catch { return null; }
    const h = require('crypto').createHash('sha1').update(`${p}|${st.size}|${Math.floor(st.mtimeMs)}`).digest('hex');
    return path.join(thumbDir, h + '.jpg');
  };
  ipcMain.handle('clip-thumb', (_e, p) => {
    if (!clipPaths.has(p)) return null;
    const f = thumbFile(p);
    return f && fs.existsSync(f) ? f : null;
  });
  ipcMain.handle('clip-thumb-save', async (_e, p, dataUrl) => {
    if (!clipPaths.has(p) || typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/jpeg;base64,')) return null;
    const f = thumbFile(p);
    if (!f) return null;
    await fs.promises.mkdir(thumbDir, { recursive: true });
    await fs.promises.writeFile(f, Buffer.from(dataUrl.slice(23), 'base64'));
    return f;
  });
  ipcMain.handle('clip-open', (_e, p) => { if (clipPaths.has(p)) shell.openPath(p); });
  ipcMain.handle('clip-reveal', (_e, p) => { if (clipPaths.has(p)) shell.showItemInFolder(p); });
  ipcMain.handle('add-clip-dir', async () => {
    const r = await dialog.showOpenDialog(win, { title: 'Dossier où tu ranges tes clips', properties: ['openDirectory'] });
    if (r.canceled || !r.filePaths[0]) return null;
    if (!config.clipDirs.includes(r.filePaths[0])) config.clipDirs.push(r.filePaths[0]);
    saveConfig();
    clipCache = null;
    return r.filePaths[0];
  });

  // ---------- Stockage ----------
  ipcMain.handle('drives', async () => {
    const letters = new Set(['C']);
    for (const g of lastGames) if (g.installed && /^[a-z]:/i.test(g.installPath || '')) letters.add(g.installPath[0].toUpperCase());
    const out = [];
    for (const l of [...letters].sort()) {
      try { const st = await fs.promises.statfs(l + ':/'); out.push({ drive: l, total: st.blocks * st.bsize, free: st.bavail * st.bsize }); } catch {}
    }
    return out;
  });
  // Désinstaller passe toujours par le launcher du jeu (ou les paramètres Windows) : Ludyssey ne supprime rien lui-même
  ipcMain.handle('uninstall', (_e, id) => {
    const g = find(id);
    if (!g) return '';
    if (g.source === 'steam') { shell.openExternal('steam://uninstall/' + g.id.split(':')[1]); return 'Steam ouvre la désinstallation'; }
    if (g.source === 'epic') { shell.openExternal('com.epicgames.launcher://store/library'); return 'Epic Games ouvert sur ta bibliothèque : clic droit sur le jeu, Désinstaller'; }
    if (g.source === 'custom') { if (g.installPath) shell.openPath(g.installPath); return 'Dossier du jeu ouvert'; }
    shell.openExternal('ms-settings:appsfeatures');
    return 'Paramètres Windows ouverts sur les applis installées';
  });
  ipcMain.handle('open-folder', (_e, id) => { const g = find(id); if (g.installPath) shell.openPath(g.installPath); });
  ipcMain.handle('open-store', (_e, id) => { const g = find(id); if (g.store) shell.openExternal(g.store); });

  ipcMain.handle('save-settings', (_e, s) => {
    const prevHotkey = config.hotkey;
    if (typeof s.steamApiKey === 'string') config.steamApiKey = s.steamApiKey.trim();
    for (const k of ['minimizeOnLaunch', 'closeToTray', 'autostart', 'welcomed']) if (typeof s[k] === 'boolean') config[k] = s[k];
    if (typeof s.hotkey === 'string') config.hotkey = s.hotkey.trim();
    if (s.gameMode) config.gameMode = { ...config.gameMode, ...s.gameMode };
    if (typeof s.discordClientId === 'string') { config.discordClientId = s.discordClientId.trim(); discord.setClientId(config.discordClientId); }
    let hotkeyOk = true;
    if (config.hotkey !== prevHotkey) {
      hotkeyOk = registerHotkey();
      if (!hotkeyOk) { config.hotkey = prevHotkey; registerHotkey(); }
    }
    applyAutostart();
    saveConfig();
    refreshTray();
    return { hotkeyOk, settings: publicSettings() };
  });

  const hidden = process.argv.includes('--hidden');
  createWindow(!hidden);
  createTray();
  if (!registerHotkey()) setTimeout(() => broadcast('toast', `Le raccourci ${config.hotkey} est déjà pris par une autre appli — change-le dans les réglages`), 3000);
  applyAutostart();

  if (process.env.HANGAR_SNAPSHOT_QUICK) {
    createQuick();
    quick.webContents.once('did-finish-load', () => {
      setTimeout(() => toggleQuick(), 300);
      if (process.env.HANGAR_QUICK_QUERY) setTimeout(() => quick.webContents.send('quick-type', process.env.HANGAR_QUICK_QUERY), 1500);
      setTimeout(async () => {
        const shot = await quick.webContents.capturePage();
        fs.writeFileSync(SNAPSHOT, shot.toPNG());
        quitting = true;
        app.quit();
      }, 4000);
    });
  }
});

app.on('before-quit', () => { quitting = true; tracker?.stop(); discord.close(); gameMode.restore(); });
app.on('will-quit', () => globalShortcut.unregisterAll());
app.on('window-all-closed', () => { if (quitting || !config.closeToTray) app.quit(); });
