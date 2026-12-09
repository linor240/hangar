const { app, BrowserWindow, ipcMain, shell, dialog, protocol, net, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { spawn } = require('child_process');
const { pathToFileURL } = require('url');

const SCANNERS = ['steam', 'epic', 'riot', 'xbox'].map(n => [n, require(`./scanners/${n}`)]);

protocol.registerSchemesAsPrivileged([
  { scheme: 'hangar', privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

// ---------- Réglages persistants ----------
const CONFIG_FILE = () => path.join(app.getPath('userData'), 'hangar.json');
const DEFAULTS = { favorites: [], hidden: [], covers: {}, custom: [], played: {}, steamApiKey: '', minimizeOnLaunch: true };
let config = { ...DEFAULTS };

function loadConfig() {
  try { config = { ...DEFAULTS, ...JSON.parse(fs.readFileSync(CONFIG_FILE(), 'utf8')) }; } catch {}
}
function saveConfig() {
  fs.mkdirSync(path.dirname(CONFIG_FILE()), { recursive: true });
  fs.writeFileSync(CONFIG_FILE(), JSON.stringify(config, null, 2));
}

// ---------- Scan ----------
let lastGames = [];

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

async function scanAll() {
  const sources = {};
  const results = await Promise.all(SCANNERS.map(async ([key, s]) => {
    try {
      const r = await s.scan({ steamApiKey: config.steamApiKey });
      sources[key] = { name: s.name, status: r.status, user: r.user || null };
      return r.games;
    } catch (e) {
      sources[key] = { name: s.name, status: 'error', error: String(e.message || e) };
      return [];
    }
  }));
  sources.custom = { name: 'Ajoutés à la main', status: 'ok' };
  const games = results.flat().concat(customGames()).map(g => ({
    ...g,
    lastPlayed: Math.max(g.lastPlayed || 0, config.played[g.id] || 0),
    favorite: config.favorites.includes(g.id),
    hidden: config.hidden.includes(g.id),
    art: config.covers[g.id] ? { ...g.art, cover: config.covers[g.id] } : g.art,
  }));
  lastGames = games;
  return { games, sources, settings: { steamApiKey: config.steamApiKey, minimizeOnLaunch: config.minimizeOnLaunch } };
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

let win;

function createWindow() {
  win = new BrowserWindow({
    width: 1400,
    height: 880,
    minWidth: 960,
    minHeight: 600,
    backgroundColor: '#0b0d12',
    title: 'Hangar',
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    autoHideMenuBar: true,
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#0b0d12', symbolColor: '#c9cfdc', height: 38 },
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true },
  });
  Menu.setApplicationMenu(null);
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));

  // Pour les tests : HANGAR_SNAPSHOT=chemin.png → capture d'écran puis fermeture
  if (process.env.HANGAR_SNAPSHOT) {
        win.webContents.once('did-finish-load', () => setTimeout(async () => {
      const shot = await win.webContents.capturePage();
      fs.writeFileSync(process.env.HANGAR_SNAPSHOT, shot.toPNG());
      app.quit();
    }, 6000));
  }
}

// Une seule fenêtre Hangar à la fois : relancer l'exe ramène celle qui existe
if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.setAppUserModelId('com.l1nor.hangar');

app.whenReady().then(() => {
  loadConfig();
  require('./updater').setupUpdater(() => win);
  ipcMain.handle('version', () => app.getVersion());

  // hangar://file/<chemin encodé> → image locale (jaquettes Steam en cache, logos Xbox, jaquettes perso)
  protocol.handle('hangar', (req) => {
    const u = new URL(req.url);
    const file = decodeURIComponent(u.pathname.slice(1));
    return net.fetch(pathToFileURL(file).toString());
  });

  ipcMain.handle('scan', () => scanAll());

  ipcMain.handle('launch', async (_e, id) => {
    const g = find(id);
    await run(g.installed ? g.launch : (g.install || g.launch));
    if (g.installed) {
      config.played[id] = Math.floor(Date.now() / 1000);
      saveConfig();
      if (config.minimizeOnLaunch) win.minimize();
    }
    return { ok: true, installing: !g.installed };
  });

  const iconCache = new Map();
  ipcMain.handle('icon', async (_e, file) => {
    if (!file || !fs.existsSync(file)) return null;
    if (iconCache.has(file)) return iconCache.get(file);
    try {
      const img = await app.getFileIcon(file, { size: 'large' });
      const url = img.toDataURL();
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

  ipcMain.handle('open-folder', (_e, id) => {
    const g = find(id);
    if (g.installPath) shell.openPath(g.installPath);
  });

  ipcMain.handle('open-store', (_e, id) => {
    const g = find(id);
    if (g.store) shell.openExternal(g.store);
  });

  ipcMain.handle('save-settings', (_e, s) => {
    if (typeof s.steamApiKey === 'string') config.steamApiKey = s.steamApiKey.trim();
    if (typeof s.minimizeOnLaunch === 'boolean') config.minimizeOnLaunch = s.minimizeOnLaunch;
    saveConfig();
  });

  createWindow();
});

app.on('window-all-closed', () => app.quit());
