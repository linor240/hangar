// Mises à jour en un clic : l'app interroge les Releases GitHub du projet,
// télécharge le nouvel installeur en arrière-plan puis redémarre dessus.
const { app, ipcMain } = require('electron');

function setupUpdater(getWindow) {
  const send = (status) => getWindow()?.webContents.send('update-status', status);

  if (!app.isPackaged) {
    ipcMain.handle('update-check', () => ({ state: 'dev', current: app.getVersion() }));
    ipcMain.handle('update-download', () => null);
    ipcMain.handle('update-install', () => null);
    return;
  }

  const { autoUpdater } = require('electron-updater');
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;

  let latest = null;
  autoUpdater.on('download-progress', (p) => send({ state: 'downloading', percent: Math.round(p.percent) }));
  autoUpdater.on('update-downloaded', (info) => send({ state: 'ready', version: info.version }));
  autoUpdater.on('error', (e) => send({ state: 'error', error: String(e.message || e).split('\n')[0] }));

  ipcMain.handle('update-check', async () => {
    try {
      const r = await autoUpdater.checkForUpdates();
      latest = r?.updateInfo?.version;
      const available = !!(r?.isUpdateAvailable ?? (latest && latest !== app.getVersion()));
      return { state: available ? 'available' : 'uptodate', version: latest, current: app.getVersion() };
    } catch (e) {
      return { state: 'error', error: String(e.message || e).split('\n')[0], current: app.getVersion() };
    }
  });
  ipcMain.handle('update-download', async () => { await autoUpdater.downloadUpdate(); });
  ipcMain.handle('update-install', () => setImmediate(() => autoUpdater.quitAndInstall(true, true)));
}

module.exports = { setupUpdater };
